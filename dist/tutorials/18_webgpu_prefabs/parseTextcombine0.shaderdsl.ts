// combine: nivel 0. Backprop muestra detalle; Postprop recupera la forma superior.
html "./combine/level_0/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22combine%22%2C%22level%22%3A0%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22operati
on%22%3A%22%5C%22add%5C%22%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22other%22%3A%22other%22
%2C%22output%22%3A%22combined%22%7D%2C%22template%22%3A%22compute%20%7B%7B%40program%7D%7D%20%7B%5Cn%20%20wgsl%3A%20%7B%
7B%40shader%7D%7D.text.split(%5C%22%5C%5Cn%2F%2F%20%40prefab%20runtime%20bindings%20end%5C%5Cn%5C%22)%5B1%5D%5Cn%20%20so
urce%3A%20true%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20reads%3A%20%7B%20other%3A%20%7B%7Bother%7D%7D%20%7D%5Cn%20
%20output%3A%20%7B%7Boutput%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%7D%22%2C%22values%22%3A%7B%2
2operation%22%3A%22%5C%22add%5C%22%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22other%22%3A%22
other%22%2C%22output%22%3A%22combined%22%2C%22%40program%22%3A%22__pf1_compute%22%2C%22%40params%22%3A%22__pf1_params%22
%2C%22%40shader%22%3A%22wgsl%60%5Cn%40group(0)%20%40binding(0)%20var%3Cstorage%2C%20read%3E%20kernelInput%3A%20array%3Cf
32%3E%3B%5Cn%40group(0)%20%40binding(1)%20var%3Cstorage%2C%20read%3E%20other%3A%20array%3Cf32%3E%3B%5Cn%40group(0)%20%40
binding(2)%20var%3Cstorage%2C%20read_write%3E%20kernelOutput%3A%20array%3Cf32%3E%3B%5Cn%2F%2F%20%40prefab%20runtime%20bi
ndings%20end%5Cn%40compute%20%40workgroup_size(64)%5Cnfn%20main(%40builtin(global_invocation_id)%20id%3A%20vec3%3Cu32%3E
)%20%7B%5Cnif%20(id.x%20%3E%3D%20arrayLength(%26kernelInput)%20%7C%7C%20id.x%20%3E%3D%20arrayLength(%26kernelOutput))%20
%7B%20return%3B%20%7D%5Cnif%20(id.x%20%3E%3D%20arrayLength(%26other))%20%7B%20kernelOutput%5Bid.x%5D%20%3D%200.0%3B%20re
turn%3B%20%7D%5CnkernelOutput%5Bid.x%5D%20%3D%20f32(kernelInput%5Bid.x%5D)%20%2B%20f32(other%5Bid.x%5D)%3B%5Cn%7D%5Cn%60
%22%7D%7D
*/
compute __pf1_compute {
  wgsl: wgsl`
@group(0) @binding(0) var<storage, read> kernelInput: array<f32>;
@group(0) @binding(1) var<storage, read> other: array<f32>;
@group(0) @binding(2) var<storage, read_write> kernelOutput: array<f32>;
// @prefab runtime bindings end
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
if (id.x >= arrayLength(&kernelInput) || id.x >= arrayLength(&kernelOutput)) { return; }
if (id.x >= arrayLength(&other)) { kernelOutput[id.x] = 0.0; return; }
kernelOutput[id.x] = f32(kernelInput[id.x]) + f32(other[id.x]);
}
`.text.split("\n// @prefab runtime bindings end\n")[1]
  source: true
  input: samples
  reads: { other: other }
  output: combined
  workgroupSize: 64
}
/* @prefab:end */
await GPUResults.show("results", combined)
<Pos>
