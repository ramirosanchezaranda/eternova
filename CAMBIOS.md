# Cambios

Lo que nota quien usa eterNova. La versión más nueva va arriba.

## 1.2.0 · sin publicar

- **Permisos.** Una acción puede decir qué usa: `armemos una función guardar que recibe un nombre (texto) y usa archivos:`. Si después usa internet, aunque sea a través de otra, el programa no se ejecuta (N312). Es opcional. [Cómo se usan](docs/manual.md#permisos).
- **Límites.** Un número puede decir entre qué valores está: `una edad (entero entre 0 y 120)`, `un stock (entero desde 0)`. Si está escrito, el error sale antes de ejecutar (N313); si se calcula, al guardarlo (N410). [Más](docs/manual.md#10-estructuras).
- **Para trabajar con una IA.** `eternova guía` le explica el lenguaje y `eternova revisar --json` le dice los errores para que se corrija sola. Los proyectos nuevos ya traen las instrucciones. [La guía](docs/ia.md).

## 1.1.0 · sin publicar

- **Forma natural.** Los programas se escriben con frases: `creemos una lista de textos llamada nombres, guardada en "nombres.json"`, `armemos una función saludar que recibe un nombre (texto) y devuelve un texto:`, `para cada nombre de nombres:`. La forma corta (`dato`, `fijo`, `acción`) sigue andando igual, y se pueden mezclar. [Todas las frases](docs/manual.md#la-forma-corta).
- **`eternova formatear --natural` y `--corto`** pasan un programa de una forma a la otra, sin cambiar lo que hace.
- **Ordenar, filtrar y usar archivos sin traer nada:** `ordenemos productos por precio, de mayor a menor`, `armemos una lista baratos con cada p de productos que cumpla: p.precio < 1000`, `borremos el archivo "viejo.txt"`.
- `está vacía`, `no está vacía` y `no es igual a`, con listas y textos.
- `función` es lo mismo que `acción`.
- El manual, los ejemplos, las explicaciones de los errores, los proyectos nuevos y la extensión de VS Code usan la forma natural.

**Arreglado:**

- Un nombre mal escrito en lo que recibe `filtrar` o `convertir` daba tres errores por la misma causa. Ahora da uno.
- En Windows, `"notas.txt/"` contaba como un archivo que existe, y crear `"a/b/.."` no hacía lo mismo al ejecutar que al compilar.

## 1.0.0 · sin publicar

- **Seis programas enteros en [`examples`](examples/LEEME.md):** stock y ventas, una web de tareas con cuentas, una API para un front, el clima, un buscador y un juego de preguntas.
- **[Aprender a programar con eterNova](docs/aprender.md):** una guía de una hora para quien nunca programó.
- **`por cada i, producto en productos:`** da la posición, desde 0, y el elemento. Con listas y con textos.
- **Lo que ya se comprobó no se comprueba de nuevo.** Después de `si no hay p:` con un `devolver`, `p` se usa como un valor común. También en `si hay p y p.stock > 3:`.
- **Un dato `fijo` sirve donde hace falta un valor escrito:** `puerto: entero = PUERTO`, `caso ENTER:`, y lo que recibe una prueba.
- **`con nada: 1`**, para una acción corta que no recibe nada.
- **`nada`, sola en un renglón**, para un bloque donde no hay nada que hacer.
- **Un programa que pregunta se puede probar entero:** `prueba "vende" con respuestas ["pan", "3"]:`, y `pantalla()` dice todo lo que se vio. También se le pueden dar archivos, argumentos, variables de entorno, lo que contesta internet y qué día es.
- **`comprobar falla sacar(500) con "No alcanza"`** comprueba además por qué falló.
- En una prueba, `comprobar carta("Ana") == texto:` compara con varias líneas, y `visitar` puede mandar archivos.
- En la página para probarlo, una web también puede recibir archivos, mostrar fotos, preguntar "¿Seguro?" antes de borrar y llevar a una parte de otra página (`/lista#abajo`).
- **`variable("CLAVE")` también mira en un archivo `.env`:** las claves quedan a mano, y fuera del código.
- **`pedir("https://api.com/buscar", {"q": "té & mate"})`** codifica solo lo que va después del `?`. Para lo que va en el medio de la dirección está `codificar`.
- En `"listas"`: `buscar_posición`, `insertar`, `claves` y `valores`. En `"textos"`: `completar_al_final`. En `"fechas"`: `hora_a_texto`. En `"archivos"`: `mover_archivo`, `es_archivo`, `es_carpeta`, `es_enlace` y `borrar_carpeta`.
- **`leer_archivo` entiende los archivos que guardan Excel, el Bloc de notas viejo y PowerShell,** no solo UTF-8. También `pedir`, con las webs viejas, y eternova, con los programas. El manual explica cómo leer y escribir una [planilla de Excel](docs/manual.md#planillas-de-excel).
- Más ayuda para quien viene de otro lenguaje: `keys`, `findIndex`, `padEnd`, `readFileSync`, `fetch`, `sleep` y otras cincuenta dicen cómo se llaman acá.

**Arreglado:**

- **En la consola de Windows, lo que se contestaba con acentos o eñes llegaba roto:** "Sánchez" era "S�nchez". Pasaba al ejecutar, no en el programa compilado.
- En Windows, `eternova nuevo` y `crear_carpeta` se quedaban dando vueltas para siempre si el sistema no aceptaba el nombre. Ahora falla y dice por qué: `Windows no acepta el nombre "ventas 18:30.txt": no puede llevar ":"`.
- Una ubicación de Windows, como `"C:\Users\Ana"`, daba varios errores sin solución. Ahora da uno, que dice cómo se escribe.
- Si a Rust le falta algo para compilar, como el enlazador en Windows, dice qué instalar en lugar de mostrar un error interno.
- Los mensajes de `"archivos"` son los mismos en todos los sistemas, y un dato guardado que se editó con el Bloc de notas se vuelve a leer.
- En Windows, copiar un archivo sobre sí mismo fallaba, y un programa compilado podía redondear mal 0,49999999999999994.
- Una acción que devolvía un tipo mal escrito daba dos errores.
- Un valor por defecto puede ser una estructura con todos sus datos por defecto, como `caja: Caja = Caja()`, y no importa en qué orden estén escritas. Uno que nunca terminaría se avisa bien.
- Un `usar` de algo que no está ahí daba un error más por cada vez que se usaba. Ahora da uno, y si está en otra parte de la biblioteca dice en cuál. Y si no está en ninguna, la ayuda nombra todo lo que hay: antes le faltaba más de la mitad.
- Un valor de otro tipo en una acción que acepta cualquier tipo daba dos o tres errores por la misma causa. Ahora da uno.
- En un programa compilado, lo que se muestra antes de `esperar` se ve en el momento, aunque la salida vaya a un archivo o al registro de un servidor.
- Compilar `tienda.nova` cuando al lado hay una carpeta `tienda`, o con el programa anterior abierto en Windows, daba un error interno. Ahora dice qué pasa.
- `crear_carpeta("")` fallaba al ejecutar y no hacía nada al compilar. Ahora falla en los dos.
- En la página para probarlo, si una web hacía dos pedidos a la vez, uno podía recibir la respuesta del otro o quedarse esperando, y un enlace a una parte de la misma página la hacía desaparecer. Además, ahora anda en sitios con reglas estrictas, que no dejan fijar la dirección base ni cargar estilos y scripts desde `data:`.

## 0.11.0 · 27 de diciembre de 2026

Las herramientas. Probada en Linux; en Windows, todavía no.

- **`eternova` es un comando.** `eternova principal.nova` ejecuta, y `eternova --ayuda` muestra el resto. Se instala con `npm install -g eternova` cuando el paquete esté publicado; mientras tanto, desde la carpeta del proyecto, con `npm install` y `npm link`.
- **Pruebas adentro del programa:** `prueba "suma bien":` con `comprobar`. Se ejecutan con `eternova probar`, sin tocar ningún archivo ni la red. `visitar` prueba una web sin abrirla.
- **`eternova formatear`** deja el código parejo.
- **`eternova revisar`** también avisa lo que anda pero parece un descuido: algo que no se usa, código que nunca se ejecuta, un dato que puede ser fijo.
- **`eternova nuevo tienda`** arma una carpeta para empezar. Con `--web`, una web.
- **Extensión para VS Code:** colores, errores mientras escribís, arreglos con un toque, formato al guardar, completar y un botón para ejecutar.
- **Una página para probarlo sin instalar nada,** con las correcciones escritas en rojo debajo de cada línea. Se arma con `npm run sitio`.

**Lo que cambia en un programa que ya tenías:** nada. `prueba` y `comprobar` son palabras del lenguaje solo en su lugar.

## 0.10.0 · 23 de diciembre de 2026

La web completa. Probada en Linux; en Windows, todavía no.

- `json(a_json(productos))` arma una API. Los errores también le llegan en JSON a quien espera datos.
- `publicar "publico"` entrega estilos, imágenes o un front ya armado, con su `404.html`. `enviar_archivo` manda uno solo, y lo puede hacer descargar.
- Los formularios reciben archivos: `archivo_de(pedido, "foto")` y `guardar_subido`.
- `permitir "https://mi-front.com"` deja que un front en otra dirección use la API.
- `escuchar 3000 en "0.0.0.0"` atiende a toda la red: desde el celular o desde un contenedor.
- `huella`, para guardar códigos de sesión sin que sirvan para entrar. El login de ejemplo ahora recuerda cuentas y sesiones.
- `copiar_archivo`, para cualquier archivo.
- Una guía nueva: [Publicar una web](docs/publicar.md).

**Lo que cambia en una web que ya tenías:**

- La cabecera `X-Forwarded-For` se cree solo si quien conecta está en una red privada, que es donde está un proxy. Antes, un visitante podía inventar su dirección.
- En la red de tu casa, las cookies ahora andan sin HTTPS.
- Un formulario con archivos ya no se rechaza.

**Arreglado:**

- Al compilar, `entero(separar(texto, "-")[0])` daba un error interno.

## 0.9.0 · 22 de diciembre de 2026

Probada en Linux. En Windows todavía no se probó: es la [tarea 1 del plan](docs/plans/2026-12-22-0.9-cerrar-lo-adelantado.md).

**Dos cosas que pueden pedir un cambio en un programa viejo:**

- `según` pasó a ser una palabra del lenguaje. Si un dato se llamaba así, hay que cambiarle el nombre.
- Lo que empieza con `_` ahora es privado de su archivo: no se puede traer con `usar`.

**Escribir más cómodo**

- Una instrucción sigue en la línea de abajo mientras haya un `(`, `[` o `{` sin cerrar.
- `por cada i desde 1 hasta 10 de a 2`, `cortar` y `seguir`.
- `precio si es_socio si no otro_precio`, para elegir un valor sin un bloque.
- Valores por defecto en los parámetros y en los campos.
- Llamar con punto: `personas.filtrar(...).ordenar_por(...)`.
- Los textos se comparan en el orden del diccionario y se recorren letra por letra. Las listas se suman.

**Tipos**

- `opciones`, con `según` y `es`: un dato que puede ser una de varias cosas, y el aviso si te olvidás de alguna.
- Acciones como valores: `con p: p.edad >= 18`.
- Acciones, estructuras y opciones que sirven para cualquier tipo: `acción último de A(xs: lista de A)`.

**Datos y mundo exterior**

- `dato visitas: entero = 0 guardado en "visitas.json"` recuerda su valor hasta la próxima vez.
- Biblioteca nueva: `"listas"`, `"textos"`, `"números"`, `"json"`, `"archivos"`, `"sistema"`, `"fechas"`, `"azar"` e `"internet"`.

**Errores**

- Un error ya no trae otros de regalo.
- Si escribís algo de otro lenguaje, como `let`, `&&` o `print`, te dice cómo es acá.
- Los errores de la biblioteca señalan tu programa, no el de ella.

**Desde JavaScript**

- Las opciones y las acciones se pueden pasar y recibir.

## 0.1 a 0.6 · diciembre de 2026

La base: datos y tipos, acciones con contratos, estructuras, valores opcionales, diccionarios, fallas, varios archivos, HTML seguro, servidor web, contraseñas cifradas, y dos motores: JavaScript y ejecutables nativos con Rust.
