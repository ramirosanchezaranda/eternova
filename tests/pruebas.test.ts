import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build, buildNative, memoryFiles, NovaError, runTests, showTests, summary, testHost, type Files } from "../src/index.js";
import { nodeHost } from "../src/node.js";
import { FileProblem } from "../src/runtime/runtime.js";
import { from, inFolder, program, run, writeAll } from "./ayuda.js";
import { sections, tryExample } from "./especificacion.js";

const host = { print() {} };
const make = (source: string, files: Record<string, string> = {}) => {
  const { program: made, diagnostics } = build(source, "principal.nova", from(files), { tests: true });
  if (!made) throw new Error(diagnostics.map(d => `${d.code} ${d.message}`).join());
  return made;
};
/** Ejecuta una prueba: "bien", o el error que da. */
const fails = (source: string, index = 0): string => {
  try {
    make(source).test(index, host);
    return "bien";
  } catch (error) {
    if (!(error instanceof NovaError)) throw error;
    const { code, message, help, location: l } = error.diagnostic;
    return `${code}@${l.line}:${l.column} ${message}${help ? ` // ${help}` : ""}`;
  }
};
const codes = (...lines: string[]) => run(program(...lines)).diagnostics.map(d => `${d.code}@${d.location.line}`);

describe("prueba y comprobar", () => {
  it.each([
    ["comprobar 1 + 1 == 2", "bien"],
    ["comprobar 1 + 1 == 3", "N503@2:13 no se cumple: 1 + 1 == 3 // a la izquierda dio 2 y a la derecha 3"],
    ['comprobar "a" == "b"', 'N503@2:13 no se cumple: "a" == "b" // a la izquierda dio "a" y a la derecha "b"'],
    ['comprobar ["a"] == ["b", "c"]', 'N503@2:13 no se cumple: ["a"] == ["b", "c"] // a la izquierda dio ["a"] y a la derecha ["b", "c"]'],
    ['comprobar "b" < "a"', 'N503@2:13 no se cumple: "b" < "a" // a la izquierda dio "b" y a la derecha "a"'],
    ["comprobar (1 + 1) * 2 es mayor que 4", "N503@2:13 no se cumple: (1 + 1) * 2 es mayor que 4 // a la izquierda dio 4 y a la derecha 4"],
    ["comprobar 0.1 + 0.2 != 0.1 + 0.2", "N503@2:13 no se cumple: 0.1 + 0.2 != 0.1 + 0.2 // a la izquierda dio 0.3 y a la derecha 0.3"],
    ["comprobar falso", "N503@2:13 no se cumple: falso // revisá la acción, o la prueba"],
    ["comprobar 1 == 1 y 2 == 3", "N503@2:13 no se cumple: 1 == 1 y 2 == 3 // revisá la acción, o la prueba"],
    ['comprobar falla entero("x")', "bien"],
    ['comprobar falla entero("5")', 'N503@2:19 tenía que fallar: entero("5") // dio 5'],
    ['comprobar falla entero("x") con "\\"x\\" no es un número entero"', "bien"],
    ['comprobar falla entero("x") con "otra cosa"', 'N503@2:35 falló, pero por otro motivo: entero("x") // el motivo fue "\\"x\\" no es un número entero"'],
    ['comprobar falla entero("5") con "x"', 'N503@2:19 tenía que fallar: entero("5") // dio 5'],
    ["comprobar falla nunca()", "N503@2:19 tenía que fallar: nunca() // revisá la acción, o la prueba"],
    ['mostrar entero("x")', 'N503@1:8 la prueba falló: "x" no es un número entero // si tenía que fallar, escribí: comprobar falla ...'],
    ['fallar "porque sí"', "N503@1:8 la prueba falló: porque sí // si tenía que fallar, escribí: comprobar falla ..."],
    ["mostrar 1 / 0", "N402@2:15 no se puede dividir por cero // comprobá antes que el divisor sea distinto de 0"],
    ["comprobar [1,\n    2] == [1,\n    3]", "N503@2:13 no se cumple: [1, 2] == [1, 3] // a la izquierda dio [1, 2] y a la derecha [1, 3]"],
    ["por cada n en [1, 2]:\n    si n == 2:\n      comprobar n == 3", "N503@4:17 no se cumple: n == 3 // a la izquierda dio 2 y a la derecha 3"],
    ["si verdadero:\n    devolver\n  comprobar falso", "bien"],
    ['intentar:\n    comprobar entero("x") == 1\n  si falla m:\n    comprobar m == "x"', 'N503@5:15 no se cumple: m == "x" // a la izquierda dio "\\"x\\" no es un número entero" y a la derecha "x"']
  ])("%s", (body, expected) => {
    const source = `prueba "a":\n  ${body}\nacción nunca() o falla:\n  si 1 > 2:\n    fallar ""`;
    expect(fails(source)).toBe(expected);
  });

  it("salir corta la prueba, así que sale mal", () => {
    expect(fails('usar salir de "sistema"\nprueba "a":\n  salir(3)\n  comprobar 1 == 1')).toBe("N503@2:8 la prueba terminó con salir(3) // lo que sigue no se llegó a comprobar");
  });
  it("un valor muy largo se corta", () => {
    expect(fails(`prueba "a":\n  comprobar "${"x".repeat(500)}" == ""`).length).toBeLessThan(900);
  });
  it("ve los datos y las acciones del programa, y cada una empieza de cero", () => {
    const source = program("dato veces = 0", "dato xs = [1]", "acción sumar():", "  cambiar veces a veces + 1", "  agregar veces a xs", "sumar()", 'prueba "a":', "  sumar()", "  comprobar veces == 2", "  comprobar xs == [1, 1, 2]", 'prueba "b":', "  comprobar veces == 1");
    const made = make(source);
    expect(made.tests.map(t => `${t.name}@${t.location.line}`)).toEqual(["a@7", "b@11"]);
    for (const i of [0, 1, 0]) made.test(i, host);
  });
  it("comparar no cambia lo que se compara, aunque el otro lado lo modifique", () => {
    expect(fails(program("dato xs = [1]", "acción crecer() devuelve lista de entero:", "  agregar 2 a xs", "  devolver xs", 'prueba "a":', "  comprobar xs == crecer()"))).toBe("N503@6:13 no se cumple: xs == crecer() // a la izquierda dio [1] y a la derecha [1, 2]");
  });
  it("si el programa termina con salir, las pruebas se ejecutan igual", () => {
    const source = program('usar salir de "sistema"', "acción doble(n: entero) devuelve entero:", "  devolver n * 2", "fijo antes = 1", "salir(doble(1))", "dato después = 2", 'prueba "a":', "  comprobar doble(antes) == 2", 'prueba "b":', "  comprobar después == 2");
    expect(fails(source)).toBe("bien");
    expect(fails(source, 1)).toContain("N401@10");
  });
  it("si el programa hace una pregunta, se corta ahí y las pruebas se ejecutan igual", () => {
    const source = program("acción doble(n: entero) devuelve entero:", "  devolver n * 2", "fijo antes = 1", 'fijo n = preguntar_entero("¿Número?")', "mostrar doble(n)", 'prueba "a":', "  comprobar doble(antes) == 2", 'prueba "b":', "  comprobar n == 2", 'prueba "c":', '  comprobar preguntar("¿Y?") == ""');
    expect(runTests(source, "p.nova").results.map(r => r.problem && `${r.problem.code}@${r.problem.location.line}`)).toEqual([undefined, "N401@9", "N405@11"]);
  });
  it("si el programa tiene un error al ejecutarse, es el de la prueba", () => expect(fails('mostrar 1 / 0\nprueba "a":\n  comprobar 1 == 1')).toContain("N402@1"));

  it("ejecutar, traducir y compilar las ignoran", () => {
    const source = 'prueba "a":\n  comprobar falso\nmostrar 1';
    expect(run(source)).toMatchObject({ lines: ["1"], diagnostics: [] });
    expect(build(source).program!.code).not.toMatch(/comprobar|prueba|falso|expect/);
    expect(buildNative(source).rust).not.toContain("comprobar");
  });
  it("se puede comparar con un texto de varias líneas", () => {
    const test = (name: string) => program("acción carta(n: texto) devuelve texto:", '  devolver "Hola, {n}:\\n\\n  chau"', 'prueba "a":', '  dato quién = "Ana"', `  comprobar carta("${name}") == texto:`, "    Hola, {quién}:", "", "      chau", "  comprobar 1 == 1");
    expect(fails(test("Ana"))).toBe("bien");
    expect(fails(test("Leo"))).toBe('N503@5:13 no se cumple: carta("Leo") == texto // a la izquierda dio "Hola, Leo:\\n\\n  chau" y a la derecha "Hola, Ana:\\n\\n  chau"');
    expect(codes('prueba "a":', '  comprobar html "<b>" == html:', "    <b>")).toEqual([]);
  });
  it("las de un archivo que se usa se revisan, y no son de este", () => {
    const files = { "a.nova": 'acción uno() devuelve entero:\n  devolver 1\nprueba "a":\n  comprobar uno() == 2' };
    expect(make('usar uno de "a.nova"\nprueba "b":\n  comprobar uno() == 1', files).tests).toHaveLength(1);
    expect(run('usar "a.nova"', { files: { "a.nova": 'prueba "a":\n  comprobar x' } }).diagnostics.map(d => `${d.code} ${d.location.file}`)).toEqual(["N301 a.nova"]);
  });
  it("escuchar sigue siendo la última, aunque haya pruebas después", () => {
    expect(codes('atender "GET /":', '  devolver html ""', "escuchar 3000", 'prueba "a":', "  comprobar 1 == 1")).toEqual([]);
    expect(codes('atender "GET /":', '  devolver html ""', "escuchar 3000", 'prueba "a":', "  comprobar 1 == 1", "mostrar 1")).toEqual(["N207@3"]);
  });
  it("siguen sirviendo de nombres", () => {
    expect(run(program("dato prueba = 1", "acción comprobar(n: entero):", "  mostrar n", "comprobar(prueba)", "cambiar prueba a 2", "mostrar prueba")).lines).toEqual(["1", "2"]);
    expect(fails(program("dato comprobar = [1]", "dato prueba = 1", 'prueba "a":', "  comprobar comprobar[0] == prueba"))).toBe("bien");
  });
  it.each([
    ["comprobar afuera", ["comprobar 1 == 1"], "N202@1"], ["comprobar en una acción", ["acción a():", "  comprobar 1 == 1"], "N202@2"], ["una prueba en un bloque", ["si verdadero:", '  prueba "a":', "    comprobar 1 == 1"], "N202@2"],
    ["dos con el mismo nombre", ['prueba "a":', "  comprobar 1 == 1", 'prueba "a":', "  comprobar 1 == 1"], "N302@3"], ["un nombre con valores", ['prueba "a{1}":', "  comprobar 1 == 1"], "N201@1"], ["sin bloque", ['prueba "a"'], "N201@1"], ["sin nada", ['prueba "a":', "mostrar 1"], "N201@1"],
    ["falla algo que nunca falla", ['prueba "a":', "  comprobar falla 1 + 1"], "N309@2"], ["algo que no es una condición", ['prueba "a":', "  comprobar 5"], "N303@2"], ["devolver un valor", ['prueba "a":', "  devolver 5"], "N306@2"], ["comprobar sin nada", ['prueba "a":', "  comprobar"], "N201@2"],
    ["un dato que no existe", ['prueba "a":', "  comprobar x == 1"], "N301@2"]
  ])("%s", (_, lines, expected) => expect(codes(...lines)).toEqual([expected]));
});

