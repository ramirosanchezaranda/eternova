/**
 * Cuánto falta para eterNova 1.0: prueba los ejemplos de docs/especificacion.md.
 *   npm run progreso                    todas las secciones, con JavaScript
 *   npm run progreso -- 1.4             una sección, y muestra qué dio cada ejemplo que no anda
 *   npm run progreso -- 1.4 --nativo    lo mismo con el ejecutable nativo (necesita Rust)
 */
import { availableParallelism } from "node:os";
import { hasRust, sections, tryExample, tryNative, type Outcome } from "./especificacion.js";
import type { Example } from "./ayuda.js";

const args = process.argv.slice(2);
const native = args.includes("--nativo");
const only = args.find(a => !a.startsWith("--"));
if (native && !hasRust()) {
  console.error("Para probar el nativo hace falta Rust: https://rustup.rs");
  process.exit(2);
}

// Las herramientas usan siempre el motor de JavaScript.
const chosen = sections().filter(s => !only || s.id === only || s.id.startsWith(`${only}.`))
  .map(s => native ? { ...s, examples: s.examples.filter(e => !e.tool) } : s).filter(s => !native || s.examples.length);
if (!chosen.length) {
  console.error(`No hay ninguna sección "${only}".`);
  process.exit(2);
}

const results = new Map<Example, Outcome>();
const queue = chosen.flatMap(s => s.examples);
if (native) {
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    for (let e = queue.shift(); e; e = queue.shift()) results.set(e, await tryNative(e));
  }));
} else for (const e of queue) results.set(e, tryExample(e));

let [broken, pending, finished] = [0, 0, 0]; // las secciones sin ejemplos cuentan como uno, y están hechas cuando dicen "✓ Hecho"
for (const { id, title, done, examples } of chosen) {
  if (!examples.length) {
    if (done) finished++; else pending++;
    console.log(`${done ? "✓" : "·"} ${id.padEnd(5)} ${title.padEnd(42)} ${done ? "hecha" : "sin ejemplos: se marca a mano"}`);
    continue;
  }
  // Mientras la sección esté por hacer, un ejemplo que tiene que dar error no prueba nada: puede darlo porque la función no existe.
  if (!done && !examples.some(e => !e.error && results.get(e)!.ok)) for (const e of examples) if (e.error) results.get(e)!.ok = false;
  const good = examples.filter(e => results.get(e)!.ok).length;
  if (done && good < examples.length) broken++;
  console.log(`${good === examples.length ? "✓" : good ? "~" : "·"} ${id.padEnd(5)} ${title.padEnd(42)} ${good}/${examples.length}${done && good < examples.length ? "  ← estaba hecha y se rompió" : ""}`);
  if (!only) continue;
  for (const e of examples) {
    const { ok, wanted, got } = results.get(e)!;
    if (!ok) console.log(`\n  línea ${e.line} de docs/especificacion.md\n  se esperaba:\n${indent(wanted)}\n  dio:\n${indent(got)}\n`);
  }
}
const [good, all] = [[...results.values()].filter(r => r.ok).length + finished, results.size + pending + finished];
console.log(`\neterNova 1.0${native ? " (nativo)" : ""}: ${Math.floor(good / all * 100)}% — ${good} de ${all}`);
process.exitCode = broken ? 1 : 0;

function indent(text: string): string {
  return (text || "(nada)").split("\n").map(l => `    ${l}`).join("\n");
}
