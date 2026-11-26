/// <reference types="@webgpu/types" />
import { GPUStruct, GPUStructSchema, GPUStructValues } from "./GPUStruct.js";
export { GPUStruct } from "./GPUStruct.js";
export type { GPUFieldType, GPUStructSchema, GPUStructValues } from "./GPUStruct.js";

/**
 * Independent WebGPU library: no parser, WebGL context or implicit global device.
 * const gpu = await WebGPUMan.create({ canvas });
 * const step = gpu.compute("output[id.x] = input[id.x] * params.scale;")
 *     .read("input", [1, 2, 3]).output("output").uniforms("params", { scale: 2 });
 * await step.run();
 * const result = await step.buffer("output").read();
 * Defaults generate scalar storage declarations, bindings, main, bounds checks,
 * output length and dispatch size. Each can be overridden explicitly.
 * Pass a GPU/device from Node.js; this module does not import a native backend.
 */

// Standard flag values also work in Node without installing browser globals.
const BUFFER = { MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128 };
const TEXTURE = { COPY_SRC: 1, COPY_DST: 2, BINDING: 4, STORAGE: 8, ATTACHMENT: 16 };
const STAGE = { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };

export type GPUArray = Float32Array | Int32Array | Uint32Array;
export type GPUArrayData = GPUArray | readonly number[];
export type GPUScalarType = "f32" | "i32" | "u32";
export type GPUGrid = number | readonly [number, number, number];
export interface GPUBufferOptions { type?: GPUScalarType; usage?: GPUBufferUsageFlags; label?: string; }
export interface GPUBindingOptions { group?: number; binding?: number; visibility?: GPUShaderStageFlags; }
export interface GPUOutputOptions extends GPUBufferOptions, GPUBindingOptions { length?: number; like?: GPUDataBuffer; }
export interface GPUTextureOptions {
    size?: readonly [number, number]; format?: GPUTextureFormat; usage?: GPUTextureUsageFlags; label?: string;
}
export interface GPUTextureBindingOptions extends GPUBindingOptions {
    storage?: boolean; access?: GPUStorageTextureAccess; sampleType?: GPUTextureSampleType;
}
export interface GPUComputeOptions {
    label?: string; entryPoint?: string; workgroupSize?: GPUGrid;
    source?: boolean; constants?: Record<string, number>; boundsCheck?: boolean;
}
export interface GPURenderOptions {
    label?: string; vertexEntry?: string; fragmentEntry?: string;
    primitive?: GPUPrimitiveState; blend?: GPUBlendState; constants?: Record<string, number>;
}
export interface GPUDrawOptions {
    target?: GPUImage; clear?: GPUColor; load?: boolean; instances?: number;
    firstVertex?: number; firstInstance?: number; firstIndex?: number; baseVertex?: number;
    viewport?: readonly [number, number, number, number];
}
export interface WebGPUOptions {
    gpu?: GPU; device?: GPUDevice; adapter?: GPURequestAdapterOptions; deviceOptions?: GPUDeviceDescriptor;
    canvas?: HTMLCanvasElement | OffscreenCanvas; format?: GPUTextureFormat; alphaMode?: GPUCanvasAlphaMode;
}

/** Device owner and factories; multiple instances are independent. */
export class WebGPUMan {
    readonly resources = new Set<GPUDataBuffer | GPUImage>();
    readonly programs = new Set<GPUProgram>();
    private canvasContext?: GPUCanvasContext;
    private canvasElement?: HTMLCanvasElement | OffscreenCanvas;
    get context(): GPUCanvasContext | undefined { return this.canvasContext; }
    get canvas(): HTMLCanvasElement | OffscreenCanvas | undefined { return this.canvasElement; }
    readonly format: GPUTextureFormat;
    private disposed = false;
    private readonly ownsDevice: boolean;

    /** Wrap a device directly, optionally configuring a canvas for presentation. */
    constructor(readonly device: GPUDevice, options: WebGPUOptions = {}, ownsDevice = false) {
        this.ownsDevice = ownsDevice;
        this.format = options.format ?? options.gpu?.getPreferredCanvasFormat() ?? globalThis.navigator?.gpu?.getPreferredCanvasFormat() ?? "bgra8unorm";
        if (options.canvas) this.attachCanvas(options.canvas, options.alphaMode);
    }

    /** Select an adapter unless an existing device was supplied; never request all limits blindly. */
    static async create(options: WebGPUOptions = {}): Promise<WebGPUMan> {
        if (options.device) return new WebGPUMan(options.device, options);
        const gpu = options.gpu ?? globalThis.navigator?.gpu;
        if (!gpu) throw new Error("WebGPU is unavailable; in Node.js pass { gpu } or { device }");
        const adapter = await gpu.requestAdapter(options.adapter ?? { powerPreference: "high-performance" });
        if (!adapter) throw new Error("No compatible WebGPU adapter found");
        const device = await adapter.requestDevice(options.deviceOptions);
        try { return new WebGPUMan(device, { ...options, gpu }, true); }
        catch (error) { device.destroy(); throw error; }
    }

