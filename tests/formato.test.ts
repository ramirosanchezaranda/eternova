import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fold } from "../src/diagnostics.js";
import { format } from "../src/index.js";
import { lex, type Token } from "../src/lexer/lexer.js";
import { examples, inFolder, writeAll } from "./ayuda.js";
import { sections } from "./especificacion.js";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** Los tokens, sin ubicaciones ni tildes. */
const shape = (tokens: Token[]) => tokens.map(t => [t.kind, t.kind === "HTML" ? "" : t.kind === "WORD" ? fold(t.value) : t.value, t.parts?.map(p => typeof p === "string" ? p : `{${p.source}}`)]);

describe("leer cualquier indentación", () => {
  it("los ejemplos de la especificación, antes y después de formatear, son lo mismo", () => {
    const all = sections().find(s => s.id === "5.2")!.examples;
    expect(all).toHaveLength(2);
    for (const { source, output } of all) {
      const free = lex(source, "p.nova", true);
      expect(free.diagnostics).toEqual([]);
      expect(shape(free.tokens)).toEqual(shape(lex(output!).tokens));
      expect(lex(source).diagnostics.length).toBeGreaterThan(0); // sin "free", todo sigue como antes
    }
  });
  it.each([
    ["un bloque desparejo", "si a:\n    mostrar 1\n   mostrar 2"], ["tabuladores y espacios mezclados", "si a:\n\tmostrar 1\n mostrar 2"], ["dos niveles que no coinciden", "si a:\n\tsi b:\n\t\tmostrar 1\n  mostrar 2"]
  ])("%s sigue siendo un error", (_, source) => expect(lex(source, "p.nova", true).diagnostics.map(d => d.code)).toEqual(["N101"]));
  it("el margen de un texto es el de su línea menos metida", () => {
    const text = (source: string, free = true) => lex(source, "p.nova", free).tokens.find(t => t.kind === "STRING")!.parts;
    expect(text("fijo t = texto:\n\t\t\tcentrado\n\tizquierda")).toEqual(["\t\tcentrado\nizquierda"]);
    expect(text("fijo t = texto:\n    dos más")).toEqual(["dos más"]);
    expect(text("fijo t = texto:\n    dos más", false)).toEqual(["  dos más"]);
  });
});

