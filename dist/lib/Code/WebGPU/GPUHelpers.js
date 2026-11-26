var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import { GPUDataBuffer } from "./webgpuMan.js";
function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
function mix(a, b, t) {
  return a * (1 - t) + b * t;
}
function randomInt(min, max, random = Math.random) {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min || !Number.isSafeInteger(max - min + 1)) throw new Error("randomInt requires a safe inclusive integer range");
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error("Random source must return a value in [0, 1)");
  return min + Math.floor(value * (max - min + 1));
}
class GPUFlow {
  constructor() {
    __publicField(this, "stages", []);
  }
  /** Append a compute/render stage while keeping its purpose visible in application code. */
  step(name, run) {
    this.stages.push({ name, run });
    return this;
  }
  /** Execute in order and identify the failed stage without hiding the underlying error. */
  async run() {
    for (const stage of this.stages) {
      try {
        await stage.run();
      } catch (error) {
        const failure = new Error(`GPUFlow ${stage.name}: ${String(error)}`);
        failure.cause = error;
        throw failure;
      }
    }
    return this;
  }
}
class GPUResults {
  /** Read only the GPU buffers named in the supplied record and retain ordinary values. */
  static async snapshot(values) {
    return Object.fromEntries(await Promise.all(Object.entries(values).map(async ([name, value]) => [name, value instanceof GPUDataBuffer ? Array.from(await value.read()) : value])));
  }
  /** Display a record without repeating readback, conversion and JSON formatting in application code. */
  static async show(target, values) {
    const element = typeof target === "string" ? document.getElementById(target) : target;
    if (!element) throw new Error(`Result element not found: ${target}`);
    element.textContent = JSON.stringify(await this.snapshot(values), (_, value) => typeof value === "number" && !Number.isFinite(value) ? String(value) : value, 2);
  }
}
class LiveControls {
  constructor(errorTarget) {
    __publicField(this, "errorTarget", errorTarget);
    __publicField(this, "listeners", []);
    __publicField(this, "tail", Promise.resolve());
    __publicField(this, "disposed", false);
  }
  /** Bind a numeric input to an asynchronous update with automatic validation and error display. */
  number(target, update) {
    const input = typeof target === "string" ? document.getElementById(target) : target;
    if (!input) throw new Error(`Numeric input not found: ${target}`);
    const listener = () => {
      const value = input.valueAsNumber;
      this.tail = this.tail.catch(() => {
      }).then(async () => {
        if (this.disposed) return;
        input.disabled = true;
        try {
          if (!Number.isFinite(value)) throw new Error("Enter a finite numeric value");
          await update(value);
          this.error("");
        } catch (error) {
          this.error(String(error));
        } finally {
          input.disabled = false;
        }
      });
    };
    input.addEventListener("change", listener);
    this.listeners.push(() => input.removeEventListener("change", listener));
    return this;
  }
  /** Display errors in the supplied element, or report them without swallowing them silently. */
  error(message) {
    const element = typeof this.errorTarget === "string" ? document.getElementById(this.errorTarget) : this.errorTarget;
    if (element) element.textContent = message;
    else if (message) console.error(message);
  }
  /** Await queued updates for tests or coordinated application shutdown. */
  async done() {
    await this.tail;
  }
  /** Remove listeners and cancel pending updates; an already executing GPU stage finishes normally. */
  dispose() {
    this.disposed = true;
    this.listeners.forEach((remove) => remove());
    this.listeners.length = 0;
  }
}
export {
  GPUFlow,
  GPUResults,
  LiveControls,
  clamp,
  mix,
  randomInt
};
