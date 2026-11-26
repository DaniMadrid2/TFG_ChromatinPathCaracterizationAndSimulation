import { GPUDataBuffer } from "./webgpuMan.js";

/** Scalar clamp with the same argument order as WGSL. */
export function clamp(value: number, min: number, max: number): number { return Math.min(Math.max(value, min), max); }
/** Linear interpolation/extrapolation with the same argument order as WGSL. */
export function mix(a: number, b: number, t: number): number { return a * (1 - t) + b * t; }

/** CPU-side inclusive integer selection; RNG injection permits deterministic callers/tests. */
export function randomInt(min: number, max: number, random: () => number = Math.random): number {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min || !Number.isSafeInteger(max - min + 1)) throw new Error("randomInt requires a safe inclusive integer range");
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error("Random source must return a value in [0, 1)");
    return min + Math.floor(value * (max - min + 1));
}

/** Named sequential stages; values remain GPU buffers unless a stage explicitly reads them. */
export class GPUFlow {
    private readonly stages: Array<{ name: string; run: () => Promise<unknown> }> = [];
    /** Append a compute/render stage while keeping its purpose visible in application code. */
    step(name: string, run: () => Promise<unknown>): this { this.stages.push({ name, run }); return this; }
    /** Execute in order and identify the failed stage without hiding the underlying error. */
    async run(): Promise<this> {
        for (const stage of this.stages) {
            try { await stage.run(); } catch (error) { const failure = new Error(`GPUFlow ${stage.name}: ${String(error)}`); (failure as Error & { cause?: unknown }).cause = error; throw failure; }
        }
        return this;
    }
}

/** Explicit debug/result presentation; rendering itself never depends on these readbacks. */
export class GPUResults {
    /** Read only the GPU buffers named in the supplied record and retain ordinary values. */
    static async snapshot(values: Record<string, unknown>): Promise<Record<string, unknown>> {
        return Object.fromEntries(await Promise.all(Object.entries(values).map(async ([name, value]) => [name, value instanceof GPUDataBuffer ? Array.from(await value.read()) : value])));
    }
    /** Display a record without repeating readback, conversion and JSON formatting in application code. */
    static async show(target: string | HTMLElement, values: Record<string, unknown>): Promise<void> {
        const element = typeof target === "string" ? document.getElementById(target) : target;
        if (!element) throw new Error(`Result element not found: ${target}`);
        element.textContent = JSON.stringify(await this.snapshot(values), (_, value) => typeof value === "number" && !Number.isFinite(value) ? String(value) : value, 2);
    }
}

/** Serialize UI changes and centralize busy/error handling; disposal removes all listeners. */
export class LiveControls {
    private readonly listeners: Array<() => void> = [];
    private tail: Promise<unknown> = Promise.resolve();
    private disposed = false;
    constructor(private errorTarget?: string | HTMLElement) {}
    /** Bind a numeric input to an asynchronous update with automatic validation and error display. */
    number(target: string | HTMLInputElement, update: (value: number) => Promise<unknown>): this {
        const input = typeof target === "string" ? document.getElementById(target) as HTMLInputElement | null : target;
        if (!input) throw new Error(`Numeric input not found: ${target}`);
        const listener = () => {
            const value = input.valueAsNumber;
            this.tail = this.tail.catch(() => {}).then(async () => {
                if (this.disposed) return;
                input.disabled = true;
                try {
                    if (!Number.isFinite(value)) throw new Error("Enter a finite numeric value");
                    await update(value);
                    this.error("");
                } catch (error) { this.error(String(error)); }
                finally { input.disabled = false; }
            });
        };
        input.addEventListener("change", listener);
        this.listeners.push(() => input.removeEventListener("change", listener));
        return this;
    }
    /** Display errors in the supplied element, or report them without swallowing them silently. */
    private error(message: string): void {
        const element = typeof this.errorTarget === "string" ? document.getElementById(this.errorTarget) : this.errorTarget;
        if (element) element.textContent = message;
        else if (message) console.error(message);
    }
    /** Await queued updates for tests or coordinated application shutdown. */
    async done(): Promise<void> { await this.tail; }
    /** Remove listeners and cancel pending updates; an already executing GPU stage finishes normally. */
    dispose(): void { this.disposed = true; this.listeners.forEach(remove => remove()); this.listeners.length = 0; }
}
