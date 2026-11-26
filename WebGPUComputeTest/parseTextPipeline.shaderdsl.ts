html "./pipeline.html"

<Pre/>

let samples = [1, 2, 3]
let factor = 2
let offset = [0, 0]
let appearance = { width: 640, maximum: 80 }
let mode = "normal"
let autoRefresh = true

factorSlider = Slider "factor" 0:0.5:8 => factor
maximumInput = NumberSelect "maximum" 1:1:100 => appearance.maximum
modeSelect = Select "mode" ["normal", "double"] => mode
automatic = Checkbox "automatic" => autoRefresh
runButton = Button "run" "Actualizar"

gpuStruct viewParameters from appearance

// Posprop esperado: prefab scale(samples, factor) -> affineValues { offset: offset[0] }
compute affineExample {
    function: (value) => value * factor + offset[0]
    input: samples
    output: affineValues
}


program scaled {
    create wgsl (factor:f32, x:f32[]) => x[i] * factor + offset[0]
}

program shifted {
    create wgsl (x:f32[]) => x[i] + 1
}

use scaled
scaledValues = compute samples

use shifted
finalValues = compute scaledValues

renderGPU bars {
    file: "./wgsl/bars.wgsl"
    canvas: document.getElementById("gpu-output")
    reads: { values: finalValues }
    uniforms: { view: viewParameters }
}

let initial = Array.from(await finalValues.read())
factor = 3
offset[0] = 1

factorSlider.setValue(factor, false)

step refresh {
    use scaled
    scaledValues = compute [factor=factor*(mode==="double"?2:1)] samples
    use shifted
    finalValues = compute scaledValues
    await bars.draw()
    let snapshot = {initial: initial, updated: finalValues}
    await GPUResults.show("pipeline-results", snapshot)
}

refresh()

onInput factorSlider {
    if(autoRefresh) {
        refresh()
    }
}

onInput maximumInput {
    refresh()
}

event modeSelect "change" {
    refresh()
}

runButton.onClick = ()=>{refresh()}

<Pos>
