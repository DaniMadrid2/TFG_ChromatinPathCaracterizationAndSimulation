<Pre/>

let samples = [1, 2, 3, 4]
let scale = 2
let offset = {x: 1}
let weights = [1, 0.5, 2, 1]

let transform = (value: number, index: number) => {
    let total = 0;
    for (let j = 0; j < 2; j++) {
        total += value;
    }
    if (value < 0) return 0;
    return total * scale * weights[index] + offset.x;
}

compute transformed {
    function: transform
    input: samples
    output: transformedValues
}

let firstResult = Array.from(await transformedValues.read())

scale = 3
offset.x = 2
weights[0] = 2
await transformed.run()
let updatedResult = Array.from(await transformedValues.read())

compute next {
    function: "value + scale"
    input: transformedValues
    output: finalValues
    workgroupSize: 32
}

let finalResult = Array.from(await finalValues.read())
document.getElementById("results").textContent = JSON.stringify([firstResult, updatedResult, finalResult], null, 2)
await computeRuntime.dispose()

<Pos>
