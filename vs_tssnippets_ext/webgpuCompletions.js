// Initial authoring aids; runtime/compiler semantics remain in the package sources.
const entries = [
    { name: "html", body: 'html "${1:./page.html}"', detail: "Plantilla HTML; genera generated/web/" },
    { name: "step", body: 'step ${1:refresh} {\n    ${2}\n}', detail: "Operacion DSL reutilizable y asincrona" },
    { name: "Slider", body: 'Slider "${1:slider1}" ${2:0}:${3:0.001}:${4:10} => ${5:factor}', detail: "Control enlazado a una variable" },
    { name: "NumberSelect", body: 'NumberSelect "${1:number1}" ${2:0}:${3:10} => ${4:factor}', detail: "Entrada numerica con paso predeterminado 0.001" },
    { name: "Select", body: 'Select "${1:modeControl}" [${2:"square", "circle"}] => ${3:mode}', detail: "Opciones con valores tipados" },
    { name: "Checkbox", body: 'Checkbox "${1:enabledControl}" => ${2:enabled}', detail: "Valor booleano" },
    { name: "Button", body: 'Button "${1:run}" "${2:Actualizar}"', detail: "Boton con evento click" },
    { name: "onInput", body: 'onInput ${1:slider1} {\n    ${2:refresh()}\n}', detail: "Evento con cuerpo DSL; enlace aplicado antes del callback" },
    { name: "event", body: 'event ${1:run} "${2|click,input,change|}" {\n    ${3}\n}', detail: "Evento HTML con cuerpo DSL" },
    { name: "program (WebGPU)", body: 'program ${1:scaled} {\n    create wgsl (factor:f32, x:f32[]) => x[i] * factor\n}', detail: "Programa matematico GPU; i es implicito" },
    { name: "create wgsl", body: 'create wgsl (${1:x:f32[]}) => ${2:x[i]}', detail: "Funcion matematica; ** es potencia" },
    { name: "compute", body: 'compute [${1:factor=}${2}] ${3:samples}', detail: "Usa el programa seleccionado; parametros opcionales" },
    { name: "calculate", body: 'calculate [${1:factor, samples, "square"}] (a, x:f32[], is=("square",)) => IF is x[i] ** 2 + a ELSE x[i] - a', detail: "Calculo inline con argumentos y opciones" },
    { name: "gpuStruct", body: 'gpuStruct ${1:parameters} from ${2:configuration}', detail: "Uniforms inferidos desde un objeto" },
    { name: "randomInt", body: 'randomInt(${1:1}, ${2:22})', detail: "Entero CPU aleatorio; extremos incluidos" },
    { name: "GPUFlow", body: 'GPUFlow()', detail: "Etapas GPU secuenciales: .step(nombre, funcion).run()" },
    { name: "GPUResults", body: 'GPUResults', detail: "Readback explicito: .snapshot(valores) y .show(elemento, valores)" },
    { name: "LiveControls", body: 'LiveControls(${1:"pipeline-error"})', detail: "Controles numericos con cola, estados y errores" },
];

function webgpuCompletions(prefix = "") {
    return entries.filter(entry => entry.name.toLowerCase().startsWith(prefix.toLowerCase()));
}
module.exports = { webgpuCompletions };
