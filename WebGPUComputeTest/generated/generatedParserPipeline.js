// ../dist/lib/Code/WebGPU/GPUStruct.js
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
var GPUStruct = class _GPUStruct {
  /** Infer fields from initial values, with an optional explicit type per field. */
  constructor(values, schema = {}) {
    __publicField(this, "fields");
    __publicField(this, "byteLength");
    const fields = [];
    let offset = 0;
    for (const [name, value] of Object.entries(values)) {
      _GPUStruct.identifier(name);
      const type = schema[name] ?? _GPUStruct.infer(value);
      const components = type === "mat4x4<f32>" ? 16 : Number(/^vec([234])</.exec(type)?.[1] ?? 1);
      if (!/^(f32|i32|u32|vec[234]<(f32|i32|u32)>|mat4x4<f32>)$/.test(type)) {
        throw new Error(`Unsupported GPU field type: ${type}`);
      }
      const alignment = components === 1 ? 4 : components === 2 ? 8 : 16;
      offset = Math.ceil(offset / alignment) * alignment;
      fields.push({ name, type, offset, components });
      offset += components * 4;
    }
    if (!fields.length) throw new Error("A GPU structure needs at least one field");
    for (const name of Object.keys(schema)) {
      if (!Object.prototype.hasOwnProperty.call(values, name)) throw new Error(`Schema field has no initial value: ${name}`);
    }
    this.fields = fields;
    this.byteLength = Math.ceil(offset / 16) * 16;
    this.pack(values);
  }
  /** Validate names before inserting them into generated WGSL declarations. */
  static identifier(name) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || name === "_" || name.startsWith("__") || name.startsWith("dnti")) {
      throw new Error(`Invalid or reserved GPU name: ${name}`);
    }
    return name;
  }
  /** Infer one field; ambiguous or unsupported shapes must be specified differently. */
  static infer(value) {
    if (typeof value === "boolean") return "u32";
    if (typeof value === "number") return "f32";
    if (!Array.isArray(value) && !(value instanceof Float32Array) && !(value instanceof Int32Array) && !(value instanceof Uint32Array)) throw new Error("GPU fields must be numeric scalars, vectors or matrices; declare nested data separately");
    const scalar = value instanceof Int32Array ? "i32" : value instanceof Uint32Array ? "u32" : "f32";
    if (value.length >= 2 && value.length <= 4) return `vec${value.length}<${scalar}>`;
    if (value.length === 16 && scalar === "f32") return "mat4x4<f32>";
    throw new Error("GPU fields must be scalars, vectors of 2-4 values, or a 4x4 float matrix");
  }
  /** Emit a WGSL struct matching the packed offsets; matrices are column-major. */
  declaration(name) {
    _GPUStruct.identifier(name);
    return `struct ${name} {
${this.fields.map((field) => `    ${field.name}: ${field.type},`).join("\n")}
};`;
  }
  /** Pack complete values, rejecting invalid integers, nonfinite values and wrong lengths. */
  pack(values) {
    for (const name of Object.keys(values)) {
      if (!this.fields.some((field) => field.name === name)) throw new Error(`Unknown GPU field: ${name}`);
    }
    const bytes = new Uint8Array(this.byteLength);
    const view = new DataView(bytes.buffer);
    for (const field of this.fields) {
      const value = values[field.name];
      if (value === void 0) throw new Error(`Missing GPU field: ${field.name}`);
      const components = typeof value === "number" || typeof value === "boolean" ? [Number(value)] : value;
      if (components.length !== field.components) throw new Error(`Wrong component count for ${field.name}`);
      const scalar = field.type.includes("u32") ? "u32" : field.type.includes("i32") ? "i32" : "f32";
      for (let i = 0; i < components.length; i++) {
        const number = components[i];
        if (!Number.isFinite(number)) throw new Error(`Nonfinite GPU value in ${field.name}`);
        if (scalar !== "f32" && (!Number.isInteger(number) || number < (scalar === "u32" ? 0 : -2147483648) || number > (scalar === "u32" ? 4294967295 : 2147483647))) {
          throw new Error(`Value does not fit ${scalar}: ${field.name}`);
        }
        if (scalar === "f32" && !Number.isFinite(Math.fround(number))) throw new Error(`Value does not fit f32: ${field.name}`);
        const offset = field.offset + i * 4;
        if (scalar === "u32") view.setUint32(offset, number, true);
        else if (scalar === "i32") view.setInt32(offset, number, true);
        else view.setFloat32(offset, number, true);
      }
    }
    return bytes;
  }
};

