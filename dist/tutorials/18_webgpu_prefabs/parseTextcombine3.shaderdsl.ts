// combine: nivel 3. Backprop muestra detalle; Postprop recupera la forma superior.
html "./combine/level_3/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22combine%22%2C%22level%22%3A3%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22operati
on%22%3A%22%5C%22add%5C%22%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22other%22%3A%22other%22
%2C%22output%22%3A%22combined%22%7D%2C%22template%22%3A%22prefab%20combine%20%7B%5Cn%20%20operation%3A%20%7B%7Boperation
%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%20%20input%3A%20%7B%7Binput%7D%7D%5Cn%20%20other%3A%20%
7B%7Bother%7D%7D%5Cn%20%20output%3A%20%7B%7Boutput%7D%7D%5Cn%7D%22%2C%22values%22%3A%7B%22operation%22%3A%22%5C%22add%5C
%22%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22other%22%3A%22other%22%2C%22output%22%3A%22co
mbined%22%2C%22id%22%3A%22__pf1%22%7D%7D
*/
prefab combine {
  operation: "add"
  workgroupSize: 64
  input: samples
  other: other
  output: combined
}
/* @prefab:end */
await GPUResults.show("results", combined)
<Pos>
