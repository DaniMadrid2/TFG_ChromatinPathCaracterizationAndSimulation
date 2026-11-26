// @ts-nocheck

import { ComputeRuntime } from "/Code/WebGPU/ComputeRuntime.js";
import { wgsl } from "/Code/WebGPU/WGSLSource.js";
import { randomInt, clamp, mix, GPUFlow, GPUResults, LiveControls } from "/Code/WebGPU/GPUHelpers.js";
import { HtmlUI } from "/Code/HTML/HtmlControls.js";

//<Pre>
(async () => {
//</Pre>
var lastUsedProgram: any = null;
var lastFillerProgram: any = null;
void lastFillerProgram;
var __globalBlocks: Array<{priority:number, order:number, fn:(dt:any)=>any}> = [];
const computeRuntime = new ComputeRuntime();
const htmlUI = new HtmlUI();
let samples = [1, 2, 3];
let factor = 2;
let offset = [0, 0];
let appearance = { width: 640, maximum: 80 }
let mode = "normal";
let autoRefresh = true;
var factorSlider = htmlUI.control("Slider", "factor", { min: (0), max: (8), step: (0.5), vertical: false, value: (factor), bind: (value) => { factor = value; } });
var maximumInput = htmlUI.control("NumberSelect", "maximum", { min: (1), max: (100), step: (1), vertical: false, value: (appearance.maximum), bind: (value) => { appearance.maximum = value; } });
var modeSelect = htmlUI.control("Select", "mode", { choices: (["normal", "double"]), value: (mode), bind: (value) => { mode = value; } });
var automatic = htmlUI.control("Checkbox", "automatic", { value: (autoRefresh), bind: (value) => { autoRefresh = value; } });
var runButton = htmlUI.control("Button", "run", { label: ("Actualizar") });
var viewParameters = await computeRuntime.uniforms(() => (appearance), {});
var scaled = computeRuntime.kernel("program:scaled", {"compiled":{"wgsl":"fn kernelFunction(i: f32) -> f32 {\nreturn ((f32(global0[u32(i)]) * f32(kernelParams.global1)) + f32(global2[u32(0e+0)]));\n}","captures":[{"path":"x","kind":"array","name":"global0"},{"path":"factor","kind":"scalar","name":"global1","type":"f32"},{"path":"offset","kind":"array","name":"global2"}],"arguments":["value"]},"parameters":[{"name":"factor"},{"name":"x","array":true}],"label":"scaled"}, () => ({ "x": typeof x !== "undefined" ? x : undefined, "factor": typeof factor !== "undefined" ? factor : undefined, "offset": typeof offset !== "undefined" ? offset : undefined }));
var shifted = computeRuntime.kernel("program:shifted", {"compiled":{"wgsl":"fn kernelFunction(i: f32) -> f32 {\nreturn (f32(global0[u32(i)]) + 1e+0);\n}","captures":[{"path":"x","kind":"array","name":"global0"}],"arguments":["value"]},"parameters":[{"name":"x","array":true}],"label":"shifted"}, () => ({ "x": typeof x !== "undefined" ? x : undefined }));
computeRuntime.use(scaled);
var scaledValues = await computeRuntime.compute((samples), {  }, "scaledValues");
computeRuntime.use(shifted);
var finalValues = await computeRuntime.compute((scaledValues), {  }, "finalValues");
var bars_wgsl = wgsl("\n@fragment fn fragmentMain(@builtin(position) position: vec4\u003cf32\u003e) -\u003e @location(0) vec4\u003cf32\u003e \u007b\n    let count = arrayLength(&values);\n    let column = min(u32(position.x / view.width * f32(count)), count - 1u);\n    let height = clamp(values[column] / view.maximum, 0.0, 1.0);\n    let uvY = 1.0 - position.y / 240.0;\n    if (uvY \u003e height) \u007b return vec4\u003cf32\u003e(0.94, 0.96, 0.98, 1.0); \u007d\n    let colors = array\u003cvec3\u003cf32\u003e, 3\u003e(vec3\u003cf32\u003e(0.08, 0.55, 0.68), vec3\u003cf32\u003e(0.70, 0.25, 0.32), vec3\u003cf32\u003e(0.29, 0.58, 0.36));\n    return vec4\u003cf32\u003e(colors[column % 3u], 1.0);\n\u007d\n", "inline WGSL:34");
var bars = await computeRuntime.render({ file: (bars_wgsl) }, { canvas: (document.getElementById("gpu-output")), reads: ({ values: finalValues }), uniforms: ({ view: viewParameters }) });
await bars.draw();
let initial = Array.from(await finalValues.read());
factor = 3;
offset[0] = 1;
factorSlider.setValue(factor, false);
var refresh = htmlUI.step("refresh", async (event) => {
    computeRuntime.use(scaled);
    scaledValues = await computeRuntime.compute((samples), { "factor": (factor*(mode==="double"?2:1)) }, "scaledValues");
    computeRuntime.use(shifted);
    finalValues = await computeRuntime.compute((scaledValues), {  }, "finalValues");
    await bars.draw();
    let snapshot = {initial: initial, updated: finalValues}
    await GPUResults.show("pipeline-results", snapshot);
});
await refresh();
factorSlider.on("input", async (event) => {
    if(autoRefresh){
    await refresh();
    }
});
maximumInput.on("input", async (event) => {
    await refresh();
});
modeSelect.on("change", async (event) => {
    await refresh();
});
runButton.on("click", async (event) => {
    await refresh();
});
//<Pos>
})();
//</Pos>
