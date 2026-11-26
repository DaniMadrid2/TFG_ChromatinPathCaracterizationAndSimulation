var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import { GPUDataBuffer } from "./webgpuMan.js";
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
class WGSLCompute {
  /** Construct bindings without executing the shader or reading its output. */
  constructor(gpu, code, options, refresh) {
    __publicField(this, "options", options);
    __publicField(this, "refresh", refresh);
    __publicField(this, "program");
    __publicField(this, "output");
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
}
class WGSLRender {
  /** Create presentation using the compute device and named resources. */
  constructor(gpu, code, options, refresh) {
    __publicField(this, "gpu", gpu);
    __publicField(this, "options", options);
    __publicField(this, "refresh", refresh);
    __publicField(this, "program");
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
}
export {
  WGSLCompute,
  WGSLRender
};
