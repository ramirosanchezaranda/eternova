# Cómo funciona eterNova por dentro

Para entender, modificar o explicar el proyecto. Para usar el lenguaje está el [manual](manual.md).

## El recorrido de un programa

```text
                                                       ┌→ compiler → JavaScript → V8 lo ejecuta
archivos .nova → modules → lexer → parser → checker ───┤
                 reúne     tokens   AST     tipos      └→ native → Rust → rustc → ejecutable
```

Los dos motores salen del mismo árbol ya revisado.

| Etapa | Archivo | Qué hace |
|---|---|---|
| Modules | `src/modules.ts` | Reúne los archivos que nombra cada `usar` y los ordena: cada uno después de los que necesita. |
| Lexer | `src/lexer/lexer.ts` | Corta el código en palabras, números, textos y símbolos. Convierte la indentación en marcas de inicio y fin de bloque. |
| Html | `src/lexer/html.ts` | Recorre el html como lo haría el navegador, para saber en qué lugar cae cada valor. |
| Natural | `src/natural.ts` | Pasa cada frase (`creemos un dato x que empieza en 1`) a la forma corta (`dato x = 1`), palabra por palabra. De acá en adelante hay una sola forma. También tiene el camino inverso, para `formatear --natural`. |
| Parser | `src/parser/parser.ts` | Arma el árbol del programa (AST) según la gramática. |
| Checker | `src/checker/checker.ts` | Revisa nombres, tipos y qué se puede cambiar. Recuerda qué opcionales ya se comprobaron. Anota el tipo de cada expresión en el árbol. |
| Otros lenguajes | `src/foreign.ts` | Qué ayuda dar cuando alguien escribe `let`, `&&` o `print`. |
| Uses | `src/uses.ts` | Encuentra dónde se usa por última vez cada dato. Ahí los dos motores lo entregan sin copiarlo. |
| Compiler | `src/compiler/compiler.ts` | Traduce el árbol a JavaScript. |
| Bridge | `src/compiler/bridge.ts` | Pasa valores entre JavaScript y el programa, revisando cada uno. |
| Runtime | `src/runtime/runtime.ts` | Funciones que usa el JavaScript generado: mostrar, preguntar, copiar, comprobar. |
| Native | `src/native/native.ts` | Traduce el árbol a Rust. |
| Prelude | `src/native/prelude.ts` | Lo mismo que el runtime, escrito en Rust. |
| JSON | `src/runtime/json.ts`, `src/native/json.ts` | Leer y escribir JSON según el tipo, y los datos guardados. |
| Red y cifrado | `src/native/server.ts`, `src/native/crypto.ts` | El servidor web y el cifrado de claves en Rust, sin paquetes externos. En JavaScript los pone Node, desde `src/node.ts`. |

`src/builtins.ts` lista las acciones que hace cada motor (`largo`, `ordenar`...) y `src/stdlib.ts` tiene la biblioteca escrita en eterNova (`"web"`, `"listas"`, `"fechas"`...).

`src/index.ts` une todo y no depende de Node. `src/cli.ts` es la parte de la terminal, y `src/node.ts` lo que hay que pedirle al sistema: archivos, teclado, red.

Si una etapa encuentra errores, las siguientes no corren. Así un error no produce otros falsos.

## Un ejemplo

```nova
dato edad = 25
cambiar edad a edad + 1
```

La segunda línea se traduce a:

```js
const $v = $.exact((v0_edad + 1), 0);
v0_edad = $v;
```

- `v0_edad`: cada dato recibe un nombre único, así nunca choca con palabras de JavaScript.
- `$.exact`: comprueba que el resultado siga siendo exacto.
- `0`: posición en una tabla de líneas y columnas, para señalar el lugar si falla.

`eternova traducir archivo.nova` muestra la traducción completa. Con `rust` al final, muestra el Rust.

En Rust, la misma línea es:

