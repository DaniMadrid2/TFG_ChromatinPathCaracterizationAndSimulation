// map: nivel 2. Backprop muestra detalle; Postprop recupera la forma superior.
html "./map/level_2/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22map%22%2C%22level%22%3A2%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22expression%
22%3A%22Math.sin(value)%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A%22mapped%22%
7D%2C%22template%22%3A%22compute%20%7B%7B%40program%7D%7D%20%7B%5Cn%20%20function%3A%20(%7B%7B%40value%7D%7D%2C%20%7B%7B
%40index%7D%7D)%20%3D%3E%20%7B%7Bexpression%7D%7D%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20output%3A%20%7B%7Boutpu
t%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%7D%22%2C%22values%22%3A%7B%22expression%22%3A%22Math.s
in(value)%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A%22mapped%22%2C%22%40progra
m%22%3A%22__pf1_compute%22%2C%22%40params%22%3A%22__pf1_params%22%2C%22%40value%22%3A%22value%22%2C%22%40index%22%3A%22i
ndex%22%7D%7D
*/
compute __pf1_compute {
  function: (value, index) => Math.sin(value)
  input: samples
  output: mapped
  workgroupSize: 64
}
/* @prefab:end */
await GPUResults.show("results", mapped)
<Pos>