    /** Reject new operations after disposal. */
    assertAlive(): void { if (this.disposed) throw new Error("WebGPU manager has been disposed"); }

    /** Attach presentation after compute initialization without creating another device. */
    attachCanvas(canvas: HTMLCanvasElement | OffscreenCanvas, alphaMode: GPUCanvasAlphaMode = "opaque"): this {
        this.assertAlive();
        const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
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
        const names = ["maxBufferSize", "maxStorageBufferBindingSize", "maxUniformBufferBindingSize", "maxTextureDimension2D", "maxBindGroups", "maxBindingsPerBindGroup", "maxComputeWorkgroupSizeX", "maxComputeWorkgroupSizeY", "maxComputeWorkgroupSizeZ", "maxComputeInvocationsPerWorkgroup", "maxComputeWorkgroupsPerDimension"] as const;
        return { features: Array.from(this.device.features), limits: Object.fromEntries(names.map(name => [name, this.device.limits[name]])) };
    }

    /** Upload an array, or allocate a number of scalar elements; numbers default to f32. */
    buffer(data: GPUArrayData | number, options: GPUBufferOptions = {}): GPUDataBuffer {
        this.assertAlive();
        return new GPUDataBuffer(this, data, options);
    }

    /** Create float or integer vertex data without manually specifying usage flags. */
    vertexBuffer(data: GPUArrayData | number, options: GPUBufferOptions = {}): GPUDataBuffer {
        return this.buffer(data, { ...options, usage: options.usage ?? (BUFFER.VERTEX | BUFFER.STORAGE | BUFFER.COPY_SRC | BUFFER.COPY_DST) });
    }

    /** Create unsigned 32-bit indices, still copyable and usable by compute programs. */
    indexBuffer(data: GPUArrayData | number, options: GPUBufferOptions = {}): GPUDataBuffer {
        return this.buffer(data, { ...options, type: "u32", usage: options.usage ?? (BUFFER.INDEX | BUFFER.STORAGE | BUFFER.COPY_SRC | BUFFER.COPY_DST) });
    }

    /** Allocate structured uniforms whose field types can be inferred or supplied. */
    uniforms(values: GPUStructValues, schema: GPUStructSchema = {}, label?: string): GPUUniforms {
        this.assertAlive();
        return new GPUUniforms(this, values, schema, label);
    }

    /** Create a 2D image; dimensions default to the attached canvas when available. */
    texture(options: GPUTextureOptions = {}): GPUImage {
        this.assertAlive();
        return new GPUImage(this, options);
    }

    /** Create a sampler, defaulting to nearest sampling and clamped coordinates. */
    sampler(options: GPUSamplerDescriptor = {}): GPUImageSampler {
        this.assertAlive();
        return new GPUImageSampler(this, options);
    }

    /** Construct a compute program from a WGSL body or explicit complete source. */
    compute(code: string, options: GPUComputeOptions = {}): GPUComputeProgram {
        this.assertAlive();
        const program = new GPUComputeProgram(this, code, options);
        this.programs.add(program);
        return program;
    }

    /** Construct a render program, using a fullscreen triangle if no vertex entry is specified. */
    render(code: string, options: GPURenderOptions = {}): GPURenderProgram {
        this.assertAlive();
        const program = new GPURenderProgram(this, code, options);
        this.programs.add(program);
        return program;
    }

    /** Group several GPU operations into a single command-buffer submission. */
    batch(label?: string): GPUCommandBatch { this.assertAlive(); return new GPUCommandBatch(this, label); }

    /** Wait for submitted work; run/draw themselves only submit or encode commands. */
    async done(): Promise<this> { this.assertAlive(); await this.device.queue.onSubmittedWorkDone(); return this; }

    /** Compile WGSL and report source locations before creating a pipeline. */
    async shader(code: string, label?: string): Promise<GPUShaderModule> {
        this.assertAlive();
        const module = this.device.createShaderModule({ code, label });
        const info = await module.getCompilationInfo();
        const errors = info.messages.filter(message => message.type === "error");
        if (errors.length) throw new Error(errors.map(error => `${label ?? "WGSL"}:${error.lineNum}:${error.linePos} ${error.message}`).join("\n"));
        return module;
    }

    /** Release owned resources; externally supplied devices remain usable. */
    dispose(): void {
        if (this.disposed) return;
        for (const program of this.programs) program.dispose();
        for (const resource of [...this.resources]) resource.dispose();
        this.context?.unconfigure();
        if (this.ownsDevice) this.device.destroy();
        this.disposed = true;
    }
}

/** Fixed-capacity scalar array on GPU; writes preserve its identity and cached bindings. */
export class GPUDataBuffer {
    readonly handle: GPUBuffer;
    readonly type: GPUScalarType;
    readonly length: number;
    readonly byteLength: number;
    private disposed = false;

