// combine: nivel 1. Backprop muestra detalle; Postprop recupera la forma superior.
html "./combine/level_1/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22combine%22%2C%22level%22%3A1%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22operati
on%22%3A%22%5C%22add%5C%22%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22other%22%3A%22other%22
%2C%22output%22%3A%22combined%22%7D%2C%22template%22%3A%22compute%20%7B%7B%40program%7D%7D%20%7B%5Cn%20%20wgsl%3A%20%7B%
7B%40shader%7D%7D%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20reads%3A%20%7B%20other%3A%20%7B%7Bother%7D%7D%20%7D%5Cn
%20%20output%3A%20%7B%7Boutput%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%7D%22%2C%22values%22%3A%7
B%22operation%22%3A%22%5C%22add%5C%22%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22other%22%3A
%22other%22%2C%22output%22%3A%22combined%22%2C%22%40program%22%3A%22__pf1_compute%22%2C%22%40params%22%3A%22__pf1_params
%22%2C%22%40shader%22%3A%22wgsl%60%5Cnif%20(id.x%20%3E%3D%20arrayLength(%26other))%20%7B%20kernelOutput%5Bid.x%5D%20%3D%
200.0%3B%20return%3B%20%7D%5CnkernelOutput%5Bid.x%5D%20%3D%20f32(kernelInput%5Bid.x%5D)%20%2B%20f32(other%5Bid.x%5D)%3B%
5Cn%60%22%7D%7D
*/
compute __pf1_compute {
  wgsl: wgsl`
if (id.x >= arrayLength(&other)) { kernelOutput[id.x] = 0.0; return; }
kernelOutput[id.x] = f32(kernelInput[id.x]) + f32(other[id.x]);
`
  input: samples
  reads: { other: other }
  output: combined
  workgroupSize: 64
}
/* @prefab:end */
await GPUResults.show("results", combined)
<Pos>
