# eterNova

Lenguaje de programación en español, de Ramiro. Un archivo `.nova` se revisa y después se ejecuta con JavaScript o se compila a un ejecutable con Rust. Hablale en español rioplatense, directo y corto.

## Cómo se trabaja

El lenguaje está completo. Lo que falta para publicarlo está en [`docs/plans/README.md`](docs/plans/README.md), y casi todo lo tiene que hacer Ramiro. Para agregar o arreglar algo:

1. **Una cosa por sesión.** Leé la sección de [`docs/especificacion.md`](docs/especificacion.md) que toca, antes de tocar nada.
2. Escribí ahí qué tiene que hacer, con un ejemplo y su salida: es la prueba. Verla fallar, y recién ahí el código.
3. Explicalo en el manual, y en `CAMBIOS.md` si lo nota quien usa el lenguaje.
4. Comprobá, hacé el commit y contale a Ramiro en pocas líneas qué cambió y qué probaste.

**Pará y preguntale a Ramiro** si un ejemplo de la especificación parece estar mal, si dos reglas se contradicen, si hace falta agregar un paquete, o si un paso no sale después de tres intentos distintos. No cambies un ejemplo o una prueba para que pase.

## Comandos

```bash
npm test                          # siempre, antes de cada commit
npm run test:nativo               # compara los dos motores: si tocaste src (necesita Rust)
npm run progreso -- 4.2           # una sección de la especificación, con detalle. Sumá --nativo para el otro motor
npm run azar                      # inventa programas y compara los motores: si tocaste compiler, native o uses
npm run romper                    # rompe programas a propósito: si tocaste lexer, parser o checker
npm run medir                     # velocidad: si tocaste runtime, prelude o native
npm run paquete                   # arma el paquete, lo instala y lo usa: si tocaste package.json o cli
npm run editor                    # arma la extensión de VS Code. Con editor:gramatica, solo los colores: si tocaste gramatica.ts
npm run sitio                     # arma la página para probarlo, en sitio/dist: se abre index.html
npm run docs                      # rehace la tabla de errores del manual y la guía para una IA: si tocaste explain, guide, builtins o stdlib
npm run nova -- archivo.nova      # lo mismo que "eternova archivo.nova", con lo que hay en src
```

## Mapa

`modules → lexer → natural → parser → checker → compiler (JavaScript) o native (Rust)`. El detalle está en [`docs/como-funciona.md`](docs/como-funciona.md).

| Si vas a tocar... | Está en... |
|---|---|
| Una frase de la forma natural | `src/natural.ts` y `editor/vscode/gramatica.ts`: el parser no se toca |
| Una palabra nueva | `src/ast/nodes.ts`, `src/parser/parser.ts` (y `CONTEXTUAL`), `src/checker/checker.ts`, `src/compiler/compiler.ts`, `src/native/native.ts`, `editor/vscode/gramatica.ts` |
| Una acción que hace cada motor | `src/builtins.ts`, `src/runtime/runtime.ts`, `src/native/prelude.ts`, y su caso en los dos traductores |
| Una acción que se puede escribir en eterNova | `src/stdlib.ts`, y nada más |
| Archivos, teclado o red | `src/node.ts`, `src/native/server.ts` |
| Un comando de la terminal | `src/cli.ts` |
| Los colores, el editor | `editor/vscode` |
| La página para probarlo | `sitio`, y `src/browser.ts` para lo que el motor necesita ahí. Los colores y medidas, en `docs/diseno.md` |
| Lo que entra y sale de JavaScript con `load` | `src/compiler/bridge.ts` |
| Qué puede usar una acción (`usa archivos`) | `src/permits.ts` |
| La guía para una IA (`eternova guía`, `docs/ia.md`) | `src/guide.ts` |
| Un mensaje de error | Donde se informa, y `src/explain.ts` |

## Reglas

- **La forma natural es la principal:** los ejemplos y el manual van en esa forma. La corta tiene que seguir andando.
- **Nada de paquetes nuevos** en lo que se ejecuta: ni en `src` ni en el Rust generado.
- **Los dos motores muestran lo mismo**, letra por letra, errores incluidos. Lo que se pueda decidir en eterNova (`src/stdlib.ts`) no se escribe dos veces.
- **No se rompe nada:** un programa que andaba tiene que seguir andando.
- **Cada error** dice el problema y la solución, en español, con voseo, y señala el lugar exacto. Un código nuevo lleva su explicación.
- Los nombres del código van en inglés; los comentarios y mensajes, en español. Un comentario explica por qué, no qué.
- Las palabras nuevas valen solo en su lugar: no se agregan a `RESERVED`.
- `src/index.ts` y lo que importa no usan nada de Node.
- No escribas de más: la solución más corta que resuelve la tarea entera.

## Cosas que ya costaron caro

- En Rust, un método de un `trait` que se llame `cmp` choca con `Ord`: se usa `versus`.
- En el JavaScript generado no se usa `switch`: se quedaría con los `cortar` del bucle.
- Un `por cada` con pasos avanza **antes** de su cuerpo: si no, `seguir` lo deja en un bucle sin fin.
- `[].reverse()` cambia la lista original: sobre el árbol, se copia antes.
- `{` abre un valor adentro de un texto: en los ejemplos con JSON va `\{`.
- Una regla de la especificación sin ejemplo no la prueba nadie: `seno` figuraba como hecha y no existía. Regla nueva, ejemplo nuevo.
- Un nombre nuevo de la biblioteca no puede ocupar el de una acción propia: mientras no se traiga con `usar`, está libre (`tests/programas/propias.nova`).
- Un valor por defecto se copia donde se usa, que puede ser otro archivo: no le puede quedar adentro ningún nombre del suyo (`written`, en `src/types.ts`).
- Los archivos de las pruebas (`src/runtime/memory.ts`) tienen que portarse como los de verdad hasta en los errores. Lo que se agrega en `src/node.ts` va también ahí.
- Si para escribir un ejemplo hace falta un rodeo, falta algo en el lenguaje.
- `largo` y las posiciones cuentan letras, no bytes ni unidades de JavaScript: `"🙂"` mide 1. En JavaScript se recorre con `[...texto]` y en Rust con `chars()`.

## Terminado quiere decir

Las pruebas de la tarea pasan, `npm test` y `npm run test:nativo` también, la sección de la especificación dice `✓ Hecho` debajo del título, el manual lo explica con un ejemplo, y hay un commit.
