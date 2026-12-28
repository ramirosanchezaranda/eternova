# Plan para terminar eterNova

**Meta:** que `npm run progreso` dé 100% y se cumplan las cuatro condiciones de la [especificación](../especificacion.md#qué-significa-completo).

**Hoy:** 98%, 171 de 173. Está todo hecho. Las dos que faltan son [instalar](../especificacion.md#57-instalar) y [publicar](../especificacion.md#77-publicación): se marcan cuando el paquete esté en npm y otra persona lo haya usado.

| Plan | Qué deja | Tareas | Estado |
|---|---|---|---|
| [0.9 Cerrar lo adelantado](2026-12-22-0.9-cerrar-lo-adelantado.md) | Todo lo que ya anda, endurecido, probado en Windows y explicado en el manual | 9 | Hecha, menos la tarea 1: necesita tu PC con Windows |
| [0.10 Web](2026-12-22-0.10-web.md) | API en JSON, archivos, subir fotos, un front en otra dirección, y la guía para publicar | 10 | Hecha, menos los pasos 2 y 3 de la tarea 10: necesitan un servidor y un dominio |
| [0.11 Herramientas](2026-12-22-0.11-herramientas.md) | Pruebas, formato, avisos, VS Code, página para probarlo, instalación | 12 | Hecha, menos probar la extensión en tu PC (tarea 9, paso 4) |
| [1.0 Lanzamiento](2026-12-22-1.0-lanzamiento.md) | Seis programas de verdad, documentación final, npm | 10 | Hecha, menos la tarea 9: necesita tus cuentas |

La 1.1 trajo la [forma natural](../especificacion.md#111-forma-natural): se decidió charlando y no tiene un plan aparte.

Cada plan termina en una versión que se puede usar.

## Lo que falta, en orden

Todo esto necesita a Ramiro: su computadora, sus cuentas o su nombre.

1. **Probarlo en Windows.** Se probó con Wine, que se parece pero no es Windows, así que va primero. En la carpeta del proyecto: `npm install`, `npm test` y, con Rust instalado, `npm run test:nativo` y `npm run paquete`. Después, a mano, contestar una pregunta con `ñ` ([0.9, tarea 1](2026-12-22-0.9-cerrar-lo-adelantado.md)). Si algo falla, se arregla antes de seguir.
2. **Probar la extensión** en VS Code: `npm run editor` crea el `.vsix` ([0.11, tarea 9](2026-12-22-0.11-herramientas.md)).
3. **Probar el clima con el servicio de verdad:** `eternova examples/clima/clima.nova "Buenos Aires"`. Se escribió sin poder conectarse a esa web.
4. **Dárselo a alguien** que no conozca el proyecto, con el enlace al README y nada más. Ver dónde se traba.
5. **Subir el código** a GitHub, público, y publicar el paquete: `npm login`, `npm publish --dry-run` para ver qué se sube, y `npm publish`.
6. La página ya está en [eternova-leng.vercel.app](https://eternova-leng.vercel.app): se actualiza sola con cada `git push`. Falta adjuntar el `.vsix` a la versión de GitHub.
7. **Cerrar:** la fecha en `CAMBIOS.md`, sacar del README que no está publicado, ✓ en 5.7 y 7.7, `git tag v1.1.0`.

Aparte, y sin apuro: seguir [la guía para publicar una web](../publicar.md) en un servidor de verdad, con dominio ([0.10, tarea 10](2026-12-22-0.10-web.md)).

## Cómo sigue

Para agregar algo, una sesión nueva de Claude Code en esta carpeta y un pedido concreto. `CLAUDE.md` tiene las reglas: primero el ejemplo en la especificación, después el código en los dos motores. Una sesión por cosa sale más barata y se equivoca menos, porque no arrastra lo anterior.

## Decisiones tomadas

Si alguna no te convence, cambiala antes de publicar: después, cambiar el lenguaje rompe los programas de otros.

| Decisión | En vez de |
|---|---|
| La forma natural es la principal, y la corta sigue andando | Una sola de las dos |
| "Que vale" no cambia y "que empieza en" sí | Tener que aclarar siempre "y no cambia" |
| `opciones Pago:` y `según pago:` / `caso efectivo:` | `enum`, `switch`, `case` |
| Acciones cortas: `con p: p.edad > 17` | `p => p.edad > 17` |
| Llamar con punto: `personas.filtrar(...)` vale para cualquier acción, propia o de la biblioteca | Clases y métodos |
| Tipos variables: `acción primero de A(xs: lista de A)` | `<A>` |
| `dato x: Tipo = inicial guardado en "x.json"` | Una base de datos |
| Lo que empieza con `_` es privado de su archivo | `export`, `private` |
| Quedan afuera clases, tareas a la vez, paquetes de terceros y expresiones regulares | Hacer un lenguaje más grande y más difícil |
| Licencia MIT: cualquiera lo puede usar, también para vender | Una que obligue a compartir los cambios |
| La página es la presentación del proyecto, en negro con lima, violeta y naranja, y la demostración está adentro | Otra identidad: está en `docs/diseno.md`, `sitio/estilos.css` y `sitio/icono.svg` |
| La web de tareas es un almanaque de pared | Otro diseño: está en `examples/tareas/publico/estilos.css` |
| La extensión da formato al guardar | Que cada uno lo prenda |

## Qué tan firme es la base

Probado en Linux, con todo lo que está escrito como hecho. En Windows, con Wine: las pruebas y la comparación de los dos motores.

- Los ejemplos de la especificación y del manual pasan en los dos motores.
- 450 programas inventados al azar, con casi todo el lenguaje, muestran exactamente lo mismo en los dos.
- Casi 300.000 programas rotos a propósito: ninguno dio un error interno.
- Los seis programas de `examples` se usaron de verdad, también compilados, y las dos webs, en un navegador.

Lo que **no** está probado: nada en una computadora con Windows ni en macOS, el clima con el servicio de verdad, y la guía para publicar desde el dominio en adelante.
