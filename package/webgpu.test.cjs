const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');

const build = esbuild.buildSync({
  entryPoints: [path.join(__dirname, '../src/dependencies/Code/WebGPU/webgpuMan.ts')],
  bundle: true, platform: 'node', format: 'cjs', write: false,
});
const runtime = { exports: {} };
new Function('module', 'exports', build.outputFiles[0].text)(runtime, runtime.exports);
const { WebGPUMan, GPUStruct, GPUUniforms } = runtime.exports;

function fakeDevice() {
  const stats = { writes: [], submits: [], dispatches: [], bufferCount: 0, destroyed: 0, pipelines: 0, groups: 0, draws: [], layouts: [] };
  const device = {
    limits: { maxBufferSize: 1e8, maxStorageBufferBindingSize: 1e8, maxUniformBufferBindingSize: 65536,
      maxTextureDimension2D: 4096, maxBindGroups: 4, maxBindingsPerBindGroup: 1000, maxVertexBuffers: 8,
      maxComputeWorkgroupSizeX: 256, maxComputeWorkgroupSizeY: 256, maxComputeWorkgroupSizeZ: 64,
      maxComputeInvocationsPerWorkgroup: 256, maxComputeWorkgroupsPerDimension: 65535 },
    queue: {
      writeBuffer(buffer, offset, bytes) {
        const view = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        new Uint8Array(buffer.data).set(view, offset);
        stats.writes.push({ buffer, offset, bytes: Array.from(view) });
      },
      writeTexture() {},
      submit(commands) { stats.submits.push(commands); },
      async onSubmittedWorkDone() {},
    },
    createBuffer(options) {
      stats.bufferCount++;
      return { ...options, data: new ArrayBuffer(options.size), getMappedRange() { return this.data; }, unmap() {}, async mapAsync() {},
        destroy() { stats.destroyed++; } };
    },
    createTexture(options) {
      return { ...options, createView() { return { texture: this }; }, destroy() { stats.destroyed++; } };
    },
    createSampler(options) { return { ...options }; },
    createBindGroupLayout(options) { stats.layouts.push(options); return options; },
    createPipelineLayout(options) { return options; },
    createShaderModule(options) { return { ...options, async getCompilationInfo() { return { messages: [] }; } }; },
    async createComputePipelineAsync(options) { stats.pipelines++; return { ...options, getBindGroupLayout(index) { return options.layout.bindGroupLayouts[index]; } }; },
    async createRenderPipelineAsync(options) { stats.pipelines++; return { ...options, getBindGroupLayout(index) { return options.layout.bindGroupLayouts[index]; } }; },
    createBindGroup(options) { stats.groups++; return options; },
    createCommandEncoder() {
      return {
        copyBufferToBuffer(source, from, target, to, size) { new Uint8Array(target.data).set(new Uint8Array(source.data, from, size), to); },
        beginComputePass() { return { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups(...count) { stats.dispatches.push(count); }, end() {} }; },
        beginRenderPass() { return { setPipeline() {}, setBindGroup() {}, setVertexBuffer() {}, setIndexBuffer() {}, setViewport() {},
          draw(...count) { stats.draws.push(count); }, drawIndexed(...count) { stats.draws.push(count); }, end() {} }; },
        finish() { return {}; },
      };
    },
    destroy() { stats.deviceDestroyed = true; },
  };
  return { device, stats, gpu: new WebGPUMan(device) };
}

test('uniform inference shares one layout with WGSL and handles vec3 padding', () => {
  const struct = new GPUStruct({ enabled: true, position: [1, 2, 3], count: 7, transform: new Float32Array(16) }, { count: 'u32' });
  assert.deepEqual(struct.fields.map(f => [f.name, f.offset]), [['enabled', 0], ['position', 16], ['count', 28], ['transform', 32]]);
  assert.equal(struct.byteLength, 96);
  const view = new DataView(struct.pack({ enabled: true, position: [1, 2, 3], count: 7, transform: new Float32Array(16) }).buffer);
  assert.equal(view.getUint32(28, true), 7);
  assert.equal(view.getFloat32(24, true), 3);
  assert.match(struct.declaration('Parameters'), /position: vec3<f32>/);
  assert.throws(() => new GPUStruct({ count: -1 }, { count: 'u32' }), /does not fit/);
  assert.throws(() => new GPUStruct({ count: 1 }, { missing: 'u32' }), /no initial value/);
  assert.throws(() => new GPUStruct({ samples: [1, 2, 3, 4, 5] }), /GPU fields/);
  assert.throws(() => new GPUStruct({ count: 1e40 }), /does not fit/);
});

