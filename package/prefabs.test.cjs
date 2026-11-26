const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const Module = require('node:module');
const fs = require('node:fs/promises');
const os = require('node:os');
const esbuild = require('esbuild');
const ts = require('typescript');

// In-memory bundles only: parent owns dist and extension integration.
function bundle(contents, resolveDir) {
  const result = esbuild.buildSync({ stdin: { contents, resolveDir, loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs' });
  const module = new Module(path.join(resolveDir, 'prefabs-test.cjs'), moduleParent);
  module.filename = path.join(resolveDir, 'prefabs-test.cjs');
  module.paths = Module._nodeModulePaths(resolveDir);
  module._compile(result.outputFiles[0].text, module.filename);
  return module.exports;
}
const moduleParent = module;
const root = path.join(__dirname, '../src/dependencies/Code');
const { PrefabEngine, builtinPrefabs, createPrefabExamples } = bundle('export * from "./DSL/prefabs/PrefabEngine.ts";', root);
const { ComputeBlock, ComputeRuntime, WebGPUMan, InlineWgsl, wgsl } = bundle('export * from "./WebGL/parser/ComputeBlock.ts"; export * from "./WebGPU/ComputeRuntime.ts"; export * from "./WebGPU/webgpuMan.ts"; export * from "./DSL/InlineWgsl.ts"; export * from "./WebGPU/WGSLSource.ts";', root);
const engine = () => new PrefabEngine(ts);
const apply = (source, edit) => source.slice(0, edit.start) + edit.text + source.slice(edit.end);
const cursor = source => source.indexOf('/* @prefab:v1') >= 0 ? source.indexOf('/* @prefab:v1') : source.indexOf('prefab');
const move = (source, direction, e = engine()) => apply(source, e.transform(source, cursor(source), direction));
function atLevel(invocation, level) {
  let source = invocation;
  for (let n = 3; n > level; n--) source = move(source, 'backprop');
  return source;
}
function visible(source) { return source.slice(source.indexOf('*/') + 2, source.lastIndexOf('/* @prefab:end */')); }
function editVisible(source, from, to) {
  const start = source.indexOf('*/') + 2;
  const found = source.indexOf(from, start);
  assert.ok(found >= start, `Missing editable text ${from}`);
  return source.slice(0, found) + to + source.slice(found + from.length);
}

/** Exercise the current parser's actual block emitter, without a package build. */
function emit(source) {
  source = InlineWgsl.normalize(source);
  const lines = source.split('\n');
  const declared = new Set();
  const code = [];
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i].trim();
    if (!header || header.startsWith('/*') || header.startsWith('//')) continue;
    if (/^(?:compute|renderGPU|gpuStruct)\b/.test(header)) {
      const block = ComputeBlock.take(lines, i, ts);
      code.push(...(header.startsWith('gpuStruct')
        ? ComputeBlock.structure(header, block.body, declared, ts)
        : ComputeBlock.transpile(header, block.body, source, declared, ts)));
      i = block.end;
    } else throw new Error(`Unexpected test DSL: ${header}`);
  }
  return code.join('\n');
}

test('API, all four semantic levels, defaults and aliases', () => {
  const e = new PrefabEngine({ default: ts });
  assert.deepEqual(builtinPrefabs.slice(0, 4).map(x => x.family), ['scale', 'map', 'combine', 'render-bars']);
  const concise = 'prefab multiply(samples, gain) -> values { offset: 2, workgroupSize: 32 }';
  const candidate = e.inspect(concise, 10);
  assert.equal(candidate.level, 3);
  assert.equal(candidate.family, 'scale');
  assert.deepEqual(candidate.options, { factor: 'gain', offset: '2', workgroupSize: '32', input: 'samples', output: 'values' });
  for (let level = 3; level >= 0; level--) {
    const source = atLevel(concise, level);
    assert.equal(engine().inspect(source, cursor(source)).level, level);
    const expanded = engine().expand(source);
    assert.match(emit(expanded), /computeRuntime.fromWGSL/);
    assert.doesNotMatch(expanded, /@prefab:v1|\bprefab scale/);
    if (level === 2) assert.match(visible(source), /function: \(pf1_value, pf1_index\) => pf1_value \* \(gain\)/);
    if (level === 1) assert.match(visible(source), /kernelOutput\[id.x\]/);
    if (level === 0) assert.match(visible(source), /@binding\(0\).*@compute @workgroup_size\(32\)/s);
    if (level < 3) assert.doesNotThrow(() => emit(visible(source).trim()));
  }
  assert.equal(e.inspect('prefab affine { data: samples multiplier: 4 result: values }', 1).options.factor, '4');
  assert.equal(e.inspect('prefab scale(samples)', 1).options.factor, '1');
  assert.equal(e.inspect('prefab scale { input: samples }', 1).options.offset, '0');
  assert.deepEqual(e.inspect('prefab scale({data:samples,multiplier:gain,result:values})', 1).options,
    e.inspect('prefab scale { data: samples multiplier: gain result: values }', 1).options);
});

test('numeric/input/output edits at every level survive fresh-engine round trips', () => {
  for (let level = 0; level <= 3; level++) {
    let source = atLevel('prefab scale(samples, 2) -> values', level);
    if (level === 3) source = source.replace(', 2)', ', 7)');
    else source = editVisible(source, level === 2 ? 'pf1_value * (2)' : 'factor: f32 = 2', level === 2 ? 'pf1_value * (7)' : 'factor: f32 = 7');
    if (level < 3) {
      source = editVisible(source, 'input: samples', 'input: alternate');
      source = editVisible(source, 'output: values', 'output: renamed');
      source = editVisible(source, 'workgroupSize: 64', 'workgroupSize: 32');
    }
    const edited = engine().inspect(source, cursor(source));
    assert.equal(edited.options.factor, '7');
    let current = level;
    while (current < 3) { source = move(source, 'postprop'); current++; }
    while (current > 0) { source = move(source, 'backprop'); current--; }
    const final = engine().inspect(source, cursor(source));
    assert.equal(final.options.factor, '7');
    if (level < 3) {
      assert.equal(final.options.input, 'alternate');
      assert.equal(final.options.output, 'renamed');
      assert.match(visible(source), /@workgroup_size\(32\)/);
    }
    assert.match(engine().expand(source), /factor: f32 = 7/);
  }
});

test('optional additions in tracked concise form persist, with bounded single snapshots', () => {
  let source = move(atLevel('prefab scale(samples) -> values', 2), 'postprop');
  source = editVisible(source, 'offset: 0', 'offset: 9');
  source = editVisible(source, '\n}', '\n  shader: "kernelOutput[id.x] = f32(kernelInput[id.x]) * params.factor + params.offset;"\n}');
  assert.equal(engine().inspect(source, 0).options.offset, '9');
  const metadata = source.slice(0, source.indexOf('*/'));
  assert.match(metadata, /^\/\* @prefab:v1 \n/);
  assert.ok(metadata.split('\n').every(line => line.length <= 120));
  const reflowed = metadata.replace(/\n/g, '\n  \t') + source.slice(source.indexOf('*/'));
  assert.equal(engine().inspect(reflowed, 0).options.offset, '9');
  assert.match(engine().inspect(source, 0).options.shader, /kernelOutput/);
  source = move(source, 'backprop');
  const limit = source.length + 50;
  for (let i = 0; i < 60; i++) { source = move(move(source, 'postprop'), 'backprop'); }
  assert.ok(source.length <= limit, `${source.length} exceeds ${limit}`);
  assert.equal((source.match(/\/\* @prefab:v1 /g) || []).length, 1);
  assert.equal(engine().inspect(source, 0).options.offset, '9');
});

test('JSON registry supports arbitrary sparse numeric levels beyond five and composition', () => {
  const definition = { family: 'local-shift', aliases: ['shift'], positional: ['input', 'offset'], required: ['input'], defaults: { offset: 1, output: 'shifted' },
    levels: { 0: 'prefab scale({{input}}, 1) -> {{output}} { offset: {{offset}} }', 1: 'prefab affine { input: {{input}} factor: 1 offset: {{offset}} output: {{output}} }', 2: 'prefab scale({{input}}) -> {{output}} { offset: {{offset}} }', 4: 'prefab scale({{input}}, 1) -> {{output}} { offset: {{offset}} }', 5: 'prefab scale { input: {{input}} offset: {{offset}} output: {{output}} }' }, invocationLevel: 9 };
  const definitions = JSON.parse(JSON.stringify({ families: [definition] }));
  let source = 'prefab shift(samples, 3) -> result';
  for (const level of [5, 4, 2, 1, 0]) {
    const e = new PrefabEngine(ts, definitions);
    source = move(source, 'backprop', e);
    assert.equal(e.inspect(source, 0).level, level);
    assert.match(e.expand(source), /offset: f32 = 3/);
  }
  source = editVisible(source, 'offset: 3', 'offset: 8');
  for (let n = 0; n < 5; n++) source = move(source, 'postprop', new PrefabEngine(ts, definitions));
  assert.equal(new PrefabEngine(ts, definitions).inspect(source, 0).options.offset, '8');
  assert.equal(new PrefabEngine(ts, definitions).inspect(source, 0).level, 9);
  const recursive = { family: 'loop', levels: { 0: 'prefab loop { }' } };
  assert.throws(() => new PrefabEngine(ts, [recursive]).expand('prefab loop {}'), /Recursive/);
  const changed = structuredClone(definitions); changed.families[0].levels[5] += '\n// changed registry';
  assert.throws(() => new PrefabEngine(ts, changed).inspect(move(source, 'backprop', new PrefabEngine(ts, definitions)), 0), /registry definition changed/);
  assert.throws(() => new PrefabEngine(ts, definitions).expand('prefab local-shift { input: samples typo: 3 }'), /Unknown prefab local-shift option: typo/);
  assert.throws(() => new PrefabEngine(ts, [{ family: 'reserved', levels: { '-1': 'typescript {}', 0: 'prefab scale(samples)' } }]), /level -1 is reserved for the universal parser projection/);
});

test('literals, regexes, comments, tagged/triple WGSL and template interpolation stay opaque', () => {
  const literals = [
    '// prefab unknown(samples)', '/* prefab unknown(samples) */',
    'let x = "prefab unknown(samples)";', "let y = 'prefab unknown(samples)';",
    'let z = `prefab unknown(samples) ${`nested ${42}`} tail`;',
    'let re = /prefab unknown(samples)/;',
    'wgsl: wgsl`prefab unknown(samples) {}`',
    'wgsl: """\nprefab unknown(samples) { }\n"""',
    "wgsl: '''\nprefab unknown(samples) {}\n'''",
    'let object = { prefab: "not a command" };',
  ].join('\n');
  assert.equal(engine().expand(literals), literals);
  assert.equal(engine().inspect(literals, literals.indexOf('unknown')), undefined);
  const event = `onInput gain {\n  ${literals}\n  prefab scale(samples, 4) -> output\n}`;
  const offset = event.lastIndexOf('prefab scale') + 10;
  assert.equal(engine().inspect(event, offset).options.factor, '4');
  const edit = engine().transform(event, offset, 'backprop');
  assert.equal(edit.start, event.lastIndexOf('prefab scale'));
  assert.match(apply(event, edit), /onInput gain/);
  assert.match(engine().expand(event), /factor: f32 = 4/);
});

test('instances discovers once and independent multi-cursor edits leave outside text unchanged', () => {
  const source = '// untouched header\nstep update {\n  prefab scale(samples, 2) -> first\n  let untouched = "prefab ignored(samples)";\n  prefab scale(samples, 3) -> second\n}\n// untouched footer\n';
  const e = engine();
  let discoveries = 0;
  const discover = e.discover.bind(e);
  e.discover = text => { discoveries++; return discover(text); };
  const items = e.instances(source);
  assert.equal(discoveries, 1);
  assert.equal(items.length, 2);
  assert.deepEqual(items.map(item => item.options.factor), ['2', '3']);
  items[0].options.factor = '999';
  assert.equal(e.inspect(source, items[0].start).options.factor, '2');
  const edits = items.map(item => e.transform(source, item.start, 'backprop'));
  assert.equal(edits[0].start, items[0].start);
  assert.equal(edits[1].end, items[1].end);
  let edited = source;
  for (const edit of [...edits].reverse()) edited = apply(edited, edit);
  assert.equal(edited, source.slice(0, edits[0].start) + edits[0].text
    + source.slice(edits[0].end, edits[1].start) + edits[1].text + source.slice(edits[1].end));
  const current = e.instances(edited);
  assert.deepEqual(current.map(item => item.options.factor), ['2', '3']);
  assert.match(edited, /__pf1_compute/);
  assert.match(edited, /__pf2_compute/);
  edited = editVisible(edited, 'pf1_value * (2)', 'pf1_value * (7)');
  assert.deepEqual(e.instances(edited).map(item => item.options.factor), ['7', '3']);
  const before = edited;
  const edit = e.transform(before, current[0].start, 'postprop');
  edited = apply(before, edit);
  assert.equal(edited.slice(0, edit.start), before.slice(0, edit.start));
  assert.equal(edited.slice(edit.start + edit.text.length), before.slice(edit.end));
  assert.equal(e.instances(edited)[1].options.factor, '3');
});

test('indented events preserve margins and round-trip all four levels after reformatting', () => {
  const prefix = '// keep before\nstep update {\n\tonInput gain {\n\t    ';
  const suffix = '  // keep after invocation\n\t}\n}\n// keep footer\n';
  let source = prefix + 'prefab scale(samples, 2) -> values' + suffix;
  const options = engine().inspect(source, source.indexOf('prefab')).options;
  const transition = direction => {
    const before = source;
    const candidate = engine().instances(source)[0];
    const lineStart = source.lastIndexOf('\n', candidate.start - 1) + 1;
    const indentation = /^[ \t]*/.exec(source.slice(lineStart, candidate.start))[0];
    const edit = engine().transform(source, candidate.start, direction);
    const regions = InlineWgsl.regions(edit.text);
    let position = 0;
    for (const [index, line] of edit.text.split('\n').entries()) {
      if (index && !regions.some(region => position >= region.contentStart && position <= region.contentEnd)) assert.ok(line.startsWith(indentation), JSON.stringify(line));
      position += line.length + 1;
    }
    source = apply(source, edit);
    assert.equal(source.slice(0, edit.start), before.slice(0, edit.start));
    assert.equal(source.slice(edit.start + edit.text.length), before.slice(edit.end));
    assert.equal(source.slice(-suffix.length), suffix);
    return edit.level;
  };
  const reformat = () => {
    const item = engine().instances(source)[0];
    const begin = source.indexOf('*/', item.start) + 2;
    const end = source.indexOf('/* @prefab:end */', begin);
    const original = source.slice(begin, end);
    const regions = InlineWgsl.regions(original);
    let position = 0;
    const body = original.split('\n').map((line, i) => {
      const quoted = regions.some(region => position <= region.contentEnd && position + line.length >= region.contentStart);
      position += line.length + 1;
      return line.trim() && !quoted ? (i % 2 ? '\t  ' : '      ') + line.trim() + '  \t' : line;
    }).join('\n');
    source = source.slice(0, begin) + body + source.slice(end);
    assert.equal(engine().instances(source).length, 1);
    assert.equal(engine().instances(source)[0].options.factor, '2');
  };
  for (const level of [2, 1, 0]) { assert.equal(transition('backprop'), level); reformat(); }
  for (const level of [1, 2, 3]) { assert.equal(transition('postprop'), level); reformat(); }
  const current = engine().instances(source)[0];
  assert.deepEqual(current.options, options);
  assert.match(engine().expand(source), /factor: f32 = 2/);
});

test('layout tolerance preserves whitespace inside quoted and multiline data', () => {
  const definitions = [{ family: 'quoted', positional: ['input'], required: ['input'], defaults: { output: 'result' }, levels: {
    0: 'compute {{id}} {\n  wgsl: `//  KEEP  EXACT  \n  //  KEEP INDENT AND TAIL  \nkernelOutput[id.x] = 1.0;`\n  input: {{input}}\n  output: {{output}}\n}',
  } }];
  const e = new PrefabEngine(ts, definitions);
  const source = 'step update {\n    prefab quoted(samples)\n}';
  const edit = e.transform(source, source.indexOf('prefab'), 'backprop');
  assert.match(edit.text, /`\/\/  KEEP  EXACT  \n  \/\/  KEEP INDENT AND TAIL  \nkernelOutput\[id.x\] = 1\.0;`/);
  const expanded = apply(source, edit);
  assert.equal(e.instances(expanded)[0].level, 0);
  const margined = expanded.replace('    compute', '\tcompute').replace('    input:', '\t\tinput:').replace('input: samples', 'input: samples  \t');
  assert.equal(e.instances(margined)[0].level, 0);
  assert.throws(() => e.instances(margined.replace('KEEP  EXACT', 'KEEP EXACT')), /unsupported structural edit/);
  assert.throws(() => e.instances(margined.replace('  //  KEEP INDENT', ' //  KEEP INDENT')), /unsupported structural edit/);
  assert.throws(() => e.instances(margined.replace('AND TAIL  \n', 'AND TAIL \n')), /unsupported structural edit/);
  assert.throws(() => e.instances(margined.replace('KEEP  EXACT  \n', 'KEEP  EXACT  \n\n')), /unsupported structural edit/);
});

test('structural edits and unsafe options fail without losing edits', () => {
  const source = atLevel('prefab scale(samples, 2) -> values', 2);
  const structural = editVisible(source, 'function:', 'unexpected:');
  assert.throws(() => move(structural, 'postprop'), /unsupported structural edit.*no edits were discarded/);
  assert.ok(structural.includes('unexpected:'));
  const extra = editVisible(source, '\n}', '\n  run: false\n}');
  assert.throws(() => move(extra, 'postprop'), /structural edit/);
  assert.throws(() => engine().expand('prefab scale(samples, process.exit())'), /Unsafe/);
  assert.throws(() => engine().expand('prefab scale(samples, (()=>42)())'), /Unsafe/);
  assert.throws(() => engine().expand('prefab scale(samples, (factor = 5))'), /Unsafe/);
  assert.throws(() => engine().expand('prefab scale(samples, 2) { multiplier: 3 }'), /Duplicate/);
  assert.throws(() => engine().expand('prefab scale(samples) { typo: 4 }'), /Unknown/);
  assert.throws(() => engine().expand('prefab scale(samples) { workgroupSize: 0 }'), /workgroupSize/);
  assert.throws(() => engine().expand('prefab map(samples, console.log(value))'), /Unsafe/);
  assert.throws(() => engine().expand('prefab map(samples, freeCapture * value)'), /map supports/);
  assert.throws(() => engine().transform('compute raw {\n function: value => value\n}', 3, 'postprop'), /Raw DSL is not inferred/);
  assert.throws(() => move(atLevel('prefab scale(samples)', 0), 'backprop'), /most explicit/);
  assert.throws(() => move('prefab scale(samples)', 'postprop'), /most concise/);
  assert.throws(() => engine().inspect(source.replace('v1 ', 'v2 '), 0), /version/);
  assert.throws(() => engine().inspect(source.replace('/* @prefab:end */', ''), 0), /Missing prefab end/);
});

test('shader edits are preserved explicitly through concise form, never replaced by defaults', () => {
  for (const invocation of ['prefab scale(samples, 2) -> values', 'prefab render-bars(samples, canvas)']) {
    let source = atLevel(invocation, 1);
    source = editVisible(source, invocation.includes('render') ? '0.1, 0.8, 0.55' : 'params.factor + params.offset', invocation.includes('render') ? '0.9, 0.2, 0.3' : 'params.factor - params.offset');
    source = move(move(source, 'postprop'), 'postprop');
    assert.ok(engine().inspect(source, 0).options.shader);
    source = move(move(move(source, 'backprop'), 'backprop'), 'backprop');
    assert.match(engine().expand(source), invocation.includes('render') ? /0.9, 0.2, 0.3/ : /params.factor - params.offset/);
  }
});

test('multiple instances have collision-free generated identifiers and independent options', () => {
  let source = 'let __pf1 = 42;\nprefab scale(samples, 2) -> a\nprefab scale(samples, 3) -> b';
  const first = engine().transform(source, source.indexOf('prefab'), 'backprop'); source = apply(source, first);
  const second = engine().transform(source, source.lastIndexOf('prefab scale'), 'backprop'); source = apply(source, second);
  assert.match(visible(source), /__pf2_compute/);
  assert.match(source, /__pf3_compute/);
  const expanded = engine().expand(source);
  assert.match(expanded, /factor: f32 = 2/); assert.match(expanded, /factor: f32 = 3/);
  assert.match(expanded, /output: a/); assert.match(expanded, /output: b/);
  assert.equal(engine().expand('prefab scale(samples)'), engine().expand('prefab scale(samples)'));
  assert.throws(() => engine().expand(atLevel('prefab scale(samples)', 2) + '\n' + atLevel('prefab scale(samples)', 2)), /Duplicate tracked/);
  const registry = [{ family: 'pair', required: ['input'], positional: ['input'], levels: { 0: 'prefab scale({{input}}, 2) -> first\nprefab scale({{input}}, 3) -> second' } }];
  const composed = new PrefabEngine(ts, registry).expand('prefab scale(samples, 4) -> outside\nprefab pair(samples)');
  const names = [...composed.matchAll(/^compute (\w+) \{/gm)].map(match => match[1]);
  assert.equal(new Set(names).size, 3);
});

test('complete WGSL workgroup edits transfer to dispatch, and normalized/tagged shader options are static', () => {
  let source = atLevel('prefab scale(samples, 2) -> result', 0);
  source = editVisible(source, '@workgroup_size(64)', '@workgroup_size(32)');
  assert.equal(engine().inspect(source, 0).options.workgroupSize, '32');
  assert.equal(engine().inspect(source, 0).options.shader, undefined);
  assert.match(move(source, 'postprop'), /workgroupSize: 32/);
  const shader = 'kernelOutput[id.x] = f32(kernelInput[id.x]) + 7.0;';
  for (const literal of [JSON.stringify(shader), `wgsl(${JSON.stringify(shader)}, "source:2")`, `wgsl\`${shader}\``]) {
    const input = `prefab scale(samples) -> result { shader: ${literal} }`;
    assert.equal(engine().inspect(input, 0).options.shader, JSON.stringify(shader));
    assert.match(engine().expand(input), /\+ 7\.0/);
  }
  assert.throws(() => engine().expand('prefab scale(samples) { shader: wgsl(process.exit()) }'), /literal WGSL/);
  assert.throws(() => engine().expand('prefab scale(samples) { shader: wgsl`shader ${process.exit()}` }'), /interpolation/);
});

test('all families emit parser-compatible DSL at each explicit level', () => {
  const examples = ['prefab map(samples, Math.sin(value) + index / 10) -> mapped', 'prefab combine(samples, other) -> combined { operation: "multiply" }', 'prefab normalize(samples, -2, 5) -> normalized', 'prefab render-bars(samples, canvas)', 'prefab signal-viewer(samples, canvas) -> normalized { min: -2 max: 5 }'];
  for (const invocation of examples) for (let level = 0; level <= 3; level++) {
    const source = atLevel(invocation, level);
    const code = emit(level === 3 ? engine().expand(source) : visible(source).trim());
    assert.match(code, /computeRuntime\.(?:create|fromWGSL|render)/);
    assert.doesNotMatch(code, /\.read\(/);
    if (invocation.includes('signal-viewer')) assert.match(code, /reads: \(\{ values: normalized \}\)/);
  }
});

test('curated examples ship persistent tracked sources at all levels, including named render output', () => {
  const examples = createPrefabExamples(ts);
  assert.equal(examples.length, 24);
  for (const example of examples) {
    const item = engine().inspect(example.source, 0);
    assert.equal(item.family, example.family);
    assert.equal(item.level, example.level);
    assert.match(emit(engine().expand(example.source)), /computeRuntime\.(?:fromWGSL|render)/);
  }
  assert.match(engine().expand('prefab render-bars(samples, canvas) -> bars'), /renderGPU bars/);
});

test('explicit examples expose multiline WGSL and normalize without creating hidden shader overrides', () => {
  for (const example of createPrefabExamples(ts)) {
    const before = engine().inspect(example.source, 0);
    if (example.level <= 1) {
      assert.match(visible(example.source), /wgsl: wgsl`\n/);
      assert.ok(InlineWgsl.regions(example.source).some(region => region.source.includes('\n')));
    }
    if (example.level === 0) assert.match(visible(example.source), /`\.text\.split\(/);
    const normalized = InlineWgsl.normalize(example.source);
    const after = engine().inspect(normalized, 0);
    assert.deepEqual(after.options, before.options);
    assert.equal(after.options.shader, undefined);
    assert.equal(after.options.renderShader, undefined);
    assert.equal(engine().expand(normalized), engine().expand(example.source));
    assert.doesNotThrow(() => emit(InlineWgsl.normalize(engine().expand(normalized))));
  }
  const shader = '// literal `tick` and ${notCode}\nkernelOutput[id.x] = f32(kernelInput[id.x]) + 7.0;';
  const invocation = `prefab scale(samples) -> result { shader: ${JSON.stringify(shader)} }`;
  for (const level of [0, 1, 2]) {
    const source = atLevel(invocation, level);
    assert.match(visible(source), /wgsl: wgsl`\n/);
    assert.equal(InlineWgsl.regions(source)[0].source, '\n' + shader + '\n');
    assert.equal(engine().inspect(InlineWgsl.normalize(source), 0).options.shader, JSON.stringify(shader));
    assert.match(engine().expand(InlineWgsl.normalize(source)), /\+ 7\.0/);
  }
});

test('level-zero tracked sources reconcile padding after the normalized shader host-line suffix', () => {
  for (const invocation of ['prefab scale(samples, gain) -> values', 'prefab render-bars(samples, canvas) -> bars', 'prefab signal-viewer(samples, canvas) -> viewed { min: -1 max: 1 }']) {
    const source = atLevel(invocation, 0);
    const normalized = InlineWgsl.normalize(source);
    assert.match(normalized, /wgsl\([^\n]+\)\.text\.split\([^\n]+\)\[1\]\n{2,}/);
    assert.deepEqual(engine().inspect(normalized, 0).options, engine().inspect(source, 0).options);
    assert.equal(engine().expand(normalized), engine().expand(source));
    assert.equal(engine().inspect(move(normalized, 'postprop'), 0).level, 1);
    const edited = normalized.replace(/\[1\]\n/, '[1]\n  unexpected: 1\n');
    assert.throws(() => engine().expand(edited), /structural edit/);
  }
  const shader = '// first paragraph\n\n// second paragraph\nkernelOutput[id.x] = f32(kernelInput[id.x]);';
  const source = atLevel(`prefab scale(samples) { shader: ${JSON.stringify(shader)} }`, 0);
  const normalized = InlineWgsl.normalize(source);
  assert.equal(engine().inspect(normalized, 0).options.shader, JSON.stringify(shader));
  assert.equal(InlineWgsl.regions(engine().expand(normalized))[0].source, '\n' + shader + '\n');
});

test('full current DSL parser accepts expanded prefabs and tracked lower levels inside events', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'prefab-parser-'));
  try {
    globalThis.window ??= {};
    globalThis.document ??= { createElement: () => ({}), getElementById: () => null, querySelector: () => null };
    globalThis.WebGL2RenderingContext ??= new Proxy({}, { get: () => 0 });
    const parserRoot = path.join(root, 'WebGL/parser');
    const { registryEntry } = require('./registry-loader.cjs');
    const { DetailedParser } = bundle(await registryEntry(path.join(parserRoot, 'webglParser.ts'), parserRoot), parserRoot);
    for (let level = 0; level <= 3; level++) {
      const invocation = atLevel('prefab scale(samples, 2) -> values', level);
      const body = level === 3 ? engine().expand(invocation) : invocation;
      const result = await DetailedParser.transpileToFile(`<Pre/>\nlet samples=[1,2,3]\n${body}\n<Pos>`, path.join(temp, `level${level}.ts`));
      assert.match(result, /computeRuntime\.(?:create|fromWGSL)/);
      assert.match(result, /values =/);
    }
    const event = 'html "view.html"\ngain = Slider "gain" 0:10\nlet samples=[1,2]\nonInput gain {\nprefab scale(samples, 3) -> values\n}\n';
    const result = await DetailedParser.transpileToFile(engine().expand(event), path.join(temp, 'event.ts'));
    assert.match(result, /gain.on\("input"/);
    assert.match(result, /computeRuntime.fromWGSL/);
  } finally { await fs.rm(temp, { recursive: true, force: true }); }
});

test('GPU numeric equivalence for every level and composed render uses the actual GPU result', async t => {
  let native;
  try { native = await import('webgpu'); } catch (error) { t.skip(`Native WebGPU unavailable: ${error.message}`); return; }
  const backend = native.create([]);
  const adapter = await backend.requestAdapter();
  if (!adapter) { t.skip('No native GPU adapter'); return; }
  const device = await adapter.requestDevice();
  const gpu = new WebGPUMan(device);
  const runtime = new ComputeRuntime(gpu);
  const AsyncFunction = Object.getPrototypeOf(async function() {}).constructor;
  const errors = [];
  device.addEventListener('uncapturederror', event => errors.push(event.error.message));
  const samples = new Float32Array([-2, 0, 2, 4]);
  const other = new Float32Array([3, 4, 5, 6]);
  const cases = [
    ['prefab scale(samples, 3) -> result { offset: 2 workgroupSize: 32 }', [-4, 2, 8, 14]],
    ['prefab map(samples, Math.abs(value) + index) -> result', [2, 1, 4, 7]],
    ['prefab combine(samples, other) -> result { operation: "multiply" }', [-6, 0, 10, 24]],
    ['prefab normalize(samples, -2, 4) -> result', [0, 1/3, 2/3, 1]],
    ['prefab scale(samples, value) -> result { offset: index }', [-4, 2, 8, 14]],
    ['prefab scale(samples) -> result { shader: "kernelOutput[id.x] = f32(kernelInput[id.x]) + 7.0;" }', [5, 7, 9, 11]],
  ];
  try {
    for (const [invocation, expected] of cases) for (let level = 0; level <= 3; level++) {
      const source = atLevel(invocation, level);
      const code = emit(level === 3 ? engine().expand(source) : visible(source).trim());
      const output = await new AsyncFunction('computeRuntime', 'samples', 'other', 'value', 'index', 'wgsl', `${code}\nreturn result;`)(runtime, samples, other, 3, 2, wgsl);
      assert.equal(output.gpu, gpu);
      const actual = Array.from(await output.read());
      for (const [i, value] of actual.entries()) assert.ok(Math.abs(value - expected[i]) < 1e-5, `${invocation} level ${level} element ${i}: ${value}`);
    }
    // Offscreen target avoids DOM/canvas dependencies, while using the real renderer.
    const target = gpu.texture({ size: [16, 16], format: 'rgba8unorm' });
    for (let level = 0; level <= 3; level++) {
      const source = atLevel('prefab render-bars(samples, canvas) { width: 16 height: 16 gap: 0 gain: 0.25 }', level);
      let code = emit(level === 3 ? engine().expand(source) : visible(source).trim());
      code = code.replace(/canvas: \(canvas\),?/g, 'draw: {target},');
      const renderer = await new AsyncFunction('computeRuntime', 'samples', 'canvas', 'target', 'wgsl', `${code}\nreturn __pf1_render;`)(runtime, samples, undefined, target, wgsl);
      const pixels = await target.read();
      assert.ok(pixels.some((v, i) => i % 4 === 1 && v > 150), `No standalone bars at level ${level}`);
      assert.equal(renderer.program.buffer('values').length, samples.length);
    }
    for (let level = 0; level <= 3; level++) {
      const source = atLevel('prefab signal-viewer(samples, canvas) -> result { min: -2 max: 4 width: 16 height: 16 gap: 0 }', level);
      let code = emit(level === 3 ? engine().expand(source) : visible(source).trim());
      code = code.replace(/canvas: \(canvas\),?/g, 'draw: {target},');
      const output = await new AsyncFunction('computeRuntime', 'samples', 'canvas', 'target', 'wgsl', `${code}\nreturn {result, renderer: __pf1_bars_render};`)(runtime, samples, undefined, target, wgsl);
      assert.equal(output.renderer.program.buffer('values'), output.result);
      const pixels = await target.read();
      assert.ok(pixels.some((v, i) => i % 4 === 1 && v > 150), `No green bars at level ${level}`);
      assert.ok(pixels.some((v, i) => i % 4 === 1 && v < 50), `No background at level ${level}`);
    }
    assert.deepEqual(errors, []);
  } finally { await runtime.dispose(); gpu.dispose(); device.destroy(); assert.ok(backend); }
});
