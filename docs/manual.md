# Manual de eterNova

Versión 1.2. Para aprender el lenguaje desde cero y para consultarlo después.

**Contenido:** [1. Primer programa](#1-primer-programa) · [2. Datos](#2-datos) · [3. Tipos](#3-tipos) · [4. Cuentas y textos](#4-cuentas-y-textos) · [5. Decidir](#5-decidir) · [6. Repetir](#6-repetir) · [7. Listas](#7-listas) · [8. Acciones](#8-acciones) · [9. Contratos](#9-contratos) · [10. Estructuras](#10-estructuras) · [11. Opciones](#11-opciones) · [12. Valores opcionales](#12-valores-opcionales) · [13. Diccionarios](#13-diccionarios) · [14. Fallas](#14-fallas) · [15. Acciones como valores](#15-acciones-como-valores) · [16. Tipos variables](#16-tipos-variables) · [17. Preguntar](#17-preguntar) · [18. Varios archivos](#18-varios-archivos) · [19. Pruebas](#19-pruebas) · [20. Guardar datos](#20-guardar-datos) · [21. Fechas, azar y sistema](#21-fechas-azar-y-sistema) · [22. Internet](#22-internet) · [23. Páginas HTML](#23-páginas-html) · [24. Servidor web](#24-servidor-web) · [25. Biblioteca](#25-biblioteca) · [26. Errores](#26-errores) · [27. Herramientas](#27-herramientas) · [28. Crear un ejecutable](#28-crear-un-ejecutable) · [29. Usarlo desde JavaScript](#29-usarlo-desde-javascript) · [30. Consulta rápida](#30-consulta-rápida) · [31. Lo que eterNova no hace](#31-lo-que-eternova-no-hace)

## 1. Primer programa

Hace falta [Node.js](https://nodejs.org) 22.12 o superior. Con eso, eterNova se instala una sola vez:

```bash
npm install -g eternova
```

También se puede instalar desde la carpeta del proyecto, con `npm install` y después `npm link`. En Windows, si PowerShell dice que la ejecución de scripts está deshabilitada, usá el "Símbolo del sistema".

Si nunca programaste, empezá por [Aprender a programar con eterNova](aprender.md), que va más despacio. Y si querés ver programas enteros, hay seis en [examples](../examples/LEEME.md).

Creá un archivo `hola.nova`:

```nova
# Esto es un comentario: el programa lo ignora
mostremos "Hola, mundo"
```

Y ejecutalo con `eternova hola.nova`:

```salida
Hola, mundo
```

Tres reglas para todo lo que sigue:

- Va una frase por línea, sin punto final ni punto y coma.
- Los bloques se marcan con `:` y dos espacios de indentación.
- Las tildes son opcionales en las palabras del lenguaje (`accion` vale), pero no en los nombres que elegís vos.

La primera línea puede ser `programa "Nombre"`. Es opcional y no cambia nada.

Las frases son siempre las mismas: "mostremos" anda, y "imprimamos" no. Si escribís una que no existe, el error te dice cuál es. Y cada una tiene una forma corta, para quien prefiere escribir menos: [están todas acá](#la-forma-corta).

Para no arrancar de cero, `eternova nuevo tienda` crea una carpeta con un programa que ya anda ([Herramientas](#27-herramientas)).

## 2. Datos

Un programa guarda valores y les pone un nombre. Lo que **empieza en** algo puede cambiar después. Lo que **vale** algo, vale siempre lo mismo.

```nova
creemos un dato edad que empieza en 25
creemos un dato mínima que vale 18 y no cambia

sumemos 1 a edad
mostremos edad
mostremos mínima
```

```salida
26
18
```

El "y no cambia" del final es opcional: sirve para que se note. `creemos` y `armemos` son lo mismo, y también se puede escribir `crear` o `armar`.

Para modificar un dato se escribe `cambiemos edad a 30`. Si es una cuenta, `sumemos 1 a edad` y `restemos 1 de edad`. Así, un nombre mal escrito da error en vez de crear otro dato sin avisar.

```nova error N304
creemos un dato mínima que vale 18 y no cambia
cambiemos mínima a 21
```

Usá "que vale" por defecto, y "que empieza en" solo cuando tenga que cambiar.

Un dato creado dentro de un bloque existe solo en ese bloque.

## 3. Tipos

Cada valor es de un tipo: un texto, un número, una lista. El tipo dice qué se puede hacer con él, y evita sumar una edad con un nombre.

| Tipo | Ejemplos |
|---|---|
| `texto` | `"Ana"`, `""` |
| `entero` | `25`, `-3` |
| `decimal` | `2.5`, `-0.1` |
| `booleano` | `verdadero`, `falso` |
| `lista de ...` | `[1, 2, 3]` |
| `diccionario de ... a ...` | `{"Ana": 30, "Leo": 25}` |
| `opcional ...` | un valor, o `nada` |
| [`html`](#23-páginas-html) | `html "<b>Hola</b>"` |
| Tus [estructuras](#10-estructuras) | `Persona(nombre: "Ana")` |
| Tus [opciones](#11-opciones) | `Pago.efectivo` |
| [`acción(...) devuelve ...`](#15-acciones-como-valores) | `con n: n * 2` |

Un entero sirve donde se espera un decimal. Al revés no, porque se perdería la parte decimal: se convierte con `redondear`.

```nova
creemos un dato altura (decimal) que empieza en 2
creemos un dato pisos que empieza en redondear(3.7)
mostremos altura
mostremos pisos
```

```salida
2
4
```

eterNova deduce el tipo del valor inicial. También podés escribirlo:

```nova
creemos un dato nombre que empieza en "Ana"
creemos un dato edad (entero) que empieza en 25
```

El tipo de un dato no cambia nunca, y se revisa **antes** de ejecutar:

```nova error N303
creemos un dato edad que empieza en 25
cambiemos edad a "veinticinco"
```

Un tipo común nunca está vacío. Si un valor puede faltar, hay que decirlo con [`opcional`](#12-valores-opcionales).

## 4. Cuentas y textos

Con los números se hacen cuentas. Con los textos se arman mensajes.

### Cuentas

```nova
mostremos 2 + 3 * 4
mostremos (2 + 3) * 4
mostremos 10 / 4
mostremos 7 % 3
```

```salida
14
20
2.5
1
```

Dividir siempre da un decimal, aunque los dos números sean enteros. Para la división entera está `cociente`, y `%` da el resto:

```nova
mostremos cociente(10, 4)
mostremos 10 % 4
```

```salida
2
2
```

Lo que se usa menos seguido está en la [biblioteca](#25-biblioteca), y se trae con `traigamos` al principio del archivo:

```nova
traigamos máximo, raíz, potencia y piso de "números"

mostremos máximo(7, 12)
mostremos raíz(81)
mostremos potencia(2, 10)
mostremos piso(2.7)
```

```salida
12
9
1024
2
```

`con_formato` escribe un número como se lee en español. El segundo valor dice cuántos decimales van:

```nova
traigamos con_formato de "números"

creemos un dato total que empieza en 1234567.5
mostremos "Total: ${con_formato(total, 2)}"
```

```salida
Total: $1.234.567,50
```

| Acción de `"números"` | Qué da |
|---|---|
| `máximo(a, b)`, `mínimo(a, b)` | El más grande y el más chico de los dos |
| `absoluto(n)` | El número sin su signo |
| `piso(n)`, `techo(n)` | El entero de abajo y el de arriba |
| `raíz(n)` | La raíz cuadrada |
| `potencia(base, exponente)` | La potencia. El exponente es entero |
| `con_formato(n, decimales)` | Un texto para mostrar, como `"1.234,50"` |
| `seno(n)`, `coseno(n)`, `tangente(n)`, `arcotangente(n)` | Para ángulos, en radianes. También está `pi` |
| `logaritmo(n)`, `exponencial(n)` | El logaritmo natural y su inversa |

Los enteros son exactos hasta 9007199254740991. Si una cuenta se pasa, da error en vez de redondear.

Los decimales son aproximados, como en casi todos los lenguajes. Para la plata conviene usar centavos enteros, y dividir recién al mostrar:

```nova
traigamos con_formato de "números"

creemos un dato precio que empieza en 150050
creemos un dato total que empieza en precio * 3
mostremos "${con_formato(total / 100, 2)}"
```

```salida
$4.501,50
```

### Textos

Las llaves meten cualquier valor dentro de un texto:

```nova
creemos un dato nombre que empieza en "Ana"
creemos un dato precio que empieza en 1500
mostremos "{nombre} paga {precio * 2}"
mostremos "Hola, " + nombre
mostremos largo(nombre)
```

```salida
Ana paga 3000
Hola, Ana
3
```

`+` une dos textos, pero no un texto con un número: para eso están las llaves.

Dentro de un texto, `\n` es un salto de línea, `\"` una comilla, `\\` una barra y `\{` una llave.

Con textos también se puede:

```nova
creemos un dato correo que empieza en recortar("  Ana@Mail.com ")
mostremos minúsculas(correo)
mostremos contiene(correo, "@")
mostremos empieza_con(correo, "Ana")
mostremos termina_con(correo, ".ar")

mostremos separar("pan,queso,té", ",")
mostremos unir(["pan", "queso"], " y ")
mostremos reemplazar("pan, queso", "pan", "té")
```

```salida
ana@mail.com
verdadero
verdadero
falso
["pan", "queso", "té"]
pan y queso
té, queso
```

En la biblioteca hay más:

```nova
traigamos mayúsculas, sin_tildes y completar de "textos"

mostremos mayúsculas("ñandú")
mostremos sin_tildes("Martín Núñez")
mostremos completar("7", 3, "0")
```

```salida
ÑANDÚ
Martin Nunez
007
```

| Acción de `"textos"` | Qué da |
|---|---|
| `mayúsculas(t)` | Todo en mayúsculas |
| `sin_tildes(t)` | Sin tildes ni eñes, para buscar |
| `completar(t, ancho, relleno)`, `completar_al_final(t, ancho, relleno)` | Agregan el relleno adelante, o al final, hasta llegar al ancho |
| `repetir_texto(t, veces)` | El texto varias veces |
| `renglones(t)` | Una [lista](#7-listas) con cada renglón |
| `código_de(letra)`, `letra_de(código)` | El número de una letra en Unicode, y al revés. La segunda [puede fallar](#14-fallas) |

Un texto de varias líneas va en un bloque `texto:`. Adentro, las comillas y las barras se escriben tal cual:

```nova
creemos un dato nombre que empieza en "Ana"
creemos un dato carta que vale texto:
  Hola, {nombre}:

  Te espera la "sala 5\6".
mostremos carta
```

```salida
Hola, Ana:

Te espera la "sala 5\6".
```

## 5. Decidir

`si` hace algo solo cuando se cumple una condición.

```nova
creemos un dato nota que empieza en 7

si nota es mayor o igual que 9:
  mostremos "Excelente"
si no si nota >= 6:
  mostremos "Aprobado"
si no:
  mostremos "A recuperar"
```

```salida
Aprobado
```

Cada comparación se puede escribir con palabras o con símbolos:

| Con palabras | Con símbolos |
|---|---|
| `es igual a` | `==` |
| `es distinto de` | `!=` |
| `es mayor que` | `>` |
| `es menor que` | `<` |
| `es mayor o igual que` | `>=` |
| `es menor o igual que` | `<=` |

Las condiciones se combinan con `y`, `o` y `no`:

```nova
creemos un dato edad que empieza en 20
creemos un dato entrada que empieza en verdadero

si edad >= 18 y entrada:
  mostremos "Pasá"
si no entrada:
  mostremos "Falta la entrada"
```

```salida
Pasá
```

`si no:` es la alternativa del `si` anterior. `si no entrada:` es un `si` nuevo, con la condición negada.

Los textos se comparan en el orden del diccionario: no cuentan las mayúsculas ni las tildes, y la `ñ` va después de la `n`. Para que dos textos sean iguales, en cambio, cuenta todo:

```nova
mostremos "árbol" < "azul"
mostremos "nube" < "ñandú"
mostremos "Ana" == "ana"
```

```salida
verdadero
verdadero
falso
```

Para elegir entre dos valores no hace falta un bloque. Se lee de corrido, y siempre lleva el `si no`:

```nova
creemos un dato edad que empieza en 20
creemos un dato precio que empieza en 5000 si edad >= 18 si no 2500
mostremos precio
mostremos "Entrada {"general" si edad >= 18 si no "reducida"}"
```

```salida
5000
Entrada general
```

## 6. Repetir

Un bucle hace lo mismo muchas veces sin escribirlo muchas veces.

Una cantidad de veces:

```nova
repitamos 3 veces:
  mostremos "eco"
```

```salida
eco
eco
eco
```

Mientras se cumpla una condición:

```nova
creemos un dato cuenta que empieza en 3
mientras cuenta > 0:
  mostremos cuenta
  restemos 1 de cuenta
```

```salida
3
2
1
```

Por cada elemento de una lista:

```nova
para cada fruta de ["pera", "uva"]:
  mostremos fruta
```

```salida
pera
uva
```

También recorre un texto, letra por letra: `para cada letra de "hola":`.

Con dos nombres, el primero es la posición, que empieza en 0:

```nova
para cada i, fruta de ["pera", "uva"]:
  mostremos "{i + 1}. {fruta}"
```

```salida
1. pera
2. uva
```

Para contar, `desde` y `hasta`. Los dos extremos están incluidos:

```nova
para cada i desde 1 hasta 3:
  mostremos "7 x {i} = {7 * i}"
```

```salida
7 x 1 = 7
7 x 2 = 14
7 x 3 = 21
```

`de a` cambia el paso. Con un paso negativo cuenta hacia atrás:

```nova
para cada hora desde 8 hasta 14 de a 3:
  mostremos "{hora}:00"

para cada n desde 3 hasta 1 de a -1:
  mostremos n
mostremos "¡Ya!"
```

```salida
8:00
11:00
14:00
3
2
1
¡Ya!
```

`cortemos` termina el bucle. `sigamos` saltea lo que falta de esta vuelta y pasa a la siguiente:

```nova
para cada número de [4, 0, 7, 99, 5]:
  si número == 0:
    sigamos
  si número == 99:
    cortemos
  mostremos número
```

```salida
4
7
```

Si hay un bucle adentro de otro, valen para el de más adentro. Con `cortemos` se puede escribir un bucle que decide en el medio cuándo termina:

```nova
creemos un dato n que empieza en 1
mientras verdadero:
  cambiemos n a n * 2
  si n > 100:
    cortemos
mostremos n
```

```salida
128
```

## 7. Listas

Una lista guarda varios valores en orden. Todos son del mismo tipo, y la primera posición es la **0**.

```nova
creemos un dato notas que empieza en [7, 4, 9]
agreguemos 10 a notas
cambiemos notas[1] a 5

mostremos notas
mostremos notas[0]
mostremos largo(notas)
mostremos contiene(notas, 9)
```

```salida
[7, 5, 9, 10]
7
4
verdadero
```

`quitemos` saca una posición y corre las siguientes:

```nova
creemos un dato fila que empieza en ["Ana", "Leo", "Zoe"]
quitemos fila[0]
mostremos fila
```

```salida
["Leo", "Zoe"]
```

Una lista vacía necesita el tipo, porque no hay de dónde deducirlo:

```nova
creemos una lista de textos llamada nombres
agreguemos "Ana" a nombres
mostremos nombres
```

```salida
["Ana"]
```

Las listas **se copian** al asignarlas. Cambiar la copia no toca la original:

```nova
creemos un dato original que empieza en [1, 2]
creemos un dato copia que empieza en original
agreguemos 3 a copia
mostremos original
mostremos copia
```

```salida
[1, 2]
[1, 2, 3]
```

Pedir una posición que no existe da error:

```nova error N404
creemos un dato notas que empieza en [7, 9]
mostremos notas[2]
```

Una lista larga se puede escribir en varias líneas. La coma del final es opcional:

```nova
creemos un dato compras que empieza en [
  "pan",
  "queso",  # del bueno
  "té",
]
mostremos largo(compras)
```

```salida
3
```

Vale para cualquier cosa entre paréntesis, corchetes o llaves: mientras haya uno sin cerrar, la instrucción sigue abajo, más adentro que donde empezó.

`+` hace una lista nueva con los elementos de las dos:

```nova
creemos un dato hábiles que empieza en ["lunes", "martes"]
creemos un dato todos que empieza en hábiles + ["sábado"]
mostremos todos
```

```salida
["lunes", "martes", "sábado"]
```

En la biblioteca están las cuentas más comunes:

```nova
traigamos ordenar, suma y tramo de "listas"

creemos un dato notas que empieza en [7, 4, 9, 6]
mostremos ordenar(notas)
mostremos suma(notas) / largo(notas)
mostremos tramo(notas, 0, 2)
mostremos notas
```

```salida
[4, 6, 7, 9]
6.5
[7, 4]
[7, 4, 9, 6]
```

**Ninguna cambia la lista que recibe:** devuelven una nueva. Para quedarte con el resultado se escribe `cambiemos notas a sin_repetir(notas)`.

Las que más se usan tienen su propia frase, y no hace falta traer nada:

```nova
armemos una estructura Producto que tiene:
  un nombre (texto)
  un precio (entero)

creemos un dato productos que empieza en [Producto(nombre: "Pan", precio: 900), Producto(nombre: "Queso", precio: 4000), Producto(nombre: "Sal", precio: 700)]

ordenemos productos por precio, de mayor a menor
armemos una lista baratos con cada p de productos que cumpla: p.precio < 1000
armemos una lista nombres con p.nombre por cada p de baratos

mostremos productos[0].nombre
mostremos nombres
```

```salida
Queso
["Pan", "Sal"]
```

Para una lista de números o de textos alcanza con `ordenemos notas`.

| Acción de `"listas"` | Qué da |
|---|---|
| `ordenar(lista)` | De menor a mayor. Sirve con números y textos |
| `invertir(lista)` | Al revés |
| `insertar(lista, posición, elemento)` | Con uno más en esa posición. Los que siguen se corren |
| `suma(lista)` | La suma |
| `sin_repetir(lista)` | Deja uno solo de cada uno |
| `tramo(lista, desde, hasta)` | Desde una posición hasta otra, sin incluir la última. También corta textos |
| `posición(lista, elemento)` | Dónde está, si está: es un [valor opcional](#12-valores-opcionales). También busca en textos |
| `mayor(lista)`, `menor(lista)` | Opcionales, porque la lista puede estar vacía |

## 8. Acciones

Una acción es un bloque con nombre, para usarlo todas las veces que haga falta. También se le dice función: es lo mismo, y se puede escribir de las dos formas. Dice qué recibe y qué devuelve:

```nova
armemos una función saludar que recibe un nombre (texto):
  mostremos "Hola, {nombre}"

armemos una función doble que recibe un n (entero) y devuelve un entero:
  devolver n * 2

saludar("Ana")
mostremos doble(21)
```

```salida
Hola, Ana
42
```

- Los parámetros llevan tipo y no se pueden cambiar.
- Si declara `devuelve`, tiene que devolver un valor en todos los caminos.
- Se definen fuera de cualquier bloque y se pueden usar antes de la línea que las define.
- Pueden leer y cambiar los datos creados en el nivel principal.
- Pueden llamarse a sí mismas:

```nova
armemos una función factorial que recibe un n (entero) y devuelve un entero:
  si n <= 1:
    devolver 1
  devolver n * factorial(n - 1)

mostremos factorial(5)
```

```salida
120
```

Un parámetro puede tener un valor por defecto. Quien llama lo puede omitir:

```nova
armemos una función saludar que recibe un nombre (texto) y un saludo (texto) que empieza en "Hola":
  mostremos "{saludo}, {nombre}"

saludar("Ana")
saludar("Leo", "Chau")
```

```salida
Hola, Ana
Chau, Leo
```

Van al final. El valor se escribe ahí mismo o en un dato fijo del nivel principal, como `un puerto (entero) que empieza en PUERTO`: no puede ser una cuenta ni algo que cambie.

**Con punto.** `precio.rebajar(10)` es otra forma de escribir `rebajar(precio, 10)`: lo que está a la izquierda es el primer valor. Vale para cualquier acción, tuya o del lenguaje:

```nova
armemos una función rebajar que recibe un precio (decimal) y un porcentaje (decimal) y devuelve un decimal:
  devolver precio - precio * porcentaje / 100

creemos un dato precio que empieza en 2000
mostremos rebajar(precio, 10)
mostremos precio.rebajar(10)
mostremos precio.rebajar(10).rebajar(50)
```

```salida
1800
1800
900
```

Sirve para leer varios pasos de corrido, en el orden en que pasan. Si no entran en una línea, se corta antes de cada punto:

```nova
creemos un dato limpio que vale "  Hola, Mundo  "
  .recortar()
  .minúsculas()
  .reemplazar(",", "")
mostremos limpio
```

```salida
hola mundo
```

## 9. Contratos

Un contrato escribe en el código lo que una acción espera y lo que promete.

```nova
armemos una función descontar que recibe un precio (decimal) y un porcentaje (decimal) y devuelve un decimal:
  requiere porcentaje >= 0 y porcentaje <= 100
  asegura resultado <= precio
  devolver precio - precio * porcentaje / 100

mostremos descontar(5000, 20)
```

```salida
4000
```

- `requiere` es lo que debe cumplir quien la llama. Si falla, el error señala **la llamada**.
- `asegura` es lo que promete la acción. Si falla, el error señala **la acción**. `resultado` es el valor devuelto.

Van al principio de la acción, antes de cualquier otra instrucción.

El error muestra los valores que recibió la acción, menos los textos que se llaman clave, contraseña, password, secreto o token.

```nova error N501
armemos una función mitad que recibe un n (entero) y devuelve un decimal:
  requiere n > 0
  devolver n / 2

mostremos mitad(-4)
```

Se comprueban al ejecutar, cada vez que se usa la acción. No demuestran que el programa sea correcto para todos los casos.

### Permisos

Una acción también puede decir qué usa del mundo de afuera: `archivos`, `internet` o `preguntas`. Con leer la primera línea alcanza para saber qué puede tocar, algo que viene bien cuando el código lo escribió otra persona, o una IA.

```nova respuestas: Ana
armemos una función saludar que usa preguntas:
  preguntemos "¿Cómo te llamás? " y guardemos la respuesta en nombre
  mostremos saludo(nombre)

armemos una función saludo que recibe un nombre (texto) y devuelve un texto y no usa nada:
  devolver "Hola, {nombre}"

saludar()
```

```salida
Hola, Ana
```

Si usa algo que no dijo, el programa no se ejecuta. También cuenta lo que usa a través de otras acciones:

```nova error N312
traigamos pedir de "internet"

armemos una función avisar que puede fallar:
  mostremos pedir("https://ejemplo.com").estado

armemos una función guardar que recibe un nombre (texto), puede fallar y usa archivos:
  escribamos nombre en el archivo "nombre.txt"
  avisar()
```

```terminal
Error N312 en principal.nova, línea 8, columna 3

  8 |   avisar()
    |   ^^^^^^^^

Problema: "guardar" dice que usa archivos, y acá usa internet a través de "avisar"
Solución: si está bien que lo use, decilo: usa archivos e internet; si no, sacá esta parte
Más detalle: eternova explicar N312
```

Es opcional: una acción que no dice nada no se controla. Van varios así: `usa archivos, internet y preguntas`. Cambiar un dato [guardado](#20-guardar-datos) es usar archivos. La pantalla, la hora y el azar no llevan permiso.

## 10. Estructuras

Una estructura agrupa datos relacionados:

```nova
armemos una estructura Persona que tiene:
  un nombre (texto)
  una edad (entero)

creemos un dato ana que empieza en Persona(nombre: "Ana", edad: 30)
cambiemos ana.edad a 31

mostremos ana.edad
mostremos ana
```

```salida
31
Persona(nombre: "Ana", edad: 31)
```

Un número puede decir entre qué valores está. Así, una edad imposible nunca llega a guardarse:

```nova error N313
armemos una estructura Persona que tiene:
  un nombre (texto)
  una edad (entero entre 0 y 120)

mostremos Persona(nombre: "Ana", edad: 200)
```

Si no tiene un máximo se escribe `un stock (entero desde 0)`. También sirve en un dato y en lo que recibe una acción. Lo que está escrito se controla antes de ejecutar. Lo que se calcula, al guardarlo: si se pasa, el programa se detiene ahí y dice cuánto daba. Para no llegar a eso se comprueba antes, con `si`:

```nova
armemos una estructura Producto que tiene:
  un nombre (texto)
  un stock (entero desde 0)

creemos un dato pan que empieza en Producto(nombre: "Pan", stock: 2)
creemos un dato pedidos que vale 3

si pedidos es mayor que pan.stock:
  mostremos "Quedan {pan.stock}"
si no:
  restemos pedidos de pan.stock
```

```salida
Quedan 2
```

Los datos que llegan en un [JSON](#json) también se controlan: `de_json` falla y dice qué campo está mal.

Al crearla se completan todos los campos, por nombre y en cualquier orden. Los que tienen un valor por defecto se pueden omitir:

```nova
armemos una estructura Producto que tiene:
  un nombre (texto)
  un precio (entero)
  un stock (entero) que empieza en 0
  unas etiquetas (lista de texto) que empieza en []

mostremos Producto(nombre: "Pan", precio: 900)
mostremos Producto(nombre: "Té", precio: 1200, stock: 8)
```

```salida
Producto(nombre: "Pan", precio: 900, stock: 0, etiquetas: [])
Producto(nombre: "Té", precio: 1200, stock: 8, etiquetas: [])
```

Se combinan con listas y con otras estructuras:

```nova
armemos una estructura Producto que tiene:
  un nombre (texto)
  un precio (entero)

armemos una estructura Pedido que tiene:
  un cliente (texto)
  unos productos (lista de Producto)

armemos una función total que recibe un pedido (Pedido) y devuelve un entero:
  creemos un dato suma que empieza en 0
  para cada p de pedido.productos:
    sumemos p.precio a suma
  devolver suma

creemos un dato pedido que empieza en Pedido(cliente: "Leo", productos: [])
agreguemos Producto(nombre: "Pan", precio: 900) a pedido.productos
agreguemos Producto(nombre: "Queso", precio: 4000) a pedido.productos
cambiemos pedido.productos[0].precio a 1000

mostremos "{pedido.cliente} debe {total(pedido)}"
```

```salida
Leo debe 5000
```

Igual que las listas, se copian al asignarlas. Dos estructuras son iguales (`==`) si todos sus campos lo son.

Un campo se puede llamar como quieras, incluso como una palabra del lenguaje. Un dato no: `y` ya quiere decir otra cosa.

```nova
armemos una estructura Punto que tiene:
  un x (decimal)
  un y (decimal)

creemos un dato p que empieza en Punto(x: 3, y: 4)
mostremos p.x + p.y
```

```salida
7
```

## 11. Opciones

Muchas veces un dato puede ser una de pocas cosas: un pedido está pendiente, pagado o cancelado. Si se guarda como texto, un día alguien escribe `"pagdo"` y nadie se entera. Un tipo con opciones tiene las posibilidades exactas:

```nova
armemos un tipo Estado que puede ser:
  pendiente
  pagado
  cancelado

creemos un dato estado que empieza en Estado.pendiente
cambiemos estado a Estado.pagado
mostremos estado
```

```salida
pagado
```

Escribir una que no existe da error antes de ejecutar:

```nova error N307
armemos un tipo Estado que puede ser:
  pendiente
  pagado
  cancelado

creemos un dato estado que empieza en Estado.pagdo
```

`según` dice qué hacer en cada caso:

```nova
armemos un tipo Luz que puede ser:
  roja
  amarilla
  verde

armemos una función consejo que recibe un luz (Luz) y devuelve un texto:
  según luz:
    caso roja, amarilla:
      devolver "Frená"
    caso verde:
      devolver "Seguí"

mostremos consejo(Luz.amarilla)
```

```salida
Frená
```

**Tienen que estar todas.** El día que agregues una opción, eterNova te marca cada `según` que se la olvidó:

```nova error N311
armemos un tipo Luz que puede ser:
  roja
  amarilla
  verde

según Luz.roja:
  caso roja:
    mostremos "Frená"
  caso verde:
    mostremos "Seguí"
```

Si para las demás da lo mismo, `si no:` al final las cubre. Y si en un caso no hay nada que hacer, se escribe `nada`: un bloque no puede quedar vacío.

Cada opción puede llevar sus propios datos, y en el `caso` se nombran los que hacen falta:

```nova
armemos un tipo Pago que puede ser:
  efectivo
  tarjeta(banco: texto, cuotas: entero = 1)
  transferencia(alias: texto)

armemos una función describir que recibe un pago (Pago) y devuelve un texto:
  según pago:
    caso efectivo:
      devolver "en efectivo"
    caso tarjeta(cuotas):
      devolver "en {cuotas} cuotas"
    caso transferencia(alias):
      devolver "por transferencia a {alias}"

mostremos describir(Pago.efectivo)
mostremos describir(Pago.tarjeta(banco: "Nación", cuotas: 3))
mostremos Pago.tarjeta(banco: "Nación")
```

```salida
en efectivo
en 3 cuotas
tarjeta(banco: "Nación", cuotas: 1)
```

Las cuotas existen solo adentro del caso `tarjeta`: no hay forma de pedírselas a un pago en efectivo. Si el nombre ya está usado, `caso tarjeta(cuotas: c):` las trae como `c`.

Para preguntar por una sola está `es`:

```nova
armemos un tipo Estado que puede ser:
  pendiente
  pagado(medio: texto)

armemos una estructura Pedido que tiene:
  un cliente (texto)
  un estado (Estado) que empieza en Estado.pendiente

creemos un dato pedido que empieza en Pedido(cliente: "Ana")
si pedido.estado es pendiente:
  mostremos "Falta pagar"

cambiemos pedido.estado a Estado.pagado(medio: "efectivo")
mostremos pedido
```

```salida
Falta pagar
Pedido(cliente: "Ana", estado: pagado(medio: "efectivo"))
```

`según` también sirve con textos y números. Ahí el `si no` es obligatorio, porque nunca se pueden nombrar todos:

```nova
armemos una función tipo_de_día que recibe un día (texto) y devuelve un texto:
  según día:
    caso "sábado", "domingo":
      devolver "descanso"
    si no:
      devolver "trabajo"

mostremos tipo_de_día("domingo")
mostremos tipo_de_día("lunes")
```

```salida
descanso
trabajo
```

Un `caso` es siempre un valor exacto, escrito ahí mismo o en un dato fijo: con `creemos un dato ENTER que vale 13`, sirve `caso ENTER:`. Para comparar, como `nota > 6`, está `si`.

## 12. Valores opcionales

A veces no hay un valor: una búsqueda sin resultado, un dato sin completar. Ese caso se escribe con `opcional`, y la ausencia es `nada`.

```nova
armemos una función buscar_edad que recibe un nombre (texto) y devuelve un opcional entero:
  si nombre == "Ana":
    devolver 30
  devolver nada

si hay edad = buscar_edad("Ana"):
  mostremos "Tiene {edad}"
si no:
  mostremos "No la encontré"

mostremos buscar_edad("Leo") si falta 0
```

```salida
Tiene 30
0
```

- `si hay edad = ...:` entra solo si hay valor, y adentro `edad` ya es un entero común.
- `si hay x:` hace lo mismo con un dato que ya existe.
- `... si falta 0` da un reemplazo.
- `hay x` es una condición, y se puede combinar con otras: `si hay x y x > 3:`.

**Lo que ya se comprobó no se comprueba de nuevo.** Si en el caso contrario la acción termina, de ahí en adelante el valor está. Así, lo que puede salir mal se resuelve primero, y el resto queda sin meterse cada vez más adentro:

```nova
armemos una función saludo que recibe unos nombres (diccionario de entero a texto) y un número (entero) y devuelve un texto:
  creemos un dato nombre que vale nombres[número]
  si no hay nombre:
    devolver "No hay nadie con el {número}"
  si largo(nombre) > 8:
    devolver "Hola"
  devolver "Hola, {nombre}"

creemos un dato socios que vale {1: "Ana", 2: "Maximiliano"}
mostremos saludo(socios, 1)
mostremos saludo(socios, 2)
mostremos saludo(socios, 3)
```

```salida
Hola, Ana
Hola
No hay nadie con el 3
```

Terminan `devolver`, `fallemos`, `salir` y, en un bucle, `cortemos` y `sigamos`. Un dato del nivel principal que cambia adentro de una acción no se da por comprobado, porque puede cambiar entre medio: se guarda antes en un dato fijo.

En la biblioteca, lo que puede no encontrar nada devuelve un opcional:

```nova
traigamos posición de "listas"

creemos un dato turnos que empieza en ["Ana", "Leo", "Zoe"]
si hay lugar = posición(turnos, "Leo"):
  mostremos "Tiene {lugar} adelante"
```

```salida
Tiene 1 adelante
```

No se puede usar un opcional sin comprobarlo. Es el error que en otros lenguajes aparece recién al ejecutar, como "undefined is not an object":

```nova error N310
creemos un dato edad (opcional entero) que empieza en nada
mostremos edad + 1
```

## 13. Diccionarios

Un diccionario guarda valores por clave. Las claves son textos o enteros.

```nova
creemos un dato edades que empieza en {"Ana": 30, "Leo": 25}
cambiemos edades["Zoe"] a 41
cambiemos edades["Ana"] a 31
quitemos edades["Leo"]

mostremos edades
mostremos largo(edades)
mostremos contiene(edades, "Leo")

para cada nombre, edad de edades:
  mostremos "{nombre}: {edad}"
```

```salida
{"Ana": 31, "Zoe": 41}
2
falso
Ana: 31
Zoe: 41
```

Leer una clave da un opcional, porque puede no estar:

```nova
creemos un diccionario de texto a entero llamado votos
para cada voto de ["rojo", "azul", "rojo"]:
  cambiemos votos[voto] a (votos[voto] si falta 0) + 1
mostremos votos
```

```salida
{"rojo": 2, "azul": 1}
```

- `cambiemos` agrega la clave si no existe. `quitemos` no hace nada si no está.
- Se recorren en el orden en que se agregaron las claves.
- Se copian al asignarlos, como las listas.
- `claves(d)` y `valores(d)`, de `"listas"`, dan una lista. Para recorrerlo en orden alfabético: `para cada clave de ordenar(claves(d)):`.

## 14. Fallas

Hay dos clases de problemas:

- **Un error del programa**, como dividir por cero o pedir una posición que no existe. Se corrige en el código. Corta la ejecución y no se puede atender.
- **Una falla esperable**, como un texto que no es un número. Se atiende.

Una acción que puede fallar lo dice al crearla, y avisa con `fallemos con`:

```nova
armemos una función extraer que recibe un saldo (entero) y un monto (entero) y devuelve un entero y puede fallar:
  si monto > saldo:
    fallemos con "Saldo insuficiente: tenés {saldo}"
  devolver saldo - monto

intentemos:
  mostremos extraer(1000, 300)
  mostremos extraer(1000, 5000)
si falla por un motivo:
  mostremos motivo
```

```salida
700
Saldo insuficiente: tenés 1000
```

Quien la usa tiene tres opciones, y está obligado a elegir una:

1. Un bloque `intentemos` con su `si falla por un motivo`. Si el motivo no importa, alcanza con `si falla`.
2. Un reemplazo: `extraer(1000, 5000) si falla 0`.
3. Decir que también puede fallar: la falla pasa a quien la llamó.

```nova
creemos un dato total que empieza en 0
para cada t de ["12", "ocho", "3"]:
  sumemos entero(t) si falla 0 a total
mostremos total
```

```salida
15
```

```nova error N309
mostremos entero("12")
```

Lo que se hizo antes de la falla queda hecho.

## 15. Acciones como valores

A veces hay que decirle a otra acción qué hacer con cada elemento: con cuáles quedarse, qué sacar de cada uno, por qué ordenar. Se le pasa una acción corta, que se escribe con `con`:

```nova
traigamos convertir de "listas"

armemos una estructura Persona que tiene:
  un nombre (texto)
  una edad (entero)

creemos un dato personas que vale [
  Persona(nombre: "Ana", edad: 30),
  Persona(nombre: "Leo", edad: 12),
  Persona(nombre: "Zoe", edad: 41),
]

armemos una lista mayores con cada p de personas que cumpla: p.edad >= 18
mostremos mayores.convertir(con p: p.nombre)
```

```salida
["Ana", "Zoe"]
```

`con p: p.edad >= 18` recibe cada persona, la llama `p`, y devuelve si es mayor. Después de los dos puntos va una sola cuenta, y el tipo de `p` se deduce solo.

| Acción de `"listas"` | Qué da |
|---|---|
| `filtrar(lista, cumple)` | Los que cumplen |
| `convertir(lista, f)` | Una lista con el resultado de cada uno |
| `buscar(lista, cumple)`, `buscar_posición(lista, cumple)` | El primero que cumple, o en qué posición está. Son [opcionales](#12-valores-opcionales) |
| `alguno(lista, cumple)`, `todos(lista, cumple)` | Si alguno cumple, y si cumplen todos |
| `contar(lista, cumple)` | Cuántos cumplen |
| `ordenar_por(lista, clave)` | De menor a mayor, según lo que devuelve la acción |
| `agrupar(lista, clave)` | Un [diccionario](#13-diccionarios) con una lista por cada clave |
| `acumular(lista, inicial, f)` | Un solo valor, que se va armando con cada elemento |

```nova
traigamos buscar, ordenar_por, agrupar y acumular de "listas"

armemos una estructura Producto que tiene:
  un nombre (texto)
  un rubro (texto)
  un precio (entero)

creemos un dato productos que vale [
  Producto(nombre: "Queso", rubro: "fiambres", precio: 4000),
  Producto(nombre: "Pan", rubro: "panadería", precio: 900),
  Producto(nombre: "Jamón", rubro: "fiambres", precio: 5200),
]

si hay caro = productos.buscar(con p: p.precio > 3000):
  mostremos "El primero caro es {caro.nombre}"

para cada p de productos.ordenar_por(con p: p.precio):
  mostremos "{p.nombre}: {p.precio}"

para cada rubro, lista de productos.agrupar(con p: p.rubro):
  mostremos "{rubro} tiene {largo(lista)}"

mostremos productos.acumular(0, con total, p: total + p.precio)
```

```salida
El primero caro es Queso
Pan: 900
Queso: 4000
Jamón: 5200
fiambres tiene 2
panadería tiene 1
10100
```

`acumular` empieza en 0 y en cada paso recibe lo que lleva y el elemento que sigue. Para ordenar de mayor a menor: `ordenar_por(con p: -p.precio)`.

**Una acción con nombre** también se puede pasar, sin paréntesis:

```nova
traigamos filtrar de "listas"

armemos una función es_par que recibe un n (entero) y devuelve un booleano:
  devolver n % 2 == 0

mostremos [1, 2, 3, 4].filtrar(es_par)
```

```salida
[2, 4]
```

Las que vienen con el lenguaje y las que pueden fallar no van solas, van adentro de una corta: `con t: largo(t)`, o `con t: entero(t) si falla 0`.

**Una acción tuya que recibe otra** tiene que decir qué forma tiene: qué recibe y qué devuelve.

```nova
armemos una función tabla que recibe unas filas (entero) y una cuenta (acción(entero) devuelve entero):
  para cada i desde 1 hasta filas:
    mostremos "{i} → {cuenta(i)}"

tabla(3, con n: n * n)
```

```salida
1 → 1
2 → 4
3 → 9
```

También se pueden guardar en un dato, en una lista o en el campo de una estructura. Si está en un campo, se llama con punto: `botón.al_tocar("hola")`.

Si no recibe nada, se escribe `con nada`:

```nova
armemos una función repetir_hasta que recibe un límite (entero) y un siguiente (acción() devuelve entero) y devuelve un entero:
  creemos un dato total que empieza en 0
  mientras total < límite:
    sumemos siguiente() a total
  devolver total

mostremos repetir_hasta(10, con nada: 4)
```

```salida
12
```

**Qué valor ve una acción corta.** De los datos locales se lleva una copia. Los del nivel principal los lee en el momento:

```nova
creemos un dato extra que empieza en 10

armemos una función sumador que recibe un base (entero) y devuelve una acción (entero) devuelve entero:
  devolver con n: n + base + extra

creemos un dato más_cinco que vale sumador(5)
mostremos más_cinco(1)
cambiemos extra a 0
mostremos más_cinco(1)
```

```salida
16
6
```

## 16. Tipos variables

Se puede usar el lenguaje mucho tiempo sin este capítulo. Sirve para escribir una acción que ande con cualquier tipo, como las de `"listas"`:

```nova
armemos una función último de A que recibe un xs (lista de A) y devuelve un opcional A:
  si largo(xs) == 0:
    devolver nada
  devolver xs[largo(xs) - 1]

mostremos último([4, 8]) si falta 0
mostremos último(["pan", "té"]) si falta "vacía"
```

```salida
8
té
```

`de A` quiere decir "para cualquier tipo, que acá se llama `A`". Al usarla se deduce: con una lista de enteros `A` es `entero`, y con una de textos, `texto`. Lo que devuelve sigue teniendo un tipo exacto.

Un valor de tipo `A` se puede guardar, pasar, devolver, mostrar y comparar con `==`. Nada más, porque puede ser cualquier cosa:

```nova error N303
armemos una función sumar de A que recibe un a (A) y un b (A) y devuelve un A:
  devolver a + b

mostremos sumar(1, 2)
```

Las estructuras y las opciones también pueden tenerlos. El tipo completo se escribe `Página de texto`:

```nova
armemos una estructura Página de A que tiene:
  unos elementos (lista de A)
  un total (entero)

armemos una función resumen de A que recibe un p (Página de A) y devuelve un texto:
  devolver "{largo(p.elementos)} de {p.total}"

creemos un dato nombres (Página de texto) que vale Página(elementos: ["Ana", "Leo"], total: 40)
mostremos resumen(nombres)
```

```salida
2 de 40
```

Con dos tipos se escribe `de A a B`, como en `diccionario de texto a entero`:

```nova
armemos un tipo Resultado de A a B que puede ser:
  bien(valor: A)
  mal(motivo: B)

armemos una función dividir que recibe un a (entero) y un b (entero) y devuelve un Resultado de decimal a texto:
  si b == 0:
    devolver Resultado.mal(motivo: "no se divide por cero")
  devolver Resultado.bien(valor: a / b)

según dividir(7, 2):
  caso bien(valor):
    mostremos valor
  caso mal(motivo):
    mostremos motivo
```

```salida
3.5
```

## 17. Preguntar

El programa muestra una pregunta y espera a que alguien escriba la respuesta.

| Acción | Qué hace |
|---|---|
| `preguntar("¿Nombre?")` | Espera una respuesta y la devuelve como texto |
| `preguntar_entero("¿Edad?")` | Insiste hasta recibir un entero |
| `preguntar_decimal("¿Precio?")` | Insiste hasta recibir un número |
| `entero("8")`, `decimal("3,5")` | Convierten un texto. Pueden fallar: [hay que atenderlo](#14-fallas) |
| `es_entero("hola")`, `es_decimal("3,5")` | Dicen si un texto se puede convertir |

```nova respuestas: Ana | 30
preguntemos "¿Cómo te llamás?" y guardemos la respuesta en nombre
preguntemos "¿Cuántos años tenés?" y guardemos la respuesta en edad como entero
mostremos "{nombre}, el año que viene cumplís {edad + 1}"
```

```salida
Ana, el año que viene cumplís 31
```

En los decimales vale la coma o el punto decimal. `1.500` se rechaza, porque puede leerse como mil quinientos o como uno y medio.

## 18. Varios archivos

Un programa se puede repartir en varios archivos. Este es `precios.nova`:

```nova archivo: precios.nova
creemos un dato iva que vale 21 y no cambia

armemos una función con_iva que recibe un precio (entero) y devuelve un decimal:
  devolver precio + precio * iva / 100
```

Otro archivo de la misma carpeta toma lo que necesita con `traigamos`:

```nova
traigamos con_iva y iva de "precios.nova"

mostremos "IVA: {iva}%"
mostremos con_iva(1000)
```

```salida
IVA: 21%
1210
```

- Los `traigamos` van al principio del archivo.
- La ubicación se cuenta desde el archivo que la escribe: `"partes/precios.nova"`, `"../precios.nova"`.
- Se pueden traer acciones, estructuras y datos.
- Un dato de otro archivo se lee, pero no se cambia. Si hace falta cambiarlo, lo hace una acción de su archivo.
- Cada archivo se ejecuta una sola vez, antes que los que lo usan.
- Dos archivos pueden repetir nombres sin chocar.
- Dos archivos no se pueden usar entre sí. Lo que comparten va en un tercero.

Un nombre que empieza con `_` es privado: solo se usa en su archivo. Sirve para que nadie toque desde afuera lo que hay que cambiar con cuidado:

```nova archivo: caja.nova
creemos un dato _saldo que empieza en 100

armemos una función saldo que devuelve un entero:
  devolver _saldo

armemos una función sacar que recibe un monto (entero):
  requiere monto <= _saldo
  restemos monto de _saldo
```

```nova
traigamos saldo y sacar de "caja.nova"

sacar(30)
mostremos saldo()
```

```salida
70
```

```nova error N301
traigamos _saldo de "caja.nova"
```

## 19. Pruebas

Una prueba comprueba que el programa haga lo que tiene que hacer. Se escribe una vez, y desde ahí avisa si un cambio rompió algo:

```nova probar
armemos una función dividir que recibe un a (entero) y un b (entero) y devuelve un decimal y puede fallar:
  si b == 0:
    fallemos con "no se puede dividir por cero"
  devolver a / b

armemos una prueba "divide":
  comprobemos que dividir(10, 4) == 2.5

armemos una prueba "no divide por cero":
  comprobemos que falla dividir(1, 0)

armemos una prueba "esta está mal a propósito":
  comprobemos que dividir(10, 2) == 4
```

`eternova probar principal.nova` las ejecuta y muestra:

```salida
principal.nova
  ✓ divide
  ✓ no divide por cero
  ✗ esta está mal a propósito

Error N503 en principal.nova, línea 13, columna 19

  13 |   comprobemos que dividir(10, 2) == 4
     |                   ^^^^^^^^^^^^^^^^^^^

Problema: no se cumple: dividir(10, 2) == 4
Solución: a la izquierda dio 5 y a la derecha 4
Más detalle: eternova explicar N503

3 pruebas: 2 bien, 1 mal
```

- `comprobemos que` lleva una condición. `comprobemos que falla` se cumple si lo que sigue falla.
- Con el motivo al final, tiene que fallar por eso y no por otra cosa: `comprobemos que falla dividir(1, 0) con "no se puede dividir por cero"`.
- Para comparar con un texto de varias líneas va un bloque: `comprobemos que carta("Ana") == texto:`.
- Adentro de una prueba puede ir cualquier instrucción. Si algo falla y nadie lo atiende, la prueba sale mal.
- Al ejecutar o compilar el programa, las pruebas no se ejecutan: pueden quedar en el mismo archivo.
- `eternova probar`, sin nada, ejecuta las de todos los archivos de la carpeta.

**Cada prueba empieza de cero y no toca nada de verdad.** El programa se vuelve a ejecutar para cada una. Los archivos son de mentira y empiezan vacíos, `esperar` no espera (solo adelanta el reloj), internet no contesta y no hay nadie para responder preguntas: si el programa hace una, llega hasta ahí y sigue la prueba. Además da lo mismo en cualquier computadora: lo que sale al azar es siempre igual, y no hay diferencia horaria.

### Probar un programa que pregunta

Con `con respuestas` se le da lo que va a contestar la persona, y `pantalla()` dice todo lo que se vio:

```nova probar
traigamos pantalla de "pruebas"

creemos un dato total (entero) que empieza en 0, guardado en "total.json"

mientras verdadero:
  preguntemos "¿Cuánto sumo? (0 para terminar)" y guardemos la respuesta en n como entero
  si n == 0:
    cortemos
  sumemos n a total
mostremos "Van {total}"

armemos una prueba "suma lo que le dicen" con respuestas ["3", "cuatro", "4", "0"]:
  comprobemos que total == 7
  comprobemos que contiene(pantalla(), "Eso no es un número entero")

armemos una prueba "sigue desde lo que había" con archivos {"total.json": "10"}, respuestas ["5", "0"]:
  comprobemos que pantalla() == texto:
    ¿Cuánto sumo? (0 para terminar) 5
    ¿Cuánto sumo? (0 para terminar) 0
    Van 15
```

```salida
principal.nova
  ✓ suma lo que le dicen
  ✓ sigue desde lo que había

2 pruebas: 2 bien
```

| Con | Qué le da a la prueba |
|---|---|
| `respuestas ["Ana", "30"]` | Lo que contesta a cada pregunta. Las que sobran le quedan a la prueba |
| `archivos {"notas.txt": "hola"}` | Los archivos que ya están |
| `argumentos ["--todo"]` | Lo que se escribe después del nombre del programa |
| `entorno {"CLAVE": "abc"}` | Las [variables de entorno](#21-fechas-azar-y-sistema) |
| `internet {"https://api.com/hora": "12:30"}` | Qué contesta cada dirección. Alcanza con la parte de antes del `?`. Para un error: `"HTTP/1.1 503 En reparación"` |
| `momento "2026-12-27 15:30"` | Qué día y qué hora es cuando empieza. Así, una prueba de algo que vence da lo mismo hoy que el año que viene |

Van en cualquier orden, separados con coma. Los valores se escriben ahí mismo o en un dato fijo, porque el programa todavía no empezó. Para algo largo, como lo que contesta una web, conviene un dato fijo con un bloque `texto:`.

### Probar una web

`visitar` le hace un pedido al programa, sin abrir el navegador:

```nova probar
traigamos visitar de "pruebas"
traigamos redirigir de "web"

creemos un dato nombres que empieza en ["Leo"]

cuando alguien entre a "/":
  respondamos con la página "<p>{unir(nombres, ", ")}</p>"

cuando alguien mande un formulario a "/anotar" con pedido:
  agreguemos (pedido.formulario["nombre"] si falta "?") a nombres
  respondamos con redirigir("/")

escuchemos en el puerto 3000

armemos una prueba "anota un nombre":
  comprobemos que visitar("POST /anotar", {"nombre": "Ana"}).estado == 303
  comprobemos que visitar("GET /").cuerpo == "<p>Leo, Ana</p>"

armemos una prueba "lo que no existe da 404":
  comprobemos que visitar("GET /otra").estado == 404
```

```salida
principal.nova
  ✓ anota un nombre
  ✓ lo que no existe da 404

2 pruebas: 2 bien
```

Después de la ruta van, en este orden y si hacen falta, el formulario, las cookies, las cabeceras y el cuerpo. Para mandar un JSON: `visitar("POST /productos", {}, {}, {}, a_json(nuevo))`. Al final pueden ir archivos, que la prueba crea antes con `escribir_archivo`: `{"foto": "gato.txt"}`. Devuelve la misma `Respuesta` que recibiría el navegador, con sus cookies. No se recuerdan de una visita a la otra: hay que pasarlas.

## 20. Guardar datos

Un programa se olvida de todo al terminar. Para que un dato recuerde su valor hasta la próxima vez se le agrega dónde queda guardado:

```nova
creemos un dato visitas (entero) que empieza en 0, guardado en "visitas.json"

sumemos 1 a visitas
mostremos "Visita número {visitas}"
```

```salida
Visita número 1
```

Si lo ejecutás de nuevo muestra `Visita número 2`. El `0` vale solo la primera vez, cuando el archivo todavía no existe.

Sirve también con listas, diccionarios, estructuras y opciones:

```nova
armemos una estructura Tarea que tiene:
  un nombre (texto)
  una hecha (booleano) que empieza en falso

creemos una lista de Tarea llamada tareas, guardada en "tareas.json"

agreguemos Tarea(nombre: "Comprar pan") a tareas
cambiemos tareas[0].hecha a verdadero
```

El archivo queda en la carpeta donde ejecutaste el programa, y se puede leer y corregir a mano:

```json
[
  {
    "nombre": "Comprar pan",
    "hecha": true
  }
]
```

- **Cuándo guarda:** solo, si algo cambió. Después de cada instrucción del nivel principal, antes de cada pregunta, al terminar cada pedido de una web y al final.
- **Si un pedido de una web termina en error,** lo que ese pedido había cambiado vuelve atrás.
- **Si se corta la luz,** queda el archivo anterior o el nuevo, nunca uno a medias.
- **Si le agregás un campo a una estructura,** ponele un valor por defecto: lo que ya estaba guardado lo toma. Si no, el programa no arranca y dice qué falta.
- **Hasta dónde alcanza:** el archivo se escribe entero cada vez. Anda bien con miles de elementos, no con millones.
- **Un solo programa a la vez** puede usar el mismo archivo.
- Va en el nivel principal, con algo que puede cambiar y con el tipo escrito.

### Archivos

Para leer o escribir cualquier archivo de texto está la parte `"archivos"` de la biblioteca. Un archivo puede no estar o no dejarse leer, así que hay que [atenderlo](#14-fallas):

```nova
traigamos agregar_a_archivo y leer_archivo de "archivos"
traigamos renglones de "textos"

intentemos:
  escribamos "pan\n" en el archivo "compras.txt"
  agregar_a_archivo("compras.txt", "queso\n")
  para cada compra de renglones(leer_archivo("compras.txt")):
    mostremos "- {compra}"
si falla por un motivo:
  mostremos motivo

mostremos leer_archivo("ayer.txt") si falla "Ayer no compré nada"
```

```salida
- pan
- queso
Ayer no compré nada
```

| Acción de `"archivos"` | Qué hace |
|---|---|
| `leer_archivo(ruta)` | Devuelve el texto. También entiende los que guardan Excel y el Bloc de notas viejo |
| `escribir_archivo(ruta, contenido)` | Lo crea, o reemplaza todo lo que tenía |
| `agregar_a_archivo(ruta, contenido)` | Agrega al final. Si no existe, lo crea |
| `copiar_archivo(desde, hasta)`, `mover_archivo(desde, hasta)` | Con cualquier archivo, también una foto. Si `hasta` ya existe, lo reemplazan. Mover también sirve para cambiarle el nombre |
| `borrar_archivo(ruta)` | Lo borra |
| `existe(ruta)` | Dice si hay un archivo o una carpeta con ese nombre. No falla nunca |
| `es_archivo(ruta)`, `es_carpeta(ruta)` | Dicen si es una cosa o la otra. Tampoco fallan |
| `es_enlace(ruta)` | Dice si es un enlace a otra ubicación. Si recorrés carpetas, salteá los enlaces: uno que apunta más arriba da vueltas para siempre |
| `listar_carpeta(ruta)` | Una lista con los nombres de lo que hay adentro, en orden alfabético |
| `crear_carpeta(ruta)` | Crea la carpeta, y las de arriba si faltan |
| `borrar_carpeta(ruta)` | La borra, si está vacía |

Las rutas se cuentan desde la carpeta donde se ejecuta el programa, y las carpetas se separan con `/` también en Windows: `"C:/Users/Ana/notas.txt"`. Si va a usarse ahí, ojo con los nombres: no pueden llevar `< > : " | ? *`, así que `"ventas 18:30.txt"` anda en Linux y en Mac, pero en Windows falla.

### Planillas de Excel

Excel puede guardar una planilla como CSV: un texto con una fila en cada renglón y las columnas separadas con `;`. Así se escribe una y se la vuelve a leer:

```nova
traigamos leer_archivo de "archivos"
traigamos renglones y letra_de de "textos"

creemos un dato ventas que vale [["pan", "900"], ["queso", "4000"]]

intentemos:
  creemos un dato planilla que empieza en "{letra_de(65279)}artículo;precio\n"
  para cada fila de ventas:
    cambiemos planilla a planilla + unir(fila, ";") + "\n"
  escribamos planilla en el archivo "ventas.csv"

  creemos un dato total que empieza en 0
  para cada i, renglón de renglones(leer_archivo("ventas.csv")):
    si i > 0:
      sumemos entero(separar(renglón, ";")[1]) a total
  mostremos "Total: {total}"
si falla por un motivo:
  mostremos motivo
```

```salida
Total: 4900
```

`letra_de(65279)` es una marca que no se ve. Va al principio, y le avisa a Excel que el texto está en UTF-8: sin ella, los acentos salen mal. Al leer no hay que hacer nada: `leer_archivo` la saca.

### JSON

El JSON es el formato con el que se hablan los programas. `a_json` escribe un valor. `de_json ... como` lo lee, y comprueba que tenga la forma que esperás:

```nova
traigamos a_json y de_json de "json"
traigamos renglones de "textos"

armemos una estructura Producto que tiene:
  un nombre (texto)
  un precio (entero)
  un stock (entero) que empieza en 0

mostremos a_json(Producto(nombre: "Pan", precio: 900))

creemos un dato recibidos que vale texto:
  \{"nombre": "Queso", "precio": 4000, "color": "amarillo"}
  \{"nombre": "Té", "precio": "caro"}
  \{"nombre": "Té"}

para cada recibido de renglones(recibidos):
  intentemos:
    creemos un dato p que vale de_json(recibido) como Producto
    mostremos "{p.nombre} a {p.precio}"
  si falla por un motivo:
    mostremos "No sirve: {motivo}"
```

```salida
{"nombre":"Pan","precio":900,"stock":0}
Queso a 4000
No sirve: precio tiene que ser un entero
No sirve: falta "precio"
```

- Lo que sobra se ignora. Lo que falta toma su valor por defecto, o `nada` si es opcional.
- Una opción va como `"efectivo"`, o como `{"tarjeta": {"cuotas": 3}}` si lleva datos.
- `a_json_legible` lo escribe en varias líneas.

## 21. Fechas, azar y sistema

Tres partes de la biblioteca que se usan seguido.

### Fechas

```nova
traigamos crear_fecha, días_entre, sumar_días, fecha_larga y fecha_a_texto de "fechas"

intentemos:
  creemos un dato emisión que vale crear_fecha(2026, 12, 22)
  creemos un dato vencimiento que vale crear_fecha(2027, 1, 10)
  mostremos "Vence el {fecha_larga(vencimiento)}"
  mostremos "Faltan {días_entre(emisión, vencimiento)} días"
  mostremos "El aviso sale el {fecha_a_texto(sumar_días(vencimiento, -3))}"
si falla por un motivo:
  mostremos motivo
```

```salida
Vence el domingo 10 de enero de 2027
Faltan 19 días
El aviso sale el 07/01/2027
```

La fecha de hoy es `hoy()`. `crear_fecha` puede fallar, porque hay fechas que no existen, como el 30 de febrero. Para leer la que escribió una persona está `fecha_de_texto`:

```nova
traigamos fecha_de_texto y fecha_iso de "fechas"

para cada t de ["5/3/2027", "2027-03-05", "30/2/2027", "mañana"]:
  intentemos:
    mostremos fecha_iso(fecha_de_texto(t))
  si falla por un motivo:
    mostremos motivo
```

```salida
2027-03-05
2027-03-05
no existe el 30/2/2027
"mañana" no es una fecha: se escribe 21/12/2026
```

| Acción de `"fechas"` | Qué da |
|---|---|
| `hoy()`, `momento_actual()` | La fecha de hoy, o el momento exacto |
| `crear_fecha(año, mes, día)` | Una fecha. Puede fallar |
| `fecha_de_texto(t)` | Lee `21/12/2026` o `2026-12-21`. Puede fallar |
| `fecha_a_texto(f)`, `fecha_iso(f)`, `fecha_larga(f)` | `21/12/2026`, `2026-12-21` y `lunes 21 de diciembre de 2026` |
| `sumar_días(f, n)`, `sumar_meses(f, n)` | Otra fecha. Con un número negativo va hacia atrás |
| `días_entre(a, b)` | Cuántos días hay de `a` a `b`. Da negativo si `b` es anterior |
| `día_de_semana(f)` | De 1, lunes, a 7, domingo |
| `momento_de(segundos)` | Pasa los segundos de `ahora()` a un momento |
| `hora_a_texto(momento)` | `09:05` |

Una `Fecha` tiene `año`, `mes` y `día`. Un `Momento` tiene `fecha`, `hora`, `minuto` y `segundo`. Para saber cuál va primero: `días_entre(a, b) > 0`.

### Azar

```nova
traigamos entero_al_azar y mezclar de "azar"
traigamos ordenar de "listas"

creemos un dato dado que vale entero_al_azar(1, 6)
mostremos dado >= 1 y dado <= 6

creemos un dato turnos que vale mezclar(["Zoe", "Ana", "Leo"])
mostremos ordenar(turnos)
```

```salida
verdadero
["Ana", "Leo", "Zoe"]
```

`entero_al_azar(1, 6)` puede dar cualquiera del 1 al 6, los dos incluidos. `decimal_al_azar()` da un número desde 0 y sin llegar a 1. `elegir(lista)` saca uno, y `mezclar(lista)` devuelve otra lista en cualquier orden.

### Sistema

`argumentos()` es lo que se escribió después del nombre del programa:

```nova archivo: saludar.nova
traigamos argumentos y salir de "sistema"

creemos un dato nombres que vale argumentos()
si largo(nombres) == 0:
  mostremos "Decime a quién saludo"
  salir(1)

para cada nombre de nombres:
  mostremos "Hola, {nombre}"
```

Sin nada después del nombre, muestra:

```salida
Decime a quién saludo
```

Con `eternova saludar.nova Ana Leo` saluda a los dos.

| Acción de `"sistema"` | Qué hace |
|---|---|
| `argumentos()` | Una lista con los textos que recibió el programa |
| `variable(nombre)` | Una variable de entorno. [Opcional](#12-valores-opcionales), porque puede no estar |
| `esperar(segundos)` | Se detiene ese tiempo. Acepta decimales |
| `salir(código)` | Termina el programa. 0 quiere decir que salió bien; cualquier otro, que no |

**Las claves de los servicios van en variables de entorno, nunca en el código:** el código se comparte, se sube y se copia, y las claves no. Lo más cómodo mientras programás es un archivo que se llame `.env`, en la carpeta donde ejecutás, con una por renglón:

```text
# las claves de este programa
CLAVE_CLIMA=abc123
```

Ese archivo no se comparte ni se sube: `eternova nuevo` ya lo deja fuera de Git. En un servidor se definen [donde se inicia el programa](publicar.md), y esas le ganan a las de `.env`.

```nova
traigamos variable de "sistema"

si hay clave = variable("CLAVE_CLIMA"):
  mostremos "Clave de {largo(clave)} letras"
si no:
  mostremos "Falta la variable CLAVE_CLIMA"
```

```salida
Falta la variable CLAVE_CLIMA
```

## 22. Internet

`pedir` trae lo que hay en una dirección. Este programa le pregunta la temperatura a [Open-Meteo](https://open-meteo.com), que no pide clave y es gratis para uso no comercial:

```nova revisar
traigamos pedir de "internet"
traigamos de_json de "json"

# Contesta mucho más: acá se nombra solo lo que hace falta.
armemos una estructura Actual que tiene:
  un temperature_2m (decimal)

armemos una estructura Clima que tiene:
  un current (Actual)

intentemos:
  creemos un dato r que vale pedir("https://api.open-meteo.com/v1/forecast", {"latitude": "-34.6", "longitude": "-58.4", "current": "temperature_2m"})
  si r.estado != 200:
    fallemos con "el servicio contestó {r.estado}"
  creemos un dato clima que vale de_json(r.cuerpo) como Clima
  mostremos "En Buenos Aires hay {clima.current.temperature_2m} grados"
si falla por un motivo:
  mostremos "No se pudo saber: {motivo}"
```

- El diccionario es lo que va después del `?`. Es opcional, y los espacios y las tildes se codifican solos.
- Lo que devuelve tiene `estado`, `cabeceras` y `cuerpo`, que es un texto.
- Falla si no hay conexión, si la dirección está mal o si tarda más de 10 segundos.
- Un 404 **no** es una falla: el otro lado contestó. Por eso se mira el `estado`.
- **Mientras espera, el programa no hace otra cosa.** Una web tampoco atiende a nadie más en ese rato: si cada visita necesita el mismo dato, guardalo unos minutos en vez de pedirlo siempre.

`consultar` permite elegir todo. Lo que no se escribe queda como en `pedir`:

```nova revisar
traigamos consultar y Consulta de "internet"
traigamos a_json de "json"
traigamos variable de "sistema"

creemos un dato clave que vale variable("CLAVE_VENTAS") si falta ""

intentemos:
  creemos un dato r que vale consultar(Consulta(
    dirección: "https://ejemplo.com/ventas",
    método: "POST",
    cabeceras: {"Content-Type": "application/json", "Authorization": "Bearer {clave}"},
    cuerpo: a_json({"total": 1500}),
    segundos: 30,
  ))
  mostremos r.estado
si falla por un motivo:
  mostremos motivo
```

Si el dato va en el medio de la dirección, `codificar` lo deja listo: `"https://api.com/ciudades/{codificar(nombre)}/clima"`.

Usa el programa `curl`, que ya viene con Windows 10 y 11, macOS y casi todos los Linux. Si no está, falla y lo dice.

## 23. Páginas HTML

El html es un tipo aparte. Los valores entre llaves se protegen solos: si un usuario escribe código, la página lo muestra como texto.

```nova
creemos un dato nombre que empieza en "<b>Ana</b>"
mostremos html "<p>Hola, {nombre}</p>"
```

```salida
<p>Hola, &lt;b&gt;Ana&lt;/b&gt;</p>
```

Un html dentro de otro se inserta tal cual, y una lista de html también. Así se arma una página por partes:

```nova
creemos una lista de html llamada filas
para cada producto de ["Pan", "Queso & jamón"]:
  agreguemos html "<li>{producto}</li>" a filas

mostremos html:
  <h1>Productos</h1>
  <ul>
    {filas}
  </ul>
```

```salida
<h1>Productos</h1>
<ul>
  <li>Pan</li><li>Queso &amp; jamón</li>
</ul>
```

Los valores van entre etiquetas o entre las comillas de un atributo. Donde el navegador podría ejecutarlos, dan error antes de empezar:

```nova error N104
dato enlace = "javascript:robar()"
mostrar html "<a href='{enlace}'>Ver</a>"
```

Por eso una dirección tiene que empezar con algo escrito por vos: `href='/ver/{id}'`.

Dentro de `<style>` y `<script>` las llaves son llaves comunes: ahí no se insertan valores.

## 24. Servidor web

`cuando alguien entre a` dice qué responder en cada dirección. `escuchemos` inicia el servidor y va al final.

```nova pedido: GET /hola/Ana
cuando alguien entre a "/":
  respondamos con la página "<h1>Inicio</h1>"

cuando alguien entre a "/hola/{nombre}":
  respondamos con la página "<h1>Hola, {nombre}</h1>"

escuchemos en el puerto 3000
```

Queda atendiendo hasta que lo cortes con Ctrl+C. `http://localhost:3000/hola/Ana` responde:

```salida
<h1>Hola, Ana</h1>
```

Para leer lo que envió el visitante se agrega `con pedido`:

```nova pedido: POST /sumar a=2&b=tres
traigamos responder de "web"

cuando alguien entre a "/":
  respondamos con la página:
    <form method="post" action="/sumar">
      <input name="a"> + <input name="b">
      <button>Sumar</button>
    </form>

cuando alguien mande un formulario a "/sumar" con pedido:
  intentemos:
    creemos un dato a que vale entero(pedido.formulario["a"] si falta "")
    creemos un dato b que vale entero(pedido.formulario["b"] si falta "")
    respondamos con la página "<p>Da {a + b}</p>"
  si falla por un motivo:
    respondamos con responder(400, html "<p>{motivo}</p>")

escuchemos en el puerto 3000
```

Con `2` y `tres` responde:

```salida
<p>&quot;tres&quot; no es un número entero</p>
```

| Del pedido | Qué trae |
|---|---|
| `formulario` | Lo que se envió con un formulario `post` |
| `consulta` | Lo que va después del `?` en la dirección |
| `cookies` | Las cookies que mandó el navegador |
| `cabeceras` | Las cabeceras, con el nombre en minúsculas |
| `archivos` | Los archivos que mandó, si trajo: están [más abajo](#recibir-archivos) |
| `método`, `ruta`, `cuerpo`, `ip` | El resto, como texto |

Los cuatro primeros son diccionarios de texto: lo que no vino es `nada`.

Una ruta devuelve un html o una `Respuesta`, que se arma con estas acciones de `"web"`:

| Acción | Para qué |
|---|---|
| `responder(404, html "...")` | Una página con otro estado |
| `redirigir("/inicio")` | Mandar a otra página de la misma web |
| `archivo("text/plain", contenido)` | Enviar un texto que no es una página |
| `json(...)`, `enviar_archivo(...)` | Contestar datos, o mandar un archivo: más abajo |

Para que la web recuerde algo entre un pedido y el siguiente alcanza con un dato [guardado](#20-guardar-datos):

```nova pedido: GET /
traigamos redirigir de "web"

creemos una lista de textos llamada nombres que empieza con ["Leo"], guardada en "nombres.json"

cuando alguien entre a "/":
  armemos una lista filas con html "<li>{n}</li>" por cada n de nombres
  respondamos con la página:
    <ul>{filas}</ul>
    <form method="post" action="/anotar">
      <input name="nombre"> <button>Anotar</button>
    </form>

cuando alguien mande un formulario a "/anotar" con pedido:
  agreguemos (pedido.formulario["nombre"] si falta "Alguien") a nombres
  respondamos con redirigir("/")

escuchemos en el puerto 3000
```

La primera vez muestra:

```salida
<ul><li>Leo</li></ul>
<form method="post" action="/anotar">
  <input name="nombre"> <button>Anotar</button>
</form>
```

Al anotar a alguien vuelve al inicio, y la lista ya lo tiene. Si apagás la web y la volvés a prender, sigue ahí.

A una `Respuesta` se le pueden agregar cookies y cabeceras antes de devolverla. Una cookie con 0 segundos se borra.

```nova
traigamos Cookie y redirigir de "web"

cuando alguien entre a "/":
  creemos un dato respuesta que empieza en redirigir("/inicio")
  cambiemos respuesta.cookies["tema"] a Cookie(valor: "oscuro", segundos: 3600)
  cambiemos respuesta.cabeceras["Cache-Control"] a "no-cache"
  respondamos con respuesta

escuchemos en el puerto 3000
```

### Una API

Para contestar datos en vez de páginas, por ejemplo a un front hecho en React, está `json`. El contenido sale de [`a_json`](#20-guardar-datos):

```nova pedido: GET /api/productos
traigamos json de "web"
traigamos a_json de "json"

armemos una estructura Producto que tiene:
  un nombre (texto)
  un precio (decimal)

creemos un dato productos que vale [Producto(nombre: "Yerba", precio: 3500), Producto(nombre: "Mate", precio: 12000.5)]

cuando alguien entre a "/api/productos":
  respondamos con json(a_json(productos))

escuchemos en el puerto 3000
```

```salida
[{"nombre":"Yerba","precio":3500},{"nombre":"Mate","precio":12000.5}]
```

Lo que llega se lee con `de_json`. Si falta algo o no es del tipo que tiene que ser, el motivo ya dice qué corregir:

```nova pedido: POST /api/productos {"nombre":"Mate"}
traigamos json de "web"
traigamos a_json y de_json de "json"

armemos una estructura Producto que tiene:
  un nombre (texto)
  un precio (decimal)

creemos una lista de Producto llamada productos, guardada en "productos.json"

cuando alguien mande un formulario a "/api/productos" con pedido:
  intentemos:
    creemos un dato nuevo que vale de_json(pedido.cuerpo) como Producto
    agreguemos nuevo a productos
    respondamos con json(a_json(nuevo), 201)
  si falla por un motivo:
    respondamos con json(a_json({"error": motivo}), 400)

escuchemos en el puerto 3000
```

A `{"nombre":"Mate"}` le falta el precio, así que responde esto, con el estado 400:

```salida
{"error":"falta \"precio\""}
```

Los errores que contesta el servidor solo, como una dirección que no existe, también le llegan en JSON a quien espera datos: `{"error":"Esta página no existe"}`.

### Estilos, imágenes y otros archivos

`publiquemos la carpeta` entrega lo que haya adentro. Si `publico/estilos.css` dice esto:

```css archivo: publico/estilos.css
h1 { color: darkgreen }
```

esta web lo entrega en `/estilos.css`:

```nova pedido: GET /estilos.css
publiquemos la carpeta "publico"

cuando alguien entre a "/":
  respondamos con la página:
    <link rel="stylesheet" href="/estilos.css">
    <h1>Mi web</h1>

escuchemos en el puerto 3000
```

```salida
h1 { color: darkgreen }
```

- Primero se prueban las rutas. Si ninguna atiende el pedido, se busca el archivo.
- `/notas/` entrega `publico/notas/index.html`. Sin ninguna ruta, sirve para una web ya armada, hecha con React o Astro por ejemplo.
- Si la carpeta tiene un `404.html`, es la página que ve quien pide algo que no existe.
- **Nunca se entrega** lo que está fuera de la carpeta, ni lo que empieza con punto, como `.env` o `.git`. Por eso va en una carpeta aparte: la del programa tiene el código y los datos guardados, y no se puede publicar.

Un archivo que no puede ver cualquiera va en otra carpeta, y lo manda una ruta con `enviar_archivo`: antes puede fijarse quién lo pide. Con un nombre, el navegador lo descarga; sin nombre, lo muestra.

```csv archivo: ventas.csv
día,total
1,1500
```

```nova pedido: GET /informe
traigamos enviar_archivo y responder de "web"

cuando alguien entre a "/informe":
  intentemos:
    respondamos con enviar_archivo("ventas.csv", "ventas de diciembre.csv")
  si falla por un motivo:
    respondamos con responder(404, html "<p>{motivo}</p>")

escuchemos en el puerto 3000
```

```salida
día,total
1,1500
```

### Recibir archivos

Para que un formulario mande archivos tiene que llevar `enctype="multipart/form-data"`. `archivo_de` da el que llegó en un campo, y `guardar_subido` lo guarda:

```nova pedido: POST /foto foto=<gato.png>miau
traigamos archivo_de, guardar_subido, enviar_archivo y responder de "web"

cuando alguien entre a "/":
  respondamos con la página:
    <img src="/foto" alt="Mi foto">
    <form method="post" action="/foto" enctype="multipart/form-data">
      <input type="file" name="foto" accept="image/png">
      <button>Cambiar la foto</button>
    </form>

cuando alguien entre a "/foto":
  respondamos con enviar_archivo("foto.png") si falla responder(404, html "")

cuando alguien mande un formulario a "/foto" con pedido:
  si hay foto = archivo_de(pedido, "foto"):
    intentemos:
      guardar_subido(foto, "foto.png")
      respondamos con la página "<p>Guardé {foto.nombre}: {foto.tamaño} bytes</p>"
    si falla por un motivo:
      respondamos con responder(500, html "<p>{motivo}</p>")
  respondamos con responder(400, html "<p>Falta elegir una foto</p>")

escuchemos en el puerto 3000
```

```salida
<p>Guardé gato.png: 4 bytes</p>
```

| De un archivo | Qué trae |
|---|---|
| `campo` | El `name` que tenía en el formulario |
| `nombre` | Cómo se llamaba en la computadora del visitante |
| `tipo` | Lo que dijo el navegador, por ejemplo `image/png` |
| `tamaño` | Cuántos bytes pesa |
| `temporal` | Dónde está mientras dura el pedido. Después se borra solo |

Los demás campos llegan en `pedido.formulario`, como siempre, y `pedido.archivos` tiene todos los archivos. Un campo sin elegir no llega.

**El nombre con el que se guarda lo elegís vos.** Con `foto.nombre`, un visitante podría pisar un archivo tuyo, o subir una página y que se vea como parte de tu web. Si se guardan muchos, un nombre que no se repite es `"fotos/{código_secreto()}.png"`, con `código_secreto` de `"seguridad"`.

### Un front en otra dirección

El navegador no deja que la página de una web lea datos de otra, salvo que esa otra lo permita. Hace falta cuando el front y la API están en direcciones distintas, por ejemplo mientras programás un front con Vite:

```nova pedido: GET /api/yo
traigamos json de "web"
traigamos a_json de "json"

permitamos "http://localhost:5173"
permitamos "https://mi-front.com"

creemos un dato sesiones que empieza en {"abc123": "Ana"}

cuando alguien entre a "/api/yo" con pedido:
  creemos un dato código que vale reemplazar(pedido.cabeceras["authorization"] si falta "", "Bearer ", "")
  si hay nombre = sesiones[código]:
    respondamos con json(a_json({"nombre": nombre}))
  respondamos con json(a_json({"error": "Falta ingresar"}), 401)

escuchemos en el puerto 3000
```

Sin el código, o con otro que no está, responde:

```salida
{"error":"Falta ingresar"}
```

El front lo manda así:

```js
const respuesta = await fetch("http://localhost:3000/api/yo", {
  headers: { Authorization: `Bearer ${codigo}` }
});
const datos = await respuesta.json();
```

- La dirección va completa y sin barra al final. `permitamos "*"` acepta cualquier web.
- **Las cookies no viajan entre webs.** Por eso el front guarda el código que le dieron al ingresar, y lo manda en `Authorization`.
- Si el front lo entrega el mismo programa, con `publiquemos la carpeta "dist"`, no hace falta permitir nada.

### Verla desde otro aparato

`escuchemos en el puerto 3000` atiende solo a tu computadora. Para entrar desde el celular, o desde afuera de un contenedor, hay que decir que atienda a toda la red:

```nova
cuando alguien entre a "/":
  respondamos con la página "<h1>Hola</h1>"

escuchemos en el puerto 3000 en "0.0.0.0"
```

En el celular se abre con la dirección de tu computadora en la red de tu casa, por ejemplo `http://192.168.0.5:3000`. En Windows la muestra el comando `ipconfig`, y en Linux, `hostname -I`.

### Seguridad y límites

**Lo que ya viene resuelto:**

- Un formulario enviado desde otra web se rechaza, salvo que esté permitida.
- Las cookies no se pueden leer con JavaScript y, salvo en tu computadora o en la red de tu casa, solo viajan por HTTPS.
- `redirigir` no puede sacar a nadie a otra web.
- Si una ruta falla, el visitante ve una página de error y el servidor sigue. El detalle aparece solo en la terminal.

**Límites:** atiende los pedidos de a uno. Acepta hasta 1 MB por envío o, si trae archivos, hasta 20 MB y 20 archivos.

**Para dejarla en internet,** con dominio y HTTPS, está la guía [Publicar una web](publicar.md).

**Ejemplos completos:** [`examples/tareas`](../examples/tareas/LEEME.md) es una web con cuentas, archivos adjuntos y estilos, y [`examples/api`](../examples/api/LEEME.md), una API para un front en React.

[`examples/login`](../examples/login) es solo el ingreso, para copiar a otra web: cuentas, contraseñas, sesiones y bloqueo por intentos. El corazón son estos contratos:

```text
asegura no resultado.permitido o clave_correcta
asegura no resultado.permitido o no está_bloqueado(intentos, ahora)
```

Si alguien modifica la acción y por error deja entrar sin la clave, el visitante recibe una página de error en vez del acceso.

## 25. Biblioteca

Viene con el lenguaje y se trae con `traigamos`, sin `.nova`. Lo que no traés no molesta: mientras no uses `suma` de `"listas"`, podés escribir una acción tuya que se llame `suma`.

| Parte | Qué ofrece | Dónde se explica |
|---|---|---|
| `"web"` | `Pedido`, `Respuesta`, `Cookie`, `página`, `responder`, `redirigir`, `archivo`, `json`, `enviar_archivo`, `ArchivoSubido`, `archivo_de`, `guardar_subido` | [Servidor web](#24-servidor-web) |
| `"seguridad"` | `cifrar_clave`, `clave_coincide`, `código_secreto`, `huella` | Abajo |
| `"tiempo"` | `ahora` | Abajo |
| `"listas"` | `filtrar`, `convertir`, `acumular`, `buscar`, `alguno`, `todos`, `contar`, `invertir`, `insertar`, `sin_repetir`, `agrupar`, `claves`, `valores`, `ordenar`, `ordenar_por`, `suma`, `mayor`, `menor`, `tramo`, `posición`, `buscar_posición` | [Listas](#7-listas) y [Acciones como valores](#15-acciones-como-valores) |
| `"textos"` | `mayúsculas`, `sin_tildes`, `repetir_texto`, `completar`, `completar_al_final`, `renglones`, `código_de`, `letra_de` | [Cuentas y textos](#4-cuentas-y-textos) |
| `"números"` | `pi`, `piso`, `techo`, `con_formato`, `absoluto`, `máximo`, `mínimo`, `raíz`, `potencia`, `seno`, `coseno`, `tangente`, `arcotangente`, `logaritmo`, `exponencial` | [Cuentas y textos](#4-cuentas-y-textos) |
| `"json"` | `a_json`, `a_json_legible`, `de_json` | [Guardar datos](#20-guardar-datos) |
| `"archivos"` | `leer_archivo`, `escribir_archivo`, `agregar_a_archivo`, `copiar_archivo`, `mover_archivo`, `borrar_archivo`, `existe`, `es_archivo`, `es_carpeta`, `es_enlace`, `listar_carpeta`, `crear_carpeta`, `borrar_carpeta` | [Guardar datos](#20-guardar-datos) |
| `"sistema"` | `argumentos`, `variable`, `esperar`, `salir` | [Fechas, azar y sistema](#21-fechas-azar-y-sistema) |
| `"fechas"` | `Fecha`, `Momento`, `hoy`, `momento_actual`, `momento_de`, `crear_fecha`, `fecha_de_texto`, `fecha_a_texto`, `fecha_iso`, `fecha_larga`, `hora_a_texto`, `sumar_días`, `sumar_meses`, `días_entre`, `día_de_semana` | [Fechas, azar y sistema](#21-fechas-azar-y-sistema) |
| `"pruebas"` | `visitar`, `pantalla` | [Pruebas](#19-pruebas) |
| `"azar"` | `entero_al_azar`, `decimal_al_azar`, `elegir`, `mezclar` | [Fechas, azar y sistema](#21-fechas-azar-y-sistema) |
| `"internet"` | `Consulta`, `RespuestaWeb`, `pedir`, `consultar`, `codificar` | [Internet](#22-internet) |

Una contraseña no se guarda nunca: se guarda lo que devuelve `cifrar_clave`, que no se puede volver atrás.

```nova
traigamos cifrar_clave y clave_coincide de "seguridad"

creemos un dato guardada que vale cifrar_clave("mi clave larga")
mostremos clave_coincide("mi clave larga", guardada)
mostremos clave_coincide("otra clave", guardada)
```

```salida
verdadero
falso
```

`código_secreto()` devuelve un texto imposible de adivinar, para reconocer una sesión. Lo que se guarda no es ese código sino su `huella`: siempre da lo mismo para el mismo texto, y no se puede volver atrás. Así, quien robe el archivo no puede entrar con lo que encuentre. Para claves no sirve, porque es demasiado rápida: probar millones no cuesta nada.

```nova
traigamos huella de "seguridad"
mostremos huella("abc")
mostremos huella("abc") == huella("abc ")
```

```salida
ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0
falso
```

`ahora()` devuelve los segundos desde 1970, para medir cuánto pasó.

## 26. Errores

Casi todos aparecen antes de ejecutar. Este programa:

```nova error N301
creemos un dato edad que empieza en 25
mostremos edda
```

muestra:

```terminal
Error N301 en principal.nova, línea 2, columna 11

  2 | mostremos edda
    |           ^^^^

Problema: "edda" no existe
Solución: ¿Quisiste decir "edad"?
Más detalle: eternova explicar N301
```

Para revisar sin ejecutar: `eternova revisar edad.nova`. Además de los errores, avisa de lo que anda pero parece un descuido:

```nova avisos
traigamos ordenar de "listas"

creemos un dato notas que empieza en [7, 4, 9]
ordenar(notas)
mostremos notas
```

```salida
N601 línea 4: el resultado de "ordenar" no se usa
```

`ordenar` no cambia la lista, sino que devuelve otra, así que esa línea no hace nada. Un aviso no impide ejecutar el programa. Si algo está así a propósito, un nombre que empieza con `_` no da avisos.

<!-- errores:inicio -->
| Código | Significa |
|---|---|
| N101 | Indentación incorrecta |
| N102 | Texto mal escrito |
| N103 | Símbolo o número no válido |
| N104 | Valor en un lugar no permitido del html |
| N201 | Instrucción mal escrita |
| N202 | Definición en un lugar incorrecto |
| N203 | Tipo ausente o inexistente |
| N204 | Palabra reservada |
| N205 | Expresión demasiado anidada |
| N206 | Problema al usar otro archivo |
| N207 | Problema con las rutas |
| N208 | Cortar o seguir fuera de un bucle |
| N209 | Valor inicial no válido |
| N301 | Nombre inexistente |
| N302 | Nombre repetido |
| N303 | Tipo incorrecto |
| N304 | Cambio de algo que no cambia |
| N305 | Cantidad de valores incorrecta |
| N306 | Problema al devolver |
| N307 | Campo incorrecto |
| N308 | Estructura infinita |
| N309 | Falla sin atender |
| N310 | Valor opcional sin comprobar |
| N311 | Casos incompletos o repetidos |
| N312 | Permiso que falta |
| N313 | Valor fuera de sus límites |
| N401 | Dato usado antes de tener valor |
| N402 | Cuenta imposible |
| N403 | Recursión sin fin |
| N404 | Posición, clave o cantidad no válida |
| N405 | Falta una respuesta |
| N406 | Acá no se puede |
| N407 | No se pudo empezar a escuchar |
| N408 | Respuesta que no se puede enviar |
| N409 | Problema con los datos guardados |
| N410 | Un dato se pasó de sus límites |
| N501 | No se cumplió un requiere |
| N502 | No se cumplió un asegura |
| N503 | No se cumplió una comprobación |
| N601 | Aviso: algo que no se usa |
| N602 | Aviso: código que nunca se ejecuta |
| N603 | Aviso: un dato que podría ser fijo |
<!-- errores:fin -->

## 27. Herramientas

`eternova --ayuda` muestra todos los comandos. Estos son para trabajar en un proyecto.

**Empezar.** `eternova nuevo tienda` crea la carpeta `tienda`, con un programa corto, sus pruebas y un `LEEME.md`. Con `--web`, el programa es una web con un formulario y sus estilos.

**Dejar parejo el código.** `eternova formatear` acomoda la indentación, los espacios y las líneas en blanco. No cambia lo que hace el programa, ni lo que está adentro de un texto o de un comentario.

```nova formatear
creemos un dato precio que empieza en 1500
si precio > 1000:
  mostremos "Caro"
```

```salida
creemos un dato precio que empieza en 1500
si precio > 1000:
  mostremos "Caro"
```

También pasa un programa de una forma de escribir a la otra, sin cambiar lo que hace:

```bash
eternova formatear --natural principal.nova
eternova formatear --corto principal.nova
```

**Controlar todo antes de compartirlo:**

```bash
eternova probar
eternova revisar
eternova formatear --revisar
```

El primero ejecuta las [pruebas](#19-pruebas), el segundo busca [errores y avisos](#26-errores) y el tercero dice qué archivos están desparejos, sin cambiarlos. Los tres recorren la carpeta donde estás. También se les puede decir un archivo u otra carpeta, y terminan con código 1 si algo está mal.

**Escribir en VS Code.** La extensión pinta el código, marca los errores mientras escribís, da formato al guardar, completa los nombres y ejecuta con un botón. Trae eterNova adentro, así que no necesita nada más. En la carpeta del proyecto, `npm run editor` crea el archivo `eternova-<versión>.vsix` en `editor/vscode`. Se instala desde VS Code: en **Extensiones**, el menú de los tres puntos, **Instalar desde VSIX**.

**Trabajar con una IA.** `eternova guía` muestra lo que Claude, Cursor o cualquier otra necesita para escribir eterNova: las frases, las reglas que no se adivinan y la biblioteca. `eternova revisar --json` dice los errores de una forma que puede leer sola, y así se corrige sin que se los copies. Los proyectos que crea `eternova nuevo` ya se lo indican, en `AGENTS.md` y `CLAUDE.md`. Si trabajás en un chat, alcanza con pegarle [la guía](ia.md).

## 28. Crear un ejecutable

`eternova programa.nova` compila a JavaScript y ejecuta en el momento. Para la mayor velocidad, se puede crear un programa nativo:

```bash
eternova compilar programa.nova
./programa
```

En Windows queda `programa.exe`. Necesita [Rust](https://rustup.rs) 1.85 o más nuevo en la máquina que compila. El instalador para Windows ofrece agregar las herramientas de C++ de Microsoft: hay que aceptar, porque son las que arman el ejecutable. El ejecutable después funciona solo, sin Node ni Rust, en el mismo sistema operativo donde se compiló.

Los dos modos hacen exactamente lo mismo, servidor web incluido. Hay dos diferencias: el nativo soporta acciones que se llaman a sí mismas muchas más veces, y `seno`, `logaritmo` y las demás de ese grupo pueden variar en la última cifra, que solo se ve con `a_json`.

## 29. Usarlo desde JavaScript

Un proyecto en JavaScript o TypeScript puede usar acciones escritas en eterNova. Se agrega con `npm install eternova`:

```ts
import { load } from "eternova";

const { actions, diagnostics } = load(`
acción total(precio: entero, cantidad: entero) devuelve entero:
  requiere cantidad > 0
  devolver precio * cantidad
`);

actions.total(1500, 2); // 3000
actions.total(1500, 0); // lanza NovaError: no se cumplió el contrato
```

- `diagnostics` trae los errores del programa; si hay alguno, `actions` no existe.
- Se comprueba el tipo de cada valor que entra. Si no es el que va, lanza `TypeError` y dice cuál es.
- Las estructuras son objetos comunes. A lo que entra le puede faltar un campo, si tiene un valor por defecto.
- Las opciones van como en JSON: `"efectivo"`, o `{ tarjeta: { cuotas: 3 } }` si llevan datos.
- `nada` es `null`, y los diccionarios salen como `Map`. Las acciones entran y salen como funciones.
- Una falla lanza `NovaFailure`, y un error del programa, `NovaError`.
- Así, el programa no puede usar archivos, preguntas ni internet. Para permitírselo, el segundo dato de `load` es `nodeHost(console.error)`, que se trae de `"eternova/node"`.

## 30. Consulta rápida

| JavaScript | eterNova |
|---|---|
| `let x = 1` | `creemos un dato x que empieza en 1` |
| `const x = 1` | `creemos un dato x que vale 1` |
| `x = 2` | `cambiemos x a 2` |
| `x += 2`, `x -= 2` | `sumemos 2 a x`, `restemos 2 de x` |
| `console.log(x)` | `mostremos x` |
| `` `Hola ${x}` `` | `"Hola {x}"` |
| `if / else if / else` | `si / si no si / si no` |
| `c ? 1 : 2` | `1 si c si no 2` |
| `&&`, `\|\|`, `!` | `y`, `o`, `no` |
| `for (const x of xs)` | `para cada x de xs:` |
| `for (const [i, x] of xs.entries())` | `para cada i, x de xs:` |
| `for (let i = 1; i <= 10; i++)` | `para cada i desde 1 hasta 10:` |
| `while (x)` | `mientras x:` |
| `break`, `continue` | `cortemos`, `sigamos` |
| `xs.push(1)` | `agreguemos 1 a xs` |
| `xs.length` | `largo(xs)` |
| `xs.includes(1)` | `contiene(xs, 1)` |
| `[...a, ...b]` | `a + b` |
| `xs.slice(1, 3)` | `tramo(xs, 1, 3)`, de `"listas"` |
| `xs.toSorted()` | `ordenemos xs`, o `ordenar(xs)`, de `"listas"` |
| `Math.round(x)` | `redondear(x)` |
| `Math.trunc(a / b)` | `cociente(a, b)` |
| `Math.max(a, b)` | `máximo(a, b)`, de `"números"` |
| `n.toFixed(2)` | `con_formato(n, 2)`, de `"números"` |
| `function f(n: number): number` | `armemos una función f que recibe un n (entero) y devuelve un entero:` |
| `return x` | `devolver x` |
| `function f(n = 1)` | `armemos una función f que recibe un n (entero) que empieza en 1:` |
| `xs.splice(0, 1)` | `quitemos xs[0]` |
| `new Map([["a", 1]])` | `{"a": 1}` |
| `m.get("a")` | `m["a"]` |
| `m.set("a", 2)` | `cambiemos m["a"] a 2` |
| `[...m.keys()]` | `claves(m)`, de `"listas"` |
| `null` | `nada` |
| `string \| null` | `opcional texto` |
| `x ?? 0` | `x si falta 0` |
| `if (!x) return` | `si no hay x: / devolver`. Después, `x` ya está |
| `if (x !== null)` | `si hay x:` |
| `try / catch (e)` | `intentemos: / si falla por un e:` |
| `throw new Error("...")` | `fallemos con "..."` |
| `interface X {}` | `armemos una estructura X que tiene:` |
| `type E = "a" \| "b"` | `armemos un tipo E que puede ser:` |
| `switch (x) { case 1: }` | `según x: / caso 1:` |
| `x => x + 1`, `() => 1` | `con x: x + 1`, `con nada: 1` |
| `(n: number) => number` | `acción(entero) devuelve entero` |
| `xs.filter(x => x > 1)` | `armemos una lista grandes con cada x de xs que cumpla: x > 1`, o `xs.filtrar(con x: x > 1)`, de `"listas"` |
| `xs.map(x => x * 2)` | `armemos una lista dobles con x * 2 por cada x de xs`, o `xs.convertir(con x: x * 2)`, de `"listas"` |
| `xs.find(x => x > 1)`, `xs.findIndex(...)` | `xs.buscar(con x: x > 1)`, `xs.buscar_posición(...)`, de `"listas"` |
| `xs.reduce((t, x) => t + x, 0)` | `xs.acumular(0, con t, x: t + x)`, de `"listas"` |
| `function f<A>(x: A)` | `armemos una función f de A que recibe un x (A):` |
| `s.trim()`, `s.toLowerCase()` | `recortar(s)`, `minúsculas(s)` |
| `s.split(",")` | `separar(s, ",")` |
| `xs.join(", ")` | `unir(xs, ", ")` |
| `s.replaceAll("a", "b")` | `reemplazar(s, "a", "b")` |
| `s.startsWith("a")` | `empieza_con(s, "a")` |
| `JSON.stringify(x)` | `a_json(x)`, de `"json"` |
| `JSON.parse(s)` | `de_json(s) como Tipo`, de `"json"` |
| `readFileSync("a.txt", "utf8")` | `leamos el archivo "a.txt" y guardemos el texto en t`, o `leer_archivo("a.txt")`, de `"archivos"` |
| `localStorage` | `creemos un dato x (entero) que empieza en 0, guardado en "x.json"` |
| `process.argv`, `process.env.CLAVE` | `argumentos()`, `variable("CLAVE")`, de `"sistema"` |
| `await fetch(url)` | `pedir(url)`, de `"internet"` |
| `Math.floor(Math.random() * 6) + 1` | `entero_al_azar(1, 6)`, de `"azar"` |
| `import { f } from "./a.js"` | `traigamos f de "a.nova"` |
| `app.get("/ver/:id", ...)` | `cuando alguien entre a "/ver/{id}":` |
| `app.listen(3000)` | `escuchemos en el puerto 3000` |

### La forma corta

Cada frase tiene otra más corta, que hace exactamente lo mismo y anda igual de rápido. Se pueden mezclar en un mismo programa. `eternova formatear --corto` y `--natural` pasan de una a la otra.

| Natural | Corta |
|---|---|
| `creemos un dato total que empieza en 0` | `dato total = 0` |
| `creemos un dato iva que vale 21 y no cambia` | `fijo iva = 21` |
| `creemos un dato precio (decimal) que empieza en 0` | `dato precio: decimal = 0` |
| `creemos una lista de textos llamada xs` | `dato xs: lista de texto = []` |
| `creemos un diccionario de texto a entero llamado d` | `dato d: diccionario de texto a entero = {}` |
| `..., guardada en "xs.json"` | `... guardado en "xs.json"` |
| `armemos una lista ys con cada x de xs que cumpla: x > 1` | `fijo ys = xs.filtrar(con x: x > 1)` |
| `armemos una lista ys con x * 2 por cada x de xs` | `fijo ys = xs.convertir(con x: x * 2)` |
| `armemos una función f que recibe un n (entero) y devuelve un texto y puede fallar:` | `acción f(n: entero) devuelve texto o falla:` |
| `... y usa archivos e internet:`, `... y no usa nada:` | `... usa archivos, internet:`, `... usa nada:` |
| `armemos una estructura P que tiene:` | `estructura P:` |
| `un stock (entero) que empieza en 0` | `stock: entero = 0` |
| `una edad (entero entre 0 y 120)`, `un stock (entero desde 0)` | `edad: entero entre 0 y 120`, `stock: entero desde 0` |
| `armemos un tipo Pago que puede ser:` | `opciones Pago:` |
| `traigamos hoy de "fechas"` | `usar hoy de "fechas"` |
| `mostremos x` | `mostrar x` |
| `cambiemos x a 2` | `cambiar x a 2` |
| `sumemos 2 a x`, `restemos 2 de x` | `cambiar x a x + 2`, `cambiar x a x - 2` |
| `agreguemos 1 a xs`, `quitemos xs[0]` | `agregar 1 a xs`, `quitar xs[0]` |
| `ordenemos ps por precio, de mayor a menor` | `cambiar ps a invertir(ordenar_por(ps, con p: p.precio))` |
| `preguntemos "¿Edad?" y guardemos la respuesta en edad como entero` | `fijo edad = preguntar_entero("¿Edad?")` |
| `para cada x de xs:` | `por cada x en xs:` |
| `repitamos 3 veces:` | `repetir 3 veces:` |
| `cortemos`, `sigamos` | `cortar`, `seguir` |
| `intentemos:`, `si falla por un motivo:` | `intentar:`, `si falla motivo:` |
| `fallemos con "no alcanza"` | `fallar "no alcanza"` |
| `escribamos t en el archivo "a.txt"`, `borremos el archivo "a.txt"` | `escribir_archivo("a.txt", t)`, `borrar_archivo("a.txt")` |
| `leamos el archivo "a.txt" y guardemos el texto en t` | `fijo t = leer_archivo("a.txt")` |
| `armemos una prueba "suma":`, `comprobemos que x == 2` | `prueba "suma":`, `comprobar x == 2` |
| `cuando alguien entre a "/":` | `atender "GET /":` |
| `cuando alguien mande un formulario a "/" con pedido:` | `atender "POST /" con pedido:` |
| `respondamos con la página "<h1>Hola</h1>"` | `devolver html "<h1>Hola</h1>"` |
| `escuchemos en el puerto 3000` | `escuchar 3000` |
| `publiquemos la carpeta "publico"`, `permitamos "*"` | `publicar "publico"`, `permitir "*"` |
| `xs está vacía` | `largo(xs) == 0` |

Las condiciones y las cuentas se escriben igual en las dos: `total es mayor que 1000` o `total > 1000`.

**Palabras reservadas:** `programa`, `dato`, `fijo`, `cambiar`, `agregar`, `mostrar`, `acción`, `estructura`, `devolver`, `requiere`, `asegura`, `resultado`, `si`, `sino`, `no`, `mientras`, `repetir`, `por`, `y`, `o`, `es`, `verdadero`, `falso`, `largo`, `nada`, `hay`, `falta`, `falla`, `fallar`, `intentar`, `quitar`, `usar`, `atender`, `escuchar`, `según`.

## 31. Lo que eterNova no hace

Ningún lenguaje hace todo. Conviene saberlo antes de elegirlo para algo:

| No hay | En su lugar |
|---|---|
| Clases y herencia | [Estructuras](#10-estructuras), [opciones](#11-opciones) y acciones con punto: `persona.saludar()` |
| `async`, hilos | Nada que esperar: `pedir` y `leer_archivo` devuelven el resultado directamente. Una web atiende los pedidos de a uno |
| Bases de datos | [Datos guardados](#20-guardar-datos), que alcanzan para miles de elementos. Para más, un servicio que tenga una API, con [`consultar`](#22-internet) |
| Ventanas y botones | Una [web](#24-servidor-web) que se abre en la misma computadora |
| Mirar adentro de una foto, un audio o un PDF | Se reciben, se copian y se mandan enteros |
| Planillas de Excel (`.xlsx`) | Guardarlas como CSV: [así se leen y se escriben](#planillas-de-excel) |
| Decimales exactos | La plata va en [centavos](#4-cuentas-y-textos), en un entero |
| Expresiones regulares | `separar`, `posición`, `tramo`, `empieza_con` y `contiene` |
| Paquetes de otros | Copiar el archivo `.nova` y traer lo que haga falta con `traigamos` |
| Conexiones abiertas (WebSockets) | Que la página pregunte cada tanto |

Los motivos están en la [especificación](especificacion.md#lo-que-queda-afuera).
