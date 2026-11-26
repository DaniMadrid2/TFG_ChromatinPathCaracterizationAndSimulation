# HTML, controles y steps

```ts
html "./page.html"
<Pre/>
let factor = 2
let max_factor = 10
let values = [0, 0]

Slider "slider1" 0:0.1:{factor*3} vertical => factor
number1 = NumberSelect "number1" 0:{max_factor}

step refresh {
    values <= slider1, number1
    log factor
}

onInput slider1 { refresh() }
event number1 "change" { factor <= number1; refresh() }
<Pos>
```

La plantilla puede contener `<Slider1>` o `<Slider id="slider1"></Slider>`,
y `<NumberSelect id="number1"></NumberSelect>`. Cada control declarado necesita
exactamente un placeholder, que se convierte en un elemento HTML nativo.
El resto de estilos, contenido y scripts ajenos se conserva.

`parse` genera `generated/web/IDENTIFICADOR.html` e incluye el script generado.
`parseFiles` devuelve también `htmlFile`. La plantilla se resuelve respecto al
DSL principal. Un `<base>` apunta al directorio original de la plantilla para
conservar sus URLs relativas, incluidos los shaders. Servir la raíz del proyecto,
no sólo `generated/web`.

## Controles

- `Slider "id" min:max`: paso predeterminado `0.001`.
- `Slider "id" min:step:max vertical`: rango y orientación explícitos.
- `NumberSelect "id" min:step:max`: input numérico con incrementos.
- `Select "id" ["square", "circle"]`: también admite números u objetos
  `{label: "Cuadrado", value: "square"}`.
- `Checkbox "id" => enabled`: valor booleano.
- `TextInput "id" "texto inicial" => name`: texto.
- `Button "id" "Actualizar"`: comando con evento `click`.
- `Output "id" "resultado"`: salida modificable con `setValue`.

Sin asignación, el nombre del objeto es el ID (los guiones pasan a camelCase).
`control = Slider "slider1" ...` elige otro nombre sin cambiar el ID HTML.

`factor <= slider1` lee el último valor confirmado. `array <= slider1, slider2`
rellena el array en sitio; los arrays tipados deben mantener tamaño y admitir
los valores sin truncamientos. Es una lectura, no una suscripción permanente.
`=> factor` sí actualiza automáticamente la variable antes de su evento.
También admite campos como `=> appearance.maximum`.

## Eventos

```ts
onInput slider1 { factor <= slider1; log factor }
slider1.onInput = ()=>{factor <= slider1; log factor}
event slider1 "input" { factor <= slider1; log factor }
```

Las tres formas procesan el mismo cuerpo DSL asíncrono. Otro callback para el
mismo evento reemplaza el anterior. `event` acepta eventos DOM como `keydown`,
`blur` o eventos propios. `input`, `change` y `click` tienen los atajos
`onInput`, `onChange`, `onClick`. `event` es el evento recibido.

`step nombre { ... }` define una función reutilizable sin ejecutarla todavía.
Llamar `nombre()` desde el DSL añade el `await` automáticamente. Los eventos se
procesan en orden entre controles; cada step tiene una cola independiente para
que esperarlo desde un evento no cause un bloqueo mutuo.

## Actualización

```ts
slider1.range(0, 20, 0.1)
slider1.setValue(5)
number1.configure({min: 1, max: 100, step: 1})
modeSelect.choices(["square", "circle"])
await htmlUI.settled()
```

`setValue` emite `input`; `setValue(value, false)` cambia el estado y su variable
enlazada sin disparar un evento. `range` y `configure` no ejecutan callbacks:
normalizan el valor y actualizan su enlace. `{expresión}` se evalúa al crear el
control, no es un límite reactivo; actualizarlo con `range` o `configure`.

Los errores aparecen en un elemento con `data-dnti-errors`, o en consola si no
existe. `htmlUI.dispose()` elimina listeners. El módulo es independiente de
WebGPU/WebGL y funciona también con documentos de sólo HTML, variables y eventos.
