# WGSL embebido y transformaciones locales

El parser reconoce shaders sin confundir sus llaves, comentarios o directivas con el DSL:

```ts
bars_wgsl = wgsl """
@fragment fn fragmentMain() -> @location(0) vec4<f32> {
    return vec4<f32>(0.1, 0.8, 0.5, 1.0);
}
"""

renderGPU bars {
    file: bars_wgsl
    canvas: canvas
}
```

También se admite `wgsl` seguido de una plantilla con backticks, o un literal con backticks/triples directamente en `file:` o `wgsl:`. Un valor `WGSLSource` no es una ruta y no provoca `fetch`. Las interpolaciones `${...}` se rechazan: los valores variables se pasan mediante uniforms/buffers. Los errores estructurales de WGSL mostrados por la extensión no sustituyen a la validación del compilador GPU.

## Backprop y Postprop

Desde el menú contextual de un `.shaderdsl.ts`, **Backprop** baja un nivel de abstracción y **Postprop** sube. Ambos modifican el documento actual, no el archivo generado ni una pestaña auxiliar.

| Nivel | Representación |
| --- | --- |
| 3 | Invocación breve de un prefab y sus opciones |
| 2 | Función numérica o configuración de render explícita |
| 1 | Cuerpo WGSL, recursos y uniforms |
| 0 | WGSL completo, bindings y configuración explícitos |
| -1 | TypeScript que emite el parser para la operación elegida |

Con un cursor se elige la operación ejecutable que lo contiene. En opciones de un `compute`, `renderGPU` o draw se elige el bloque propietario completo. Dentro de un evento/step se pueden transformar instrucciones individuales. Con una selección se transforman las operaciones completas incluidas; con varios cursores/selecciones, cada unidad se resuelve independientemente sobre el texto original. Los cursores repetidos sobre una unidad se deduplican. Las selecciones incompatibles se rechazan sin aplicar cambios parciales. Todo el lote se deshace con un solo Undo.

El nivel -1 utiliza el parser del proyecto, con sus registros e imports, sin escribir archivos generados. Se aplica a operaciones DSL ejecutables aunque no sean prefabs. Una directiva que sólo afecta a la compilación y no produce TypeScript no tiene expansión ejecutable: se indica el motivo sin alterar el código.

```ts
typescript {
    // Metadatos plegables de la operación original.
    console.log(factor);
}
```

Los metadatos reales se guardan en un comentario versionado, no en estado temporal de la extensión. El TypeScript visible es lo que se ejecuta, incluso si se edita; los metadatos no reemplazan su ejecución. Postprop restaura exactamente la operación original si no cambió. Para ciertas modificaciones de literales/identificadores se prueba la equivalencia recompilando ambos documentos; si no puede demostrarse, se conserva el código y se avisa. No se inventa un prefab a partir de TypeScript arbitrario.

## Herramientas y composición

Las herramientas iniciales son `scale`, `map`, `combine` y `render-bars`. Se componen en `normalize` (con límites conocidos, sin reducción de mínimos/máximos) y `signal-viewer` (normalización y dibujo compartiendo el buffer GPU).

```ts
prefab scale(samples, gain) -> scaled { offset: 0.5 }


prefab render-bars(scaled, canvas) -> bars
```

Seleccionar ambas instrucciones transforma dos unidades independientes sin perder el enlace `scaled`. Para transformar ambas fases como una sola unidad:

```ts
prefab signal-viewer(samples, canvas) -> viewed { min: -1 max: 1 }
```

También se admite forma de opciones con alias:

```ts
prefab multiply { data: samples multiplier: gain output: scaled }
```

Las opciones son expresiones sin efectos laterales; para llamadas, asignaciones o expresiones complejas, declara una variable antes. Se conservan las opciones y las ediciones compatibles al cambiar de nivel. Una modificación estructural no representable se rechaza. Para desvincular manualmente un prefab se eliminan ambos marcadores, conservando todo el código interior.

## Añadir niveles y familias

`dnti.prefabs.json` del proyecto extiende el catálogo. Cada familia puede tener cualquier cantidad de niveles numéricos no negativos, incluso discontinuos; el nivel -1 pertenece al mecanismo universal del parser.

```json
{
  "families": [{
    "family": "report",
    "positional": ["value"],
    "required": ["value"],
    "invocationLevel": 6,
    "levels": {
      "0": "log {{value}}",
      "2": "log {{value}}",
      "5": "prefab report({{value}})"
    }
  }]
}
```

`PrefabEngine.ts` gestiona el catálogo, opciones y snapshots; `SourceProjection.ts` proyecta selecciones a TypeScript verificable; `VerbatimTypeScript.ts` protege ese código del parseo DSL; `InlineWgsl.ts` protege los shaders. `package/prefab-tools.cjs` coordina selecciones y el parser; el worker ejecuta la compilación fuera del extension host y se cierra al terminar.

`dnti_shaderdsl tutorial 18` copia ejemplos ejecutables de todas las familias en los cinco niveles y un ejemplo de operaciones dependientes seleccionables por separado.
