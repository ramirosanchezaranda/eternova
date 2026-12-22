/**
 * Cuánto tardan los programas de tests/velocidad en los dos motores: el mejor de 3 intentos, en milisegundos.
 * Los que tienen al lado una versión en Rust escrita a mano se comparan también con ella.
 *   npm run medir                 compara con lo guardado para esta máquina
 *   npm run medir -- --guardar    guarda lo medido como referencia
 * Necesita Rust. Conviene cerrar los demás programas: lo que cambia menos de un 20% es ruido.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { build, buildNative } from "../src/index.js";
import { nodeHost } from "../src/node.js";

type Times = Record<string, { js: number; nativo: number }>;
const home = fileURLToPath(new URL("./velocidad/", import.meta.url));
const saved = join(home, "referencia.json");
const machine = cpus()[0].model.trim();
const all: Record<string, Times> = existsSync(saved) ? JSON.parse(readFileSync(saved, "utf8")) : {};
const before = all[machine] ?? {};

const best = (work: () => void) => Math.round(Math.min(...[1, 2, 3].map(() => {
  const start = performance.now();
  work();
  return performance.now() - start;
})));

const folder = mkdtempSync(join(tmpdir(), "eternova-medir-"));
const now: Times = {};
let slower = 0;
const compared = (time: number, old?: number) => {
  if (!old) return "";
  const ratio = time / old;
  if (ratio > 1.2 && time - old > 5) { slower++; return ` ← antes ${old}`; }
  return "";
};
const compile = (exe: string, rust: string) => execFileSync("rustc", ["--edition", "2021", "-C", "opt-level=3", "-C", "codegen-units=1", "-o", exe, rust]);
console.log(`${machine}\n\n${"programa".padEnd(12)}${"JavaScript".padStart(12)}${"nativo".padStart(12)}${"Rust a mano".padStart(14)}`);
for (const file of readdirSync(home).filter(f => f.endsWith(".nova"))) {
  const name = file.slice(0, -5);
  const source = readFileSync(join(home, file), "utf8");
  const { program } = build(source, file);
  const exe = join(folder, `${name}.exe`);
  writeFileSync(join(folder, `${name}.rs`), buildNative(source, file).rust!);
  compile(exe, join(folder, `${name}.rs`));
  const byHand = join(home, `${name}.rs`);
  let hand = "";
  if (existsSync(byHand)) {
    const other = join(folder, `${name}-a-mano.exe`);
    compile(other, byHand);
    hand = String(best(() => { execFileSync(other); }));
  }
  const [js, nativo] = [best(() => { program!.run(nodeHost(() => {}, () => {})); }), best(() => { execFileSync(exe); })];
  now[name] = { js, nativo };
  console.log(`${name.padEnd(12)}${String(js).padStart(12)}${String(nativo).padStart(12)}${hand.padStart(14)}${compared(js, before[name]?.js)}${compared(nativo, before[name]?.nativo)}`);
}
rmSync(folder, { recursive: true });
if (process.argv.includes("--guardar")) writeFileSync(saved, `${JSON.stringify({ ...all, [machine]: now }, null, 2)}\n`);
else if (slower) {
  console.log(`\n${slower} mediciones empeoraron más de un 20%. Repetí antes de creerlo.`);
  process.exitCode = 1;
}