describe("formatear", () => {
  it.each([
    ["dato x=-1", "dato x = -1"], ["mostrar a-1", "mostrar a - 1"], ["mostrar a -1", "mostrar a - 1"], ["mostrar [1,2][0]", "mostrar [1, 2][0]"], ["mostrar a- -1", "mostrar a - -1"], ["mostrar -(a+b)*- c", "mostrar -(a + b) * -c"], ["mostrar x>-1 y - 2<z", "mostrar x > -1 y -2 < z"],
    ["fijo f:accion(entero)devuelve entero=con n:n+1", "fijo f: acción(entero) devuelve entero = con n: n + 1"], ["mostrar xs . largo ( )", "mostrar xs.largo()"], ["cambiar x a -1", "cambiar x a -1"], ["cambiar x a (1+2)", "cambiar x a (1 + 2)"], ["cambiar x a [1]", "cambiar x a [1]"],
    ["mostrar x%2==0 y no(z)", "mostrar x % 2 == 0 y no (z)"], ['dato d={"a":1,"b":[ ]}', 'dato d = {"a": 1, "b": []}'], ["por cada k,v en d:\n    mostrar k", "por cada k, v en d:\n  mostrar k"], ["por cada i desde -1 hasta(3)de a -1:\n mostrar i", "por cada i desde -1 hasta (3) de a -1:\n  mostrar i"],
    ["mostrar 1 #uno", "mostrar 1  # uno"], ["#!x\n##  y\n#", "#!x\n##  y\n#"], ['mostrar "a   {b+1}"', 'mostrar "a   {b+1}"'], ["mostrar p.accion", "mostrar p.accion"], ["segun x:\n caso 1,2:\n  mostrar 1\n si  no:\n  mostrar 2", "según x:\n  caso 1, 2:\n    mostrar 1\n  si no:\n    mostrar 2"],
    ['mostrar html  "<b>  {x}</b>"', 'mostrar html "<b>  {x}</b>"'], ["mostrar f(1)(2)", "mostrar f(1)(2)"], ["mostrar acciones[0] (5)", "mostrar acciones[0](5)"], ["estructura E:\n accion:texto\ndato e=E( accion:\"x\" )", 'estructura E:\n  accion: texto\n\ndato e = E(accion: "x")'],
    ["si a:\n  mostrar 1\n  # fin del si\nmostrar 2", "si a:\n  mostrar 1\n  # fin del si\nmostrar 2"], ["si a:\n# antes\n  mostrar 1", "si a:\n  # antes\n  mostrar 1"], ["si a:\n      # más adentro\n  mostrar 1", "si a:\n  # más adentro\n  mostrar 1"],
    ["si a:\n    si b:\n        mostrar 1\n    # de a\n# de afuera\nmostrar 2", "si a:\n  si b:\n    mostrar 1\n  # de a\n# de afuera\nmostrar 2"], ["si a:\n  mostrar 1\n  # al final", "si a:\n  mostrar 1\n  # al final"]
  ])("%j", (source, expected) => expect(format(source)).toEqual({ code: `${expected}\n`, diagnostics: [] }));

  it.each([
    ["definiciones pegadas", "acción a():\n  mostrar 1\nacción b():\n  mostrar 2\nmostrar 3", "acción a():\n  mostrar 1\n\nacción b():\n  mostrar 2\n\nmostrar 3"],
    ["el comentario de una definición va con ella", "mostrar 1\n# de a\n# y más\nacción a():\n  mostrar 1\n# suelto\nmostrar 2", "mostrar 1\n\n# de a\n# y más\nacción a():\n  mostrar 1\n\n# suelto\nmostrar 2"],
    ["un comentario separado queda separado", "# título\n\nacción a():\n  mostrar 1", "# título\n\nacción a():\n  mostrar 1"],
    ["rutas y pruebas también son definiciones", 'atender "GET /":\n  devolver html ""\nprueba "a":\n  comprobar 1 == 1\nescuchar 3000', 'atender "GET /":\n  devolver html ""\n\nprueba "a":\n  comprobar 1 == 1\n\nescuchar 3000'],
    ["renglones vacíos de más", "\n\n\nmostrar 1\n\n\n\nmostrar 2\n\n\n", "mostrar 1\n\nmostrar 2"],
    ["adentro de una acción se respeta el que haya", "acción a():\n  mostrar 1\n\n\n  mostrar 2\n  mostrar 3", "acción a():\n  mostrar 1\n\n  mostrar 2\n  mostrar 3"],
    ["varias líneas", "fijo x=f([\n 1,\n   # dos\n 2\n   ],{\n \"a\":[\n    3\n ]\n})", 'fijo x = f([\n  1,\n  # dos\n  2\n], {\n  "a": [\n    3\n  ]\n})'],
    ["con punto", "fijo x=xs\n   # los grandes\n   .filtrar(con n:n>1)\n      .convertir(\n  doble\n  )\nmostrar x", "fijo x = xs\n  # los grandes\n  .filtrar(con n: n > 1)\n  .convertir(\n    doble\n  )\nmostrar x"],
    ["con punto, adentro de un paréntesis", "mostrar (\n xs\n .largo()\n)", "mostrar (\n  xs\n    .largo()\n)"],
    ["parámetros en varias líneas", "acción sumar(\n    a:entero,\n    b:entero\n) devuelve entero:\n    devolver a+b", "acción sumar(\n  a: entero,\n  b: entero\n) devuelve entero:\n  devolver a + b"]
  ])("%s", (_, source, expected) => expect(format(source).code).toBe(`${expected}\n`));

  it("lo de adentro de un texto o de un html no se toca", () => {
    const body = "  dos   espacios  \n\n      # no es un comentario\n   \n  a=1";
    for (const [word, end] of [["texto", ""], ["html", ""]]) expect(format(`fijo t=${word}:  #nota\n${body}\n${end}mostrar  t`).code).toBe(`fijo t = ${word}:  # nota\n${body}\nmostrar t\n`);
  });
  it("con un error no toca nada, y lo muestra", () => {
    expect(format("dato  x = (1")).toMatchObject({ code: "dato  x = (1", diagnostics: [{ code: "N201" }] });
    // La indentación se puede arreglar, así que el error que importa es el otro.
    expect(format("si a:\n\tmostrar  1\n\tdato = 3").diagnostics).toMatchObject([{ code: "N201", location: { line: 3 } }]);
  });
  it("fines de línea y casos chicos", () => {
    expect(format("dato x=1\r\nsi x==1:\r\n\tmostrar x\r\n").code).toBe("dato x = 1\r\nsi x == 1:\r\n  mostrar x\r\n");
    expect(format("\uFEFFdato x=1").code).toBe("dato x = 1\n");
    for (const empty of ["", "\n", "  \n\n"]) expect(format(empty).code).toBe("");
    expect(format("  # solo un comentario  ").code).toBe("# solo un comentario\n");
  });
});

const programs = (folder: string): { name: string; source: string }[] => readdirSync(here(folder), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? programs(join(folder, e.name)) : e.name.endsWith(".nova") ? [{ name: join(folder, e.name), source: readFileSync(here(join(folder, e.name)), "utf8").replace(/\r\n/g, "\n") }] : []);
const everyExample = [
  ...["especificacion.md", "manual.md"].flatMap(doc => examples(readFileSync(here(`../docs/${doc}`), "utf8").replace(/\r\n/g, "\n")).map(e => ({ name: `${doc}, línea ${e.line}`, source: e.source }))), ...programs("../examples"), ...programs("./programas")
].filter(e => !format(e.source).diagnostics.length);