    /** Infer type from typed arrays and allocation size from the number of elements. */
    constructor(readonly gpu: WebGPUMan, data: GPUArrayData | number, options: GPUBufferOptions = {}) {
        gpu.assertAlive();
        this.type = options.type ?? (data instanceof Uint32Array ? "u32" : data instanceof Int32Array ? "i32" : "f32");
        this.length = typeof data === "number" ? data : data.length;
        if (!Number.isSafeInteger(this.length) || this.length < 0) throw new Error("Buffer length must be a nonnegative integer");
        this.byteLength = Math.max(4, this.length * 4);
        if (this.byteLength > gpu.device.limits.maxBufferSize) throw new Error("Buffer exceeds device maxBufferSize");
        const initial = typeof data === "number" ? undefined : this.convert(data);
        this.handle = gpu.device.createBuffer({ label: options.label, size: this.byteLength,
            usage: options.usage ?? (BUFFER.STORAGE | BUFFER.COPY_SRC | BUFFER.COPY_DST), mappedAtCreation: !!initial });
        if (initial) {
            new Uint8Array(this.handle.getMappedRange()).set(new Uint8Array(initial.buffer, initial.byteOffset, initial.byteLength));
            this.handle.unmap();
        }
        gpu.resources.add(this);
    }

    /** Validate the lifetime and optional usage flags of a resource. */
    assertUsable(usage = 0): void {
        this.gpu.assertAlive();
        if (this.disposed) throw new Error("GPU buffer has been disposed");
        if ((this.handle.usage & usage) !== usage) throw new Error("GPU buffer is missing the required usage flags");
    }

    /** Convert values without silently truncating integers or overflowing float32. */
    private convert(data: GPUArrayData): GPUArray {
        for (const value of data) {
            if (!Number.isFinite(value)) throw new Error("GPU arrays require finite numbers");
            if (this.type === "f32" ? !Number.isFinite(Math.fround(value)) : (!Number.isInteger(value) || value < (this.type === "u32" ? 0 : -2147483648) || value > (this.type === "u32" ? 4294967295 : 2147483647))) {
                throw new Error(`GPU value does not fit ${this.type}`);
            }
        }
        const ArrayType = this.type === "u32" ? Uint32Array : this.type === "i32" ? Int32Array : Float32Array;
        return data instanceof ArrayType ? data : new ArrayType(data);
    }

    /** Update elements within capacity; offsets are elements, not bytes. */
    fill(data: GPUArrayData, offset = 0): this {
        this.assertUsable(BUFFER.COPY_DST);
        if (!Number.isSafeInteger(offset) || offset < 0 || offset + data.length > this.length) throw new Error("Buffer write exceeds allocated length");
        const values = this.convert(data);
        if (values.byteLength) this.gpu.device.queue.writeBuffer(this.handle, offset * 4, values as GPUAllowSharedBufferSource);
        return this;
    }

    /** Copy GPU data without a CPU read; partial copies use element offsets. */
    copyFrom(source: GPUDataBuffer, options: { sourceOffset?: number; offset?: number; length?: number } = {}, batch?: GPUCommandBatch): this {
        this.assertUsable(BUFFER.COPY_DST);
        source.assertUsable(BUFFER.COPY_SRC);
        if (source.gpu !== this.gpu || source.type !== this.type || source === this) throw new Error("Copy requires distinct buffers with the same device and scalar type");
        const sourceOffset = options.sourceOffset ?? 0;
        const offset = options.offset ?? 0;
        const length = options.length ?? source.length - sourceOffset;
        if (![sourceOffset, offset, length].every(value => Number.isSafeInteger(value) && value >= 0) || sourceOffset + length > source.length || offset + length > this.length) throw new Error("Invalid buffer copy range");
        const commands = batch ?? this.gpu.batch("Buffer copy");
        commands.assertOwner(this.gpu);
        if (length) commands.encoder.copyBufferToBuffer(source.handle, sourceOffset * 4, this.handle, offset * 4, length * 4);
        if (!batch) commands.submit();
        return this;
    }

    /** Read the logical array through a temporary staging buffer, always released afterwards. */
    async read(): Promise<GPUArray> {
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
        } finally { staging.destroy(); }
    }

    /** Release the allocation and remove it from its owner's resource list. */
    dispose(): void { if (!this.disposed) { this.handle.destroy(); this.gpu.resources.delete(this); this.disposed = true; } }
}

/** Mutable structured parameters with stable allocation and explicit field layout. */
export class GPUUniforms extends GPUDataBuffer {
    readonly structure: GPUStruct;
    private values: GPUStructValues;

    /** Infer or override a flat uniform schema and upload its initial values. */
    constructor(gpu: WebGPUMan, values: GPUStructValues, schema: GPUStructSchema = {}, label?: string) {
        const structure = new GPUStruct(values, schema);
        super(gpu, structure.byteLength / 4, { usage: BUFFER.UNIFORM | BUFFER.COPY_DST | BUFFER.COPY_SRC, label });
        this.structure = structure;
        this.values = GPUUniforms.snapshot(values);
        this.set(values);
    }

    /** Keep private copies of vectors so later external mutations are not uploaded accidentally. */
    private static snapshot(values: GPUStructValues): GPUStructValues {
        return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === "number" || typeof value === "boolean" ? value : Array.from(value)]));
    }

    /** Update only specified fields while retaining the rest of the current values. */
    set(values: GPUStructValues): this {
        this.assertUsable(BUFFER.COPY_DST);
        const next = { ...this.values, ...GPUUniforms.snapshot(values) };
        const bytes = this.structure.pack(next);
        this.gpu.device.queue.writeBuffer(this.handle, 0, bytes);
        this.values = next;
        return this;
    }
}