```rust
let x = exact((*(&g.v0_edad)) + 1i64, 0);
g.v0_edad = x;
```

## Decisiones

**Los tipos se revisan antes de ejecutar.** Los errores aparecen temprano y el código traducido no necesita comprobar tipos.

**`entero` y `decimal` son tipos distintos.** Un entero sirve como decimal, pero no al revés. Dividir siempre da decimal (`10 / 4` es `2.5`), porque el `2` de otros lenguajes es un error clásico al empezar. Cada cuenta entre enteros se comprueba paso a paso: un resultado intermedio inexacto arruinaría el final sin que se note.

**Las reglas se pueden usar desde JavaScript.** `load()` devuelve las acciones como funciones y convierte los valores en la frontera, comprobando sus tipos. Así eterNova se puede sumar a un proyecto que ya existe.

**Lo que puede faltar o fallar está en el tipo.** `opcional` y `o falla` obligan a decidir qué hacer. En Rust son `Option` y `Result`. En JavaScript, `null` y una excepción que solo atrapa el código generado.

**Los errores del programa no se atienden.** Dividir por cero o romper un contrato corta la ejecución. Atenderlos escondería el error en vez de corregirlo.

**El código nativo pasa por Rust.** Generar Rust da un ejecutable optimizado por LLVM sin escribir un generador de código máquina. El costo es que quien compila necesita Rust instalado.

**Listas, diccionarios y estructuras son valores.** Asignarlas las copia. Para no copiar siempre, un valor guardado en dos lugares se marca como compartido y recién se copia si alguien lo modifica (copia al escribir). Y si quien lo entrega no lo vuelve a usar, ni siquiera se comparte: por eso `cambiar xs a poner(xs, i)` en un bucle no copia la lista en cada vuelta.

**Sin ownership ni préstamos de Rust.** Son la parte más difícil de Rust y la copia al escribir evita el mismo tipo de sorpresa sin que tengas que aprenderlos.

**Los errores se escriben con problema y solución.** Todos los códigos están explicados en `src/explain.ts`.

### De dónde salió

eterNova nació de NOVA Natural 0.1, y toma ideas de dos lenguajes:

- **Rust:** los ejecutables nativos, `fijo` y los parámetros que no cambian, los tipos revisados antes de ejecutar, los opcionales y las fallas como parte del tipo, y errores que señalan el código y proponen el arreglo.
- **Rattle:** `requiere` y `asegura`. Acá se comprueban al ejecutar: no son una demostración matemática.

## Cómo atiende una web

```text
pedido → leerlo → elegir la ruta → tu acción → armar la respuesta
```

**La biblioteca está escrita en eterNova.** Leer cookies, rechazar formularios de otra web o armar la respuesta es código del propio lenguaje. Así los dos motores hacen lo mismo sin escribirlo dos veces. Lo que empieza con `_` es interno.

**Las rutas son acciones comunes.** `src/modules.ts` genera un archivo más, también en eterNova, que prueba las rutas de la más precisa a la menos precisa. Por eso `/ver/nuevo` le gana a `/ver/{id}`, estén en el orden que estén.

**El html se protege según el lugar.** No es lo mismo un valor entre etiquetas que dentro de una dirección. Donde no hay una forma segura de ponerlo, el programa no compila.

**Los pedidos se atienden de a uno.** Así dos pedidos nunca cambian el mismo dato a la vez. El costo: mientras se cifra una clave (unos 0,17 segundos), los demás esperan.

**Las claves se cifran con scrypt.** Es lento y usa 32 MB a propósito, para que probar millones de claves salga caro. Cada motor entiende lo que cifró el otro.

## Las herramientas

**El formato trabaja con los tokens, no con el árbol.** `src/format.ts` vuelve a escribir los mismos tokens con otros espacios. Así no puede cambiar lo que hace el programa, y una prueba compara el árbol de antes y el de después.