test('buffers infer types, validate writes, preserve identity and release staging reads', async () => {
  const { gpu, stats } = fakeDevice();
  const values = gpu.buffer(new Uint32Array([2, 3, 4]));
  assert.equal(values.type, 'u32');
  assert.equal(values.length, 3);
  assert.deepEqual(Array.from(await values.fill([7], 1).read()), [2, 7, 4]);
  assert.equal(stats.destroyed, 1);
  assert.throws(() => values.fill([1, 2], 2), /exceeds/);
  assert.throws(() => values.fill([-1]), /does not fit/);
  const copy = gpu.buffer(3, { type: 'u32' }).copyFrom(values);
  assert.deepEqual(Array.from(await copy.read()), [2, 7, 4]);
  values.dispose();
  assert.throws(() => values.fill([0]), /disposed/);
  gpu.dispose();
  assert.equal(gpu.resources.size, 0);
  assert.equal(stats.deviceDestroyed, undefined);
});

test('compute infers output and dispatch, caches pipelines and accepts explicit binding groups', async () => {
  const { gpu, stats } = fakeDevice();
  const step = gpu.compute('result[id.x] = values[id.x] * params.scale;')
    .read('values', new Float32Array(65)).output('result').uniforms('params', { scale: 2 }, { group: 1, binding: 3 });
  assert.equal(step.buffer('result').length, 65);
  assert.match(step.source(), /@group\(1\) @binding\(3\) var<uniform> params/);
  assert.match(step.source(), /id.x >= 65u/);
  await step.run();
  await step.setUniforms('params', { scale: 4 }).run();
  assert.deepEqual(stats.dispatches, [[2, 1, 1], [2, 1, 1]]);
  assert.equal(stats.pipelines, 1);
  assert.equal(stats.groups, 2);
  assert.equal(step.buffer('params') instanceof GPUUniforms, true);
  await assert.rejects(step.run(65535 * 64 + 1), /exceeds device limits/);
  const live = gpu.resources.size;
  assert.throws(() => step.read('other', [1], { binding: 0 }), /Duplicate/);
  assert.equal(gpu.resources.size, live);
  step.dispose();
  assert.equal(gpu.programs.size, 0);
  gpu.dispose();
});

test('replacing a binding keeps owned data alive while another binding still uses it', () => {
  const { gpu } = fakeDevice();
  const step = gpu.compute('').read('values', [1]);
  const original = step.buffer('values');
  step.read('aliasValues', original).read('values', [2]);
  assert.doesNotThrow(() => original.assertUsable());
  step.read('aliasValues', [3]);
  assert.throws(() => original.assertUsable(), /disposed/);
  gpu.dispose();
});

test('batch shares GPU output across programs with no implicit submission or CPU copy', async () => {
  const { gpu, stats } = fakeDevice();
  const a = gpu.compute('outValues[id.x] = inValues[id.x];').read('inValues', [1, 2]).output('outValues');
  const b = gpu.compute('outputValues[id.x] = inputValues[id.x];').read('inputValues', a.buffer('outValues')).output('outputValues');
  const batch = gpu.batch();
  await a.run(undefined, batch);
  await b.run(undefined, batch);
  assert.equal(stats.submits.length, 0);
  assert.equal(b.buffer('inputValues'), a.buffer('outValues'));
  batch.submit();
  assert.equal(stats.submits.length, 1);
  assert.throws(() => batch.submit(), /already/);
  b.dispose();
  assert.doesNotThrow(() => a.buffer('outValues').assertUsable());
  gpu.dispose();
});

