// normalize: nivel 3. Backprop muestra detalle; Postprop recupera la forma superior.
html "./normalize/level_3/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22normalize%22%2C%22level%22%3A3%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22min%2
2%3A%22-1%22%2C%22max%22%3A%221%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A%22no
rmalized%22%7D%2C%22template%22%3A%22prefab%20normalize%20%7B%5Cn%20%20min%3A%20%7B%7Bmin%7D%7D%5Cn%20%20max%3A%20%7B%7B
max%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20output%3A
%20%7B%7Boutput%7D%7D%5Cn%7D%22%2C%22values%22%3A%7B%22min%22%3A%22-1%22%2C%22max%22%3A%221%22%2C%22workgroupSize%22%3A%
2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A%22normalized%22%2C%22id%22%3A%22__pf1%22%7D%7D
*/
prefab normalize {
  min: -1
  max: 1
  workgroupSize: 64
  input: samples
  output: normalized
}
/* @prefab:end */
await GPUResults.show("results", normalized)
<Pos>
