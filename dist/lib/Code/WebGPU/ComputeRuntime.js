var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import { WebGPUMan, GPUDataBuffer } from "./webgpuMan.js";
import { GPUUniforms } from "./webgpuMan.js";
import { WGSLCompute, WGSLRender } from "./WGSLPrograms.js";
import { GPUKernel } from "./GPUKernel.js";
import { WGSLSource } from "./WGSLSource.js";
class ComputeFunction {
  /** Create the program, infer its output size and capture only referenced variables. */
  constructor(gpu, compiled, scope, options = {}) {
    __publicField(this, "gpu", gpu);
    __publicField(this, "compiled", compiled);
    __publicField(this, "scope", scope);
    __publicField(this, "options", options);
    __publicField(this, "program");
    __publicField(this, "output");
    __publicField(this, "arrays", /* @__PURE__ */ new Map());
    __publicField(this, "external", /* @__PURE__ */ new Set());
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
}
class ComputeRuntime {
  /** Supply a manager explicitly for Node.js or reuse automatic browser initialization. */
  constructor(gpu, loadSource = async (path) => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Cannot load WGSL ${path}: HTTP ${response.status}`);
    return response.text();
  }) {
    __publicField(this, "loadSource", loadSource);
    __publicField(this, "gpu");
    __publicField(this, "ownsManager");
    __publicField(this, "disposed", false);
    __publicField(this, "structures", /* @__PURE__ */ new WeakMap());
    __publicField(this, "kernels", /* @__PURE__ */ new Map());
    __publicField(this, "activeKernel");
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
}
const runtimeFeature = {
  imports: ['import { ComputeRuntime } from "/Code/WebGPU/ComputeRuntime.js";', 'import { wgsl } from "/Code/WebGPU/WGSLSource.js";', 'import { randomInt, clamp, mix, GPUFlow, GPUResults, LiveControls } from "/Code/WebGPU/GPUHelpers.js";'],
  setup: () => ["const computeRuntime = new ComputeRuntime();"]
};
const detectUse = ({ source }) => /^\s*(?:(?:compute|renderGPU)(?:\s+[A-Za-z_]\w*)?\s*\{|gpuStruct\s+[A-Za-z_]\w*\s+(?:\{|from\b)|(?:let\s+|const\s+|var\s+)?[A-Za-z_]\w*\s*=\s*(?:calculate|compute)\b)/m.test(source) || /\bcreate\s+wgsl\b|\b(?:GPUFlow|GPUResults|LiveControls)\b/.test(source) || /\bwgsl\s*\(/.test(source) || /\bcomputeRuntime\.(?:create|fromWGSL|render|kernel|manager|compute|use)\s*\(/.test(source) || /^\s*(?:(?:let|const|var)\s+)?[A-Za-z_]\w*\s*=\s*(?:randomInt|clamp|mix)\s*\(/m.test(source);
export {
  ComputeFunction,
  ComputeRuntime,
  detectUse,
  runtimeFeature
};
