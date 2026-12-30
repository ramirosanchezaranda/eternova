# eterNova para una IA

eterNova es un lenguaje de programación en español, con tipos, que se revisa antes de ejecutarse. Los programas terminan en .nova. Esta guía alcanza para escribirlo: no supongas que algo existe porque está en otro lenguaje.

## Cómo trabajar

1. Escribí el programa en la forma natural, la de estos ejemplos.
2. Revisalo: "eternova revisar --json principal.nova". Devuelve una línea de JSON.
3. Corregí lo que diga cada "problema". La "solucion" suele alcanzar tal cual. Para saber más: "eternova explicar N303".
4. Repetí hasta que "errores" sea 0. Después, "eternova probar" y "eternova formatear".

```json
{"errores":1,"avisos":0,"problemas":[{"tipo":"error","codigo":"N301","archivo":"principal.nova","linea":2,"columna":11,"hasta_linea":2,"hasta_columna":15,"problema":"\"edda\" no existe","solucion":"¿Quisiste decir \"edad\"?"}]}
```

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

```nova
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
    mostremos "{nombre}: ${vender(nombre)}"
  si falla por un motivo:
    mostremos motivo

armemos una lista caros con cada p de productos que cumpla: p.precio > 1000
armemos una lista precios con p.precio por cada p de productos
ordenemos productos por precio, de mayor a menor
mostremos "{largo(caros)} caro, {suma(precios)} en total, primero {productos[0].nombre}"

armemos una prueba "la tarjeta suma por cuota":
  comprobemos que final(1000, Pago.tarjeta(cuotas: 3)) == 1300
```

```salida
Pan: $810
no queda Queso
no hay Vino
1 caro, 4900 en total, primero Queso
```

## Las demás frases

```nova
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
```

```salida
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
```

Preguntar, archivos y datos que se guardan solos:

```nova respuestas: Ana | 30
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
```

```salida
Ana, 30
```

Una web. El html se protege solo, y "escuchemos" va siempre al final:

```nova pedido: GET /hola/Ana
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
```

```salida
<h1>Hola, Ana</h1>
```

Una función puede decir qué usa: "y usa archivos", "y usa archivos, internet y preguntas" o "y no usa nada". Si usa otra cosa, hay un error. Conviene decirlo: a quien lee tu código le alcanza con la primera línea para saber qué puede tocar.

Lo de otro archivo se trae con: traigamos crear, Cuenta de "cuentas.nova".

## Biblioteca

Estas están siempre. Cualquiera se puede llamar con punto: "a,b".separar(",").

- largo(colección) devuelve entero
- contiene(colección, elemento) devuelve booleano
- minúsculas(texto) devuelve texto
- recortar(texto) devuelve texto
- redondear(decimal) devuelve entero
- cociente(entero, entero) devuelve entero
- preguntar(texto) devuelve texto
- preguntar_entero(texto) devuelve entero
- preguntar_decimal(texto) devuelve decimal
- entero(texto) devuelve entero o falla
- decimal(texto) devuelve decimal o falla
- es_entero(texto) devuelve booleano
- es_decimal(texto) devuelve booleano
- separar(texto, texto) devuelve lista de texto
- unir(lista de texto, texto) devuelve texto
- reemplazar(texto, texto, texto) devuelve texto
- empieza_con(texto, texto) devuelve booleano
- termina_con(texto, texto) devuelve booleano

Las demás se traen: traigamos hoy, fecha_larga de "fechas". "o falla" quiere decir que hay que atenderla. El orden es siempre el mismo: primero de dónde sale, después lo demás, como en escribir_archivo("a.txt", contenido), copiar_archivo(desde, hasta), reemplazar(texto, qué, por) o tramo(xs, desde, hasta sin incluir).

### "web"

- estructura ArchivoSubido(campo: texto, nombre: texto, tipo: texto, tamaño: entero, temporal: texto)
- estructura Pedido(método: texto, ruta: texto, consulta: diccionario de texto a texto, formulario: diccionario de texto a texto, cookies: diccionario de texto a texto, cabeceras: diccionario de texto a texto, cuerpo: texto, ip: texto, archivos: lista de ArchivoSubido = [])
- estructura Cookie(valor: texto, segundos: entero)
- estructura Respuesta(estado: entero, tipo: texto, cuerpo: texto, cabeceras: diccionario de texto a texto, cookies: diccionario de texto a Cookie, archivo: texto = "")
- página(contenido: html) devuelve Respuesta
- responder(estado: entero, contenido: html) devuelve Respuesta
- archivo(tipo: texto, contenido: texto) devuelve Respuesta
- json(contenido: texto, estado: entero = 200) devuelve Respuesta
- enviar_archivo(ruta: texto, nombre: texto = "") devuelve Respuesta o falla
- archivo_de(p: Pedido, campo: texto) devuelve opcional ArchivoSubido
- guardar_subido(a: ArchivoSubido, destino: texto) o falla
- redirigir(ruta: texto) devuelve Respuesta

### "seguridad"

- cifrar_clave(clave: texto) devuelve texto
- clave_coincide(clave: texto, cifrada: texto) devuelve booleano
- código_secreto() devuelve texto
- huella(texto) devuelve texto

### "json"

- a_json(cualquiera) devuelve texto
- a_json_legible(cualquiera) devuelve texto
- de_json(texto) devuelve el tipo que diga "como" o falla

