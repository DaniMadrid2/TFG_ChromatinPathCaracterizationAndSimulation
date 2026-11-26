// combine: nivel 2. Backprop muestra detalle; Postprop recupera la forma superior.
html "./combine/level_2/page.html"

<Pre/>
let samples = [-1, -0.5, 0, 0.5, 1]
let other = [1, 1, 1, 1, 1]
let gain = 0.25
let canvas = document.getElementById("gpu-output")

/* @prefab:v1 
%7B%22v%22%3A1%2C%22family%22%3A%22combine%22%2C%22level%22%3A2%2C%22id%22%3A%22__pf1%22%2C%22options%22%3A%7B%22operati
on%22%3A%22%5C%22add%5C%22%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22other%22%3A%22other%22
%2C%22output%22%3A%22combined%22%7D%2C%22template%22%3A%22compute%20%7B%7B%40program%7D%7D%20%7B%5Cn%20%20function%3A%20
(%7B%7B%40value%7D%7D%2C%20%7B%7B%40index%7D%7D)%20%3D%3E%20%7B%7B%40index%7D%7D%20%3C%20%7B%7Bother%7D%7D.length%20%3F%
20(%7B%7B%40value%7D%7D%20%2B%20%7B%7Bother%7D%7D%5B%7B%7B%40index%7D%7D%5D)%20%3A%200%5Cn%20%20input%3A%20%7B%7Binput%7
D%7D%5Cn%20%20output%3A%20%7B%7Boutput%7D%7D%5Cn%20%20workgroupSize%3A%20%7B%7BworkgroupSize%7D%7D%5Cn%7D%22%2C%22values
%22%3A%7B%22operation%22%3A%22%5C%22add%5C%22%22%2C%22workgroupSize%22%3A%2264%22%2C%22input%22%3A%22samples%22%2C%22oth
er%22%3A%22other%22%2C%22output%22%3A%22combined%22%2C%22%40program%22%3A%22__pf1_compute%22%2C%22%40params%22%3A%22__pf
1_params%22%2C%22%40value%22%3A%22pf1_value%22%2C%22%40index%22%3A%22pf1_index%22%7D%7D
*/
compute __pf1_compute {
  function: (pf1_value, pf1_index) => pf1_index < other.length ? (pf1_value + other[pf1_index]) : 0
  input: samples
  output: combined
  workgroupSize: 64
}
/* @prefab:end */
await GPUResults.show("results", combined)
<Pos>
