// normalize: nivel 0. Backprop muestra detalle; Postprop recupera la forma superior.
html "./normalize/level_0/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22normalize%22%2C%22level%22%3A0%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22min%2
2%3A%22-1%22%2C%22max%22%3A%221%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A%22no
rmalized%22%7D%2C%22template%22%3A%22gpuStruct%20%7B%7B%40params%7D%7D%20%7B%5Cn%20%20min%3A%20f32%20%3D%20%7B%7Bmin%7D%
7D%5Cn%20%20max%3A%20f32%20%3D%20%7B%7Bmax%7D%7D%5Cn%7D%5Cncompute%20%7B%7B%40program%7D%7D%20%7B%5Cn%20%20wgsl%3A%20%7B
%7B%40shader%7D%7D.text.split(%5C%22%5C%5Cn%2F%2F%20%40prefab%20runtime%20bindings%20end%5C%5Cn%5C%22)%5B1%5D%5Cn%20%20s
ource%3A%20true%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20uniforms%3A%20%7B%20params%3A%20%7B%7B%40params%7D%7D%20%
7D%5Cn%20%20output%3A%20%7B%7Boutput%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%7D%22%2C%22values%2
2%3A%7B%22min%22%3A%22-1%22%2C%22max%22%3A%221%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22ou
tput%22%3A%22normalized%22%2C%22%40program%22%3A%22__pf1_compute%22%2C%22%40params%22%3A%22__pf1_params%22%2C%22%40shade
r%22%3A%22wgsl%60%5Cn%40group(0)%20%40binding(0)%20var%3Cstorage%2C%20read%3E%20kernelInput%3A%20array%3Cf32%3E%3B%5Cnst
ruct%20Params_params%20%7B%20min%3A%20f32%2C%20max%3A%20f32%2C%20%7D%3B%5Cn%40group(0)%20%40binding(1)%20var%3Cuniform%3
E%20params%3A%20Params_params%3B%5Cn%40group(0)%20%40binding(2)%20var%3Cstorage%2C%20read_write%3E%20kernelOutput%3A%20a
rray%3Cf32%3E%3B%5Cn%2F%2F%20%40prefab%20runtime%20bindings%20end%5Cn%40compute%20%40workgroup_size(64)%5Cnfn%20main(%40
builtin(global_invocation_id)%20id%3A%20vec3%3Cu32%3E)%20%7B%5Cnif%20(id.x%20%3E%3D%20arrayLength(%26kernelInput)%20%7C%
7C%20id.x%20%3E%3D%20arrayLength(%26kernelOutput))%20%7B%20return%3B%20%7D%5CnkernelOutput%5Bid.x%5D%20%3D%20clamp((f32(
kernelInput%5Bid.x%5D)%20-%20params.min)%20%2F%20max(params.max%20-%20params.min%2C%200.0000001)%2C%200.0%2C%201.0)%3B%5
Cn%7D%5Cn%60%22%7D%7D
*/
gpuStruct __pf1_params {
  min: f32 = -1
  max: f32 = 1
}
compute __pf1_compute {
  wgsl: wgsl`
@group(0) @binding(0) var<storage, read> kernelInput: array<f32>;
struct Params_params { min: f32, max: f32, };
@group(0) @binding(1) var<uniform> params: Params_params;
@group(0) @binding(2) var<storage, read_write> kernelOutput: array<f32>;
// @prefab runtime bindings end
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
if (id.x >= arrayLength(&kernelInput) || id.x >= arrayLength(&kernelOutput)) { return; }
kernelOutput[id.x] = clamp((f32(kernelInput[id.x]) - params.min) / max(params.max - params.min, 0.0000001), 0.0, 1.0);
}
`.text.split("\n// @prefab runtime bindings end\n")[1]
  source: true
  input: samples
  uniforms: { params: __pf1_params }
  output: normalized
  workgroupSize: 64
}
/* @prefab:end */
await GPUResults.show("results", normalized)
<Pos>