/** Owned 2D texture with a cached view and automatic canvas-sized allocation. */
export class GPUImage {
    readonly handle: GPUTexture;
    readonly view: GPUTextureView;
    readonly width: number;
    readonly height: number;
    readonly format: GPUTextureFormat;
    private disposed = false;

    /** Default to rgba8unorm and sampled/renderable/copyable usage; storage is opt-in. */
    constructor(readonly gpu: WebGPUMan, options: GPUTextureOptions = {}) {
        gpu.assertAlive();
        const size = options.size ?? (gpu.canvas ? [gpu.canvas.width, gpu.canvas.height] : undefined);
        if (!size || !size.every(value => Number.isSafeInteger(value) && value > 0 && value <= gpu.device.limits.maxTextureDimension2D)) throw new Error("Provide valid texture dimensions or attach a canvas");
        [this.width, this.height] = size;
        this.format = options.format ?? "rgba8unorm";
        this.handle = gpu.device.createTexture({ label: options.label, size: [this.width, this.height], format: this.format,
            usage: options.usage ?? (TEXTURE.COPY_SRC | TEXTURE.COPY_DST | TEXTURE.BINDING | TEXTURE.ATTACHMENT) });
        this.view = this.handle.createView();
        gpu.resources.add(this);
    }

    /** Validate that the image can still be used for the requested operation. */
    assertUsable(usage = 0): void {
        this.gpu.assertAlive();
        if (this.disposed || (this.handle.usage & usage) !== usage) throw new Error("Texture is disposed or lacks required usage flags");
    }

    /** Upload texels with an explicit byte stride, preserving the selected texture format. */
    fill(data: GPUAllowSharedBufferSource, bytesPerRow: number): this {
        this.assertUsable(TEXTURE.COPY_DST);
        this.gpu.device.queue.writeTexture({ texture: this.handle }, data, { bytesPerRow, rowsPerImage: this.height }, [this.width, this.height]);
        return this;
    }

    /** Read uncompressed color texels, removing the 256-byte row padding used for GPU copies. */
    async read(): Promise<Uint8Array> {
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
        } finally { staging.destroy(); }
    }

    /** Release the texture; views must not be used after this call. */
    dispose(): void { if (!this.disposed) { this.handle.destroy(); this.gpu.resources.delete(this); this.disposed = true; } }
}

/** Sampler metadata lets program layouts match filtering and comparison behavior. */
export class GPUImageSampler {
    readonly handle: GPUSampler;
    readonly type: GPUSamplerBindingType;
    /** Infer the layout type from the sampler descriptor. */
    constructor(readonly gpu: WebGPUMan, options: GPUSamplerDescriptor = {}) {
        this.handle = gpu.device.createSampler(options);
        this.type = options.compare ? "comparison" : [options.minFilter, options.magFilter, options.mipmapFilter].includes("linear") || (options.maxAnisotropy ?? 1) > 1 ? "filtering" : "non-filtering";
    }
}

/** One command encoder shared by multiple operations, submitted exactly once. */
export class GPUCommandBatch {
    readonly encoder: GPUCommandEncoder;
    private submitted = false;
    /** Create a command encoder without starting a pass. */
    constructor(readonly gpu: WebGPUMan, label?: string) { this.encoder = gpu.device.createCommandEncoder({ label }); }
    /** Guard against mixing devices or adding commands after submission. */
    assertOwner(gpu: WebGPUMan): void {
        gpu.assertAlive();
        if (gpu !== this.gpu || this.submitted) throw new Error("Command batch belongs to another device or has already been submitted");
    }
    /** Submit once; completion can be awaited using gpu.done(). */
    submit(): this {
        this.assertOwner(this.gpu);
        this.gpu.device.queue.submit([this.encoder.finish()]);
        this.submitted = true;
        return this;
    }
}

interface ProgramBinding {
    name: string; group: number; binding: number; visibility?: GPUShaderStageFlags;
    value: GPUDataBuffer | GPUImage | GPUImageSampler;
    kind: "read" | "write" | "uniform" | "texture" | "storageTexture" | "sampler";
    texture?: GPUTextureBindingOptions;
}

/** Shared resource declarations, layouts and cached bind groups for GPU programs. */
abstract class GPUProgram {
    protected readonly bindings = new Map<string, ProgramBinding>();
    private readonly owned = new Set<GPUDataBuffer>();
    protected version = 0;
    private disposed = false;
    private groupCache?: { pipeline: GPUComputePipeline | GPURenderPipeline; groups: GPUBindGroup[]; version: number };
    /** Programs own only resources they create from raw data, never supplied resources. */
    constructor(readonly gpu: WebGPUMan, readonly code: string) {}

    /** Reject operations on a disposed program or its disposed owner. */
    protected assertAlive(): void { this.gpu.assertAlive(); if (this.disposed) throw new Error("GPU program has been disposed"); }