describe("con todos los programas que hay", () => {
  const comments = (source: string) => {
    const { tokens } = lex(source, "p.nova", lex(source).diagnostics.length > 0);
    const inside = new Set(tokens.flatMap(t => t.block ? Array.from({ length: t.block.last - t.location.line }, (_, i) => t.location.line + 1 + i) : []));
    return source.split("\n").flatMap((line, i) => {
      const last = tokens.findLast(t => t.location.line === i + 1 && !["LINE", "INDENT", "DEDENT", "EOF"].includes(t.kind));
      const rest = line.slice(last ? last.location.endColumn - 1 : 0).match(/#\s*(.*?)\s*$/);
      return rest && !inside.has(i + 1) ? [rest[1]] : [];
    });
  };
  it("son muchos", () => expect(everyExample.length).toBeGreaterThan(240));
  it.each(everyExample)("$name", ({ source }) => {
    const { code } = format(source);
    expect(shape(lex(code).tokens)).toEqual(shape(lex(source, "p.nova", lex(source).diagnostics.length > 0).tokens)); // hace lo mismo
    expect(format(code).code).toBe(code); // dos veces es igual que una
    expect(comments(code)).toEqual(comments(source));
  });
  it("da lo mismo aunque el programa esté escrito con otros espacios", () => {
    let state = 7;
    const below = (n: number) => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state % n; };
    let tried = 0;
    for (const { name, source } of everyExample) {
      const clean = format(source).code;
      const { tokens } = lex(clean);
      const raw = new Map(tokens.flatMap(t => t.block ? Array.from({ length: t.block.last - t.location.line }, (_, i) => [t.location.line + 1 + i, t.block!.margin] as const) : []));
      const unit = ["\t", "   ", "    ", " "][below(4)];
      const messy = clean.split("\n").map((line, i) => {
        const margin = raw.get(i + 1);
        const width = Math.min(margin ?? Infinity, line.length - line.trimStart().length);
        const all = tokens.filter(t => t.location.line === i + 1 && !["LINE", "INDENT", "DEDENT", "EOF"].includes(t.kind));
        const indent = unit.repeat(width / 2);
        if (margin !== undefined || !all.length) return indent + line.slice(width);
        // Entre dos signos o palabras se pueden agregar espacios, y sacar los que no separan nada.
        const pieces = all.map((t, j) => {
          const text = line.slice(t.location.column - 1, t.location.endColumn - 1);
          const next = all[j + 1];
          const glue = !next || (/[,()[\]{}:]$/.test(text) && !/^[=.]/.test(next.value)) || /^[,()[\]{}:]/.test(next.value);
          return text + (next ? " ".repeat(below(3) + (glue ? 0 : 1)) : "");
        });
        return indent + pieces.join("") + line.slice(all.at(-1)!.location.endColumn - 1);
      }).join("\n");
      // Si así también es un programa correcto, los espacios de más son parte de su texto.
      if (raw.size && !lex(messy).diagnostics.length) continue;
      expect(format(messy), `${name}\n${messy}`).toEqual({ code: clean, diagnostics: [] });
      tried++;
    }
    expect(tried).toBeGreaterThan(220);
  });
});

describe("eternova formatear", () => {
  const command = (args: string[], files: Record<string, string>) => inFolder(() => {
    writeAll(".", files);
    const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", import.meta.resolve("tsx"), here("../src/cli.ts"), "formatear", ...args], { encoding: "utf8" });
    return { status, out: stdout, err: stderr, files: Object.fromEntries(Object.keys(files).map(name => [name, readFileSync(name, "utf8")])) };
  });
  it("arregla los que haga falta", () => {
    expect(command([], { "a.nova": "mostrar  1", "b/c.nova": "mostrar 1\n" })).toEqual({ status: 0, err: "", out: "Formateado: a.nova\n", files: { "a.nova": "mostrar 1\n", "b/c.nova": "mostrar 1\n" } });
    expect(command(["b"], { "a.nova": "mostrar  1", "b/c.nova": "mostrar 1\n" })).toMatchObject({ status: 0, out: "Todo está parejo.\n", files: { "a.nova": "mostrar  1" } });
  });
  it("--revisar solo avisa", () => {
    expect(command(["--revisar"], { "a.nova": "mostrar  1", "b.nova": "mostrar 1\n" })).toEqual({ status: 1, err: "", out: "Desparejo: a.nova\n", files: { "a.nova": "mostrar  1", "b.nova": "mostrar 1\n" } });
    expect(command(["--revisar", "a.nova"], { "a.nova": "mostrar 1\n" })).toMatchObject({ status: 0, out: "Todo está parejo.\n" });
  });
  it("uno con errores no frena a los demás", () => {
    const { status, out, err, files } = command([], { "a.nova": "mostrar  (1", "b.nova": "mostrar  1" });
    expect([status, out, files["a.nova"], files["b.nova"]]).toEqual([1, "Formateado: b.nova\n", "mostrar  (1", "mostrar 1\n"]);
    expect(err).toContain("Error N201 en a.nova, línea 1");
  });
});
