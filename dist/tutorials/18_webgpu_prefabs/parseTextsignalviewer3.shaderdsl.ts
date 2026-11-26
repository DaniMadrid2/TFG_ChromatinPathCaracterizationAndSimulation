// signal-viewer: nivel 3. Backprop muestra detalle; Postprop recupera la forma superior.
html "./signal_viewer/level_3/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22signal-viewer%22%2C%22level%22%3A3%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22m
in%22%3A%22-1%22%2C%22max%22%3A%221%22%2C%22gain%22%3A%221%22%2C%22width%22%3A%22(canvas).width%22%2C%22height%22%3A%22(
canvas).height%22%2C%22gap%22%3A%220.1%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22canvas%22%
3A%22canvas%22%2C%22output%22%3A%22viewed%22%7D%2C%22template%22%3A%22prefab%20signal-viewer%20%7B%5Cn%20%20min%3A%20%7B
%7Bmin%7D%7D%5Cn%20%20max%3A%20%7B%7Bmax%7D%7D%5Cn%20%20gain%3A%20%7B%7Bgain%7D%7D%5Cn%20%20width%3A%20%7B%7Bwidth%7D%7D
%5Cn%20%20height%3A%20%7B%7Bheight%7D%7D%5Cn%20%20gap%3A%20%7B%7Bgap%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSi
ze%7D%7D%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20canvas%3A%20%7B%7Bcanvas%7D%7D%5Cn%20%20output%3A%20%7B%7Boutput
%7D%7D%5Cn%7D%22%2C%22values%22%3A%7B%22min%22%3A%22-1%22%2C%22max%22%3A%221%22%2C%22gain%22%3A%221%22%2C%22width%22%3A%
22(canvas).width%22%2C%22height%22%3A%22(canvas).height%22%2C%22gap%22%3A%220.1%22%2C%22workgroupSize%22%3A%2264%22%2C%2
2input%22%3A%22samples%22%2C%22canvas%22%3A%22canvas%22%2C%22output%22%3A%22viewed%22%2C%22id%22%3A%22__pf1%22%7D%7D
*/
prefab signal-viewer {
  min: -1
  max: 1
  gain: 1
  width: (canvas).width
  height: (canvas).height
  gap: 0.1
  workgroupSize: 64
  input: samples
  canvas: canvas
  output: viewed
}
/* @prefab:end */
await GPUResults.show("results", viewed)
<Pos>
