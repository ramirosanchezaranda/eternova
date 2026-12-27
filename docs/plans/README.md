# Plan para terminar eterNova

**Meta:** que `npm run progreso` dé 100% y se cumplan las cuatro condiciones de la [especificación](../especificacion.md#qué-significa-completo).

**Hoy:** 94%, 133 de 141. El porcentaje cuenta ejemplos y programas, no esfuerzo.

| Plan | Qué deja | Tareas | Estado |
|---|---|---|---|
| [0.9 Cerrar lo adelantado](2026-12-22-0.9-cerrar-lo-adelantado.md) | Todo lo que ya anda, endurecido, probado en Windows y explicado en el manual | 9 | Hecha, menos la tarea 1: necesita tu PC con Windows |
| [0.10 Web](2026-12-22-0.10-web.md) | API en JSON, archivos, subir fotos, un front en otra dirección, y la guía para publicar | 10 | Hecha, menos los pasos 2 y 3 de la tarea 10: necesitan un servidor y un dominio |
| [0.11 Herramientas](2026-12-22-0.11-herramientas.md) | Pruebas, formato, avisos, VS Code, página para probarlo, instalación | 12 | Hecha, menos probar la extensión en tu PC (tarea 9, paso 4) |
| [1.0 Lanzamiento](2026-12-22-1.0-lanzamiento.md) | Seis programas de verdad, documentación final, npm | 9 | **Próxima: tarea 1** |

Van en este orden. Cada plan termina en una versión que se puede usar. Quien termina una tarea actualiza esta tabla y el porcentaje.

## Cómo se ejecuta

**Una sola vez**, en la carpeta del proyecto: `npm install`. El historial ya viene: `git log` muestra qué cambió en cada tarea.

**Por cada tarea**, una sesión nueva de Claude Code con Sonnet 5.6 (`/model sonnet`) y este pedido:

> Hacé la próxima tarea pendiente de docs/plans/README.md. Seguí CLAUDE.md.

Al terminar, mirá qué cambió y probá algo a mano. Si algo no te gusta, decilo en esa misma sesión: después es más difícil. Una sesión nueva por tarea sale más barata y se equivoca menos, porque no arrastra lo anterior.

## Qué necesita a Ramiro

| Cuándo | Qué |
|---|---|
| 0.9, tarea 1 | Ejecutarla en la PC con Windows, y contestar una pregunta con `ñ` |
| 0.10, tarea 10 | Una computadora con Linux prendida y un dominio |
| 0.11, tarea 8 | Elegir la licencia. Si no, MIT |
| 0.11, tareas 9 y 11 | Probar la extensión, y decidir el diseño de la página |
| 1.0, tarea 2 | Decidir el diseño de la web de tareas |
| 1.0, tarea 9 | Dos personas que lo prueben, y las cuentas de npm y GitHub |

## Decisiones tomadas

Si alguna no te convence, cambiarla ahora cuesta poco. Después de la 0.9, cuesta más, porque ya va a estar en el manual.

| Decisión | En vez de |
|---|---|
| `opciones Pago:` y `según pago:` / `caso efectivo:` | `enum`, `switch`, `case` |
| Acciones cortas: `con p: p.edad > 17` | `p => p.edad > 17` |
| Llamar con punto: `personas.filtrar(...)` vale para cualquier acción, propia o de la biblioteca | Clases y métodos |
| Tipos variables: `acción primero de A(xs: lista de A)` | `<A>` |
| `dato x: Tipo = inicial guardado en "x.json"` | Una base de datos |
| Lo que empieza con `_` es privado de su archivo | `export`, `private` |
| Quedan afuera clases, tareas a la vez, paquetes de terceros y expresiones regulares | Hacer un lenguaje más grande y más difícil |

## Qué tan firme es la base

Lo que está escrito como hecho, está probado así, en Linux:

- Los 104 ejemplos de las partes 1, 2, 3 y 6 pasan en los dos motores, y los del manual también.
- 430 programas inventados al azar, con casi todo el lenguaje, muestran exactamente lo mismo en los dos.
- Cientos de miles de programas rotos a propósito: ninguno dio un error interno.
- Las reglas de las partes 1, 2 y 3 que no tenían ejemplo se revisaron una por una: es la tarea 5b de la 0.9. **Conviene hacer lo mismo al terminar cada versión**, porque una sección puede figurar como hecha y prometer algo que nadie probó.

Lo que **no** está probado: nada en Windows (0.9, tarea 1), y los ejemplos de las partes 4 y 5, que están escritos pero todavía no se pueden ejecutar. Si uno de esos no cierra al implementarlo, puede ser el ejemplo el que está mal: hay que parar y preguntar.