test('render can target an image and infer vertices from a packed buffer', async () => {
  const { gpu, stats } = fakeDevice();
  const image = gpu.texture({ size: [8, 8] });
  const fullscreen = gpu.render('@fragment fn fragmentMain() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }');
  await fullscreen.draw(undefined, { target: image });
  assert.deepEqual(stats.draws[0], [3, 1, 0, 0]);
  const mesh = gpu.render('vertex and fragment functions', { vertexEntry: 'vertices' }).vertex(0, gpu.vertexBuffer([0, 0, 1, 0, 0, 1]));
  await mesh.draw(undefined, { target: image });
  assert.deepEqual(stats.draws[1], [3, 1, 0, 0]);
  await assert.rejects(fullscreen.draw(), /canvas or a target/);
  gpu.dispose();
});

test('program rejects changes while awaiting pipeline compilation', async () => {
  const { gpu, device } = fakeDevice();
  let resolve;
  device.createComputePipelineAsync = () => new Promise(r => { resolve = r; });
  const step = gpu.compute('result[id.x] = inputValues[id.x];').read('inputValues', [1]).output('result');
  const pending = step.run();
  await Promise.resolve();
  await Promise.resolve();
  step.read('inputValues', [2]);
  resolve({ getBindGroupLayout() {} });
  await assert.rejects(pending, /Bindings changed/);
  gpu.dispose();
});

test('native WebGPU executes chained compute and offscreen render when available', async t => {
  let native;
  try { native = await import('webgpu'); } catch { t.skip('Optional Node WebGPU backend is not installed'); return; }
  const backend = native.create([]);
  const adapter = await backend.requestAdapter();
  if (!adapter) { t.skip('No native GPU adapter available'); return; }
  const device = await adapter.requestDevice();
  const gpu = await WebGPUMan.create({ device });
  const errors = [];
  device.addEventListener('uncapturederror', event => errors.push(event.error.message));
  try {
    const step = gpu.compute('result[id.x] = values[id.x] * params.scale;').read('values', [1, 2, 3, 4]).output('result').uniforms('params', { scale: 2 });
    const next = gpu.compute('result[id.x] = values[id.x] + 1.0;').read('values', step.buffer('result')).output('result');
    const batch = gpu.batch();
    await step.run(undefined, batch);
    await next.run(undefined, batch);
    batch.submit();
    assert.deepEqual(Array.from(await next.buffer('result').read()), [3, 5, 7, 9]);
    await step.setUniforms('params', { scale: 3 }).run();
    assert.deepEqual(Array.from(await step.buffer('result').read()), [3, 6, 9, 12]);
    const typed = gpu.compute('result[id.x] = values[id.x] + params.count + u32(params.position.z);')
      .read('values', new Uint32Array([5, 10])).output('result')
      .uniforms('params', { position: [1, 2, 3], count: 2 }, { schema: { count: 'u32' } });
    await typed.run();
    assert.deepEqual(Array.from(await typed.buffer('result').read()), [10, 15]);
    const computedImage = gpu.texture({ size: [4, 3], usage: 1 | 4 | 8 });
    const paint = gpu.compute('textureStore(destination, vec2<i32>(id.xy), vec4<f32>(0.2, 0.4, 0.6, 1.0));', { workgroupSize: [2, 2, 1] })
      .texture('destination', computedImage, { storage: true });
    await paint.run([4, 3, 1]);
    assert.deepEqual(Array.from((await computedImage.read()).slice(0, 4)), [51, 102, 153, 255]);
    const image = gpu.texture({ size: [4, 3] });
    const render = gpu.render('@fragment fn fragmentMain() -> @location(0) vec4<f32> { return vec4<f32>(0.0, 1.0, 0.0, 1.0); }');
    await render.draw(undefined, { target: image });
    assert.deepEqual(Array.from((await image.read()).slice(0, 4)), [0, 255, 0, 255]);
    await gpu.done();
    assert.deepEqual(errors, []);
  } finally { gpu.dispose(); device.destroy(); }
});