/** Qué hizo cada operación: lo que devolvió, o por qué no se pudo. */
const attempt = (work: () => unknown): unknown => {
  try {
    return work() ?? null;
  } catch (error) {
    if (error instanceof FileProblem) return error.trouble;
    throw error;
  }
};

describe("archivos de mentira", () => {
  it("hacen lo mismo que los de verdad, con miles de operaciones al azar", () => {
    let state = 20261223;
    const below = (n: number) => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state % n; };
    // Windows entiende distinto ".." ("nada/.." existe, aunque "nada" no) y la barra después de un archivo, y a "x\0y" le encuentra otro problema.
    const paths = ["a", "a/b", "a/b/c", "b.txt", "b.txt/x", "a/../b.txt", "./a", "a/", "c//d", "c", "", ".", "..", "a/b/..", "ñ 🙂", "x\0y", "b.txt/", "b.txt/.."].filter(p => process.platform !== "win32" || !/\.\.|\0|\/$|b\.txt\//.test(p));
    const path = () => paths[below(paths.length)];
    const steps: [string, (files: Files) => unknown][] = [];
    for (let i = 0; i < 4000; i++) {
      const [p, q, text] = [path(), path(), ["", "hola", "ñ🙂\r\n"][below(3)]];
      steps.push(([
        [`leer ${p}`, f => f.read(p)], [`escribir ${p}`, f => f.write(p, text)], [`agregar ${p}`, f => f.append(p, text)], [`copiar ${p} ${q}`, f => f.copy(p, q)], [`borrar ${p}`, f => f.remove(p)], [`existe ${p}`, f => f.exists(p)],
        [`listar ${p}`, f => f.list(p).filter(n => !n.startsWith("eternova-")).sort()], [`carpeta ${p}`, f => f.makeFolder(p)], [`es carpeta ${p}`, f => [f.isFolder(p), f.isFile(p), f.isLink(p)]], [`tamaño ${p}`, f => f.mark(p).split("-")[0]], [`está ${p}`, f => f.real(p) !== undefined],
        [`mover ${p} ${q}`, f => f.move(p, q)], [`borrar carpeta ${p}`, f => f.removeFolder(p)]
      ] as [string, (files: Files) => unknown][])[below(13)]);
    }
    const all = (files: Files) => steps.map(([name, work]) => `${name}: ${JSON.stringify(attempt(() => work(files)))}`);
    // ".." es la carpeta de temporales, que tiene de todo: solo importa que se pueda usar.
    const plain = (lines: string[]) => lines.map(l => l.startsWith("listar ..: [") ? "listar ..: [...]" : l);
    const real = inFolder(() => all(nodeHost(() => {}).files!));
    expect(plain(all(memoryFiles()))).toEqual(plain(real));
  });
  it("guardan cualquier contenido, y los que llegan a una web duran lo que el pedido", () => {
    const files = memoryFiles({ "a.txt": "ñ" });
    const { paths, discard } = files.temporary([Uint8Array.of(0, 255, 13), new TextEncoder().encode("hola")]);
    files.copy(paths[0], "foto.png");
    files.copy(paths[1], "nota.txt");
    discard();
    expect(paths.map(files.exists)).toEqual([false, false]);
    expect(attempt(() => files.read("foto.png"))).toBe("no es texto");
    expect([...files.bytes("foto.png")]).toEqual([0, 255, 13]);
    expect(files.read("nota.txt")).toBe("hola");
    files.append("foto.png", "a");
    files.move("foto.png", "otra.png");
    expect([...files.bytes("otra.png")]).toEqual([0, 255, 13, 97]);
    expect(files.mark("otra.png")).toMatch(/^4-/);
    expect(files.all()).toEqual({ "a.txt": "ñ", "nota.txt": "hola" });
  });
  it("una prueba puede mandar archivos", () => {
    const site = ['usar archivo_de, guardar_subido de "web"', 'usar visitar de "pruebas"', 'usar escribir_archivo, leer_archivo de "archivos"', 'atender "POST /" con pedido:', '  fijo foto = archivo_de(pedido, "fo\\"to")', "  si no hay foto:", '    devolver html "no llegó"', "  intentar:", '    guardar_subido(foto, "a.txt")', '    fijo dice = leer_archivo("a.txt")', '    devolver html "{foto.nombre} {foto.tipo} {foto.tamaño}: {dice} {pedido.formulario["a b"] si falta "?"}"', "  si falla motivo:", '    devolver html "{motivo}"', "escuchar 3000"];
    const test = (...lines: string[]) => runTests(program(...site, 'prueba "a":', ...lines.map(l => `  ${l}`)), "p.nova").results.map(r => r.problem ? `${r.problem.code} ${r.problem.message}` : "bien");
    expect(test('escribir_archivo("fotos ñ.txt", "miau\\n--")', 'comprobar visitar("POST /", {"a b": "1\\n2"}, {}, {}, "", {"fo\\"to": "fotos ñ.txt"}).cuerpo == "fotos ñ.txt text/plain 7: miau\\n-- 1\\n2"')).toEqual(["bien"]);
    expect(test('escribir_archivo("a", "--eterNova\\neterNovax")', 'comprobar visitar("POST /", {"a b": "eterNovaxx"}, {}, {}, "", {"fo\\"to": "a"}).cuerpo == "a application/octet-stream 20: --eterNova\\neterNovax eterNovaxx"')).toEqual(["bien"]);
    expect(test('comprobar visitar("POST /", {"a": "b"}).cuerpo == "no llegó"')).toEqual(["bien"]);
    expect(test('visitar("POST /", {}, {}, {}, "", {"foto": "no-está.txt"})')).toEqual([expect.stringMatching(/^N501 "visitar" requiere/)]);
  });
  it("los ejemplos de archivos y de datos guardados dan lo mismo", () => {
    const host = nodeHost(() => {});
    for (const { id, examples } of sections()) {
      if (id !== "3.2" && id !== "3.3") continue;
      for (const example of examples.filter(e => !e.error)) {
        const lines: string[] = [];
        build(example.source, "p.nova").program!.run({ ...host, files: memoryFiles(), print: l => lines.push(l) });
        expect(lines.join("\n").trimEnd()).toBe(example.output);
        expect(tryExample(example).ok).toBe(true);
      }
    }
  });
});

