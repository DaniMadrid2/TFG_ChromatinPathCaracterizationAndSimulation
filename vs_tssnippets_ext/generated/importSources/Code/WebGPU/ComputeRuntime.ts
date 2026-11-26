import { WebGPUMan, GPUComputeProgram, GPUDataBuffer, GPUArrayData, GPUStructValues } from "./webgpuMan.js";
import { GPUUniforms, GPUStructSchema } from "./webgpuMan.js";
import { WGSLCompute, WGSLRender, WGSLComputeOptions, WGSLRenderOptions, WGSLBindings } from "./WGSLPrograms.js";
import { GPUKernel, KernelDefinition } from "./GPUKernel.js";
import { WGSLSource, ShaderSource } from "./WGSLSource.js";

/** A compiled function and the lexical values that must be made available on GPU. */
export interface ComputeCapture { path: string; name: string; kind: "scalar" | "array"; type?: "f32" | "i32" | "u32"; }
export interface CompiledComputeFunction { wgsl: string; captures: ComputeCapture[]; arguments: string[]; }
export interface ComputeFunctionOptions {
    input?: () => GPUArrayData | GPUDataBuffer;
    output?: GPUDataBuffer;
    size?: number;
    workgroupSize?: number;
    label?: string;
}

/**
 * Scalar compute functions compiled by the parser, never evaluated on CPU.
 * Generated code supplies lexical getters for globals, including snippet variables.
 * Await run() after changing globals; their current values are uploaded on each run.
 * Buffers are fixed-size for this proof of concept. readback is always explicit.
 */
export class ComputeFunction {
    readonly program: GPUComputeProgram;
    readonly output: GPUDataBuffer;
    private readonly arrays = new Map<string, GPUDataBuffer>();
    private readonly external = new Set<string>();

    /** Create the program, infer its output size and capture only referenced variables. */
    constructor(readonly gpu: WebGPUMan, readonly compiled: CompiledComputeFunction, private scope: () => Record<string, unknown>, private options: ComputeFunctionOptions = {}) {
        const workgroup = options.workgroupSize ?? 64;
        const argumentsWGSL = compiled.arguments.map(argument => argument === "value" && options.input ? "f32(kernelInput[id.x])" : "f32(id.x)");
        const code = `${compiled.wgsl}\n@compute @workgroup_size(${workgroup})\nfn main(@builtin(global_invocation_id) id: vec3<u32>) {\nif (id.x >= kernelDispatch.count || id.x >= arrayLength(&kernelOutput)) { return; }\n${options.input ? "if (id.x >= arrayLength(&kernelInput)) { return; }" : ""}\nkernelOutput[id.x] = kernelFunction(${argumentsWGSL.join(", ")});\n}`;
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
            if (Object.keys(uniforms).length) this.program.uniforms("kernelParams", uniforms, { schema: Object.fromEntries(compiled.captures.filter(capture => capture.type && capture.kind === "scalar").map(capture => [capture.name, capture.type!])) });
        } catch (error) { this.program.dispose(); throw error; }
    }

    /** Bind a captured array once, or upload its latest contents within the existing capacity. */
    private array(name: string, value: unknown): void {
        if (!(value instanceof GPUDataBuffer) && !Array.isArray(value) && !(value instanceof Float32Array) && !(value instanceof Int32Array) && !(value instanceof Uint32Array)) throw new Error(`compute expects an array or GPU buffer for ${name}`);
        const current = this.arrays.get(name);
        if (!current) {
            this.program.read(name, value);
            this.arrays.set(name, this.program.buffer(name));
            if (value instanceof GPUDataBuffer) this.external.add(name);
        } else if (this.external.has(name)) {
            if (!(value instanceof GPUDataBuffer) || value.length !== current.length || value.type !== current.type) throw new Error(`Captured GPU buffer ${name} changed shape or type; create a new compute function`);
            if (value !== current) { this.program.read(name, value); this.arrays.set(name, value); }
            value.assertUsable();
        } else {
            if (value instanceof GPUDataBuffer || value.length !== current.length) throw new Error(`Captured array ${name} changed length; create a new compute function`);
            current.fill(value);
        }
    }

    /** Keep numeric/boolean captures in a uniform structure; object fields are individual captures. */
    private parameters(values: Record<string, unknown>): GPUStructValues {
        const params: GPUStructValues = {};
        for (const capture of this.compiled.captures) {
            if (capture.kind !== "scalar") continue;
            const value = values[capture.path];
            if (typeof value !== "number" && typeof value !== "boolean") throw new Error(`compute expects a number or boolean for ${capture.path}`);
            params[capture.name] = value;
        }
        return params;
    }

    /** Refresh captures and submit the function; no result is implicitly copied back to CPU. */
    async run(size = this.options.size ?? this.output.length): Promise<this> {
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
    dispose(): void { this.program.dispose(); }
}

/** Lazy device owner for all compute blocks of one generated DSL document. */
export class ComputeRuntime {
    private gpu?: Promise<WebGPUMan>;
    private readonly ownsManager: boolean;
    private disposed = false;
    private readonly structures = new WeakMap<GPUUniforms, () => GPUStructValues>();
    private readonly kernels = new Map<string, GPUKernel>();
    private activeKernel?: GPUKernel;
    /** Supply a manager explicitly for Node.js or reuse automatic browser initialization. */
    constructor(gpu?: WebGPUMan, private loadSource: (path: string) => Promise<string> = async path => {
        const response = await fetch(path);
        if (!response.ok) throw new Error(`Cannot load WGSL ${path}: HTTP ${response.status}`);
        return response.text();
    }) { this.ownsManager = !gpu; if (gpu) this.gpu = Promise.resolve(gpu); }

