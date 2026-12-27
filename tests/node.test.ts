import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { nodeHost, refused, replaceFile } from "../src/node.js";
import { textOf } from "../src/runtime/encoding.js";
import { memoryFiles } from "../src/runtime/memory.js";
import { FileProblem } from "../src/runtime/runtime.js";
import { inFolder, program, runHere } from "./ayuda.js";

it("si otro programa tiene tomado el archivo, reintenta", () => {
  let times = 0;
  const busy = () => { if (++times < 4) throw Object.assign(new Error(), { code: "EPERM" }); };
  replaceFile("a", "b", busy);
  expect(times).toBe(4);
});
it("si no se libera nunca, avisa", () => {
  expect(() => replaceFile("a", "b", () => { throw Object.assign(new Error(), { code: "EPERM" }); })).toThrow();
});
it("por otro problema no espera", () => {
  let times = 0;
  expect(() => replaceFile("a", "b", () => { times++; throw Object.assign(new Error(), { code: "ENOENT" }); })).toThrow();
  expect(times).toBe(1);
});

it("sabe qué nombres no acepta Windows, y por qué", () => {
  const fine = ["", "a.txt", "fotos/ñ 🙂 (1).png", "C:/Users/Ana/a.b.txt", "C:\\Users\\Ana", "c:nota.txt", "\\\\servidor\\datos\\a.txt", "\\\\?\\C:\\a.txt", ".", "..", "../a", "./.env", "a/", "contar.txt", "console", "com10.txt", "a".repeat(255), "¡hola!", "a'b&c#%"];
  expect(fine.flatMap(name => refused(name) ?? [])).toEqual([]);
  expect(Object.fromEntries(["ventas 18:30.txt", "¿listo?.txt", 'a"b', "a|b/c.txt", "D:\notas.txt", "a\tb", "x\0y", "fin.", "fotos./a.png", "a ", "...", "con", "fotos/Con.txt", "AUX", "nul .x", "lpt1.txt", "a".repeat(256)].map(name => [name.slice(0, 20), refused(name)]))).toEqual({
    "ventas 18:30.txt": 'no puede llevar ":"', "¿listo?.txt": 'no puede llevar "?"', 'a"b': 'no puede llevar "\\""', "a|b/c.txt": 'no puede llevar "|"',
    "D:\notas.txt": '"\\n" es un salto de línea: separá las carpetas con "/"', "a\tb": "no puede llevar signos invisibles", "x\0y": "no puede llevar signos invisibles",
    "fin.": "no puede terminar en punto ni en espacio", "fotos./a.png": "no puede terminar en punto ni en espacio", "a ": "no puede terminar en punto ni en espacio", "...": "no puede terminar en punto ni en espacio",
    con: '"con" es un nombre reservado', "fotos/Con.txt": '"Con" es un nombre reservado', AUX: '"AUX" es un nombre reservado', "nul .x": '"nul" es un nombre reservado', "lpt1.txt": '"lpt1" es un nombre reservado', [`${"a".repeat(20)}`]: "es demasiado largo"
  });
});
it("dice lo mismo en todos los sistemas cuando algo del camino es un archivo", () => inFolder(() => {
  writeFileSync("b.txt", "");
  const files = nodeHost(() => {}).files!;
  const trouble = (work: () => unknown) => {
    try {
      work();
      return "bien";
    } catch (error) {
      if (!(error instanceof FileProblem)) throw error;
      return `${error.trouble}: ${error.path}`;
    }
  };
  for (const all of [files, memoryFiles({ "b.txt": "" })]) {
    expect([() => all.read("b.txt/x"), () => all.write("b.txt/x", ""), () => all.append("nuevo/", ""), () => all.move("b.txt", "nuevo/"), () => all.list("b.txt/x"), () => all.makeFolder("b.txt/x/y"), () => all.makeFolder("a/b/c"), () => all.makeFolder("a/b"), () => all.makeFolder("")].map(trouble))
      .toEqual(["no existe: b.txt/x", "no existe: b.txt/x", "no existe: nuevo/", "no existe: nuevo/", "no existe: b.txt/x", "no es carpeta: b.txt", "bien", "bien", "no existe: "]);
  }
}));

