import { NovaError, render, type Diagnostic } from "./diagnostics.js";
import { build } from "./index.js";
import type { ReadFile } from "./modules.js";
import { memoryFiles } from "./runtime/memory.js";
import type { Host } from "./runtime/runtime.js";

export interface TestReport {
  file: string;
  results: { name: string; problem?: Diagnostic }[];
  /** Errores que no dejan ejecutar el programa. */
  diagnostics: Diagnostic[];
  sources: Map<string, string>;
}

/** Donde se ejecuta cada prueba: nada de lo que haga el programa llega afuera. */
export function testHost(scrypt?: Host["scrypt"]): Host {
  const files = memoryFiles();
  return {
    testing: true, files, temporary: files.temporary, args: [], scrypt,
    print() {}, wait() {}, exit() {}, serve() {},
    curl: () => ({ problem: "7" }) // no se pudo conectar
  };
}

/** Ejecuta las pruebas de un archivo. "host" da un entorno nuevo para cada una. */
export function runTests(source: string, file: string, read?: ReadFile, host: () => Host = testHost): TestReport {
  const { program, diagnostics, sources } = build(source, file, read, { tests: true });
  const results = program?.tests.map(({ name }, i) => {
    try {
      program.test(i, host());
      return { name };
    } catch (error) {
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
