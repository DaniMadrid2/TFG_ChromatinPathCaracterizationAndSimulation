var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import { GPUDataBuffer } from "./webgpuMan.js";
class EnumParameter {
  constructor(values, fallback = false) {
    __publicField(this, "values", values);
    __publicField(this, "fallback", fallback);
  }
  /** Unknown strings use the fallback; already encoded values can be passed explicitly. */
  encode(value) {
    if (typeof value === "number" || typeof value === "boolean") return value;
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(this.values, value) ? this.values[value] : this.fallback;
  }
}
class GPUKernel {
  constructor(runtime, definition, scope) {
    __publicField(this, "runtime", runtime);
    __publicField(this, "definition", definition);
    __publicField(this, "scope", scope);
    __publicField(this, "calculations", /* @__PURE__ */ new Map());
    __publicField(this, "extras", () => ({}));
    __publicField(this, "disposed", false);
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
}
class GPUCalculation {
  constructor(kernel) {
    __publicField(this, "kernel", kernel);
    __publicField(this, "fn");
    __publicField(this, "current", {});
    __publicField(this, "output");
    __publicField(this, "tail", Promise.resolve());
    __publicField(this, "disposed", false);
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
}
export {
  EnumParameter,
  GPUCalculation,
  GPUKernel
};
