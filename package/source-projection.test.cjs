const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const esbuild = require('esbuild');
const ts = require('typescript');
const { loadParser } = require('../dist/runner.cjs');
const { generateHTML } = require('../dist/lib/html.js');

// Bundle only the new modules in memory; integration/build output belongs to the caller.
const bundle = esbuild.buildSync({
  stdin: {
    contents: 'export * from "./VerbatimTypeScript.ts"; export * from "./SourceProjection.ts";',
    resolveDir: path.join(__dirname, '../src/dependencies/Code/DSL'), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'cjs', external: ['typescript'],
});
const library = { exports: {} };
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(require, library, library.exports);
const { SourceProjection: P, VerbatimTypeScript: V } = library.exports;

function apply(source, edits) {
  let result = source;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  return result;
}

/** Minimal deterministic full-document compiler exercising the real generic-marker contract. */
async function compile(source) {
  const lines = V.protect(source, ts).split(/\r?\n/);
  const output = ['declare const htmlUI: any, computeRuntime: any, sink: any, gpu: any;'];
  const closing = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('//')) continue;
    const raw = V.decodeLine(line);
    if (raw !== undefined) { output.push(raw); continue; }
    let match;
    if ((match = /^<([A-Za-z_][\w-]*)\/?\s*>$/.exec(line))) { output.push(`//<${match[1]}>`, `//</${match[1]}>`); continue; }
    if (/^html\b/.test(line)) continue;
    if ((match = /^emit\s+(.+?);?$/.exec(line))) { output.push(`sink(${match[1].replace(/;$/, '')});`); continue; }
    if ((match = /^(\w+)\s*=\s*Slider\s+("[^"]+")/.exec(line))) { output.push(`var ${match[1]} = htmlUI.control("Slider", ${match[2]}, {});`); continue; }
    if ((match = /^step\s+(\w+)\s*\{$/.exec(line))) { output.push(`var ${match[1]} = htmlUI.step("${match[1]}", async (event) => {`); closing.push('});'); continue; }
    if ((match = /^event\s+(\w+)\s+("[^"]+")\s*\{$/.exec(line))) { output.push(`${match[1]}.on(${match[2]}, async (event) => {`); closing.push('});'); continue; }
    if ((match = /^task\s+(\w+)\s*\{$/.exec(line))) { output.push(`async function ${match[1]}() {`); closing.push('}'); continue; }
    if (/^(?:if|else|try|catch|finally)\b.*\{$/.test(line)) { output.push(line); closing.push('}'); continue; }
    if (line === '}') { output.push(closing.pop() ?? '}'); continue; }
    if (/^(?:compute|renderGPU|drawTriangles|program)\b/.test(line) && line.endsWith('{')) {
      let depth = 1;
      while (++i < lines.length && depth) {
        for (const token of library.exports.dslTokens(lines[i], ts)) {
          if (token.text === '{') depth++;
          if (token.text === '}') depth--;
        }
      }
      i--;
      output.push('await gpu.run();'); continue;
    }
    if ((match = /^(\w+)\s*=\s*(.+?);?$/.exec(line))) { output.push(`var ${match[1]} = ${match[2].replace(/;$/, '')};`); continue; }
    if ((match = /^use\s+(\w+)$/.exec(line))) { output.push(`computeRuntime.use(${match[1]});`); continue; }
    throw new Error(`Unsupported test DSL: ${line}`);
  }
  return output.join('\n');
}

test('verbatim protects nested templates, loops, comments and real regex brace syntax losslessly', () => {
  const raw = [
    '',
    'const pattern = /[{}]\\/typescript \\{/g;',
    'const ratio = 12 / 3;',
    'for (let i = 0; i < 2; i++) {',
    '  const template = `outside ${`inside ${/[}]/.test("}") ? "}" : "{"}`} tail`;',
    '  if (i) /[{}]/.test(template);',
    '  // } -> DSL comment stripping must never run here',
    '  /* { typescript { broken } */',
    '}',
    'const unicode = "\ud83d\ude80\ud800";',
    '',
  ].join('\r\n');
  const source = `// unchanged\r\ntypescript {${raw}}\r\nemit 42`;
  const protectedSource = V.protect(source, ts);
  assert.equal(protectedSource.split('\n').length, source.split('\n').length);
  assert.deepEqual(protectedSource.match(/\r\n/g), source.match(/\r\n/g));
  assert.equal(V.decodeLine(protectedSource.split('\r\n')[1]), raw);
  assert.equal(V.protect(protectedSource, ts), protectedSource);
  const regions = V.regions(source, ts);
  assert.equal(regions.length, 1);
  assert.equal(source.slice(regions[0].contentStart, regions[0].contentEnd), raw);
  assert.equal(source.slice(regions[0].end), '\r\nemit 42');
  assert.equal(V.decodeLine('emit 4'), undefined);
});

test('verbatim ignores lookalikes in comments, strings, templates and regex literals', () => {
  const source = [
    '// typescript { broken', '/* typescript { broken } */',
    'const text = "typescript { broken }";',
    'const template = `typescript { ${`typescript { nested }`} broken }`;',
    'const regexp = /typescript { [}]/;',
    'object.typescript { notAnEscape }',
  ].join('\n');
  assert.equal(V.protect(source, ts), source);
  assert.throws(() => V.protect('typescript { if (true) { const x = 1; }', ts), /Unclosed|Invalid/);
  assert.throws(() => V.protect('typescript { const = ; }', ts), /Invalid/);
  assert.equal(V.regions('typescript { }\ntypescript { const x = {}; }', ts).length, 2);
});

test('inspect collects real declarations/control IDs/kernel/step names without leaking callback locals', () => {
  const code = [
    'var gain = htmlUI.control("Slider", "gain-control", {});',
    'let {a, inner: [b]} = source;',
    'var wave = computeRuntime.kernel("program:wave", {}, () => ({}));',
    'var refresh = htmlUI.step("refresh", async () => { var privateVar = 1; });',
    'if (true) { var shared = 1; let local = 2; }',
    'function helper() { var hidden = htmlUI.control("Button", "fake", {}); }',
    'class Widget {}',
    'for (var cursor = 0; cursor < 1; cursor++) {}',
    'const fake = "var nope = htmlUI.control(\\"Button\\", \\"nope\\", {})";',
    '// var commented = computeRuntime.kernel("fake")',
    'assigned = htmlUI.control("Output", "result", {});',
  ].join('\n');
  const info = V.inspect(code, ts);
  assert.deepEqual(info.declared, ['gain', 'a', 'b', 'wave', 'refresh', 'shared', 'helper', 'Widget', 'cursor', 'fake']);
  assert.deepEqual(info.controls, [{ name: 'gain', kind: 'Slider', id: 'gain-control' }, { name: 'assigned', kind: 'Output', id: 'result' }]);
  assert.deepEqual(info.kernels, ['wave']);
  assert.deepEqual(info.steps, ['refresh']);
});

const nested = [
  '<Pre/>', 'gain = Slider "gain" 0:1', 'step refresh {', '  emit 2',
  '  event gain "change" {', '    emit 5', '    emit 8', '  }', '}', '<Pos>', '',
].join('\n');

test('candidate ranges select nested event/step statements independently, including indentation cursors', () => {
  for (const text of ['emit 2', 'emit 5', 'emit 8']) {
    const offset = nested.indexOf(text);
    const owner = P.find(nested, offset + 2, ts);
    assert.equal(nested.slice(owner.start, owner.end), text);
    assert.deepEqual(P.find(nested, nested.lastIndexOf('\n', offset) + 1, ts), owner);
  }
  const event = P.find(nested, nested.indexOf('event'), ts);
  assert.equal(nested.slice(event.start, event.end), 'event gain "change" {\n    emit 5\n    emit 8\n  }');
  const step = P.find(nested, nested.indexOf('step'), ts);
  assert.equal(step.kind, 'block');
  assert.equal(P.candidates(nested, nested.indexOf('emit 5')).length, 3);
  assert.equal(P.find(nested, 0), undefined);
});

test('buffered options/uniforms select draw, compute or render owner, not non-executable fields', () => {
  for (const header of ['drawTriangles mesh', 'compute job', 'renderGPU view', 'program wave', 'resource image']) {
    const source = `${header} {\n  uniforms {\n    gain: {gain}\n  }\n  count: 4\n}`;
    const owner = P.find(source, source.indexOf('gain:') + 2);
    assert.equal(owner.start, 0);
    assert.equal(owner.end, source.length);
    assert.equal(P.candidates(source).length, 1);
  }
});

test('compound block clauses belong to the full executable owner while their child operations remain local', async () => {
  for (const source of [
    'if (true) {\n emit 2\n}\nelse if (false) {\n emit 3\n}\nelse {\n emit 5\n}',
    'try {\n emit 2\n}\ncatch (error) {\n emit 3\n}\nfinally {\n emit 5\n}',
    'task reload {\n emit 2\n emit 5\n}',
  ]) {
    const block = P.find(source, 0);
    assert.equal(block.end, source.length);
    assert.equal(P.find(source, source.indexOf('emit 5')).label, 'emit 5');
    const [edit] = await P.project(source, [block], compile);
    assert.equal(P.originalView(edit.text), source);
    assert.equal((await P.restore(edit.text, 0)).text, source);
    for (const name of ['else', 'catch', 'finally']) if (source.includes(name)) assert.equal(P.find(source, source.indexOf(name)).end, source.length);
  }
});

test('source candidates do not manufacture executable units from string/comment/template contents', () => {
  const source = '// event fake "click" {\n/* step fake { emit 3 } */\nconst text = `event nope { ${"}"} }`;\nconst expr = /{emit 2}/;\nemit 9';
  const owners = P.candidates(source);
  assert.equal(owners.length, 3);
  assert.equal(P.find(source, source.indexOf('event fake')), undefined);
  assert.equal(owners.some(owner => owner.label.startsWith('event')), false);
});

test('multi-selection uses one compile and returns independent atomic edits with unchanged exterior', async () => {
  let calls = 0;
  const ranges = ['emit 2', 'emit 8'].map(text => P.find(nested, nested.indexOf(text)));
  const edits = await P.project(nested, ranges, async source => { calls++; return compile(source); });
  assert.equal(calls, 1);
  assert.equal(edits.length, 2);
  assert.deepEqual(edits.map(({start, end}) => ({start, end})), ranges.map(({start, end}) => ({start, end})));
  assert.equal(edits[0].text.includes('sink(2);'), true);
  assert.equal(edits[0].text.includes('sink(8);'), false);
  const projected = apply(nested, edits);
  assert.equal(projected.slice(0, edits[0].start), nested.slice(0, edits[0].start));
  assert.equal(P.originalView(projected), nested);
  const first = P.inspectProjection(projected, projected.indexOf('typescript'));
  assert.equal(first.original, 'emit 2'); assert.equal(first.unchanged, true);
  assert.equal(first.rawTS, 'sink(2);');
  assert.equal(P.find(projected, projected.indexOf('sink(2)')), undefined);
  assert.match(projected, /event gain "change" \{\n    emit 5\n/);
  // Simulate save/reopen by rebuilding state from just the persisted text.
  const restoredEdits = [];
  for (const region of V.regions(projected, ts)) restoredEdits.push(await P.restore(projected, region.start));
  assert.equal(apply(projected, restoredEdits), nested);
});

test('event/step and arbitrary complete tracked regions project without family-specific compilation', async () => {
  const step = P.find(nested, nested.indexOf('step'));
  const [edit] = await P.project(nested, [step], compile);
  const projected = apply(nested, [edit]);
  const info = P.inspectProjection(projected, edit.start);
  assert.match(info.rawTS, /htmlUI.step/);
  assert.match(info.rawTS, /gain.on/);
  assert.equal(apply(projected, [await P.restore(projected, edit.start)]), nested);
  const prefab = '// prefab tracked region\ngain = Slider "gain" 0:1\nemit 3\n// end prefab';
  const [whole] = await P.project(prefab, [{ start: 0, end: prefab.length }], compile);
  assert.equal(P.originalView(whole.text), prefab);
  assert.equal(V.inspect(P.inspectProjection(whole.text, 0).rawTS, ts).controls[0].name, 'gain');
  const insideEvent = 'event gain "change" {\n// prefab start\nemit 3\nemit 7\n// prefab end\n}';
  const tracked = { start: insideEvent.indexOf('// prefab start'), end: insideEvent.indexOf('\n}') };
  const [inner] = await P.project(insideEvent, [tracked], compile);
  assert.equal(P.originalView(apply(insideEvent, [inner])), insideEvent);
});

test('cursor projections deduplicate cursors on one owner and preserve UTF-16/CRLF source ranges', async () => {
  const source = '// \ud83d\ude80 outside\r\nemit 7\r\nemit 9\r\n';
  const offset = source.indexOf('emit 7');
  const edits = await P.project(source, [{ start: offset, end: offset }, { start: offset + 2, end: offset + 2 }], compile);
  assert.equal(edits.length, 1);
  assert.equal(edits[0].start, offset);
  const projected = apply(source, edits);
  assert.equal(P.originalView(projected), source);
  assert.equal(apply(projected, [await P.restore(projected, offset)]), source);
  await assert.rejects(P.project(source, [{start: 4, end: 4}], compile), /surrogate/);
});

test('compile-time-only operations, overlaps, partial tokens/options, missing anchors and compile failure are atomic refusals', async () => {
  const source = 'html "template.html"\nemit 4\nemit 5';
  let calls = 0;
  await assert.rejects(P.project(source, P.candidates(source), async text => { calls++; return compile(text); }), /no executable TypeScript/);
  assert.equal(calls, 1);
  await assert.rejects(P.project(nested, [P.find(nested, nested.indexOf('step')), P.find(nested, nested.indexOf('emit 5'))], compile), /overlap/);
  await assert.rejects(P.project('emit 4', [{ start: 1, end: 6 }], compile), /token/);
  const buffered = 'drawTriangles mesh {\n count: 4\n}';
  await assert.rejects(P.project(buffered, [{ start: buffered.indexOf('count:'), end: buffered.indexOf('4') + 1 }], compile), /owner/);
  await assert.rejects(P.project('emit 4', [{ start: 0, end: 6 }], async () => 'sink(4);'), /anchor/);
  await assert.rejects(P.project('emit 4', [{ start: 0, end: 6 }], async () => { throw Error('compiler failed'); }), /compiler failed/);
  assert.equal(source, 'html "template.html"\nemit 4\nemit 5');
});

test('literal and identifier edits restore only after unique mapping and full-document recompile proof', async () => {
  for (const [original, before, after, restored] of [
    ['emit 13', '13', '17', 'emit 17'],
    ['emit samples', 'samples', 'values', 'emit values'],
    ['emit "before"', '"before"', '"after"', 'emit "after"'],
    ['emit true', 'true', 'false', 'emit false'],
  ]) {
    const [edit] = await P.project(original, [{ start: 0, end: original.length }], compile);
    const info = P.inspectProjection(edit.text, 0);
    const bodyStart = edit.text.indexOf(info.rawTS, info.contentStart);
    const edited = edit.text.slice(0, bodyStart) + info.rawTS.replace(before, after) + edit.text.slice(bodyStart + info.rawTS.length);
    assert.equal(P.inspectProjection(edited, 0).unchanged, false);
    const restoredEdit = await P.restore(edited, 0, compile);
    assert.equal(restoredEdit.text, restored);
    assert.equal(P.originalView(edited), original);
    await assert.rejects(P.restore(edited, 0), /compiler is required/);
  }
  const source = 'emit [13, samples]';
  const [edit] = await P.project(source, [{start: 0, end: source.length}], compile);
  const changed = edit.text.replace('sink([13, samples]);', 'sink([17, values]);');
  assert.equal((await P.restore(changed, 0, compile)).text, 'emit [17, values]');
});

test('unsafe, ambiguous, comment/whitespace and semantically different mutations retain raw TS', async () => {
  const [edit] = await P.project('emit 11', [{ start: 0, end: 7 }], compile);
  for (const replacement of ['sink(12 + 1);', 'sink(12); // keep me', 'sink( 12);', 'sink(11);\nsink(99);']) {
    const edited = edit.text.replace('sink(11);', replacement);
    await assert.rejects(P.restore(edited, 0, compile), /retained/);
    assert.equal(edited.includes(replacement), true);
  }
  const changed = edit.text.replace('sink(11);', 'sink(12);');
  await assert.rejects(P.restore(changed, 0, async text => (await compile(text)) + (text.includes('typescript') ? '\nsink(99);' : '')), /does not compile/);
  const [ambiguous] = await P.project('emit [11, 11]', [{start: 0, end: 13}], compile);
  await assert.rejects(P.restore(ambiguous.text.replace('sink([11, 11]);', 'sink([12, 11]);'), 0, compile), /uniquely/);
});

test('damaged metadata and existing projections are refused without stripping code', async () => {
  const [edit] = await P.project('emit 3', [{ start: 0, end: 6 }], compile);
  assert.throws(() => P.inspectProjection(edit.text.replace('__DSLProjection_v1', '__DSLProjection_v9'), 0), /Unsupported/);
  assert.throws(() => P.inspectProjection(edit.text.replace(/(v1\n)./, '$1z'), 0), /Damaged/);
  const info = P.inspectProjection(edit.text, 0);
  const encoded = /(__DSLProjection_v1\n)([\s\S]*?)\n\*\//.exec(edit.text);
  const snapshot = JSON.parse(library.exports.decodeCodeUnits(encoded[2].replace(/\n/g, '')));
  snapshot.original = 'emit 999';
  const damaged = edit.text.replace(encoded[2], library.exports.encodeCodeUnits(JSON.stringify(snapshot)));
  assert.throws(() => P.inspectProjection(damaged, 0), /checksum/);
  assert.equal(info.original, 'emit 3');
  await assert.rejects(P.project(edit.text, [{ start: 0, end: edit.text.length }], compile), /existing typescript/);
  await assert.rejects(P.restore('typescript { sink(1); }', 0), /No saved/);
  assert.equal(P.originalView('typescript { sink(1); }'), 'typescript { sink(1); }');
});

test('projection snapshots survive CRLF normalization on save and reopen', async () => {
  const original = 'event gain "change" {\n  emit 11\n}';
  const [edit] = await P.project(original, [{start: 0, end: original.length}], compile);
  const reopened = edit.text.replace(/\n/g, '\r\n');
  assert.equal(P.inspectProjection(reopened, 0).unchanged, true);
  assert.equal(P.originalView(reopened), original);
  assert.equal((await P.restore(reopened, 0)).text, original);
  const changed = reopened.replace('sink(11);', 'sink(12);');
  assert.equal((await P.restore(changed, 0, compile)).text, original.replace('11', '12'));
});

test('anchors cannot be spoofed by generated string/template/regex contents or preserved sections', async () => {
  const range = {start: 0, end: 6};
  await assert.rejects(P.project('emit 1', [range], async () => 'const fake = `//<__ProjectionStart_0>\n//</__ProjectionStart_0>\n//<__ProjectionEnd_0>\n//</__ProjectionEnd_0>`;'), /anchor/);
  await assert.rejects(P.project('emit 1', [range], async source => (await compile(source)).replace('//<__ProjectionStart_0>', '//<__ProjectionStart_0>\nsink(999);')), /preserved/);
  const collision = '// __ProjectionStart_0\nemit 1';
  const edits = await P.project(collision, [P.find(collision, collision.indexOf('emit'))], compile);
  assert.equal(P.originalView(apply(collision, edits)), collision);
});

/** Use packaged parser sources/registries, never a local override or the toy compiler above. */
async function realParser(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dnti-source-projection-'));
  const outPath = path.join(root, 'generated', 'projection.ts');
  t.after(async () => {
    try {
      await assert.rejects(fs.stat(outPath), { code: 'ENOENT' }, 'emitOnly must not write generated TypeScript');
    } finally {
      assert.equal(path.dirname(path.resolve(root)), path.resolve(os.tmpdir()));
      await fs.rm(root, {recursive: true, force: true});
    }
  });
  const { DetailedParser, localParser } = await loadParser(root);
  assert.equal(localParser, null, 'integration must exercise the packaged fallback');
  assert.equal(DetailedParser.supportsVerbatimTypeScript, true, 'build the package before running parser integration tests');
  const compiler = source => DetailedParser.transpileToFile(source, outPath, undefined, undefined, false, {}, [], [], { emitOnly: true });
  return { root, outPath, DetailedParser, compiler };
}

function generatedSyntax(code) {
  const file = ts.createSourceFile('projection-generated.ts', code, ts.ScriptTarget.Latest, true);
  assert.deepEqual(file.parseDiagnostics.map(diagnostic => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')), []);
  return ts.createPrinter({removeComments: true, newLine: ts.NewLineKind.LineFeed}).printFile(file);
}

async function projectOperation(source, needle, compiler) {
  const offset = source.indexOf(needle);
  assert.notEqual(offset, -1, `fixture must contain ${needle}`);
  const owner = P.find(source, offset);
  assert.ok(owner, `expected an executable owner for ${needle}`);
  const [edit] = await P.project(source, [owner], compiler);
  const projected = apply(source, [edit]);
  assert.equal(P.originalView(projected), source, 'projection must leave all unselected source identical');
  return { projected, edit, info: P.inspectProjection(projected, edit.start) };
}

test('real parser: projected Slider keeps onInput registration, array transfers and normalized HTML declarations', async t => {
  const { root, DetailedParser, compiler } = await realParser(t);
  const source = [
    'html "./page.html"', '<Pre/>', 'let factor=2', 'let values=[0,0]',
    'slider1=Slider "slider1" 0:0.1:10 => factor', 'number1=NumberSelect "number1" 0:20',
    'onInput slider1 {', ' factor<=slider1', ' values<=slider1,number1', ' log factor', '}', '<Pos>',
  ].join('\n');
  const baseline = await compiler(source);
  const { projected, edit, info } = await projectOperation(source, 'slider1=Slider', compiler);
  assert.deepEqual(V.inspect(info.rawTS, ts).controls, [{name: 'slider1', kind: 'Slider', id: 'slider1'}]);
  const emitted = await compiler(projected);
  assert.match(emitted, /import \{ HtmlUI \}/);
  assert.match(emitted, /slider1\.on\("input", async/);
  assert.match(emitted, /htmlUI\.readInto\(values, \[slider1, number1\]\)/);
  assert.equal(generatedSyntax(emitted), generatedSyntax(baseline));
  for (const view of [projected, DetailedParser.normalizeToggleLines(projected)]) {
    const document = DetailedParser.htmlDocument(view);
    assert.equal(document.template, './page.html');
    assert.deepEqual(document.controls.map(({name, kind, id}) => ({name, kind, id})), [
      {name: 'slider1', kind: 'Slider', id: 'slider1'}, {name: 'number1', kind: 'NumberSelect', id: 'number1'},
    ]);
  }
  const template = path.join(root, 'page.html'), destination = path.join(root, 'web', 'page.html');
  await fs.writeFile(template, '<!doctype html><html><head></head><body><Slider id="slider1"></Slider><NumberSelect id="number1"></NumberSelect></body></html>');
  await generateHTML({template, destination, script: path.join(root, 'projection.js'), controls: DetailedParser.htmlDocument(projected).controls});
  const html = await fs.readFile(destination, 'utf8');
  assert.match(html, /<input[^>]*type="range"[^>]*id="slider1"|<input[^>]*id="slider1"[^>]*type="range"/);
  assert.match(html, /<input[^>]*type="number"/);
  const changed = projected.replace(info.rawTS, info.rawTS.replace('"slider1"', '"edited-slider"'));
  assert.equal(DetailedParser.htmlDocument(DetailedParser.normalizeToggleLines(changed)).controls[0].id, 'edited-slider');
  assert.equal(apply(projected, [await P.restore(projected, edit.start)]), source);
});

test('real parser: projected mathematical program preserves kernel registration, uniforms and use/compute', async t => {
  const { compiler } = await realParser(t);
  const source = [
    '<Pre/>', 'let factor=2', 'let samples=[1,2,3]',
    'program scaled {', ' create wgsl (factor:f32,x:f32[]) => x[i]*factor', '}',
    'use scaled', 'uniforms{factor}', 'result=compute samples', '<Pos>',
  ].join('\n');
  const baseline = await compiler(source);
  const { projected, info } = await projectOperation(source, 'program scaled', compiler);
  assert.deepEqual(V.inspect(info.rawTS, ts).kernels, ['scaled']);
  const emitted = await compiler(projected);
  assert.match(emitted, /import \{ ComputeRuntime \}/);
  assert.match(emitted, /computeRuntime\.use\(scaled\)/);
  assert.match(emitted, /scaled\.uniforms/);
  assert.match(emitted, /computeRuntime\.compute\(\(samples\), \{\s*\}, "result"\)/);
  assert.equal((emitted.match(/var scaled\s*=/g) || []).length, 1);
  assert.equal(generatedSyntax(emitted), generatedSyntax(baseline));
});

test('real parser: full projected step remains declared and subsequent event step calls are awaited', async t => {
  const { compiler } = await realParser(t);
  const source = [
    '<Pre/>', 'let factor=2', 'let values=[0,0]', 'Slider "slider1" 0:10', 'NumberSelect "number1" 0:20',
    'step refresh {', ' values<=slider1,number1', ' factor<=slider1', ' log factor', '}',
    'onInput slider1 {refresh()}', '<Pos>',
  ].join('\n');
  const baseline = await compiler(source);
  const { projected, edit, info } = await projectOperation(source, 'step refresh', compiler);
  assert.deepEqual(V.inspect(info.rawTS, ts).steps, ['refresh']);
  assert.match(info.rawTS, /htmlUI\.readInto\(values, \[slider1, number1\]\)/);
  const emitted = await compiler(projected);
  assert.match(emitted, /slider1\.on\("input", async[\s\S]*await refresh\(\)/);
  assert.equal((emitted.match(/var refresh\s*=/g) || []).length, 1);
  assert.equal(generatedSyntax(emitted), generatedSyntax(baseline));
  assert.equal(apply(projected, [await P.restore(projected, edit.start)]), source);
});

test('real parser: independent assignment/log/array-transfer projections stay local inside an event in one compile', async t => {
  const { compiler } = await realParser(t);
  const source = [
    '<Pre/>', 'let factor=2', 'let values=[0,0]', 'Slider "slider1" 0:10', 'NumberSelect "number1" 0:20',
    'event slider1 "change" {', ' factor=17', ' log factor', ' values<=slider1,number1', ' log "untouched"', '}', '<Pos>',
  ].join('\n');
  const baseline = await compiler(source);
  const ranges = ['factor=17', 'log factor', 'values<='].map(needle => P.find(source, source.indexOf(needle)));
  let calls = 0;
  const edits = await P.project(source, ranges, text => { calls++; return compiler(text); });
  assert.equal(calls, 1);
  assert.equal(edits.length, 3);
  const projected = apply(source, edits);
  assert.match(projected, /log "untouched"/);
  assert.equal(P.originalView(projected), source);
  assert.equal(generatedSyntax(await compiler(projected)), generatedSyntax(baseline));
  const snapshots = V.regions(projected, ts).map(region => P.inspectProjection(projected, region.start));
  assert.deepEqual(snapshots.map(info => info.original), ['factor=17', 'log factor', 'values<=slider1,number1']);
  assert.match(snapshots[1].rawTS, /console\.log\(factor\)/);
  assert.match(snapshots[2].rawTS, /htmlUI\.readInto/);
  const restorations = [];
  for (const info of snapshots) restorations.push(await P.restore(projected, info.start));
  assert.equal(apply(projected, restorations), source);
});

test('real parser: edited projected literal restores only after full-document compiler verification', async t => {
  const { compiler } = await realParser(t);
  const source = '<Pre/>\nlet sentinel=0\nstep refresh {\n log 13\n}\nrefresh()\n<Pos>';
  const { projected, edit, info } = await projectOperation(source, 'log 13', compiler);
  const changed = projected.replace(info.rawTS, info.rawTS.replace('console.log(13)', 'console.log(17)'));
  assert.equal(P.inspectProjection(changed, edit.start).unchanged, false);
  let calls = 0;
  const restoration = await P.restore(changed, edit.start, text => { calls++; return compiler(text); });
  assert.equal(calls, 2, 'verify both actual raw and proposed restored full documents');
  const restored = apply(changed, [restoration]);
  assert.equal(restored, source.replace('log 13', 'log 17'));
  assert.equal(generatedSyntax(await compiler(changed)), generatedSyntax(await compiler(restored)));
  const unsafe = changed.replace('console.log(17)', 'console.log(17 + 1)');
  await assert.rejects(P.restore(unsafe, edit.start, compiler), /retained/);
});

test('real parser: projected backup draw retains dependency and registry detection from original DSL', async t => {
  const { compiler } = await realParser(t);
  const source = '<Pre/>\nlet sentinel=0\ndrawLines -> [] size [1,1] {\n backUp: /test/lines/\n}\n<Pos>';
  const baseline = await compiler(source);
  const { projected, info } = await projectOperation(source, 'drawLines', compiler);
  assert.match(info.rawTS, /backupRuntime\.storeDrawBlock/);
  const emitted = await compiler(projected);
  assert.match(emitted, /import \{ BackupRuntime \}/);
  assert.match(emitted, /const backupRuntime = new BackupRuntime/);
  assert.equal(generatedSyntax(emitted), generatedSyntax(baseline));
});

test('real parser: projecting the first declaration must not capture or duplicate document scaffolding', async t => {
  const { compiler } = await realParser(t);
  const source = '<Pre/>\nSlider "slider1" 0:10\nonInput slider1 {log 3}\n<Pos>';
  const baseline = await compiler(source);
  const { projected, info } = await projectOperation(source, 'Slider', compiler);
  assert.doesNotMatch(info.rawTS, /new HtmlUI|lastUsedProgram|lastFillerProgram|__globalBlocks/);
  const emitted = await compiler(projected);
  assert.equal((emitted.match(/const htmlUI = new HtmlUI/g) || []).length, 1);
  assert.equal(generatedSyntax(emitted), generatedSyntax(baseline));
});

test('real parser: runtime calls newly added to projected raw code enable their runtime independently of saved DSL', async t => {
  const { DetailedParser, compiler } = await realParser(t);
  const source = '<Pre/>\nlet sentinel=0\nlog 13\n<Pos>';
  const { projected, info } = await projectOperation(source, 'log 13', compiler);
  for (const variant of [
    {name: 'compute', code: 'await computeRuntime.manager();', imported: /import \{ ComputeRuntime \}/, setup: /const computeRuntime = new ComputeRuntime/},
    {name: 'HTML', code: 'var run = htmlUI.control("Button", "run", {});', imported: /import \{ HtmlUI \}/, setup: /const htmlUI = new HtmlUI/},
  ]) await t.test(variant.name, async () => {
    const edited = projected.replace(info.rawTS, `${info.rawTS}\n${variant.code}`);
    assert.equal(P.originalView(edited), source);
    if (variant.name === 'HTML') {
      const document = DetailedParser.htmlDocument(DetailedParser.normalizeToggleLines(edited));
      assert.deepEqual(document.controls.map(({name, kind, id}) => ({name, kind, id})), [{name: 'run', kind: 'Button', id: 'run'}]);
    }
    const emitted = await compiler(edited);
    assert.match(emitted, variant.imported);
    assert.match(emitted, variant.setup);
    assert.ok(emitted.includes(variant.code));
    generatedSyntax(emitted);
  });
});