    /** Obtain the single device shared by structures, compute and render in this document. */
    async manager(): Promise<WebGPUMan> {
        if (this.disposed) throw new Error("Compute runtime has been disposed");
        this.gpu ??= WebGPUMan.create();
        return this.gpu;
    }

    /** Define a mathematical program once; repeated inline calculations reuse their named instance. */
    kernel(id: string, definition: KernelDefinition, scope: () => Record<string, unknown>): GPUKernel {
        if (this.disposed) throw new Error("Compute runtime has been disposed");
        let kernel = this.kernels.get(id);
        if (!kernel) { kernel = new GPUKernel(this, definition, scope); this.kernels.set(id, kernel); }
        else kernel.bindScope(scope);
        return kernel;
    }
    /** Select the mathematical program used by the short compute expression. */
    use(kernel: GPUKernel): this { if (kernel.runtime !== this) throw new Error("Kernel belongs to another runtime"); this.activeKernel = kernel; return this; }
    /** Execute the selected program, preserving the result buffer of each destination slot. */
    compute(input?: GPUArrayData | GPUDataBuffer, overrides: Record<string, unknown> = {}, slot = "default"): Promise<GPUDataBuffer> {
        if (!this.activeKernel) throw new Error("Select a mathematical program with use before compute");
        return this.activeKernel.compute(input, overrides, slot);
    }

    /** Define a flat structure from object/class fields or DSL expressions, retaining a getter for updates. */
    async uniforms(values: () => object, schema: GPUStructSchema = {}): Promise<GPUUniforms> {
        const fields = () => Object.fromEntries(Object.entries(values()).filter(([, value]) => typeof value !== "function")) as GPUStructValues;
        const uniforms = (await this.manager()).uniforms(fields(), schema);
        this.structures.set(uniforms, fields);
        return uniforms;
    }

    /** Refresh only the structures referenced by the program being executed. */
    private refresh(bindings: WGSLBindings): void {
        for (const value of new Set(Object.values(bindings.uniforms ?? {}))) {
            if (!(value instanceof GPUUniforms)) continue;
            const getter = this.structures.get(value);
            if (getter) value.set(getter());
        }
    }

    /** Load WGSL from a file or use inline source; Node can inject fs.readFile as the loader. */
    private async code(source: ShaderSource): Promise<string> {
        if ((source.file !== undefined) === (source.wgsl !== undefined)) throw new Error("Specify exactly one WGSL file or inline wgsl source");
        const value = source.file ?? source.wgsl;
        if (value instanceof WGSLSource) return value.text;
        if (typeof value !== "string") throw new Error("Shader source must be a path, string or wgsl value");
        return source.file !== undefined ? this.loadSource(value) : value;
    }

    /** Prepare a WGSL compute program sharing the same buffers as translated functions. */
    async fromWGSL(source: ShaderSource, options: WGSLComputeOptions = {}): Promise<WGSLCompute> {
        const value = source.file ?? source.wgsl;
        return new WGSLCompute(await this.manager(), await this.code(source), { label: value instanceof WGSLSource ? value.label : source.file as string | undefined, ...options }, () => this.refresh(options));
    }

    /** Prepare a WGSL renderer; no readback is performed to display compute output. */
    async render(source: ShaderSource, options: WGSLRenderOptions = {}): Promise<WGSLRender> {
        const value = source.file ?? source.wgsl;
        return new WGSLRender(await this.manager(), await this.code(source), { label: value instanceof WGSLSource ? value.label : source.file as string | undefined, ...options }, () => this.refresh(options));
    }
    /** Construct a compiled compute function without compiling TypeScript in the browser. */
    async create(compiled: CompiledComputeFunction, scope: () => Record<string, unknown>, options: ComputeFunctionOptions = {}): Promise<ComputeFunction> {
        return new ComputeFunction(await this.manager(), compiled, scope, options);
    }
    /** Release this runtime's automatically created manager when the document is no longer used. */
    async dispose(): Promise<void> {
        this.disposed = true;
        for (const kernel of this.kernels.values()) kernel.dispose();
        this.kernels.clear(); this.activeKernel = undefined;
        if (this.ownsManager && this.gpu) (await this.gpu).dispose();
    }
}

/** Generated imports and setup are included only for compute blocks. */
export const runtimeFeature: import("../WebGL/parser/runtimeFeature.js").RuntimeFeature = {
    imports: ['import { ComputeRuntime } from "/Code/WebGPU/ComputeRuntime.js";', 'import { wgsl } from "/Code/WebGPU/WGSLSource.js";', 'import { randomInt, clamp, mix, GPUFlow, GPUResults, LiveControls } from "/Code/WebGPU/GPUHelpers.js";'],
    setup: () => ["const computeRuntime = new ComputeRuntime();"],
};

/** The detection contract remains at the end of the implementation file. */
export const detectUse = ({ source }: import("../WebGL/parser/runtimeFeature.js").RuntimeFeatureContext): boolean =>
    /^\s*(?:(?:compute|renderGPU)(?:\s+[A-Za-z_]\w*)?\s*\{|gpuStruct\s+[A-Za-z_]\w*\s+(?:\{|from\b)|(?:let\s+|const\s+|var\s+)?[A-Za-z_]\w*\s*=\s*(?:calculate|compute)\b)/m.test(source)
    || /\bcreate\s+wgsl\b|\b(?:GPUFlow|GPUResults|LiveControls)\b/.test(source)
    || /\bwgsl\s*\(/.test(source)
    || /\bcomputeRuntime\.(?:create|fromWGSL|render|kernel|manager|compute|use)\s*\(/.test(source)
    || /^\s*(?:(?:let|const|var)\s+)?[A-Za-z_]\w*\s*=\s*(?:randomInt|clamp|mix)\s*\(/m.test(source);
