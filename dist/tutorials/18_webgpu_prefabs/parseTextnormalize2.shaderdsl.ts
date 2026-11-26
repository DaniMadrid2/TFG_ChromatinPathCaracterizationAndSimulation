// normalize: nivel 2. Backprop muestra detalle; Postprop recupera la forma superior.
html "./normalize/level_2/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22normalize%22%2C%22level%22%3A2%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22min%2
2%3A%22-1%22%2C%22max%22%3A%221%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A%22no
rmalized%22%7D%2C%22template%22%3A%22compute%20%7B%7B%40program%7D%7D%20%7B%5Cn%20%20function%3A%20(%7B%7B%40value%7D%7D
%2C%20%7B%7B%40index%7D%7D)%20%3D%3E%20Math.min(1%2C%20Math.max(0%2C%20(%7B%7B%40value%7D%7D%20-%20(%7B%7Bmin%7D%7D))%20
%2F%20Math.max((%7B%7Bmax%7D%7D)%20-%20(%7B%7Bmin%7D%7D)%2C%200.0000001)))%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%
20output%3A%20%7B%7Boutput%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%7D%22%2C%22values%22%3A%7B%22
min%22%3A%22-1%22%2C%22max%22%3A%221%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A
%22normalized%22%2C%22%40program%22%3A%22__pf1_compute%22%2C%22%40params%22%3A%22__pf1_params%22%2C%22%40value%22%3A%22p
f1_value%22%2C%22%40index%22%3A%22pf1_index%22%7D%7D
*/
compute __pf1_compute {
  function: (pf1_value, pf1_index) => Math.min(1, Math.max(0, (pf1_value - (-1)) / Math.max((1) - (-1), 0.0000001)))
  input: samples
  output: normalized
  workgroupSize: 64
}
/* @prefab:end */
await GPUResults.show("results", normalized)
<Pos>
