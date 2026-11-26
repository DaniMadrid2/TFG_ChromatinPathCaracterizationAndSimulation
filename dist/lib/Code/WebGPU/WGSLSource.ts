/** Immutable source explicitly distinct from a shader filename or URL. */
export class WGSLSource {
    /** Retain the source and diagnostic label without guessing whether a string is code. */
    constructor(readonly text: string, readonly label = "inline WGSL") {
        if (typeof text !== "string") throw new Error("WGSL source must be text");
        Object.freeze(this);
    }
    /** Return the original shader for inspection/export. */
    toString(): string { return this.text; }
}
export type ShaderReference = string | WGSLSource;
export interface ShaderSource { file?: ShaderReference; wgsl?: ShaderReference; }

/** Create shader text directly or with a JS tag; use GPU resources instead of template interpolation. */
export function wgsl(text: string | TemplateStringsArray, label?: string): WGSLSource {
    if (typeof text === "string") return new WGSLSource(text, label);
    if (text.length !== 1 || arguments.length > 1) throw new Error("WGSL template interpolation is not supported; use uniforms");
    return new WGSLSource(text.raw[0].replace(/\\`/g, "`").replace(/\\\$\{/g, "${"));
}
