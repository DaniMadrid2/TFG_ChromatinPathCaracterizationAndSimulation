import { GPUDataBuffer } from "./webgpuMan.js";
import type { GPUArrayData } from "./webgpuMan.js";
import type { ComputeRuntime, ComputeFunction, CompiledComputeFunction } from "./ComputeRuntime.js";

/** A named mathematical argument; the invocation index is not a user-supplied argument. */
export interface KernelParameter {
    name: string;
    array?: boolean;
    default?: number | boolean;
    choice?: { values: Record<string, number | boolean>; fallback: number | boolean };
}
export interface KernelDefinition {
    compiled: CompiledComputeFunction;
    parameters: KernelParameter[];
    label?: string;
}

/** Convert a textual option to its explicitly declared boolean/numeric GPU value. */
export class EnumParameter {
    constructor(readonly values: Record<string, number | boolean>, readonly fallback: number | boolean = false) {}
    /** Unknown strings use the fallback; already encoded values can be passed explicitly. */
    encode(value: unknown): number | boolean {
        if (typeof value === "number" || typeof value === "boolean") return value;
        return typeof value === "string" && Object.prototype.hasOwnProperty.call(this.values, value) ? this.values[value] : this.fallback;
    }
}

/**
 * Reusable mathematical program. compute(samples, {factor: 2}) binds the first
 * array parameter automatically; calculate([2, samples, "square"]) binds by order.
 * Each slot owns one stable output. Different slots keep independent results.
 * A size/type change requires reset(slot), rather than hidden reallocation.
 */
export class GPUKernel {
    private readonly calculations = new Map<string, GPUCalculation>();
    private extras: () => Record<string, unknown> = () => ({});
    private disposed = false;
    constructor(readonly runtime: ComputeRuntime, readonly definition: KernelDefinition, private scope: () => Record<string, unknown>) {}
    /** Supply defaults such as time; per-invocation overrides have higher priority. */
    uniforms(values: () => Record<string, unknown>): this { this.extras = values; return this; }
    /** Refresh the lexical scope when an inline definition is reused from another invocation. */
    bindScope(scope: () => Record<string, unknown>): this { this.scope = scope; return this; }
    /** Resolve only captured values, converting enum arguments before uploading them. */
    values(overrides: Record<string, unknown>): Record<string, unknown> {
        const defaults = { ...this.scope(), ...this.extras() };
        const known = new Set([...this.definition.parameters.map(parameter => parameter.name), ...this.definition.compiled.captures.map(capture => capture.path)]);
        for (const key of Object.keys(overrides)) if (!known.has(key)) throw new Error(`Unknown kernel parameter: ${key}`);
        for (const [name, value] of Object.entries(overrides)) defaults[name] = value;
        for (const parameter of this.definition.parameters) {
            if (defaults[parameter.name] === undefined && parameter.default !== undefined) defaults[parameter.name] = parameter.default;
            if (parameter.choice) defaults[parameter.name] = new EnumParameter(parameter.choice.values, parameter.choice.fallback).encode(defaults[parameter.name]);
        }
        return defaults;
    }
    /** Retrieve a reusable calculation with its own output and serialized execution. */
    calculation(slot = "default"): GPUCalculation {
        if (this.disposed) throw new Error("GPU kernel has been disposed");
        let calculation = this.calculations.get(slot);
        if (!calculation) { calculation = new GPUCalculation(this); this.calculations.set(slot, calculation); }
        return calculation;
    }
    /** Compute over the first declared array, returning GPU data rather than CPU values. */
    compute(input?: GPUArrayData | GPUDataBuffer, overrides: Record<string, unknown> = {}, slot = "default"): Promise<GPUDataBuffer> {
        const array = this.definition.parameters.find(parameter => parameter.array)?.name;
        if (input !== undefined && !array) throw new Error("compute input requires an array parameter in create wgsl");
        if (array && input !== undefined && Object.prototype.hasOwnProperty.call(overrides, array)) throw new Error(`Input and override both specify ${array}`);
        return this.calculation(slot).run({ ...overrides, ...(array && input !== undefined ? { [array]: input } : {}) });
    }
    /** Bind scalar, array and enum arguments in declaration order. */
    calculate(argumentsList: unknown[], slot = "default"): Promise<GPUDataBuffer> {
        if (argumentsList.length > this.definition.parameters.length) throw new Error("Too many calculate arguments");
        return this.calculation(slot).run(Object.fromEntries(argumentsList.map((value, index) => [this.definition.parameters[index].name, value])));
    }
    /** Explicitly release a slot before changing its data shape; old results then become invalid. */
    reset(slot = "default"): this { this.calculations.get(slot)?.dispose(); this.calculations.delete(slot); return this; }
    /** Release this program's calculations without destroying externally provided inputs. */
    dispose(): void { for (const calculation of this.calculations.values()) calculation.dispose(); this.calculations.clear(); this.disposed = true; }
}

/** One fixed-shape output and prepared GPU function, reused across calls. */
export class GPUCalculation {
    private fn?: ComputeFunction;
    private current: Record<string, unknown> = {};
    private output?: GPUDataBuffer;
    private tail: Promise<unknown> = Promise.resolve();
    private disposed = false;
    constructor(readonly kernel: GPUKernel) {}
    /** Serialize updates so overlapping calls cannot overwrite parameters of an in-flight preparation. */
    run(overrides: Record<string, unknown> = {}): Promise<GPUDataBuffer> {
        const operation = this.tail.catch(() => {}).then(async () => {
            if (this.disposed) throw new Error("GPU calculation has been disposed");
            this.current = this.kernel.values(overrides);
            const arrays = this.kernel.definition.compiled.captures.filter(capture => capture.kind === "array");
            const first = this.current[this.kernel.definition.parameters.find(parameter => parameter.array)?.name ?? arrays[0]?.path];
            const size = first instanceof GPUDataBuffer ? first.length : Array.isArray(first) || ArrayBuffer.isView(first) ? (first as GPUArrayData).length : 1;
            if (size > 16777216) throw new Error("Mathematical kernels currently use f32 indices; use explicit WGSL for more than 2**24 elements");
            if (this.output && size !== this.output.length) throw new Error("Kernel input length changed; reset the calculation slot explicitly");
            if (this.output && arrays.some(capture => this.current[capture.path] === this.output)) throw new Error("Kernel input aliases its output; use another calculation slot or ping-pong buffers");
            if (!this.fn) {
                const gpu = await this.kernel.runtime.manager();
                const output = gpu.buffer(size);
                try {
                    this.fn = await this.kernel.runtime.create(this.kernel.definition.compiled, () => this.current, { output, label: this.kernel.definition.label });
                    if (this.disposed) { this.fn.dispose(); throw new Error("GPU calculation was disposed during preparation"); }
                    this.output = output;
                } catch (error) { output.dispose(); throw error; }
            }
            await this.fn.run(size);
            return this.output!;
        });
        this.tail = operation;
        return operation;
    }
    /** Explicit readback of this calculation's latest output. */
    async read() { await this.tail; if (!this.output) throw new Error("Run the calculation before reading"); return this.output.read(); }
    /** Release output and function; borrowed input buffers are preserved. */
    dispose(): void { this.disposed = true; this.fn?.dispose(); this.output?.dispose(); }
}
