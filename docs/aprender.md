# Aprender a programar con eterNova

Para quien nunca programó. En una hora vas a tener un programa tuyo, que anota tus gastos, los recuerda y saca la cuenta. Se arma de a poco: cada paso le agrega una cosa al anterior.

Un **programa** es una lista de instrucciones escritas en un archivo. La computadora las sigue en orden, de arriba hacia abajo. No se saltea ninguna, y tampoco adivina: si algo está mal escrito, lo dice y se detiene.

## Antes de empezar

Hacen falta tres cosas. Se instalan una sola vez.

1. **Node.js**, que es lo que hace andar a eterNova. Se baja de [nodejs.org](https://nodejs.org): elegí la versión que dice LTS y aceptá todo lo que te proponga.
2. **Un editor**, para escribir los programas. [VS Code](https://code.visualstudio.com) es gratis. También sirve el Bloc de notas, pero no Word, que le agrega al archivo cosas que no se ven.
3. **eterNova**, que se instala desde la terminal.

La **terminal** es una ventana donde se escriben órdenes en vez de hacer clic. En Windows se llama "Símbolo del sistema" y en Mac, "Terminal": buscala por ese nombre. Cuando esté abierta, escribí esto y apretá Enter:

```bash
npm install -g eternova
```

Si contesta que no lo encuentra, es que todavía no está publicado: se instala [desde la carpeta del proyecto](../README.md#empezar).

Ahora creá una carpeta para tus programas y abrí la terminal ahí:

- **En Windows,** entrá a la carpeta, hacé clic en la barra de arriba, donde dice la ubicación, escribí `cmd` y apretá Enter.
- **En Mac,** escribí `cd` y un espacio, arrastrá la carpeta a la terminal y apretá Enter.

## 1. Mostrar algo

Abrí el editor, escribí esta línea y guardá el archivo en tu carpeta con el nombre `gastos.nova`:

```nova
mostremos "Mis gastos"
```

En la terminal, pedile a eterNova que lo ejecute. **Ejecutar** un programa es hacer que la computadora siga sus instrucciones:

```bash
eternova gastos.nova
```

```terminal
Mis gastos
```

Ya hiciste un programa. `mostremos` es una **instrucción**: escribe algo en la pantalla. Lo que va entre comillas es un **texto**, y sale tal cual.

Desde acá siempre es igual: cambiás el archivo, lo guardás y lo ejecutás de nuevo. En la terminal, la flecha ↑ trae la última orden, así no hay que escribirla otra vez.

## 2. Equivocarse

Todos los que programan se equivocan muchas veces por día. Hacelo a propósito: sacá la comilla del final y ejecutalo.

```nova error N102
mostremos "Mis gastos
```

```terminal
Error N102 en gastos.nova, línea 1, columna 11

  1 | mostremos "Mis gastos
    |           ^^^^^^^^^^^

Problema: texto sin comillas de cierre
Solución: cerralo con " en la misma línea; para varias líneas está el bloque "texto:"
Más detalle: eternova explicar N102
```

Un **error** no rompe nada. Te dice en qué línea está, señala el lugar, explica el problema y propone una solución. Leelo siempre: casi siempre tiene razón. Volvé a poner la comilla y seguí.

## 3. Preguntar

Un programa que siempre hace lo mismo aburre. Que pregunte:

```nova respuestas: pan
mostremos "Mis gastos"

preguntemos "¿En qué gastaste?" y guardemos la respuesta en nombre
mostremos "Anotado: {nombre}"
```

```terminal
Mis gastos
¿En qué gastaste? pan
Anotado: pan
```

- `preguntemos` muestra una pregunta y espera a que escribas la respuesta.
- `y guardemos la respuesta en nombre` la guarda y le pone un nombre, para usarla después. Es como una etiqueta en una caja.
- Adentro de un texto, lo que está entre llaves se cambia por lo que hay en esa caja. Por eso dice "pan" y no "nombre".

## 4. Hacer cuentas

Falta saber cuánto. Con `como entero` al final, la pregunta solo acepta números. Un **entero** es un número sin coma: 3, 1500, -20.

```nova respuestas: pan | mil quinientos | 1500
mostremos "Mis gastos"

preguntemos "¿En qué gastaste?" y guardemos la respuesta en nombre
preguntemos "¿Cuántos pesos?" y guardemos la respuesta en pesos como entero
creemos un dato por_semana que vale pesos * 7
mostremos "Anotado: {nombre}, ${pesos}"
mostremos "Si es todos los días, son ${por_semana} por semana"
```

```terminal
Mis gastos
¿En qué gastaste? pan
¿Cuántos pesos? mil quinientos
Eso no es un número entero: escribilo solo con cifras, por ejemplo 1500.
¿Cuántos pesos? 1500
Anotado: pan, $1500
Si es todos los días, son $10500 por semana
```

`creemos un dato` hace una caja nueva, y `que vale` dice qué va adentro.

Se suma con `+`, se resta con `-`, se multiplica con `*` y se divide con `/`.

No hizo falta pensar qué pasa si alguien escribe "mil quinientos": la pregunta insiste hasta que la respuesta sirva.

## 5. Decidir

Con `si`, unas instrucciones se siguen solo cuando se cumple algo. Eso que se cumple o no es una **condición**:

```nova respuestas: zapatillas | 90000
mostremos "Mis gastos"

preguntemos "¿En qué gastaste?" y guardemos la respuesta en nombre
preguntemos "¿Cuántos pesos?" y guardemos la respuesta en pesos como entero

si pesos es mayor que 50000:
  mostremos "¡Epa! ${pesos} en {nombre} es mucho."
si no:
  mostremos "Anotado: {nombre}, ${pesos}"
```

```terminal
Mis gastos
¿En qué gastaste? zapatillas
¿Cuántos pesos? 90000
¡Epa! $90000 en zapatillas es mucho.
```

También están `es menor que`, `es igual a` y `es distinto de`. Si preferís los signos, valen igual: `>`, `<`, `==` y `!=`.

Las líneas de adentro empiezan con **dos espacios**, y así se sabe cuáles dependen de ese `si`. La línea de arriba termina con dos puntos. Es la única puntuación que hay que cuidar.

## 6. Repetir

Uno gasta más de una vez por día. `mientras` repite lo que tiene adentro. Con `verdadero` repite siempre, hasta que `cortemos` lo termina:

```nova respuestas: pan | 1500 | leche | 2200 | ↵
mostremos "Mis gastos. Para terminar, apretá Enter sin escribir nada."

creemos un dato total que empieza en 0
mientras verdadero:
  preguntemos "¿En qué gastaste?" y guardemos la respuesta en nombre
  si nombre está vacío:
    cortemos
  preguntemos "¿Cuántos pesos?" y guardemos la respuesta en pesos como entero
  sumemos pesos a total
  mostremos "Van ${total}"

mostremos "En total: ${total}"
```

```terminal
Mis gastos. Para terminar, apretá Enter sin escribir nada.
¿En qué gastaste? pan
¿Cuántos pesos? 1500
Van $1500
¿En qué gastaste? leche
¿Cuántos pesos? 2200
Van $3700
¿En qué gastaste?
En total: $3700
```

Hay dos clases de cajas. Lo que **vale** algo no cambia más. Lo que **empieza en** algo se puede cambiar después: `sumemos pesos a total` le suma, y `cambiemos total a 0` lo vuelve a cero.

Una respuesta **está vacía** cuando alguien aprieta Enter sin escribir nada.

## 7. Guardar una lista

El programa sabe el total, pero ya se olvidó de en qué gastaste. Para eso hay que guardar todos los gastos, y de cada uno, dos cosas: el nombre y los pesos.

```nova respuestas: pan | 1500 | leche | 2200 | ↵
armemos una estructura Gasto que tiene:
  un nombre (texto)
  unos pesos (entero)

creemos una lista de Gasto llamada gastos

mostremos "Mis gastos. Para terminar, apretá Enter sin escribir nada."
mientras verdadero:
  preguntemos "¿En qué gastaste?" y guardemos la respuesta en nombre
  si nombre está vacío:
    cortemos
  preguntemos "¿Cuántos pesos?" y guardemos la respuesta en pesos como entero
  agreguemos Gasto(nombre: nombre, pesos: pesos) a gastos

creemos un dato total que empieza en 0
para cada gasto de gastos:
  mostremos "- {gasto.nombre}: ${gasto.pesos}"
  sumemos gasto.pesos a total
mostremos "En total: ${total}"
```

```terminal
Mis gastos. Para terminar, apretá Enter sin escribir nada.
¿En qué gastaste? pan
¿Cuántos pesos? 1500
¿En qué gastaste? leche
¿Cuántos pesos? 2200
¿En qué gastaste?
- pan: $1500
- leche: $2200
En total: $3700
```

- Una **estructura** es un formulario: dice qué datos tiene un gasto. `Gasto(nombre: "pan", pesos: 1500)` es un formulario completo.
- Una **lista** guarda muchas cosas en orden. Recién creada está vacía, y `agreguemos ... a` pone algo al final.
- `para cada gasto de gastos` recorre la lista: hace lo de adentro una vez con cada uno. `gasto.pesos` son los pesos del que toca.

## 8. Que no se olvide

Ejecutalo dos veces: la segunda empieza de cero. Cuando un programa termina, sus cajas se vacían. Para que un dato quede de una vez para la otra, alcanza con decir en qué archivo guardarlo:

```nova respuestas: pan | 1500 | ↵
armemos una estructura Gasto que tiene:
  un nombre (texto)
  unos pesos (entero)

creemos una lista de Gasto llamada gastos, guardada en "gastos.json"

mostremos "Mis gastos. Para terminar, apretá Enter sin escribir nada."
mientras verdadero:
  preguntemos "¿En qué gastaste?" y guardemos la respuesta en nombre
  si nombre está vacío:
    cortemos
  preguntemos "¿Cuántos pesos?" y guardemos la respuesta en pesos como entero
  agreguemos Gasto(nombre: nombre, pesos: pesos) a gastos

creemos un dato total que empieza en 0
para cada gasto de gastos:
  mostremos "- {gasto.nombre}: ${gasto.pesos}"
  sumemos gasto.pesos a total
mostremos "En total: ${total}"
```

```terminal
Mis gastos. Para terminar, apretá Enter sin escribir nada.
¿En qué gastaste? pan
¿Cuántos pesos? 1500
¿En qué gastaste?
- pan: $1500
En total: $1500
```

En la carpeta apareció `gastos.json`. Abrilo con el editor:

```json archivo: gastos.json
[
  {
    "nombre": "pan",
    "pesos": 1500
  }
]
```

La próxima vez, el programa lo lee y sigue desde ahí. Para empezar de cero, borrá ese archivo.

## 9. Ponerles nombre a las partes

El programa ya es largo, y cuesta ver qué hace. Una **función**, que también se llama **acción**, es un grupo de instrucciones con un nombre. Se escribe una vez y se usa las veces que haga falta:

```nova respuestas: leche | 2200 | ↵
armemos una estructura Gasto que tiene:
  un nombre (texto)
  unos pesos (entero)

creemos una lista de Gasto llamada gastos, guardada en "gastos.json"

armemos una función sumar que recibe unas compras (lista de Gasto) y devuelve un entero:
  creemos un dato total que empieza en 0
  para cada gasto de compras:
    sumemos gasto.pesos a total
  devolver total

armemos una función anotar:
  mientras verdadero:
    preguntemos "¿En qué gastaste?" y guardemos la respuesta en nombre
    si nombre está vacío:
      devolver
    preguntemos "¿Cuántos pesos?" y guardemos la respuesta en pesos como entero
    agreguemos Gasto(nombre: nombre, pesos: pesos) a gastos

armemos una función mostrar_todo:
  para cada gasto de gastos:
    mostremos "- {gasto.nombre}: ${gasto.pesos}"
  mostremos "En total: ${sumar(gastos)}"

mostremos "Mis gastos. Para terminar, apretá Enter sin escribir nada."
anotar()
mostrar_todo()
```

```terminal
Mis gastos. Para terminar, apretá Enter sin escribir nada.
¿En qué gastaste? leche
¿Cuántos pesos? 2200
¿En qué gastaste?
- pan: $1500
- leche: $2200
En total: $3700
```

El final se lee como un resumen: anotar y mostrar todo.

- Lo que está adentro de una función se ejecuta recién cuando se la llama por su nombre, con paréntesis: `anotar()`.
- `sumar` necesita saber qué gastos sumar: los recibe entre paréntesis. Lo que recibe una función se llama **parámetro**.
- `devolver` termina la función. Si lleva algo al lado, ese es el resultado: por eso `sumar(gastos)` se puede usar como un número.

## 10. Comprobar que anda

Cada vez que cambies algo podrías romper otra cosa sin darte cuenta. Una **prueba** hace la comprobación por vos. Agregá esto al final del archivo:

```nova probar
armemos una estructura Gasto que tiene:
  un nombre (texto)
  unos pesos (entero)

creemos una lista de Gasto llamada gastos, guardada en "gastos.json"

armemos una función sumar que recibe unas compras (lista de Gasto) y devuelve un entero:
  creemos un dato total que empieza en 0
  para cada gasto de compras:
    sumemos gasto.pesos a total
  devolver total

armemos una función anotar:
  mientras verdadero:
    preguntemos "¿En qué gastaste?" y guardemos la respuesta en nombre
    si nombre está vacío:
      devolver
    preguntemos "¿Cuántos pesos?" y guardemos la respuesta en pesos como entero
    agreguemos Gasto(nombre: nombre, pesos: pesos) a gastos

armemos una función mostrar_todo:
  para cada gasto de gastos:
    mostremos "- {gasto.nombre}: ${gasto.pesos}"
  mostremos "En total: ${sumar(gastos)}"

mostremos "Mis gastos. Para terminar, apretá Enter sin escribir nada."
anotar()
mostrar_todo()

armemos una prueba "suma todos los gastos":
  comprobemos que sumar([]) == 0
  comprobemos que sumar([Gasto(nombre: "pan", pesos: 1500), Gasto(nombre: "leche", pesos: 2200)]) == 3700

armemos una prueba "guarda lo que le dicen" con respuestas ["pan", "1500", ""]:
  comprobemos que gastos == [Gasto(nombre: "pan", pesos: 1500)]
```

Las pruebas no se ejecutan con el programa. Tienen su propia orden:

```bash
eternova probar gastos.nova
```

```salida
gastos.nova
  ✓ suma todos los gastos
  ✓ guarda lo que le dicen

2 pruebas: 2 bien
```

Cada prueba trabaja con archivos de mentira, así que tus gastos de verdad no se tocan. Probá cambiar `sumemos gasto.pesos a total` por `restemos gasto.pesos de total` y ejecutalas de nuevo: van a decir qué esperaban y qué dio.

## 11. Dárselo a alguien

Para usar tu programa, otra persona tendría que instalar todo lo del principio. O le pasás un **ejecutable**: un solo archivo que funciona sin nada más. Hacerlo se llama **compilar**, y necesita [Rust](https://rustup.rs), que también se instala una sola vez. En Windows, el instalador va a ofrecerte las herramientas de C++ de Microsoft: decile que sí, porque hacen falta.

```bash
eternova compilar gastos.nova
```

En Windows queda `gastos.exe`, que se abre con doble clic. La ventana se cierra apenas el programa termina: para llegar a leer el total, agregá al final `preguntar("Enter para cerrar")`.

Un ejecutable sirve para el sistema en el que se hizo: uno de Windows no anda en Mac.

## Y ahora

Con esto ya podés hacer programas tuyos. Para practicar, agregale algo a este:

- Que avise si el total pasa los $100000.
- Que muestre cuál fue el gasto más grande.
- Que cada gasto recuerde de qué día es: buscá `hoy` en [Fechas](manual.md#21-fechas-azar-y-sistema).

Después:

- El **[manual](manual.md)** explica todo el lenguaje, con ejemplos. Sirve para leerlo de corrido y para buscar algo puntual.
- En **[examples](../examples)** hay seis programas más grandes, para leer y cambiar. El de [preguntas](../examples/preguntas) es un buen segundo paso.
- Si un error no se entiende, `eternova explicar N102` lo cuenta con más detalle y un ejemplo.