// ../dist/lib/Code/WebGPU/webgpuMan.js
var __defProp2 = Object.defineProperty;
var __defNormalProp2 = (obj, key, value) => key in obj ? __defProp2(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField2 = (obj, key, value) => __defNormalProp2(obj, typeof key !== "symbol" ? key + "" : key, value);
var BUFFER = { MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128 };
var TEXTURE = { COPY_SRC: 1, COPY_DST: 2, BINDING: 4, STORAGE: 8, ATTACHMENT: 16 };
var STAGE = { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
var WebGPUMan = class _WebGPUMan {
  /** Wrap a device directly, optionally configuring a canvas for presentation. */
  constructor(device, options = {}, ownsDevice = false) {
    __publicField2(this, "device", device);
    __publicField2(this, "resources", /* @__PURE__ */ new Set());
    __publicField2(this, "programs", /* @__PURE__ */ new Set());
    __publicField2(this, "canvasContext");
    __publicField2(this, "canvasElement");
    __publicField2(this, "format");
    __publicField2(this, "disposed", false);
    __publicField2(this, "ownsDevice");
    this.ownsDevice = ownsDevice;
    this.format = options.format ?? options.gpu?.getPreferredCanvasFormat() ?? globalThis.navigator?.gpu?.getPreferredCanvasFormat() ?? "bgra8unorm";
    if (options.canvas) this.attachCanvas(options.canvas, options.alphaMode);
  }
  get context() {
    return this.canvasContext;
  }
  get canvas() {
    return this.canvasElement;
  }
  /** Select an adapter unless an existing device was supplied; never request all limits blindly. */
  static async create(options = {}) {
    if (options.device) return new _WebGPUMan(options.device, options);
    const gpu = options.gpu ?? globalThis.navigator?.gpu;
    if (!gpu) throw new Error("WebGPU is unavailable; in Node.js pass { gpu } or { device }");
    const adapter = await gpu.requestAdapter(options.adapter ?? { powerPreference: "high-performance" });
    if (!adapter) throw new Error("No compatible WebGPU adapter found");
    const device = await adapter.requestDevice(options.deviceOptions);
    try {
      return new _WebGPUMan(device, { ...options, gpu }, true);
    } catch (error) {
      device.destroy();
      throw error;
    }
  }
  /** Reject new operations after disposal. */
  assertAlive() {
    if (this.disposed) throw new Error("WebGPU manager has been disposed");
  }
  /** Attach presentation after compute initialization without creating another device. */
  attachCanvas(canvas, alphaMode = "opaque") {
    this.assertAlive();
    const context = canvas.getContext("webgpu");
    if (!context) throw new Error("Cannot create a WebGPU canvas context");
    context.configure({ device: this.device, format: this.format, alphaMode });
    if (this.canvasContext && this.canvasContext !== context) this.canvasContext.unconfigure();
    this.canvasContext = context;
    this.canvasElement = canvas;
    return this;
  }
  /** Report enabled device features and the limits used to validate this library's resources. */
  capabilities() {
    this.assertAlive();
    const names = ["maxBufferSize", "maxStorageBufferBindingSize", "maxUniformBufferBindingSize", "maxTextureDimension2D", "maxBindGroups", "maxBindingsPerBindGroup", "maxComputeWorkgroupSizeX", "maxComputeWorkgroupSizeY", "maxComputeWorkgroupSizeZ", "maxComputeInvocationsPerWorkgroup", "maxComputeWorkgroupsPerDimension"];
    return { features: Array.from(this.device.features), limits: Object.fromEntries(names.map((name) => [name, this.device.limits[name]])) };
  }
  /** Upload an array, or allocate a number of scalar elements; numbers default to f32. */
  buffer(data, options = {}) {
    this.assertAlive();
    return new GPUDataBuffer(this, data, options);
  }
  /** Create float or integer vertex data without manually specifying usage flags. */
  vertexBuffer(data, options = {}) {
    return this.buffer(data, { ...options, usage: options.usage ?? BUFFER.VERTEX | BUFFER.STORAGE | BUFFER.COPY_SRC | BUFFER.COPY_DST });
  }
  /** Create unsigned 32-bit indices, still copyable and usable by compute programs. */
  indexBuffer(data, options = {}) {
    return this.buffer(data, { ...options, type: "u32", usage: options.usage ?? BUFFER.INDEX | BUFFER.STORAGE | BUFFER.COPY_SRC | BUFFER.COPY_DST });
  }
  /** Allocate structured uniforms whose field types can be inferred or supplied. */
  uniforms(values, schema = {}, label) {
    this.assertAlive();
    return new GPUUniforms(this, values, schema, label);
  }
  /** Create a 2D image; dimensions default to the attached canvas when available. */
  texture(options = {}) {
    this.assertAlive();
    return new GPUImage(this, options);
  }
  /** Create a sampler, defaulting to nearest sampling and clamped coordinates. */
  sampler(options = {}) {
    this.assertAlive();
    return new GPUImageSampler(this, options);
  }
  /** Construct a compute program from a WGSL body or explicit complete source. */
  compute(code, options = {}) {
    this.assertAlive();
    const program = new GPUComputeProgram(this, code, options);
    this.programs.add(program);
    return program;
  }
  /** Construct a render program, using a fullscreen triangle if no vertex entry is specified. */
  render(code, options = {}) {
    this.assertAlive();
    const program = new GPURenderProgram(this, code, options);
    this.programs.add(program);
    return program;
  }
  /** Group several GPU operations into a single command-buffer submission. */
  batch(label) {
    this.assertAlive();
    return new GPUCommandBatch(this, label);
  }
  /** Wait for submitted work; run/draw themselves only submit or encode commands. */
  async done() {
    this.assertAlive();
    await this.device.queue.onSubmittedWorkDone();
    return this;
  }
  /** Compile WGSL and report source locations before creating a pipeline. */
  async shader(code, label) {
    this.assertAlive();
    const module = this.device.createShaderModule({ code, label });
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter((message) => message.type === "error");
    if (errors.length) throw new Error(errors.map((error) => `${label ?? "WGSL"}:${error.lineNum}:${error.linePos} ${error.message}`).join("\n"));
    return module;
  }
  /** Release owned resources; externally supplied devices remain usable. */
  dispose() {
    if (this.disposed) return;
    for (const program of this.programs) program.dispose();
    for (const resource of [...this.resources]) resource.dispose();
    this.context?.unconfigure();
    if (this.ownsDevice) this.device.destroy();
    this.disposed = true;
  }
};
var GPUDataBuffer = class {
  /** Infer type from typed arrays and allocation size from the number of elements. */
  constructor(gpu, data, options = {}) {
    __publicField2(this, "gpu", gpu);
    __publicField2(this, "handle");
    __publicField2(this, "type");
    __publicField2(this, "length");
    __publicField2(this, "byteLength");
    __publicField2(this, "disposed", false);
    gpu.assertAlive();
    this.type = options.type ?? (data instanceof Uint32Array ? "u32" : data instanceof Int32Array ? "i32" : "f32");
    this.length = typeof data === "number" ? data : data.length;
    if (!Number.isSafeInteger(this.length) || this.length < 0) throw new Error("Buffer length must be a nonnegative integer");
    this.byteLength = Math.max(4, this.length * 4);
    if (this.byteLength > gpu.device.limits.maxBufferSize) throw new Error("Buffer exceeds device maxBufferSize");
    const initial = typeof data === "number" ? void 0 : this.convert(data);
    this.handle = gpu.device.createBuffer({
      label: options.label,
      size: this.byteLength,
      usage: options.usage ?? BUFFER.STORAGE | BUFFER.COPY_SRC | BUFFER.COPY_DST,
      mappedAtCreation: !!initial
    });
    if (initial) {
      new Uint8Array(this.handle.getMappedRange()).set(new Uint8Array(initial.buffer, initial.byteOffset, initial.byteLength));
      this.handle.unmap();
    }
    gpu.resources.add(this);
  }
  /** Validate the lifetime and optional usage flags of a resource. */
  assertUsable(usage = 0) {
    this.gpu.assertAlive();
    if (this.disposed) throw new Error("GPU buffer has been disposed");
    if ((this.handle.usage & usage) !== usage) throw new Error("GPU buffer is missing the required usage flags");
  }
  /** Convert values without silently truncating integers or overflowing float32. */
  convert(data) {
    for (const value of data) {
      if (!Number.isFinite(value)) throw new Error("GPU arrays require finite numbers");
      if (this.type === "f32" ? !Number.isFinite(Math.fround(value)) : !Number.isInteger(value) || value < (this.type === "u32" ? 0 : -2147483648) || value > (this.type === "u32" ? 4294967295 : 2147483647)) {
        throw new Error(`GPU value does not fit ${this.type}`);
      }
    }
    const ArrayType = this.type === "u32" ? Uint32Array : this.type === "i32" ? Int32Array : Float32Array;
    return data instanceof ArrayType ? data : new ArrayType(data);
  }
  /** Update elements within capacity; offsets are elements, not bytes. */
  fill(data, offset = 0) {
    this.assertUsable(BUFFER.COPY_DST);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset + data.length > this.length) throw new Error("Buffer write exceeds allocated length");
    const values = this.convert(data);
    if (values.byteLength) this.gpu.device.queue.writeBuffer(this.handle, offset * 4, values);
    return this;
  }
  /** Copy GPU data without a CPU read; partial copies use element offsets. */
  copyFrom(source, options = {}, batch) {
    this.assertUsable(BUFFER.COPY_DST);
    source.assertUsable(BUFFER.COPY_SRC);
    if (source.gpu !== this.gpu || source.type !== this.type || source === this) throw new Error("Copy requires distinct buffers with the same device and scalar type");
    const sourceOffset = options.sourceOffset ?? 0;
    const offset = options.offset ?? 0;
    const length = options.length ?? source.length - sourceOffset;
    if (![sourceOffset, offset, length].every((value) => Number.isSafeInteger(value) && value >= 0) || sourceOffset + length > source.length || offset + length > this.length) throw new Error("Invalid buffer copy range");
    const commands = batch ?? this.gpu.batch("Buffer copy");
    commands.assertOwner(this.gpu);
    if (length) commands.encoder.copyBufferToBuffer(source.handle, sourceOffset * 4, this.handle, offset * 4, length * 4);
    if (!batch) commands.submit();
    return this;
  }
  /** Read the logical array through a temporary staging buffer, always released afterwards. */
  async read() {
    this.assertUsable(BUFFER.COPY_SRC);
    const ArrayType = this.type === "u32" ? Uint32Array : this.type === "i32" ? Int32Array : Float32Array;
    if (!this.length) return new ArrayType(0);
    const staging = this.gpu.device.createBuffer({ size: this.byteLength, usage: BUFFER.MAP_READ | BUFFER.COPY_DST });
    try {
      const commands = this.gpu.batch("Buffer readback");
      commands.encoder.copyBufferToBuffer(this.handle, 0, staging, 0, this.byteLength);
      commands.submit();
      await staging.mapAsync(1);
      return new ArrayType(staging.getMappedRange().slice(0, this.length * 4));
    } finally {
      staging.destroy();
    }
  }
  /** Release the allocation and remove it from its owner's resource list. */
  dispose() {
    if (!this.disposed) {
      this.handle.destroy();
      this.gpu.resources.delete(this);
      this.disposed = true;
    }
  }
};
var GPUUniforms = class _GPUUniforms extends GPUDataBuffer {
  /** Infer or override a flat uniform schema and upload its initial values. */
  constructor(gpu, values, schema = {}, label) {
    const structure = new GPUStruct(values, schema);
    super(gpu, structure.byteLength / 4, { usage: BUFFER.UNIFORM | BUFFER.COPY_DST | BUFFER.COPY_SRC, label });
    __publicField2(this, "structure");
    __publicField2(this, "values");
    this.structure = structure;
    this.values = _GPUUniforms.snapshot(values);
    this.set(values);
  }
  /** Keep private copies of vectors so later external mutations are not uploaded accidentally. */
  static snapshot(values) {
    return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === "number" || typeof value === "boolean" ? value : Array.from(value)]));
  }
  /** Update only specified fields while retaining the rest of the current values. */
  set(values) {
    this.assertUsable(BUFFER.COPY_DST);
    const next = { ...this.values, ..._GPUUniforms.snapshot(values) };
    const bytes = this.structure.pack(next);
    this.gpu.device.queue.writeBuffer(this.handle, 0, bytes);
    this.values = next;
    return this;
  }
};
var GPUImage = class {
  /** Default to rgba8unorm and sampled/renderable/copyable usage; storage is opt-in. */
  constructor(gpu, options = {}) {
    __publicField2(this, "gpu", gpu);
    __publicField2(this, "handle");
    __publicField2(this, "view");
    __publicField2(this, "width");
    __publicField2(this, "height");
    __publicField2(this, "format");
    __publicField2(this, "disposed", false);
    gpu.assertAlive();
    const size = options.size ?? (gpu.canvas ? [gpu.canvas.width, gpu.canvas.height] : void 0);
    if (!size || !size.every((value) => Number.isSafeInteger(value) && value > 0 && value <= gpu.device.limits.maxTextureDimension2D)) throw new Error("Provide valid texture dimensions or attach a canvas");
    [this.width, this.height] = size;
    this.format = options.format ?? "rgba8unorm";
    this.handle = gpu.device.createTexture({
      label: options.label,
      size: [this.width, this.height],
      format: this.format,
      usage: options.usage ?? TEXTURE.COPY_SRC | TEXTURE.COPY_DST | TEXTURE.BINDING | TEXTURE.ATTACHMENT
    });
    this.view = this.handle.createView();
    gpu.resources.add(this);
  }
  /** Validate that the image can still be used for the requested operation. */
  assertUsable(usage = 0) {
    this.gpu.assertAlive();
    if (this.disposed || (this.handle.usage & usage) !== usage) throw new Error("Texture is disposed or lacks required usage flags");
  }
  /** Upload texels with an explicit byte stride, preserving the selected texture format. */
  fill(data, bytesPerRow) {
    this.assertUsable(TEXTURE.COPY_DST);
    this.gpu.device.queue.writeTexture({ texture: this.handle }, data, { bytesPerRow, rowsPerImage: this.height }, [this.width, this.height]);
    return this;
  }
  /** Read uncompressed color texels, removing the 256-byte row padding used for GPU copies. */
  async read() {
    this.assertUsable(TEXTURE.COPY_SRC);
    const match = /^(r|rg|rgba|bgra)(8|16|32)(unorm|snorm|uint|sint|float)(-srgb)?$/.exec(this.format);
    if (!match) throw new Error(`Readback is not implemented for texture format ${this.format}`);
    const components = match[1] === "r" ? 1 : match[1] === "rg" ? 2 : 4;
    const rowBytes = this.width * components * Number(match[2]) / 8;
    const stride = Math.ceil(rowBytes / 256) * 256;
    const size = stride * this.height;
    if (size > this.gpu.device.limits.maxBufferSize) throw new Error("Texture readback exceeds device buffer limit");
    const staging = this.gpu.device.createBuffer({ size, usage: BUFFER.MAP_READ | BUFFER.COPY_DST });
    try {
      const commands = this.gpu.batch("Texture readback");
      commands.encoder.copyTextureToBuffer({ texture: this.handle }, { buffer: staging, bytesPerRow: stride, rowsPerImage: this.height }, [this.width, this.height]);
      commands.submit();
      await staging.mapAsync(1);
      const source = new Uint8Array(staging.getMappedRange());
      const result = new Uint8Array(rowBytes * this.height);
      for (let row = 0; row < this.height; row++) result.set(source.subarray(row * stride, row * stride + rowBytes), row * rowBytes);
      return result;
    } finally {
      staging.destroy();
    }
  }
  /** Release the texture; views must not be used after this call. */
  dispose() {
    if (!this.disposed) {
      this.handle.destroy();
      this.gpu.resources.delete(this);
      this.disposed = true;
    }
  }
};
var GPUImageSampler = class {
  /** Infer the layout type from the sampler descriptor. */
  constructor(gpu, options = {}) {
    __publicField2(this, "gpu", gpu);
    __publicField2(this, "handle");
    __publicField2(this, "type");
    this.handle = gpu.device.createSampler(options);
    this.type = options.compare ? "comparison" : [options.minFilter, options.magFilter, options.mipmapFilter].includes("linear") || (options.maxAnisotropy ?? 1) > 1 ? "filtering" : "non-filtering";
  }
};
var GPUCommandBatch = class {
  /** Create a command encoder without starting a pass. */
  constructor(gpu, label) {
    __publicField2(this, "gpu", gpu);
    __publicField2(this, "encoder");
    __publicField2(this, "submitted", false);
    this.encoder = gpu.device.createCommandEncoder({ label });
  }
  /** Guard against mixing devices or adding commands after submission. */
  assertOwner(gpu) {
    gpu.assertAlive();
    if (gpu !== this.gpu || this.submitted) throw new Error("Command batch belongs to another device or has already been submitted");
  }
  /** Submit once; completion can be awaited using gpu.done(). */
  submit() {
    this.assertOwner(this.gpu);
    this.gpu.device.queue.submit([this.encoder.finish()]);
    this.submitted = true;
    return this;
  }
};
var GPUProgram = class {
  /** Programs own only resources they create from raw data, never supplied resources. */
  constructor(gpu, code) {
    __publicField2(this, "gpu", gpu);
    __publicField2(this, "code", code);
    __publicField2(this, "bindings", /* @__PURE__ */ new Map());
    __publicField2(this, "owned", /* @__PURE__ */ new Set());
    __publicField2(this, "version", 0);
    __publicField2(this, "disposed", false);
    __publicField2(this, "groupCache");
  }
  /** Reject operations on a disposed program or its disposed owner. */
  assertAlive() {
    this.gpu.assertAlive();
    if (this.disposed) throw new Error("GPU program has been disposed");
  }
  /** Add or replace a named binding, allocating its index unless explicitly specified. */
  bind(name, value, kind, options = {}, texture) {
    this.assertAlive();
    GPUStruct.identifier(name);
    if (value.gpu !== this.gpu) throw new Error("Program resource belongs to another device");
    const previous = this.bindings.get(name);
    const group = options.group ?? previous?.group ?? 0;
    let binding = options.binding ?? (previous?.group === group ? previous.binding : void 0);
    if (!Number.isInteger(group) || group < 0 || group >= this.gpu.device.limits.maxBindGroups) throw new Error("Invalid bind group index");
    if (binding === void 0) {
      binding = 0;
      while ([...this.bindings.values()].some((item) => item.name !== name && item.group === group && item.binding === binding)) binding++;
    }
    if (!Number.isInteger(binding) || binding < 0 || binding >= this.gpu.device.limits.maxBindingsPerBindGroup) throw new Error("Invalid binding index");
    if ([...this.bindings.values()].some((item) => item.name !== name && item.group === group && item.binding === binding)) throw new Error("Duplicate GPU binding index");
    this.bindings.set(name, { name, value, kind, group, binding, visibility: options.visibility ?? previous?.visibility, texture });
    this.version++;
    this.groupCache = void 0;
    if (previous && previous.value !== value && previous.value instanceof GPUDataBuffer && ![...this.bindings.values()].some((item) => item.value === previous.value) && this.owned.delete(previous.value)) previous.value.dispose();
    return this;
  }
  /** Bind read-only scalar data, uploading raw arrays automatically. */
  read(name, data, options = {}) {
    this.assertAlive();
    const buffer = data instanceof GPUDataBuffer ? data : this.gpu.buffer(data, options);
    try {
      this.bind(name, buffer, "read", options);
      if (!(data instanceof GPUDataBuffer)) this.owned.add(buffer);
      return this;
    } catch (error) {
      if (!(data instanceof GPUDataBuffer)) buffer.dispose();
      throw error;
    }
  }
  /** Bind writable scalar data; omit size to match the first storage input. */
  output(name, data, binding = {}) {
    this.assertAlive();
    if (data instanceof GPUDataBuffer) return this.bind(name, data, "write", binding);
    const options = { ...data, ...binding };
    const like = options.like ?? [...this.bindings.values()].find((item) => item.kind === "read" || item.kind === "write")?.value;
    const length = options.length ?? like?.length;
    if (length === void 0) throw new Error("Specify output length or bind an input first");
    const buffer = this.gpu.buffer(length, { ...options, type: options.type ?? like?.type });
    try {
      this.bind(name, buffer, "write", options);
      this.owned.add(buffer);
      return this;
    } catch (error) {
      buffer.dispose();
      throw error;
    }
  }
  /** Infer structured parameters, or reuse an existing uniform resource. */
  uniforms(name, values, options = {}) {
    this.assertAlive();
    const buffer = values instanceof GPUUniforms ? values : this.gpu.uniforms(values, options.schema, name);
    try {
      this.bind(name, buffer, "uniform", options);
      if (!(values instanceof GPUUniforms)) this.owned.add(buffer);
      return this;
    } catch (error) {
      if (!(values instanceof GPUUniforms)) buffer.dispose();
      throw error;
    }
  }
  /** Update a previously declared parameter structure without rebuilding its pipeline. */
  setUniforms(name, values) {
    const buffer = this.buffer(name);
    if (!(buffer instanceof GPUUniforms)) throw new Error(`Not a uniform structure: ${name}`);
    buffer.set(values);
    return this;
  }
  /** Retrieve a resource for readback, reuse in another program or direct updates. */
  buffer(name) {
    this.assertAlive();
    const value = this.bindings.get(name)?.value;
    if (!(value instanceof GPUDataBuffer)) throw new Error(`Unknown buffer: ${name}`);
    return value;
  }
  /** Bind a sampled or storage image; storage access defaults to write-only. */
  texture(name, image, options = {}) {
    return this.bind(name, image, options.storage ? "storageTexture" : "texture", options, options);
  }
  /** Bind a sampler, automatically creating it from options when omitted. */
  sampler(name, sampler = {}, options = {}) {
    return this.bind(name, sampler instanceof GPUImageSampler ? sampler : this.gpu.sampler(sampler), "sampler", options);
  }
  /** Generate WGSL declarations from binding metadata, with no source-code reflection. */
  declarations() {
    return [...this.bindings.values()].map((item) => {
      const prefix = `@group(${item.group}) @binding(${item.binding})`;
      if (item.kind === "uniform") {
        const type = `Params_${item.name}`;
        return `${item.value.structure.declaration(type)}
${prefix} var<uniform> ${item.name}: ${type};`;
      }
      if (item.kind === "read" || item.kind === "write") return `${prefix} var<storage, ${item.kind === "read" ? "read" : "read_write"}> ${item.name}: array<${item.value.type}>;`;
      if (item.kind === "sampler") return `${prefix} var ${item.name}: ${item.value.type === "comparison" ? "sampler_comparison" : "sampler"};`;
      const image = item.value;
      if (item.kind === "storageTexture") {
        const access = item.texture?.access ?? "write-only";
        return `${prefix} var ${item.name}: texture_storage_2d<${image.format}, ${access === "write-only" ? "write" : access === "read-only" ? "read" : "read_write"}>;`;
      }
      const sample = this.sampleType(item);
      return `${prefix} var ${item.name}: ${sample === "depth" ? "texture_depth_2d" : `texture_2d<${sample === "sint" ? "i32" : sample === "uint" ? "u32" : "f32"}>`};`;
    }).join("\n");
  }
  /** Infer texture sample type; 32-bit float textures default to unfilterable. */
  sampleType(item) {
    const format = item.value.format;
    return item.texture?.sampleType ?? (format.startsWith("depth") ? "depth" : format.endsWith("sint") ? "sint" : format.endsWith("uint") ? "uint" : format.includes("32float") ? "unfilterable-float" : "float");
  }
  /** Build explicit layouts so unused declared resources remain valid bindings. */
  layout(compute) {
    const count = Math.max(-1, ...[...this.bindings.values()].map((item) => item.group)) + 1;
    const layouts = [];
    for (let group = 0; group < count; group++) {
      const entries = [...this.bindings.values()].filter((item) => item.group === group).map((item) => {
        const entry = { binding: item.binding, visibility: item.visibility ?? (compute ? STAGE.COMPUTE : item.kind === "write" || item.kind === "storageTexture" ? STAGE.FRAGMENT : STAGE.VERTEX | STAGE.FRAGMENT) };
        if (item.kind === "uniform" || item.kind === "read" || item.kind === "write") entry.buffer = { type: item.kind === "uniform" ? "uniform" : item.kind === "read" ? "read-only-storage" : "storage" };
        else if (item.kind === "sampler") entry.sampler = { type: item.value.type };
        else if (item.kind === "storageTexture") entry.storageTexture = { access: item.texture?.access ?? "write-only", format: item.value.format, viewDimension: "2d" };
        else entry.texture = { sampleType: this.sampleType(item), viewDimension: "2d" };
        return entry;
      });
      layouts.push(this.gpu.device.createBindGroupLayout({ entries }));
    }
    return this.gpu.device.createPipelineLayout({ bindGroupLayouts: layouts });
  }
  /** Validate resources and reuse groups until a binding or pipeline changes. */
  groups(pipeline) {
    for (const item of this.bindings.values()) {
      if (item.value instanceof GPUDataBuffer) {
        item.value.assertUsable(item.kind === "uniform" ? BUFFER.UNIFORM : BUFFER.STORAGE);
        const limit = item.kind === "uniform" ? this.gpu.device.limits.maxUniformBufferBindingSize : this.gpu.device.limits.maxStorageBufferBindingSize;
        if (item.value.byteLength > limit) throw new Error(`Binding exceeds device size limit: ${item.name}`);
      } else if (item.value instanceof GPUImage) item.value.assertUsable(item.kind === "storageTexture" ? TEXTURE.STORAGE : TEXTURE.BINDING);
    }
    if (this.groupCache?.pipeline === pipeline && this.groupCache.version === this.version) return this.groupCache.groups;
    const count = Math.max(-1, ...[...this.bindings.values()].map((item) => item.group)) + 1;
    const groups = [];
    for (let group = 0; group < count; group++) {
      const entries = [...this.bindings.values()].filter((item) => item.group === group).map((item) => ({
        binding: item.binding,
        resource: item.value instanceof GPUDataBuffer ? { buffer: item.value.handle } : item.value instanceof GPUImage ? item.value.view : item.value.handle
      }));
      groups.push(this.gpu.device.createBindGroup({ layout: pipeline.getBindGroupLayout(group), entries }));
    }
    this.groupCache = { pipeline, groups, version: this.version };
    return groups;
  }
  /** Infer dispatch length only from storage resources, never from parameter buffers. */
  dataLength() {
    const buffer = [...this.bindings.values()].find((item) => item.kind === "read" || item.kind === "write")?.value;
    if (!buffer) throw new Error("Specify dispatch dimensions or bind a storage buffer");
    return buffer.length;
  }
  /** Release program-created buffers; borrowed resources stay alive for other programs. */
  dispose() {
    if (this.disposed) return;
    for (const resource of this.owned) resource.dispose();
    this.owned.clear();
    this.bindings.clear();
    this.groupCache = void 0;
    this.gpu.programs.delete(this);
    this.disposed = true;
  }
};
var GPUComputeProgram = class _GPUComputeProgram extends GPUProgram {
  /** Default to 64 invocations along X, with explicit size and entry point overrides. */
  constructor(gpu, code, options = {}) {
    super(gpu, code);
    __publicField2(this, "options", options);
    __publicField2(this, "pipelineKey", "");
    __publicField2(this, "pipeline");
    __publicField2(this, "workgroupSize");
    this.workgroupSize = _GPUComputeProgram.grid(options.workgroupSize ?? 64);
    const limits = gpu.device.limits;
    if (this.workgroupSize.some((value) => value < 1) || this.workgroupSize[0] > limits.maxComputeWorkgroupSizeX || this.workgroupSize[1] > limits.maxComputeWorkgroupSizeY || this.workgroupSize[2] > limits.maxComputeWorkgroupSizeZ || this.workgroupSize.reduce((a, b) => a * b, 1) > limits.maxComputeInvocationsPerWorkgroup) throw new Error("Workgroup size exceeds device limits");
    if (options.entryPoint) GPUStruct.identifier(options.entryPoint);
  }
  /** Normalize logical invocation dimensions; zero-sized work is allowed. */
  static grid(value) {
    const grid = typeof value === "number" ? [value, 1, 1] : [...value];
    if (!grid.every((item) => Number.isSafeInteger(item) && item >= 0)) throw new Error("GPU dimensions must be nonnegative integers");
    return grid;
  }
  /** Return the complete generated source for inspection or diagnostics. */
  source(size = this.dataLength()) {
    if (this.options.source) return `${this.declarations()}
${this.code}`;
    const grid = _GPUComputeProgram.grid(size);
    const bounds = this.options.boundsCheck === false ? "" : `if (id.x >= ${grid[0]}u || id.y >= ${grid[1]}u || id.z >= ${grid[2]}u) { return; }`;
    return `${this.declarations()}
@compute @workgroup_size(${this.workgroupSize.join(", ")})
fn ${this.options.entryPoint ?? "main"}(@builtin(global_invocation_id) id: vec3<u32>) {
${bounds}
${this.code}
}`;
  }
  /** Encode or submit a dispatch; dimensions count elements, not workgroups. */
  async run(size = this.dataLength(), batch) {
    this.assertAlive();
    const grid = _GPUComputeProgram.grid(size);
    if (grid.some((value) => value === 0)) return this;
    const dispatch = grid.map((value, axis) => Math.ceil(value / this.workgroupSize[axis]));
    if (dispatch.some((value) => value > this.gpu.device.limits.maxComputeWorkgroupsPerDimension)) throw new Error("Dispatch exceeds device limits; split the operation into batches");
    const commands = batch ?? this.gpu.batch(this.options.label);
    commands.assertOwner(this.gpu);
    const key = `${this.version}/${grid.join(",")}`;
    const version = this.version;
    if (this.pipelineKey !== key || !this.pipeline) {
      this.pipelineKey = key;
      const layout = this.layout(true);
      this.pipeline = this.gpu.shader(this.source(grid), this.options.label).then((module) => this.gpu.device.createComputePipelineAsync({ label: this.options.label, layout, compute: { module, entryPoint: this.options.entryPoint ?? "main", constants: this.options.constants } }));
    }
    const pipeline = await this.pipeline;
    this.assertAlive();
    commands.assertOwner(this.gpu);
    if (version !== this.version) throw new Error("Bindings changed during pipeline preparation; await run before changing resources");
    const groups = this.groups(pipeline);
    const pass = commands.encoder.beginComputePass({ label: this.options.label });
    pass.setPipeline(pipeline);
    groups.forEach((group, index) => pass.setBindGroup(index, group));
    pass.dispatchWorkgroups(dispatch[0], dispatch[1], dispatch[2]);
    pass.end();
    if (!batch) commands.submit();
    return this;
  }
};
var GPURenderProgram = class extends GPUProgram {
  /** Accept WGSL functions; fragmentMain and a fullscreen vertex are the defaults. */
  constructor(gpu, code, options = {}) {
    super(gpu, code);
    __publicField2(this, "options", options);
    __publicField2(this, "pipelineKey", "");
    __publicField2(this, "pipeline");
    __publicField2(this, "vertexBuffers", /* @__PURE__ */ new Map());
    __publicField2(this, "indexBuffer");
    if (options.vertexEntry) GPUStruct.identifier(options.vertexEntry);
    if (options.fragmentEntry) GPUStruct.identifier(options.fragmentEntry);
  }
  /** Bind a vertex buffer with either an explicit layout or an inferred packed vector. */
  vertex(slot, buffer, options = {}) {
    this.assertAlive();
    buffer.assertUsable(BUFFER.VERTEX);
    if (buffer.gpu !== this.gpu || !Number.isInteger(slot) || slot < 0 || slot >= this.gpu.device.limits.maxVertexBuffers) throw new Error("Invalid vertex buffer device or slot");
    const components = options.components ?? 2;
    const format = `${buffer.type === "f32" ? "float" : buffer.type === "i32" ? "sint" : "uint"}32${components === 1 ? "" : `x${components}`}`;
    const layout = options.layout ?? { arrayStride: components * 4, attributes: [{ shaderLocation: options.location ?? slot, offset: 0, format }] };
    if (layout.arrayStride <= 0 || buffer.length * 4 % layout.arrayStride) throw new Error("Vertex data must contain complete vertices");
    this.vertexBuffers.set(slot, { buffer, layout, count: buffer.length * 4 / layout.arrayStride });
    this.version++;
    return this;
  }
  /** Use an unsigned 32-bit index array already allocated with INDEX usage. */
  indices(buffer) {
    this.assertAlive();
    buffer.assertUsable(BUFFER.INDEX);
    if (buffer.gpu !== this.gpu || buffer.type !== "u32") throw new Error("Index buffer must contain u32 values on this device");
    this.indexBuffer = buffer;
    this.version++;
    return this;
  }
  /** Return generated declarations and, when needed, a procedural fullscreen vertex. */
  source() {
    const fullscreen = this.options.vertexEntry ? "" : `@vertex fn dntiFullscreenVertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
let p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
return vec4<f32>(p[index], 0.0, 1.0);
}`;
    return `${this.declarations()}
${fullscreen}
${this.code}`;
  }
  /** Draw inferred vertices, or specify a count, target, viewport and instances. */
  async draw(count, options = {}, batch) {
    this.assertAlive();
    const target = options.target;
    if (target) {
      target.assertUsable(TEXTURE.ATTACHMENT);
      if (target.gpu !== this.gpu) throw new Error("Render target belongs to another device");
    }
    if (!target && !this.gpu.context) throw new Error("Drawing requires a canvas or a target texture");
    const instances = options.instances ?? 1;
    const first = this.indexBuffer ? options.firstIndex ?? 0 : options.firstVertex ?? 0;
    count ?? (count = this.indexBuffer ? this.indexBuffer.length - first : (this.vertexBuffers.get(0)?.count ?? 3) - first);
    if (![count, instances, first, options.firstInstance ?? 0].every((value) => Number.isSafeInteger(value) && value >= 0)) throw new Error("Invalid draw range");
    if (!count || !instances) return this;
    if (!Number.isSafeInteger(options.baseVertex ?? 0)) throw new Error("Invalid base vertex");
    if (this.indexBuffer && first + count > this.indexBuffer.length) throw new Error("Draw exceeds index buffer length");
    for (const vertex of this.vertexBuffers.values()) {
      const needed = vertex.layout.stepMode === "instance" ? (options.firstInstance ?? 0) + instances : this.indexBuffer ? 0 : first + count;
      if (needed > vertex.count) throw new Error("Draw exceeds vertex buffer length");
    }
    if (!this.options.vertexEntry && (first + count > 3 || this.indexBuffer)) throw new Error("The default fullscreen vertex draws at most three non-indexed vertices");
    const commands = batch ?? this.gpu.batch(this.options.label);
    commands.assertOwner(this.gpu);
    const format = target?.format ?? this.gpu.format;
    const key = `${this.version}/${format}`;
    const version = this.version;
    if (this.pipelineKey !== key || !this.pipeline) {
      this.pipelineKey = key;
      const slots = Math.max(-1, ...this.vertexBuffers.keys()) + 1;
      const buffers = Array.from({ length: slots }, (_, slot) => this.vertexBuffers.get(slot)?.layout ?? null);
      const layout = this.layout(false);
      const primitive = { topology: "triangle-list", ...this.options.primitive };
      if (this.indexBuffer && (primitive.topology === "triangle-strip" || primitive.topology === "line-strip")) {
        primitive.stripIndexFormat ?? (primitive.stripIndexFormat = "uint32");
        if (primitive.stripIndexFormat !== "uint32") throw new Error("Index buffers in this API require uint32 stripIndexFormat");
      }
      this.pipeline = this.gpu.shader(this.source(), this.options.label).then((module) => this.gpu.device.createRenderPipelineAsync({
        label: this.options.label,
        layout,
        vertex: { module, entryPoint: this.options.vertexEntry ?? "dntiFullscreenVertex", buffers, constants: this.options.constants },
        fragment: { module, entryPoint: this.options.fragmentEntry ?? "fragmentMain", constants: this.options.constants, targets: [{ format, blend: this.options.blend }] },
        primitive
      }));
    }
    const pipeline = await this.pipeline;
    this.assertAlive();
    commands.assertOwner(this.gpu);
    if (version !== this.version) throw new Error("Bindings changed during pipeline preparation; await draw before changing resources");
    for (const vertex of this.vertexBuffers.values()) vertex.buffer.assertUsable(BUFFER.VERTEX);
    this.indexBuffer?.assertUsable(BUFFER.INDEX);
    const groups = this.groups(pipeline);
    const pass = commands.encoder.beginRenderPass({ label: this.options.label, colorAttachments: [{
      view: target?.view ?? this.gpu.context.getCurrentTexture().createView(),
      clearValue: options.clear ?? [0, 0, 0, 1],
      loadOp: options.load ? "load" : "clear",
      storeOp: "store"
    }] });
    pass.setPipeline(pipeline);
    groups.forEach((group, index) => pass.setBindGroup(index, group));
    this.vertexBuffers.forEach((vertex, slot) => pass.setVertexBuffer(slot, vertex.buffer.handle));
    if (options.viewport) pass.setViewport(...options.viewport, 0, 1);
    if (this.indexBuffer) {
      pass.setIndexBuffer(this.indexBuffer.handle, "uint32");
      pass.drawIndexed(count, instances, first, options.baseVertex ?? 0, options.firstInstance ?? 0);
    } else pass.draw(count, instances, first, options.firstInstance ?? 0);
    pass.end();
    if (!batch) commands.submit();
    return this;
  }
};

