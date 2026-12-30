import type { NovaType } from "./ast/nodes.js";
import { BUILTINS } from "./builtins.js";
import { LIBRARY } from "./stdlib.js";
import { typeName } from "./types.js";

/**
 * Lo que necesita una IA para escribir eterNova sin haberlo visto nunca: corto, y con todo lo que no se adivina.
 * "npm run docs" lo copia en docs/ia.md, y las pruebas ejecutan sus ejemplos.
 */
const GUIDE = String.raw`# eterNova para una IA

eterNova es un lenguaje de programación en español, con tipos, que se revisa antes de ejecutarse. Los programas terminan en .nova. Esta guía alcanza para escribirlo: no supongas que algo existe porque está en otro lenguaje.

## Cómo trabajar

1. Escribí el programa en la forma natural, la de estos ejemplos.
2. Revisalo: "eternova revisar --json principal.nova". Devuelve una línea de JSON.
3. Corregí lo que diga cada "problema". La "solucion" suele alcanzar tal cual. Para saber más: "eternova explicar N303".
4. Repetí hasta que "errores" sea 0. Después, "eternova probar" y "eternova formatear".

~~~json
{"errores":1,"avisos":0,"problemas":[{"tipo":"error","codigo":"N301","archivo":"principal.nova","linea":2,"columna":11,"hasta_linea":2,"hasta_columna":15,"problema":"\"edda\" no existe","solucion":"¿Quisiste decir \"edad\"?"}]}
~~~

## Reglas que no se adivinan

- Dos espacios por nivel. No hay llaves de bloque, ni punto y coma, ni tabuladores. Los bloques abren con ":".
- Una instrucción por línea. Los comentarios empiezan con #.
- "que vale" crea un dato fijo; "que empieza en", uno que puede cambiar. Los parámetros no cambian.
- Los textos van con comillas dobles, y "{x}" pone un valor adentro. Para una llave de verdad: \{. No se suman textos con números.
- Los tipos son texto, entero, decimal, booleano, html, lista de T, diccionario de T a U, opcional T, y las estructuras y tipos propios.
- "/" da decimal. Para la división entera está cociente(a, b), y para el resto, %.
- Las listas empiezan en 0. Las listas y estructuras se copian: cambiar una no cambia la otra.
- Un opcional se comprueba con "si hay x:" o lleva un reemplazo: x si falta 0. Un diccionario da un opcional: edades["Ana"] si falta 0.
- Lo que puede fallar se atiende: entero("12") si falla 0, o con "intentemos:". Si no, la función que lo usa dice "y puede fallar".
- No hay clases, async, hilos, null, excepciones con tipo, expresiones regulares ni paquetes de terceros.
- Las estructuras se crean con los nombres de sus campos: Producto(nombre: "Pan", precio: 900).
- Los nombres van en minúscula, con _ entre palabras: total_del_mes. Pueden llevar tildes y ñ.

## Un programa entero

~~~nova
traigamos suma de "listas"

armemos una estructura Producto que tiene:
  un nombre (texto)
  un precio (entero)
  un stock (entero desde 0) que empieza en 0

armemos un tipo Pago que puede ser:
  efectivo
  tarjeta(cuotas: entero entre 1 y 12)

creemos una lista de Producto llamada productos
agreguemos Producto(nombre: "Pan", precio: 900, stock: 2) a productos
agreguemos Producto(nombre: "Queso", precio: 4000) a productos

armemos una función final que recibe un precio (entero) y un pago (Pago) y devuelve un entero y no usa nada:
  según pago:
    caso efectivo:
      devolver redondear(precio * 0.9)
    caso tarjeta(cuotas):
      devolver precio + cuotas * 100

armemos una función vender que recibe un nombre (texto) y devuelve un entero y puede fallar:
  para cada i, producto de productos:
    si producto.nombre == nombre:
      si producto.stock == 0:
        fallemos con "no queda {nombre}"
      restemos 1 de productos[i].stock
      devolver final(producto.precio, Pago.efectivo)
  fallemos con "no hay {nombre}"

para cada nombre de ["Pan", "Queso", "Vino"]:
  intentemos:
    mostremos "{nombre}: ${"$"}{vender(nombre)}"
  si falla por un motivo:
    mostremos motivo

armemos una lista caros con cada p de productos que cumpla: p.precio > 1000
armemos una lista precios con p.precio por cada p de productos
ordenemos productos por precio, de mayor a menor
mostremos "{largo(caros)} caro, {suma(precios)} en total, primero {productos[0].nombre}"

armemos una prueba "la tarjeta suma por cuota":
  comprobemos que final(1000, Pago.tarjeta(cuotas: 3)) == 1300
~~~

~~~salida
Pan: $810
no queda Queso
no hay Vino
1 caro, 4900 en total, primero Queso
~~~

## Las demás frases

~~~nova
creemos un dato nota que empieza en 7
creemos un dato pi que vale 3.14 y no cambia
creemos un dato apodo (opcional texto) que empieza en nada
creemos un diccionario de texto a entero llamado edades que empieza con {"Ana": 30}

cambiemos nota a nota * 2
sumemos 1 a nota
cambiemos edades["Leo"] a 25
quitemos edades["Ana"]

si nota >= 10 y no contiene("abc", "z"):
  mostremos "alta"
si no si nota == 5:
  mostremos "media"
si no:
  mostremos "baja"

si hay edad = edades["Leo"]:
  mostremos edad + 1
mostremos apodo si falta "sin apodo"
mostremos "par" si nota % 2 == 0 si no "impar"

para cada nombre, edad de edades:
  mostremos "{nombre} {edad}"
para cada i desde 1 hasta 10 de a 4:
  si i == 5:
    sigamos
  mostremos i
repitamos 2 veces:
  mostremos "eco"
mientras nota > 14:
  restemos 1 de nota
mostremos pi * nota
~~~

~~~salida
alta
26
sin apodo
impar
Leo 25
1
9
eco
eco
43.96
~~~

Preguntar, archivos y datos que se guardan solos:

~~~nova respuestas: Ana | 30
creemos una lista de textos llamada nombres, guardada en "nombres.json"

preguntemos "¿Nombre? " y guardemos la respuesta en nombre
preguntemos "¿Edad? " y guardemos la respuesta en edad como entero
agreguemos "{nombre}, {edad}" a nombres

intentemos:
  escribamos unir(nombres, "\n") en el archivo "nombres.txt"
  leamos el archivo "nombres.txt" y guardemos el texto en contenido
  mostremos contenido
si falla por un motivo:
  mostremos motivo
~~~

~~~salida
Ana, 30
~~~

Una web. El html se protege solo, y "escuchemos" va siempre al final:

~~~nova pedido: GET /hola/Ana
traigamos json, redirigir de "web"
traigamos a_json de "json"

creemos una lista de textos llamada visitas

cuando alguien entre a "/hola/{nombre}":
  respondamos con la página "<h1>Hola, {nombre}</h1>"

cuando alguien entre a "/api/visitas":
  respondamos con json(a_json(visitas))

cuando alguien mande un formulario a "/anotar" con pedido:
  agreguemos pedido.formulario["nombre"] si falta "Alguien" a visitas
  respondamos con redirigir("/hola/vos")

escuchemos en el puerto 3000
~~~

~~~salida
<h1>Hola, Ana</h1>
~~~

Una función puede decir qué usa: "y usa archivos", "y usa archivos, internet y preguntas" o "y no usa nada". Si usa otra cosa, hay un error. Conviene decirlo: a quien lee tu código le alcanza con la primera línea para saber qué puede tocar.

Lo de otro archivo se trae con: traigamos crear, Cuenta de "cuentas.nova".
`;

