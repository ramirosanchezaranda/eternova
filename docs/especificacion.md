# Especificación de eterNova 1.0

Dice exactamente qué tiene que hacer eterNova, además de lo que ya hacía la 0.6, para estar completo. Es la referencia de los planes de [`docs/plans`](plans/README.md).

**Los ejemplos son pruebas.** `npm run progreso` ejecuta todos los de este documento y dice qué porcentaje anda. Debajo del título, **✓ Hecho** quiere decir que esa sección anda en los dos motores: `npm test` la vigila para que no se rompa. Se escribe a mano, al terminarla.

| Parte | Versión | Estado |
|---|---|---|
| [1. Escribir cómodo](#1-escribir-cómodo), [2. Tipos](#2-tipos-completos), [3. Datos](#3-datos-y-mundo-exterior), [6. Velocidad](#6-velocidad) | 0.9 | Anda, y está en el [manual](manual.md) |
| [4. Web](#4-web) | 0.10 | Anda, y está en el [manual](manual.md) |
| [5. Herramientas](#5-herramientas) | 0.11 | Anda, y está en el [manual](manual.md). Falta publicar el paquete |
| [7. Programas](#7-programas-de-la-10) | 1.0 | Los seis andan, y están en [`examples`](../examples/LEEME.md). Falta publicar |

## Qué significa "completo"

eterNova llega a la 1.0 cuando se cumplen las cuatro cosas:

1. `npm run progreso` y `npm run progreso -- --nativo` dan **100%**.
2. Los programas de la [parte 7](#7-programas-de-la-10) se escriben enteros en eterNova.
3. Alguien que no conoce el proyecto lo instala con un comando, escribe un programa y lo publica siguiendo el manual.
4. `npm test` y `npm run test:nativo` pasan en Windows y en Linux.

### Lo que queda afuera

Ningún lenguaje tiene todo. Esto no entra en la 1.0, a propósito:

| Afuera | Por qué |
|---|---|
| Clases y herencia | `estructura`, `opciones` y las acciones con punto cubren lo mismo con menos reglas. |
| Tareas a la vez (`async`, hilos) | Los pedidos se atienden de a uno. Simplifica mucho y alcanza para miles de pedidos por segundo. |
| Paquetes de terceros | Primero tiene que haber gente que los escriba. Por ahora se comparte copiando archivos. |
| Expresiones regulares | Son otro lenguaje adentro del lenguaje. `separar`, `posición` y `tramo` cubren lo común. |
| WebSockets y video en vivo | Necesitan atender a muchos a la vez. |
| Compilador escrito en eterNova | Lindo desafío, pero no le cambia nada a quien lo usa. |

## Reglas generales

- **No se rompe nada.** Todo programa de la 0.6 sigue andando igual. Los nombres de la biblioteca están libres mientras no se traigan: se puede escribir una acción propia que se llame `suma`. Las palabras nuevas valen como palabra del lenguaje solo en su lugar: un dato todavía puede llamarse `hasta`, `caso` u `opciones`. Hay dos excepciones: `según` pasa a ser palabra reservada, y lo que empieza con `_` deja de poder usarse desde otro archivo.
- **Los dos motores muestran lo mismo**, letra por letra, errores incluidos.
- **Cada error** tiene problema, solución y una explicación en `src/explain.ts`.
- **Nada de paquetes:** ni en el JavaScript que se ejecuta ni en el Rust generado.
- En los ejemplos, `nova error N311` quiere decir que el programa da ese error. Lo que sigue a `nova` se explica en [Cómo funciona](como-funciona.md#la-documentación-también-se-prueba).

Errores nuevos:

| Código | Título | Lo trae |
|---|---|---|
| N208 | Cortar o seguir fuera de un bucle | [1.3](#13-cortar-y-seguir) |
| N209 | Valor inicial no válido | [1.6](#16-valores-por-defecto) |
| N311 | Casos incompletos o repetidos | [2.1](#21-opciones) |
| N406 | Acá no se puede | [3.2](#32-archivos) |
| N409 | Problema con los datos guardados | [3.3](#33-datos-guardados) |
| N503 | No se cumplió una comprobación | [5.1](#51-pruebas) |
| N601 | Aviso: algo que no se usa | [5.3](#53-avisos) |
| N602 | Aviso: código que nunca se ejecuta | [5.3](#53-avisos) |
| N603 | Aviso: un dato que podría ser fijo | [5.3](#53-avisos) |

---

## 1. Escribir cómodo

Plan: [versión 0.9](plans/2026-12-22-0.9-cerrar-lo-adelantado.md).

### 1.1 Varias líneas

✓ Hecho

Mientras haya un `(`, `[` o `{` sin cerrar, la instrucción sigue en la línea de abajo. También sigue si la línea de abajo está más adentro y empieza con un punto ([1.7](#17-llamar-con-punto)).

- Las líneas que siguen van más adentro que la primera. La que empieza cerrando puede volver al nivel de la primera.
- Adentro puede haber comentarios y renglones vacíos.
- Se admite una coma de más antes de cerrar.
- Si falta cerrar, el error N201 señala el signo que quedó abierto, no el final del archivo.
- Un texto entre comillas sigue ocupando una sola línea. Para varias está el bloque `texto:`.

```nova
estructura Producto:
  nombre: texto
  precio: entero

dato productos = [
  Producto(nombre: "Pan", precio: 900), # el más pedido

  Producto(
    nombre: "Queso",
    precio: 4000,
  ),
]
mostrar largo(productos)
mostrar productos[1].precio
```

```salida
2
4000
```

```nova
dato stock = {
  "Pan": 12,
  "Queso": 3
}
acción hay_de(
  nombre: texto,
  mínimo: entero,
) devuelve booleano:
  devolver (stock[nombre] si falta 0) >= mínimo

si (hay_de("Pan", 5)
    y no hay_de("Queso", 5)):
  mostrar "Falta queso"
```

```salida
Falta queso
```

Una condición de `requiere` también puede ocupar varias líneas. El error la muestra en una sola:

```nova error N501
acción mitad(n: entero) devuelve decimal:
  requiere (n > 0
    y n < 100)
  devolver n / 2
mostrar mitad(200)
```

```nova error N201
dato notas = [7, 9
mostrar notas
```

```nova error N201
dato notas = [
  7,
  9
mostrar notas
```

### 1.2 Contar

✓ Hecho

`por cada i desde A hasta B:` recorre los enteros de A a B, **incluidos los dos**. `de a P` cambia el paso.

- A, B y P son enteros y se calculan una sola vez, al empezar.
- Sin `de a`, el paso es 1. Si A es mayor que B, no hace ninguna vuelta.
- Con un paso negativo cuenta hacia abajo.
- Un paso 0 da el error N404: `el paso no puede ser 0`.
- `i` no se puede cambiar adentro del bucle.

```nova
por cada i desde 1 hasta 3:
  mostrar i
por cada i desde 10 hasta 1 de a -4:
  mostrar i
por cada i desde 0 hasta 10 de a 5:
  mostrar i
por cada i desde 5 hasta 1:
  mostrar "nunca"
```

```salida
1
2
3
10
6
2
0
5
10
```

Los límites se calculan una vez:

```nova
dato fin = 3
por cada i desde 1 hasta fin:
  cambiar fin a 100
  mostrar i
dato desde = 7
mostrar desde
```

```salida
1
2
3
7
```

```nova error N404
dato paso = 0
por cada i desde 1 hasta 3 de a paso:
  mostrar i
```

```nova error N304
por cada i desde 1 hasta 3:
  cambiar i a 5
```

```nova error N303
por cada i desde 1 hasta 2.5:
  mostrar i
```

**Posición y elemento.** Con dos nombres, `por cada i, x en lista:` da también en qué lugar está, desde 0. Sirve con listas y con textos.

```nova
por cada i, fruta en ["pera", "uva"]:
  mostrar "{i + 1}. {fruta}"
dato letras = ""
por cada i, letra en "ñ🙂a":
  si letra == "🙂":
    seguir
  cambiar letras a letras + "{i}{letra} "
mostrar letras
por cada i, fila en [[1, 2], [3]]:
  por cada j, n en fila:
    mostrar "{i},{j}: {n}"
```

```salida
1. pera
2. uva
0ñ 2a 
0,0: 1
0,1: 2
1,0: 3
```

### 1.3 Cortar y seguir

✓ Hecho

`cortar` termina el bucle más cercano. `seguir` pasa a la vuelta siguiente. Van solos en su línea.

- Sirven en `mientras`, `repetir` y `por cada`.
- Fuera de un bucle dan el error N208.
- `mientras verdadero:` sin ningún `cortar` propio no termina nunca, así que después de él no hace falta `devolver`.

```nova
por cada n en [3, 8, 5, 9]:
  si n == 5:
    seguir
  si n > 8:
    cortar
  mostrar n
```

```salida
3
8
```

Solo afectan al bucle más cercano, también adentro de `intentar`:

```nova
por cada i desde 1 hasta 3:
  mientras verdadero:
    intentar:
      si entero("{i}") == 2:
        cortar
    si falla:
      mostrar "nunca"
    mostrar i
    cortar
```

```salida
1
3
```

```nova
por cada i desde 1 hasta 10 de a 3:
  si i == 4:
    seguir
  mostrar i
```

```salida
1
7
10
```

```nova
acción primer_cuadrado_mayor(límite: entero) devuelve entero:
  dato n = 1
  mientras verdadero:
    si n * n > límite:
      devolver n * n
    cambiar n a n + 1
mostrar primer_cuadrado_mayor(50)
```

```salida
64
```

```nova error N208
acción probar():
  cortar
probar()
```

```nova error N306
acción buscar() devuelve entero:
  mientras verdadero:
    cortar
mostrar buscar()
```

### 1.4 Elegir un valor

✓ Hecho

`A si condición si no B` vale A o B. Solo se calcula el que corresponde.

- Se pueden encadenar: `A si c1 si no B si c2 si no C`.
- `sino` vale igual que `si no`.
- A y B tienen que ser del mismo tipo, con las reglas de siempre: entero y decimal dan decimal; un valor y `nada` dan un opcional.
- Tiene la misma prioridad que `si falta` y `si falla`: la más baja.

```nova
dato edad = 20
mostrar "mayor" si edad >= 18 si no "menor"
dato nota = 7
mostrar "excelente" si nota > 8 si no "bien" si nota > 5 si no "a recuperar"
mostrar "{"abierto" si edad > 30 sino "cerrado"}"
mostrar (1 si edad > 30 si no 2.5) * 2
```

```salida
mayor
bien
cerrado
5
```

```nova
dato divisor = 0
mostrar 0 si divisor == 0 si no 10 / divisor
dato apodo: opcional texto = "Anita" si divisor == 0 si no nada
mostrar apodo si falta "sin apodo"
```

```salida
0
Anita
```

El valor elegido se copia, como siempre:

```nova
dato a = [1]
dato b = a si verdadero si no [2]
agregar 5 a b
mostrar a
mostrar b
```

```salida
[1]
[1, 5]
```

```nova error N303
dato x = 1 si verdadero si no "dos"
```

```nova error N201
dato x = 1 si verdadero
```

### 1.5 Textos y listas

✓ Hecho

**Recorrer un texto** da sus letras, una por una:

```nova
por cada letra en "añ🙂":
  mostrar letra
```

```salida
a
ñ
🙂
```

**Comparar textos** con `<`, `>`, `<=` y `>=` usa el orden de un diccionario en español: no importan las mayúsculas ni las tildes, y la `ñ` va después de la `n`. Si dos textos solo se diferencian en eso, decide el código de cada letra, así nunca quedan empatados dos textos distintos. El algoritmo está en el plan.

```nova
mostrar "ana" < "Beto"
mostrar "árbol" < "azul"
mostrar "nube" < "ñandú"
mostrar "ñandú" < "oso"
mostrar "Ana" == "ana"
mostrar "Ana" < "ana"
mostrar "casa" < "casamiento"
mostrar "10" < "9"
```

```salida
verdadero
verdadero
verdadero
verdadero
falso
verdadero
verdadero
verdadero
```

**Sumar listas** con `+` da una lista nueva. Las dos guardan el mismo tipo:

```nova
dato pares = [2, 4]
dato todos = [1] + pares + []
agregar 9 a todos
mostrar todos
mostrar pares
```

```salida
[1, 2, 4, 9]
[2, 4]
```

Adentro de la lista nueva también vale la regla de copiar:

```nova
dato filas = [[1]]
dato más = filas + [[2]]
agregar 7 a más[0]
mostrar más
mostrar filas
```

```salida
[[1, 7], [2]]
[[1]]
```

```nova error N303
mostrar [1] + ["a"]
```

```nova error N303
dato pares = [2, 4]
mostrar [1.5] + pares
```

```nova error N303
mostrar "a" < 1
```

### 1.6 Valores por defecto

✓ Hecho

Un parámetro o un campo puede tener un valor por defecto. Quien no lo escribe recibe ese.

- El valor es uno escrito ahí mismo: número, texto sin llaves, `verdadero`, `falso`, `nada`, una estructura o una opción creada con esos valores, o listas y diccionarios de ellos. Otra cosa da N209. También uno que nunca terminaría, porque para completarlo hace falta otro igual.
- **También sirve un dato `fijo` del nivel principal que valga algo así**, de ese archivo o de otro: `puerto: entero = PUERTO`. Lo mismo en los casos de `según` ([2.1](#21-opciones)) y en con qué empieza una prueba ([5.1](#51-pruebas)).
- Los parámetros con valor por defecto van al final. Si no, N209.
- En las estructuras puede ir en cualquier campo.
- Desde JavaScript (`load`) siempre se pasan todos los valores de una acción.

```nova
acción saludar(nombre: texto, saludo: texto = "Hola", veces: entero = 1):
  repetir veces veces:
    mostrar "{saludo}, {nombre}"
saludar("Ana")
saludar("Leo", "Chau")
saludar("Zoe", "Ey", 2)
```

```salida
Hola, Ana
Chau, Leo
Ey, Zoe
Ey, Zoe
```

```nova
estructura Config:
  puerto: entero = 3000
  nombre: texto
  etiquetas: lista de texto = []
  apodo: opcional texto = nada
  margen: decimal = -2

dato c = Config(nombre: "web")
agregar "nueva" a c.etiquetas
mostrar c
mostrar Config(nombre: "otra", puerto: 80)
```

```salida
Config(puerto: 3000, nombre: "web", etiquetas: ["nueva"], apodo: nada, margen: -2)
Config(puerto: 80, nombre: "otra", etiquetas: [], apodo: nada, margen: -2)
```

```nova
fijo base = 5
fijo medidas = [1, base]
fijo separación: decimal = 2

acción sumar(a: entero, b: entero = base) devuelve entero:
  devolver a + b

estructura Caja:
  lados: lista de entero = medidas
  margen: decimal = separación

mostrar sumar(1)
dato c = Caja()
agregar 9 a c.lados
mostrar c
mostrar medidas
```

```salida
6
Caja(lados: [1, 5, 9], margen: 2)
[1, 5]
```

Ese dato `fijo` ya vale desde el principio: una acción lo puede usar aunque se la llame antes de la línea que lo declara. Con cualquier otro dato es un error al ejecutar (N401).

```nova
acción saludar():
  mostrar "{SALUDO}, {unir(NOMBRES, " y ")}"

saludar()
fijo NOMBRES = ["Ana", "Leo"]
fijo SALUDO = "Hola"
```

```salida
Hola, Ana y Leo
```

```nova error N401
acción ver():
  mostrar total
ver()
fijo total = 2 + 3
```

```nova
estructura Dibujo:
  marco: Marco = Marco()
  fondo: Color = Color.de(nombre: BLANCO)

estructura Marco:
  ancho: entero = FINO
  color: Color = Color.de()

opciones Color:
  ninguno
  de(nombre: texto = "negro")

fijo FINO = 1
fijo BLANCO = "blanco"

acción describir(d: Dibujo = Dibujo()) devuelve texto:
  devolver "{d.marco} sobre {d.fondo}"

mostrar describir()
```

```salida
Marco(ancho: 1, color: de(nombre: "negro")) sobre de(nombre: "blanco")
```

```nova error N209
estructura Persona:
  nombre: texto
  hijos: lista de Persona = [Persona(nombre: "?")]
mostrar Persona(nombre: "Ana")
```

```nova error N209
dato base = 5
acción sumar(a: entero, b: entero = base) devuelve entero:
  devolver a + b
mostrar sumar(1)
```

```nova error N303
fijo separación: decimal = 2
acción doble(n: entero = separación) devuelve entero:
  devolver n * 2
mostrar doble()
```

```nova error N209
acción mal(a: entero = 1, b: entero):
  mostrar a + b
mal(1, 2)
```

```nova error N303
acción mal(a: entero = "uno"):
  mostrar a
mal()
```

```nova error N305
acción saludar(nombre: texto, saludo: texto = "Hola"):
  mostrar "{saludo}, {nombre}"
saludar()
```

### 1.7 Llamar con punto

✓ Hecho

`valor.acción(a, b)` es otra forma de escribir `acción(valor, a, b)`. Sirve con las acciones tuyas, las incluidas y las de la biblioteca, y permite leer una cadena de pasos de izquierda a derecha.

- El valor de la izquierda es el primer parámetro.
- Si la estructura tiene un campo con ese nombre que guarda una acción, se usa el campo ([2.3](#23-acciones-como-valores)).
- También sirve como instrucción: `ana.saludar()`.

```nova
estructura Persona:
  nombre: texto
  edad: entero

acción saludar(p: Persona, saludo: texto = "Hola"):
  mostrar "{saludo}, {p.nombre}"

acción cumplir(p: Persona) devuelve Persona:
  dato otra = p
  cambiar otra.edad a p.edad + 1
  devolver otra

dato ana = Persona(nombre: "Ana", edad: 30)
ana.saludar()
ana.cumplir().cumplir().saludar("Chau")
mostrar ana.cumplir().edad
mostrar ana.nombre.largo()
mostrar " Hola ".recortar().minúsculas()
mostrar [1, 2].largo()
```

```salida
Hola, Ana
Chau, Ana
31
3
hola
2
```

Una cadena larga se puede cortar antes de cada punto:

```nova
fijo limpio = "  Hola, Mundo  "
  .recortar()
  # los comentarios no molestan
  .minúsculas()
  .reemplazar(",", "")
mostrar limpio
```

```salida
hola mundo
```

```nova error N301
dato edad = 30
mostrar edad.duplicar()
```

```nova error N303
acción doble(n: entero) devuelve entero:
  devolver n * 2
mostrar "hola".doble()
```

### 1.8 Nombres privados

✓ Hecho

Un nombre que empieza con `_` solo se puede usar en su archivo. Traerlo con `usar` da N301, y la explicación dice que es privado.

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
mostrar _saldo
```

### 1.9 Campos con cualquier nombre

✓ Hecho

Los campos de una estructura pueden llamarse como palabras del lenguaje, porque van siempre después de un punto o antes de `:`. Así se puede escribir `p.x` y `p.y`.

- Un dato, un parámetro o una acción siguen sin poder (N204).
- Lo mismo vale para los datos de una opción ([2.1](#21-opciones)). En un `caso` hay que darles otro nombre: `caso punto(x, y: alto):`.

```nova
estructura Punto:
  x: decimal
  y: decimal

dato p = Punto(x: 1, y: 2)
cambiar p.y a p.y + 5
mostrar p
mostrar p.x + p.y
```

```salida
Punto(x: 1, y: 7)
8
```

```nova error N204
dato y = 2
```

### 1.10 Lo que ya se comprobó

✓ Hecho

Después de comprobar que un valor opcional está, se usa como uno común. No hace falta comprobarlo dos veces, ni meter el resto de la acción adentro de un `si hay`.

- **Dónde vale.** En lo que sigue de la misma condición: `si hay p y p.stock > 3:` y `si no hay p o p.stock == 0:`. Adentro del bloque, y en `mientras`. En `p.nombre si hay p si no "?"`. Y en lo que sigue después, si el otro camino termina en `devolver`, `fallar`, `cortar`, `seguir` o `salir`.
- `x != nada` y `x == nada` son lo mismo que `hay x` y `no hay x`.
- `requiere hay x` vale para el resto de la acción, y `comprobar hay x` para el resto de la prueba.
- Sirve con un dato y con un campo suyo, como `pedido.nota`. Lo que está en una lista o en un diccionario se guarda antes: `fijo p = productos[clave]`.
- **Si cambia, se olvida.** Después de `cambiar x a ...` vale lo que se le puso: si puede faltar, hay que comprobar de nuevo. Un bucle que lo cambia empieza sin saber nada.
- **Un dato del nivel principal que cambia adentro de alguna acción no se recuerda** (N310), porque entre medio lo puede cambiar cualquiera. Se guarda en un `fijo`, o se usa `si hay x:`, que se queda con una copia.

```nova
usar buscar de "listas"

estructura Producto:
  nombre: texto
  stock: entero
  nota: opcional texto = nada

acción vender(productos: lista de Producto, nombre: texto, cuántos: entero) devuelve texto o falla:
  dato p = productos.buscar(con x: x.nombre == nombre)
  si no hay p:
    fallar "no existe {nombre}"
  si p.stock < cuántos:
    fallar "quedan {p.stock}"
  cambiar p.stock a p.stock - cuántos
  si hay p.nota y largo(p.nota) > 3:
    devolver "{p.nombre}: quedan {p.stock} ({p.nota})"
  devolver "{p.nombre}: quedan {p.stock}"

fijo productos = [Producto(nombre: "Pan", stock: 5), Producto(nombre: "Té", stock: 2, nota: "verde")]
por cada nombre en ["Pan", "Té", "Queso"]:
  intentar:
    mostrar vender(productos, nombre, 2)
  si falla motivo:
    mostrar motivo
```

```salida
Pan: quedan 3
Té: quedan 0 (verde)
no existe Queso
```

```nova
acción más_largo(palabras: lista de texto) devuelve texto:
  dato mejor: opcional texto = nada
  por cada palabra en palabras:
    si no hay mejor o largo(palabra) > largo(mejor):
      cambiar mejor a palabra
  devolver mejor si hay mejor si no "ninguna"

mostrar más_largo(["té", "azúcar", "pan"])
mostrar más_largo([])
```

```salida
azúcar
ninguna
```

```nova error N310
acción ver(edades: diccionario de texto a entero):
  dato edad = edades["Ana"]
  si no hay edad:
    devolver
  cambiar edad a edades["Leo"]
  mostrar edad + 1
```

```nova error N310
dato turno: opcional texto = "Ana"

acción pasar():
  cambiar turno a nada

si hay turno y largo(turno) > 2:
  pasar()
```

### 1.11 Forma natural

✓ Hecho

Cada instrucción se puede escribir como una frase: `creemos un dato total que empieza en 0` es `dato total = 0`. Es la forma principal, la del manual y la de los ejemplos. La corta sigue andando, y se pueden mezclar.

- **Dicen lo mismo.** Cada frase se pasa a la forma corta antes de analizar el programa, así que los errores, la velocidad y los dos motores son los mismos. La [tabla del manual](manual.md#la-forma-corta) tiene todas.
- **Las frases son fijas.** Se puede elegir el verbo: `creemos`, `armemos`, `crear` y `armar` son lo mismo, y `función` es `acción`. Lo demás va como está.
- **Lo que vale, vale siempre.** `que vale 21` no cambia, y `que empieza en 21` puede cambiar. `y no cambia`, al final, es opcional.
- **Los verbos siguen libres como nombres.** `sumar(2, 3)` llama a una acción propia, y `leer = 1` es el error de siempre.
- **Lo que usa una frase de la biblioteca se trae solo:** `ordenemos`, `una lista ... con cada`, y las de archivos. Si el programa tiene otra acción con ese nombre, la frase lo avisa (N204).
- **Una frase que no existe** dice cuál se parece (N201), y las ayudas contestan en la forma en que está escrito el programa.
- `está vacía`, `está vacío`, `no está vacía` y `no es igual a` valen en las dos formas.
- `eternova formatear --natural` y `--corto` pasan un programa de una forma a la otra. Si algo fuera a cambiar, no lo toca.

```nova
armemos una estructura Producto que tiene:
  un nombre (texto)
  un precio (entero)
  un stock (entero) que empieza en 0

creemos una lista de Producto llamada productos

armemos una función etiqueta que recibe un producto (Producto) y devuelve un texto:
  devolver "{producto.nombre}: ${producto.precio}"

agreguemos Producto(nombre: "Pan", precio: 900) a productos
agreguemos Producto(nombre: "Queso", precio: 4000, stock: 3) a productos

creemos un dato total que empieza en 0
para cada producto de productos:
  sumemos producto.precio a total
si total es mayor que 1000 y productos no está vacía:
  mostremos "Son ${total}"

ordenemos productos por precio, de mayor a menor
mostremos etiqueta(productos[0])

armemos una lista sin_stock con cada p de productos que cumpla: p.stock == 0
armemos una lista nombres con p.nombre por cada p de sin_stock
mostremos nombres
```

```salida
Son $4900
Queso: $4000
["Pan"]
```

```nova
intentemos:
  borremos el archivo "no_existe.txt"
si falla por un motivo:
  mostremos "No se pudo"
repitamos 2 veces:
  mostremos "Hola"
```

```salida
No se pudo
Hola
Hola
```

```nova error N201
hagamos una lista de textos llamada nombres
```

```nova error N304
creemos un dato iva que vale 21 y no cambia
sumemos 1 a iva
```

---

## 2. Tipos completos

Plan: [versión 0.9](plans/2026-12-22-0.9-cerrar-lo-adelantado.md).

### 2.1 Opciones

✓ Hecho

`opciones` define un tipo que puede ser una de varias cosas. Cada una puede llevar sus propios datos.

- Se definen en el nivel principal, como las estructuras, y se traen de otro archivo con `usar`.
- Una opción puede ser el valor por defecto de un campo: `estado: Estado = Estado.pendiente`. Una estructura con todos sus campos escritos, también.
- Se crean con el nombre del tipo, un punto y la opción: `Pago.efectivo`, `Pago.tarjeta(cuotas: 3)`. Los datos van por nombre, se completan todos y pueden tener valor por defecto.
- Al mostrarlas se ve la opción sin el nombre del tipo: `tarjeta(cuotas: 3)`.
- Dos son iguales si son la misma opción con los mismos datos.
- No se modifican por partes: se guarda una nueva.
- Pueden contenerse a sí mismas, si alguna opción permite terminar. Si no, N308.

```nova
opciones Pago:
  efectivo
  tarjeta(número: texto, cuotas: entero = 1)

dato pago = Pago.efectivo
mostrar pago
cambiar pago a Pago.tarjeta(número: "4417", cuotas: 3)
mostrar pago
mostrar pago == Pago.tarjeta(cuotas: 3, número: "4417")
mostrar [Pago.efectivo, Pago.tarjeta(número: "1")]
```

```salida
efectivo
tarjeta(número: "4417", cuotas: 3)
verdadero
[efectivo, tarjeta(número: "1", cuotas: 1)]
```

**`según`** elige qué hacer. Cada `caso` nombra una opción y, entre paréntesis, los datos que quiere usar:

- Tienen que estar **todas** las opciones, o un `si no:` al final. Si falta una, N311 dice cuál. Si están todas y sobra el `si no`, también es N311.
- Un `caso` puede juntar varias opciones con coma, pero entonces no puede traer datos.
- Con `caso tarjeta(cuotas: c)` el dato se llama `c`: sirve si `cuotas` ya existe.
- Lo que trae un caso no se puede cambiar.
- `cortar` y `seguir` adentro de un `según` se refieren al bucle que lo contiene.
- **Un bloque no puede quedar vacío.** Si en un caso no hay nada que hacer, lleva `nada`. Sirve en cualquier bloque.

```nova
opciones Pago:
  efectivo
  tarjeta(número: texto, cuotas: entero)
  transferencia(banco: texto)

acción describir(pago: Pago) devuelve texto:
  según pago:
    caso efectivo:
      devolver "en efectivo"
    caso tarjeta(cuotas):
      devolver "en {cuotas} cuotas"
    caso transferencia(banco: b):
      devolver "desde {b}"

mostrar describir(Pago.efectivo)
mostrar describir(Pago.tarjeta(número: "4417", cuotas: 3))
mostrar describir(Pago.transferencia(banco: "Nación"))
```

```salida
en efectivo
en 3 cuotas
desde Nación
```

```nova
opciones Aviso:
  silencio
  correo(a: texto)

por cada aviso en [Aviso.silencio, Aviso.correo(a: "ana@mail.com")]:
  según aviso:
    caso silencio:
      nada
    caso correo(a: quién):
      mostrar "Aviso a {quién}"
```

```salida
Aviso a ana@mail.com
```

```nova error N201
si 1 == 1:
mostrar "falta el bloque"
```

`es` pregunta por una sola opción:

```nova
opciones Estado:
  pendiente
  pagado(monto: entero)
  cancelado

dato total = 0
por cada e en [Estado.pagado(monto: 10), Estado.cancelado, Estado.pendiente, Estado.pagado(monto: 5)]:
  si e es cancelado:
    seguir
  según e:
    caso pagado(monto):
      cambiar total a total + monto
    caso pendiente, cancelado:
      cortar
mostrar total
mostrar Estado.pendiente es pendiente y no (Estado.pendiente es pagado)
```

```salida
10
verdadero
```

Con textos, números y booleanos, los casos son valores escritos, o datos `fijo` que los tienen. Hace falta el `si no`, salvo con los booleanos si están los dos:

```nova
acción tipo_de_día(día: texto) devuelve texto:
  según día:
    caso "sábado", "domingo":
      devolver "descanso"
    si no:
      devolver "trabajo"
mostrar tipo_de_día("domingo")
mostrar tipo_de_día("lunes")

según 3 > 2:
  caso verdadero:
    mostrar "sí"
  caso falso:
    mostrar "no"
según -1:
  caso -1, 1:
    mostrar "uno"
  si no:
    mostrar "otro"

fijo ENTER = 13
según 13:
  caso 10, ENTER:
    mostrar "Enter"
  si no:
    mostrar "otra tecla"
```

```salida
descanso
trabajo
sí
uno
Enter
```

Una opción se puede contener a sí misma:

```nova
opciones Cuenta:
  número(valor: decimal)
  suma(a: Cuenta, b: Cuenta)
  producto(a: Cuenta, b: Cuenta)

acción calcular(c: Cuenta) devuelve decimal:
  según c:
    caso número(valor):
      devolver valor
    caso suma(a, b):
      devolver calcular(a) + calcular(b)
    caso producto(a, b):
      devolver calcular(a) * calcular(b)

fijo c = Cuenta.suma(a: Cuenta.número(valor: 2), b: Cuenta.producto(a: Cuenta.número(valor: 3), b: Cuenta.número(valor: 4)))
mostrar calcular(c)
mostrar c
```

```salida
14
suma(a: número(valor: 2), b: producto(a: número(valor: 3), b: número(valor: 4)))
```

```nova
opciones Estado:
  pendiente
  pagado(x: entero, y: entero = 1)
estructura Pedido:
  cliente: texto
  estado: Estado = Estado.pendiente
dato p = Pedido(cliente: "Ana")
mostrar p
cambiar p.estado a Estado.pagado(x: 5)
según p.estado:
  caso pagado(x, y: otro):
    mostrar x + otro
  caso pendiente:
    mostrar "nunca"
```

```salida
Pedido(cliente: "Ana", estado: pendiente)
6
```

```nova error N311
opciones Luz:
  roja
  amarilla
  verde
dato luz = Luz.roja
según luz:
  caso roja:
    mostrar "Frená"
  caso verde:
    mostrar "Seguí"
```

```nova error N311
según "a":
  caso "a":
    mostrar 1
  caso "a":
    mostrar 2
  si no:
    mostrar 3
```

```nova error N311
fijo ENTER = 13
según 13:
  caso 13, ENTER:
    mostrar 1
  si no:
    mostrar 2
```

```nova error N311
opciones Luz:
  roja
  verde
según Luz.roja:
  caso roja:
    mostrar 1
  caso verde:
    mostrar 2
  si no:
    mostrar 3
```

```nova error N307
opciones Luz:
  roja
  verde
mostrar Luz.azul
```

```nova error N307
opciones Pago:
  tarjeta(cuotas: entero)
mostrar Pago.tarjeta
```

```nova error N308
opciones Nodo:
  rama(izquierda: Nodo, derecha: Nodo)
```

```nova error N303
opciones Luz:
  roja
  verde
mostrar 5 es roja
```

### 2.2 Tipos variables

✓ Hecho

`de A` después del nombre hace que una acción sirva para cualquier tipo. `A` es un nombre que elegís vos y vale adentro de esa definición.

- Con dos, se escribe `de A a B`, como en `diccionario de texto a entero`. No hay más de dos.
- El tipo se deduce de los valores que se pasan. No se escribe al llamar.
- Cada variable tiene que aparecer en algún parámetro. Si no, N203.
- Con un valor de tipo `A` se puede: guardarlo, pasarlo, devolverlo, mostrarlo y compararlo con `==`. Nada más: `A` puede ser cualquier tipo. Otra cosa da N303.
- `A` no puede ser una acción. Tampoco un opcional, si la acción usa `opcional A` o `diccionario de ... a A`.

```nova
acción repetido de A(valor: A, veces: entero) devuelve lista de A:
  dato r: lista de A = []
  repetir veces veces:
    agregar valor a r
  devolver r

acción primero de A(xs: lista de A) devuelve opcional A:
  si largo(xs) == 0:
    devolver nada
  devolver xs[0]

mostrar repetido("ja", 3)
mostrar repetido([1], 2)
mostrar (primero([4, 5]) si falta 0) + 1
mostrar primero(["a"]) si falta "vacía"
```

```salida
["ja", "ja", "ja"]
[[1], [1]]
5
a
```

```nova
acción invertir_claves de A a B(d: diccionario de texto a A, otro: B) devuelve lista de A:
  dato r: lista de A = []
  por cada _, valor en d:
    si valor == valor:
      agregar valor a r
  mostrar "{otro}"
  devolver r
mostrar invertir_claves({"x": 1.5, "y": 2}, verdadero)
```

```salida
verdadero
[1.5, 2]
```

```nova error N303
acción sumar de A(a: A, b: A) devuelve A:
  devolver a + b
mostrar sumar(1, 2)
```

```nova error N303
acción iguales de A(a: A, b: A) devuelve booleano:
  devolver a == b
mostrar iguales(1, "1")
```

```nova error N203
acción vacía de A() devuelve lista de A:
  devolver []
```

### 2.3 Acciones como valores

✓ Hecho

Una acción se puede guardar, pasar y devolver. Su tipo se escribe `acción(texto, entero) devuelve booleano`; si no devuelve nada, `acción(texto)`.

Hay dos formas de obtener una:

- El **nombre** de una acción tuya, sin paréntesis: `es_mayor`.
- **`con x: cuenta`**, que crea una en el momento: recibe `x` y devuelve la cuenta. Con varios datos, `con a, b: a + b`. Si no recibe ninguno, `con nada: cuenta`. El cuerpo es una sola expresión.

Reglas:

- El nombre solo vale como acción donde se espera una. En otro lado sigue dando N301 (`es una acción: se usa así: doble(...)`), que es lo que ayuda a quien se olvidó los paréntesis.
- Los tipos de `con` se deducen del lugar donde se usa. Si no hay de dónde deducirlos, N303 pide escribirlos.
- `con` se lleva una **copia** de los datos locales que nombra. Los del nivel principal los lee en el momento.
- No sirven como valor las acciones que pueden fallar, las que tienen `de A` y las incluidas en el lenguaje: se envuelven con `con x: ...`. Usarlas igual da N303.
- No se comparan con `==` y no se ponen en el html. Al mostrarlas se ve `acción`.
- Si el campo de una estructura guarda una acción, se llama con punto: `botón.al_tocar("hola")`.
- Si no se cumple el `requiere` de una acción usada como valor, el error señala dónde se pasó.

```nova
acción aplicar(xs: lista de entero, f: acción(entero) devuelve entero) devuelve lista de entero:
  dato r: lista de entero = []
  por cada x en xs:
    agregar f(x) a r
  devolver r

acción doble(n: entero) devuelve entero:
  devolver n * 2

mostrar aplicar([1, 2, 3], doble)
mostrar aplicar([1, 2, 3], con n: n * n)
fijo sumar: acción(entero, entero) devuelve entero = con a, b: a + b
mostrar sumar(2, 3)
mostrar sumar
```

```salida
[2, 4, 6]
[1, 4, 9]
5
acción
```

```nova
dato vueltas = 0

acción contar() devuelve entero:
  cambiar vueltas a vueltas + 1
  devolver vueltas

acción dos_veces(f: acción() devuelve entero) devuelve entero:
  devolver f() + f()

mostrar dos_veces(contar)
mostrar dos_veces(con nada: vueltas * 10)
fijo saludo: acción() devuelve texto = con nada: "hola {vueltas}"
mostrar saludo()
```

```salida
3
40
hola 2
```

`con` copia lo local y lee en el momento lo del nivel principal:

```nova
dato extra = 10

acción sumador(cuánto: entero) devuelve acción(entero) devuelve entero:
  dato base = cuánto
  fijo f: acción(entero) devuelve entero = con n: n + base + extra
  cambiar base a 1000
  devolver f

fijo más_cinco = sumador(5)
mostrar más_cinco(1)
cambiar extra a 0
mostrar más_cinco(1)
```

```salida
16
6
```

```nova
estructura Botón:
  nombre: texto
  al_tocar: acción(texto)

acción avisar(quién: texto):
  mostrar "Tocó {quién}"

dato b = Botón(nombre: "Enviar", al_tocar: avisar)
b.al_tocar("Ana")
dato cuentas: lista de acción(entero) devuelve entero = [con n: n + 1, con n: n * 10]
mostrar cuentas[1](4)
por cada f en cuentas:
  mostrar f(1)
```

```salida
Tocó Ana
40
2
10
```

Junto con los tipos variables:

```nova
acción convertir de A a B(xs: lista de A, f: acción(A) devuelve B) devuelve lista de B:
  dato r: lista de B = []
  por cada x en xs:
    agregar f(x) a r
  devolver r

mostrar ["Ana", "Leandro"].convertir(con t: t.largo())
mostrar [1, 2].convertir(con n: "n{n}")
mostrar [1, 2].convertir(con n: [n, n]).convertir(con par: par.largo())
```

```salida
[3, 7]
["n1", "n2"]
[2, 2]
```

```nova error N303
fijo f = con n: n + 1
```

```nova error N303
acción leer(t: texto) devuelve entero o falla:
  devolver entero(t)
fijo f: acción(texto) devuelve entero = leer
```

```nova error N501
acción mitad(n: entero) devuelve entero:
  requiere n % 2 == 0
  devolver cociente(n, 2)
fijo f: acción(entero) devuelve entero = mitad
mostrar f(3)
```

```nova error N303
acción aplicar(f: acción(entero) devuelve entero):
  mostrar f(1)
aplicar(con a, b: a)
```

```nova error N403
dato f: acción(entero) devuelve entero = con n: n
cambiar f a con n: f(n) + 1
mostrar f(1)
```

### 2.4 Estructuras y opciones con tipos variables

✓ Hecho

`estructura Caja de A:` y `opciones Resultado de A a B:` sirven para cualquier tipo. El tipo completo se escribe `Caja de entero` o `Resultado de texto a entero`.

- Al crearlas, el tipo se deduce de los campos o del lugar donde se guardan. Si no alcanza, N303.
- Cada variable tiene que aparecer en algún campo. Si no, N203.

```nova
estructura Pila de A:
  elementos: lista de A = []

acción apilar de A(p: Pila de A, valor: A) devuelve Pila de A:
  dato otra = p
  agregar valor a otra.elementos
  devolver otra

acción tope de A(p: Pila de A) devuelve opcional A:
  fijo n = largo(p.elementos)
  devolver nada si n == 0 si no p.elementos[n - 1]

dato p: Pila de texto = Pila()
cambiar p a p.apilar("a").apilar("b")
mostrar p
mostrar p.tope() si falta "vacía"
```

```salida
Pila(elementos: ["a", "b"])
b
```

```nova
opciones Árbol de A:
  hoja
  rama(izquierda: Árbol de A, valor: A, derecha: Árbol de A)

acción contar de A(árbol: Árbol de A) devuelve entero:
  según árbol:
    caso hoja:
      devolver 0
    caso rama(izquierda, derecha):
      devolver contar(izquierda) + 1 + contar(derecha)

dato todo: Árbol de entero = Árbol.hoja
por cada n desde 1 hasta 3:
  cambiar todo a Árbol.rama(izquierda: todo, valor: n, derecha: Árbol.hoja)
mostrar contar(todo)
```

```salida
3
```

```nova
estructura Par de A a B:
  uno: A
  otro: B

fijo p = Par(uno: "edad", otro: 30)
mostrar p.otro + 1
fijo pares: lista de Par de texto a entero = [p]
mostrar pares[0].uno
```

```salida
31
edad
```

```nova error N303
estructura Caja de A:
  cosas: lista de A = []
dato c = Caja()
```

```nova error N203
estructura Caja de A:
  nombre: texto
```

```nova error N303
estructura Caja de A:
  valor: A
dato c: Caja de texto = Caja(valor: 5)
```

### 2.5 Listas

✓ Hecho

`usar filtrar, convertir de "listas"`. Todas devuelven algo nuevo: ninguna modifica la lista que recibe.

| Acción | Qué da |
|---|---|
| `filtrar(xs, cumple)` | Los elementos que cumplen |
| `convertir(xs, f)` | Una lista con el resultado de cada uno |
| `acumular(xs, inicial, f)` | Un solo valor: `f(acumulado, x)` con cada uno |
| `buscar(xs, cumple)` | El primero que cumple, opcional |
| `alguno(xs, cumple)`, `todos(xs, cumple)` | Un booleano |
| `contar(xs, cumple)` | Cuántos cumplen |
| `ordenar(xs)` | De menor a mayor. Solo enteros, decimales y textos |
| `ordenar_por(xs, clave)` | De menor a mayor según lo que devuelve `clave` |
| `invertir(xs)` | Al revés |
| `tramo(xs, desde, hasta)` | Desde una posición hasta otra, **sin incluir** la última. También con textos |
| `posición(xs, x)` | Dónde está por primera vez, opcional. También con textos |
| `buscar_posición(xs, cumple)` | Dónde está el primero que cumple, opcional. Para cambiarlo en la lista: `cambiar xs[i]...` |
| `insertar(xs, posición, x)` | Con uno más en ese lugar. Requiere una posición de 0 a `largo(xs)` |
| `suma(xs)` | La suma. De enteros da entero |
| `mayor(xs)`, `menor(xs)` | Opcional, porque la lista puede estar vacía |
| `sin_repetir(xs)` | Deja el primero de cada uno |
| `agrupar(xs, clave)` | Un diccionario de texto a lista |
| `claves(d)`, `valores(d)` | Las claves de un diccionario, o sus valores, en el orden en que están |

- El orden es estable: dos elementos iguales quedan como estaban.
- `tramo` no falla: si los límites se pasan, da lo que haya.
- `posición` y `tramo` cuentan letras, no bytes.

```nova
usar filtrar, convertir, acumular, buscar, alguno, todos, contar de "listas"

estructura Persona:
  nombre: texto
  edad: entero

fijo personas = [
  Persona(nombre: "Ana", edad: 30),
  Persona(nombre: "Leo", edad: 12),
  Persona(nombre: "Zoe", edad: 41),
]
mostrar personas.filtrar(con p: p.edad >= 18).convertir(con p: p.nombre)
mostrar personas.acumular(0, con total, p: total + p.edad)
si hay menor = personas.buscar(con p: p.edad < 18):
  mostrar menor.nombre
mostrar personas.alguno(con p: p.edad > 40)
mostrar personas.todos(con p: p.edad > 18)
mostrar personas.contar(con p: p.edad > 18)
```

```salida
["Ana", "Zoe"]
83
Leo
verdadero
falso
2
```

```nova
usar ordenar, ordenar_por, invertir, tramo, posición, suma, mayor, menor, sin_repetir, agrupar de "listas"

mostrar ordenar([3, 1, 2])
mostrar ordenar(["oso", "Ñandú", "árbol", "nube"])
mostrar ["aaa", "b", "cc", "d"].ordenar_por(con t: largo(t))
mostrar invertir([1, 2, 3])
mostrar tramo([10, 20, 30, 40], 1, 3)
mostrar tramo("añ🙂o", 1, 3)
mostrar tramo([1, 2], -5, 99)
mostrar tramo([1, 2], 2, 1)
mostrar posición(["a", "b", "b"], "b") si falta -1
mostrar posición("añ🙂o", "o") si falta -1
mostrar posición([1], 5) si falta -1
mostrar suma([1, 2, 3])
mostrar suma([0.5, 1])
mostrar mayor([3, 9, 2]) si falta 0
mostrar menor(["pera", "Ajo"]) si falta ""
mostrar sin_repetir([1, 2, 1, 3, 2])
mostrar agrupar(["ana", "leo", "alma"], con t: tramo(t, 0, 1))
dato vacía: lista de entero = []
mostrar suma(vacía)
mostrar mayor(vacía) si falta -1
```

```salida
[1, 2, 3]
["árbol", "nube", "Ñandú", "oso"]
["b", "d", "cc", "aaa"]
[3, 2, 1]
[20, 30]
ñ🙂
[1, 2]
[]
1
3
-1
6
1.5
9
Ajo
[1, 2, 3]
{"a": ["ana", "alma"], "l": ["leo"]}
0
-1
```

```nova
usar buscar_posición, insertar, claves, valores, ordenar de "listas"

estructura Tarea:
  nombre: texto
  hecha: booleano = falso

dato tareas = [Tarea(nombre: "Pan"), Tarea(nombre: "Té")]
si hay i = tareas.buscar_posición(con t: t.nombre == "Té"):
  cambiar tareas[i].hecha a verdadero
mostrar tareas
mostrar tareas.buscar_posición(con t: t.nombre == "Mate") si falta -1
mostrar insertar([1, 2], 0, 9)
mostrar insertar([1, 2], 1, 9)
mostrar insertar([1, 2], 2, 9)
fijo precios = {"té": 1200, "pan": 900}
mostrar claves(precios)
mostrar valores(precios)
mostrar ordenar(claves({3: "c", 1: "a"}))
```

```salida
[Tarea(nombre: "Pan", hecha: falso), Tarea(nombre: "Té", hecha: verdadero)]
-1
[9, 1, 2]
[1, 9, 2]
[1, 2, 9]
["té", "pan"]
[1200, 900]
[1, 3]
```

```nova error N501
usar insertar de "listas"
mostrar insertar([1, 2], 3, 9)
```

```nova error N303
usar ordenar de "listas"
mostrar ordenar([verdadero, falso])
```

### 2.6 Textos y números

✓ Hecho

Los textos admiten una secuencia más: `\r`, el retorno de carro que usan los archivos de Windows.

`usar mayúsculas de "textos"`:

| Acción | Qué da |
|---|---|
| `mayúsculas(t)` | Todo en mayúsculas |
| `sin_tildes(t)` | `"Ñandú árbol"` → `"Nandu arbol"` |
| `repetir_texto(t, veces)` | El texto varias veces |
| `completar(t, ancho, relleno)` | Agrega adelante hasta llegar al ancho: `completar("7", 3, "0")` → `"007"` |
| `completar_al_final(t, ancho, relleno)` | Lo mismo, pero atrás: para alinear una columna |
| `renglones(t)` | Lista con cada renglón, sin el vacío del final |
| `código_de(letra)` | Su número en Unicode |
| `letra_de(código)` | La letra de ese número. Puede fallar |

`usar raíz de "números"`:

| Acción | Qué da |
|---|---|
| `absoluto(n)`, `máximo(a, b)`, `mínimo(a, b)` | De enteros dan entero |
| `piso(n)`, `techo(n)` | El entero de abajo, o el de arriba |
| `raíz(n)` | Raíz cuadrada. Requiere `n >= 0` |
| `potencia(base, exponente)` | Con exponente entero. De un decimal o con exponente negativo da decimal |
| `con_formato(n, decimales)` | `"1.234,50"`: como se escribe en español |
| `seno(n)`, `coseno(n)`, `tangente(n)`, `arcotangente(n)` | En radianes. `a_json`, que muestra todas las cifras, puede variar en la última entre motores |
| `logaritmo(n)`, `exponencial(n)` | El logaritmo natural, y su inversa. Lo mismo con la última cifra |
| `pi` | 3.14159265358979 |

`raíz` de un negativo y `logaritmo` de 0 o de un negativo dan N402.

```nova
usar mayúsculas, sin_tildes, repetir_texto, completar, completar_al_final, renglones, código_de, letra_de de "textos"

mostrar mayúsculas("añil")
mostrar sin_tildes("Ñandú árbol")
mostrar repetir_texto("ab", 3)
mostrar completar("7", 3, "0")
mostrar completar("1234", 3, "0")
mostrar completar_al_final("ñu", 5, ".") + "|" + completar_al_final("largo", 3, ".")
mostrar renglones("a\nb\n")
mostrar código_de("ñ")
mostrar letra_de(241) si falla "?"
mostrar letra_de(-1) si falla "?"
```

```salida
AÑIL
Nandu arbol
ababab
007
1234
ñu...|largo
["a", "b"]
241
ñ
?
```

```nova
usar absoluto, máximo, mínimo, piso, techo, raíz, potencia, con_formato, pi de "números"

mostrar absoluto(-5)
mostrar absoluto(-2.5)
mostrar máximo(3, 9)
mostrar mínimo(3, 2.5)
mostrar piso(-2.5)
mostrar techo(2.1)
mostrar raíz(2)
mostrar potencia(2, 10)
mostrar potencia(2, -1)
mostrar potencia(1.5, 2)
mostrar con_formato(1234567.891, 2)
mostrar con_formato(-0.5, 0)
mostrar con_formato(1000, 0)
mostrar pi
```

```salida
5
2.5
9
2.5
-3
3
1.4142135623731
1024
0.5
2.25
1.234.567,89
-1
1.000
3.14159265358979
```

```nova
usar seno, coseno, tangente, arcotangente, logaritmo, exponencial, pi de "números"

mostrar seno(pi / 6)
mostrar coseno(0)
mostrar tangente(pi / 4)
mostrar arcotangente(1) * 4
mostrar logaritmo(10)
mostrar exponencial(1)
```

```salida
0.5
1
1
3.14159265358979
2.30258509299405
2.71828182845905
```

```nova error N402
usar logaritmo de "números"
mostrar logaritmo(0)
```

### 2.7 Permisos

✓ Hecho

Una acción puede decir qué usa del mundo de afuera. Si después usa otra cosa, el programa no se ejecuta.

- Va al final del encabezado: `que recibe un nombre (texto) y usa archivos:`. En la forma corta, `acción guardar(nombre: texto) usa archivos:`, después de `devuelve` y de `o falla`.
- Los permisos son `archivos`, `internet` y `preguntas`. Van varios separados con coma: `usa archivos, internet`, o `usa archivos e internet`. `no usa nada` (en la corta, `usa nada`) es que solo calcula.
- **Es opcional.** Una acción que no dice nada anda como siempre.
- **Cuenta todo lo que se llama desde ahí**, también a través de otras acciones, de otros archivos y de la biblioteca. El error señala por dónde (N312).
- `archivos` incluye cambiar un dato `guardado en`. Mostrar en la pantalla, la hora, el azar y la configuración no llevan permiso.
- Una acción que llega como valor cuenta donde se la nombra, no donde se la llama: el permiso lo necesita quien la pasa.
- Decir de más no es un error.

```nova
armemos una función guardar que recibe un nombre (texto), puede fallar y usa archivos:
  escribamos nombre en el archivo "nombre.txt"

armemos una función doble que recibe un n (entero) y devuelve un entero y no usa nada:
  devolvamos n * 2

intentemos:
  guardar("Ana")
si falla:
  mostremos "No se pudo"
mostremos doble(21)
```

```salida
42
```

```nova error N312
traigamos pedir de "internet"

armemos una función avisar que recibe un texto_corto (texto) y puede fallar:
  mostremos pedir("https://ejemplo.com/{texto_corto}").cuerpo

armemos una función guardar que recibe un nombre (texto), puede fallar y usa archivos:
  escribamos nombre en el archivo "nombre.txt"
  avisar(nombre)
```

```nova error N312
creemos un dato visitas (entero) que empieza en 0, guardado en "visitas.json"
acción contar() usa nada:
  cambiar visitas a visitas + 1
contar()
```

```nova error N201
acción guardar() usa disco:
  mostrar 1
```

### 2.8 Límites

✓ Hecho

Un número puede decir entre qué valores está: `una edad (entero entre 0 y 120)`, o `un stock (entero desde 0)` si no tiene un máximo.

- Vale en los datos, en los parámetros y en los campos de estructuras y opciones, con `entero`, `decimal` y sus opcionales. En la forma corta, `edad: entero entre 0 y 120`. Los dos extremos están incluidos y se escriben ahí mismo.
- El tipo sigue siendo `entero` o `decimal`: se suma, se compara y se pasa igual que siempre.
- **Un valor escrito** que se pasa da error antes de ejecutar (N313).
- **Uno que se calcula** se controla al guardarlo, cada vez, y el programa se detiene ahí (N410). En un parámetro es como un `requiere`: el error señala la llamada (N501).
- **Lo que llega de afuera** también: `de_json` falla y dice qué campo, y se puede atender. Un archivo `guardado en` que no cumple da N409.
- No va en una lista ni en lo que devuelve una acción: para eso están las estructuras y `asegura`.

```nova
armemos una estructura Persona que tiene:
  un nombre (texto)
  una edad (entero entre 0 y 120)

armemos una función cumplir que recibe una persona (Persona) y devuelve una Persona:
  creemos un dato otra que empieza en persona
  sumemos 1 a otra.edad
  devolver otra

creemos un dato temperatura (decimal entre -10 y 40.5) que empieza en 40.5
mostremos temperatura
mostremos cumplir(Persona(nombre: "Ana", edad: 119))
```

```salida
40.5
Persona(nombre: "Ana", edad: 120)
```

```nova error N410
creemos un dato stock (entero desde 0) que empieza en 1
restemos 2 de stock
```

```nova error N313
estructura Persona:
  edad: entero entre 0 y 120
mostrar Persona(edad: 130)
```

```nova error N501
acción pagar(cuotas: entero entre 1 y 12):
  mostrar cuotas
fijo pedidas = 6 * 3
pagar(pedidas)
```

```nova
usar de_json de "json"
estructura Persona:
  edad: entero entre 0 y 120
  hijos: opcional entero desde 0
intentar:
  mostrar de_json("\{\"edad\": 200}") como Persona
si falla motivo:
  mostrar motivo
intentar:
  mostrar de_json("\{\"edad\": 20, \"hijos\": -1}") como Persona
si falla motivo:
  mostrar motivo
mostrar de_json("\{\"edad\": 20}") como Persona si falla Persona(edad: 0, hijos: nada)
```

```salida
edad tiene que ser un entero entre 0 y 120
hijos tiene que ser un entero desde 0
Persona(edad: 20, hijos: nada)
```

```nova error N203
dato notas: lista de entero entre 0 y 10 = [7]
```

---

## 3. Datos y mundo exterior

Plan: [versión 0.9](plans/2026-12-22-0.9-cerrar-lo-adelantado.md).

### 3.1 JSON

✓ Hecho

`usar a_json, de_json de "json"`.

- `a_json(valor)` da el texto en una línea. `a_json_legible(valor)` lo da con dos espacios por nivel.
- `de_json(texto) como Tipo` lee un texto y comprueba que tenga esa forma. Puede fallar, y el motivo dice qué está mal y dónde.
- Sirven con todo, menos html y acciones (N303).

| eterNova | JSON |
|---|---|
| `texto`, `entero`, `decimal`, `booleano` | igual; los decimales con todas sus cifras |
| `lista de A` | `[...]` |
| `diccionario de ... a A` | `{...}`; las claves enteras van entre comillas |
| Estructura | `{"campo": valor}`, en el orden de la definición |
| `nada` | un campo se omite; en una lista va `null` |
| Opción sin datos | `"efectivo"` |
| Opción con datos | `{"tarjeta": {"cuotas": 3}}` |

Al leer:

- Los campos de más se ignoran. Si uno está repetido, vale el último.
- Si falta un campo se usa su valor por defecto, o `nada` si es opcional. Si no tiene ninguno, falla.
- `30.0` y `3e1` valen como entero; `30.5` no.
- Se admiten hasta 100 niveles.

```nova
usar a_json, a_json_legible, de_json de "json"

estructura Persona:
  nombre: texto
  edad: entero
  apodo: opcional texto = nada
  notas: lista de decimal = []

fijo ana = Persona(nombre: "Ana \"la\" Paz", edad: 30, notas: [7.5, 10])
fijo t = a_json(ana)
mostrar t
mostrar (de_json(t) como Persona si falla Persona(nombre: "", edad: 0)) == ana
mostrar a_json([nada, 0.1 + 0.2])
mostrar a_json({1: "a\nb", 2: "ñ🙂"})
mostrar a_json_legible({"vacía": [], "llena": [1, 2]})
```

```salida
{"nombre":"Ana \"la\" Paz","edad":30,"notas":[7.5,10]}
verdadero
[null,0.30000000000000004]
{"1":"a\nb","2":"ñ🙂"}
{
  "vacía": [],
  "llena": [
    1,
    2
  ]
}
```

```nova
usar a_json, de_json de "json"

opciones Pago:
  efectivo
  tarjeta(cuotas: entero, banco: texto = "Nación")

fijo pagos = [Pago.efectivo, Pago.tarjeta(cuotas: 3)]
mostrar a_json(pagos)
mostrar de_json("[\"efectivo\", \{\"tarjeta\": \{\"cuotas\": 6}}]") como lista de Pago si falla []
```

```salida
["efectivo",{"tarjeta":{"cuotas":3,"banco":"Nación"}}]
[efectivo, tarjeta(cuotas: 6, banco: "Nación")]
```

```nova
usar de_json de "json"

estructura Persona:
  nombre: texto
  edad: entero

opciones Luz:
  roja
  verde

acción probar(t: texto):
  intentar:
    mostrar de_json(t) como lista de Persona
  si falla motivo:
    mostrar motivo

probar("[\{\"nombre\": \"Ana\", \"edad\": 3e1, \"otra\": true}]")
probar("[\{\"nombre\": \"Ana\"}]")
probar("[\{\"nombre\": \"Ana\", \"edad\": \"30\"}]")
probar("[\{\"nombre\": \"Ana\", \"edad\": 30.5}]")
probar("[\{\"nombre\": 5, \"edad\": 30}]")
probar("\{}")
probar("[1,]")
probar("")
intentar:
  mostrar de_json("\{\"pan\": \{\"a b\": 1}}") como diccionario de texto a diccionario de texto a booleano
si falla motivo:
  mostrar motivo
intentar:
  mostrar de_json("\"azul\"") como Luz
si falla motivo:
  mostrar motivo
```

```salida
[Persona(nombre: "Ana", edad: 30)]
falta "edad" en [0]
[0].edad tiene que ser un entero
[0].edad tiene que ser un entero
[0].nombre tiene que ser un texto
tiene que ser una lista
el JSON está mal escrito en la posición 3
el JSON está mal escrito en la posición 0
pan["a b"] tiene que ser verdadero o falso (true o false)
tiene que ser una de estas opciones: roja, verde
```

```nova error N201
usar de_json de "json"
mostrar de_json("1") si falla 0
```

```nova error N303
usar a_json de "json"
mostrar a_json(html "<b>x</b>")
```

```nova error N309
usar de_json de "json"
mostrar de_json("1") como entero
```

### 3.2 Archivos

✓ Hecho

`usar leer_archivo de "archivos"`. Las ubicaciones se cuentan desde la carpeta donde se ejecuta el programa.

| Acción | Qué hace |
|---|---|
| `leer_archivo(ruta)` | Devuelve el texto, sin la marca inicial (BOM) si la tiene. Lee UTF-8, UTF-16 si tiene la marca y, si no, Windows-1252 (“ANSI”), que es como guardan Excel y otros programas de Windows |
| `escribir_archivo(ruta, contenido)` | Lo crea o lo reemplaza entero. Si algo falla, el anterior queda intacto |
| `agregar_a_archivo(ruta, contenido)` | Agrega al final; si no existe, lo crea |
| `copiar_archivo(desde, hasta)` | Copia cualquier archivo, no solo los de texto. Si `hasta` ya existe, lo reemplaza |
| `mover_archivo(desde, hasta)` | Lo cambia de lugar o de nombre. Si `hasta` ya existe, lo reemplaza |
| `borrar_archivo(ruta)` | Lo borra |
| `existe(ruta)` | Un booleano. También con carpetas. No falla |
| `es_archivo(ruta)`, `es_carpeta(ruta)` | Un booleano. Si no existe, es falso. No fallan |
| `es_enlace(ruta)` | Un booleano: si es un enlace a otra ubicación. Al recorrer carpetas, un enlace puede dar vueltas para siempre. No falla |
| `listar_carpeta(ruta)` | Los nombres de lo que hay adentro, ordenados como en `ordenar` |
| `crear_carpeta(ruta)` | La crea, con las de arriba. No falla si ya existe |
| `borrar_carpeta(ruta)` | La borra solo si está vacía: así nadie borra de más sin querer |

Todas menos `existe` y las que empiezan con `es_` pueden fallar. Los motivos son siempre estos, sin textos del sistema operativo: `no existe "x"`, `no hay permiso para usar "x"`, `"x" es una carpeta`, `"x" no es una carpeta`, `"x" no está vacía`, `"x" no es un archivo de texto`, `no se pudo usar "x"`. En Windows hay uno más, porque ahí no todos los nombres valen: `Windows no acepta el nombre "ventas 18:30.txt": no puede llevar ":"`.

Donde no hay archivos, como en el navegador, dan el error N406.

```nova
usar leer_archivo, escribir_archivo, agregar_a_archivo, borrar_archivo, existe, listar_carpeta, crear_carpeta de "archivos"

intentar:
  crear_carpeta("notas/viejas")
  crear_carpeta("notas")
  escribir_archivo("notas/b.txt", "uno\n")
  agregar_a_archivo("notas/b.txt", "dos ñ🙂")
  escribir_archivo("notas/a.txt", "")
  mostrar leer_archivo("notas/b.txt")
  mostrar listar_carpeta("notas")
  borrar_archivo("notas/a.txt")
  mostrar existe("notas/a.txt")
  mostrar existe("notas")
  mostrar leer_archivo("notas/a.txt")
si falla motivo:
  mostrar motivo
intentar:
  mostrar leer_archivo("notas")
si falla motivo:
  mostrar motivo
```

```salida
uno
dos ñ🙂
["a.txt", "b.txt", "viejas"]
falso
verdadero
no existe "notas/a.txt"
"notas" es una carpeta
```

```nova
usar crear_carpeta, borrar_carpeta, es_archivo, es_carpeta, es_enlace, listar_carpeta, escribir_archivo, leer_archivo, mover_archivo, existe de "archivos"

acción motivo(ruta: texto) devuelve texto:
  intentar:
    borrar_carpeta(ruta)
    devolver "borrada"
  si falla m:
    devolver m

intentar:
  crear_carpeta("a/b")
  escribir_archivo("a/uno.txt", "1")
  escribir_archivo("a/dos.txt", "2")
  mostrar [es_carpeta("a"), es_carpeta("a/uno.txt"), es_carpeta("z")]
  mostrar [es_archivo("a"), es_archivo("a/uno.txt"), es_archivo("z"), es_enlace("a")]
  mover_archivo("a/uno.txt", "a/b/uno.txt")
  mover_archivo("a/dos.txt", "a/b/uno.txt")
  mostrar leer_archivo("a/b/uno.txt")
  mostrar listar_carpeta("a")
  mostrar motivo("a")
  mostrar motivo("a/b/uno.txt")
  mostrar motivo("z")
  mover_archivo("a/b/uno.txt", "uno.txt")
  mostrar motivo("a/b")
  mostrar motivo("a")
  mostrar existe("a")
  mover_archivo("no está", "b")
si falla m:
  mostrar m
intentar:
  crear_carpeta("c")
  mover_archivo("uno.txt", "c")
si falla m:
  mostrar m
intentar:
  mover_archivo("c", "d")
si falla m:
  mostrar m
```

```salida
[verdadero, falso, falso]
[falso, verdadero, falso, falso]
2
["b"]
"a" no está vacía
"a/b/uno.txt" no es una carpeta
no existe "z"
borrada
borrada
falso
no existe "no está"
"c" es una carpeta
"c" es una carpeta
```

### 3.3 Datos guardados

✓ Hecho

`dato x: Tipo = inicial guardado en "archivo.json"` recuerda su valor entre una ejecución y la siguiente.

- Al llegar a esa línea se lee el archivo. Si no existe, vale el inicial.
- **Se guarda solo**, si cambió: al terminar cada instrucción del nivel principal, antes de cada pregunta o espera, al terminar cada pedido de una web y al salir.
- **Si un pedido termina en error**, todos los datos guardados vuelven a como estaban antes de ese pedido.
- Se escribe a un archivo aparte y después se reemplaza: un corte de luz no deja uno a medias.
- El archivo es JSON legible: se puede mirar y corregir a mano.
- Si el contenido no coincide con el tipo, el programa no arranca (N409) y dice qué está mal. Para agregar un campo a una estructura ya guardada, se le pone un valor por defecto.
- Solo con `dato`, en el nivel principal, con el tipo escrito, y con tipos que se puedan pasar a JSON. Cada uno en su propio archivo.
- Se guarda entero cada vez: sirve para miles de elementos, no para millones. Un solo programa a la vez puede usar el archivo.

```nova
usar leer_archivo de "archivos"

dato visitas: diccionario de texto a entero = {} guardado en "visitas.json"
mostrar leer_archivo("visitas.json") si falla "todavía no"
cambiar visitas["Ana"] a 1
cambiar visitas["Leo"] a 2
mostrar leer_archivo("visitas.json") si falla "todavía no"
```

```salida
todavía no
{
  "Ana": 1,
  "Leo": 2
}
```

```nova
usar escribir_archivo, leer_archivo de "archivos"
estructura Config:
  puerto: entero
  nombre: texto = "web"

intentar:
  escribir_archivo("config.json", "\{\"puerto\": 80}")
si falla motivo:
  mostrar motivo
dato config: Config = Config(puerto: 3000) guardado en "config.json"
dato intentos: entero = 0 guardado en "intentos.json"
mostrar config
acción anotar():
  cambiar intentos a intentos + 1
  cambiar config.nombre a "nueva"
repetir 3 veces:
  anotar()
mostrar recortar(leer_archivo("intentos.json") si falla "?")
mostrar de_config()
acción de_config() devuelve texto:
  devolver leer_archivo("config.json") si falla "?"
```

```salida
Config(puerto: 80, nombre: "web")
3
{
  "puerto": 80,
  "nombre": "nueva"
}
```

```nova error N409
usar escribir_archivo de "archivos"
intentar:
  escribir_archivo("edades.json", "\{\"Ana\": \"treinta\"}")
si falla:
  mostrar "no"
dato edades: diccionario de texto a entero = {} guardado en "edades.json"
```

```nova error N201
fijo x: entero = 1 guardado en "x.json"
```

```nova error N202
acción mal():
  dato x: entero = 1 guardado en "x.json"
mal()
```

```nova error N203
dato x = 1 guardado en "x.json"
```

```nova error N302
dato a: entero = 1 guardado en "x.json"
dato b: entero = 1 guardado en "x.json"
```

### 3.4 Sistema

✓ Hecho

`usar argumentos de "sistema"`:

| Acción | Qué hace |
|---|---|
| `argumentos()` | Lo que se escribió después del nombre del programa, como lista de textos |
| `variable(nombre)` | Una variable de entorno, opcional. Es donde van las claves de servicios. Si no está, se busca en `.env` |
| `esperar(segundos)` | Se detiene ese tiempo |
| `salir(código)` | Termina el programa. 0 quiere decir que salió bien |

```nova
usar argumentos, variable, esperar, salir de "sistema"
mostrar argumentos()
mostrar variable("ETERNOVA_NO_EXISTE") si falta "no está"
esperar(0.01)
mostrar "listo"
salir(0)
mostrar "nunca"
```

```salida
[]
no está
listo
```

`.env` es un archivo de texto en la carpeta donde se ejecuta el programa, con un `NOMBRE=valor` por renglón. Es la forma más simple de tener las claves a mano sin escribirlas en el código.

- Se ignoran los renglones vacíos y los que empiezan con `#`. En los demás, lo que sigue a un espacio y `#` también es un comentario.
- Si el valor va entre comillas, simples o dobles, se toma lo de adentro tal cual.
- Lo que ya está en el entorno le gana.
- Como todo lo que empieza con punto, `publicar` nunca lo entrega. `eternova nuevo` lo deja fuera de Git.

```nova
usar escribir_archivo de "archivos"
usar variable de "sistema"

intentar:
  escribir_archivo(".env", texto_de_prueba())
si falla motivo:
  mostrar motivo

por cada nombre en ["CLAVE", "LUGAR", "FRASE", "VACÍA", "OTRA"]:
  mostrar "{nombre}: {variable(nombre) si falta "no está"}"

acción texto_de_prueba() devuelve texto:
  devolver texto:
    # las claves de este programa
    CLAVE=abc=123
      LUGAR = mi casa   # la de siempre

    FRASE="con espacios # y numeral"
    VACÍA=
```

```salida
CLAVE: abc=123
LUGAR: mi casa
FRASE: con espacios # y numeral
VACÍA: 
OTRA: no está
```

`salir` guarda los datos `guardado en` antes de terminar. Adentro de un pedido de una web también: guarda, corta la conexión sin contestar y termina con ese código.

### 3.5 Fechas

✓ Hecho

`usar hoy, sumar_días de "fechas"`. Trae dos estructuras: `Fecha` (`año`, `mes`, `día`) y `Momento` (`fecha`, `hora`, `minuto`, `segundo`).

| Acción | Qué da |
|---|---|
| `hoy()`, `momento_actual()` | La fecha o el momento de ahora, en la hora local |
| `crear_fecha(año, mes, día)` | Una fecha. Falla si no existe |
| `fecha_de_texto(t)` | Lee `21/12/2026` o `2026-12-21`, con el año en cuatro cifras. Puede fallar |
| `fecha_a_texto(f)`, `fecha_iso(f)`, `fecha_larga(f)` | `21/12/2026`, `2026-12-21`, `lunes 21 de diciembre de 2026` |
| `sumar_días(f, n)`, `sumar_meses(f, n)` | Otra fecha. Un mes más desde el 31 da el último día |
| `días_entre(a, b)` | Cuántos días faltan de `a` a `b`. Negativo si `b` es anterior |
| `día_de_semana(f)` | De 1 (lunes) a 7 (domingo) |
| `momento_de(segundos)` | Pasa los segundos de `ahora()` a un momento local |
| `hora_a_texto(m)` | La hora de un momento: `09:05` |

Para comparar dos fechas: `fecha_iso(a) < fecha_iso(b)`, o `días_entre`.

Una `Fecha` armada a mano puede no existir, como `Fecha(año: 2026, mes: 2, día: 30)`. Las acciones que reciben una dan N501.

```nova
usar crear_fecha, fecha_de_texto, fecha_a_texto, fecha_iso, fecha_larga, sumar_días, sumar_meses, días_entre, día_de_semana de "fechas"

intentar:
  fijo f = crear_fecha(2026, 12, 21)
  mostrar f
  mostrar fecha_a_texto(f)
  mostrar fecha_iso(f)
  mostrar fecha_larga(f)
  mostrar fecha_a_texto(sumar_días(f, 15))
  mostrar fecha_a_texto(sumar_días(f, -356))
  mostrar fecha_a_texto(sumar_meses(crear_fecha(2024, 1, 31), 1))
  mostrar fecha_a_texto(sumar_meses(crear_fecha(2024, 1, 31), -2))
  mostrar días_entre(f, crear_fecha(2027, 1, 1))
  mostrar días_entre(f, crear_fecha(2000, 2, 29))
  mostrar día_de_semana(f)
  mostrar día_de_semana(crear_fecha(1969, 12, 28))
  mostrar fecha_iso(fecha_de_texto("1/3/2024"))
  mostrar fecha_iso(fecha_de_texto("2024-02-29"))
  mostrar fecha_iso(crear_fecha(2026, 2, 29))
si falla motivo:
  mostrar motivo
intentar:
  mostrar fecha_iso(fecha_de_texto("mañana"))
si falla motivo:
  mostrar motivo
```

```salida
Fecha(año: 2026, mes: 12, día: 21)
21/12/2026
2026-12-21
lunes 21 de diciembre de 2026
05/01/2027
30/12/2025
29/02/2024
30/11/2023
11
-9792
1
7
2024-03-01
2024-02-29
no existe el 29/2/2026
"mañana" no es una fecha: se escribe 21/12/2026
```

```nova
usar Fecha, Momento, hora_a_texto de "fechas"
fijo día = Fecha(año: 2026, mes: 12, día: 27)
mostrar hora_a_texto(Momento(fecha: día, hora: 9, minuto: 5, segundo: 59))
mostrar hora_a_texto(Momento(fecha: día, hora: 23, minuto: 40, segundo: 0))
```

```salida
09:05
23:40
```

```nova
usar hoy, momento_actual, momento_de, fecha_iso de "fechas"
usar ahora de "tiempo"
fijo antes = momento_de(ahora())
fijo m = momento_actual()
mostrar fecha_iso(hoy()) >= fecha_iso(antes.fecha)
mostrar m.hora >= 0 y m.hora < 24 y m.minuto < 60 y m.segundo < 60
```

```salida
verdadero
verdadero
```

### 3.6 Azar

✓ Hecho

`usar entero_al_azar de "azar"`: `entero_al_azar(desde, hasta)` incluye los dos, `decimal_al_azar()` va de 0 a 1 sin incluir el 1, `elegir(lista)` y `mezclar(lista)`. Usan el mismo azar seguro que las sesiones.

```nova
usar entero_al_azar, decimal_al_azar, elegir, mezclar de "azar"
usar ordenar, todos de "listas"

dato tiradas: lista de entero = []
repetir 200 veces:
  agregar entero_al_azar(1, 6) a tiradas
mostrar tiradas.todos(con n: n >= 1 y n <= 6)
mostrar contiene(tiradas, 1) y contiene(tiradas, 6)
mostrar ordenar(mezclar([3, 1, 2]))
mostrar elegir(["a"])
fijo d = decimal_al_azar()
mostrar d >= 0 y d < 1
mostrar entero_al_azar(5, 5)
```

```salida
verdadero
verdadero
[1, 2, 3]
a
verdadero
5
```

```nova error N501
usar elegir de "azar"
dato nada_de_nada: lista de entero = []
mostrar elegir(nada_de_nada)
```

### 3.7 Internet

✓ Hecho

`usar pedir de "internet"` pide datos a otras webs.

- `pedir(dirección)` devuelve una `RespuestaWeb` con `estado`, `cabeceras` (en minúsculas) y `cuerpo`. Puede fallar.
- `pedir(dirección, parámetros)` agrega después del `?` lo que dice el diccionario, codificado: `pedir("https://api.com/buscar", {"q": "té & mate"})`.
- `consultar(Consulta(...))` permite elegir todo. `Consulta` tiene `dirección`, y con valor por defecto `parámetros`, `método` (`"GET"`), `cabeceras`, `cuerpo` y `segundos` (10).
- `codificar(texto)` deja un texto listo para ir en el medio de una dirección: `"https://api.com/ver/{codificar(nombre)}"`.
- Una respuesta con error, como 404, no es una falla: se mira el `estado`.
- Sigue hasta 5 redirecciones, acepta hasta 10 MB y solo `http://` o `https://`.
- Mientras espera, el programa no hace otra cosa. Una web no atiende a nadie más en ese rato.
- Usa `curl`, que ya viene con Windows 10 y 11, macOS y casi todos los Linux. Si no está, falla y lo dice.

```nova
usar pedir, consultar, codificar, Consulta de "internet"

acción probar(dirección: texto):
  intentar:
    mostrar pedir(dirección).estado
  si falla motivo:
    mostrar motivo

mostrar codificar("té & mate/1?")
probar("ftp://ejemplo.com")
probar("http://127.0.0.1:1/")
intentar:
  mostrar consultar(Consulta(dirección: "http://127.0.0.1:1/", cabeceras: {"Mala\nX": "1"})).estado
si falla motivo:
  mostrar motivo
```

```salida
t%C3%A9%20%26%20mate%2F1%3F
la dirección tiene que empezar con http:// o https://
no se pudo conectar con 127.0.0.1:1
"Mala\nX" no sirve como nombre de cabecera
```

---

## 4. Web

Plan: [versión 0.10](plans/2026-12-22-0.10-web.md).

### 4.1 Responder JSON

✓ Hecho

`usar json de "web"`: `json(contenido, estado = 200)` arma una respuesta con un texto JSON. Así se hace una API para una app o para un front en React.

Si el pedido manda JSON, o acepta JSON y no páginas, los errores que contesta el servidor solo (404, 405, 413, 500…) también son un JSON con el motivo en `error`.

```nova pedido: GET /api/productos/2
usar json de "web"
usar a_json de "json"
usar buscar de "listas"

estructura Producto:
  id: entero
  nombre: texto
  precio: decimal

fijo productos = [
  Producto(id: 1, nombre: "Pan", precio: 1500),
  Producto(id: 2, nombre: "Leche", precio: 1800.5)
]

atender "GET /api/productos/{id}":
  si hay p = productos.buscar(con p: "{p.id}" == id):
    devolver json(a_json(p))
  devolver json(a_json({"error": "no hay un producto {id}"}), 404)

escuchar 3000
```

```salida
{"id":2,"nombre":"Leche","precio":1800.5}
```

```nova pedido: POST /api/productos {"nombre": "Pan", "precio": "caro"}
usar json de "web"
usar a_json, de_json de "json"

estructura Nuevo:
  nombre: texto
  precio: decimal

atender "POST /api/productos" con pedido:
  intentar:
    fijo nuevo = de_json(pedido.cuerpo) como Nuevo
    devolver json(a_json(nuevo), 201)
  si falla motivo:
    devolver json(a_json({"error": motivo}), 400)

escuchar 3000
```

```salida
{"error":"precio tiene que ser un número"}
```

```nova pedido: POST /nada {"a":1}
atender "GET /":
  devolver html "<p>Hola</p>"

escuchar 3000
```

```salida
{"error":"Esta página no existe"}
```

### 4.2 Publicar archivos

✓ Hecho

`publicar "publico"` entrega los archivos de esa carpeta: estilos, imágenes, o un front ya armado.

- Va en el nivel principal, una sola vez. La carpeta se cuenta desde donde se ejecuta el programa. Si no existe, no arranca (N407).
- No puede ser la carpeta donde se ejecuta el programa, ni una que la contenga (N407): cualquiera vería el código y los datos guardados.
- **Primero se prueban las rutas**; si ninguna coincide, se busca el archivo. Solo con GET y HEAD.
- `/` y `/algo/` entregan su `index.html`. `/algo`, si es una carpeta con `index.html`, redirige a `/algo/` (301).
- **Nunca se entrega** algo que esté fuera de la carpeta, ni siquiera por un enlace, ni nada que empiece con punto: dan 404.
- El tipo sale de la extensión. Las que no conoce van como `application/octet-stream`.
- Van con `ETag` y `Cache-Control: no-cache`: el navegador pregunta siempre, y si no cambió recibe un 304 sin contenido.
- Los archivos grandes se mandan de a partes, sin cargarlos enteros en memoria. Si el navegador pide un pedazo (`Range`), recibe ese pedazo (206): así un video se puede adelantar.
- Si la carpeta tiene un `404.html`, esa es la página que ve quien pide algo que no existe.
- Con `publicar`, un programa puede no tener ninguna ruta.

`usar enviar_archivo de "web"`: `enviar_archivo(ruta, nombre = "")` responde con un archivo cualquiera. Con `nombre`, el navegador lo descarga con ese nombre. Puede fallar: si el archivo no está, o si la ubicación lleva `..`, para que un nombre que llega de afuera no pueda sacarlo de su carpeta.

```nova pedido: GET /estilos.css
usar escribir_archivo, crear_carpeta de "archivos"

intentar:
  crear_carpeta("publico")
  escribir_archivo("publico/estilos.css", "h1 \{ color: red }")
si falla motivo:
  mostrar motivo

publicar "publico"

atender "GET /":
  devolver html "<h1>Hola</h1>"

escuchar 3000
```

```salida
h1 { color: red }
```

```nova pedido: GET /informe
usar enviar_archivo, responder de "web"
usar escribir_archivo de "archivos"

intentar:
  escribir_archivo("ventas.csv", "día,total\n1,1500")
si falla motivo:
  mostrar motivo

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

```html archivo: web/404.html
<h1>Acá no hay nada</h1>
```

```nova pedido: GET /otra/cosa
publicar "web"
escuchar 3000
```

```salida
<h1>Acá no hay nada</h1>
```

```nova error N407
publicar "no-existe"
escuchar 3000
```

```nova error N407
publicar "."
escuchar 3000
```

```nova error N302
publicar "a"
publicar "b"
escuchar 3000
```

```nova error N207
publicar "publico"
```

### 4.3 Recibir archivos

✓ Hecho

Un formulario con `enctype="multipart/form-data"` puede traer archivos. Llegan en `pedido.archivos`, una lista de `ArchivoSubido`:

| Campo | Qué es |
|---|---|
| `campo` | El `name` del formulario |
| `nombre` | Cómo se llamaba en la computadora del visitante, sin carpetas |
| `tipo` | Lo que dijo el navegador, por ejemplo `image/png`. No es de confiar |
| `tamaño` | En bytes |
| `temporal` | Dónde está guardado mientras dura el pedido. Después se borra solo |

- `archivo_de(pedido, "foto")` da el primero de ese campo, opcional. `guardar_subido(archivo, destino)` lo guarda; puede fallar.
- Los demás campos llegan en `pedido.formulario`, como siempre, y `pedido.cuerpo` queda vacío.
- Un campo de archivo sin elegir no llega.
- Si el formulario está mal hecho, 400. El contenido llega byte por byte, sea lo que sea.
- Hasta 20 MB y 20 archivos por pedido, y 200 MB entre todos los pedidos a la vez. Si se pasa: 413 o 503.
- El destino lo elige el programa. Usar `archivo.nombre` como destino deja que un visitante pise archivos.

```nova pedido: POST /subir nota=hola&foto=<gato.txt>miau
usar archivo_de, guardar_subido de "web"
usar leer_archivo de "archivos"

atender "POST /subir" con pedido:
  fijo nota = pedido.formulario["nota"] si falta ""
  si hay foto = archivo_de(pedido, "foto"):
    intentar:
      guardar_subido(foto, "guardada.txt")
      fijo contenido = leer_archivo("guardada.txt")
      devolver html "<p>{nota}: {foto.nombre} pesa {foto.tamaño} y dice {contenido}</p>"
    si falla motivo:
      devolver html "<p>{motivo}</p>"
  devolver html "<p>Falta la foto</p>"

escuchar 3000
```

```salida
<p>hola: gato.txt pesa 4 y dice miau</p>
```

### 4.4 Permitir otra web

✓ Hecho

El navegador no deja que la página de una web lea datos de otra, salvo que esa otra lo permita. `permitir "https://mi-front.com"` lo permite. Hace falta cuando el front está en otra dirección, por ejemplo `http://localhost:5173`.

- Va en el nivel principal, y puede haber varios. `permitir "*"` acepta cualquier web.
- La dirección va completa y sin barra final: `https://mi-front.com` (N407).
- Los envíos desde esas webs dejan de rechazarse, y las respuestas llevan `Access-Control-Allow-Origin` y `Vary: Origin`. También las de error: si no, el front no podría saber qué pasó.
- La pregunta previa del navegador (`OPTIONS`) se contesta sola: 204, con los métodos de esa ruta, las cabeceras `Content-Type` y `Authorization`, y 10 minutos de validez.
- **Las cookies no viajan entre webs.** Para saber quién es, el front manda su código en la cabecera `Authorization`.

```nova pedido: GET /datos
usar json de "web"
permitir "http://localhost:5173"
permitir "https://mi-front.com"

atender "GET /datos":
  devolver json("[1,2]")

escuchar 3000
```

```salida
[1,2]
```

```nova error N407
usar json de "web"
permitir "mi-front.com/"

atender "GET /datos":
  devolver json("[1,2]")

escuchar 3000
```

### 4.5 Escuchar en la red

✓ Hecho

`escuchar 3000` atiende solo a esta computadora. `escuchar 3000 en "0.0.0.0"` atiende a toda la red: hace falta en un contenedor o en un servidor casero.

- El puerto y la dirección pueden salir de una cuenta: `escuchar puerto en dirección`.
- Una dirección que no es de esta computadora da N407.
- `X-Forwarded-For` y `X-Forwarded-Proto` se creen solo si el que conecta está en una red privada (`127.*`, `10.*`, `172.16.*` a `172.31.*`, `192.168.*`, `::1`, `fc*`, `fd*`, `fe80*`), que es donde vive un proxy. Así un visitante no puede inventar su dirección.
- Las cookies llevan `Secure` salvo que la web se use sin HTTPS: en `localhost`, en una dirección de red privada, en un nombre que termina en `.local`, o si el proxy dice `X-Forwarded-Proto: http`.

```nova pedido: GET /
usar variable de "sistema"
fijo puerto = entero(variable("ETERNOVA_NO_EXISTE") si falta "3000") si falla 3000
fijo dirección = "127.0.0.1"

atender "GET /":
  devolver html "<p>Puerto {puerto}</p>"

escuchar puerto en dirección
```

```salida
<p>Puerto 3000</p>
```

```nova error N303
atender "GET /":
  devolver html "<p>Hola</p>"

escuchar 3000 en 80
```

### 4.6 Sesiones que duran

✓ Hecho

`usar huella de "seguridad"`: `huella(texto)` da siempre el mismo resultado para el mismo texto, y del resultado no se puede volver al texto (SHA-256, en 43 letras). Sirve para guardar códigos de sesión: si alguien roba el archivo, no puede entrar con lo que encuentra. **Para claves no sirve:** es demasiado rápida. Para eso está `cifrar_clave`.

`examples/login` guarda así sus cuentas y sus sesiones: cerrar el programa y volver a abrirlo no saca a nadie.

```nova
usar huella de "seguridad"
mostrar huella("abc")
mostrar huella("")
mostrar huella("ñ🙂") == huella("ñ🙂")
```

```salida
ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0
47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU
verdadero
```

---

## 5. Herramientas

Plan: [versión 0.11](plans/2026-12-22-0.11-herramientas.md).

### 5.1 Pruebas

✓ Hecho

`prueba "nombre":` comprueba que el programa haga lo que tiene que hacer. `eternova probar archivo.nova` ejecuta las de un archivo; con una carpeta, o sin nada, las de todos los `.nova` que tenga adentro.

- Va en el nivel principal. Al ejecutar o compilar el programa, las pruebas se revisan pero no se ejecutan.
- Adentro va cualquier instrucción, y además `comprobar condición` y `comprobar falla acción(...)`. Las dos existen solo ahí (N202).
- `comprobar falla acción(...) con "motivo"` pide además que falle por ese motivo, y no por otro.
- Para comparar con varias líneas: `comprobar carta("Ana") == texto:`, y el texto debajo.
- **Cada prueba empieza de cero:** el programa se ejecuta de nuevo hasta el final, sin mostrar nada, y después la prueba.
- **No tocan nada de verdad.** Los archivos son de mentira y empiezan vacíos, `escuchar` no abre ningún puerto, `esperar` no espera, internet no contesta y no hay nadie para responder preguntas.
- **Con qué empieza** se dice después del nombre: `prueba "vende" con respuestas ["pan", "3"]:`. Puede llevar `respuestas` y `argumentos`, que son listas, `archivos`, `entorno` e `internet`, que son diccionarios, y `momento`. Van separados con coma, y escritos ahí mismo o en un dato `fijo` (N209), porque se usan antes de que el programa empiece.
- `internet {"https://api.com/hora": "12:30"}` dice qué contesta cada dirección. Sin lo que va después del `?`, vale para cualquier consulta. Si el contenido empieza con `HTTP/`, es la respuesta entera: `"HTTP/1.1 404 No está"`. Las demás direcciones no contestan.
- `momento "2026-12-27 15:30"` fija la hora con la que empieza; sin hora, son las 00:00. `esperar` no espera, pero adelanta el reloj.
- Da lo mismo en cualquier computadora: lo que sale al azar es siempre igual, y no hay huso horario.
- `pantalla()`, de `"pruebas"`, da todo lo que se vio hasta ahí: lo que se mostró, y cada pregunta con su respuesta.
- Si el programa hace una pregunta o termina con `salir`, llega hasta ahí, y después se ejecuta la prueba.
- Una falla que nadie atiende hace que la prueba salga mal.
- Termina con código 1 si alguna salió mal.

```nova probar
acción dividir(a: entero, b: entero) devuelve decimal o falla:
  si b == 0:
    fallar "no se puede dividir por cero"
  devolver a / b

dato veces = 0
mostrar "esto no se ve"

prueba "divide":
  comprobar dividir(10, 4) == 2.5
  comprobar falla dividir(1, 0)
  cambiar veces a veces + 1

prueba "cada prueba empieza de cero":
  comprobar veces == 0

prueba "esta está mal":
  comprobar dividir(10, 2) == 4.0

prueba "esta falla":
  mostrar dividir(1, 0)
```

```salida
principal.nova
  ✓ divide
  ✓ cada prueba empieza de cero
  ✗ esta está mal
  ✗ esta falla

Error N503 en principal.nova, línea 18, columna 13

  18 |   comprobar dividir(10, 2) == 4.0
     |             ^^^^^^^^^^^^^^^^^^^^^

Problema: no se cumple: dividir(10, 2) == 4.0
Solución: a la izquierda dio 5 y a la derecha 4
Más detalle: eternova explicar N503

Error N503 en principal.nova, línea 20, columna 8

  20 | prueba "esta falla":
     |        ^^^^^^^^^^^^

Problema: la prueba falló: no se puede dividir por cero
Solución: si tenía que fallar, escribí: comprobar falla ...
Más detalle: eternova explicar N503

4 pruebas: 2 bien, 2 mal
```

`usar visitar de "pruebas"` le hace un pedido al programa sin pasar por la red: `visitar(ruta, formulario = {}, cookies = {}, cabeceras = {}, cuerpo = "", archivos = {})`. Devuelve una `Respuesta`. Las cookies no se recuerdan de una visita a otra: se pasan. `archivos` dice qué archivo manda cada campo: `{"foto": "gato.txt"}`, que tiene que existir en esa prueba.

```nova probar
usar visitar de "pruebas"
usar redirigir de "web"

dato nombres: lista de texto = [] guardado en "nombres.json"

atender "GET /":
  devolver html "<p>{unir(nombres, ", ")}</p>"

atender "POST /anotar" con pedido:
  agregar pedido.formulario["nombre"] si falta "?" a nombres
  dato r = redirigir("/")
  devolver r

prueba "anota un nombre":
  fijo r = visitar("POST /anotar", {"nombre": "Ana & Leo"})
  comprobar r.estado == 303
  comprobar r.cabeceras["Location"] == "/"
  comprobar contiene(visitar("GET /").cuerpo, "Ana &amp; Leo")

prueba "no existe":
  comprobar visitar("GET /otra").estado == 404

escuchar 3000
```

```salida
principal.nova
  ✓ anota un nombre
  ✓ no existe

2 pruebas: 2 bien
```

```nova error N202
comprobar 1 == 1
```

```nova error N302
prueba "a":
  comprobar 1 == 1

prueba "a":
  comprobar 2 == 2
```

```nova error N309
prueba "a":
  comprobar falla 1 + 1
```

```nova probar
acción sacar(saldo: entero, monto: entero) devuelve entero o falla:
  si monto <= 0:
    fallar "El monto tiene que ser mayor que 0"
  si monto > saldo:
    fallar "No alcanza: hay {saldo}"
  devolver saldo - monto

prueba "no alcanza":
  fijo saldo = 100
  comprobar falla sacar(saldo, 500) con "No alcanza: hay {saldo}"

prueba "falla por otra cosa":
  comprobar falla sacar(100, -5) con "No alcanza: hay 100"
```

```salida
principal.nova
  ✓ no alcanza
  ✗ falla por otra cosa

Error N503 en principal.nova, línea 13, columna 38

  13 |   comprobar falla sacar(100, -5) con "No alcanza: hay 100"
     |                                      ^^^^^^^^^^^^^^^^^^^^^

Problema: falló, pero por otro motivo: sacar(100, -5)
Solución: el motivo fue "El monto tiene que ser mayor que 0"
Más detalle: eternova explicar N503

2 pruebas: 1 bien, 1 mal
```

```nova error N201
prueba "a":
  comprobar entero("1") == 1 con "a"
```

```nova error N303
prueba "a":
  comprobar falla entero("a") con 5
```

Un programa que pregunta se prueba entero:

```nova probar
usar argumentos, variable de "sistema"
usar pantalla de "pruebas"

dato visitas: entero = 0 guardado en "visitas.json"

cambiar visitas a visitas + 1
mostrar "Visita {visitas}, {variable("LUGAR") si falta "en ningún lado"}, {argumentos()}"
fijo nombre = preguntar("¿Quién sos?")
mostrar "Hola, {nombre}"
mostrar "Chau, {preguntar("¿Quién más?")}"

prueba "saluda" con respuestas ["Ana"], archivos {"visitas.json": "4"}, entorno {"LUGAR": "en casa"}, argumentos ["-v"]:
  comprobar pantalla() == texto:
    Visita 5, en casa, ["-v"]
    ¿Quién sos? Ana
    Hola, Ana

prueba "sin nada, llega hasta la primera pregunta":
  comprobar pantalla() == "Visita 1, en ningún lado, []"
```

```salida
principal.nova
  ✓ saluda
  ✓ sin nada, llega hasta la primera pregunta

2 pruebas: 2 bien
```

```nova probar
usar pedir de "internet"

fijo respuesta = texto:
  HTTP/1.1 503 En reparación
  Retry-After: 60

acción hora() devuelve texto:
  intentar:
    fijo r = pedir("https://api.com/hora?zona=ar")
    devolver r.cuerpo si r.estado == 200 si no "contestó {r.estado}"
  si falla motivo:
    devolver motivo

prueba "la muestra" con internet {"https://api.com/hora": "12:30"}:
  comprobar hora() == "12:30"

prueba "si contesta con un error" con internet {"https://api.com/hora?zona=ar": respuesta}:
  comprobar hora() == "contestó 503"

prueba "si no contesta":
  comprobar hora() == "no se pudo conectar con api.com"
```

```salida
principal.nova
  ✓ la muestra
  ✓ si contesta con un error
  ✓ si no contesta

3 pruebas: 3 bien
```

```nova error N209
fijo clave = "a" + "bc"
prueba "a" con entorno {"CLAVE": clave}:
  comprobar 1 == 1
```

```nova probar
usar hoy, fecha_larga, momento_actual, hora_a_texto de "fechas"
usar esperar de "sistema"

prueba "la fecha" con momento "2026-12-27 23:30":
  comprobar fecha_larga(hoy()) == "domingo 27 de diciembre de 2026"
  esperar(1800)
  comprobar hora_a_texto(momento_actual()) == "00:00" y hoy().día == 28
```

```salida
principal.nova
  ✓ la fecha

1 prueba: 1 bien
```

```nova error N209
prueba "a" con momento "27/12/2026":
  comprobar 1 == 1
```

### 5.2 Formato

✓ Hecho

`eternova formatear archivo.nova` deja el código parejo, sin cambiar lo que hace. Con una carpeta, o sin nada, arregla todos los que tenga adentro. `--revisar` no cambia nada: avisa cuáles están desparejos y termina con código 1.

- Dos espacios por nivel. Acepta tabuladores y cualquier cantidad de espacios, mientras sea pareja.
- Un espacio a cada lado de los signos y después de `,` y `:`. Ninguno pegado al lado de adentro de `(`, `[` y `{`.
- Las palabras del lenguaje llevan su tilde: `accion` pasa a `acción`.
- Una línea vacía antes y después de cada definición del nivel principal. En el resto, las que haya, hasta una.
- Los comentarios se acomodan con su bloque, y al final de una línea quedan a dos espacios.
- No parte ni une líneas. No toca lo que hay adentro de los textos ni del html.
- Formatear dos veces da lo mismo que una.
- Si el programa tiene un error al leerlo, no lo toca y muestra el error.

```nova formatear
accion   sumar( a:entero,b : entero ) devuelve entero:
    devolver a+b   #la suma
dato lista=[ 1,2 , -3 ]



si lista[0]>0 y no falso:
	mostrar "hola   {sumar( 1,2 )}"
# final
```

```salida
acción sumar(a: entero, b: entero) devuelve entero:
  devolver a + b  # la suma

dato lista = [1, 2, -3]

si lista[0] > 0 y no falso:
  mostrar "hola   {sumar( 1,2 )}"
# final
```

```nova formatear
programa "Tienda"
usar ordenar de "listas"
estructura Producto:
   nombre: texto
   precio: decimal=0

   # en gramos
   peso: entero


fijo productos = [
     Producto(nombre:"Pan",peso:500),
  Producto( nombre: "Té", precio: -1.5, peso: 100 )
     ]
fijo baratos = productos
      .largo( )
fijo página = html:
   <ul>
     <li>  dos   espacios </li>
   </ul>
mostrar baratos
```

```salida
programa "Tienda"
usar ordenar de "listas"

estructura Producto:
  nombre: texto
  precio: decimal = 0

  # en gramos
  peso: entero

fijo productos = [
  Producto(nombre: "Pan", peso: 500),
  Producto(nombre: "Té", precio: -1.5, peso: 100)
]
fijo baratos = productos
  .largo()
fijo página = html:
  <ul>
    <li>  dos   espacios </li>
  </ul>
mostrar baratos
```

### 5.3 Avisos

✓ Hecho

`eternova revisar archivo.nova` muestra, además de los errores, lo que anda pero seguro no era la idea. Los avisos no impiden ejecutar, y al ejecutar no aparecen. Con una carpeta, o sin nada, revisa todos los programas que tenga adentro.

| Aviso | Cuándo |
|---|---|
| N601 | Un `dato` o `fijo` de adentro de una acción o de un bloque, o algo traído con `usar`, que nunca se usa. También el resultado de una acción que solo calcula, como `ordenar(xs)` sola en su línea |
| N602 | Instrucciones después de `devolver`, `fallar`, `cortar` o `seguir` en el mismo bloque |
| N603 | Un `dato` de adentro de una acción o de un bloque que nunca cambia |

Lo que empieza con `_` no da avisos.

```nova avisos
usar redirigir, página de "web"

acción calcular(a: entero) devuelve entero:
  dato sin_uso = 1
  dato quieto = a
  dato _aparte = 2
  dato total = 0
  cambiar total a quieto
  devolver total
  mostrar "nunca"
  mostrar "tampoco"

mostrar calcular(1)
mostrar redirigir("/").estado
```

```salida
N601 línea 1: "página" no se usa
N601 línea 4: "sin_uso" no se usa
N603 línea 5: "quieto" nunca cambia: puede ser fijo
N602 línea 10: esto nunca se ejecuta
```

```nova avisos
usar ordenar de "listas"

dato notas = [7, 4, 9]
ordenar(notas)
mostrar notas
```

```salida
N601 línea 4: el resultado de "ordenar" no se usa
```

### 5.4 Proyecto nuevo

✓ Hecho

`eternova nuevo tienda` crea la carpeta `tienda` con `principal.nova` (un programa corto, con una prueba), `LEEME.md` (cómo ejecutarlo, probarlo y compilarlo), `.gitignore` y lo que necesita [una IA](#58-para-una-ia). Con `--web`, el programa es una web con una página, un formulario y `publico/estilos.css`.

Lo que crea anda sin tocar nada: `eternova probar` da todo bien y `eternova formatear --revisar` no encuentra nada. Si la carpeta existe y tiene algo adentro, no la toca y termina con código 2.

### 5.5 Editor

✓ Hecho

Una extensión para VS Code, en `editor/vscode`:

- Colores para todo el lenguaje, incluido lo que va entre llaves en los textos y el html.
- Los errores y avisos, subrayados mientras se escribe, con la solución al pasar el mouse.
- Formatear el documento, a mano o al guardar.
- Completar las palabras del lenguaje y lo que trae la biblioteca.
- Un botón para ejecutar el archivo en la terminal.

Funciona sin instalar nada más: lleva el compilador adentro. Se instala desde un archivo `.vsix`.

### 5.6 En el navegador

✓ Hecho

Una página que presenta el proyecto y permite probar eterNova sin instalar nada, en `sitio`:

- La presentación dice qué está terminado y qué falta. Le habla a quien la visita de usted.
- Editor con colores, resultado al lado y los errores señalados en la línea.
- Ejemplos para elegir y un enlace para compartir el programa, que lleva el código en la misma dirección.
- Se puede frenar un programa que no termina.
- Las preguntas se contestan en la página. Los archivos son de mentira. Una web escrita en eterNova se puede visitar desde la misma página.
- Son archivos sueltos: se publica en cualquier lado, sin servidor.

### 5.7 Instalar

`npm install -g eternova` deja el comando `eternova`. `npx eternova programa.nova` lo usa sin instalar.

- El paquete no depende de ningún otro y pesa menos de 1 MB.
- `eternova --versión` dice cuál es. `eternova --ayuda` muestra los comandos, igual que `eternova` solo.

### 5.8 Para una IA

✓ Hecho

Una IA que nunca vio eterNova tiene que poder escribirlo, revisarlo y corregirse sola.

- `eternova revisar --json` muestra una sola línea de JSON, aunque no haya nada mal: `{"errores":1,"avisos":0,"problemas":[...]}`. Cada problema trae `tipo` (`error` o `aviso`), `codigo`, `archivo`, `linea`, `columna`, `hasta_linea`, `hasta_columna` (sin incluir), `problema` y, si hay, `solucion`. Las claves van sin tildes. Lo demás es igual que sin `--json`: qué revisa y el código 1 si hay errores.
- `eternova guía` muestra lo que hace falta para escribir eterNova: cómo trabajar, las reglas que no se adivinan, todas las frases con ejemplos y la biblioteca con sus tipos. Es [esta página](ia.md), y sus ejemplos se prueban.
- `eternova nuevo` agrega `AGENTS.md`, que es lo que leen Cursor, Codex y otros, y `CLAUDE.md`, que lleva a Claude Code ahí. Dicen que se lea la guía y que se revise con `--json`.

---

## 6. Velocidad

### 6.1 No copiar de más

✓ Hecho

Pasarle una lista, un diccionario, un texto o una estructura a una acción no lo copia si quien lo pasa no lo vuelve a usar. Sin esto, armar una lista de a un elemento con una acción tardaría cien veces más cada vez que la lista es diez veces más grande.

```nova
acción poner(xs: lista de entero, n: entero) devuelve lista de entero:
  dato r = xs
  agregar n a r
  devolver r

acción armar(hasta_dónde: entero) devuelve lista de entero:
  dato xs: lista de entero = []
  por cada i desde 1 hasta hasta_dónde:
    cambiar xs a poner(xs, i)
  devolver xs

mostrar largo(armar(60000))
```

```salida
60000
```

### 6.2 Metas

✓ Hecho

`npm run medir` mide los programas de `tests/velocidad`, y los compara con los mismos escritos a mano en Rust, sin ningún control. Los resultados están en [Cómo funciona](como-funciona.md#cuánto-se-acerca-eternova): el nativo tarda entre lo mismo y 7 veces más.

La meta es no perder esto: ningún cambio puede empeorar una medición más de un 20% respecto de la guardada en la misma máquina.

---

## 7. Programas de la 1.0

Plan: [versión 1.0](plans/2026-12-22-1.0-lanzamiento.md).

Son la prueba de que alcanza para cosas de verdad. Cada uno va en su carpeta de `examples`, entero en eterNova, con sus pruebas (`eternova probar`) y su `LEEME.md`. Si para escribir uno hace falta algo que el lenguaje no tiene, falta en esta especificación.

### 7.1 Stock y ventas

✓ Hecho

`examples/stock`, en la terminal. Un menú para cargar productos, sumar stock, vender y ver el resumen del día.

- Los datos quedan guardados. Los precios van en centavos (`entero`), y se muestran como `$1.500,50`.
- No deja vender más de lo que hay, y avisa cuando un producto baja de su mínimo.
- El resumen da el total del día, cuánto entró por cada medio de pago (`opciones`) y los tres más vendidos.

### 7.2 Tareas con cuenta

✓ Hecho

`examples/tareas`, una web. Cada uno crea su cuenta, entra y maneja sus tareas.

- Parte de `examples/login`, con usuarios y sesiones guardados: cerrar el programa no saca a nadie.
- Tareas con título, vencimiento, estado (`opciones`) y un archivo adjunto opcional.
- Nadie puede ver ni tocar lo de otro, tampoco adivinando la dirección del adjunto.
- Los estilos están en `publico`.

### 7.3 API para un front

✓ Hecho

`examples/api`: crear, leer, cambiar y borrar productos en JSON, para usar desde React.

- Errores con el estado que corresponde (400, 401, 404) y el motivo en JSON.
- Los cambios piden un código en `Authorization`, que sale de una variable de entorno.
- Permite un front en `http://localhost:5173`, y trae un archivo con ejemplos de `fetch`.

### 7.4 Clima

✓ Hecho

`examples/clima`, en la terminal: `eternova clima.nova "Buenos Aires"` muestra el tiempo de hoy y de mañana, con [Open-Meteo](https://open-meteo.com): no pide clave y es gratis para uso no comercial, pero hay que nombrarlo.

- Si hay varios lugares con ese nombre, es el más conocido. Con `"Córdoba, España"` se elige el país o la provincia.
- Guarda las respuestas 30 minutos, para no pedir de más.
- Sin internet, muestra lo último que sabe y de cuándo es.
- Al final dice de dónde salen los datos: `Datos de Open-Meteo.com (CC BY 4.0)`.

### 7.5 Buscar en archivos

✓ Hecho

`examples/buscar`, en la terminal: `eternova buscar.nova carpeta "texto"` muestra cada línea que lo tiene, con su archivo y número.

- Entra en las subcarpetas. `--sin-tildes` busca `accion` y encuentra `acción`.
- Compilado a nativo, recorre 1.000 archivos de texto en menos de un segundo.

### 7.6 Preguntas

✓ Hecho

`examples/preguntas`, en la terminal: un juego de preguntas con niveles.

- Las preguntas están en un archivo JSON, y las opciones salen mezcladas.
- Guarda los mejores puntajes con nombre y fecha.

### 7.7 Publicación

- `npm test`, `npm run test:nativo`, `npm run progreso -- --nativo` y `npm run azar` pasan en Windows y en Linux.
- El manual explica todo, y la guía `docs/publicar.md` lleva una web hasta internet con su propia dirección.
- El paquete está en npm y la página, en internet.
- Una persona que no conoce el proyecto instala, escribe un programa y lo ejecuta en menos de 10 minutos, siguiendo solo el README.
