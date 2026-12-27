# Manual de eterNova

Versión 1.0. Para aprender el lenguaje desde cero y para consultarlo después.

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
mostrar "Hola, mundo"
```

Y ejecutalo con `eternova hola.nova`:

```salida
Hola, mundo
```

Tres reglas para todo lo que sigue:

- Va una instrucción por línea, sin punto final ni punto y coma.
- Los bloques se marcan con `:` y dos espacios de indentación.
- Las tildes son opcionales en las palabras del lenguaje (`accion` vale), pero no en los nombres que elegís vos.

La primera línea puede ser `programa "Nombre"`. Es opcional y no cambia nada.

Para no arrancar de cero, `eternova nuevo tienda` crea una carpeta con un programa que ya anda ([Herramientas](#27-herramientas)).

## 2. Datos

Un programa guarda valores y les pone un nombre. `dato` crea algo que puede cambiar, y `fijo`, algo que no.

```nova
dato edad = 25
fijo mínima = 18

cambiar edad a edad + 1
mostrar edad
mostrar mínima
```

```salida
26
18
```

Para modificar siempre se escribe `cambiar`. Así, un nombre mal escrito da error en vez de crear otro dato sin avisar.

```nova error N304
fijo mínima = 18
cambiar mínima a 21
```

Usá `fijo` por defecto y pasá a `dato` solo cuando tenga que cambiar.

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
dato altura: decimal = 2
dato pisos = redondear(3.7)
mostrar altura
mostrar pisos
```

```salida
2
4
```

eterNova deduce el tipo del valor inicial. También podés escribirlo:

```nova
dato nombre = "Ana"
dato edad: entero = 25
```

El tipo de un dato no cambia nunca, y se revisa **antes** de ejecutar:

```nova error N303
dato edad = 25
cambiar edad a "veinticinco"
```

