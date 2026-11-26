// scale: nivel 3. Backprop muestra detalle; Postprop recupera la forma superior.
html "./scale/level_3/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22scale%22%2C%22level%22%3A3%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22factor%22
%3A%22gain%22%2C%22offset%22%3A%221%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A%
22scaled%22%7D%2C%22template%22%3A%22prefab%20scale%20%7B%5Cn%20%20factor%3A%20%7B%7Bfactor%7D%7D%5Cn%20%20offset%3A%20%
7B%7Boffset%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20o
utput%3A%20%7B%7Boutput%7D%7D%5Cn%7D%22%2C%22values%22%3A%7B%22factor%22%3A%22gain%22%2C%22offset%22%3A%221%22%2C%22work
groupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22output%22%3A%22scaled%22%2C%22id%22%3A%22__pf1%22%7D%7D
*/
prefab scale {
  factor: gain
  offset: 1
  workgroupSize: 64
  input: samples
  output: scaled
}
/* @prefab:end */
await GPUResults.show("results", scaled)
<Pos>
