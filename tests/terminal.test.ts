import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { format, review, runTests } from "../src/index.js";
import { newProject } from "../src/nuevo.js";
import { inFolder, run, start, writeAll } from "./ayuda.js";

const eternova = (...args: string[]) => eternovaIn(process.env, ...args);
const eternovaIn = (env: NodeJS.ProcessEnv, ...args: string[]) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", import.meta.resolve("tsx"), fileURLToPath(new URL("../src/cli.ts", import.meta.url)), ...args], { encoding: "utf8", input: "Ana\n", env });
  return { status, out: stdout, err: stderr };
};

describe("un proyecto nuevo", () => {
  const [plain, web] = [newProject("tienda", false), newProject("tienda", true)];
  it("trae lo que tiene que traer", () => {
    expect(Object.keys(plain).sort()).toEqual([".gitignore", "AGENTS.md", "CLAUDE.md", "LEEME.md", "principal.nova"]);
    expect(Object.keys(web).sort()).toEqual([".gitignore", "AGENTS.md", "CLAUDE.md", "LEEME.md", "principal.nova", "publico/estilos.css"]);
    for (const files of [plain, web]) expect(files["LEEME.md"]).toMatch(/^# tienda\n[\s\S]*eternova principal\.nova[\s\S]*eternova probar[\s\S]*eternova compilar/);
  });
  it.each([["de consola", plain], ["web", web]])("%s: anda sin tocar nada", (_, files) => {
    const source = files["principal.nova"];
    expect(review(source, "principal.nova").diagnostics).toEqual([]);
    expect(format(source).code).toBe(source);
    expect(source.split("\n").length).toBeLessThan(65);
    const { results } = runTests(source, "principal.nova");
    expect(results.length).toBeGreaterThan(0);
    expect(results.filter(r => r.problem)).toEqual([]);
  });
  it("el de consola saluda, y la web contesta", () => {
    expect(run(plain["principal.nova"], { answers: ["Ana"] }).lines.join("\n")).toMatch(/^(Buen día|Buenas tardes|Buenas noches), Ana/);
    const { "principal.nova": source, ...disk } = web;
    const { visit } = start(source, {}, undefined, disk);
    expect(visit("GET /")).toMatchObject({ status: 200, body: expect.stringContaining("<title>tienda</title>") });
    expect(visit("GET /estilos.css").status).toBe(200);
    expect(visit("POST /anotar", { form: { nombre: "Ana & Leo" } }).status).toBe(303);
    expect(visit("GET /").body).toContain("<li>Ana &amp; Leo</li>");
  });
  it("se crea en su carpeta, y no pisa nada", () => inFolder(() => {
    expect(eternova("nuevo", "tienda")).toMatchObject({ status: 0, err: "", out: expect.stringContaining("eternova principal.nova") });
    expect(readFileSync("tienda/principal.nova", "utf8")).toBe(plain["principal.nova"]);
    writeAll(".", { "tienda/principal.nova": "mío" });
    expect(eternova("nuevo", "tienda", "--web")).toMatchObject({ status: 2, out: "", err: expect.stringContaining("ya existe") });
    expect(readFileSync("tienda/principal.nova", "utf8")).toBe("mío");
    expect(eternova("nuevo", "--web", "Mi web 2").status).toBe(0);
    expect(existsSync("Mi web 2/publico/estilos.css")).toBe(true);
    for (const name of ["../x", "a/b", "a\\b", ".", "..", ".oculta", "", "a:b", "--otra"]) expect(eternova("nuevo", name).status, name).toBe(2);
    expect(eternova("nuevo")).toEqual({ status: 2, out: "", err: "Falta decir el nombre, por ejemplo: eternova nuevo tienda\n" });
    expect(eternova("nuevo", "mi", "tienda")).toEqual({ status: 2, out: "", err: 'Un nombre con espacios va entre comillas: eternova nuevo "mi tienda"\n' });
    expect(eternova("nuevo", "a".repeat(300))).toMatchObject({ status: 2, err: expect.stringMatching(/^No se pudo crear la carpeta "a+": /) });
    expect(readdirSync(".").sort()).toEqual(["Mi web 2", "tienda"]);
  }));
});

describe("la terminal", () => {
  it("la versión y la ayuda", () => {
    const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    for (const flag of ["--versión", "--version", "-v"]) expect(eternova(flag)).toEqual({ status: 0, out: `${version}\n`, err: "" });
    const help = eternova();
    expect(help).toMatchObject({ status: 0, err: "" });
    for (const command of ["nuevo", "probar", "revisar", "formatear", "compilar", "explicar", "guía", "traducir", "--versión"]) expect(help.out).toMatch(new RegExp(`^  eternova ${command}`, "m"));
    for (const flag of ["--ayuda", "--help", "-h"]) expect(eternova(flag)).toEqual(help);
  });
  it("si no entiende, dice qué falta", () => inFolder(() => {
    expect(eternova("proba")).toEqual({ status: 2, out: "", err: 'No existe el archivo ni el comando "proba". ¿Quisiste decir "probar"?\nLos comandos están en: eternova --ayuda\n' });
    expect(eternova("no.nova")).toEqual({ status: 2, out: "", err: "No existe: no.nova\n" });
    expect(eternova("--otra")).toEqual({ status: 2, out: "", err: 'No existe la opción "--otra".\nLos comandos están en: eternova --ayuda\n' });
    for (const command of ["compilar", "traducir"]) expect(eternova(command)).toEqual({ status: 2, out: "", err: `Falta decir qué archivo, por ejemplo: eternova ${command} principal.nova\n` });
    writeAll(".", { "tienda/principal.nova": "mostrar 1", "a.txt": "mostrar 1" });
    for (const command of [[], ["compilar"], ["traducir"]]) expect(eternova(...command, "tienda/")).toEqual({ status: 2, out: "", err: `"tienda" es una carpeta. Decí qué programa: eternova ${[...command, "tienda/principal.nova"].join(" ")}\n` });
    expect(eternova("compilar", "a.txt")).toEqual({ status: 2, out: "", err: 'Para compilar, el archivo tiene que terminar en ".nova".\n' });
    writeAll(".", { "tienda.nova": "mostrar 1" });
    const already = process.platform === "win32" ? 'tienda.exe' : "tienda";
    if (process.platform === "win32") mkdirSync(already);
    expect(eternova("compilar", "tienda.nova")).toEqual({ status: 2, out: "", err: `No se puede crear "${already}": ya hay una carpeta con ese nombre.\nCambiale el nombre al programa o a la carpeta.\n` });
    writeAll(".", { "vacía/a.txt": "" });
    for (const command of ["revisar", "probar", "formatear"]) expect(eternova(command, "vacía")).toEqual({ status: 2, out: "", err: "No hay ningún programa (.nova) en vacía.\n" });
    expect(eternova("explicar")).toEqual({ status: 2, out: "", err: "Falta decir qué error, por ejemplo: eternova explicar N303\n" });
    expect(eternova("explicar", "N999")).toEqual({ status: 2, out: "", err: 'No existe el error "N999".\n' });
  }));
  it("revisar recorre carpetas, y lo que está mal en un archivo compartido sale una sola vez", () => inFolder(() => {
    const found = (...args: string[]) => {
      const { status, out, err } = eternova("revisar", ...args);
      return [status, out, err.match(/^(Aviso|Error) N\d+ en \S+(?=,)/gm)];
    };
    writeAll(".", { "a.nova": 'usar doble de "b.nova"\nmostrar doble(1)', "b.nova": "acción doble(n: entero) devuelve entero:\n  dato x = 1\n  devolver n * 2", "c/d.nova": 'usar doble de "../b.nova"\nusar suma de "listas"\nmostrar doble(1)' });
    expect(found()).toEqual([0, "Sin errores. 2 avisos.\n", ["Aviso N601 en b.nova", "Aviso N601 en c/d.nova"]]);
    expect(found("a.nova")).toEqual([0, "Sin errores.\n", null]);
    writeAll(".", { "b.nova": "acción doble(n: entero) devuelve entero:\n  devolver z" });
    expect(found("a.nova", "c", "b.nova")).toEqual([1, "", ["Error N301 en b.nova"]]);
  }));
  it("revisar --json lo dice para otro programa, siempre en una línea", () => inFolder(() => {
    const found = (...args: string[]) => {
      const { status, out, err } = eternova("revisar", ...args);
      expect([err, out.split("\n").length]).toEqual(["", 2]);
      return [status, JSON.parse(out)];
    };
    writeAll(".", { "a.nova": "mostremos 1" });
    expect(found("--json")).toEqual([0, { errores: 0, avisos: 0, problemas: [] }]);
    writeAll(".", { "a.nova": "creemos un dato edad que vale 1\nmostremos \"ñ\" + edda", "b.nova": "acción f():\n  dato x = 1\nf()" });
    expect(found("a.nova", "--json", "b.nova")).toEqual([1, { errores: 1, avisos: 1, problemas: [
      { tipo: "error", codigo: "N301", archivo: "a.nova", linea: 2, columna: 17, hasta_linea: 2, hasta_columna: 21, problema: '"edda" no existe', solucion: '¿Quisiste decir "edad"?' },
      { tipo: "aviso", codigo: "N601", archivo: "b.nova", linea: 2, columna: 8, hasta_linea: 2, hasta_columna: 9, problema: '"x" no se usa', solucion: expect.any(String) }
    ] }]);
  }));
  it("la guía para una IA", () => {
    const { status, out } = eternova("guía");
    expect([status, eternova("guia").out]).toEqual([0, out]);
    expect(out).toContain("- leer_archivo(texto) devuelve texto o falla");
  });
  it("entiende los programas que guardan otros editores", () => inFolder(() => {
    writeFileSync("ansi.nova", Buffer.from('fijo año = "ñandú"\r\nmostrar año', "latin1"));
    writeFileSync("utf16.nova", Buffer.from('\uFEFFfijo año = "ñandú"\r\nmostrar año\r\n', "utf16le"));
    writeFileSync("foto.nova", Buffer.from([137, 80, 78, 71, 0, 0]));
    for (const file of ["ansi.nova", "utf16.nova"]) expect(eternova(file)).toEqual({ status: 0, out: "ñandú\n", err: "" });
    expect(eternova("foto.nova")).toEqual({ status: 2, out: "", err: "No se pudo leer el archivo: foto.nova\n" });
  }));
  // En Windows no se puede reemplazar "rustc" con un script.
  it.skipIf(process.platform === "win32")("si a Rust le falta algo, dice qué", () => inFolder(() => {
    writeAll(".", { "a.nova": "mostrar 1" });
    const compile = (version: string, problem: string) => {
      writeFileSync("rustc", `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "rustc ${version} (abc 2026-01-01)"; exit 0; fi\necho '${problem}' >&2\nexit 1\n`);
      chmodSync("rustc", 0o755);
      return eternovaIn({ ...process.env, PATH: `${resolve(".")}${delimiter}${process.env.PATH}` }, "compilar", "a.nova");
    };
    expect(compile("1.97.0", "error: linker `cc` not found")).toMatchObject({ status: 2, out: "", err: expect.stringMatching(/^Rust está instalado, pero le falta el enlazador/) });
    expect(compile("1.97.0", "error: rustup could not choose a version of rustc to run, because one wasn")).toEqual({ status: 2, out: "", err: "Rust está instalado a medias. Para terminar, ejecutá: rustup default stable\n" });
    expect(compile("1.75.0", "error[E0658]: use of unstable library feature")).toEqual({ status: 2, out: "", err: "Hace falta Rust 1.85 o uno más nuevo, y este es el 1.75. Para actualizarlo, ejecutá: rustup update\n" });
    expect(compile("1.97.0", "error: otra cosa")).toMatchObject({ status: 70, err: expect.stringMatching(/^Esto es un error interno de eterNova/) });
  }));
  it("ejecuta, con sus argumentos tal como se escribieron", () => inFolder(() => {
    writeAll(".", { "a.nova": 'usar argumentos, salir de "sistema"\nmostrar argumentos()\nmostrar preguntar("¿Quién?")\nsalir(7)' });
    expect(eternova("a.nova", "uno", "C:\\dos", "--versión")).toEqual({ status: 7, err: "", out: '["uno", "C:\\\\dos", "--versión"]\n¿Quién? Ana\n' });
  }));
});
