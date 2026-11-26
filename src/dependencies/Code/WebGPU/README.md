# Biblioteca WebGPU

API independiente del parser y de WebGL2. No usa TexUnits, VAOs ni estado global.
Cada `WebGPUMan` mantiene un dispositivo y sus recursos. Los programas declaran
lo que leen, lo que escriben y sus parámetros; la biblioteca genera los bindings
y sus declaraciones WGSL, y reutiliza pipelines y bind groups.

## Calcular con valores por defecto

```ts
import { WebGPUMan } from "./webgpuMan.js";

const gpu = await WebGPUMan.create();
const double = gpu.compute("result[id.x] = values[id.x] * params.scale;")
    .read("values", [1, 2, 3])
    .output("result")
    .uniforms("params", { scale: 2 });

await double.run();
console.log(await double.buffer("result").read()); // Float32Array [2, 4, 6]
double.setUniforms("params", { scale: 3 });
await double.run();
gpu.dispose();
```

Los arrays normales son `f32`; `Int32Array` y `Uint32Array` conservan su tipo.
La salida toma longitud y tipo del primer buffer de entrada. `run()` usa esa
longitud, divide el trabajo en grupos de 64 y añade una comprobación de límites.
En el cuerpo WGSL, `id` es el índice global `vec3<u32>`.

## Concretar tamaños, tipos y bindings

```ts
const input = gpu.buffer(new Uint32Array([1, 2, 3]));
const program = gpu.compute("result[id.x] = values[id.x] + params.offset;", {
    workgroupSize: 32,
    label: "incrementar",
})
    .read("values", input, { group: 0, binding: 2 })
    .output("result", { like: input, length: 3, type: "u32", binding: 4 })
    .uniforms("params", { offset: 1 }, { schema: { offset: "u32" } });

await program.run(3);
console.log(program.source()); // WGSL completo, visible para depuración
```

Se pueden reutilizar salidas existentes con `.output("result", buffer)`.
Los buffers tienen capacidad fija: `fill(data, offset)` actualiza sus elementos,
sin realocaciones ocultas. `copyFrom(other)` copia en GPU, sin leer en CPU.

`source: true` acepta funciones WGSL completas con su propio entry point. Los
recursos declarados con `.read()`, `.output()` y `.uniforms()` siguen generándose;
no deben volver a declararse en el archivo. En este modo el shader debe comprobar
sus propios límites. `run([width, height, depth])` especifica invocaciones, no
workgroups; `workgroupSize` también admite tres dimensiones.

## Parámetros estructurados

```ts
const params = gpu.uniforms({ count: 3, direction: [0, 1, 0], speed: 2 }, {
    count: "u32",
});
program.uniforms("params", params);
params.set({ speed: 4 });
```

`GPUStruct` calcula offsets y empaqueta los mismos campos que declara en WGSL.
Se admiten escalares `f32/i32/u32`, vectores de 2-4 componentes y matrices
`mat4x4<f32>` en orden de columnas. Los booleanos se representan como `u32`.
Los datos anidados y arrays de longitud variable se declaran en otros buffers;
no se evalúan ni serializan automáticamente métodos de clases.

## Encadenar cálculo y dibujo

```ts
const gpu = await WebGPUMan.create({ canvas });
const compute = gpu.compute("result[id.x] = values[id.x] * 2.0;")
    .read("values", [0.1, 0.2, 0.3])
    .output("result");
const display = gpu.render(`
    @fragment fn fragmentMain() -> @location(0) vec4<f32> {
        return vec4<f32>(values[0], values[1], values[2], 1.0);
    }
`).read("values", compute.buffer("result"));

const frame = gpu.batch();
await compute.run(undefined, frame);
await display.draw(undefined, {}, frame);
frame.submit();
```

Si no se indica una función de vértices, `render()` genera un triángulo que cubre
el canvas. El fragmento por defecto se llama `fragmentMain`. Se puede cambiar
el entry point, la topología, el blending y añadir buffers de vértices e índices:

