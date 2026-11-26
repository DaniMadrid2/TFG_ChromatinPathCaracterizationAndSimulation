const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const esbuild = require('esbuild');
const ts = require('typescript');
const { loadParser, parseFiles } = require('../dist/runner.cjs');

const built = esbuild.buildSync({ stdin: { contents: 'export * from "./MathKernelCompiler.ts"; export * from "./ComputeRuntime.ts"; export * from "./GPUHelpers.ts"; export * from "./webgpuMan.ts";', resolveDir: path.join(__dirname, '../src/dependencies/Code/WebGPU'), loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs' });
const library = { exports: {} };
new Function('module', 'exports', built.outputFiles[0].text)(library, library.exports);
const { MathKernelCompiler, ComputeRuntime, WebGPUMan, randomInt, GPUFlow, LiveControls } = library.exports;

test('mathematical signatures infer index, power and enum/default bindings without changing TS XOR', () => {
  const compiler = new MathKernelCompiler(ts);
  const fn = compiler.compile('(factor:f32, x:f32[]) => { factor ** 3 + Math.sin(x[i] * factor + time) }');
  assert.deepEqual(fn.parameters, [{ name: 'factor' }, { name: 'x', array: true }]);
  assert.match(fn.compiled.wgsl, /return/);
  assert.deepEqual(fn.compiled.captures.map(c => c.path), ['factor', 'x', 'time']);
  assert.throws(() => compiler.compile('(x:f32[]) => x[i] ^ 2'), /does not support/);
  const choices = compiler.compile('(a, x:f32[], is=("square",)) => IF is x[i] ** 2 + a ELSE x[i] - a');
  assert.deepEqual(JSON.parse(JSON.stringify(choices.parameters[2].choice)), { values: { square: true }, fallback: false });
  const numeric = compiler.compile('(x:f32[], is=("square":0,"circle":7,1)) => x[i] + is');
  assert.deepEqual(JSON.parse(JSON.stringify(numeric.parameters[1].choice)), { values: { square: 0, circle: 7 }, fallback: 1 });
  assert.throws(() => compiler.compile('(x:f32[], i:int, index:int)=>x[i]'), /one invocation index/);
  assert.throws(() => compiler.compile('(x:f32[], is=("square":1,true))=>x[i]'), /same numeric\/boolean type/);
});

test('DSL emits short programs, uniform selection, override compute and inline calculate', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dnti-math-'));
  try {
    const { DetailedParser } = await loadParser(root);
    const source = '<Pre/>\nlet factor=2\nlet time=0\nlet samples=[3,5,7]\nprogram scaled "scale-source" {\n create wgsl (factor:f32,x:f32[]) => factor ** 3 + Math.sin(x[i]*factor+time)\n}\nuniforms{factor,time}\nuse scaled\nscaledValues = compute [factor=factor2] samples\nnewValues = calculate [factor,[3,5,7],"square"] (a,x:f32[],is=("square",)) => IF is x[i] ** 2 + a ELSE x[i]-a\n<Pos>';
    const result = await DetailedParser.transpileToFile(source, path.join(root, 'generated.ts'));
    assert.match(result, /computeRuntime.kernel\("program:scaled"/);
    assert.match(result, /scaled.uniforms/);
    assert.match(result, /computeRuntime.use\(scaled\)/);
    assert.match(result, /computeRuntime.compute\(\(samples\), \{ "factor": \(factor2\) \}, "scaledValues"\)/);
    assert.match(result, /\.calculate\(\[factor,\[3,5,7\],"square"\], "newValues"\)/);
    assert.doesNotMatch(result, /typeof i /);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('GPU kernels reuse stable outputs, refresh globals, encode choices and preserve GPU chaining', async t => {
  const native = await import('webgpu');
  const backend = native.create([]);
  const adapter = await backend.requestAdapter();
  if (!adapter) { t.skip('No native GPU'); return; }
  const device = await adapter.requestDevice();
  const gpu = new WebGPUMan(device);
  const runtime = new ComputeRuntime(gpu);
  const compiler = new MathKernelCompiler(ts);
  let time = 0;
  try {
    const program = runtime.kernel('wave', compiler.compile('(factor:f32,x:f32[])=>factor ** 3 + Math.sin(x[i]*factor+time)'), () => ({ factor: 2, time }));
    const first = await program.compute([1,2,3]);
    const expected = [1,2,3].map(x => 8 + Math.sin(x*2));
    for (const [i, value] of Array.from(await first.read()).entries()) assert.ok(Math.abs(value-expected[i]) < 1e-5);
    const resources = gpu.resources.size;
    time = 1;
    assert.equal(await program.compute([1,2,3], {factor:3}), first);
    assert.equal(gpu.resources.size, resources);
    for (const [i, value] of Array.from(await first.read()).entries()) assert.ok(Math.abs(value-(27+Math.sin((i+1)*3+1))) < 1e-5);
    await assert.rejects(program.compute([1,2]), /length changed/);
    await assert.rejects(program.compute([1,2,3], {facotr:2}), /Unknown kernel/);
    const choice = runtime.kernel('choice', compiler.compile('(a,x:f32[],is=("square",))=>IF is x[i] ** 2+a ELSE x[i]-a'), () => ({}));
    assert.deepEqual(Array.from(await (await choice.calculate([2,[-3,0,4],'square'])).read()), [11,2,18]);
    assert.deepEqual(Array.from(await (await choice.calculate([2,[-3,0,4],'other'])).read()), [-5,-2,2]);
    const numeric = runtime.kernel('numeric', compiler.compile('(x:f32[],is=("square":0,"circle":7,1))=>x[i]+is'), () => ({}));
    assert.deepEqual(Array.from(await (await numeric.calculate([[1,2],'circle'])).read()), [8,9]);
    assert.deepEqual(Array.from(await (await numeric.calculate([[1,2],'unknown'])).read()), [2,3]);
    const next = runtime.kernel('next', compiler.compile('(x:f32[])=>x[i]+1'), () => ({}));
    const result = await next.compute(first);
    const input2 = gpu.buffer([10,20,30]);
    assert.equal(await next.compute(input2), result);
    assert.deepEqual(Array.from(await result.read()), [11,21,31]);
    await assert.rejects(next.compute(result), /aliases its output/);
    const separate = await next.compute(input2, {}, 'independent');
    assert.notEqual(separate, result);
    next.reset('independent');
    assert.throws(() => separate.assertUsable(), /disposed/);
    await runtime.dispose();
    assert.doesNotThrow(() => input2.assertUsable());
  } finally { await runtime.dispose(); gpu.dispose(); device.destroy(); assert.ok(backend); }
});

test('helpers validate random, identify failed stages and serialize numeric controls', async () => {
  assert.equal(randomInt(1,22,()=>0),1);
  assert.equal(randomInt(1,22,()=>0.9999),22);
  assert.throws(()=>randomInt(2,1),/range/);
  assert.throws(()=>randomInt(1,2,()=>1),/\[0, 1\)/);
  const order = [];
  await new GPUFlow().step('a',async()=>order.push('a')).step('b',async()=>order.push('b')).run();
  assert.deepEqual(order,['a','b']);
  await assert.rejects(new GPUFlow().step('named',async()=>{throw Error('detail');}).run(), /named.*detail/);
  let listener;
  const input = { valueAsNumber: 1, disabled: false, addEventListener(_,fn){listener=fn;},removeEventListener(){listener=undefined;} };
  const error = {textContent:''};
  const values = [];
  const controls = new LiveControls(error).number(input,async value=>{values.push(value);});
  listener(); input.valueAsNumber=2; listener();
  await controls.done();
  assert.deepEqual(values,[1,2]); assert.equal(input.disabled,false);
  input.valueAsNumber=NaN; listener(); await controls.done(); assert.match(error.textContent,/finite/);
  controls.dispose(); assert.equal(listener,undefined);
});

test('complete short DSL executes random, overrides and textual choices using the bundled runtime', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dnti-math-dsl-'));
  const previous = globalThis.navigator;
  let device;
  let backend;
  try {
    const native = await import('webgpu');
    backend = native.create([]);
    const adapter = await backend.requestAdapter();
    if (!adapter) { t.skip('No native GPU'); return; }
    device = await adapter.requestDevice();
    globalThis.navigator = {gpu:{requestAdapter:async()=>({requestDevice:async()=>device}), getPreferredCanvasFormat:()=> 'bgra8unorm'}};
    const source = '<Pre/>\nlet factor=2\nlet factor2=randomInt(3,3)\nlet time=0\nprogram scaled {\n // Mathematical expression\n create wgsl (factor:f32,x:f32[]) => {factor ** 3 + x[i]+time}\n}\nuniforms{factor,time}\nuse scaled\nscaledValues=compute [factor=factor2] [1,2,3]\nsquared=calculate [factor,[-3,0,4],"square"] (a,x:f32[],is=("square",)) => IF is x[i] ** 2+a ELSE x[i]-a\nnumeric=calculate [[1,2],"circle"] (x:f32[],is=("square":0,"circle":7,1)) => x[i]+is\nlet results={scaled:scaledValues,squared:squared,numeric:numeric}\nawait GPUResults.show("results",results)\nawait computeRuntime.dispose()\n<Pos>';
    await fs.writeFile(path.join(root,'parseTextMath.shaderdsl.ts'),source);
    const [output] = await parseFiles(['parseTextMath.shaderdsl.ts'],{cwd:root});
    const code = (await fs.readFile(output.jsFile,'utf8')).replace(/(^|\n)\(async \(\) => \{(?=[\s\S]*const computeRuntime)/,'$1return (async () => {');
    let results;
    const document = {getElementById:()=>({set textContent(value){results=JSON.parse(value);}})};
    await new Function('document',code)(document);
    assert.deepEqual(results,{scaled:[28,29,30],squared:[11,2,18],numeric:[8,9]});
  } finally {
    device?.destroy(); assert.ok(backend);
    if (previous === undefined) delete globalThis.navigator; else globalThis.navigator=previous;
    await fs.rm(root,{recursive:true,force:true});
  }
});
