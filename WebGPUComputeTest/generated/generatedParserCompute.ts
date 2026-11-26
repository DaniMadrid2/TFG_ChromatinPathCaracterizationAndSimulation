// @ts-nocheck

import { ComputeRuntime } from "/Code/WebGPU/ComputeRuntime.js";
import { randomInt, clamp, mix, GPUFlow, GPUResults, LiveControls } from "/Code/WebGPU/GPUHelpers.js";

//<Pre>
(async () => {
//</Pre>
var lastUsedProgram: any = null;
var lastFillerProgram: any = null;
void lastFillerProgram;
var __globalBlocks: Array<{priority:number, order:number, fn:(dt:any)=>any}> = [];
const computeRuntime = new ComputeRuntime();
let samples = [1, 2, 3, 4];
let scale = 2;
let offset = {x: 1}
let weights = [1, 0.5, 2, 1];
let transform = (value: number, index: number) => {
    let total = 0;
    for (let j = 0; j < 2; j++) {
        total += value;
    }
    if (value < 0) return 0;
    return total * scale * weights[index] + offset.x;
}
var transformed = await computeRuntime.create({"wgsl":"fn kernelFunction(value: f32, index: f32) -> f32 {\nvar total = 0e+0;\nfor (var j = 0e+0; (j < 2e+0); j += 1.0) {\ntotal += value;\n}\nif ((value < 0e+0)) {\nreturn 0e+0;\n}\nreturn (((total * f32(kernelParams.global0)) * f32(global1[u32(index)])) + f32(kernelParams.global2));\n}","captures":[{"path":"scale","kind":"scalar","name":"global0"},{"path":"weights","kind":"array","name":"global1"},{"path":"offset.x","kind":"scalar","name":"global2"}],"arguments":["value","index"]}, () => ({ "scale": scale, "weights": weights, "offset.x": offset.x }), { input: () => (samples) });
var transformedValues = transformed.output;
await transformed.run();
let firstResult = Array.from(await transformedValues.read());
scale = 3;
offset.x = 2;
weights[0] = 2;
await transformed.run();
let updatedResult = Array.from(await transformedValues.read());
var next = await computeRuntime.create({"wgsl":"fn kernelFunction(value: f32, index: f32) -> f32 {\nreturn (value + f32(kernelParams.global0));\n}","captures":[{"path":"scale","kind":"scalar","name":"global0"}],"arguments":["value","index"]}, () => ({ "scale": scale }), { input: () => (transformedValues), workgroupSize: (32) });
var finalValues = next.output;
await next.run();
let finalResult = Array.from(await finalValues.read());
document.getElementById("results").textContent = JSON.stringify([firstResult, updatedResult, finalResult], null, 2);
await computeRuntime.dispose();
//<Pos>
})();
//</Pos>
