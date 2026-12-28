/**
 * Rompe programas a propósito, sacando, repitiendo y mezclando pedazos de los ejemplos del manual y la especificación.
 * Un programa mal escrito tiene que dar un error explicado: nunca un error interno, ni uno que señale un lugar que no existe.
 *   npm run romper               20 segundos
 *   npm run romper -- 7 300      semilla 7, durante 300 segundos
 */
import { readFileSync } from "node:fs";
import { build, buildNative, format, review } from "../src/index.js";
import { examples, from } from "./ayuda.js";

const read = (file: string) => readFileSync(new URL(`../docs/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const all = ["especificacion.md", "manual.md", "aprender.md"].flatMap(file => examples(read(file)));
const pieces = (source: string): string[] => source.match(/"(?:\\.|[^"\\])*"|[\p{L}_][\p{L}\p{Nd}_]*|\d+(?:\.\d+)?|\n *|\s+|[^]/gu) ?? [];

let state = Number(process.argv[2] ?? Date.now() % 100_000) || 1;
console.log(`Semilla ${state}`);
const below = (n: number) => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return n ? state % n : 0; };

/** Al pasar de una forma a la otra, un programa que se lee bien tiene que decir lo mismo: si no, format da un error. */
const natural = (...[code, file]: Parameters<typeof build>) => format(code, file, "natural");
const short = (...[code, file]: Parameters<typeof build>) => format(code, file, "corta");

const seen = new Set<string>();
function note(problem: string, source: string): void {
  if (seen.has(problem)) return;
  seen.add(problem);
  console.log(`✗ ${problem}\n${source}\n---`);
}

const until = Date.now() + Number(process.argv[3] ?? 20) * 1000;
let tried = 0;
while (Date.now() < until) {
  const { source: original, files } = all[below(all.length)];
  const parts = pieces(original);
  const other = pieces(all[below(all.length)].source);
  for (let changes = 1 + below(3); changes > 0; changes--) {
    const [i, j] = [below(parts.length), below(parts.length)];
    const change = below(5);
    if (change === 0) parts.splice(i, 1 + below(6));
    else if (change === 1) parts.splice(i, 0, parts[j] ?? "");
    else if (change === 2) [parts[i], parts[j]] = [parts[j] ?? "", parts[i] ?? ""];
    else if (change === 3) parts[i] = other[below(other.length)] ?? "";
    else { const at = below(other.length); parts.splice(i, 0, ...other.slice(at, at + 1 + below(8))); }
  }
  const source = parts.join("");
  tried++;
  for (const translate of [build, buildNative, (...[code, file]: Parameters<typeof build>) => format(code, file), review, natural, short]) {
    try {
      for (const { code, message, location: l } of translate(source, "principal.nova", from(files), { tests: true }).diagnostics) {
        const exists = l.line >= 1 && l.column >= 1 && (l.endLine > l.line || l.endColumn > l.column);
        if (!exists) note(`${code} señala un lugar que no existe: ${message.replace(/"[^"]*"/g, '"…"')}`, source);
      }
    } catch (error) {
      note(`error interno: ${(error as Error).stack?.split("\n").slice(0, 2).join(" ").slice(0, 200)}`, source);
    }
  }
}
console.log(`${tried} programas rotos, ${seen.size} problemas`);
process.exitCode = seen.size ? 1 : 0;
