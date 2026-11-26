// render-bars: nivel 3. Backprop muestra detalle; Postprop recupera la forma superior.
html "./render_bars/level_3/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22render-bars%22%2C%22level%22%3A3%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22gai
n%22%3A%221%22%2C%22width%22%3A%22(canvas).width%22%2C%22height%22%3A%22(canvas).height%22%2C%22gap%22%3A%220.1%22%2C%22
input%22%3A%22samples%22%2C%22canvas%22%3A%22canvas%22%2C%22output%22%3A%22bars%22%7D%2C%22template%22%3A%22prefab%20ren
der-bars%20%7B%5Cn%20%20gain%3A%20%7B%7Bgain%7D%7D%5Cn%20%20width%3A%20%7B%7Bwidth%7D%7D%5Cn%20%20height%3A%20%7B%7Bheig
ht%7D%7D%5Cn%20%20gap%3A%20%7B%7Bgap%7D%7D%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20canvas%3A%20%7B%7Bcanvas%7D%7D
%5Cn%20%20output%3A%20%7B%7Boutput%7D%7D%5Cn%7D%22%2C%22values%22%3A%7B%22gain%22%3A%221%22%2C%22width%22%3A%22(canvas).
width%22%2C%22height%22%3A%22(canvas).height%22%2C%22gap%22%3A%220.1%22%2C%22input%22%3A%22samples%22%2C%22canvas%22%3A%
22canvas%22%2C%22output%22%3A%22bars%22%2C%22id%22%3A%22__pf1%22%7D%7D
*/
prefab render-bars {
  gain: 1
  width: (canvas).width
  height: (canvas).height
  gap: 0.1
  input: samples
  canvas: canvas
  output: bars
}
/* @prefab:end */
<Pos>