```ts
const positions = gpu.vertexBuffer([-1, -1, 1, -1, 0, 1]);
const mesh = gpu.render(vertexAndFragmentWGSL, {
    vertexEntry: "vertexMain",
    primitive: { topology: "triangle-list" },
}).vertex(0, positions, { components: 2, location: 0 });
await mesh.draw(); // infiere tres vértices
```

`.vertex()` también acepta un `GPUVertexBufferLayout` explícito. Los índices
son `u32` y se crean con `gpu.indexBuffer(...)`. `.draw(count, options)` permite
especificar instancias, viewport, offsets y una textura destino. La textura
adopta el tamaño del canvas si se omiten sus dimensiones; sin canvas se indica
`gpu.texture({ size: [width, height] })`. `texture.read()` devuelve bytes de
color sin padding de filas para formatos sin compresión soportados.

## Node.js y control de recursos

```ts
import { create } from "webgpu";
const backend = create([]);
const gpu = await WebGPUMan.create({ gpu: backend });
// Usar compute y render hacia texturas sin necesidad de un canvas.
gpu.dispose();
```

La biblioteca no importa el backend nativo: también admite `{ device }`, límites
y features explícitos mediante `deviceOptions`, y un adaptador mediante `adapter`.
El dispositivo suministrado por el usuario no se destruye con `gpu.dispose()`.
Un programa libera los buffers que creó desde datos; no destruye los que recibió
ya creados. Para compartir recursos con ciclos de vida independientes, crearlos
con `gpu.buffer()` o `gpu.uniforms()` y pasarlos a los programas.

`await run()` y `await draw()` preparan y envían comandos, pero no esperan a que
termine la GPU; `await gpu.done()` espera el trabajo enviado. Un batch no se
ejecuta hasta `submit()`. Las actualizaciones de buffers/uniforms se encolan
inmediatamente: para valores diferentes en dos operaciones de un mismo batch,
usar recursos diferentes o enviar el primer batch antes de actualizar el recurso.
No cambiar bindings durante la preparación asíncrona de un programa.

Este primer módulo no incluye planificación automática de datos grandes,
estructuras anidadas ni profundidad/MSAA. Los límites se
comprueban sin dividir un algoritmo arbitrario automáticamente.

`gpu.capabilities()` devuelve las features habilitadas y los límites del dispositivo.
`gpu.attachCanvas(canvas)` permite añadir el canvas después de preparar el cálculo,
sin crear otro dispositivo ni copiar buffers. El runtime lo hace al usar `renderGPU`.

## Bloque compute del DSL

La prueba de concepto de integración está en `WebGPUComputeTest`. No modifica
los draws existentes ni requiere WebGL2 para un documento que sólo use compute.

```ts
let factor = 2
let samples = [1, 2, 3]

compute multiply {
    function: (value: number) => value * factor
    input: samples
    output: multiplied
}

factor = 3
await multiply.run()
let result = await multiplied.read()
```

`function` admite una función inline, el nombre de una función definida con
`let/const/var` en el DSL, o un string con una expresión o función. El primer
argumento recibe el elemento de `input` y el segundo su índice. Sin `input`,
ambos reciben el índice, y `size` indica la cantidad de resultados; si se omite,
se usa la longitud del primer array capturado o un resultado para cálculo escalar.
Los resultados son `f32` en esta primera versión.

Opciones del bloque: `function`, `input`, `output`, `size`, `workgroupSize` y
`run: false` para preparar el programa sin ejecutarlo todavía. Si se omite el
nombre, se crea `computeProgram`, `computeProgram2`, etc.; sin `output`, el buffer
se consulta como `nombre.output`. Una salida existente debe ser un GPU buffer.

Se admiten operaciones numéricas, funciones matemáticas básicas, `if`, `for`,
`while`, asignaciones locales y retornos. Las variables libres se convierten en
parámetros y los arrays externos indexados en buffers de lectura. Los campos
numéricos de objetos, como `offset.x`, se capturan individualmente. Sólo se
capturan las variables realmente usadas, aunque los getters tienen acceso al
ámbito TypeScript generado, incluidas las variables de snippets.