    /** Add or replace a named binding, allocating its index unless explicitly specified. */
    private bind(name: string, value: ProgramBinding["value"], kind: ProgramBinding["kind"], options: GPUBindingOptions = {}, texture?: GPUTextureBindingOptions): this {
        this.assertAlive();
        GPUStruct.identifier(name);
        if (value.gpu !== this.gpu) throw new Error("Program resource belongs to another device");
        const previous = this.bindings.get(name);
        const group = options.group ?? previous?.group ?? 0;
        let binding = options.binding ?? (previous?.group === group ? previous.binding : undefined);
        if (!Number.isInteger(group) || group < 0 || group >= this.gpu.device.limits.maxBindGroups) throw new Error("Invalid bind group index");
        if (binding === undefined) {
            binding = 0;
            while ([...this.bindings.values()].some(item => item.name !== name && item.group === group && item.binding === binding)) binding++;
        }
        if (!Number.isInteger(binding) || binding < 0 || binding >= this.gpu.device.limits.maxBindingsPerBindGroup) throw new Error("Invalid binding index");
        if ([...this.bindings.values()].some(item => item.name !== name && item.group === group && item.binding === binding)) throw new Error("Duplicate GPU binding index");
        this.bindings.set(name, { name, value, kind, group, binding, visibility: options.visibility ?? previous?.visibility, texture });
        this.version++;
        this.groupCache = undefined;
        if (previous && previous.value !== value && previous.value instanceof GPUDataBuffer && ![...this.bindings.values()].some(item => item.value === previous.value) && this.owned.delete(previous.value)) previous.value.dispose();
        return this;
    }

    /** Bind read-only scalar data, uploading raw arrays automatically. */
    read(name: string, data: GPUArrayData | GPUDataBuffer, options: GPUBufferOptions & GPUBindingOptions = {}): this {
        this.assertAlive();
        const buffer = data instanceof GPUDataBuffer ? data : this.gpu.buffer(data, options);
        try {
            this.bind(name, buffer, "read", options);
            if (!(data instanceof GPUDataBuffer)) this.owned.add(buffer);
            return this;
        } catch (error) { if (!(data instanceof GPUDataBuffer)) buffer.dispose(); throw error; }
    }

    /** Bind writable scalar data; omit size to match the first storage input. */
    output(name: string, data?: GPUDataBuffer | GPUOutputOptions, binding: GPUBindingOptions = {}): this {
        this.assertAlive();
        if (data instanceof GPUDataBuffer) return this.bind(name, data, "write", binding);
        const options = { ...data, ...binding };
        const like = options.like ?? [...this.bindings.values()].find(item => item.kind === "read" || item.kind === "write")?.value as GPUDataBuffer | undefined;
        const length = options.length ?? like?.length;
        if (length === undefined) throw new Error("Specify output length or bind an input first");
        const buffer = this.gpu.buffer(length, { ...options, type: options.type ?? like?.type });
        try { this.bind(name, buffer, "write", options); this.owned.add(buffer); return this; }
        catch (error) { buffer.dispose(); throw error; }
    }

    /** Infer structured parameters, or reuse an existing uniform resource. */
    uniforms(name: string, values: GPUStructValues | GPUUniforms, options: GPUBindingOptions & { schema?: GPUStructSchema } = {}): this {
        this.assertAlive();
        const buffer = values instanceof GPUUniforms ? values : this.gpu.uniforms(values, options.schema, name);
        try {
            this.bind(name, buffer, "uniform", options);
            if (!(values instanceof GPUUniforms)) this.owned.add(buffer);
            return this;
        } catch (error) { if (!(values instanceof GPUUniforms)) buffer.dispose(); throw error; }
    }

    /** Update a previously declared parameter structure without rebuilding its pipeline. */
    setUniforms(name: string, values: GPUStructValues): this {
        const buffer = this.buffer(name);
        if (!(buffer instanceof GPUUniforms)) throw new Error(`Not a uniform structure: ${name}`);
        buffer.set(values);
        return this;
    }

    /** Retrieve a resource for readback, reuse in another program or direct updates. */
    buffer(name: string): GPUDataBuffer {
        this.assertAlive();
        const value = this.bindings.get(name)?.value;
        if (!(value instanceof GPUDataBuffer)) throw new Error(`Unknown buffer: ${name}`);
        return value;
    }

    /** Bind a sampled or storage image; storage access defaults to write-only. */
    texture(name: string, image: GPUImage, options: GPUTextureBindingOptions = {}): this {
        return this.bind(name, image, options.storage ? "storageTexture" : "texture", options, options);
    }

    /** Bind a sampler, automatically creating it from options when omitted. */
    sampler(name: string, sampler: GPUImageSampler | GPUSamplerDescriptor = {}, options: GPUBindingOptions = {}): this {
        return this.bind(name, sampler instanceof GPUImageSampler ? sampler : this.gpu.sampler(sampler), "sampler", options);
    }