/** Una acción de base, como se declararía. */
function signature({ name, params, returns, fails }: (typeof BUILTINS)[string]): string {
  const said = (t: unknown) => typeName(t as NovaType);
  return `${name}(${params.map(said).join(", ")})${returns === "nada" ? "" : ` devuelve ${name === "de_json" ? "el tipo que diga \"como\"" : said(returns)}`}${fails ? " o falla" : ""}`;
}

/** Lo que ofrece cada parte de la biblioteca, con sus tipos. */
function library(): string {
  const base = (from?: string) => Object.values(BUILTINS).filter(b => b.from === from && !b.internal).map(signature);
  const parts = Object.entries(LIBRARY).map(([name, source]) => {
    const own = [...source.matchAll(/^(?:acción ([\p{L}].*):|(estructura|opciones) ([\p{L}].*):\n((?: {2}.*\n?)+)|fijo ([\p{L}][\p{L}\p{Nd}_]*))/gmu)].map(([, action, kind, type, fields, fixed]) =>
      action ?? fixed ?? `${kind} ${type}(${fields.split("\n").map(f => f.trim()).filter(f => f && !f.startsWith("#")).join(", ")})`);
    return `### "${name}"\n\n${[...own, ...base(name)].map(line => `- ${line}`).join("\n")}`;
  });
  return `## Biblioteca\n\nEstas están siempre. Cualquiera se puede llamar con punto: "a,b".separar(",").\n\n${base().map(line => `- ${line}`).join("\n")}\n\nLas demás se traen: traigamos hoy, fecha_larga de "fechas". "o falla" quiere decir que hay que atenderla. El orden es siempre el mismo: primero de dónde sale, después lo demás, como en escribir_archivo("a.txt", contenido), copiar_archivo(desde, hasta), reemplazar(texto, qué, por) o tramo(xs, desde, hasta sin incluir).\n\n${parts.join("\n\n")}\n`;
}

export const guide = (): string => `${GUIDE.replaceAll("~~~", "```")}\n${library()}`;
