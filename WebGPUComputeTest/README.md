# Prueba de concepto: compute

Desde esta carpeta:

```sh
node ../dist/cli.cjs parse .
node ../dist/cli.cjs serve 3031 . --no-backup-server
```

Abrir `http://127.0.0.1:3031`. No se solicita un contexto WebGL ni hace falta un
canvas: el cálculo utiliza WebGPU y las lecturas de resultado son explícitas.

Resultados esperados, en orden:

```text
[5, 5, 25, 17]
[14, 8, 38, 26]
[17, 11, 41, 29]
```

La función TypeScript usa `scale`, `offset.x` y `weights` sin declararlos otra vez
en el compute. El parser los detecta; cada `run()` carga sus valores actuales.
El segundo programa del primer ejemplo utiliza una expresión en string y recibe el buffer del
primero sin lectura intermedia a CPU. Las lecturas de este ejemplo se hacen
únicamente para mostrar y verificar resultados.

## Cadena de cálculo y dibujo

Abrir `http://127.0.0.1:3031/generated/web/Pipeline.html`. Este segundo documento utiliza
`program`, `create wgsl`, las llamadas cortas `compute`, `gpuStruct` y `renderGPU`.
Los bloques `step`, eventos y controles HTML declaran la actualización. El factor
se puede cambiar en el campo numérico; las estructuras se actualizan sin
recompilar los programas y el dibujo lee directamente el buffer GPU final.

Resultados iniciales: `[3, 5, 7]`. Tras actualizar el factor a 3 y el offset a 1:
`[5, 8, 11]`. El renderer dibuja barras con esos valores; el máximo visual actual es 80.
Las lecturas a CPU se usan sólo para imprimir los números, no para dibujar.

## Alcance de la prueba frente a PLAN_TFG

- Puntos 1-5: biblioteca de recursos, pipelines, cálculo/dibujo, transferencias,
  consulta de límites y canvas conectado al mismo dispositivo.
- Puntos 6-8: objetos/clases con campos planos, tipos y disposición WGSL,
  declaración de estructuras desde el DSL. No incluye estructuras anidadas.
- Puntos 10-11: programas de cálculo y dibujo enlazados mediante buffers GPU.
- Punto 12: comprobaciones de dispositivo, uso, longitudes y errores de tipos
  del compilador WGSL; todavía no hay un sistema de tipos de cadenas en el DSL.
- Punto 13 y primera parte de 14-16: archivos WGSL y funciones numéricas
  traducidas desde TypeScript, con errores para operaciones no admitidas.
- Punto 26: ejecución nativa de la biblioteca y de esta cadena en Node mediante
  un dispositivo inyectado y un loader de archivos; no es todavía un comando CLI
  de ejecución Node de documentos DSL.

Pendientes: selección explícita de backend y habilitación de WebGL2 (punto 9),
estructuras más complejas, LaTeX, planificación por lotes y módulos matemáticos.
Esta lista describe cobertura de prueba, no marca como terminados los objetivos
de producción del plan.
