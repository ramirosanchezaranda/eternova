import { check } from "./checker/checker.js";
import { compile, type NovaFunction, type Program } from "./compiler/compiler.js";
import { NovaError, type Diagnostic } from "./diagnostics.js";
import { loadModules, tooNested, type Loaded, type Module, type ReadFile } from "./modules.js";
import { toRust } from "./native/native.js";
import { parse } from "./parser/parser.js";
import { answer } from "./natural.js";
import type { Host } from "./runtime/runtime.js";
import { warnings } from "./warnings.js";

export { NovaError, render, type Diagnostic, type Sources } from "./diagnostics.js";
export { explain } from "./explain.js";
export { format } from "./format.js";
export { guide } from "./guide.js";
export { memoryFiles } from "./runtime/memory.js";
export { NovaFailure } from "./runtime/runtime.js";
export { runTests, showProblem, showTests, summary, testHost, type TestReport } from "./testing.js";
export type { ReadFile } from "./modules.js";
export type { Files, Host, Reply, Request, Server } from "./runtime/runtime.js";

interface Built { diagnostics: Diagnostic[]; sources: Map<string, string> }

/** Lee, revisa y, si está todo bien, traduce con "translate". */
function prepare<T>(source: string, file: string | undefined, read: ReadFile | undefined, translate: (loaded: Loaded & { main: Module }) => T): Built & { result?: T } {
  const { diagnostics, ...built } = attempt(source, file, read, translate);
  return { ...built, diagnostics: diagnostics.map(d => answer(d, built.sources.get(d.location.file))) };
}

function attempt<T>(source: string, file = "<memoria>", read: ReadFile | undefined, translate: (loaded: Loaded & { main: Module }) => T): Built & { result?: T } {
  const loaded = loadModules(source, file, read);
  const { modules, main, sources } = loaded;
  if (!main || loaded.diagnostics.length) return { sources, diagnostics: loaded.diagnostics };
  try {
    const diagnostics = check(modules, main);
    return diagnostics.length ? { sources, diagnostics } : { sources, diagnostics, result: translate({ ...loaded, main }) };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return { sources, diagnostics: [tooNested(sources)] };
  }
}

/**
 * Analiza, revisa y compila sin ejecutar. "read" busca los archivos que el programa
 * nombra con "usar"; "sources" trae el código de todos, para mostrar los errores.
 * Con "tests", el programa también trae sus pruebas.
 */
export function build(source: string, file?: string, read?: ReadFile, options?: { tests?: boolean }): Built & { program?: Program } {
  const { result, ...built } = prepare(source, file, read, ({ modules, main }) => compile(modules, main, options));
  return { ...built, program: result };
}

/** Los errores de un programa o, si no tiene, los avisos. */
export function review(source: string, file?: string, read?: ReadFile): Built {
  const { program, ...built } = build(source, file, read);
  // Revisar completa y cambia el árbol: los avisos necesitan el programa tal como se escribió.
  return { ...built, diagnostics: program ? warnings(parse(source, file).ast!).map(d => answer(d, source)) : built.diagnostics };
}

/** Analiza, revisa y traduce a Rust, para compilar a código nativo. */
export function buildNative(source: string, file?: string, read?: ReadFile): Built & { rust?: string } {
  const { result, ...built } = prepare(source, file, read, ({ modules, sources }) => toRust(modules, sources));
  return { ...built, rust: result };
}

/** Compila y ejecuta. No depende de Node: sirve también en el navegador. */
export function execute(source: string, host: Host, file?: string, read?: ReadFile): Diagnostic[] {
  return load(source, host, file, read).diagnostics;
}

/**
 * Carga un programa y devuelve sus acciones como funciones de JavaScript:
 *   const { actions } = load(código);  actions.sumar(2, 3)
 * Las estructuras entran y salen como objetos comunes. Un error del programa lanza NovaError;
 * una falla ("o falla") lanza NovaFailure; "nada" es null y los diccionarios son Map.
 */
export function load(source: string, host: Host = { print: () => {} }, file?: string, read?: ReadFile): { actions?: Record<string, NovaFunction>; diagnostics: Diagnostic[] } {
  const { program, diagnostics } = build(source, file, read);
  if (!program) return { diagnostics };
  try {
    return { actions: program.run(host), diagnostics: [] };
  } catch (error) {
    if (error instanceof NovaError) return { diagnostics: [error.diagnostic] };
    throw error;
  }
}