Un tipo común nunca está vacío. Si un valor puede faltar, hay que decirlo con [`opcional`](#12-valores-opcionales).

## 4. Cuentas y textos

Con los números se hacen cuentas. Con los textos se arman mensajes.

### Cuentas

```nova
mostrar 2 + 3 * 4
mostrar (2 + 3) * 4
mostrar 10 / 4
mostrar 7 % 3
```

```salida
14
20
2.5
1
```

Dividir siempre da un decimal, aunque los dos números sean enteros. Para la división entera está `cociente`, y `%` da el resto:

```nova
mostrar cociente(10, 4)
mostrar 10 % 4
```

```salida
2
2
```

Lo que se usa menos seguido está en la [biblioteca](#25-biblioteca), y se trae con `usar` al principio del archivo:

```nova
usar máximo, raíz, potencia, piso de "números"

mostrar máximo(7, 12)
mostrar raíz(81)
mostrar potencia(2, 10)
mostrar piso(2.7)
```

```salida
12
9
1024
2
```

`con_formato` escribe un número como se lee en español. El segundo valor dice cuántos decimales van:

```nova
usar con_formato de "números"

dato total = 1234567.5
mostrar "Total: ${con_formato(total, 2)}"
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
usar con_formato de "números"

dato precio = 150050
dato total = precio * 3
mostrar "${con_formato(total / 100, 2)}"
```

```salida
$4.501,50
```

### Textos

Las llaves meten cualquier valor dentro de un texto:

```nova
dato nombre = "Ana"
dato precio = 1500
mostrar "{nombre} paga {precio * 2}"
mostrar "Hola, " + nombre
mostrar largo(nombre)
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
dato correo = recortar("  Ana@Mail.com ")
mostrar minúsculas(correo)
mostrar contiene(correo, "@")
mostrar empieza_con(correo, "Ana")
mostrar termina_con(correo, ".ar")

mostrar separar("pan,queso,té", ",")
mostrar unir(["pan", "queso"], " y ")
mostrar reemplazar("pan, queso", "pan", "té")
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
usar mayúsculas, sin_tildes, completar de "textos"

mostrar mayúsculas("ñandú")
mostrar sin_tildes("Martín Núñez")
mostrar completar("7", 3, "0")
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
dato nombre = "Ana"
fijo carta = texto:
  Hola, {nombre}:

  Te espera la "sala 5\6".
mostrar carta
```

```salida
Hola, Ana:

Te espera la "sala 5\6".
```

## 5. Decidir

`si` hace algo solo cuando se cumple una condición.

```nova
dato nota = 7

si nota es mayor o igual que 9:
  mostrar "Excelente"
si no si nota >= 6:
  mostrar "Aprobado"
si no:
  mostrar "A recuperar"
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
dato edad = 20
dato entrada = verdadero

si edad >= 18 y entrada:
  mostrar "Pasá"
si no entrada:
  mostrar "Falta la entrada"
```

```salida
Pasá
```

`si no:` es la alternativa del `si` anterior. `si no entrada:` es un `si` nuevo, con la condición negada.

Los textos se comparan en el orden del diccionario: no cuentan las mayúsculas ni las tildes, y la `ñ` va después de la `n`. Para que dos textos sean iguales, en cambio, cuenta todo:

```nova
mostrar "árbol" < "azul"
mostrar "nube" < "ñandú"
mostrar "Ana" == "ana"
```

```salida
verdadero
verdadero
falso
```

Para elegir entre dos valores no hace falta un bloque. Se lee de corrido, y siempre lleva el `si no`:

```nova
dato edad = 20
dato precio = 5000 si edad >= 18 si no 2500
mostrar precio
mostrar "Entrada {"general" si edad >= 18 si no "reducida"}"
```

```salida
5000
Entrada general
```

## 6. Repetir

Un bucle hace lo mismo muchas veces sin escribirlo muchas veces.

Una cantidad de veces:

```nova
repetir 3 veces:
  mostrar "eco"
```

```salida
eco
eco
eco
```

Mientras se cumpla una condición:

```nova
dato cuenta = 3
mientras cuenta > 0:
  mostrar cuenta
  cambiar cuenta a cuenta - 1
```

```salida
3
2
1
```

Por cada elemento de una lista:

```nova
por cada fruta en ["pera", "uva"]:
  mostrar fruta
```

```salida
pera
uva
```

También recorre un texto, letra por letra: `por cada letra en "hola":`.

Con dos nombres, el primero es la posición, que empieza en 0:

```nova
por cada i, fruta en ["pera", "uva"]:
  mostrar "{i + 1}. {fruta}"
```

```salida
1. pera
2. uva
```

Para contar, `desde` y `hasta`. Los dos extremos están incluidos:

```nova
por cada i desde 1 hasta 3:
  mostrar "7 x {i} = {7 * i}"
```

```salida
7 x 1 = 7
7 x 2 = 14
7 x 3 = 21
```

`de a` cambia el paso. Con un paso negativo cuenta hacia atrás:

```nova
por cada hora desde 8 hasta 14 de a 3:
  mostrar "{hora}:00"

por cada n desde 3 hasta 1 de a -1:
  mostrar n
mostrar "¡Ya!"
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

`cortar` termina el bucle. `seguir` saltea lo que falta de esta vuelta y pasa a la siguiente:

```nova
por cada número en [4, 0, 7, 99, 5]:
  si número == 0:
    seguir
  si número == 99:
    cortar
  mostrar número
```

```salida
4
7
```

Si hay un bucle adentro de otro, valen para el de más adentro. Con `cortar` se puede escribir un bucle que decide en el medio cuándo termina:

```nova
dato n = 1
mientras verdadero:
  cambiar n a n * 2
  si n > 100:
    cortar
mostrar n
```

```salida
128
```

## 7. Listas

Una lista guarda varios valores en orden. Todos son del mismo tipo, y la primera posición es la **0**.

```nova
dato notas = [7, 4, 9]
agregar 10 a notas
cambiar notas[1] a 5

mostrar notas
mostrar notas[0]
mostrar largo(notas)
mostrar contiene(notas, 9)
```

```salida
[7, 5, 9, 10]
7
4
verdadero
```

`quitar` saca una posición y corre las siguientes:

```nova
dato fila = ["Ana", "Leo", "Zoe"]
quitar fila[0]
mostrar fila
```

```salida
["Leo", "Zoe"]
```

Una lista vacía necesita el tipo, porque no hay de dónde deducirlo:

```nova
dato nombres: lista de texto = []
agregar "Ana" a nombres
mostrar nombres
```

```salida
["Ana"]
```

Las listas **se copian** al asignarlas. Cambiar la copia no toca la original:

```nova
dato original = [1, 2]
dato copia = original
agregar 3 a copia
mostrar original
mostrar copia
```

```salida
[1, 2]
[1, 2, 3]
```

Pedir una posición que no existe da error:

```nova error N404
dato notas = [7, 9]
mostrar notas[2]
```

Una lista larga se puede escribir en varias líneas. La coma del final es opcional:

```nova
dato compras = [
  "pan",
  "queso",  # del bueno
  "té",
]
mostrar largo(compras)
```

```salida
3
```

Vale para cualquier cosa entre paréntesis, corchetes o llaves: mientras haya uno sin cerrar, la instrucción sigue abajo, más adentro que donde empezó.

`+` hace una lista nueva con los elementos de las dos:

```nova
dato hábiles = ["lunes", "martes"]
dato todos = hábiles + ["sábado"]
mostrar todos
```

```salida
["lunes", "martes", "sábado"]
```

En la biblioteca están las cuentas más comunes:

```nova
usar ordenar, suma, tramo de "listas"

dato notas = [7, 4, 9, 6]
mostrar ordenar(notas)
mostrar suma(notas) / largo(notas)
mostrar tramo(notas, 0, 2)
mostrar notas
```

```salida
[4, 6, 7, 9]
6.5
[7, 4]
[7, 4, 9, 6]
```

**Ninguna cambia la lista que recibe:** devuelven una nueva. Para quedarte con el resultado se escribe `cambiar notas a ordenar(notas)`.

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

Una acción es un bloque con nombre, para usarlo todas las veces que haga falta. Declara qué recibe y qué devuelve:

```nova
acción saludar(nombre: texto):
  mostrar "Hola, {nombre}"

acción doble(n: entero) devuelve entero:
  devolver n * 2

saludar("Ana")
mostrar doble(21)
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
acción factorial(n: entero) devuelve entero:
  si n <= 1:
    devolver 1
  devolver n * factorial(n - 1)

mostrar factorial(5)
```

```salida
120
```

Un parámetro puede tener un valor por defecto. Quien llama lo puede omitir:

```nova
acción saludar(nombre: texto, saludo: texto = "Hola"):
  mostrar "{saludo}, {nombre}"

saludar("Ana")
saludar("Leo", "Chau")
```

```salida
Hola, Ana
Chau, Leo
```

Van al final. El valor se escribe ahí mismo o en un dato `fijo` del nivel principal, como `puerto: entero = PUERTO`: no puede ser una cuenta ni algo que cambie.

**Con punto.** `precio.rebajar(10)` es otra forma de escribir `rebajar(precio, 10)`: lo que está a la izquierda es el primer valor. Vale para cualquier acción, tuya o del lenguaje:

```nova
acción rebajar(precio: decimal, porcentaje: decimal) devuelve decimal:
  devolver precio - precio * porcentaje / 100

dato precio = 2000
mostrar rebajar(precio, 10)
mostrar precio.rebajar(10)
mostrar precio.rebajar(10).rebajar(50)
```

```salida
1800
1800
900
```

Sirve para leer varios pasos de corrido, en el orden en que pasan. Si no entran en una línea, se corta antes de cada punto:

```nova
fijo limpio = "  Hola, Mundo  "
  .recortar()
  .minúsculas()
  .reemplazar(",", "")
mostrar limpio
```

```salida
hola mundo
```

## 9. Contratos

Un contrato escribe en el código lo que una acción espera y lo que promete.

```nova
acción descontar(precio: decimal, porcentaje: decimal) devuelve decimal:
  requiere porcentaje >= 0 y porcentaje <= 100
  asegura resultado <= precio
  devolver precio - precio * porcentaje / 100

mostrar descontar(5000, 20)
```

```salida
4000
```

- `requiere` es lo que debe cumplir quien la llama. Si falla, el error señala **la llamada**.
- `asegura` es lo que promete la acción. Si falla, el error señala **la acción**. `resultado` es el valor devuelto.

Van al principio de la acción, antes de cualquier otra instrucción.

El error muestra los valores que recibió la acción, menos los textos que se llaman clave, contraseña, password, secreto o token.

```nova error N501
acción mitad(n: entero) devuelve decimal:
  requiere n > 0
  devolver n / 2

mostrar mitad(-4)
```

Se comprueban al ejecutar, cada vez que se usa la acción. No demuestran que el programa sea correcto para todos los casos.

## 10. Estructuras

Una estructura agrupa datos relacionados:

```nova
estructura Persona:
  nombre: texto
  edad: entero

dato ana = Persona(nombre: "Ana", edad: 30)
cambiar ana.edad a 31

mostrar ana.edad
mostrar ana
```

```salida
31
Persona(nombre: "Ana", edad: 31)
```

Al crearla se completan todos los campos, por nombre y en cualquier orden. Los que tienen un valor por defecto se pueden omitir:

```nova
estructura Producto:
  nombre: texto
  precio: entero
  stock: entero = 0
  etiquetas: lista de texto = []

mostrar Producto(nombre: "Pan", precio: 900)
mostrar Producto(nombre: "Té", precio: 1200, stock: 8)
```

```salida
Producto(nombre: "Pan", precio: 900, stock: 0, etiquetas: [])
Producto(nombre: "Té", precio: 1200, stock: 8, etiquetas: [])
```

Se combinan con listas y con otras estructuras:

```nova
estructura Producto:
  nombre: texto
  precio: entero

estructura Pedido:
  cliente: texto
  productos: lista de Producto

acción total(pedido: Pedido) devuelve entero:
  dato suma = 0
  por cada p en pedido.productos:
    cambiar suma a suma + p.precio
  devolver suma

dato pedido = Pedido(cliente: "Leo", productos: [])
agregar Producto(nombre: "Pan", precio: 900) a pedido.productos
agregar Producto(nombre: "Queso", precio: 4000) a pedido.productos
cambiar pedido.productos[0].precio a 1000

mostrar "{pedido.cliente} debe {total(pedido)}"
```

```salida
Leo debe 5000
```

Igual que las listas, se copian al asignarlas. Dos estructuras son iguales (`==`) si todos sus campos lo son.

Un campo se puede llamar como quieras, incluso como una palabra del lenguaje. Un dato no: `y` ya quiere decir otra cosa.

```nova
estructura Punto:
  x: decimal
  y: decimal

dato p = Punto(x: 3, y: 4)
mostrar p.x + p.y
```

```salida
7
```

## 11. Opciones

Muchas veces un dato puede ser una de pocas cosas: un pedido está pendiente, pagado o cancelado. Si se guarda como texto, un día alguien escribe `"pagdo"` y nadie se entera. `opciones` define un tipo con las posibilidades exactas:

```nova
opciones Estado:
  pendiente
  pagado
  cancelado

dato estado = Estado.pendiente
cambiar estado a Estado.pagado
mostrar estado
```

```salida
pagado
```

Escribir una que no existe da error antes de ejecutar:

```nova error N307
opciones Estado:
  pendiente
  pagado
  cancelado

dato estado = Estado.pagdo
```

`según` dice qué hacer en cada caso:

```nova
opciones Luz:
  roja
  amarilla
  verde

acción consejo(luz: Luz) devuelve texto:
  según luz:
    caso roja, amarilla:
      devolver "Frená"
    caso verde:
      devolver "Seguí"

mostrar consejo(Luz.amarilla)
```

```salida
Frená
```

**Tienen que estar todas.** El día que agregues una opción, eterNova te marca cada `según` que se la olvidó:

```nova error N311
opciones Luz:
  roja
  amarilla
  verde

según Luz.roja:
  caso roja:
    mostrar "Frená"
  caso verde:
    mostrar "Seguí"
```

Si para las demás da lo mismo, `si no:` al final las cubre. Y si en un caso no hay nada que hacer, se escribe `nada`: un bloque no puede quedar vacío.

Cada opción puede llevar sus propios datos, y en el `caso` se nombran los que hacen falta:

```nova
opciones Pago:
  efectivo
  tarjeta(banco: texto, cuotas: entero = 1)
  transferencia(alias: texto)

acción describir(pago: Pago) devuelve texto:
  según pago:
    caso efectivo:
      devolver "en efectivo"
    caso tarjeta(cuotas):
      devolver "en {cuotas} cuotas"
    caso transferencia(alias):
      devolver "por transferencia a {alias}"

mostrar describir(Pago.efectivo)
mostrar describir(Pago.tarjeta(banco: "Nación", cuotas: 3))
mostrar Pago.tarjeta(banco: "Nación")
```

```salida
en efectivo
en 3 cuotas
tarjeta(banco: "Nación", cuotas: 1)
```

Las cuotas existen solo adentro del caso `tarjeta`: no hay forma de pedírselas a un pago en efectivo. Si el nombre ya está usado, `caso tarjeta(cuotas: c):` las trae como `c`.

Para preguntar por una sola está `es`:

```nova
opciones Estado:
  pendiente
  pagado(medio: texto)

estructura Pedido:
  cliente: texto
  estado: Estado = Estado.pendiente

dato pedido = Pedido(cliente: "Ana")
si pedido.estado es pendiente:
  mostrar "Falta pagar"

cambiar pedido.estado a Estado.pagado(medio: "efectivo")
mostrar pedido
```

```salida
Falta pagar
Pedido(cliente: "Ana", estado: pagado(medio: "efectivo"))
```

`según` también sirve con textos y números. Ahí el `si no` es obligatorio, porque nunca se pueden nombrar todos:

```nova
acción tipo_de_día(día: texto) devuelve texto:
  según día:
    caso "sábado", "domingo":
      devolver "descanso"
    si no:
      devolver "trabajo"

mostrar tipo_de_día("domingo")
mostrar tipo_de_día("lunes")
```

```salida
descanso
trabajo
```

Un `caso` es siempre un valor exacto, escrito ahí mismo o en un dato `fijo`: con `fijo ENTER = 13`, sirve `caso ENTER:`. Para comparar, como `nota > 6`, está `si`.

## 12. Valores opcionales

A veces no hay un valor: una búsqueda sin resultado, un dato sin completar. Ese caso se escribe con `opcional`, y la ausencia es `nada`.

```nova
acción buscar_edad(nombre: texto) devuelve opcional entero:
  si nombre == "Ana":
    devolver 30
  devolver nada

si hay edad = buscar_edad("Ana"):
  mostrar "Tiene {edad}"
si no:
  mostrar "No la encontré"

mostrar buscar_edad("Leo") si falta 0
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
acción saludo(nombres: diccionario de entero a texto, número: entero) devuelve texto:
  fijo nombre = nombres[número]
  si no hay nombre:
    devolver "No hay nadie con el {número}"
  si largo(nombre) > 8:
    devolver "Hola"
  devolver "Hola, {nombre}"

fijo socios = {1: "Ana", 2: "Maximiliano"}
mostrar saludo(socios, 1)
mostrar saludo(socios, 2)
mostrar saludo(socios, 3)
```

```salida
Hola, Ana
Hola
No hay nadie con el 3
```

Terminan `devolver`, `fallar`, `salir` y, en un bucle, `cortar` y `seguir`. Un dato del nivel principal que cambia adentro de una acción no se da por comprobado, porque puede cambiar entre medio: se guarda antes en un `fijo`.

En la biblioteca, lo que puede no encontrar nada devuelve un opcional:

```nova
usar posición de "listas"

dato turnos = ["Ana", "Leo", "Zoe"]
si hay lugar = posición(turnos, "Leo"):
  mostrar "Tiene {lugar} adelante"
```

```salida
Tiene 1 adelante
```

No se puede usar un opcional sin comprobarlo. Es el error que en otros lenguajes aparece recién al ejecutar, como "undefined is not an object":

```nova error N310
dato edad: opcional entero = nada
mostrar edad + 1
```

## 13. Diccionarios

Un diccionario guarda valores por clave. Las claves son textos o enteros.

```nova
dato edades = {"Ana": 30, "Leo": 25}
cambiar edades["Zoe"] a 41
cambiar edades["Ana"] a 31
quitar edades["Leo"]

mostrar edades
mostrar largo(edades)
mostrar contiene(edades, "Leo")

por cada nombre, edad en edades:
  mostrar "{nombre}: {edad}"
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
dato votos: diccionario de texto a entero = {}
por cada voto en ["rojo", "azul", "rojo"]:
  cambiar votos[voto] a (votos[voto] si falta 0) + 1
mostrar votos
```

```salida
{"rojo": 2, "azul": 1}
```

- `cambiar` agrega la clave si no existe. `quitar` no hace nada si no está.
- Se recorren en el orden en que se agregaron las claves.
- Se copian al asignarlos, como las listas.
- `claves(d)` y `valores(d)`, de `"listas"`, dan una lista. Para recorrerlo en orden alfabético: `por cada clave en ordenar(claves(d)):`.

## 14. Fallas

Hay dos clases de problemas:

- **Un error del programa**, como dividir por cero o pedir una posición que no existe. Se corrige en el código. Corta la ejecución y no se puede atender.
- **Una falla esperable**, como un texto que no es un número. Se atiende.

Una acción que puede fallar lo declara con `o falla`, y avisa con `fallar`:

```nova
acción extraer(saldo: entero, monto: entero) devuelve entero o falla:
  si monto > saldo:
    fallar "Saldo insuficiente: tenés {saldo}"
  devolver saldo - monto

intentar:
  mostrar extraer(1000, 300)
  mostrar extraer(1000, 5000)
si falla motivo:
  mostrar motivo
```

```salida
700
Saldo insuficiente: tenés 1000
```

Quien la usa tiene tres opciones, y está obligado a elegir una:

1. Un bloque `intentar` con su `si falla`. El nombre del motivo es opcional.
2. Un reemplazo: `extraer(1000, 5000) si falla 0`.
3. Declarar también `o falla`: la falla pasa a quien la llamó.

```nova
dato total = 0
por cada t en ["12", "ocho", "3"]:
  cambiar total a total + (entero(t) si falla 0)
mostrar total
```

```salida
15
```

```nova error N309
mostrar entero("12")
```

Lo que se hizo antes de la falla queda hecho.

## 15. Acciones como valores

A veces hay que decirle a otra acción qué hacer con cada elemento: con cuáles quedarse, qué sacar de cada uno, por qué ordenar. Se le pasa una acción corta, que se escribe con `con`:

```nova
usar filtrar, convertir de "listas"

estructura Persona:
  nombre: texto
  edad: entero

fijo personas = [
  Persona(nombre: "Ana", edad: 30),
  Persona(nombre: "Leo", edad: 12),
  Persona(nombre: "Zoe", edad: 41),
]

fijo mayores = personas.filtrar(con p: p.edad >= 18)
mostrar mayores.convertir(con p: p.nombre)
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
usar buscar, ordenar_por, agrupar, acumular de "listas"

estructura Producto:
  nombre: texto
  rubro: texto
  precio: entero

fijo productos = [
  Producto(nombre: "Queso", rubro: "fiambres", precio: 4000),
  Producto(nombre: "Pan", rubro: "panadería", precio: 900),
  Producto(nombre: "Jamón", rubro: "fiambres", precio: 5200),
]

si hay caro = productos.buscar(con p: p.precio > 3000):
  mostrar "El primero caro es {caro.nombre}"

por cada p en productos.ordenar_por(con p: p.precio):
  mostrar "{p.nombre}: {p.precio}"

por cada rubro, lista en productos.agrupar(con p: p.rubro):
  mostrar "{rubro} tiene {largo(lista)}"

mostrar productos.acumular(0, con total, p: total + p.precio)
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
usar filtrar de "listas"

acción es_par(n: entero) devuelve booleano:
  devolver n % 2 == 0

mostrar [1, 2, 3, 4].filtrar(es_par)
```

```salida
[2, 4]
```

Las que vienen con el lenguaje y las que pueden fallar no van solas, van adentro de una corta: `con t: largo(t)`, o `con t: entero(t) si falla 0`.

**Una acción tuya que recibe otra** tiene que decir qué forma tiene: qué recibe y qué devuelve.

```nova
acción tabla(filas: entero, cuenta: acción(entero) devuelve entero):
  por cada i desde 1 hasta filas:
    mostrar "{i} → {cuenta(i)}"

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
acción repetir_hasta(límite: entero, siguiente: acción() devuelve entero) devuelve entero:
  dato total = 0
  mientras total < límite:
    cambiar total a total + siguiente()
  devolver total

mostrar repetir_hasta(10, con nada: 4)
```

```salida
12
```

**Qué valor ve una acción corta.** De los datos locales se lleva una copia. Los del nivel principal los lee en el momento:

```nova
dato extra = 10

acción sumador(base: entero) devuelve acción(entero) devuelve entero:
  devolver con n: n + base + extra

fijo más_cinco = sumador(5)
mostrar más_cinco(1)
cambiar extra a 0
mostrar más_cinco(1)
```

```salida
16
6
```

## 16. Tipos variables

Se puede usar el lenguaje mucho tiempo sin este capítulo. Sirve para escribir una acción que ande con cualquier tipo, como las de `"listas"`:

```nova
acción último de A(xs: lista de A) devuelve opcional A:
  si largo(xs) == 0:
    devolver nada
  devolver xs[largo(xs) - 1]

mostrar último([4, 8]) si falta 0
mostrar último(["pan", "té"]) si falta "vacía"
```

```salida
8
té
```

`de A` quiere decir "para cualquier tipo, que acá se llama `A`". Al usarla se deduce: con una lista de enteros `A` es `entero`, y con una de textos, `texto`. Lo que devuelve sigue teniendo un tipo exacto.

Un valor de tipo `A` se puede guardar, pasar, devolver, mostrar y comparar con `==`. Nada más, porque puede ser cualquier cosa:

```nova error N303
acción sumar de A(a: A, b: A) devuelve A:
  devolver a + b

mostrar sumar(1, 2)
```

Las estructuras y las opciones también pueden tenerlos. El tipo completo se escribe `Página de texto`:

```nova
estructura Página de A:
  elementos: lista de A
  total: entero

acción resumen de A(p: Página de A) devuelve texto:
  devolver "{largo(p.elementos)} de {p.total}"

fijo nombres: Página de texto = Página(elementos: ["Ana", "Leo"], total: 40)
mostrar resumen(nombres)
```

```salida
2 de 40
```

Con dos tipos se escribe `de A a B`, como en `diccionario de texto a entero`:

```nova
opciones Resultado de A a B:
  bien(valor: A)
  mal(motivo: B)

acción dividir(a: entero, b: entero) devuelve Resultado de decimal a texto:
  si b == 0:
    devolver Resultado.mal(motivo: "no se divide por cero")
  devolver Resultado.bien(valor: a / b)

según dividir(7, 2):
  caso bien(valor):
    mostrar valor
  caso mal(motivo):
    mostrar motivo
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
fijo nombre = preguntar("¿Cómo te llamás?")
fijo edad = preguntar_entero("¿Cuántos años tenés?")
mostrar "{nombre}, el año que viene cumplís {edad + 1}"
```

```salida
Ana, el año que viene cumplís 31
```

En los decimales vale la coma o el punto decimal. `1.500` se rechaza, porque puede leerse como mil quinientos o como uno y medio.

## 18. Varios archivos

Un programa se puede repartir en varios archivos. Este es `precios.nova`:

```nova archivo: precios.nova
fijo iva = 21

acción con_iva(precio: entero) devuelve decimal:
  devolver precio + precio * iva / 100
```

Otro archivo de la misma carpeta toma lo que necesita con `usar`:

```nova
usar con_iva, iva de "precios.nova"

mostrar "IVA: {iva}%"
mostrar con_iva(1000)
```

```salida
IVA: 21%
1210
```

- Los `usar` van al principio del archivo.
- La ubicación se cuenta desde el archivo que la escribe: `"partes/precios.nova"`, `"../precios.nova"`.
- Se pueden traer acciones, estructuras y datos.
- Un dato de otro archivo se lee, pero no se cambia. Si hace falta cambiarlo, lo hace una acción de su archivo.
- Cada archivo se ejecuta una sola vez, antes que los que lo usan.
- Dos archivos pueden repetir nombres sin chocar.
- Dos archivos no se pueden usar entre sí. Lo que comparten va en un tercero.

Un nombre que empieza con `_` es privado: solo se usa en su archivo. Sirve para que nadie toque desde afuera lo que hay que cambiar con cuidado:

```nova archivo: caja.nova
dato _saldo = 100

acción saldo() devuelve entero:
  devolver _saldo

acción sacar(monto: entero):
  requiere monto <= _saldo
  cambiar _saldo a _saldo - monto
```

```nova
usar saldo, sacar de "caja.nova"

sacar(30)
mostrar saldo()
```

```salida
70
```

```nova error N301
usar _saldo de "caja.nova"
```

## 19. Pruebas

Una prueba comprueba que el programa haga lo que tiene que hacer. Se escribe una vez, y desde ahí avisa si un cambio rompió algo:

```nova probar
acción dividir(a: entero, b: entero) devuelve decimal o falla:
  si b == 0:
    fallar "no se puede dividir por cero"
  devolver a / b

prueba "divide":
  comprobar dividir(10, 4) == 2.5

prueba "no divide por cero":
  comprobar falla dividir(1, 0)

prueba "esta está mal a propósito":
  comprobar dividir(10, 2) == 4
```

`eternova probar principal.nova` las ejecuta y muestra:

```salida
principal.nova
  ✓ divide
  ✓ no divide por cero
  ✗ esta está mal a propósito

Error N503 en principal.nova, línea 13, columna 13

  13 |   comprobar dividir(10, 2) == 4
     |             ^^^^^^^^^^^^^^^^^^^

Problema: no se cumple: dividir(10, 2) == 4
Solución: a la izquierda dio 5 y a la derecha 4
Más detalle: eternova explicar N503

3 pruebas: 2 bien, 1 mal
```

- `comprobar` lleva una condición. `comprobar falla` se cumple si lo que sigue falla.
- Con el motivo al final, tiene que fallar por eso y no por otra cosa: `comprobar falla dividir(1, 0) con "no se puede dividir por cero"`.
- Para comparar con un texto de varias líneas va un bloque: `comprobar carta("Ana") == texto:`.
- Adentro de una prueba puede ir cualquier instrucción. Si algo falla y nadie lo atiende, la prueba sale mal.
- Al ejecutar o compilar el programa, las pruebas no se ejecutan: pueden quedar en el mismo archivo.
- `eternova probar`, sin nada, ejecuta las de todos los archivos de la carpeta.

**Cada prueba empieza de cero y no toca nada de verdad.** El programa se vuelve a ejecutar para cada una. Los archivos son de mentira y empiezan vacíos, `esperar` no espera (solo adelanta el reloj), internet no contesta y no hay nadie para responder preguntas: si el programa hace una, llega hasta ahí y sigue la prueba. Además da lo mismo en cualquier computadora: lo que sale al azar es siempre igual, y no hay diferencia horaria.

### Probar un programa que pregunta

Con `con respuestas` se le da lo que va a contestar la persona, y `pantalla()` dice todo lo que se vio:

```nova probar
usar pantalla de "pruebas"

dato total: entero = 0 guardado en "total.json"

mientras verdadero:
  fijo n = preguntar_entero("¿Cuánto sumo? (0 para terminar)")
  si n == 0:
    cortar
  cambiar total a total + n
mostrar "Van {total}"

prueba "suma lo que le dicen" con respuestas ["3", "cuatro", "4", "0"]:
  comprobar total == 7
  comprobar contiene(pantalla(), "Eso no es un número entero")

prueba "sigue desde lo que había" con archivos {"total.json": "10"}, respuestas ["5", "0"]:
  comprobar pantalla() == texto:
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

Van en cualquier orden, separados con coma. Los valores se escriben ahí mismo o en un dato `fijo`, porque el programa todavía no empezó. Para algo largo, como lo que contesta una web, conviene un `fijo` con un bloque `texto:`.

### Probar una web

`visitar` le hace un pedido al programa, sin abrir el navegador:

```nova probar
usar visitar de "pruebas"
usar redirigir de "web"

dato nombres = ["Leo"]

atender "GET /":
  devolver html "<p>{unir(nombres, ", ")}</p>"

atender "POST /anotar" con pedido:
  agregar (pedido.formulario["nombre"] si falta "?") a nombres
  devolver redirigir("/")

escuchar 3000

prueba "anota un nombre":
  comprobar visitar("POST /anotar", {"nombre": "Ana"}).estado == 303
  comprobar visitar("GET /").cuerpo == "<p>Leo, Ana</p>"

prueba "lo que no existe da 404":
  comprobar visitar("GET /otra").estado == 404
```

```salida
principal.nova
  ✓ anota un nombre
  ✓ lo que no existe da 404

2 pruebas: 2 bien
```

Después de la ruta van, en este orden y si hacen falta, el formulario, las cookies, las cabeceras y el cuerpo. Para mandar un JSON: `visitar("POST /productos", {}, {}, {}, a_json(nuevo))`. Al final pueden ir archivos, que la prueba crea antes con `escribir_archivo`: `{"foto": "gato.txt"}`. Devuelve la misma `Respuesta` que recibiría el navegador, con sus cookies. No se recuerdan de una visita a la otra: hay que pasarlas.

## 20. Guardar datos

Un programa se olvida de todo al terminar. Para que un dato recuerde su valor hasta la próxima vez se le agrega `guardado en`:

```nova
dato visitas: entero = 0 guardado en "visitas.json"

cambiar visitas a visitas + 1
mostrar "Visita número {visitas}"
```

```salida
Visita número 1
```

Si lo ejecutás de nuevo muestra `Visita número 2`. El `0` vale solo la primera vez, cuando el archivo todavía no existe.

Sirve también con listas, diccionarios, estructuras y opciones:

```nova
estructura Tarea:
  nombre: texto
  hecha: booleano = falso

dato tareas: lista de Tarea = [] guardado en "tareas.json"

agregar Tarea(nombre: "Comprar pan") a tareas
cambiar tareas[0].hecha a verdadero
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
- Va con `dato`, en el nivel principal y con el tipo escrito.

### Archivos

Para leer o escribir cualquier archivo de texto está la parte `"archivos"` de la biblioteca. Un archivo puede no estar o no dejarse leer, así que hay que [atenderlo](#14-fallas):

```nova
usar escribir_archivo, agregar_a_archivo, leer_archivo de "archivos"
usar renglones de "textos"

intentar:
  escribir_archivo("compras.txt", "pan\n")
  agregar_a_archivo("compras.txt", "queso\n")
  por cada compra en renglones(leer_archivo("compras.txt")):
    mostrar "- {compra}"
si falla motivo:
  mostrar motivo

mostrar leer_archivo("ayer.txt") si falla "Ayer no compré nada"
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
usar escribir_archivo, leer_archivo de "archivos"
usar renglones, letra_de de "textos"

fijo ventas = [["pan", "900"], ["queso", "4000"]]

intentar:
  dato planilla = "{letra_de(65279)}artículo;precio\n"
  por cada fila en ventas:
    cambiar planilla a planilla + unir(fila, ";") + "\n"
  escribir_archivo("ventas.csv", planilla)

  dato total = 0
  por cada i, renglón en renglones(leer_archivo("ventas.csv")):
    si i > 0:
      cambiar total a total + entero(separar(renglón, ";")[1])
  mostrar "Total: {total}"
si falla motivo:
  mostrar motivo
```

```salida
Total: 4900
```

`letra_de(65279)` es una marca que no se ve. Va al principio, y le avisa a Excel que el texto está en UTF-8: sin ella, los acentos salen mal. Al leer no hay que hacer nada: `leer_archivo` la saca.

### JSON

El JSON es el formato con el que se hablan los programas. `a_json` escribe un valor. `de_json ... como` lo lee, y comprueba que tenga la forma que esperás:

```nova
usar a_json, de_json de "json"
usar renglones de "textos"

estructura Producto:
  nombre: texto
  precio: entero
  stock: entero = 0

mostrar a_json(Producto(nombre: "Pan", precio: 900))

fijo recibidos = texto:
  \{"nombre": "Queso", "precio": 4000, "color": "amarillo"}
  \{"nombre": "Té", "precio": "caro"}
  \{"nombre": "Té"}

por cada recibido en renglones(recibidos):
  intentar:
    fijo p = de_json(recibido) como Producto
    mostrar "{p.nombre} a {p.precio}"
  si falla motivo:
    mostrar "No sirve: {motivo}"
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
usar crear_fecha, días_entre, sumar_días, fecha_larga, fecha_a_texto de "fechas"

intentar:
  fijo emisión = crear_fecha(2026, 12, 22)
  fijo vencimiento = crear_fecha(2027, 1, 10)
  mostrar "Vence el {fecha_larga(vencimiento)}"
  mostrar "Faltan {días_entre(emisión, vencimiento)} días"
  mostrar "El aviso sale el {fecha_a_texto(sumar_días(vencimiento, -3))}"
si falla motivo:
  mostrar motivo
```

```salida
Vence el domingo 10 de enero de 2027
Faltan 19 días
El aviso sale el 07/01/2027
```

La fecha de hoy es `hoy()`. `crear_fecha` puede fallar, porque hay fechas que no existen, como el 30 de febrero. Para leer la que escribió una persona está `fecha_de_texto`:

```nova
usar fecha_de_texto, fecha_iso de "fechas"

por cada t en ["5/3/2027", "2027-03-05", "30/2/2027", "mañana"]:
  intentar:
    mostrar fecha_iso(fecha_de_texto(t))
  si falla motivo:
    mostrar motivo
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
usar entero_al_azar, mezclar de "azar"
usar ordenar de "listas"

fijo dado = entero_al_azar(1, 6)
mostrar dado >= 1 y dado <= 6

fijo turnos = mezclar(["Zoe", "Ana", "Leo"])
mostrar ordenar(turnos)
```

```salida
verdadero
["Ana", "Leo", "Zoe"]
```

`entero_al_azar(1, 6)` puede dar cualquiera del 1 al 6, los dos incluidos. `decimal_al_azar()` da un número desde 0 y sin llegar a 1. `elegir(lista)` saca uno, y `mezclar(lista)` devuelve otra lista en cualquier orden.

### Sistema

`argumentos()` es lo que se escribió después del nombre del programa:

```nova archivo: saludar.nova
usar argumentos, salir de "sistema"

fijo nombres = argumentos()
si largo(nombres) == 0:
  mostrar "Decime a quién saludo"
  salir(1)

por cada nombre en nombres:
  mostrar "Hola, {nombre}"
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
usar variable de "sistema"

si hay clave = variable("CLAVE_CLIMA"):
  mostrar "Clave de {largo(clave)} letras"
si no:
  mostrar "Falta la variable CLAVE_CLIMA"
```

```salida
Falta la variable CLAVE_CLIMA
```

## 22. Internet

`pedir` trae lo que hay en una dirección. Este programa le pregunta la temperatura a [Open-Meteo](https://open-meteo.com), que no pide clave y es gratis para uso no comercial:

```nova revisar
usar pedir de "internet"
usar de_json de "json"

# Contesta mucho más: acá se nombra solo lo que hace falta.
estructura Actual:
  temperature_2m: decimal

estructura Clima:
  current: Actual

intentar:
  fijo r = pedir("https://api.open-meteo.com/v1/forecast", {"latitude": "-34.6", "longitude": "-58.4", "current": "temperature_2m"})
  si r.estado != 200:
    fallar "el servicio contestó {r.estado}"
  fijo clima = de_json(r.cuerpo) como Clima
  mostrar "En Buenos Aires hay {clima.current.temperature_2m} grados"
si falla motivo:
  mostrar "No se pudo saber: {motivo}"
```

- El diccionario es lo que va después del `?`. Es opcional, y los espacios y las tildes se codifican solos.
- Lo que devuelve tiene `estado`, `cabeceras` y `cuerpo`, que es un texto.
- Falla si no hay conexión, si la dirección está mal o si tarda más de 10 segundos.
- Un 404 **no** es una falla: el otro lado contestó. Por eso se mira el `estado`.
- **Mientras espera, el programa no hace otra cosa.** Una web tampoco atiende a nadie más en ese rato: si cada visita necesita el mismo dato, guardalo unos minutos en vez de pedirlo siempre.

`consultar` permite elegir todo. Lo que no se escribe queda como en `pedir`:

```nova revisar
usar consultar, Consulta de "internet"
usar a_json de "json"
usar variable de "sistema"

fijo clave = variable("CLAVE_VENTAS") si falta ""

intentar:
  fijo r = consultar(Consulta(
    dirección: "https://ejemplo.com/ventas",
    método: "POST",
    cabeceras: {"Content-Type": "application/json", "Authorization": "Bearer {clave}"},
    cuerpo: a_json({"total": 1500}),
    segundos: 30,
  ))
  mostrar r.estado
si falla motivo:
  mostrar motivo
```

Si el dato va en el medio de la dirección, `codificar` lo deja listo: `"https://api.com/ciudades/{codificar(nombre)}/clima"`.

Usa el programa `curl`, que ya viene con Windows 10 y 11, macOS y casi todos los Linux. Si no está, falla y lo dice.

## 23. Páginas HTML

El html es un tipo aparte. Los valores entre llaves se protegen solos: si un usuario escribe código, la página lo muestra como texto.

```nova
dato nombre = "<b>Ana</b>"
mostrar html "<p>Hola, {nombre}</p>"
```

```salida
<p>Hola, &lt;b&gt;Ana&lt;/b&gt;</p>
```

Un html dentro de otro se inserta tal cual, y una lista de html también. Así se arma una página por partes:

```nova
dato filas: lista de html = []
por cada producto en ["Pan", "Queso & jamón"]:
  agregar html "<li>{producto}</li>" a filas

mostrar html:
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

`atender` dice qué responder en cada dirección. `escuchar` inicia el servidor y va al final.

```nova pedido: GET /hola/Ana
atender "GET /":
  devolver html "<h1>Inicio</h1>"

atender "GET /hola/{nombre}":
  devolver html "<h1>Hola, {nombre}</h1>"

escuchar 3000
```

Queda atendiendo hasta que lo cortes con Ctrl+C. `http://localhost:3000/hola/Ana` responde:

```salida
<h1>Hola, Ana</h1>
```

Para leer lo que envió el visitante se agrega `con pedido`:

```nova pedido: POST /sumar a=2&b=tres
usar responder de "web"

atender "GET /":
  devolver html:
    <form method="post" action="/sumar">
      <input name="a"> + <input name="b">
      <button>Sumar</button>
    </form>

atender "POST /sumar" con pedido:
  intentar:
    fijo a = entero(pedido.formulario["a"] si falta "")
    fijo b = entero(pedido.formulario["b"] si falta "")
    devolver html "<p>Da {a + b}</p>"
  si falla motivo:
    devolver responder(400, html "<p>{motivo}</p>")

escuchar 3000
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
usar convertir de "listas"
usar redirigir de "web"

dato nombres: lista de texto = ["Leo"] guardado en "nombres.json"

atender "GET /":
  fijo filas = nombres.convertir(con n: html "<li>{n}</li>")
  devolver html:
    <ul>{filas}</ul>
    <form method="post" action="/anotar">
      <input name="nombre"> <button>Anotar</button>
    </form>

atender "POST /anotar" con pedido:
  agregar (pedido.formulario["nombre"] si falta "Alguien") a nombres
  devolver redirigir("/")

escuchar 3000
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
usar Cookie, redirigir de "web"

atender "GET /":
  dato respuesta = redirigir("/inicio")
  cambiar respuesta.cookies["tema"] a Cookie(valor: "oscuro", segundos: 3600)
  cambiar respuesta.cabeceras["Cache-Control"] a "no-cache"
  devolver respuesta

escuchar 3000
```

### Una API

Para contestar datos en vez de páginas, por ejemplo a un front hecho en React, está `json`. El contenido sale de [`a_json`](#20-guardar-datos):

```nova pedido: GET /api/productos
usar json de "web"
usar a_json de "json"

estructura Producto:
  nombre: texto
  precio: decimal

fijo productos = [Producto(nombre: "Yerba", precio: 3500), Producto(nombre: "Mate", precio: 12000.5)]

atender "GET /api/productos":
  devolver json(a_json(productos))

escuchar 3000
```

```salida
[{"nombre":"Yerba","precio":3500},{"nombre":"Mate","precio":12000.5}]
```

Lo que llega se lee con `de_json`. Si falta algo o no es del tipo que tiene que ser, el motivo ya dice qué corregir:

```nova pedido: POST /api/productos {"nombre":"Mate"}
usar json de "web"
usar a_json, de_json de "json"

estructura Producto:
  nombre: texto
  precio: decimal

dato productos: lista de Producto = [] guardado en "productos.json"

atender "POST /api/productos" con pedido:
  intentar:
    fijo nuevo = de_json(pedido.cuerpo) como Producto
    agregar nuevo a productos
    devolver json(a_json(nuevo), 201)
  si falla motivo:
    devolver json(a_json({"error": motivo}), 400)

escuchar 3000
```

A `{"nombre":"Mate"}` le falta el precio, así que responde esto, con el estado 400:

```salida
{"error":"falta \"precio\""}
```

Los errores que contesta el servidor solo, como una dirección que no existe, también le llegan en JSON a quien espera datos: `{"error":"Esta página no existe"}`.

### Estilos, imágenes y otros archivos

`publicar` entrega lo que haya en una carpeta. Si `publico/estilos.css` dice esto:

```css archivo: publico/estilos.css
h1 { color: darkgreen }
```

esta web lo entrega en `/estilos.css`:

```nova pedido: GET /estilos.css
publicar "publico"

atender "GET /":
  devolver html:
    <link rel="stylesheet" href="/estilos.css">
    <h1>Mi web</h1>

escuchar 3000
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
usar enviar_archivo, responder de "web"

atender "GET /informe":
  intentar:
    devolver enviar_archivo("ventas.csv", "ventas de diciembre.csv")
  si falla motivo:
    devolver responder(404, html "<p>{motivo}</p>")

escuchar 3000
```

```salida
día,total
1,1500
```

### Recibir archivos

Para que un formulario mande archivos tiene que llevar `enctype="multipart/form-data"`. `archivo_de` da el que llegó en un campo, y `guardar_subido` lo guarda:

```nova pedido: POST /foto foto=<gato.png>miau
usar archivo_de, guardar_subido, enviar_archivo, responder de "web"

atender "GET /":
  devolver html:
    <img src="/foto" alt="Mi foto">
    <form method="post" action="/foto" enctype="multipart/form-data">
      <input type="file" name="foto" accept="image/png">
      <button>Cambiar la foto</button>
    </form>

atender "GET /foto":
  devolver enviar_archivo("foto.png") si falla responder(404, html "")

atender "POST /foto" con pedido:
  si hay foto = archivo_de(pedido, "foto"):
    intentar:
      guardar_subido(foto, "foto.png")
      devolver html "<p>Guardé {foto.nombre}: {foto.tamaño} bytes</p>"
    si falla motivo:
      devolver responder(500, html "<p>{motivo}</p>")
  devolver responder(400, html "<p>Falta elegir una foto</p>")

escuchar 3000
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
usar json de "web"
usar a_json de "json"

permitir "http://localhost:5173"
permitir "https://mi-front.com"

dato sesiones = {"abc123": "Ana"}

atender "GET /api/yo" con pedido:
  fijo código = reemplazar(pedido.cabeceras["authorization"] si falta "", "Bearer ", "")
  si hay nombre = sesiones[código]:
    devolver json(a_json({"nombre": nombre}))
  devolver json(a_json({"error": "Falta ingresar"}), 401)

escuchar 3000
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

- La dirección va completa y sin barra al final. `permitir "*"` acepta cualquier web.
- **Las cookies no viajan entre webs.** Por eso el front guarda el código que le dieron al ingresar, y lo manda en `Authorization`.
- Si el front lo entrega el mismo programa, con `publicar "dist"`, no hace falta permitir nada.

### Verla desde otro aparato

`escuchar 3000` atiende solo a tu computadora. Para entrar desde el celular, o desde afuera de un contenedor, hay que decir que atienda a toda la red:

```nova
atender "GET /":
  devolver html "<h1>Hola</h1>"

escuchar 3000 en "0.0.0.0"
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

Viene con el lenguaje y se trae con `usar`, sin `.nova`. Lo que no traés no molesta: mientras no uses `suma` de `"listas"`, podés escribir una acción tuya que se llame `suma`.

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
usar cifrar_clave, clave_coincide de "seguridad"

fijo guardada = cifrar_clave("mi clave larga")
mostrar clave_coincide("mi clave larga", guardada)
mostrar clave_coincide("otra clave", guardada)
```

```salida
verdadero
falso
```

`código_secreto()` devuelve un texto imposible de adivinar, para reconocer una sesión. Lo que se guarda no es ese código sino su `huella`: siempre da lo mismo para el mismo texto, y no se puede volver atrás. Así, quien robe el archivo no puede entrar con lo que encuentre. Para claves no sirve, porque es demasiado rápida: probar millones no cuesta nada.

```nova
usar huella de "seguridad"
mostrar huella("abc")
mostrar huella("abc") == huella("abc ")
```

```salida
ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0
falso
```

`ahora()` devuelve los segundos desde 1970, para medir cuánto pasó.

## 26. Errores

Casi todos aparecen antes de ejecutar. Este programa:

```nova error N301
dato edad = 25
mostrar edda
```

muestra:

```terminal
Error N301 en principal.nova, línea 2, columna 9

  2 | mostrar edda
    |         ^^^^

Problema: "edda" no existe
Solución: ¿Quisiste decir "edad"?
Más detalle: eternova explicar N301
```

Para revisar sin ejecutar: `eternova revisar edad.nova`. Además de los errores, avisa de lo que anda pero parece un descuido:

```nova avisos
usar ordenar de "listas"

dato notas = [7, 4, 9]
ordenar(notas)
mostrar notas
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
| N401 | Dato usado antes de tener valor |
| N402 | Cuenta imposible |
| N403 | Recursión sin fin |
| N404 | Posición, clave o cantidad no válida |
| N405 | Falta una respuesta |
| N406 | Acá no se puede |
| N407 | No se pudo empezar a escuchar |
| N408 | Respuesta que no se puede enviar |
| N409 | Problema con los datos guardados |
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
dato  precio=1500
si precio>1000 :
     mostrar   "Caro"
```

```salida
dato precio = 1500
si precio > 1000:
  mostrar "Caro"
```

**Controlar todo antes de compartirlo:**

```bash
eternova probar
eternova revisar
eternova formatear --revisar
```

El primero ejecuta las [pruebas](#19-pruebas), el segundo busca [errores y avisos](#26-errores) y el tercero dice qué archivos están desparejos, sin cambiarlos. Los tres recorren la carpeta donde estás. También se les puede decir un archivo u otra carpeta, y terminan con código 1 si algo está mal.

**Escribir en VS Code.** La extensión pinta el código, marca los errores mientras escribís, da formato al guardar, completa los nombres y ejecuta con un botón. Trae eterNova adentro, así que no necesita nada más. En la carpeta del proyecto, `npm run editor` crea el archivo `eternova-<versión>.vsix` en `editor/vscode`. Se instala desde VS Code: en **Extensiones**, el menú de los tres puntos, **Instalar desde VSIX**.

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
| `let x = 1` | `dato x = 1` |
| `const x = 1` | `fijo x = 1` |
| `x = 2` | `cambiar x a 2` |
| `console.log(x)` | `mostrar x` |
| `` `Hola ${x}` `` | `"Hola {x}"` |
| `if / else if / else` | `si / si no si / si no` |
| `c ? 1 : 2` | `1 si c si no 2` |
| `&&`, `\|\|`, `!` | `y`, `o`, `no` |
| `for (const x of xs)` | `por cada x en xs:` |
| `for (const [i, x] of xs.entries())` | `por cada i, x en xs:` |
| `for (let i = 1; i <= 10; i++)` | `por cada i desde 1 hasta 10:` |
| `while (x)` | `mientras x:` |
| `break`, `continue` | `cortar`, `seguir` |
| `xs.push(1)` | `agregar 1 a xs` |
| `xs.length` | `largo(xs)` |
| `xs.includes(1)` | `contiene(xs, 1)` |
| `[...a, ...b]` | `a + b` |
| `xs.slice(1, 3)` | `tramo(xs, 1, 3)`, de `"listas"` |
| `xs.toSorted()` | `ordenar(xs)`, de `"listas"` |
| `Math.round(x)` | `redondear(x)` |
| `Math.trunc(a / b)` | `cociente(a, b)` |
| `Math.max(a, b)` | `máximo(a, b)`, de `"números"` |
| `n.toFixed(2)` | `con_formato(n, 2)`, de `"números"` |
| `function f(n: number): number` | `acción f(n: entero) devuelve entero:` |
| `return x` | `devolver x` |
| `function f(n = 1)` | `acción f(n: entero = 1):` |
| `xs.splice(0, 1)` | `quitar xs[0]` |
| `new Map([["a", 1]])` | `{"a": 1}` |
| `m.get("a")` | `m["a"]` |
| `m.set("a", 2)` | `cambiar m["a"] a 2` |
| `[...m.keys()]` | `claves(m)`, de `"listas"` |
| `null` | `nada` |
| `string \| null` | `opcional texto` |
| `x ?? 0` | `x si falta 0` |
| `if (!x) return` | `si no hay x: / devolver`. Después, `x` ya está |
| `if (x !== null)` | `si hay x:` |
| `try / catch (e)` | `intentar: / si falla e:` |
| `throw new Error("...")` | `fallar "..."` |
| `interface` / `type` | `estructura` |
| `type E = "a" \| "b"` | `opciones E:` |
| `switch (x) { case 1: }` | `según x: / caso 1:` |
| `x => x + 1`, `() => 1` | `con x: x + 1`, `con nada: 1` |
| `(n: number) => number` | `acción(entero) devuelve entero` |
| `xs.filter(x => x > 1)` | `xs.filtrar(con x: x > 1)`, de `"listas"` |
| `xs.map(x => x * 2)` | `xs.convertir(con x: x * 2)`, de `"listas"` |
| `xs.find(x => x > 1)`, `xs.findIndex(...)` | `xs.buscar(con x: x > 1)`, `xs.buscar_posición(...)`, de `"listas"` |
| `xs.reduce((t, x) => t + x, 0)` | `xs.acumular(0, con t, x: t + x)`, de `"listas"` |
| `function f<A>(x: A)` | `acción f de A(x: A)` |
| `s.trim()`, `s.toLowerCase()` | `recortar(s)`, `minúsculas(s)` |
| `s.split(",")` | `separar(s, ",")` |
| `xs.join(", ")` | `unir(xs, ", ")` |
| `s.replaceAll("a", "b")` | `reemplazar(s, "a", "b")` |
| `s.startsWith("a")` | `empieza_con(s, "a")` |
| `JSON.stringify(x)` | `a_json(x)`, de `"json"` |
| `JSON.parse(s)` | `de_json(s) como Tipo`, de `"json"` |
| `readFileSync("a.txt", "utf8")` | `leer_archivo("a.txt")`, de `"archivos"` |
| `localStorage` | `dato x: entero = 0 guardado en "x.json"` |
| `process.argv`, `process.env.CLAVE` | `argumentos()`, `variable("CLAVE")`, de `"sistema"` |
| `await fetch(url)` | `pedir(url)`, de `"internet"` |
| `Math.floor(Math.random() * 6) + 1` | `entero_al_azar(1, 6)`, de `"azar"` |
| `import { f } from "./a.js"` | `usar f de "a.nova"` |
| `app.get("/ver/:id", ...)` | `atender "GET /ver/{id}":` |
| `app.listen(3000)` | `escuchar 3000` |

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
| Paquetes de otros | Copiar el archivo `.nova` y traer lo que haga falta con `usar` |
| Conexiones abiertas (WebSockets) | Que la página pregunte cada tanto |

Los motivos están en la [especificación](especificacion.md#lo-que-queda-afuera).
