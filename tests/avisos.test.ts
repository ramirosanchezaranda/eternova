import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { render, review } from "../src/index.js";
import { from, inFolder, program, writeAll } from "./ayuda.js";

const warn = (...lines: string[]) => review(program(...lines), "p.nova").diagnostics.map(d => `${d.warning ? "" : "ERROR "}${d.code}@${d.location.line} ${d.message}`);
const inside = (...lines: string[]) => warn("acción a(n: entero) devuelve entero:", ...lines.map(l => `  ${l}`), "  devolver n", "mostrar a(1)");

describe("avisos", () => {
  it.each<[string, string[]]>([
    ["un dato usado solo adentro de una acción corta", ['usar filtrar de "listas"', "acción a(xs: lista de entero) devuelve lista de entero:", "  fijo mínimo = 3", "  devolver xs.filtrar(con x: x > mínimo)", "mostrar a([1])"]],
    ["de un texto", ["acción a():", "  fijo x = 3", '  mostrar "hay {x}"', "a()"]], ["de un html", ["acción a() devuelve html:", "  fijo x = 3", '  devolver html "<b>{x}</b>"', "mostrar a()"]],
    ["de un requiere", ['usar largo_máximo de "b.nova"', "acción a(t: texto):", "  requiere largo(t) < largo_máximo", "  mostrar t", 'a("")']], ["de un tipo", ['usar Fecha de "fechas"', "acción a(f: Fecha):", "  mostrar f.día"]],
    ["un dato al que solo se le agrega", ["acción a() devuelve lista de entero:", "  dato xs = [1]", "  agregar 2 a xs", "  devolver xs", "mostrar a()"]], ["un dato al que se le cambia o se le quita una parte", ["acción a() devuelve lista de entero:", "  dato xs = [1]", "  cambiar xs[0] a 2", "  dato ys = [1]", "  quitar ys[0]", "  devolver xs + ys", "mostrar a()"]],
    ["un dato del nivel principal, que puede usar otro archivo", ["dato x = 1", "fijo z = 2"]], ["un parámetro sin usar", ["acción a(n: entero):", "  mostrar 1", "a(1)"]], ["por cada _", ["acción a():", "  por cada _ en [1, 2]:", "    mostrar 1", "a()"]], ["por cada n, sin usar n", ["acción a():", "  por cada n en [1, 2]:", "    mostrar 1", "a()"]],
    ["un motivo que no se usa", ["acción a():", "  intentar:", '    mostrar entero("1")', "  si falla motivo:", "    mostrar 1", "a()"]], ["devolver adentro de un si", ["acción a(n: entero) devuelve entero:", "  si n > 1:", "    devolver 1", "  devolver 2", "mostrar a(1)"]],
    ["lo que empieza con _", ['usar _x de "b.nova"', "acción a():", "  dato _y = 1", "  mostrar 1", "a()"].slice(1)], ["una acción propia que se llama igual que una de la biblioteca", ["acción ordenar(n: entero) devuelve entero:", "  mostrar n", "  devolver n", "ordenar(1)"]],
    ["preguntar, para esperar", ['preguntar("Enter para seguir")']], ["algo que puede fallar, para ver si falla", ["intentar:", '  entero("5")', "si falla:", '  mostrar "no"']], ["una acción que se pasa como valor", ['usar convertir, sin_tildes de "textos"'.replace("convertir, ", ""), 'usar convertir de "listas"', 'mostrar ["á"].convertir(sin_tildes)']],
    ["un dato fijo de otro archivo en un caso, por defecto y en una prueba", ['usar tres, cuatro, clave de "b.nova"', "acción a(n: entero = cuatro):", "  según n:", "    caso tres:", "      mostrar 1", "    si no:", "      mostrar 2", "a()", 'prueba "x" con respuestas [clave]:', "  comprobar 1 == 1"]],
    ["algo que se usa solo en una prueba", ['usar mayor de "listas"', 'prueba "a":', "  comprobar mayor([1]) == 1"]], ["el mismo nombre en dos bloques, usado en los dos", ["acción a(n: entero):", "  si n > 1:", "    fijo x = 1", "    mostrar x", "  si no:", "    fijo x = 2", "    mostrar x", "a(1)"]],
    ["de_json", ['usar de_json de "json"', "intentar:", '  mostrar de_json("[1]") como lista de entero', "si falla:", '  mostrar "no"']], ["un si hay", ["acción a(d: diccionario de texto a entero):", '  fijo v = d["a"]', "  si hay v:", "    mostrar v", "a({})"]], ["un caso con sus datos", ["opciones P:", "  tarjeta(cuotas: entero)", "acción a(p: P):", "  según p:", "    caso tarjeta(cuotas: c):", "      mostrar 1", "a(P.tarjeta(cuotas: 1))"]]
  ])("no molestan: %s", (_, lines) => expect(review(program(...lines), "p.nova", from({ "b.nova": 'fijo largo_máximo = 5\nfijo tres = 3\nfijo cuatro = 4\nfijo clave = "a"' })).diagnostics).toEqual([]));

  it.each<[string, string[]]>([
    ["dato x = 1", ['N601@2 "x" no se usa']], ["fijo x = 1", ['N601@2 "x" no se usa']], ["dato x = 1\n  cambiar x a 2", ['N601@2 "x" no se usa']], ["dato xs = [1]\n  agregar 2 a xs", ['N601@2 "xs" no se usa']], ["dato x = 1\n  mostrar x", ['N603@2 "x" nunca cambia: puede ser fijo']],
    ["dato x = 1\n  cambiar x a x + 1", []], ["si n > 1:\n    dato x = 1", ['N601@3 "x" no se usa']], ["si n > 1:\n    fijo x = 1\n    mostrar x\n  si no:\n    fijo x = 2", ['N601@6 "x" no se usa']],
    ["devolver 1\n  mostrar 2\n  mostrar 3", ["N602@3 esto nunca se ejecuta"]], ["repetir 2 veces:\n    cortar\n    mostrar 1", ["N602@4 esto nunca se ejecuta"]], ["por cada i en [1]:\n    seguir\n    mostrar i\n  devolver 5", ["N602@4 esto nunca se ejecuta", "N602@6 esto nunca se ejecuta"]],
    ['intentar:\n    fallar "x"\n    mostrar 1\n  si falla:\n    mostrar 2', ["N602@4 esto nunca se ejecuta"]]
  ])("%j", (body, expected) => expect(inside(...body.split("\n").map((l, i) => i ? l.slice(2) : l))).toEqual(expected));

  it("los que calculan y no se usa lo que dan", () => {
    expect(warn('usar ordenar, sin_repetir, invertir de "listas"', 'usar mayúsculas de "textos"', "dato xs = [2, 1]", "ordenar(xs)", "xs.sin_repetir()", 'mayúsculas("a")', 'minúsculas("a")', "largo(xs)", "mostrar xs.invertir()"))
      .toEqual(["N601@4 ordenar", "N601@5 sin_repetir", "N601@6 mayúsculas", "N601@7 minúsculas", "N601@8 largo"].map(t => `${t.split(" ")[0]} el resultado de "${t.split(" ")[1]}" no se usa`));
  });
  it("en un bloque del nivel principal también: ahí no lo ve nadie más", () => expect(warn("repetir 2 veces:", "  dato x = 1", "  cortar", "  mostrar 1")).toEqual(['N601@2 "x" no se usa', "N602@4 esto nunca se ejecuta"]));
  it("lo que se trae y no se usa, en orden", () => {
    expect(warn('usar ordenar, suma de "listas"', 'usar Fecha de "fechas"', "mostrar suma([1])", "acción a():", "  fijo x = 1", "a()")).toEqual(['N601@1 "ordenar" no se usa', 'N601@2 "Fecha" no se usa', 'N601@5 "x" no se usa']);
  });
  it("si hay errores, los avisos no aparecen", () => expect(warn('usar suma de "listas"', "mostrar x")).toEqual(['ERROR N301@2 "x" no existe']));
  it("dicen Aviso, y qué hacer", () => {
    const { diagnostics, sources } = review('usar suma de "listas"', "p.nova");
    expect(render(diagnostics[0], sources)).toBe('Aviso N601 en p.nova, línea 1, columna 6\n\n  1 | usar suma de "listas"\n    |      ^^^^\n\nProblema: "suma" no se usa\nSolución: sacalo de ese "usar"');
  });
  it("los ejemplos no tienen ninguno", () => {
    const folder = fileURLToPath(new URL("../examples/", import.meta.url));
    const all = readdirSync(folder, { recursive: true, encoding: "utf8" }).filter(f => f.endsWith(".nova"));
    expect(all.length).toBeGreaterThan(5);
    for (const file of all) expect(review(readFileSync(folder + file, "utf8"), folder + file, path => readFileSync(path, "utf8")).diagnostics, file).toEqual([]);
  });
});

it("eternova revisar los cuenta, y no son un problema", () => {
  const check = (source: string) => inFolder(() => {
    writeAll(".", { "a.nova": source });
    const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", import.meta.resolve("tsx"), fileURLToPath(new URL("../src/cli.ts", import.meta.url)), "revisar", "a.nova"], { encoding: "utf8" });
    return [status, stdout, stderr.match(/^(Aviso|Error) N\d+/gm)];
  });
  expect(check("mostrar 1")).toEqual([0, "Sin errores.\n", null]);
  expect(check('usar suma de "listas"')).toEqual([0, "Sin errores. 1 aviso.\n", ["Aviso N601"]]);
  expect(check('usar suma, menor de "listas"')).toEqual([0, "Sin errores. 2 avisos.\n", ["Aviso N601", "Aviso N601"]]);
  expect(check("mostrar x")).toEqual([1, "", ["Error N301"]]);
});