**Una prueba no toca nada de verdad.** `src/testing.ts` le da al programa archivos en la memoria, un reloj que se puede poner en cualquier día, el mismo azar siempre y las respuestas que dice la prueba. Los archivos de mentira se comparan con los del sistema en miles de operaciones al azar, para que se comporten igual hasta en los errores.

**Los colores están escritos una sola vez.** `editor/vscode/gramatica.ts` los describe en el formato de VS Code, y la página usa los mismos. Para controlarlos, una prueba le cambia una tilde a cada palabra de cada ejemplo: si el programa sigue siendo igual, era una palabra del lenguaje y tiene que estar pintada; si no, era un nombre.

**En la página, cada respuesta ejecuta el programa de nuevo.** Un navegador no puede dejar un programa a la mitad para esperar una respuesta. Entonces se repite desde el principio con las respuestas que ya hay, el mismo azar y la misma hora, y se muestra solo lo nuevo. Corre en otro hilo: por eso uno que no termina se puede frenar.

**Una web se puede visitar sin red.** La página le pasa cada pedido al programa y muestra la respuesta en un marco aislado, que no puede tocar nada de afuera.

La página ya armada son archivos sueltos, así que se publica en cualquier lado. Si el servidor manda la cabecera `Content-Security-Policy`, tiene que permitir al menos esto, porque el motor arma JavaScript mientras anda y lo que se visita trae sus propios estilos y scripts:

```
script-src 'self' 'unsafe-inline' 'unsafe-eval'; worker-src blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'
```

## Por qué Rust es más rápido

1. **Compila a código máquina antes de ejecutar.** JavaScript se compila mientras corre, con menos tiempo para optimizar.
2. **Sabe el tamaño exacto de cada dato.** Usa enteros del procesador; JavaScript trata todo como decimal y a veces adivina que es entero.
3. **No tiene recolector de basura.** El compilador decide dónde se libera cada dato.
4. **Guarda los datos juntos en memoria.** El procesador los lee más rápido.
5. **Sus abstracciones no cuestan.** LLVM elimina capas y comprobaciones que puede demostrar innecesarias.

### Cuánto se acerca eterNova

Segundos, lo mejor de varias corridas en la misma máquina (Linux, 2 núcleos). Los programas están en `tests/velocidad`, cada uno con su versión en Rust escrita a mano, con enteros comunes y sin las comprobaciones de eterNova. Se repite con `npm run medir`:

| Prueba | JavaScript | Nativo | Rust a mano |
|---|---|---|---|
| Bucle de 100 millones (`suma`) | 0,41 | 0,09 | 0,10 |
| Fibonacci recursivo de 40 (`fib`) | 1,07 | 0,47 | 0,27 |
| Primos hasta 20 millones (`criba`) | 1,13 | 0,21 | 0,10 |
| Diccionario, 3 millones de cambios (`palabras`) | 0,39 | 0,37 | 0,21 |
| Filtrar, convertir y acumular 20 millones (`listas`) | 0,45 | 0,11 | 0,04 |
| Árbol de 200.000 elementos (`arbol`) | 0,49 | 0,24 | 0,06 |
| Simulación con estructuras (`puntos`) | 0,71 | 0,07 | 0,01 |

De igual a 7 veces más lento que Rust a mano, según el programa. La diferencia paga estas garantías: enteros exactos, posiciones comprobadas, copia al escribir y aviso de recursión sin fin. En los tres últimos, además, el Rust a mano hace menos trabajo: no arma las listas del medio, cambia el árbol en el lugar y recorre los puntos sin buscar cada posición.

En la web, con la página de ingreso del login, 50 conexiones y el generador de pedidos en la misma máquina. Medido con la 0.6:

| | JavaScript | Nativo |
|---|---|---|
| Pedidos por segundo | 22.000 | 49.000 |
| Memoria | 127 MB | 39 MB |

## Cómo agregar una frase

