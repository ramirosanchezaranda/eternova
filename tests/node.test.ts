import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { replaceFile } from "../src/node.js";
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

it.skipIf(!existsSync("/dev/shm"))("mueve de un disco a otro", () => inFolder(() => {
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
