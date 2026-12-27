import type { Given } from "./compiler/compiler.js";
import { NovaError, render, type Diagnostic } from "./diagnostics.js";
import { build } from "./index.js";
import type { ReadFile } from "./modules.js";
import { memoryFiles } from "./runtime/memory.js";
import { randomFrom } from "./runtime/random.js";
import { FileProblem, type Host } from "./runtime/runtime.js";
import { momentOf } from "./types.js";

export interface TestReport {
  file: string;
  results: { name: string; problem?: Diagnostic }[];
  /** Errores que no dejan ejecutar el programa. */
  diagnostics: Diagnostic[];
  sources: Map<string, string>;
}

/**
 * Donde se ejecuta cada prueba: nada de lo que haga el programa llega afuera. Empieza con lo que la prueba dice.
 * Lo demás es igual en cualquier computadora: el azar repite la misma serie, y no hay huso horario.
 */
export function testHost(scrypt?: Host["scrypt"], { respuestas, argumentos = [], archivos, entorno = {}, internet = {}, momento }: Given = {}): Host {
  const files = memoryFiles(archivos);
  const start = momento === undefined ? undefined : momentOf(momento);
  let waited = 0;
  const shown: string[] = [];
  let next = 0;
  return {
    testing: true, files, temporary: files.temporary, args: argumentos, scrypt,
    env: name => Object.hasOwn(entorno, name) ? entorno[name] : undefined,
    print(line) { shown.push(line); },
    ask: respuestas && (question => {
      const answer = respuestas[next++];
      if (answer !== undefined) shown.push(`${question} ${answer}`);
      return answer;
    }),
    screen: () => shown.join("\n"),
    now: () => (start ?? Date.now()) + waited,
    random: randomFrom(1),
    wait(milliseconds) { waited += milliseconds; },
    exit() {}, serve() {},
    curl(config) {
      const address = JSON.parse(config.match(/^url = (".*")$/m)![1]) as string;
      const content = [address, address.split("?")[0]].find(a => Object.hasOwn(internet, a));
      if (content === undefined) return { problem: "7" }; // no se pudo conectar
      const [, head, body] = internet[content].match(/^(HTTP\/[^]*?)(?:\n\n([^]*))?$/) ?? ["", "HTTP/1.1 200 OK", internet[content]];
      return { out: `${head.split("\n").join("\r\n")}\r\n\r\n${body ?? ""}` };
    }
  };
}

/** Ejecuta las pruebas de un archivo. "host" da un entorno nuevo para cada una. */
export function runTests(source: string, file: string, read?: ReadFile, host: (given: Given) => Host = given => testHost(undefined, given)): TestReport {
  const { program, diagnostics, sources } = build(source, file, read, { tests: true });
  const results = program?.tests.map(({ name, given, location }, i) => {
    try {
      program.test(i, host(given));
      return { name };
    } catch (error) {
      if (error instanceof FileProblem) return { name, problem: { code: "N209", message: `la prueba no puede empezar con el archivo ${JSON.stringify(error.path)}`, location, help: "revisá la ubicación, y que ninguna de sus carpetas sea también un archivo" } };
      if (!(error instanceof NovaError)) throw error;
      return { name, problem: error.diagnostic };
    }
  });
  return { file, results: results ?? [], diagnostics, sources };
}

/** Un error como lo muestra la terminal. */
export const showProblem = (d: Diagnostic, sources: Map<string, string>): string => `${render(d, sources)}\nMás detalle: eternova explicar ${d.code}`;

/** Las pruebas de un archivo, y abajo los errores de las que salieron mal. */
export function showTests({ file, results, diagnostics, sources }: TestReport): string {
  const list = results.map(r => `  ${r.problem ? "✗" : "✓"} ${r.name}`);
  // Si el programa mismo no anda, todas dan el mismo error: alcanza con verlo una vez.
  const problems = new Set([...diagnostics, ...results.flatMap(r => r.problem ?? [])].map(d => showProblem(d, sources)));
  return [[file, ...list].join("\n"), ...problems].join("\n\n");
}

/** "4 pruebas: 2 bien, 2 mal" */
export function summary(reports: TestReport[]): string {
  const all = reports.flatMap(r => r.results);
  const wrong = all.filter(r => r.problem).length;
  const broken = reports.filter(r => r.diagnostics.length).length;
  const files = broken && (broken === 1 ? "1 archivo tiene errores" : `${broken} archivos tienen errores`);
  if (!all.length) return files || "No encontré ninguna prueba.";
  const counts = [all.length > wrong && `${all.length - wrong} bien`, wrong && `${wrong} mal`].filter(Boolean).join(", ");
  return `${all.length} ${all.length === 1 ? "prueba" : "pruebas"}: ${counts}${files ? `, y ${files}` : ""}`;
}