// ../dist/lib/Code/WebGPU/WGSLPrograms.js
var __defProp3 = Object.defineProperty;
var __defNormalProp3 = (obj, key, value) => key in obj ? __defProp3(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField3 = (obj, key, value) => __defNormalProp3(obj, typeof key !== "symbol" ? key + "" : key, value);
function bind(program, bindings, reserved = []) {
  const names = new Set(reserved);
  for (const [name, value] of Object.entries(bindings.reads ?? {})) {
    if (names.has(name)) throw new Error(`Duplicate WGSL resource: ${name}`);
    names.add(name);
    program.read(name, value);
  }
  for (const [name, value] of Object.entries(bindings.uniforms ?? {})) {
    if (names.has(name)) throw new Error(`Duplicate WGSL resource: ${name}`);
    names.add(name);
    program.uniforms(name, value);
  }
}
var WGSLCompute = class {
  /** Construct bindings without executing the shader or reading its output. */
  constructor(gpu, code, options, refresh) {
    __publicField3(this, "options", options);
    __publicField3(this, "refresh", refresh);
    __publicField3(this, "program");
    __publicField3(this, "output");
    this.program = gpu.compute(code, options);
    try {
      if (options.input !== void 0) this.program.read("kernelInput", options.input);
      bind(this.program, options, ["kernelInput", "kernelOutput"]);
      this.program.output("kernelOutput", options.output ?? (typeof options.size === "number" ? { length: options.size } : void 0));
      this.output = this.program.buffer("kernelOutput");
      if (options.input instanceof GPUDataBuffer && options.input === this.output || Object.values(options.reads ?? {}).includes(this.output)) throw new Error("WGSL compute input and output must be separate buffers; use ping-pong");
    } catch (error) {
      this.program.dispose();
      throw error;
    }
  }
  /** Update referenced structures and dispatch; output remains on the GPU. */
  async run(size = this.options.size ?? this.output.length) {
    this.refresh();
    if (typeof size === "number" && size > this.output.length) throw new Error("compute size exceeds output length");
    if (!this.options.source && typeof size === "number" && this.options.input !== void 0 && size > this.program.buffer("kernelInput").length) throw new Error("compute size exceeds input length: kernelInput");
    await this.program.run(size);
    return this;
  }
  /** Release program-owned resources, preserving borrowed inputs, uniforms and outputs. */
  dispose() {
    this.program.dispose();
  }
};
var WGSLRender = class {
  /** Create presentation using the compute device and named resources. */
  constructor(gpu, code, options, refresh) {
    __publicField3(this, "gpu", gpu);
    __publicField3(this, "options", options);
    __publicField3(this, "refresh", refresh);
    __publicField3(this, "program");
    if (options.canvas) gpu.attachCanvas(options.canvas);
    this.program = gpu.render(code, options);
    try {
      bind(this.program, options);
    } catch (error) {
      this.program.dispose();
      throw error;
    }
  }
  /** Update referenced structures, select this canvas and submit a draw. */
  async draw(count = this.options.count, options = this.options.draw ?? {}) {
    this.refresh();
    if (this.options.canvas && this.gpu.canvas !== this.options.canvas) this.gpu.attachCanvas(this.options.canvas);
    await this.program.draw(count, options);
    return this;
  }
  /** Release this render program without destroying buffers supplied by compute. */
  dispose() {
    this.program.dispose();
  }
};

// ../dist/lib/Code/WebGPU/GPUKernel.js
var __defProp4 = Object.defineProperty;
var __defNormalProp4 = (obj, key, value) => key in obj ? __defProp4(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField4 = (obj, key, value) => __defNormalProp4(obj, typeof key !== "symbol" ? key + "" : key, value);
var EnumParameter = class {
  constructor(values, fallback = false) {
    __publicField4(this, "values", values);
    __publicField4(this, "fallback", fallback);
  }
  /** Unknown strings use the fallback; already encoded values can be passed explicitly. */
  encode(value) {
    if (typeof value === "number" || typeof value === "boolean") return value;
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(this.values, value) ? this.values[value] : this.fallback;
  }
};
var GPUKernel = class {
  constructor(runtime, definition, scope) {
    __publicField4(this, "runtime", runtime);
    __publicField4(this, "definition", definition);
    __publicField4(this, "scope", scope);
    __publicField4(this, "calculations", /* @__PURE__ */ new Map());
    __publicField4(this, "extras", () => ({}));
    __publicField4(this, "disposed", false);
  }
  /** Supply defaults such as time; per-invocation overrides have higher priority. */
  uniforms(values) {
    this.extras = values;
    return this;
  }
  /** Refresh the lexical scope when an inline definition is reused from another invocation. */
  bindScope(scope) {
    this.scope = scope;
    return this;
  }
  /** Resolve only captured values, converting enum arguments before uploading them. */
  values(overrides) {
    const defaults = { ...this.scope(), ...this.extras() };
    const known = /* @__PURE__ */ new Set([...this.definition.parameters.map((parameter) => parameter.name), ...this.definition.compiled.captures.map((capture) => capture.path)]);
    for (const key of Object.keys(overrides)) if (!known.has(key)) throw new Error(`Unknown kernel parameter: ${key}`);
    for (const [name, value] of Object.entries(overrides)) defaults[name] = value;
    for (const parameter of this.definition.parameters) {
      if (defaults[parameter.name] === void 0 && parameter.default !== void 0) defaults[parameter.name] = parameter.default;
      if (parameter.choice) defaults[parameter.name] = new EnumParameter(parameter.choice.values, parameter.choice.fallback).encode(defaults[parameter.name]);
    }
    return defaults;
  }
  /** Retrieve a reusable calculation with its own output and serialized execution. */
  calculation(slot = "default") {
    if (this.disposed) throw new Error("GPU kernel has been disposed");
    let calculation = this.calculations.get(slot);
    if (!calculation) {
      calculation = new GPUCalculation(this);
      this.calculations.set(slot, calculation);
    }
    return calculation;
  }
  /** Compute over the first declared array, returning GPU data rather than CPU values. */
  compute(input, overrides = {}, slot = "default") {
    const array = this.definition.parameters.find((parameter) => parameter.array)?.name;
    if (input !== void 0 && !array) throw new Error("compute input requires an array parameter in create wgsl");
    if (array && input !== void 0 && Object.prototype.hasOwnProperty.call(overrides, array)) throw new Error(`Input and override both specify ${array}`);
    return this.calculation(slot).run({ ...overrides, ...array && input !== void 0 ? { [array]: input } : {} });
  }
  /** Bind scalar, array and enum arguments in declaration order. */
  calculate(argumentsList, slot = "default") {
    if (argumentsList.length > this.definition.parameters.length) throw new Error("Too many calculate arguments");
    return this.calculation(slot).run(Object.fromEntries(argumentsList.map((value, index) => [this.definition.parameters[index].name, value])));
  }
  /** Explicitly release a slot before changing its data shape; old results then become invalid. */
  reset(slot = "default") {
    this.calculations.get(slot)?.dispose();
    this.calculations.delete(slot);
    return this;
  }
  /** Release this program's calculations without destroying externally provided inputs. */
  dispose() {
    for (const calculation of this.calculations.values()) calculation.dispose();
    this.calculations.clear();
    this.disposed = true;
  }
};
var GPUCalculation = class {
  constructor(kernel) {
    __publicField4(this, "kernel", kernel);
    __publicField4(this, "fn");
    __publicField4(this, "current", {});
    __publicField4(this, "output");
    __publicField4(this, "tail", Promise.resolve());
    __publicField4(this, "disposed", false);
  }
  /** Serialize updates so overlapping calls cannot overwrite parameters of an in-flight preparation. */
  run(overrides = {}) {
    const operation = this.tail.catch(() => {
    }).then(async () => {
      if (this.disposed) throw new Error("GPU calculation has been disposed");
      this.current = this.kernel.values(overrides);
      const arrays = this.kernel.definition.compiled.captures.filter((capture) => capture.kind === "array");
      const first = this.current[this.kernel.definition.parameters.find((parameter) => parameter.array)?.name ?? arrays[0]?.path];
      const size = first instanceof GPUDataBuffer ? first.length : Array.isArray(first) || ArrayBuffer.isView(first) ? first.length : 1;
      if (size > 16777216) throw new Error("Mathematical kernels currently use f32 indices; use explicit WGSL for more than 2**24 elements");
      if (this.output && size !== this.output.length) throw new Error("Kernel input length changed; reset the calculation slot explicitly");
      if (this.output && arrays.some((capture) => this.current[capture.path] === this.output)) throw new Error("Kernel input aliases its output; use another calculation slot or ping-pong buffers");
      if (!this.fn) {
        const gpu = await this.kernel.runtime.manager();
        const output = gpu.buffer(size);
        try {
          this.fn = await this.kernel.runtime.create(this.kernel.definition.compiled, () => this.current, { output, label: this.kernel.definition.label });
          if (this.disposed) {
            this.fn.dispose();
            throw new Error("GPU calculation was disposed during preparation");
          }
          this.output = output;
        } catch (error) {
          output.dispose();
          throw error;
        }
      }
      await this.fn.run(size);
      return this.output;
    });
    this.tail = operation;
    return operation;
  }
  /** Explicit readback of this calculation's latest output. */
  async read() {
    await this.tail;
    if (!this.output) throw new Error("Run the calculation before reading");
    return this.output.read();
  }
  /** Release output and function; borrowed input buffers are preserved. */
  dispose() {
    this.disposed = true;
    this.fn?.dispose();
    this.output?.dispose();
  }
};

// ../dist/lib/Code/WebGPU/WGSLSource.js
var __defProp5 = Object.defineProperty;
var __defNormalProp5 = (obj, key, value) => key in obj ? __defProp5(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField5 = (obj, key, value) => __defNormalProp5(obj, typeof key !== "symbol" ? key + "" : key, value);
var WGSLSource = class {
  /** Retain the source and diagnostic label without guessing whether a string is code. */
  constructor(text, label = "inline WGSL") {
    __publicField5(this, "text", text);
    __publicField5(this, "label", label);
    if (typeof text !== "string") throw new Error("WGSL source must be text");
    Object.freeze(this);
  }
  /** Return the original shader for inspection/export. */
  toString() {
    return this.text;
  }
};
function wgsl(text, label) {
  if (typeof text === "string") return new WGSLSource(text, label);
  if (text.length !== 1 || arguments.length > 1) throw new Error("WGSL template interpolation is not supported; use uniforms");
  return new WGSLSource(text.raw[0].replace(/\\`/g, "`").replace(/\\\$\{/g, "${"));
}

// ../dist/lib/Code/WebGPU/ComputeRuntime.js
var __defProp6 = Object.defineProperty;
var __defNormalProp6 = (obj, key, value) => key in obj ? __defProp6(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField6 = (obj, key, value) => __defNormalProp6(obj, typeof key !== "symbol" ? key + "" : key, value);
var ComputeFunction = class {
  /** Create the program, infer its output size and capture only referenced variables. */
  constructor(gpu, compiled, scope, options = {}) {
    __publicField6(this, "gpu", gpu);
    __publicField6(this, "compiled", compiled);
    __publicField6(this, "scope", scope);
    __publicField6(this, "options", options);
    __publicField6(this, "program");
    __publicField6(this, "output");
    __publicField6(this, "arrays", /* @__PURE__ */ new Map());
    __publicField6(this, "external", /* @__PURE__ */ new Set());
    const workgroup = options.workgroupSize ?? 64;
    const argumentsWGSL = compiled.arguments.map((argument) => argument === "value" && options.input ? "f32(kernelInput[id.x])" : "f32(id.x)");
    const code = `${compiled.wgsl}
@compute @workgroup_size(${workgroup})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
if (id.x >= kernelDispatch.count || id.x >= arrayLength(&kernelOutput)) { return; }
${options.input ? "if (id.x >= arrayLength(&kernelInput)) { return; }" : ""}
kernelOutput[id.x] = kernelFunction(${argumentsWGSL.join(", ")});
}`;
    this.program = gpu.compute(code, { source: true, workgroupSize: workgroup, label: options.label });
    try {
      const values = scope();
      if (options.input) this.array("kernelInput", options.input());
      for (const capture of compiled.captures) if (capture.kind === "array") this.array(capture.name, values[capture.path]);
      const inferred = options.input ? this.program.buffer("kernelInput").length : this.arrays.values().next().value?.length ?? 1;
      this.program.output("kernelOutput", options.output ?? { length: options.size ?? inferred, type: "f32" });
      this.output = this.program.buffer("kernelOutput");
      if (this.output.type !== "f32") throw new Error("Computed functions currently produce f32 arrays");
      this.program.uniforms("kernelDispatch", { count: this.output.length }, { schema: { count: "u32" } });
      const uniforms = this.parameters(values);
      if (Object.keys(uniforms).length) this.program.uniforms("kernelParams", uniforms, { schema: Object.fromEntries(compiled.captures.filter((capture) => capture.type && capture.kind === "scalar").map((capture) => [capture.name, capture.type])) });
    } catch (error) {
      this.program.dispose();
      throw error;
    }
  }
  /** Bind a captured array once, or upload its latest contents within the existing capacity. */
  array(name, value) {
    if (!(value instanceof GPUDataBuffer) && !Array.isArray(value) && !(value instanceof Float32Array) && !(value instanceof Int32Array) && !(value instanceof Uint32Array)) throw new Error(`compute expects an array or GPU buffer for ${name}`);
    const current = this.arrays.get(name);
    if (!current) {
      this.program.read(name, value);
      this.arrays.set(name, this.program.buffer(name));
      if (value instanceof GPUDataBuffer) this.external.add(name);
    } else if (this.external.has(name)) {
      if (!(value instanceof GPUDataBuffer) || value.length !== current.length || value.type !== current.type) throw new Error(`Captured GPU buffer ${name} changed shape or type; create a new compute function`);
      if (value !== current) {
        this.program.read(name, value);
        this.arrays.set(name, value);
      }
      value.assertUsable();
    } else {
      if (value instanceof GPUDataBuffer || value.length !== current.length) throw new Error(`Captured array ${name} changed length; create a new compute function`);
      current.fill(value);
    }
  }
  /** Keep numeric/boolean captures in a uniform structure; object fields are individual captures. */
  parameters(values) {
    const params = {};
    for (const capture of this.compiled.captures) {
      if (capture.kind !== "scalar") continue;
      const value = values[capture.path];
      if (typeof value !== "number" && typeof value !== "boolean") throw new Error(`compute expects a number or boolean for ${capture.path}`);
      params[capture.name] = value;
    }
    return params;
  }
  /** Refresh captures and submit the function; no result is implicitly copied back to CPU. */
  async run(size = this.options.size ?? this.output.length) {
    const values = this.scope();
    if (this.options.input) this.array("kernelInput", this.options.input());
    for (const capture of this.compiled.captures) if (capture.kind === "array") this.array(capture.name, values[capture.path]);
    const params = this.parameters(values);
    if (Object.keys(params).length) this.program.setUniforms("kernelParams", params);
    if (!Number.isSafeInteger(size) || size < 0 || size > this.output.length) throw new Error("compute size must fit the output length");
    this.program.setUniforms("kernelDispatch", { count: size });
    await this.program.run(size);
    return this;
  }
  /** Release resources created by this function, preserving explicitly supplied buffers. */
  dispose() {
    this.program.dispose();
  }
};
var ComputeRuntime = class {
  /** Supply a manager explicitly for Node.js or reuse automatic browser initialization. */
  constructor(gpu, loadSource = async (path) => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Cannot load WGSL ${path}: HTTP ${response.status}`);
    return response.text();
  }) {
    __publicField6(this, "loadSource", loadSource);
    __publicField6(this, "gpu");
    __publicField6(this, "ownsManager");
    __publicField6(this, "disposed", false);
    __publicField6(this, "structures", /* @__PURE__ */ new WeakMap());
    __publicField6(this, "kernels", /* @__PURE__ */ new Map());
    __publicField6(this, "activeKernel");
    this.ownsManager = !gpu;
    if (gpu) this.gpu = Promise.resolve(gpu);
  }
  /** Obtain the single device shared by structures, compute and render in this document. */
  async manager() {
    if (this.disposed) throw new Error("Compute runtime has been disposed");
    this.gpu ?? (this.gpu = WebGPUMan.create());
    return this.gpu;
  }
  /** Define a mathematical program once; repeated inline calculations reuse their named instance. */
  kernel(id, definition, scope) {
    if (this.disposed) throw new Error("Compute runtime has been disposed");
    let kernel = this.kernels.get(id);
    if (!kernel) {
      kernel = new GPUKernel(this, definition, scope);
      this.kernels.set(id, kernel);
    } else kernel.bindScope(scope);
    return kernel;
  }
  /** Select the mathematical program used by the short compute expression. */
  use(kernel) {
    if (kernel.runtime !== this) throw new Error("Kernel belongs to another runtime");
    this.activeKernel = kernel;
    return this;
  }
  /** Execute the selected program, preserving the result buffer of each destination slot. */
  compute(input, overrides = {}, slot = "default") {
    if (!this.activeKernel) throw new Error("Select a mathematical program with use before compute");
    return this.activeKernel.compute(input, overrides, slot);
  }
  /** Define a flat structure from object/class fields or DSL expressions, retaining a getter for updates. */
  async uniforms(values, schema = {}) {
    const fields = () => Object.fromEntries(Object.entries(values()).filter(([, value]) => typeof value !== "function"));
    const uniforms = (await this.manager()).uniforms(fields(), schema);
    this.structures.set(uniforms, fields);
    return uniforms;
  }
  /** Refresh only the structures referenced by the program being executed. */
  refresh(bindings) {
    for (const value of new Set(Object.values(bindings.uniforms ?? {}))) {
      if (!(value instanceof GPUUniforms)) continue;
      const getter = this.structures.get(value);
      if (getter) value.set(getter());
    }
  }
  /** Load WGSL from a file or use inline source; Node can inject fs.readFile as the loader. */
  async code(source) {
    if (source.file !== void 0 === (source.wgsl !== void 0)) throw new Error("Specify exactly one WGSL file or inline wgsl source");
    const value = source.file ?? source.wgsl;
    if (value instanceof WGSLSource) return value.text;
    if (typeof value !== "string") throw new Error("Shader source must be a path, string or wgsl value");
    return source.file !== void 0 ? this.loadSource(value) : value;
  }
  /** Prepare a WGSL compute program sharing the same buffers as translated functions. */
  async fromWGSL(source, options = {}) {
    const value = source.file ?? source.wgsl;
    return new WGSLCompute(await this.manager(), await this.code(source), { label: value instanceof WGSLSource ? value.label : source.file, ...options }, () => this.refresh(options));
  }
  /** Prepare a WGSL renderer; no readback is performed to display compute output. */
  async render(source, options = {}) {
    const value = source.file ?? source.wgsl;
    return new WGSLRender(await this.manager(), await this.code(source), { label: value instanceof WGSLSource ? value.label : source.file, ...options }, () => this.refresh(options));
  }
  /** Construct a compiled compute function without compiling TypeScript in the browser. */
  async create(compiled, scope, options = {}) {
    return new ComputeFunction(await this.manager(), compiled, scope, options);
  }
  /** Release this runtime's automatically created manager when the document is no longer used. */
  async dispose() {
    this.disposed = true;
    for (const kernel of this.kernels.values()) kernel.dispose();
    this.kernels.clear();
    this.activeKernel = void 0;
    if (this.ownsManager && this.gpu) (await this.gpu).dispose();
  }
};

// ../dist/lib/Code/WebGPU/GPUHelpers.js
var GPUResults = class {
  /** Read only the GPU buffers named in the supplied record and retain ordinary values. */
  static async snapshot(values) {
    return Object.fromEntries(await Promise.all(Object.entries(values).map(async ([name, value]) => [name, value instanceof GPUDataBuffer ? Array.from(await value.read()) : value])));
  }
  /** Display a record without repeating readback, conversion and JSON formatting in application code. */
  static async show(target, values) {
    const element = typeof target === "string" ? document.getElementById(target) : target;
    if (!element) throw new Error(`Result element not found: ${target}`);
    element.textContent = JSON.stringify(await this.snapshot(values), (_, value) => typeof value === "number" && !Number.isFinite(value) ? String(value) : value, 2);
  }
};

// ../dist/lib/Code/HTML/HtmlControls.js
var __defProp7 = Object.defineProperty;
var __defNormalProp7 = (obj, key, value) => key in obj ? __defProp7(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField7 = (obj, key, value) => __defNormalProp7(obj, typeof key !== "symbol" ? key + "" : key, value);
var controlTemplates = {
  Slider: { tag: "input", attributes: { type: "range", step: "0.001" } },
  NumberSelect: { tag: "input", attributes: { type: "number", step: "0.001" } },
  Select: { tag: "select", attributes: {} },
  Checkbox: { tag: "input", attributes: { type: "checkbox" } },
  Button: { tag: "button", attributes: { type: "button" } },
  TextInput: { tag: "input", attributes: { type: "text" } },
  Output: { tag: "output", attributes: {} }
};
var HtmlControl = class {
  /** Connect a generated native element and initialize it without emitting artificial user events. */
  constructor(ui, kind, id, options = {}) {
    __publicField7(this, "ui", ui);
    __publicField7(this, "kind", kind);
    __publicField7(this, "id", id);
    __publicField7(this, "element");
    __publicField7(this, "committed");
    __publicField7(this, "optionValues", []);
    __publicField7(this, "handlers", /* @__PURE__ */ new Map());
    __publicField7(this, "removers", []);
    __publicField7(this, "listened", /* @__PURE__ */ new Set());
    __publicField7(this, "disposed", false);
    __publicField7(this, "binding");
    const element = document.getElementById(id);
    if (!element || element.tagName.toLowerCase() !== controlTemplates[kind].tag) throw new Error(`Missing or incompatible HTML ${kind}: ${id}`);
    this.element = element;
    if ((kind === "Slider" || kind === "NumberSelect") && !element.hasAttribute("value")) element.value = String(options.min ?? 0);
    if (kind === "Select") this.optionValues = Array.from(element.options).map((option) => option.value);
    this.configure(options);
    this.committed = this.read();
    this.binding = options.bind;
    this.binding?.(this.committed);
    for (const name of ["input", "change", "click"]) this.listen(name);
  }
  /** Register native events once; additional DOM/custom events are connected on demand. */
  listen(name) {
    if (this.listened.has(name)) return;
    this.listened.add(name);
    const listener = (event) => {
      try {
        const value = this.read();
        void this.ui.enqueue(async () => {
          this.committed = value;
          this.binding?.(value);
          await this.handlers.get(name)?.(event);
        });
      } catch (error) {
        this.ui.report(error);
      }
    };
    this.element.addEventListener(name, listener);
    this.removers.push(() => this.element.removeEventListener(name, listener));
  }
  /** Last committed event value, rather than the value of a later queued DOM event. */
  get value() {
    return this.committed;
  }
  /** Assigning a value follows the same binding/event path as user input. */
  set value(value) {
    this.setValue(value);
  }
  /** Replace the callback associated with one native event without duplicating listeners. */
  on(name, handler) {
    if (this.disposed || !/^[A-Za-z][\w:-]*$/.test(name)) throw new Error(`Disposed control or invalid event: ${name}`);
    this.listen(name);
    this.handlers.set(name, handler);
    return this;
  }
  get onInput() {
    return this.handlers.get("input");
  }
  set onInput(handler) {
    if (handler) this.on("input", handler);
    else this.handlers.delete("input");
  }
  get onChange() {
    return this.handlers.get("change");
  }
  set onChange(handler) {
    if (handler) this.on("change", handler);
    else this.handlers.delete("change");
  }
  get onClick() {
    return this.handlers.get("click");
  }
  set onClick(handler) {
    if (handler) this.on("click", handler);
    else this.handlers.delete("click");
  }
  /** Read the native representation, preserving the original value type of select options. */
  read() {
    const input = this.element;
    if (this.kind === "Slider" || this.kind === "NumberSelect") {
      if (!Number.isFinite(input.valueAsNumber) || !input.checkValidity()) throw new Error(`Invalid numeric value for ${this.id}`);
      return input.valueAsNumber;
    }
    if (this.kind === "Checkbox") return input.checked;
    if (this.kind === "Select") return this.optionValues[this.element.selectedIndex];
    if (this.kind === "Output" || this.kind === "Button") return this.element.textContent;
    return input.value;
  }
  /** Change min/max/step and optionally vertical orientation; explicitly emit to update a linked variable. */
  range(min, max, step = 1e-3, vertical = false) {
    if (![min, max, step].every(Number.isFinite) || max < min || step <= 0) throw new Error(`Invalid range for ${this.id}`);
    const input = this.element;
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    const value = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : min;
    const steps = Math.min(Math.floor((max - min) / step + 1e-9), Math.max(0, Math.round((value - min) / step)));
    input.value = String(Number((min + steps * step).toPrecision(15)));
    if (vertical) {
      input.style.writingMode = "vertical-lr";
      input.style.direction = "rtl";
    } else {
      input.style.removeProperty("writing-mode");
      input.style.removeProperty("direction");
    }
    this.committed = this.read();
    this.binding?.(this.committed);
    return this;
  }
  /** Replace select entries while retaining values as strings, numbers or caller-defined objects. */
  choices(values) {
    if (this.kind !== "Select" || !values.length) throw new Error(`Select ${this.id} needs nonempty choices`);
    this.element.replaceChildren();
    this.optionValues = [];
    for (const value of values) {
      const entry = typeof value === "object" ? value : { label: String(value), value };
      const option = document.createElement("option");
      option.value = String(this.optionValues.length);
      option.textContent = entry.label;
      this.optionValues.push(entry.value);
      this.element.append(option);
    }
    this.committed = this.read();
    return this;
  }
  /** Configure a control without dispatching events; event bindings update on the next emitted change. */
  configure(options) {
    if (this.kind === "Slider" || this.kind === "NumberSelect") {
      const input = this.element;
      this.range(options.min ?? (input.min ? Number(input.min) : 0), options.max ?? (input.max ? Number(input.max) : 100), options.step ?? (input.step ? Number(input.step) : 1e-3), options.vertical ?? false);
    }
    if (options.choices) this.choices(options.choices);
    if (options.label !== void 0) {
      if (this.kind === "Button" || this.kind === "Output") this.element.textContent = options.label;
      else this.element.setAttribute("aria-label", options.label);
    }
    if (options.bind) this.binding = options.bind;
    if (options.value !== void 0) this.setValue(options.value, false);
    return this;
  }
  /** Set a value, optionally notifying bindings and onInput listeners through the event queue. */
  setValue(value, emit = true) {
    const input = this.element;
    if (this.kind === "Checkbox") input.checked = Boolean(value);
    else if (this.kind === "Select") {
      const index = this.optionValues.findIndex((item) => Object.is(item, value));
      if (index < 0) throw new Error(`Unknown option for ${this.id}`);
      this.element.selectedIndex = index;
    } else if (this.kind === "Button" || this.kind === "Output") this.element.textContent = String(value);
    else input.value = String(value);
    this.committed = this.read();
    if (emit) this.element.dispatchEvent(new Event("input", { bubbles: true }));
    else this.binding?.(this.committed);
    return this;
  }
  /** Remove callbacks/listeners without removing the authored HTML element. */
  dispose() {
    this.disposed = true;
    this.removers.forEach((remove) => remove());
    this.removers.length = 0;
    this.handlers.clear();
    this.listened.clear();
    this.binding = void 0;
  }
};
var HtmlUI = class {
  constructor() {
    __publicField7(this, "controls", /* @__PURE__ */ new Map());
    __publicField7(this, "tail", Promise.resolve());
    __publicField7(this, "disposed", false);
  }
  /** Register each ID once, matching the native tag generated from its template placeholder. */
  control(kind, id, options = {}) {
    if (this.disposed || this.controls.has(id)) throw new Error(`Disposed UI or duplicate control: ${id}`);
    const control = new HtmlControl(this, kind, id, options);
    this.controls.set(id, control);
    return control;
  }
  /** Serialize native events across all controls and route asynchronous failures to the error outlet. */
  enqueue(callback) {
    const operation = this.tail.catch(() => {
    }).then(async () => {
      if (!this.disposed) {
        await callback();
        const outlet = document.querySelector("[data-dnti-errors]");
        if (outlet) outlet.textContent = "";
      }
    });
    this.tail = operation.catch((error) => this.report(error));
    return this.tail;
  }
  /** Create a callable serialized step; its queue is independent so awaiting it inside an event cannot deadlock. */
  step(name, callback) {
    let tail = Promise.resolve();
    return (event) => {
      const operation = tail.catch(() => {
      }).then(async () => {
        if (this.disposed) throw new Error(`Disposed step: ${name}`);
        try {
          await callback(event);
        } catch (error) {
          throw new Error(`Step ${name}: ${String(error)}`);
        }
      });
      tail = operation;
      return operation;
    };
  }
  /** Fill arrays in place, preserving references held by calculations or snippets. */
  readInto(target, controls) {
    const values = controls.map((control) => control.value);
    if (Array.isArray(target)) {
      target.splice(0, target.length, ...values);
      return target;
    }
    if (target instanceof Float32Array || target instanceof Int32Array || target instanceof Uint32Array) {
      if (target.length !== values.length || values.some((value) => typeof value !== "number" || !Number.isFinite(value))) throw new Error("Control values must match the numeric typed array shape");
      if (target instanceof Float32Array && values.some((value) => !Number.isFinite(Math.fround(value)))) throw new Error("Control value does not fit f32");
      if (!(target instanceof Float32Array) && values.some((value) => !Number.isInteger(value) || value < (target instanceof Uint32Array ? 0 : -2147483648) || value > (target instanceof Uint32Array ? 4294967295 : 2147483647))) throw new Error("Control value does not fit the integer array");
      target.set(values);
      return target;
    }
    if (controls.length !== 1) throw new Error("Multiple controls require an array destination");
    return values[0];
  }
  /** Display errors in an authored outlet, falling back to the browser console. */
  report(error) {
    const outlet = document.querySelector("[data-dnti-errors]");
    if (outlet) outlet.textContent = String(error);
    else console.error(error);
  }
  /** Await committed UI events, including any steps awaited by their callbacks. */
  async settled() {
    await this.tail;
  }
  /** Remove listeners and ignore queued events; already submitted GPU work is not cancelled. */
  dispose() {
    this.disposed = true;
    this.controls.forEach((control) => control.dispose());
    this.controls.clear();
  }
};

// generated/generatedParserPipeline.ts
(async () => {
  var lastUsedProgram = null;
  var lastFillerProgram = null;
  void lastFillerProgram;
  var __globalBlocks = [];
  const computeRuntime = new ComputeRuntime();
  const htmlUI = new HtmlUI();
  let samples = [1, 2, 3];
  let factor = 2;
  let offset = [0, 0];
  let appearance = { width: 640, maximum: 80 };
  let mode = "normal";
  let autoRefresh = true;
  var factorSlider = htmlUI.control("Slider", "factor", { min: 0, max: 8, step: 0.5, vertical: false, value: factor, bind: (value) => {
    factor = value;
  } });
  var maximumInput = htmlUI.control("NumberSelect", "maximum", { min: 1, max: 100, step: 1, vertical: false, value: appearance.maximum, bind: (value) => {
    appearance.maximum = value;
  } });
  var modeSelect = htmlUI.control("Select", "mode", { choices: ["normal", "double"], value: mode, bind: (value) => {
    mode = value;
  } });
  var automatic = htmlUI.control("Checkbox", "automatic", { value: autoRefresh, bind: (value) => {
    autoRefresh = value;
  } });
  var runButton = htmlUI.control("Button", "run", { label: "Actualizar" });
  var viewParameters = await computeRuntime.uniforms(() => appearance, {});
  var scaled = computeRuntime.kernel("program:scaled", { "compiled": { "wgsl": "fn kernelFunction(i: f32) -> f32 {\nreturn ((f32(global0[u32(i)]) * f32(kernelParams.global1)) + f32(global2[u32(0e+0)]));\n}", "captures": [{ "path": "x", "kind": "array", "name": "global0" }, { "path": "factor", "kind": "scalar", "name": "global1", "type": "f32" }, { "path": "offset", "kind": "array", "name": "global2" }], "arguments": ["value"] }, "parameters": [{ "name": "factor" }, { "name": "x", "array": true }], "label": "scaled" }, () => ({ "x": typeof x !== "undefined" ? x : void 0, "factor": typeof factor !== "undefined" ? factor : void 0, "offset": typeof offset !== "undefined" ? offset : void 0 }));
  var shifted = computeRuntime.kernel("program:shifted", { "compiled": { "wgsl": "fn kernelFunction(i: f32) -> f32 {\nreturn (f32(global0[u32(i)]) + 1e+0);\n}", "captures": [{ "path": "x", "kind": "array", "name": "global0" }], "arguments": ["value"] }, "parameters": [{ "name": "x", "array": true }], "label": "shifted" }, () => ({ "x": typeof x !== "undefined" ? x : void 0 }));
  computeRuntime.use(scaled);
  var scaledValues = await computeRuntime.compute(samples, {}, "scaledValues");
  computeRuntime.use(shifted);
  var finalValues = await computeRuntime.compute(scaledValues, {}, "finalValues");
  var bars_wgsl = wgsl("\n@fragment fn fragmentMain(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {\n    let count = arrayLength(&values);\n    let column = min(u32(position.x / view.width * f32(count)), count - 1u);\n    let height = clamp(values[column] / view.maximum, 0.0, 1.0);\n    let uvY = 1.0 - position.y / 240.0;\n    if (uvY > height) { return vec4<f32>(0.94, 0.96, 0.98, 1.0); }\n    let colors = array<vec3<f32>, 3>(vec3<f32>(0.08, 0.55, 0.68), vec3<f32>(0.70, 0.25, 0.32), vec3<f32>(0.29, 0.58, 0.36));\n    return vec4<f32>(colors[column % 3u], 1.0);\n}\n", "inline WGSL:34");
  var bars = await computeRuntime.render({ file: bars_wgsl }, { canvas: document.getElementById("gpu-output"), reads: { values: finalValues }, uniforms: { view: viewParameters } });
  await bars.draw();
  let initial = Array.from(await finalValues.read());
  factor = 3;
  offset[0] = 1;
  factorSlider.setValue(factor, false);
  var refresh = htmlUI.step("refresh", async (event) => {
    computeRuntime.use(scaled);
    scaledValues = await computeRuntime.compute(samples, { "factor": factor * (mode === "double" ? 2 : 1) }, "scaledValues");
    computeRuntime.use(shifted);
    finalValues = await computeRuntime.compute(scaledValues, {}, "finalValues");
    await bars.draw();
    let snapshot = { initial, updated: finalValues };
    await GPUResults.show("pipeline-results", snapshot);
  });
  await refresh();
  factorSlider.on("input", async (event) => {
    if (autoRefresh) {
      await refresh();
    }
  });
  maximumInput.on("input", async (event) => {
    await refresh();
  });
  modeSelect.on("change", async (event) => {
    await refresh();
  });
  runButton.on("click", async (event) => {
    await refresh();
  });
})();
