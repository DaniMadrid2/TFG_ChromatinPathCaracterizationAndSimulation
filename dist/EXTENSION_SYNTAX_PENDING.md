# Sintaxis pendiente para la extension VS Code

La extension `vs_tssnippets_ext` no se ha modificado en este cambio.
Su parser y sus ayudas de edicion deben reconocer:

- `drawPoints`, `drawLines`, `drawLineStrip`, `drawLineLoop`, `drawTriangles`,
  `drawTriangleStrip` y `drawTriangleFan`, sin distinguir mayusculas.
- Cabeceras `drawLineStrip {array}`, `drawLineStrip "aPos" {array}` y
  `drawLineStrip "aPos" {array} count`, antes de `-> [...] size [...]`.
- Sufijo de tipo opcional en esas cabeceras: `drawTriangleStrip {array}vec3`
  o `drawLines "aPos" {array}ivec2 count`.
- Bloques `attributes { ... }` dentro de cualquier bloque `draw`.
- Plantillas `nombre = attributes { ... }`, reutilizables dentro de un bloque
  `attributes` por su nombre.
- Entradas `"nombre" -> {array}tipo` y `{nombre}tipo`, donde `tipo` es
  `f`, `i`, `ui`, `vec2/3/4`, `ivec2/3/4`, `uvec2/3/4` o `mat2/3/4`.

El parser del paquete es la referencia semantica. La extension no debe asumir
seis vertices cuando se proporcionan atributos sin un count explicito.

La gramatica ya colorea `b` en `[w,h]b`, pero las ayudas semanticas de la
extension todavia deben distinguir `drawLineStrip {textura}vec2` (sampler y
`gl_VertexID`) de `{array}vec2` (atributo VAO), y reconocer `textura <= array`
y `array <= textura` como transferencias explicitas.

## Prueba WebGPU

- `compute [nombre] { ... }`: opciones `function`, o alternativamente `file` /
  `wgsl`; `input`, `output`, `reads`, `uniforms`, `size`, `workgroupSize`, `run`.
- `gpuStruct nombre { campo: tipoWGSL = expresion }` y
  `gpuStruct nombre from objeto`: el nombre representa un buffer de uniforms.
- `renderGPU [nombre] { file/wgsl, canvas, reads, uniforms, ... }`: renderizado
  WebGPU separado de los draw de WebGL2.
- Los paths WGSL necesitan navegacion y los campos estructurados ayudas de tipo.

La extension tiene colores y completados iniciales para estas construcciones;
la navegacion WGSL y el analisis semantico WebGPU siguen pendientes.

## Programas matematicos

- `program nombre ["etiqueta"] { create wgsl (parametros) => expresion }`.
- `destino = compute [parametro=otroValor] datos` con `use nombre` previo.
- `destino = calculate [argumentos] (firma) => expresion`.
- `i` implicito, `**` como potencia, `IF ... ELSE ...`, defaults y choices
  `is=("square",)` / `is=("square":0,"circle":7,1)`.
- Los completados iniciales no muestran `i` como parametro que haya que escribir.
  Falta mostrarlo visualmente, validar firmas y navegar a todos los helpers runtime.

## HTML y eventos

`html "plantilla.html"`, `step nombre { ... }`, `Slider`, `NumberSelect`,
`Select`, `Checkbox`, `Button`, `TextInput`, `Output`, enlaces `=> variable`,
lecturas `variable <= control1, control2`, `event`, `onInput/onChange/onClick`
y asignaciones `control.onInput = ()=>{ ... }`.

Hay colores y completados iniciales. Queda la navegacion a los tags de la
plantilla, la inferencia de tipos de los controles y el hover de sus metodos.

## WGSL embebido y niveles locales

Implementados: resaltado, fondo, ayudas léxicas/estructurales WGSL y Backprop/Postprop sobre el documento actual, con varias selecciones independientes. Nivel -1 de TypeScript generado y prefabs 0–3. Las reglas detalladas y límites están en `lib/Code/DSL/README.md`. La validación semántica completa del shader sigue a cargo de WebGPU.