    /** Generate WGSL declarations from binding metadata, with no source-code reflection. */
    protected declarations(): string {
        return [...this.bindings.values()].map(item => {
            const prefix = `@group(${item.group}) @binding(${item.binding})`;
            if (item.kind === "uniform") {
                const type = `Params_${item.name}`;
                return `${(item.value as GPUUniforms).structure.declaration(type)}\n${prefix} var<uniform> ${item.name}: ${type};`;
            }
            if (item.kind === "read" || item.kind === "write") return `${prefix} var<storage, ${item.kind === "read" ? "read" : "read_write"}> ${item.name}: array<${(item.value as GPUDataBuffer).type}>;`;
            if (item.kind === "sampler") return `${prefix} var ${item.name}: ${(item.value as GPUImageSampler).type === "comparison" ? "sampler_comparison" : "sampler"};`;
            const image = item.value as GPUImage;
            if (item.kind === "storageTexture") {
                const access = item.texture?.access ?? "write-only";
                return `${prefix} var ${item.name}: texture_storage_2d<${image.format}, ${access === "write-only" ? "write" : access === "read-only" ? "read" : "read_write"}>;`;
            }
            const sample = this.sampleType(item);
            return `${prefix} var ${item.name}: ${sample === "depth" ? "texture_depth_2d" : `texture_2d<${sample === "sint" ? "i32" : sample === "uint" ? "u32" : "f32"}>`};`;
        }).join("\n");
    }

    /** Infer texture sample type; 32-bit float textures default to unfilterable. */
    private sampleType(item: ProgramBinding): GPUTextureSampleType {
        const format = (item.value as GPUImage).format;
        return item.texture?.sampleType ?? (format.startsWith("depth") ? "depth" : format.endsWith("sint") ? "sint" : format.endsWith("uint") ? "uint" : format.includes("32float") ? "unfilterable-float" : "float");
    }

    /** Build explicit layouts so unused declared resources remain valid bindings. */
    protected layout(compute: boolean): GPUPipelineLayout {
        const count = Math.max(-1, ...[...this.bindings.values()].map(item => item.group)) + 1;
        const layouts: GPUBindGroupLayout[] = [];
        for (let group = 0; group < count; group++) {
            const entries = [...this.bindings.values()].filter(item => item.group === group).map(item => {
                const entry: GPUBindGroupLayoutEntry = { binding: item.binding, visibility: item.visibility ?? (compute ? STAGE.COMPUTE : item.kind === "write" || item.kind === "storageTexture" ? STAGE.FRAGMENT : STAGE.VERTEX | STAGE.FRAGMENT) };
                if (item.kind === "uniform" || item.kind === "read" || item.kind === "write") entry.buffer = { type: item.kind === "uniform" ? "uniform" : item.kind === "read" ? "read-only-storage" : "storage" };
                else if (item.kind === "sampler") entry.sampler = { type: (item.value as GPUImageSampler).type };
                else if (item.kind === "storageTexture") entry.storageTexture = { access: item.texture?.access ?? "write-only", format: (item.value as GPUImage).format, viewDimension: "2d" };
                else entry.texture = { sampleType: this.sampleType(item), viewDimension: "2d" };
                return entry;
            });
            layouts.push(this.gpu.device.createBindGroupLayout({ entries }));
        }
        return this.gpu.device.createPipelineLayout({ bindGroupLayouts: layouts });
    }

    /** Validate resources and reuse groups until a binding or pipeline changes. */
    protected groups(pipeline: GPUComputePipeline | GPURenderPipeline): GPUBindGroup[] {
        for (const item of this.bindings.values()) {
            if (item.value instanceof GPUDataBuffer) {
                item.value.assertUsable(item.kind === "uniform" ? BUFFER.UNIFORM : BUFFER.STORAGE);
                const limit = item.kind === "uniform" ? this.gpu.device.limits.maxUniformBufferBindingSize : this.gpu.device.limits.maxStorageBufferBindingSize;
                if (item.value.byteLength > limit) throw new Error(`Binding exceeds device size limit: ${item.name}`);
            } else if (item.value instanceof GPUImage) item.value.assertUsable(item.kind === "storageTexture" ? TEXTURE.STORAGE : TEXTURE.BINDING);
        }
        if (this.groupCache?.pipeline === pipeline && this.groupCache.version === this.version) return this.groupCache.groups;
        const count = Math.max(-1, ...[...this.bindings.values()].map(item => item.group)) + 1;
        const groups: GPUBindGroup[] = [];
        for (let group = 0; group < count; group++) {
            const entries = [...this.bindings.values()].filter(item => item.group === group).map(item => ({ binding: item.binding,
                resource: item.value instanceof GPUDataBuffer ? { buffer: item.value.handle } : item.value instanceof GPUImage ? item.value.view : item.value.handle }));
            groups.push(this.gpu.device.createBindGroup({ layout: pipeline.getBindGroupLayout(group), entries }));
        }
        this.groupCache = { pipeline, groups, version: this.version };
        return groups;
    }

    /** Infer dispatch length only from storage resources, never from parameter buffers. */
    protected dataLength(): number {
        const buffer = [...this.bindings.values()].find(item => item.kind === "read" || item.kind === "write")?.value as GPUDataBuffer | undefined;
        if (!buffer) throw new Error("Specify dispatch dimensions or bind a storage buffer");
        return buffer.length;
    }