### "archivos"

- leer_archivo(texto) devuelve texto o falla
- escribir_archivo(texto, texto) o falla
- agregar_a_archivo(texto, texto) o falla
- copiar_archivo(texto, texto) o falla
- mover_archivo(texto, texto) o falla
- borrar_archivo(texto) o falla
- existe(texto) devuelve booleano
- es_carpeta(texto) devuelve booleano
- es_archivo(texto) devuelve booleano
- es_enlace(texto) devuelve booleano
- listar_carpeta(texto) devuelve lista de texto o falla
- crear_carpeta(texto) o falla
- borrar_carpeta(texto) o falla

### "sistema"

- variable(nombre: texto) devuelve opcional texto
- argumentos() devuelve lista de texto
- esperar(decimal)
- salir(entero)

### "fechas"

- estructura Fecha(año: entero, mes: entero, día: entero)
- estructura Momento(fecha: Fecha, hora: entero, minuto: entero, segundo: entero)
- momento_de(segundos: entero) devuelve Momento
- hora_a_texto(m: Momento) devuelve texto
- momento_actual() devuelve Momento
- hoy() devuelve Fecha
- crear_fecha(año: entero, mes: entero, día: entero) devuelve Fecha o falla
- fecha_de_texto(t: texto) devuelve Fecha o falla
- fecha_a_texto(f: Fecha) devuelve texto
- fecha_iso(f: Fecha) devuelve texto
- fecha_larga(f: Fecha) devuelve texto
- sumar_días(f: Fecha, n: entero) devuelve Fecha
- sumar_meses(f: Fecha, n: entero) devuelve Fecha
- días_entre(a: Fecha, b: Fecha) devuelve entero
- día_de_semana(f: Fecha) devuelve entero

### "azar"

- entero_al_azar(desde: entero, hasta: entero) devuelve entero
- decimal_al_azar() devuelve decimal
- elegir de A(xs: lista de A) devuelve A
- mezclar de A(xs: lista de A) devuelve lista de A

### "internet"

- estructura Consulta(dirección: texto, parámetros: diccionario de texto a texto = {}, método: texto = "GET", cabeceras: diccionario de texto a texto = {}, cuerpo: texto = "", segundos: entero = 10)
- estructura RespuestaWeb(estado: entero, cabeceras: diccionario de texto a texto, cuerpo: texto)
- pedir(dirección: texto, parámetros: diccionario de texto a texto = {}) devuelve RespuestaWeb o falla
- codificar(t: texto) devuelve texto
- consultar(c: Consulta) devuelve RespuestaWeb o falla

### "listas"

- filtrar de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve lista de A
- convertir de A a B(xs: lista de A, f: acción(A) devuelve B) devuelve lista de B
- acumular de A a B(xs: lista de A, inicial: B, f: acción(B, A) devuelve B) devuelve B
- buscar de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve opcional A
- buscar_posición de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve opcional entero
- alguno de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve booleano
- todos de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve booleano
- contar de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve entero
- invertir de A(xs: lista de A) devuelve lista de A
- insertar de A(xs: lista de A, posición: entero, x: A) devuelve lista de A
- sin_repetir de A(xs: lista de A) devuelve lista de A
- agrupar de A(xs: lista de A, clave: acción(A) devuelve texto) devuelve diccionario de texto a lista de A
- ordenar(lista de A) devuelve lista de A
- ordenar_por(lista de A, acción(A) devuelve B) devuelve lista de A
- suma(lista de A) devuelve A
- mayor(lista de A) devuelve opcional A
- menor(lista de A) devuelve opcional A
- claves(diccionario de A a B) devuelve lista de A
- valores(diccionario de A a B) devuelve lista de B
- tramo(secuencia, entero, entero) devuelve secuencia
- posición(secuencia, elemento) devuelve opcional entero

### "textos"

- mayúsculas(t: texto) devuelve texto
- sin_tildes(t: texto) devuelve texto
- repetir_texto(t: texto, veces: entero) devuelve texto
- completar(t: texto, ancho: entero, relleno: texto) devuelve texto
- completar_al_final(t: texto, ancho: entero, relleno: texto) devuelve texto
- renglones(t: texto) devuelve lista de texto
- código_de(letra: texto) devuelve entero
- letra_de(código: entero) devuelve texto o falla

### "números"

- pi
- piso(n: decimal) devuelve entero
- techo(n: decimal) devuelve entero
- con_formato(n: decimal, decimales: entero) devuelve texto
- absoluto(A) devuelve A
- máximo(A, A) devuelve A
- mínimo(A, A) devuelve A
- raíz(decimal) devuelve decimal
- potencia(decimal, entero) devuelve decimal
- seno(decimal) devuelve decimal
- coseno(decimal) devuelve decimal
- tangente(decimal) devuelve decimal
- arcotangente(decimal) devuelve decimal
- logaritmo(decimal) devuelve decimal
- exponencial(decimal) devuelve decimal

### "pruebas"

- visitar(ruta: texto, formulario: diccionario de texto a texto = {}, cookies: diccionario de texto a texto = {}, cabeceras: diccionario de texto a texto = {}, cuerpo: texto = "", archivos: diccionario de texto a texto = {}) devuelve Respuesta
- pantalla() devuelve texto

### "tiempo"

- ahora() devuelve entero