describe("con qué empieza una prueba", () => {
  const test = (...lines: string[]) => runTests(program(...lines), "p.nova").results.map(r => r.problem ? `${r.problem.code}@${r.problem.location.line} ${r.problem.message}` : "bien");
  it("las respuestas que sobran las usa la prueba", () => {
    expect(test('usar pantalla de "pruebas"', "acción pedir() devuelve entero:", '  devolver preguntar_entero("¿Cuántos?")', 'mostrar preguntar("¿A?")', 'prueba "a" con respuestas ["uno", "dos", "3"]:', "  comprobar pedir() == 3", '  comprobar pantalla() == texto:', "    ¿A? uno", "    uno", "    ¿Cuántos? dos", "    Eso no es un número entero: escribilo solo con cifras, por ejemplo 1500.", "    ¿Cuántos? 3")).toEqual(["bien"]);
  });
  it("si se acaban, el programa llega hasta ahí; en la prueba, es un error", () => {
    expect(test('usar pantalla de "pruebas"', "mientras verdadero:", '  mostrar preguntar("¿A?")', 'prueba "a" con respuestas ["uno", "dos"]:', '  comprobar pantalla() == "¿A? uno\\nuno\\n¿A? dos\\ndos"')).toEqual(["bien"]);
    expect(test('prueba "a" con respuestas ["uno"]:', '  mostrar preguntar("¿A?")', '  mostrar preguntar("¿B?")')).toEqual(["N405@3 se terminó la entrada y falta una respuesta"]);
  });
  it("cada una tiene lo suyo", () => {
    expect(test('usar leer_archivo, listar_carpeta de "archivos"', 'usar argumentos, variable de "sistema"', 'prueba "a" con archivos {"a/b.txt": "ñ"}, argumentos ["x"]:', '  comprobar leer_archivo("a/b.txt") == "ñ" y argumentos() == ["x"]', 'prueba "b" con entorno {"PATH": ""}:', '  comprobar variable("PATH") == "" y argumentos() == [] y listar_carpeta(".") == []', 'prueba "c":', '  comprobar no hay variable("PATH")')).toEqual(["bien", "bien", "bien"]);
  });
  it("en varias líneas, y con palabras que siguen sirviendo de nombres", () => {
    expect(test("fijo respuestas = 1", "fijo entorno = 2", 'prueba "a" con respuestas [', '  "uno",', "], entorno {", '  "A": "b",', "}:", "  comprobar respuestas + entorno == 3")).toEqual(["bien"]);
  });
  it("internet: la respuesta entera, y lo que cada pedido manda", () => {
    expect(test('usar consultar, Consulta de "internet"', "acción mandar(dirección: texto) devuelve texto o falla:", '  fijo r = consultar(Consulta(dirección: dirección, método: "POST", cuerpo: "url = \\"x\\"\\nurl = \\"y\\""))', '  devolver "{r}"',
      'prueba "a" con internet {"http://a.com/ñ\\"": "HTTP/1.1 201 Creado\\nX-A: 1\\nX-a: 2\\n\\nuno\\n\\ndos", "http://a.com/b": "", "http://a.com": "HTTP"}:',
      '  comprobar mandar("http://a.com/ñ\\"?q=1") == "RespuestaWeb(estado: 201, cabeceras: \\{\\"x-a\\": \\"1, 2\\"}, cuerpo: \\"uno\\\\n\\\\ndos\\")"', '  comprobar mandar("http://a.com/b") == "RespuestaWeb(estado: 200, cabeceras: \\{}, cuerpo: \\"\\")"', '  comprobar mandar("http://a.com") == "RespuestaWeb(estado: 200, cabeceras: \\{}, cuerpo: \\"HTTP\\")"', '  comprobar falla mandar("http://a.com/c")')).toEqual(["bien"]);
  });
  it("los parámetros van codificados, después de lo que ya tenga la dirección", () => {
    expect(test('usar pedir, consultar, Consulta de "internet"', 'prueba "a" con internet {"http://a.com/b?q=t%C3%A9%20%26%201&%C3%B1=": "uno", "http://a.com/b?x=1&q=2#fin": "dos", "http://a.com/b?": "tres"}:',
      '  comprobar pedir("http://a.com/b", {"q": "té & 1", "ñ": ""}).cuerpo == "uno"', '  comprobar pedir("http://a.com/b?x=1#fin", {"q": "2"}).cuerpo == "dos"', '  comprobar consultar(Consulta(dirección: "http://a.com/b?", parámetros: {})).cuerpo == "tres"')).toEqual(["bien"]);
  });
  it("dan lo mismo en cualquier computadora: ni el huso horario ni el azar cambian", () => {
    const before = process.env.TZ;
    const at = (zone: string) => {
      process.env.TZ = zone;
      try {
        const { results } = runTests(program('usar ahora de "tiempo"', 'usar momento_actual, hora_a_texto de "fechas"', 'usar entero_al_azar, mezclar de "azar"',
          'prueba "a" con momento "2026-12-27 15:30":', '  comprobar "{ahora()} {hora_a_texto(momento_actual())} {entero_al_azar(1, 1000000)} {mezclar([1, 2, 3, 4, 5])}" == ""'), "p.nova");
        return results[0].problem!.help;
      } finally {
        if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
      }
    };
    const first = at("America/Argentina/Buenos_Aires");
    expect(first).toMatch(/1798385400 15:30 \d+ \[/);
    expect(at("Asia/Tokyo")).toBe(first);
  });
  it("esperar adelanta el reloj, también sin momento", () => {
    expect(test('usar ahora de "tiempo"', 'usar esperar de "sistema"', 'prueba "a":', "  fijo antes = ahora()", "  esperar(1800.5)", "  comprobar ahora() - antes >= 1800 y ahora() - antes < 1810")).toEqual(["bien"]);
  });
  it("un archivo que no se puede crear", () => {
    expect(test('prueba "a" con archivos {"a": "", "a/b": ""}:', "  comprobar 1 == 1")).toEqual(['N209@1 la prueba no puede empezar con el archivo "a/b"']);
  });
  it.each([
    ["algo que no existe", 'prueba "a" con cosas ["b"]:', "N201"], ["dos veces lo mismo", 'prueba "a" con respuestas ["b"], respuestas ["c"]:', "N201"], ["una lista donde va un diccionario", 'prueba "a" con entorno ["b"]:', "N303"], ["números", 'prueba "a" con respuestas [1]:', "N303"],
    ["un valor que se calcula", 'prueba "a" con respuestas ["{1 + 1}"]:', "N209"], ["una cuenta", 'prueba "a" con respuestas ["a"] + ["b"]:', "N209"], ["sin decir qué", 'prueba "a" con:', "N201"], ["sin valor", 'prueba "a" con respuestas:', "N201"], ["un día que no existe", 'prueba "a" con momento "2026-02-30":', "N209"], ["una hora que no existe", 'prueba "a" con momento "2026-02-20 24:00":', "N209"], ["un momento que no es un texto", 'prueba "a" con momento 5:', "N303"]
  ])("%s", (_, line, code) => expect(codes(line, "  comprobar 1 == 1")).toEqual([`${code}@1`]));
  it("pantalla es de las pruebas", () => {
    expect(run('usar pantalla de "pruebas"\nmostrar pantalla()').diagnostics).toMatchObject([{ code: "N406", message: '"pantalla" solo funciona en una prueba' }]);
  });
});

describe("ejecutar las pruebas", () => {
  const test = (...lines: string[]) => runTests(program(...lines), "p.nova").results.map(r => r.problem ? `${r.name}: ${r.problem.code} ${r.problem.message}` : `${r.name}: bien`);
  it("no tocan nada de verdad, y cada una empieza sin archivos", () => {
    const left = inFolder(() => {
      expect(test('usar escribir_archivo, existe, listar_carpeta de "archivos"', 'dato n: entero = 0 guardado en "n.json"', "cambiar n a n + 1", 'prueba "escribe":', '  escribir_archivo("a.txt", "x")', '  comprobar existe("a.txt")', "  comprobar n == 1", 'prueba "no está":', '  comprobar no existe("a.txt")', '  comprobar listar_carpeta(".") == ["n.json"]')).toEqual(["escribe: bien", "no está: bien"]);
      return readdirSync(".");
    });
    expect(left).toEqual([]);
  });
  it("lo de afuera no está", () => {
    const before = performance.now();
    expect(test('usar esperar, variable, argumentos de "sistema"', 'usar pedir de "internet"', "esperar(100)", 'publicar "no-existe"', 'prueba "preguntar":', '  mostrar preguntar("¿Y?")', 'prueba "sistema":', "  esperar(100)", '  comprobar no hay variable("PATH")', "  comprobar argumentos() == []", 'prueba "internet":', "  intentar:", '    mostrar pedir("https://example.com")', "  si falla motivo:", '    comprobar motivo == "no se pudo conectar con example.com"', "escuchar 3000"))
      .toEqual(["preguntar: N405 acá no se pueden hacer preguntas", "sistema: bien", "internet: bien"]);
    expect(performance.now() - before).toBeLessThan(5000);
  });
  it("si el programa no anda, el error sale una sola vez", () => {
    const report = runTests(program("mostrar 1 / 0", 'prueba "a":', "  comprobar 1 == 1", 'prueba "b":', "  comprobar 1 == 1"), "p.nova");
    expect(showTests(report).match(/Error N402/g)).toHaveLength(1);
    expect(summary([report])).toBe("2 pruebas: 2 mal");
  });
  it("los resúmenes", () => {
    const good = runTests('prueba "a":\n  comprobar 1 == 1', "a.nova");
    const broken = runTests('prueba "a":\n  comprobar x', "b.nova");
    expect(summary([])).toBe("No encontré ninguna prueba.");
    expect(summary([good])).toBe("1 prueba: 1 bien");
    expect(summary([broken])).toBe("1 archivo tiene errores");
    expect(summary([good, broken, broken])).toBe("1 prueba: 1 bien, y 2 archivos tienen errores");
    expect(showTests(broken)).toBe('b.nova\n\nError N301 en b.nova, línea 2, columna 13\n\n  2 |   comprobar x\n    |             ^\n\nProblema: "x" no existe\nMás detalle: eternova explicar N301');
  });
  it("cualquier motor puede poner su propio entorno", () => {
    expect(runTests('usar cifrar_clave, clave_coincide de "seguridad"\nprueba "a":\n  comprobar clave_coincide("x", cifrar_clave("x"))', "p.nova", undefined, () => testHost(nodeHost(() => {}).scrypt)).results).toEqual([{ name: "a" }]);
  });
});

describe("visitar", () => {
  const web = ['usar visitar de "pruebas"', 'usar Cookie, redirigir, archivo, json, responder de "web"', "dato veces = 0", 'publicar "publico"',
    'atender "GET /":', '  devolver html "<p>hola</p>"', 'atender "GET /ver/{id}" con p:', '  devolver archivo("text/plain", "{id} {p.consulta} {p.cookies} {p.cabeceras["x-a"]} {p.ip}")',
    'atender "POST /datos" con p:', '  devolver json("[1]", 201) si p.cuerpo == "" si no archivo(p.cabeceras["content-type"] si falta "", "{p.formulario}|{p.cuerpo}")',
    'atender "POST /entrar":', "  cambiar veces a veces + 1", '  dato r = redirigir("/")', '  cambiar r.cookies["sesion"] a Cookie(valor: "á;=1", segundos: 60)', "  devolver r",
    'atender "GET /error":', "  devolver html \"{1 / largo(\"\")}\"", "escuchar 3000"];
  const visit = (...body: string[]) => { const { results, diagnostics } = runTests(program(...web, 'prueba "a":', ...body.map(l => `  ${l}`)), "p.nova"); return diagnostics.length ? diagnostics.map(d => d.message).join() : results[0].problem ? `${results[0].problem.code}@${results[0].problem.location.line} ${results[0].problem.message}` : "bien"; };
  it("devuelve lo que recibiría el navegador", () => {
    expect(visit('fijo r = visitar("GET /")', "comprobar r.estado == 200", 'comprobar r.tipo == "text/html; charset=utf-8"', 'comprobar r.cuerpo == "<p>hola</p>"', 'comprobar r.cabeceras["Cache-Control"] == "no-store"', "comprobar largo(r.cookies) == 0")).toBe("bien");
    expect(visit('comprobar visitar("GET /nada").estado == 404', 'comprobar visitar("PUT /").estado == 405', 'comprobar visitar("HEAD /").estado == 200')).toBe("bien");
  });
  it("con consulta, cookies y cabeceras", () => {
    expect(visit('comprobar visitar("GET /ver/año nuevo?a=1&b=ñ", {}, {"c": "á;=1"}, {"X-A": "z"}).cuerpo == "año nuevo \\{\\"a\\": \\"1\\", \\"b\\": \\"ñ\\"} \\{\\"c\\": \\"á;=1\\"} z 127.0.0.1"')).toBe("bien");
  });
  it("con un formulario, o con un cuerpo", () => {
    expect(visit('comprobar visitar("POST /datos", {"a b": "1&2", "ñ": "+"}).cuerpo == "\\{\\"a b\\": \\"1&2\\", \\"ñ\\": \\"+\\"}|a%20b=1%262&%C3%B1=%2B"')).toBe("bien");
    expect(visit('fijo r = visitar("POST /datos", {}, {}, {}, "[1]")', 'comprobar r.tipo == "application/json"', 'comprobar r.cuerpo == "\\{}|[1]"')).toBe("bien");
    expect(visit('comprobar visitar("POST /datos", {}, {}, {"Content-Type": "text/x"}, "hola").tipo == "text/x"', 'comprobar visitar("POST /datos").cuerpo == "[1]"')).toBe("bien");
  });
  it("las cookies que pone una visita se pueden pasar en otra", () => {
    const source = program(...web, 'prueba "a":', '  si hay c = visitar("POST /entrar").cookies["sesion"]:', '    comprobar c == Cookie(valor: "á;=1", segundos: 60)', '    comprobar contiene(visitar("GET /ver/1", {}, {"sesion": c.valor}).cuerpo, "á;=1")', "  si no:", "    comprobar falso", "  comprobar veces == 1");
    expect(runTests(source, "p.nova").results).toEqual([{ name: "a" }]);
  });
  it("los archivos publicados son los de mentira", () => {
    const source = program('usar visitar de "pruebas"', 'usar crear_carpeta, escribir_archivo de "archivos"', 'publicar "publico"', "escuchar 3000", 'prueba "a":', '  crear_carpeta("publico")', '  escribir_archivo("publico/a.css", "h1 ñ")', '  fijo r = visitar("GET /a.css")', '  comprobar r.cuerpo == "h1 ñ" y r.tipo == "text/css; charset=utf-8"', '  comprobar visitar("GET /a.css", {}, {}, {"Range": "bytes=0-1"}).cuerpo == "h1"');
    expect(runTests(source, "p.nova").results).toEqual([{ name: "a" }]);
  });
  it("un error en una ruta es un error de la prueba, y señala la ruta", () => expect(visit('comprobar visitar("GET /error").estado == 500')).toBe(`N402@${web.findIndex(l => l.includes("1 / largo")) + 1} no se puede dividir por cero`));
  it("si no se puede visitar, dice por qué", () => {
    expect(visit('comprobar visitar("/").estado == 200')).toMatch(/^N501@\d+ "visitar" requiere/);
    const none = 'usar visitar de "pruebas"\nprueba "a":\n  comprobar visitar("GET /").estado == 200';
    expect(runTests(none, "p.nova").results[0].problem).toMatchObject({ code: "N406", message: "este programa no atiende pedidos", location: { line: 3 } });
    expect(run('usar visitar de "pruebas"\nmostrar visitar("GET /").estado').diagnostics).toMatchObject([{ code: "N406", message: '"visitar" solo funciona en una prueba', location: { line: 2 } }]);
  });
});

/** Ejecuta el comando en una carpeta con esos archivos. */
const command = (args: string[], files: Record<string, string>) => inFolder(() => {
  writeAll(".", files);
  const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", import.meta.resolve("tsx"), fileURLToPath(new URL("../src/cli.ts", import.meta.url)), ...args], { encoding: "utf8" });
  return { status, out: stdout, err: stderr };
});

describe("eternova probar", () => {
  const good = 'prueba "anda":\n  comprobar 1 == 1';
  const bad = 'prueba "no anda":\n  comprobar 1 == 2';
  it("en una carpeta, todas las que haya, en orden", () => {
    const files = { "b.nova": good, "a/c.nova": good, "a/sin.nova": "mostrar 1", "node_modules/x.nova": bad, ".oculta/x.nova": bad, "nota.txt": bad };
    for (const args of [["probar"], ["probar", "."]]) expect(command(args, files)).toEqual({ status: 0, err: "", out: "a/c.nova\n  ✓ anda\n\nb.nova\n  ✓ anda\n\n2 pruebas: 2 bien\n" });
    expect(command(["probar", "a", "b.nova"], files).out).toContain("2 pruebas: 2 bien");
  });
  it("si alguna sale mal, termina con 1", () => {
    const { status, out } = command(["probar"], { "a.nova": good, "b.nova": bad });
    expect(status).toBe(1);
    expect(out).toContain("b.nova\n  ✗ no anda\n\nError N503 en b.nova, línea 2, columna 13");
    expect(out).toContain("\n\n2 pruebas: 1 bien, 1 mal\n");
  });
  it("con errores, sin pruebas o sin archivo", () => {
    expect(command(["probar"], { "a.nova": `${good} +` }).status).toBe(1);
    expect(command(["probar"], { "a.nova": "mostrar 1" })).toEqual({ status: 0, err: "", out: "No encontré ninguna prueba.\n" });
    expect(command(["probar", "no.nova"], {})).toEqual({ status: 2, out: "", err: "No existe: no.nova\n" });
  });
  it("las cuentas cifradas también se pueden probar", () => expect(command(["probar"], { "a.nova": 'usar cifrar_clave, clave_coincide de "seguridad"\nprueba "a":\n  comprobar clave_coincide("x", cifrar_clave("x"))' }).status).toBe(0));
});