La traducción usa el AST de TypeScript durante el parseo en Node.js. El navegador
recibe WGSL, no el compilador TypeScript ni una función evaluada en CPU.
`DetailedParser.compileComputeFunction(callback)` también acepta directamente
una función JavaScript/TypeScript ya creada y devuelve WGSL y sus capturas.
Para usar ese descriptor en Node, `ComputeRuntime(gpu).create(descriptor, getter)`
requiere un getter con los valores de esas capturas. No se pueden recuperar
automáticamente las clausuras privadas de una función JavaScript.

No se admiten llamadas arbitrarias a funciones CPU, métodos de clases, objetos
completos, recursión, funciones async, arrays locales ni funciones importadas
por nombre cuya implementación no esté disponible para el parser. Los casos
no soportados generan errores; no hay fallback a ejecución CPU. Los arrays
capturados tienen tamaño fijo y el código debe tener bucles que terminen.

## Estructuras desde el DSL

```ts
let scale = 2
let direction = [1, 0, 0]

gpuStruct settings {
    scale: f32 = scale
    direction: vec3<f32> = direction
    count: u32 = samples.length
}

let configuration = { scale: 2, direction: [1, 0, 0] }
gpuStruct inferred from configuration
```

`gpuStruct` crea un buffer de uniforms con disposición compatible con WGSL.
Se admiten `f32`, `i32`, `u32`, vectores de 2-4 componentes de esos tipos y
`mat4x4<f32>`. Los valores se vuelven a obtener antes de cada `run()` o `draw()`
que use esa estructura. Cambiar `scale` no recompila el shader ni cambia el buffer.
Un `settings.set(...)` manual queda sustituido por los valores del getter en la
siguiente ejecución: para cambios persistentes, modificar la variable de origen.

La forma `from` infiere los tipos de los campos propios enumerables de un objeto
o instancia de clase. Sus funciones no se incluyen como campos de datos. Para
elegir tipos enteros o seleccionar campos concretos, utilizar el bloque explícito.
La estructura es plana y fija: datos anidados, nuevos campos y arrays variables
requieren declarar otros recursos o crear otra estructura.

## Archivos WGSL y renderizado desde el DSL

```ts
compute scaled {
    file: "./wgsl/scale.wgsl"
    input: samples
    output: scaledValues
    uniforms: { settings: settings }
}

renderGPU view {
    file: "./wgsl/view.wgsl"
    canvas: document.getElementById("gpu-output")
    reads: { values: scaledValues }
    uniforms: { settings: settings }
}
```

El archivo de cálculo contiene un cuerpo WGSL, por ejemplo:

```wgsl
kernelOutput[id.x] = kernelInput[id.x] * settings.scale;
```

El runtime genera las declaraciones de recursos, `main`, el tamaño de workgroup
y la comprobación del rango de ejecución. El archivo de dibujo contiene al menos
`@fragment fn fragmentMain(...) -> @location(0) vec4<f32>`; por defecto se genera
un triángulo de pantalla completa. Los archivos no repiten los bindings generados.
Las rutas son relativas a la página que ejecuta el programa, no al archivo DSL.
Se cargan una vez al crear el programa; `run()` y `draw()` reutilizan su código.

Ambos bloques aceptan `wgsl: "..."` en lugar de `file`, `reads` para buffers
adicionales y `uniforms` para estructuras. `compute` permite `size` escalar,
`type: "f32" | "i32" | "u32"`, `workgroupSize`, `entryPoint`, `constants` y
`source: true` para un shader completo. En ese último caso el archivo define
su entry point y comprueba sus límites; `workgroupSize` debe coincidir con el
del shader. `function`, `file` y `wgsl` son alternativas excluyentes.

`renderGPU` permite `vertexEntry`, `fragmentEntry`, `primitive`, `blend`,
`constants`, `count` y `draw` (por ejemplo `{ target: image }` para renderizado
sin canvas). Los buffers de vértices/índices se pueden añadir mediante
`view.program.vertex(...)` e `indices(...)` de la biblioteca existente.
Con `run: false` los bloques sólo preparan el programa.