    /** Release program-created buffers; borrowed resources stay alive for other programs. */
    dispose(): void {
        if (this.disposed) return;
        for (const resource of this.owned) resource.dispose();
        this.owned.clear(); this.bindings.clear(); this.groupCache = undefined;
        this.gpu.programs.delete(this);
        this.disposed = true;
    }
}

/** Compute body with generated resources, bounds and dispatch, or a full WGSL entry. */
export class GPUComputeProgram extends GPUProgram {
    private pipelineKey = "";
    private pipeline?: Promise<GPUComputePipeline>;
    readonly workgroupSize: readonly [number, number, number];

    /** Default to 64 invocations along X, with explicit size and entry point overrides. */
    constructor(gpu: WebGPUMan, code: string, readonly options: GPUComputeOptions = {}) {
        super(gpu, code);
        this.workgroupSize = GPUComputeProgram.grid(options.workgroupSize ?? 64);
        const limits = gpu.device.limits;
        if (this.workgroupSize.some(value => value < 1) || this.workgroupSize[0] > limits.maxComputeWorkgroupSizeX || this.workgroupSize[1] > limits.maxComputeWorkgroupSizeY || this.workgroupSize[2] > limits.maxComputeWorkgroupSizeZ || this.workgroupSize.reduce((a, b) => a * b, 1) > limits.maxComputeInvocationsPerWorkgroup) throw new Error("Workgroup size exceeds device limits");
        if (options.entryPoint) GPUStruct.identifier(options.entryPoint);
    }

    /** Normalize logical invocation dimensions; zero-sized work is allowed. */
    private static grid(value: GPUGrid): [number, number, number] {
        const grid: [number, number, number] = typeof value === "number" ? [value, 1, 1] : [...value];
        if (!grid.every(item => Number.isSafeInteger(item) && item >= 0)) throw new Error("GPU dimensions must be nonnegative integers");
        return grid;
    }

    /** Return the complete generated source for inspection or diagnostics. */
    source(size: GPUGrid = this.dataLength()): string {
        if (this.options.source) return `${this.declarations()}\n${this.code}`;
        const grid = GPUComputeProgram.grid(size);
        const bounds = this.options.boundsCheck === false ? "" : `if (id.x >= ${grid[0]}u || id.y >= ${grid[1]}u || id.z >= ${grid[2]}u) { return; }`;
        return `${this.declarations()}\n@compute @workgroup_size(${this.workgroupSize.join(", ")})\nfn ${this.options.entryPoint ?? "main"}(@builtin(global_invocation_id) id: vec3<u32>) {\n${bounds}\n${this.code}\n}`;
    }

    /** Encode or submit a dispatch; dimensions count elements, not workgroups. */
    async run(size: GPUGrid = this.dataLength(), batch?: GPUCommandBatch): Promise<this> {
        this.assertAlive();
        const grid = GPUComputeProgram.grid(size);
        if (grid.some(value => value === 0)) return this;
        const dispatch = grid.map((value, axis) => Math.ceil(value / this.workgroupSize[axis]));
        if (dispatch.some(value => value > this.gpu.device.limits.maxComputeWorkgroupsPerDimension)) throw new Error("Dispatch exceeds device limits; split the operation into batches");
        const commands = batch ?? this.gpu.batch(this.options.label);
        commands.assertOwner(this.gpu);
        const key = `${this.version}/${grid.join(",")}`;
        const version = this.version;
        if (this.pipelineKey !== key || !this.pipeline) {
            this.pipelineKey = key;
            const layout = this.layout(true);
            this.pipeline = this.gpu.shader(this.source(grid), this.options.label).then(module => this.gpu.device.createComputePipelineAsync({ label: this.options.label, layout, compute: { module, entryPoint: this.options.entryPoint ?? "main", constants: this.options.constants } }));
        }
        const pipeline = await this.pipeline;
        this.assertAlive(); commands.assertOwner(this.gpu);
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
}

/** Render to the canvas or an image, with optional explicit vertex and index buffers. */
export class GPURenderProgram extends GPUProgram {
    private pipelineKey = "";
    private pipeline?: Promise<GPURenderPipeline>;
    private readonly vertexBuffers = new Map<number, { buffer: GPUDataBuffer; layout: GPUVertexBufferLayout; count: number }>();
    private indexBuffer?: GPUDataBuffer;

    /** Accept WGSL functions; fragmentMain and a fullscreen vertex are the defaults. */
    constructor(gpu: WebGPUMan, code: string, readonly options: GPURenderOptions = {}) {
        super(gpu, code);
        if (options.vertexEntry) GPUStruct.identifier(options.vertexEntry);
        if (options.fragmentEntry) GPUStruct.identifier(options.fragmentEntry);
    }