it("lee los textos que guardan los programas de Windows", () => inFolder(() => {
  const wide = (text: string, little: boolean) => { const bytes = Buffer.from(`\uFEFF${text}`, "utf16le"); return little ? bytes : bytes.swap16(); };
  const ansi = Buffer.concat([Buffer.from("artículo; ¿ñandú? ", "latin1"), Buffer.from([0x80, 0x93, 0x94, 0x85, 13, 10])]); // €“”…
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]);
  expect([Buffer.from("\uFEFFñ🙂"), wide("día €\r\n", true), wide("día 🙂", false), ansi, Buffer.from(""), png, Buffer.from([0xFF, 0xFE, 65]), Buffer.from([65, 0x81]), Buffer.from("a\uFEFF")].map(bytes => textOf(bytes)))
    .toEqual(["ñ🙂", "día €\r\n", "día 🙂", "artículo; ¿ñandú? €“”…\r\n", "", undefined, undefined, undefined, "a\uFEFF"]);
  // En todos lados: al leer, en los datos guardados y en ".env".
  for (const [name, bytes] of Object.entries({ "excel.csv": ansi, "datos.json": Buffer.from("\uFEFF[1, 2]"), ".env": Buffer.from("AÑO=ñu", "latin1"), "foto.png": png })) writeFileSync(name, bytes);
  const source = program('usar leer_archivo de "archivos"', 'usar variable de "sistema"', 'dato n: lista de entero = [] guardado en "datos.json"', 'mostrar leer_archivo("excel.csv") si falla "no"', "mostrar n", 'mostrar variable("AÑO")', "intentar:", '  mostrar leer_archivo("foto.png")', "si falla motivo:", "  mostrar motivo");
  expect(runHere(source)).toMatchObject({ diagnostics: [], lines: ["artículo; ¿ñandú? €“”…\r\n", "[1, 2]", "ñu", '"foto.png" no es un archivo de texto'] });
}));

it.skipIf(process.platform === "win32" || !existsSync("/dev/shm"))("mueve de un disco a otro", () => inFolder(() => {
  const there = mkdtempSync("/dev/shm/eternova-");
  try {
    writeFileSync("a.bin", Uint8Array.of(0, 255));
    const { lines, diagnostics } = runHere(program('usar mover_archivo, existe de "archivos"', "intentar:", `  mover_archivo("a.bin", "${there}/b.bin")`, "  mostrar existe(\"a.bin\")", "si falla motivo:", "  mostrar motivo"));
    expect({ lines, diagnostics }).toEqual({ lines: ["falso"], diagnostics: [] });
    expect([...readFileSync(`${there}/b.bin`)]).toEqual([0, 255]);
  } finally {
    rmSync(there, { recursive: true });
  }
}));

it("copia bytes que no son texto, y no deja nada a medias", () => inFolder(() => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  writeFileSync("a.bin", bytes);
  mkdirSync("carpeta");
  const { lines, diagnostics } = runHere(program('usar copiar_archivo de "archivos"', "acción probar(desde: texto, hasta: texto):", "  intentar:", "    copiar_archivo(desde, hasta)", "  si falla motivo:", "    mostrar motivo",
    'probar("a.bin", "b.bin")', 'probar("b.bin", "b.bin")', 'probar("nada.bin", "c.bin")', 'probar("a.bin", "nada/c.bin")', 'probar("carpeta", "c.bin")', 'probar("a.bin", "carpeta")'));
  expect(diagnostics).toEqual([]);
  expect(new Uint8Array(readFileSync("b.bin"))).toEqual(bytes);
  expect(lines).toEqual(['no existe "nada.bin"', 'no existe "nada/c.bin"', '"carpeta" es una carpeta', '"carpeta" es una carpeta']);
  expect(readdirSync(".").sort()).toEqual(["a.bin", "b.bin", "carpeta"]);
}));
