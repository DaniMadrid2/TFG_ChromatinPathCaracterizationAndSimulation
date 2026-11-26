// scale: nivel 1. Backprop muestra detalle; Postprop recupera la forma superior.
html "./scale/level_1/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22scale%22%2C%22level%22%3A1%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22factor%22
%3A%22gain%22%2C%22offset%22%3A%221%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A%
22scaled%22%7D%2C%22template%22%3A%22gpuStruct%20%7B%7B%40params%7D%7D%20%7B%5Cn%20%20factor%3A%20f32%20%3D%20%7B%7Bfact
or%7D%7D%5Cn%20%20offset%3A%20f32%20%3D%20%7B%7Boffset%7D%7D%5Cn%7D%5Cncompute%20%7B%7B%40program%7D%7D%20%7B%5Cn%20%20w
gsl%3A%20%7B%7B%40shader%7D%7D%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20uniforms%3A%20%7B%20params%3A%20%7B%7B%40p
arams%7D%7D%20%7D%5Cn%20%20output%3A%20%7B%7Boutput%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%7D%2
2%2C%22values%22%3A%7B%22factor%22%3A%22gain%22%2C%22offset%22%3A%221%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%
3A%22samples%22%2C%22output%22%3A%22scaled%22%2C%22%40program%22%3A%22__pf1_compute%22%2C%22%40params%22%3A%22__pf1_para
ms%22%2C%22%40shader%22%3A%22wgsl%60%5CnkernelOutput%5Bid.x%5D%20%3D%20f32(kernelInput%5Bid.x%5D)%20%2A%20params.factor%
20%2B%20params.offset%3B%5Cn%60%22%7D%7D
*/
gpuStruct __pf1_params {
  factor: f32 = gain
  offset: f32 = 1
}
compute __pf1_compute {
  wgsl: wgsl`
kernelOutput[id.x] = f32(kernelInput[id.x]) * params.factor + params.offset;
`
  input: samples
  uniforms: { params: __pf1_params }
  output: scaled
  workgroupSize: 64
}
/* @prefab:end */
await GPUResults.show("results", scaled)
<Pos>