    /** Bind a vertex buffer with either an explicit layout or an inferred packed vector. */
    vertex(slot: number, buffer: GPUDataBuffer, options: { components?: 1 | 2 | 3 | 4; location?: number; layout?: GPUVertexBufferLayout } = {}): this {
        this.assertAlive(); buffer.assertUsable(BUFFER.VERTEX);
        if (buffer.gpu !== this.gpu || !Number.isInteger(slot) || slot < 0 || slot >= this.gpu.device.limits.maxVertexBuffers) throw new Error("Invalid vertex buffer device or slot");
        const components = options.components ?? 2;
        const format = `${buffer.type === "f32" ? "float" : buffer.type === "i32" ? "sint" : "uint"}32${components === 1 ? "" : `x${components}`}` as GPUVertexFormat;
        const layout = options.layout ?? { arrayStride: components * 4, attributes: [{ shaderLocation: options.location ?? slot, offset: 0, format }] };
        if (layout.arrayStride <= 0 || buffer.length * 4 % layout.arrayStride) throw new Error("Vertex data must contain complete vertices");
        this.vertexBuffers.set(slot, { buffer, layout, count: buffer.length * 4 / layout.arrayStride });
        this.version++;
        return this;
    }

    /** Use an unsigned 32-bit index array already allocated with INDEX usage. */
    indices(buffer: GPUDataBuffer): this {
        this.assertAlive(); buffer.assertUsable(BUFFER.INDEX);
        if (buffer.gpu !== this.gpu || buffer.type !== "u32") throw new Error("Index buffer must contain u32 values on this device");
        this.indexBuffer = buffer;
        this.version++;
        return this;
    }

    /** Return generated declarations and, when needed, a procedural fullscreen vertex. */
    source(): string {
        const fullscreen = this.options.vertexEntry ? "" : `@vertex fn dntiFullscreenVertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {\nlet p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));\nreturn vec4<f32>(p[index], 0.0, 1.0);\n}`;
        return `${this.declarations()}\n${fullscreen}\n${this.code}`;
    }

    /** Draw inferred vertices, or specify a count, target, viewport and instances. */
    async draw(count?: number, options: GPUDrawOptions = {}, batch?: GPUCommandBatch): Promise<this> {
        this.assertAlive();
        const target = options.target;
        if (target) { target.assertUsable(TEXTURE.ATTACHMENT); if (target.gpu !== this.gpu) throw new Error("Render target belongs to another device"); }
        if (!target && !this.gpu.context) throw new Error("Drawing requires a canvas or a target texture");
        const instances = options.instances ?? 1;
        const first = this.indexBuffer ? options.firstIndex ?? 0 : options.firstVertex ?? 0;
        count ??= this.indexBuffer ? this.indexBuffer.length - first : (this.vertexBuffers.get(0)?.count ?? 3) - first;
        if (![count, instances, first, options.firstInstance ?? 0].every(value => Number.isSafeInteger(value) && value >= 0)) throw new Error("Invalid draw range");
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
            const primitive = { topology: "triangle-list" as GPUPrimitiveTopology, ...this.options.primitive };
            if (this.indexBuffer && (primitive.topology === "triangle-strip" || primitive.topology === "line-strip")) {
                primitive.stripIndexFormat ??= "uint32";
                if (primitive.stripIndexFormat !== "uint32") throw new Error("Index buffers in this API require uint32 stripIndexFormat");
            }
            this.pipeline = this.gpu.shader(this.source(), this.options.label).then(module => this.gpu.device.createRenderPipelineAsync({ label: this.options.label, layout,
                vertex: { module, entryPoint: this.options.vertexEntry ?? "dntiFullscreenVertex", buffers, constants: this.options.constants },
                fragment: { module, entryPoint: this.options.fragmentEntry ?? "fragmentMain", constants: this.options.constants, targets: [{ format, blend: this.options.blend }] },
                primitive }));
        }
        const pipeline = await this.pipeline;
        this.assertAlive(); commands.assertOwner(this.gpu);
        if (version !== this.version) throw new Error("Bindings changed during pipeline preparation; await draw before changing resources");
        for (const vertex of this.vertexBuffers.values()) vertex.buffer.assertUsable(BUFFER.VERTEX);
        this.indexBuffer?.assertUsable(BUFFER.INDEX);
        const groups = this.groups(pipeline);
        const pass = commands.encoder.beginRenderPass({ label: this.options.label, colorAttachments: [{ view: target?.view ?? this.gpu.context!.getCurrentTexture().createView(),
            clearValue: options.clear ?? [0, 0, 0, 1], loadOp: options.load ? "load" : "clear", storeOp: "store" }] });
        pass.setPipeline(pipeline);
        groups.forEach((group, index) => pass.setBindGroup(index, group));
        this.vertexBuffers.forEach((vertex, slot) => pass.setVertexBuffer(slot, vertex.buffer.handle));
        if (options.viewport) pass.setViewport(...options.viewport, 0, 1);
        if (this.indexBuffer) { pass.setIndexBuffer(this.indexBuffer.handle, "uint32"); pass.drawIndexed(count, instances, first, options.baseVertex ?? 0, options.firstInstance ?? 0); }
        else pass.draw(count, instances, first, options.firstInstance ?? 0);
        pass.end();
        if (!batch) commands.submit();
        return this;
    }
}
