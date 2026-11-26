const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const ts = require('typescript');
const { loadParser, parseFiles } = require('../dist/runner.cjs');

function library() {
  const root = path.join(__dirname, '../src/dependencies/Code/WebGPU');
  const build = esbuild.buildSync({ stdin: { contents: 'export * from "./ComputeRuntime.ts"; export * from "./ComputeFunctionCompiler.ts"; export * from "./webgpuMan.ts";', resolveDir: root, loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs' });
  const combined = {};
  for (const file of build.outputFiles) {
    const module = { exports: {} };
    new Function('module', 'exports', file.text)(module, module.exports);
    Object.assign(combined, module.exports);
  }
  return combined;
}

test('compute compiler translates numeric TS with lexical scalar, field and array captures', () => {
  const { ComputeFunctionCompiler } = library();
  const compiler = new ComputeFunctionCompiler(ts);
  const compiled = compiler.compile('(value: number, index: number) => { let total=0; for(let j=0;j<2;j++){total+=value;} if(value<0)return 0; return total*scale*weights[index]+offset.x; }');
  assert.deepEqual(compiled.captures.map(c => [c.path, c.kind]), [['scale', 'scalar'], ['weights', 'array'], ['offset.x', 'scalar']]);
  assert.match(compiled.wgsl, /for \(var j/);
  assert.doesNotMatch(compiled.wgsl, /typeof if|Math\./);
  assert.equal(compiler.compile('"Math.sin(value) * scale"').captures[0].path, 'scale');
  assert.throws(() => compiler.compile('(value)=>console.log(value)'), /does not support/);
  assert.throws(() => compiler.compile('async (value)=>value'), /synchronous/);
  assert.throws(() => compiler.compile('(value)=>Math.random()'), /does not support/);
});

test('parser emits compute with current lexical getters, defaults and explicit options', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dnti-compute-'));
  try {
    const { DetailedParser } = await loadParser(root);
    const source = '<Pre/>\nlet scale=2\nlet samples=[1,2]\ncompute doubled {\n function: (value)=>value*scale\n input: samples\n output: doubledValues\n run: false\n workgroupSize: 32\n}\ncompute {\n function: "value + 1"\n size: 3\n}\n<Pos>';
    const result = await DetailedParser.transpileToFile(source, path.join(root, 'generated.ts'));
    assert.match(result, /import \{ ComputeRuntime \}/);
    assert.match(result, /"scale": scale/);
    assert.match(result, /input: \(\) => \(samples\)/);
    assert.match(result, /var doubledValues = doubled.output/);
    assert.doesNotMatch(result, /await doubled.run\(\)/);
    assert.match(result, /var computeProgram = await computeRuntime.create/);
    assert.match(DetailedParser.compileComputeFunction(value => value * factor).wgsl, /kernelParams/);
    await assert.rejects(DetailedParser.transpileToFile('compute {\n function: "value"\n unknown: 1\n}', path.join(root, 'bad.ts')), /Unknown compute option/);
    await assert.rejects(DetailedParser.transpileToFile('compute {\n function: "value"\n function: "value + 1"\n}', path.join(root, 'bad.ts')), /Duplicate compute option/);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('proof of concept builds without WebGL bootstrap and executes on native GPU', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dnti-compute-'));
  let device;
  const previous = globalThis.navigator;
  try {
    await fs.copyFile(path.join(__dirname, '../WebGPUComputeTest/parseTextCompute.shaderdsl.ts'), path.join(root, 'parseTextCompute.shaderdsl.ts'));
    const outputs = await parseFiles(['parseTextCompute.shaderdsl.ts'], { cwd: root });
    const generated = await fs.readFile(outputs[0].tsFile, 'utf8');
    assert.doesNotMatch(generated, /getContext\("webgl2"\)|Missing #shaderdsl-canvas|import.*webglMan/);
    const native = await import('webgpu');
    const backend = native.create([]);
    const adapter = await backend.requestAdapter();
    if (!adapter) { t.skip('No native GPU adapter'); return; }
    device = await adapter.requestDevice();
    globalThis.navigator = { gpu: { requestAdapter: async () => ({ requestDevice: async () => device }), getPreferredCanvasFormat: () => 'bgra8unorm' } };
    const errors = [];
    device.addEventListener('uncapturederror', event => errors.push(event.error.message));
    let finish;
    const result = new Promise(resolve => { finish = resolve; });
    const document = { getElementById: () => ({ set textContent(value) { finish(JSON.parse(value)); } }) };
    let code = await fs.readFile(outputs[0].jsFile, 'utf8');
    // Await the generated bootstrap rather than detaching it as a browser script.
    code = code.replace(/(^|\n)\(async \(\) => \{(?=[\s\S]*const computeRuntime)/, '$1return (async () => {');
    const promise = new Function('document', code)(document);
    await promise;
    assert.deepEqual(await result, [[5, 5, 25, 17], [14, 8, 38, 26], [17, 11, 41, 29]]);
    assert.deepEqual(errors, []);
  } finally {
    device?.destroy();
    if (previous === undefined) delete globalThis.navigator; else globalThis.navigator = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('runtime respects partial size, refreshes globals and preserves borrowed manager', async t => {
  const native = await import('webgpu');
  const backend = native.create([]);
  const adapter = await backend.requestAdapter();
  if (!adapter) { t.skip('No native GPU adapter'); return; }
  const device = await adapter.requestDevice();
  const build = esbuild.buildSync({ entryPoints: [path.join(__dirname, '../src/dependencies/Code/WebGPU/webgpuMan.ts')], bundle: true, write: false, platform: 'node', format: 'cjs' });
  const module = { exports: {} };
  new Function('module', 'exports', build.outputFiles[0].text)(module, module.exports);
  const gpu = new module.exports.WebGPUMan(device);
  const { ComputeRuntime, ComputeFunctionCompiler } = library();
  const runtime = new ComputeRuntime(gpu);
  let scale = 2;
  try {
    const fn = await runtime.create(new ComputeFunctionCompiler(ts).compile('(value)=>value*scale'), () => ({ scale }), { input: () => [1, 2, 3, 4] });
    await fn.run(1);
    assert.deepEqual(Array.from(await fn.output.read()), [2, 0, 0, 0]);
    scale = 3;
    await fn.run();
    assert.deepEqual(Array.from(await fn.output.read()), [3, 6, 9, 12]);
    await runtime.dispose();
    assert.doesNotThrow(() => gpu.assertAlive());
  } finally { gpu.dispose(); device.destroy(); assert.ok(backend); }
});

test('DSL structures and WGSL compute/render emit shared bindings with explicit types', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dnti-structures-'));
  try {
    const { DetailedParser } = await loadParser(root);
    const source = '<Pre/>\nlet config={scale:2}\ngpuStruct inferred from config\ngpuStruct params {\n scale: f32 = config.scale\n direction: vec3<f32> = [1,0,0]\n count: u32 = 3\n}\ncompute step {\n file: "./step.wgsl"\n input: samples\n output: results\n type: "u32"\n uniforms: { params: params }\n run: false\n}\nrenderGPU view {\n wgsl: "@fragment fn fragmentMain()->@location(0) vec4<f32>{return vec4<f32>(1.0);}"\n reads: { values: results }\n canvas: canvas\n run: false\n}\n<Pos>';
    const result = await DetailedParser.transpileToFile(source, path.join(root, 'generated.ts'));
    assert.match(result, /computeRuntime.uniforms\(\(\) => \(config\)/);
    assert.match(result, /"direction":"vec3<f32>"/);
    assert.match(result, /computeRuntime.fromWGSL/);
    assert.match(result, /type: \("u32"\)/);
    assert.match(result, /computeRuntime.render/);
    assert.match(result, /reads: \(\{ values: results \}\)/);
    assert.doesNotMatch(result, /await (?:step.run|view.draw)\(\)/);
    const commented = await DetailedParser.transpileToFile('gpuStruct params {\n count: u32 = 3; // number of samples\n}\ncompute {\n wgsl: "kernelOutput[id.x] = 1.0; // shader comment"\n size: 3 // logical size\n run: false\n}', path.join(root, 'comments.ts'));
    assert.match(commented, /"count": \(3\)/);
    assert.match(commented, /size: \(3\)/);
    assert.match(commented, /shader comment/);
    for (const [body, error] of [
      ['gpuStruct params {\n count: u32 = 1\n count: f32 = 2\n}', /Duplicate GPU structure/],
      ['compute {\n file: "a"\n wgsl: "b"\n}', /exactly one/],
      ['compute {\n function: "value"\n file: "a"\n}', /Unknown WGSL compute option/],
      ['renderGPU {\n wgsl: "x"\n unknown: 1\n}', /Unknown renderGPU option/],
    ]) await assert.rejects(DetailedParser.transpileToFile(body, path.join(root, 'bad.ts')), error);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('WGSL files update class fields and render the exact shared compute output on native GPU', async t => {
  const native = await import('webgpu');
  const backend = native.create([]);
  const adapter = await backend.requestAdapter();
  if (!adapter) { t.skip('No native GPU adapter'); return; }
  const device = await adapter.requestDevice();
  const { WebGPUMan, ComputeRuntime } = library();
  const gpu = new WebGPUMan(device);
  const errors = [];
  device.addEventListener('uncapturederror', event => errors.push(event.error.message));
  class Settings { scale = 2; offset = [1, 0, 0]; count = 3; callback = () => 42; method() { return 42; } }
  const settings = new Settings();
  let loads = 0;
  const runtime = new ComputeRuntime(gpu, async file => {
    assert.equal(file, './step.wgsl');
    loads++;
    return 'kernelOutput[id.x] = kernelInput[id.x] * params.scale + params.offset.x;';
  });
  try {
    const params = await runtime.uniforms(() => settings, { count: 'u32' });
    assert.deepEqual(params.structure.fields.map(field => [field.name, field.offset]), [['scale', 0], ['offset', 16], ['count', 28]]);
    const compute = await runtime.fromWGSL({ file: './step.wgsl' }, { input: [1, 2, 3], uniforms: { params } });
    await compute.run();
    assert.deepEqual(Array.from(await compute.output.read()), [3, 5, 7]);
    settings.scale = 3;
    settings.offset = [2, 0, 0];
    await compute.run();
    assert.deepEqual(Array.from(await compute.output.read()), [5, 8, 11]);
    assert.equal(loads, 1);
    const target = gpu.texture({ size: [8, 8], format: 'rgba8unorm' });
    const render = await runtime.render({ wgsl: '@fragment fn fragmentMain()->@location(0) vec4<f32>{ return vec4<f32>(values[0]/16.0, values[1]/16.0, values[2]/16.0, 1.0); }' }, { reads: { values: compute.output }, draw: { target } });
    assert.equal(render.program.buffer('values'), compute.output);
    await render.draw();
    const pixel = Array.from((await target.read()).slice(0, 4));
    for (const [index, expected] of [80, 128, 175, 255].entries()) assert.ok(Math.abs(pixel[index] - expected) <= 1, `channel ${index}: ${pixel[index]}`);
    assert.ok(gpu.capabilities().limits.maxBufferSize > 0);
    assert.deepEqual(errors, []);
    render.dispose();
    assert.doesNotThrow(() => compute.output.assertUsable());
    await runtime.dispose();
    assert.doesNotThrow(() => gpu.assertAlive());
  } finally { gpu.dispose(); device.destroy(); assert.ok(backend); }
});

test('WGSL rejects incompatible bindings, aliased outputs, oversized dispatch and missing files', async t => {
  const native = await import('webgpu');
  const backend = native.create([]);
  const adapter = await backend.requestAdapter();
  if (!adapter) { t.skip('No native GPU adapter'); return; }
  const device = await adapter.requestDevice();
  const { WebGPUMan, ComputeRuntime } = library();
  const gpu = new WebGPUMan(device);
  const other = new WebGPUMan(device);
  const runtime = new ComputeRuntime(gpu, async file => { throw new Error(`Missing WGSL: ${file}`); });
  try {
    const source = { wgsl: 'kernelOutput[id.x] = kernelInput[id.x];' };
    const input = gpu.buffer([1, 2]);
    await assert.rejects(runtime.fromWGSL(source, { input, output: input }), /separate buffers/);
    await assert.rejects(runtime.fromWGSL(source, { input: other.buffer([1]) }), /another device/);
    await assert.rejects(runtime.fromWGSL(source, { input, reads: { kernelInput: input } }), /Duplicate WGSL resource/);
    await assert.rejects(runtime.fromWGSL({ file: 'missing.wgsl' }, { input }), /Missing WGSL/);
    const program = await runtime.fromWGSL(source, { input });
    await assert.rejects(program.run(3), /exceeds output/);
    const integer = await runtime.fromWGSL({ wgsl: 'kernelOutput[id.x] = u32(kernelInput[id.x]);' }, { input, output: { type: 'u32' } });
    await integer.run();
    assert.ok(await integer.output.read() instanceof Uint32Array);
    assert.deepEqual(Array.from(await integer.output.read()), [1, 2]);
  } finally { await runtime.dispose(); other.dispose(); gpu.dispose(); device.destroy(); assert.ok(backend); }
});
