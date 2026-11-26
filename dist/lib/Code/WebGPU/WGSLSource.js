var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
class WGSLSource {
  /** Retain the source and diagnostic label without guessing whether a string is code. */
  constructor(text, label = "inline WGSL") {
    __publicField(this, "text", text);
    __publicField(this, "label", label);
    if (typeof text !== "string") throw new Error("WGSL source must be text");
    Object.freeze(this);
  }
  /** Return the original shader for inspection/export. */
  toString() {
    return this.text;
  }
}
function wgsl(text, label) {
  if (typeof text === "string") return new WGSLSource(text, label);
  if (text.length !== 1 || arguments.length > 1) throw new Error("WGSL template interpolation is not supported; use uniforms");
  return new WGSLSource(text.raw[0].replace(/\\`/g, "`").replace(/\\\$\{/g, "${"));
}
export {
  WGSLSource,
  wgsl
};