`output` es el nombre del buffer resultante y reutiliza ese buffer si ya existe.
Su tipo y longitud deben ser compatibles con el shader. Compartirlo como entrada
del siguiente programa o de `renderGPU` no hace readback. Leer y escribir el
mismo buffer con bindings separados se rechaza; utilizar salidas independientes
o ping-pong. Los arrays CPU de bloques WGSL se cargan al crearlos; actualizarlos
con `program.buffer("kernelInput").fill(data)`. Las estructuras `gpuStruct` sí se
actualizan automáticamente. El compilador WGSL informa de incompatibilidades
de tipos; el runtime comprueba dispositivo, usos y límites de recursos.

La prueba completa se genera en `WebGPUComputeTest/generated/web/Pipeline.html`,
usando `pipeline.html` como plantilla. Combina un shader
de archivo, una función TypeScript y un renderer, con estructuras explícitas e
inferidas. El cálculo y el renderizado permanecen en GPU; las lecturas que aparecen
en el ejemplo sirven únicamente para mostrar los resultados numéricos.

## La misma cadena en Node.js

```ts
import { create } from "webgpu";
import { readFile } from "node:fs/promises";
import { WebGPUMan } from "./webgpuMan.js";
import { ComputeRuntime } from "./ComputeRuntime.js";

const backend = create([]); // Mantenerlo vivo durante el uso del dispositivo.
const gpu = await WebGPUMan.create({ gpu: backend });
const runtime = new ComputeRuntime(gpu, path => readFile(path, "utf8"));
const parameters = { scale: 2 };
const settings = await runtime.uniforms(() => parameters);
const step = await runtime.fromWGSL({ file: "./wgsl/scale.wgsl" }, {
    input: [1, 2, 3], uniforms: { settings },
});
await step.run();
console.log(await step.output.read());
await runtime.dispose();
gpu.dispose();
```

El paquete `webgpu` se importa sólo en la aplicación Node. El renderer también
puede ejecutarse allí si se indica una textura como `draw.target`.

## Programas matemáticos y llamadas cortas

```ts
let factor = 2
let factor2 = randomInt(1, 22)
let time = 0
let samples = [3, 5, 7]

program scaled {
    create wgsl (factor:f32, x:f32[]) => {
        factor ** 3 + Math.sin(x[i] * factor + time)
    }
}

uniforms {factor, time}
use scaled
scaledValues = compute [factor=factor2] samples

newValues = calculate [factor, [3,5,7], "square"] (a, x:f32[], is=("square",)) => IF is x[i] ** 2 + a ELSE x[i] - a
```

La firma nombra parámetros en vez de bindings. El primer parámetro array recibe
los datos de `compute`; los escalares toman la variable del mismo nombre si existe.
`[factor=factor2]` cambia esa entrada sólo para la invocación, sin modificar `factor`.
`uniforms` es opcional: permite seleccionar/renombrar defaults con el mismo formato
`nombre` o `nombre=expresión`. La selección de defaults más reciente sustituye la
anterior; el resto de variables libres sigue tomándose del ámbito generado.

`i` es implícito y representa la posición de cada elemento. Puede escribirse
explícitamente como `i:int` o `index:int`; no se pasa desde `calculate`.
`**` conserva el significado de potencia de TypeScript. `^` no se reinterpreta
como potencia; XOR todavía no está soportado por el compilador de cálculo.
Una expresión final dentro de `{ ... }` se convierte en retorno. Para lógica
más larga se pueden escribir `return`, `if`, `for` y `while` como antes.
`IF condiciónNombre expresión ELSE expresión` es una abreviatura de la ternaria;
las condiciones más complejas utilizan `condición ? valor : valor` o `if` normal.

Los argumentos de `calculate` se corresponden con la firma en orden. La forma
`is=("square",)` produce true para ese texto y false para otros. La forma
`is=("square":0,"circle":7,1)` produce 0, 7 o el fallback 1. Los strings se
codifican en CPU; el shader recibe un valor numérico/booleano, nunca un string.
Los defaults escalares también pueden escribirse `a:f32=2`.

El texto opcional `program scaled "origen" { ... }` es una etiqueta de diagnóstico
cuando contiene `create wgsl`: no escribe ni lee un archivo. Para cargar WGSL
existente sigue disponible `compute { file: "..." ... }`.

