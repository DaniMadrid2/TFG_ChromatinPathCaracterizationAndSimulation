const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const ts = require('typescript');
const esbuild = require('esbuild');
const { loadParser, parseFiles } = require('../dist/runner.cjs');

function library() {
  const built = esbuild.buildSync({ stdin: { contents: 'export * from "./DSL/InlineWgsl.ts"; export * from "./WebGPU/WGSLSource.ts"; export * from "./WebGPU/ComputeRuntime.ts"; export * from "./WebGPU/webgpuMan.ts";', resolveDir: path.join(__dirname, '../src/dependencies/Code'), loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs' });
  const module = { exports: {} };
  new Function('module', 'exports', built.outputFiles[0].text)(module, module.exports);
  return module.exports;
}

test('inline WGSL normalizes tagged backticks/triples and file literals without scanning their contents as DSL', () => {
  const { InlineWgsl } = library();
  const shader = '\n/*\n-> stay\nimport <Mid> from nonexistent.shaderdsl.ts\n*/\n@fragment fn fragmentMain()->@location(0) vec4<f32>{ return vec4<f32>(1.0); }\n';
  for (const delimiter of ['`', '"""']) {
    const source = 'bars_wgsl = wgsl ' + delimiter + shader + delimiter + '\nrenderGPU bars {\n file: bars_wgsl\n}\n';
    const regions = InlineWgsl.regions(source);
    assert.equal(regions.length, 1); assert.equal(regions[0].source, shader);
    const normalized = InlineWgsl.normalize(source);
    assert.equal(normalized.split('\n').length, source.split('\n').length);
    assert.equal(InlineWgsl.normalize(normalized), normalized);
    assert.match(normalized, /wgsl\("/);
  }
  assert.equal(InlineWgsl.regions('// shader = wgsl `fake`\nconst text="file: `fake`";\nconst normal=`outer ${`nested wgsl \\`fake\\``}`;').length, 0);
  assert.throws(() => InlineWgsl.normalize('wgsl `x ${factor}`'), /interpolation/);
  assert.throws(() => InlineWgsl.normalize('shader = wgsl """unclosed'), /Unclosed/);
  const direct = InlineWgsl.normalize('renderGPU test {\n file: `@fragment fn fragmentMain()->@location(0) vec4<f32>{return vec4<f32>(1.0);}`\n}');
  assert.match(direct, /file: wgsl\(/);
  const inlineComment = 'shader = wgsl `// ends here`\nlet next=1';
  assert.equal(InlineWgsl.regions(inlineComment)[0].source, '// ends here');
});

test('parser emits opaque shader declarations with neither brace rewriting nor a filename fetch', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dnti-inline-'));
  try {
    const { DetailedParser } = await loadParser(root);
    const shader = '\n// "quotes" // and vec3(1), WebGLMan.program(, //<Pos>\n@fragment fn fragmentMain()->@location(0) vec4<f32>{return vec4<f32>(1.0);}\n';
    const input = '<Pre/>\nbars_wgsl = wgsl """' + shader + '"""\nrenderGPU bars {\n file: bars_wgsl\n run: false\n}\n<Pos>';
    await fs.writeFile(path.join(root, 'parseTextInline.shaderdsl.ts'), input);
    const [output] = await parseFiles(['parseTextInline.shaderdsl.ts'], { cwd: root });
    const source = await fs.readFile(output.tsFile, 'utf8');
    assert.match(source, /var bars_wgsl = wgsl\(/);
    assert.match(source, /file: \(bars_wgsl\)/);
    assert.doesNotMatch(source, /getContext\("webgl2"\)/);
    const tree = ts.createSourceFile('generated.ts', source, ts.ScriptTarget.Latest, true);
    let shaderText;
    const walk = node => { if (ts.isCallExpression(node) && node.expression.getText(tree) === 'wgsl') shaderText = node.arguments[0].text; ts.forEachChild(node, walk); };
    walk(tree); assert.equal(shaderText, shader);
    const raw = await DetailedParser.transpileToFile('<Pre/>\nrenderGPU p {\n file: `// brace {\n@fragment fn fragmentMain()->@location(0) vec4<f32>{return vec4<f32>(1.0);}`\n run: false\n}\n<Pos>', path.join(root,'raw.ts'));
    assert.match(raw, /file: \(wgsl\(/);
  } finally { assert.equal(path.dirname(root), os.tmpdir()); await fs.rm(root, { recursive:true, force:true }); }
});

test('native GPU renders named, direct and triple-quoted inline WGSL without loading any file', async t => {
  const native = await import('webgpu');
  const backend = native.create([]);
  const adapter = await backend.requestAdapter();
  if (!adapter) { t.skip('No native adapter'); return; }
  const device = await adapter.requestDevice();
  const { WebGPUMan, ComputeRuntime, wgsl } = library();
  const gpu = new WebGPUMan(device);
  const runtime = new ComputeRuntime(gpu, async () => { throw new Error('Inline source attempted a file load'); });
  try {
    const target = gpu.texture({size:[4,4],format:'rgba8unorm'});
    const source = wgsl('@fragment fn fragmentMain()->@location(0) vec4<f32>{return vec4<f32>(0.25,0.5,0.75,1.0);}', 'test inline');
    const renderer = await runtime.render({file:source}, {draw:{target}});
    await renderer.draw();
    const pixel = Array.from((await target.read()).slice(0,4));
    for (const [index, expected] of [64,128,191,255].entries()) assert.ok(Math.abs(pixel[index] - expected) <= 1);
    assert.match(renderer.program.source(), /return vec4<f32>/);
    assert.throws(()=>wgsl(['a','b']),/interpolation/);
  } finally { await runtime.dispose(); gpu.dispose(); device.destroy(); assert.ok(backend); }
});
