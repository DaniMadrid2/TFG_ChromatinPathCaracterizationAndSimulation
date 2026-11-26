/**
 * Flat WGSL structures with automatic field inference and binary packing.
 * Numbers default to f32, booleans to u32 and arrays of 2-4 numbers to vectors.
 * Override any field when its GPU representation matters:
 * const params = new GPUStruct({ speed: 1, count: 10 }, { count: "u32" });
 * params.pack({ speed: 2, count: 20 });
 * Nested structures and variable-length arrays require separate buffers.
 */
export type GPUFieldType = "f32" | "i32" | "u32"
    | "vec2<f32>" | "vec3<f32>" | "vec4<f32>"
    | "vec2<i32>" | "vec3<i32>" | "vec4<i32>"
    | "vec2<u32>" | "vec3<u32>" | "vec4<u32>" | "mat4x4<f32>";
export type GPUFieldValue = number | boolean | readonly number[] | Float32Array | Int32Array | Uint32Array;
export type GPUStructValues = Record<string, GPUFieldValue>;
export type GPUStructSchema = Record<string, GPUFieldType>;

/** Named field layout, expressed in bytes rather than typed-array indices. */
export interface GPUFieldLayout {
    readonly name: string;
    readonly type: GPUFieldType;
    readonly offset: number;
    readonly components: number;
}

/** A fixed, flat uniform structure; the same layout generates WGSL and CPU bytes. */
export class GPUStruct {
    readonly fields: readonly GPUFieldLayout[];
    readonly byteLength: number;

    /** Infer fields from initial values, with an optional explicit type per field. */
    constructor(values: GPUStructValues, schema: GPUStructSchema = {}) {
        const fields: GPUFieldLayout[] = [];
        let offset = 0;
        for (const [name, value] of Object.entries(values)) {
            GPUStruct.identifier(name);
            const type = schema[name] ?? GPUStruct.infer(value);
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
    static identifier(name: string): string {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || name === "_" || name.startsWith("__") || name.startsWith("dnti")) {
            throw new Error(`Invalid or reserved GPU name: ${name}`);
        }
        return name;
    }

    /** Infer one field; ambiguous or unsupported shapes must be specified differently. */
    private static infer(value: GPUFieldValue): GPUFieldType {
        if (typeof value === "boolean") return "u32";
        if (typeof value === "number") return "f32";
        if (!Array.isArray(value) && !(value instanceof Float32Array) && !(value instanceof Int32Array) && !(value instanceof Uint32Array)) throw new Error("GPU fields must be numeric scalars, vectors or matrices; declare nested data separately");
        const scalar = value instanceof Int32Array ? "i32" : value instanceof Uint32Array ? "u32" : "f32";
        if (value.length >= 2 && value.length <= 4) return `vec${value.length}<${scalar}>` as GPUFieldType;
        if (value.length === 16 && scalar === "f32") return "mat4x4<f32>";
        throw new Error("GPU fields must be scalars, vectors of 2-4 values, or a 4x4 float matrix");
    }

    /** Emit a WGSL struct matching the packed offsets; matrices are column-major. */
    declaration(name: string): string {
        GPUStruct.identifier(name);
        return `struct ${name} {\n${this.fields.map(field => `    ${field.name}: ${field.type},`).join("\n")}\n};`;
    }

    /** Pack complete values, rejecting invalid integers, nonfinite values and wrong lengths. */
    pack(values: GPUStructValues): Uint8Array {
        for (const name of Object.keys(values)) {
            if (!this.fields.some(field => field.name === name)) throw new Error(`Unknown GPU field: ${name}`);
        }
        const bytes = new Uint8Array(this.byteLength);
        const view = new DataView(bytes.buffer);
        for (const field of this.fields) {
            const value = values[field.name];
            if (value === undefined) throw new Error(`Missing GPU field: ${field.name}`);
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
}