Esta capa reutiliza el output correspondiente al nombre de destino. Repetir
`scaledValues = compute ...` actualiza el mismo buffer; usar otro destino permite
retener otro resultado. Cambiar la longitud/tipo requiere un reset explícito,
no una realocación oculta que invalide los buffers de programas posteriores.
Los kernels producen f32 y utilizan índices numéricos f32; esta capa limita
la longitud a `2**24` elementos para que el índice siga siendo exacto. Para
tipos de cálculo distintos o tamaños mayores se utiliza WGSL explícito.

## Helpers TypeScript implementados

| Helper | Responsabilidad | Uso |
|---|---|---|
| `GPUKernel` | Programa matemático con defaults y argumentos nombrados | `program.compute(samples, {factor: 3})` |
| `GPUCalculation` | Una salida estable y una ejecución serializada | `program.calculation("resultado").run({x: samples})` |
| `EnumParameter` | Conversión de opciones de texto a valores GPU | `new EnumParameter({square: true}, false).encode(mode)` |
| `GPUFlow` | Etapas nombradas de una cadena de cálculo/dibujo | `.step("Escalar", callback).step("Dibujar", callback).run()` |
| `GPUResults` | Lectura explícita y presentación de resultados | `GPUResults.show("results", {values: buffer})` |
| `LiveControls` | Cola de cambios, estado ocupado y mensajes de error | `controls.number("factor", async value => ...)` |
| `randomInt` | Entero CPU entre dos extremos incluidos | `randomInt(1, 22)`; admite RNG inyectado |
| `clamp`, `mix` | Funciones escalares equivalentes en CPU y WGSL | `clamp(x, 0, 1)`, `mix(a, b, t)` |

No es necesario usar el DSL para esta capa:

```ts
// Compilar en Node; el descriptor resultante se puede enviar al navegador.
const definition = new MathKernelCompiler(ts).compile("(factor:f32, x:f32[]) => x[i] * factor");
const program = runtime.kernel("scale", definition, () => ({ factor }));
const values = await program.compute(samples);
factor = 3;
await program.compute(samples); // Mismo buffer, parámetros actuales.
await GPUResults.show("results", { values });
```

En TypeScript los slots se eligen mediante el tercer argumento de `compute` o
el segundo de `calculate`. El slot por defecto es `default`; la sintaxis DSL usa
el nombre de destino. Para actualizar un resultado creado por el DSL desde TS:
`scaled.compute(samples, {}, "scaledValues")`. Para liberar/recrear ese slot:
`scaled.reset("scaledValues")`. Los outputs pertenecen al kernel; no liberar
sus buffers individualmente mientras el kernel esté en uso.

`GPUFlow` no introduce un batch GPU automáticamente: conserva el orden de
submisión y no realiza readback. `GPUResults` sí hace readback explícitamente
para depuración. `LiveControls.dispose()` elimina listeners; el runtime libera
los cálculos al cerrarse. El RNG actual no es un generador GPU ni promete semillas
reproducibles si no se inyecta una fuente reproducible.

## Siguientes abstracciones propuestas

Estas no están implementadas todavía; separan necesidades con nombres concretos:

- `GPUMap` y `GPUStencil`: distinguir operaciones independientes de vecindades.
- `GPUReduction`: suma, media, mínimos y máximos sin leer el array completo.
- `GPUScan`: acumulaciones/prefijos para algoritmos que no son element-wise.
- `GPUDataset` y `GPUShape`: columnas, dimensiones, stride y etiquetas de datos.
- `GPUWindow`: lag temporal, vecinos y condiciones de contorno.
- `GPUFunctionLibrary`: composición y reutilización de funciones matemáticas.
- `GPURandom`: semillas y distribuciones reproducibles generadas en GPU.
- `GPUExecutionPlan`: partición por límites y estimación de memoria/pasadas.
- `GPUPlot`: representación directa de buffers sin configurar shaders de dibujo.

La extensión incorpora completados iniciales y colores para estas construcciones
implementadas. La visualización del índice implícito, las firmas de kernels y
la navegación completa a sus implementaciones siguen pendientes.