Casi siempre alcanza con `src/natural.ts`: el verbo en `VERBS`, su forma corta en `Phrase` y el camino inverso en `Reverse`. Después, los colores en `editor/vscode/gramatica.ts` y un caso en `tests/natural.test.ts`, que además pasa todos los ejemplos y el manual de una forma a la otra y comprueba que digan lo mismo.

## Cómo agregar algo al lenguaje

1. Escribir en la [especificación](especificacion.md) qué tiene que hacer, con un ejemplo y su salida. Es la primera prueba, y falla.
2. Agregar el nodo en `src/ast/nodes.ts`.
3. Reconocerlo en el parser.
4. Revisar sus tipos en el checker.
5. Traducirlo en el compiler y en native, y sumar un programa a `tests/programas`.
6. Si es una acción incluida, sumarla en `src/builtins.ts`. Si se puede escribir en eterNova, va en `src/stdlib.ts` y no hace falta nada más.
7. Si hay un error nuevo, explicarlo en `src/explain.ts`.
8. Documentarlo en `docs/manual.md`, con un ejemplo y su salida.
9. Correr `npm test`, `npm run test:nativo`, `npm run azar` y `npm run romper`.

## Cómo se comprueba

| Comando | Qué hace |
|---|---|
| `npm test` | Las pruebas de siempre: menos de un minuto |
| `npm run test:nativo` | Compara los dos motores (necesita Rust) |
| `npm run progreso` | Cuánto falta para la 1.0. Con `-- 4.2`, el detalle de una sección; con `--nativo`, en el otro motor |
| `npm run azar` | Inventa programas y compara los dos motores. Encuentra lo que a nadie se le ocurrió probar |
| `npm run romper` | Rompe programas a propósito: ninguno puede dar un error interno |
| `npm run paquete` | Arma el paquete, lo instala en una carpeta vacía y lo usa como lo usaría cualquiera |
| `npm run editor` | Arma la extensión de VS Code, que está en `editor/vscode` |
| `npm run sitio` | Arma la página para probarlo sin instalar nada, en `sitio/dist` |
| `npm run medir` | Cuánto tardan los programas de `tests/velocidad`, contra la medición guardada y contra Rust escrito a mano |

**Los dos motores se comparan.** `npm run test:nativo` compila los ejemplos, el manual, las explicaciones de errores y `tests/programas`, y comprueba que el ejecutable muestre **exactamente** lo mismo que JavaScript, errores incluidos. A los programas que atienden una web les hace los mismos pedidos y compara las respuestas. Necesita Rust y no forma parte de `npm test`.

## La documentación también se prueba

`tests/docs.test.ts` ejecuta cada bloque `nova` del manual, y `npm run progreso`, los de la [especificación](especificacion.md):

- Si después hay un bloque `salida`, tiene que coincidir.
- `nova error N301` tiene que dar ese error.
- Si después hay un bloque `terminal`, tiene que coincidir con todo lo que se ve: también las preguntas y los errores.
- `nova respuestas: Ana | 30` recibe esas respuestas. `↵` es un Enter sin escribir nada.
- `nova archivo: precios.nova` queda disponible para los demás ejemplos. Con otro lenguaje, como `css archivo: publico/estilos.css`, es un archivo que ya está en la carpeta donde corren.
- `nova pedido: GET /hola/Ana` recibe ese pedido, y `salida` es lo que responde. Después de la ruta puede ir un formulario (`nombre=Ana&foto=<gato.txt>miau`, donde lo que está entre `<>` es un archivo) o un JSON.
- `nova revisar` se revisa y no se ejecuta: es para lo que necesita internet.
- `nova probar`, `nova formatear` y `nova avisos` pasan el programa por esa herramienta.

Cada ejemplo corre en una carpeta vacía, así que puede crear archivos.

La tabla de errores del manual se genera desde `src/explain.ts`. Si cambia, se actualiza con `npm run docs`.
