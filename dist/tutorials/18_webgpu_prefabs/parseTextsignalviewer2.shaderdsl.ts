// signal-viewer: nivel 2. Backprop muestra detalle; Postprop recupera la forma superior.
html "./signal_viewer/level_2/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22signal-viewer%22%2C%22level%22%3A2%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22m
in%22%3A%22-1%22%2C%22max%22%3A%221%22%2C%22gain%22%3A%221%22%2C%22width%22%3A%22(canvas).width%22%2C%22height%22%3A%22(
canvas).height%22%2C%22gap%22%3A%220.1%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22canvas%22%
3A%22canvas%22%2C%22output%22%3A%22viewed%22%7D%2C%22template%22%3A%22compute%20%7B%7B%40program%7D%7D%20%7B%5Cn%20%20fu
nction%3A%20(%7B%7B%40value%7D%7D%2C%20%7B%7B%40index%7D%7D)%20%3D%3E%20Math.min(1%2C%20Math.max(0%2C%20(%7B%7B%40value%
7D%7D%20-%20(%7B%7Bmin%7D%7D))%20%2F%20Math.max((%7B%7Bmax%7D%7D)%20-%20(%7B%7Bmin%7D%7D)%2C%200.0000001)))%5Cn%20%20inp
ut%3A%20%7B%7Binput%7D%7D%5Cn%20%20output%3A%20%7B%7Boutput%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%
5Cn%7D%5CnrenderGPU%20%7B%7B%40barsProgram%7D%7D%20%7B%5Cn%20%20wgsl%3A%20%7B%7B%40barsShader%7D%7D%5Cn%20%20reads%3A%20
%7B%20values%3A%20%7B%7Boutput%7D%7D%20%7D%5Cn%20%20uniforms%3A%20%7B%20view%3A%20%7B%20gain%3A%20(%7B%7Bgain%7D%7D)%2C%
20width%3A%20(%7B%7Bwidth%7D%7D)%2C%20height%3A%20(%7B%7Bheight%7D%7D)%2C%20gap%3A%20(%7B%7Bgap%7D%7D)%20%7D%20%7D%5Cn%2
0%20canvas%3A%20%7B%7Bcanvas%7D%7D%5Cn%20%20count%3A%203%5Cn%7D%22%2C%22values%22%3A%7B%22min%22%3A%22-1%22%2C%22max%22%
3A%221%22%2C%22gain%22%3A%221%22%2C%22width%22%3A%22(canvas).width%22%2C%22height%22%3A%22(canvas).height%22%2C%22gap%22
%3A%220.1%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22canvas%22%3A%22canvas%22%2C%22output%22
%3A%22viewed%22%2C%22id%22%3A%22__pf1%22%2C%22%40program%22%3A%22__pf1_normalize_compute%22%2C%22%40params%22%3A%22__pf1
_normalize_params%22%2C%22%40value%22%3A%22pf1_normalize_value%22%2C%22%40index%22%3A%22pf1_normalize_index%22%2C%22%40b
arsProgram%22%3A%22__pf1_bars_render%22%2C%22%40barsParams%22%3A%22__pf1_bars_view%22%2C%22%40barsShader%22%3A%22wgsl%60
%5Cn%40fragment%20fn%20fragmentMain(%40builtin(position)%20p%3A%20vec4%3Cf32%3E)%20-%3E%20%40location(0)%20vec4%3Cf32%3E
%20%7B%5Cnlet%20n%20%3D%20arrayLength(%26values)%3B%5Cnif%20(n%20%3D%3D%200u)%20%7B%20return%20vec4%3Cf32%3E(0.04%2C%200
.06%2C%200.08%2C%201.0)%3B%20%7D%5Cnlet%20x%20%3D%20p.x%20%2F%20max(view.width%2C%201.0)%20%2A%20f32(n)%3B%5Cnlet%20i%20
%3D%20min(u32(x)%2C%20n%20-%201u)%3B%5Cnlet%20h%20%3D%20clamp(f32(values%5Bi%5D)%20%2A%20view.gain%2C%200.0%2C%201.0)%3B
%5Cnlet%20y%20%3D%201.0%20-%20p.y%20%2F%20max(view.height%2C%201.0)%3B%5Cnif%20(fract(x)%20%3C%201.0%20-%20clamp(view.ga
p%2C%200.0%2C%201.0)%20%26%26%20y%20%3C%3D%20h)%20%7B%20return%20vec4%3Cf32%3E(0.1%2C%200.8%2C%200.55%2C%201.0)%3B%20%7D
%5Cnreturn%20vec4%3Cf32%3E(0.04%2C%200.06%2C%200.08%2C%201.0)%3B%5Cn%7D%5Cn%60%22%7D%7D
*/
compute __pf1_normalize_compute {
  function: (pf1_normalize_value, pf1_normalize_index) => Math.min(1, Math.max(0, (pf1_normalize_value - (-1)) / Math.max((1) - (-1), 0.0000001)))
  input: samples
  output: viewed
  workgroupSize: 64
}
renderGPU __pf1_bars_render {
  wgsl: wgsl`
@fragment fn fragmentMain(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> {
let n = arrayLength(&values);
if (n == 0u) { return vec4<f32>(0.04, 0.06, 0.08, 1.0); }
let x = p.x / max(view.width, 1.0) * f32(n);
let i = min(u32(x), n - 1u);
let h = clamp(f32(values[i]) * view.gain, 0.0, 1.0);
let y = 1.0 - p.y / max(view.height, 1.0);
if (fract(x) < 1.0 - clamp(view.gap, 0.0, 1.0) && y <= h) { return vec4<f32>(0.1, 0.8, 0.55, 1.0); }
return vec4<f32>(0.04, 0.06, 0.08, 1.0);
}
`
  reads: { values: viewed }
  uniforms: { view: { gain: (1), width: ((canvas).width), height: ((canvas).height), gap: (0.1) } }
  canvas: canvas
  count: 3
}
/* @prefab:end */
await GPUResults.show("results", viewed)
<Pos>
