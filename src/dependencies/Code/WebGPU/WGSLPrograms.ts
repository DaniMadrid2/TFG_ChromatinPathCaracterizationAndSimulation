import { WebGPUMan, GPUComputeProgram, GPURenderProgram, GPUDataBuffer, GPUUniforms } from "./webgpuMan.js";
import type { GPUArrayData, GPUOutputOptions, GPUGrid, GPUComputeOptions, GPURenderOptions, GPUDrawOptions, GPUStructValues } from "./webgpuMan.js";

/**
 * WGSL programs using the same resources as translated TypeScript functions.
 * A compute body uses kernelInput, kernelOutput and id; extra reads/uniforms
 * are declared by their supplied names. Full shaders opt into source: true.
 * refresh() updates lexical parameter structures before each submission.
 */
export interface WGSLBindings {
    reads?: Record<string, GPUArrayData | GPUDataBuffer>;
    uniforms?: Record<string, GPUStructValues | GPUUniforms>;
}
export interface WGSLComputeOptions extends WGSLBindings, GPUComputeOptions {
    input?: GPUArrayData | GPUDataBuffer;
    output?: GPUDataBuffer | GPUOutputOptions;
    size?: GPUGrid;
}
export interface WGSLRenderOptions extends WGSLBindings, GPURenderOptions {
    canvas?: HTMLCanvasElement | OffscreenCanvas;
    count?: number;
    draw?: GPUDrawOptions;
}

/** Bind named inputs and uniforms, rejecting duplicate names instead of silently replacing resources. */
function bind(program: GPUComputeProgram | GPURenderProgram, bindings: WGSLBindings, reserved: string[] = []): void {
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

/** WGSL compute with inferred storage types/sizes, optional dispatch and inspectable source. */
export class WGSLCompute {
    readonly program: GPUComputeProgram;
    readonly output: GPUDataBuffer;

    /** Construct bindings without executing the shader or reading its output. */
    constructor(gpu: WebGPUMan, code: string, private options: WGSLComputeOptions, private refresh: () => void) {
        this.program = gpu.compute(code, options);
        try {
            if (options.input !== undefined) this.program.read("kernelInput", options.input);
            bind(this.program, options, ["kernelInput", "kernelOutput"]);
            this.program.output("kernelOutput", options.output ?? (typeof options.size === "number" ? { length: options.size } : undefined));
            this.output = this.program.buffer("kernelOutput");
            if (options.input instanceof GPUDataBuffer && options.input === this.output || Object.values(options.reads ?? {}).includes(this.output)) throw new Error("WGSL compute input and output must be separate buffers; use ping-pong");
        } catch (error) { this.program.dispose(); throw error; }
    }

    /** Update referenced structures and dispatch; output remains on the GPU. */
    async run(size: GPUGrid = this.options.size ?? this.output.length): Promise<this> {
        this.refresh();
        if (typeof size === "number" && size > this.output.length) throw new Error("compute size exceeds output length");
        if (!this.options.source && typeof size === "number" && this.options.input !== undefined && size > this.program.buffer("kernelInput").length) throw new Error("compute size exceeds input length: kernelInput");
        await this.program.run(size);
        return this;
    }

    /** Release program-owned resources, preserving borrowed inputs, uniforms and outputs. */
    dispose(): void { this.program.dispose(); }
}

/** Render a shared GPU buffer to a canvas or explicit target without CPU transfer. */
export class WGSLRender {
    readonly program: GPURenderProgram;

    /** Create presentation using the compute device and named resources. */
    constructor(private gpu: WebGPUMan, code: string, private options: WGSLRenderOptions, private refresh: () => void) {
        if (options.canvas) gpu.attachCanvas(options.canvas);
        this.program = gpu.render(code, options);
        try { bind(this.program, options); }
        catch (error) { this.program.dispose(); throw error; }
    }

    /** Update referenced structures, select this canvas and submit a draw. */
    async draw(count = this.options.count, options: GPUDrawOptions = this.options.draw ?? {}): Promise<this> {
        this.refresh();
        if (this.options.canvas && this.gpu.canvas !== this.options.canvas) this.gpu.attachCanvas(this.options.canvas);
        await this.program.draw(count, options);
        return this;
    }

    /** Release this render program without destroying buffers supplied by compute. */
    dispose(): void { this.program.dispose(); }
}
