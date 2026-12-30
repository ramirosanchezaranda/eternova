# eterNova

**Un lenguaje de programación que se escribe como se habla, en español.** Con él se hacen programas de la terminal, páginas web y APIs.

**[Presentación y demostración](https://eternova-leng.vercel.app)**, sin instalar nada · [Manual](docs/manual.md) · [Cómo funciona por dentro](docs/como-funciona.md) · [Sistema de diseño](docs/diseno.md)

[![La presentación de eterNova: el título «Programar en español» sobre un planeta de tonos violetas y naranjas](docs/imagenes/pagina.jpg)](https://eternova-leng.vercel.app)

*In English: eterNova is a programming language written in natural Spanish. It has a statically typed checker and two backends that must produce identical output: one generates JavaScript, the other native binaries through Rust. It comes with a browser playground, a VS Code extension and full documentation. No runtime dependencies.*

## Cómo se ve

```nova
armemos una estructura Gasto que tiene:
  un nombre (texto)
  unos pesos (entero)

creemos un dato gastos que vale [Gasto(nombre: "Pan", pesos: 1500), Gasto(nombre: "Luz", pesos: 48000)]

creemos un dato total que empieza en 0
para cada gasto de gastos:
  mostremos "{gasto.nombre}: ${gasto.pesos}"
  sumemos gasto.pesos a total
mostremos "En total: ${total}"
```

```salida
Pan: $1500
Luz: $48000
En total: $49500
```

Si algo está mal, lo dice antes de ejecutar, con el problema y la solución:

```nova error N301
creemos un dato edad que empieza en 25
mostremos edda
```

```terminal
Error N301 en principal.nova, línea 2, columna 11

  2 | mostremos edda
    |           ^^^^

Problema: "edda" no existe
Solución: ¿Quisiste decir "edad"?
Más detalle: eternova explicar N301
```

En la demostración, las correcciones aparecen debajo de cada línea, y muchas se arreglan con un toque:

![Un programa con dos errores marcados en rojo, cada uno con su explicación y un botón para corregirlo](docs/imagenes/errores.png)

Una web son cuatro renglones:

```nova pedido: GET /hola/Ana
cuando alguien entre a "/hola/{nombre}":
  respondamos con la página "<h1>Hola, {nombre}</h1>"

escuchemos en el puerto 3000
```

```salida
<h1>Hola, Ana</h1>
```

## Qué se puede hacer

**[Tareas](examples/tareas/LEEME.md):** una web con cuentas, sesiones, vencimientos y archivos adjuntos, escrita entera en eterNova.

![Una lista de tareas con un almanaque de pared al costado](docs/imagenes/tareas.png)

**Un libro de visitas**, que anda adentro del navegador, con su servidor y sus archivos guardados:

![El programa del libro de visitas y, al lado, la web funcionando con tres firmas](docs/imagenes/web.png)

En **[examples](examples/LEEME.md)** hay más programas enteros: stock y ventas, una API, el clima, un buscador y un juego.

## Por dentro

Son unas 11.800 líneas de TypeScript, sin ningún paquete en lo que se ejecuta.

```mermaid
flowchart LR
  A[archivo .nova] --> B[Lexer] --> C[Frases a forma corta] --> D[Parser] --> E[Revisor de tipos]
  E --> F[JavaScript] --> H[Mismo resultado]
  E --> G[Rust, ejecutable nativo] --> H
```

- **Dos motores que tienen que dar lo mismo, letra por letra.** Una prueba compila y ejecuta cada programa en los dos: 528 comparaciones, 0 diferencias.
- **Más de 2.000 pruebas**, y dos herramientas aparte: una inventa programas y compara los motores, y la otra los rompe a propósito para buscar fallas.
- **La documentación se ejecuta.** Cada ejemplo del manual y de la especificación es una prueba.
- **Velocidad:** el ejecutable va de igual a 7 veces más lento que el mismo programa escrito a mano en Rust, con enteros exactos y posiciones comprobadas. [Las mediciones](docs/como-funciona.md).
- **Los errores son parte del diseño:** dicen el problema, el lugar exacto y la solución, y uno no trae otros.

La idea, el diseño del lenguaje y las decisiones son de [Ramiro Sánchez Aranda](https://github.com/ramirosanchezaranda). El código se escribió con Claude, de Anthropic.

## Empezar

Hace falta [Node.js](https://nodejs.org) 22.12 o superior.

```bash
npm install -g eternova
eternova nuevo tienda              # crea la carpeta tienda; con --web, una web
cd tienda
eternova principal.nova            # lo ejecuta
```

**Todavía no está publicado en npm.** Hasta entonces, en lugar de la primera línea van estas dos, desde esta carpeta: `npm install` y `npm link`.

En Windows, si PowerShell dice que la ejecución de scripts está deshabilitada, usá el Símbolo del sistema.

- Si nunca programaste: **[Aprender a programar con eterNova](docs/aprender.md)**. En una hora tenés un programa tuyo.
- Si ya programás: el **[manual](docs/manual.md)**. Tiene una [tabla](docs/manual.md#30-consulta-rápida) con cómo se dice acá cada cosa de JavaScript.

## Qué trae

- **Dos formas de escribir:** la natural, como arriba, y una [corta](docs/manual.md#la-forma-corta), que se pueden mezclar. Un comando pasa de una a la otra, y las dos andan igual de rápido.
- **Todo en español:** el lenguaje, los errores, la ayuda y la documentación. Sin tildes también se entiende.
- **Tipos que se deducen solos.** Un valor que puede faltar o una cuenta que puede fallar no se usan sin decir qué pasa en ese caso.
- **Permisos a la vista:** una función puede decir `usa archivos` o `no usa nada`. Si después usa otra cosa, el programa [no se ejecuta](docs/manual.md#permisos).
- **Límites:** `una edad (entero entre 0 y 120)`. Un valor imposible nunca llega a guardarse.
- **Preparado para trabajar con una IA:** `eternova guía` le explica el lenguaje y `eternova revisar --json` le dice los errores, para que se corrija sola. [La guía](docs/ia.md).
- **Datos que se guardan solos:** `creemos una lista de textos llamada nombres, guardada en "nombres.json"`.
- **Una web sin instalar nada más:** rutas, formularios, archivos subidos, sesiones y JSON. El html se protege solo.
- **Pruebas en el mismo archivo,** con archivos, respuestas, internet y fechas de mentira.
- **Ejecutables:** con [Rust](https://rustup.rs) instalado, `eternova compilar` hace un programa que funciona sin nada más.
- **Extensión de VS Code:** colores, errores mientras escribís, formato y un botón para ejecutar.

El programa y su resultado, lado a lado:

![Un programa que calcula un promedio de notas y, a la derecha, su resultado](docs/imagenes/demostracion.png)

## Más

- **[Publicar una web](docs/publicar.md):** dejarla en internet, con dominio y HTTPS.
- **[Lo que no hace](docs/manual.md#31-lo-que-eternova-no-hace):** mejor saberlo antes de elegirlo.
- **[Cambios](CAMBIOS.md):** qué trajo cada versión.
- **[Cómo funciona por dentro](docs/como-funciona.md):** arquitectura, decisiones, velocidad y cómo sumar funciones.
- **[Especificación](docs/especificacion.md)** y **[plan](docs/plans/README.md):** qué tiene que hacer, con ejemplos que se ejecutan, y cómo se llegó.

Es un proyecto experimental. Se probó en Linux y, con Wine, los programas para Windows; todavía no en una computadora con Windows, ni en Mac. Licencia [MIT](LICENSE).
