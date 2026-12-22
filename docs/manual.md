# Manual de eterNova

Versión 0.6. Para aprender el lenguaje desde cero y para consultarlo después.

**Contenido:** [1. Primer programa](#1-primer-programa) · [2. Datos](#2-datos) · [3. Tipos](#3-tipos) · [4. Cuentas y textos](#4-cuentas-y-textos) · [5. Decidir](#5-decidir) · [6. Repetir](#6-repetir) · [7. Listas](#7-listas) · [8. Acciones](#8-acciones) · [9. Contratos](#9-contratos) · [10. Estructuras](#10-estructuras) · [11. Valores opcionales](#11-valores-opcionales) · [12. Diccionarios](#12-diccionarios) · [13. Fallas](#13-fallas) · [14. Preguntar](#14-preguntar) · [15. Varios archivos](#15-varios-archivos) · [16. Páginas HTML](#16-páginas-html) · [17. Servidor web](#17-servidor-web) · [18. Biblioteca](#18-biblioteca) · [19. Errores](#19-errores) · [20. Crear un ejecutable](#20-crear-un-ejecutable) · [21. Usarlo desde JavaScript](#21-usarlo-desde-javascript) · [22. Consulta rápida](#22-consulta-rápida) · [23. Lo que todavía no tiene](#23-lo-que-todavía-no-tiene)

## 1. Primer programa

Hace falta Node.js 20 o superior. En la carpeta del proyecto:

```bash
npm install
```

Creá un archivo `hola.nova`:

```nova
# Esto es un comentario: el programa lo ignora
mostrar "Hola, mundo"
```

Y ejecutalo con `npm run nova -- hola.nova`:

```salida
Hola, mundo
```

Tres reglas para todo lo que sigue:

- Va una instrucción por línea, sin punto final ni punto y coma.
- Los bloques se marcan con `:` y dos espacios de indentación.
- Las tildes son opcionales en las palabras del lenguaje (`accion` vale), pero no en los nombres que elegís vos.

La primera línea puede ser `programa "Nombre"`. Es opcional y no cambia nada.

## 2. Datos

`dato` crea algo que puede cambiar. `fijo` crea algo que no.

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

| Tipo | Ejemplos |
|---|---|
| `texto` | `"Ana"`, `""` |
| `entero` | `25`, `-3` |
| `decimal` | `2.5`, `-0.1` |
| `booleano` | `verdadero`, `falso` |
| `lista de ...` | `[1, 2, 3]` |
| `diccionario de ... a ...` | `{"Ana": 30, "Leo": 25}` |
| `opcional ...` | un valor, o `nada` |
| [`html`](#16-páginas-html) | `html "<b>Hola</b>"` |
| Tus estructuras | `Persona(nombre: "Ana")` |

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

Un tipo común nunca está vacío. Si un valor puede faltar, hay que decirlo con [`opcional`](#11-valores-opcionales).

## 4. Cuentas y textos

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

Dentro de un texto, `\n` es un salto de línea, `\"` una comilla y `\{` una llave.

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

Los enteros son exactos hasta 9007199254740991. Si una cuenta se pasa, da error en vez de redondear. Los decimales son aproximados, como en casi todos los lenguajes: para plata conviene usar centavos enteros.

## 5. Decidir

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

## 6. Repetir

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

## 7. Listas

Todos los elementos son del mismo tipo y la primera posición es la **0**.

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

## 8. Acciones

Una acción es un bloque con nombre. Declara qué recibe y qué devuelve:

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

Al crearla se completan todos los campos, por nombre y en cualquier orden.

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

## 11. Valores opcionales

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
- `hay x` es una condición: `si no hay x:`.

No se puede usar un opcional sin comprobarlo. Es el error que en otros lenguajes aparece recién al ejecutar, como "undefined is not an object":

```nova error N310
dato edad: opcional entero = nada
mostrar edad + 1
```

## 12. Diccionarios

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

## 13. Fallas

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

## 14. Preguntar

| Acción | Qué hace |
|---|---|
| `preguntar("¿Nombre?")` | Espera una respuesta y la devuelve como texto |
| `preguntar_entero("¿Edad?")` | Insiste hasta recibir un entero |
| `preguntar_decimal("¿Precio?")` | Insiste hasta recibir un número |
| `entero("8")`, `decimal("3,5")` | Convierten un texto. Pueden fallar: [hay que atenderlo](#13-fallas) |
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

## 15. Varios archivos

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

## 16. Páginas HTML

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

## 17. Servidor web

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
| `método`, `ruta`, `cuerpo`, `ip` | El resto, como texto |

Los cuatro primeros son diccionarios de texto: lo que no vino es `nada`.

Una ruta devuelve un html o una `Respuesta`, que se arma con estas acciones de `"web"`:

| Acción | Para qué |
|---|---|
| `responder(404, html "...")` | Una página con otro estado |
| `redirigir("/inicio")` | Mandar a otra página de la misma web |
| `archivo("text/css", estilos)` | Enviar otra cosa, como CSS o texto |

Antes de devolverla se le pueden agregar cookies y cabeceras. Una cookie con 0 segundos se borra.

```nova
usar Cookie, redirigir de "web"

atender "GET /":
  dato respuesta = redirigir("/inicio")
  cambiar respuesta.cookies["tema"] a Cookie(valor: "oscuro", segundos: 3600)
  cambiar respuesta.cabeceras["Cache-Control"] a "no-cache"
  devolver respuesta

escuchar 3000
```

**Lo que ya viene resuelto:**

- Un formulario enviado desde otra web se rechaza.
- Las cookies no se pueden leer con JavaScript y, fuera de tu computadora, solo viajan por HTTPS.
- `redirigir` no puede sacar a nadie a otra web.
- Si una ruta falla, el visitante ve una página de error y el servidor sigue. El detalle aparece solo en la terminal.

**Límites:** atiende los pedidos de a uno, acepta hasta 1 MB por envío y no recibe archivos.

**Para publicarlo:** el servidor solo escucha en tu computadora. En internet va detrás de un programa que agregue HTTPS, como [Caddy](https://caddyserver.com), que se configura así:

```text
mi-web.com {
  reverse_proxy 127.0.0.1:3000
}
```

Si usás otro, tiene que pasar las cabeceras `Host` y `X-Forwarded-For`.

**Ejemplo completo:** `examples/login` tiene cuentas, contraseñas, sesiones y bloqueo por intentos, todo escrito en eterNova. Se inicia con `npm run login`. El corazón son estos contratos:

```text
asegura no resultado.permitido o clave_correcta
asegura no resultado.permitido o no está_bloqueado(intentos, ahora)
```

Si alguien modifica la acción y por error deja entrar sin la clave, el visitante recibe una página de error en vez del acceso.

## 18. Biblioteca

Viene con el lenguaje y se trae con `usar`, sin `.nova`:

| Parte | Qué ofrece |
|---|---|
| `"web"` | `Pedido`, `Respuesta`, `Cookie`, `página`, `responder`, `redirigir`, `archivo` |
| `"seguridad"` | `cifrar_clave`, `clave_coincide`, `código_secreto` |
| `"tiempo"` | `ahora` |
| `"listas"` | `filtrar`, `convertir`, `acumular`, `buscar`, `alguno`, `todos`, `contar`, `invertir`, `sin_repetir`, `agrupar`, `ordenar`, `ordenar_por`, `suma`, `mayor`, `menor`, `tramo`, `posición` |
| `"textos"` | `mayúsculas`, `sin_tildes`, `repetir_texto`, `completar`, `renglones`, `código_de`, `letra_de` |
| `"números"` | `pi`, `piso`, `techo`, `con_formato`, `absoluto`, `máximo`, `mínimo`, `raíz`, `potencia`, `seno`, `coseno`, `tangente`, `arcotangente`, `logaritmo`, `exponencial` |
| `"json"` | `a_json`, `a_json_legible`, `de_json` |
| `"archivos"` | `leer_archivo`, `escribir_archivo`, `agregar_a_archivo`, `borrar_archivo`, `existe`, `listar_carpeta`, `crear_carpeta` |
| `"sistema"` | `argumentos`, `variable`, `esperar`, `salir` |
| `"fechas"` | `Fecha`, `Momento`, `hoy`, `momento_actual`, `momento_de`, `crear_fecha`, `fecha_de_texto`, `fecha_a_texto`, `fecha_iso`, `fecha_larga`, `sumar_días`, `sumar_meses`, `días_entre`, `día_de_semana` |
| `"azar"` | `entero_al_azar`, `decimal_al_azar`, `elegir`, `mezclar` |
| `"internet"` | `Consulta`, `RespuestaWeb`, `pedir`, `consultar` |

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

`código_secreto()` devuelve un texto imposible de adivinar, para reconocer una sesión. `ahora()` devuelve los segundos desde 1970, para medir cuánto pasó.

## 19. Errores

Casi todos aparecen antes de ejecutar. Este programa:

```nova error N301
dato edad = 25
mostrar edda
```

muestra:

```text
Error N301 en edad.nova, línea 2, columna 9

  2 | mostrar edda
    |         ^^^^

Problema: "edda" no existe
Solución: ¿Quisiste decir "edad"?
```

Para una explicación larga con ejemplos: `npm run nova -- explicar N301`.

Para revisar sin ejecutar: `npm run nova -- revisar edad.nova`.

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
| N209 | Valor por defecto no válido |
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
<!-- errores:fin -->

## 20. Crear un ejecutable

`npm run nova -- programa.nova` compila a JavaScript y ejecuta en el momento. Para la mayor velocidad, se puede crear un programa nativo:

```bash
npm run nova -- compilar programa.nova
./programa
```

Necesita [Rust](https://rustup.rs) instalado en la máquina que compila. El ejecutable después funciona solo, sin Node ni Rust, en el mismo sistema operativo donde se compiló.

Los dos modos hacen exactamente lo mismo, servidor web incluido. Hay una sola diferencia: el nativo soporta acciones que se llaman a sí mismas muchas más veces.

## 21. Usarlo desde JavaScript

Un proyecto en JavaScript o TypeScript puede usar acciones escritas en eterNova:

```ts
import { load } from "./src/index.js";

const { actions, diagnostics } = load(`
acción total(precio: entero, cantidad: entero) devuelve entero:
  requiere cantidad > 0
  devolver precio * cantidad
`);

actions.total(1500, 2); // 3000
actions.total(1500, 0); // lanza NovaError: no se cumplió el contrato
```

- `diagnostics` trae los errores del programa; si hay alguno, `actions` no existe.
- Las estructuras entran y salen como objetos comunes, y se comprueba el tipo de cada valor.
- `nada` es `null`, los diccionarios salen como `Map`, y una falla lanza `NovaFailure`.

## 22. Consulta rápida

| JavaScript | eterNova |
|---|---|
| `let x = 1` | `dato x = 1` |
| `const x = 1` | `fijo x = 1` |
| `x = 2` | `cambiar x a 2` |
| `console.log(x)` | `mostrar x` |
| `` `Hola ${x}` `` | `"Hola {x}"` |
| `if / else if / else` | `si / si no si / si no` |
| `&&`, `\|\|`, `!` | `y`, `o`, `no` |
| `for (const x of xs)` | `por cada x en xs:` |
| `while (x)` | `mientras x:` |
| `xs.push(1)` | `agregar 1 a xs` |
| `xs.length` | `largo(xs)` |
| `xs.includes(1)` | `contiene(xs, 1)` |
| `Math.round(x)` | `redondear(x)` |
| `Math.trunc(a / b)` | `cociente(a, b)` |
| `function f(n: number): number` | `acción f(n: entero) devuelve entero:` |
| `return x` | `devolver x` |
| `xs.splice(0, 1)` | `quitar xs[0]` |
| `new Map([["a", 1]])` | `{"a": 1}` |
| `m.get("a")` | `m["a"]` |
| `m.set("a", 2)` | `cambiar m["a"] a 2` |
| `null` | `nada` |
| `string \| null` | `opcional texto` |
| `x ?? 0` | `x si falta 0` |
| `if (x !== null)` | `si hay x:` |
| `try / catch (e)` | `intentar: / si falla e:` |
| `throw new Error("...")` | `fallar "..."` |
| `interface` / `type` | `estructura` |
| `s.split(",")` | `separar(s, ",")` |
| `xs.join(", ")` | `unir(xs, ", ")` |
| `s.replaceAll("a", "b")` | `reemplazar(s, "a", "b")` |
| `s.startsWith("a")` | `empieza_con(s, "a")` |
| `import { f } from "./a.js"` | `usar f de "a.nova"` |
| `app.get("/ver/:id", ...)` | `atender "GET /ver/{id}":` |
| `app.listen(3000)` | `escuchar 3000` |

**Palabras reservadas:** `programa`, `dato`, `fijo`, `cambiar`, `agregar`, `mostrar`, `acción`, `estructura`, `devolver`, `requiere`, `asegura`, `resultado`, `si`, `sino`, `no`, `mientras`, `repetir`, `por`, `y`, `o`, `es`, `verdadero`, `falso`, `largo`, `nada`, `hay`, `falta`, `falla`, `fallar`, `intentar`, `quitar`, `usar`, `atender`, `escuchar`, `según`.

## 23. Lo que todavía no tiene

**Ya anda, pero este manual todavía no lo explica.** Mientras tanto está en la [especificación](especificacion.md), con ejemplos:

- [Varias líneas, contar, cortar, elegir un valor, valores por defecto y llamar con punto](especificacion.md#1-escribir-cómodo).
- [Opciones, `según`, tipos variables, acciones como valores y una biblioteca de listas, textos y números](especificacion.md#2-tipos-completos).
- [JSON, archivos, datos guardados, argumentos, fechas, azar e internet](especificacion.md#3-datos-y-mundo-exterior).

**Falta hacer:**

- [En la web](especificacion.md#4-web): responder JSON, imágenes y estilos en archivos, recibir archivos.
- [Herramientas](especificacion.md#5-herramientas): pruebas, formato automático, avisos, editor e instalación con un comando.

El orden y los pasos están en el [plan](plans/README.md).
