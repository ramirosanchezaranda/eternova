export interface SourceLocation {
  file: string;
  line: number;
  column: number;
  endLine: number;
  endColumn: number; // exclusivo
}

export interface Diagnostic {
  code: string;
  message: string;
  location: SourceLocation;
  help?: string;
  /** No es un error: el programa anda, pero seguro no era la idea. */
  warning?: boolean;
}

/** Error que corta el análisis de una instrucción o la ejecución. */
export class NovaError extends Error {
  constructor(readonly diagnostic: Diagnostic) {
    super(diagnostic.message);
  }
}

export function fail(code: string, message: string, location: SourceLocation, help?: string): never {
  throw new NovaError({ code, message, location, help });
}

/** Código de cada archivo del programa. Con un solo archivo alcanza su texto. */
export type Sources = string | Map<string, string>;

/** Separa en líneas. NFC: una "ó" escrita como "o" + tilde suelta (pasa en macOS) debe valer igual. */
export function linesOf(source: string): string[] {
  return source.normalize("NFC").replace(/^\uFEFF/, "").split(/\r\n?|\n/);
}

/** Muestra el error en español, con la línea de código señalada. */
export function render(d: Diagnostic, source: Sources): string {
  const { place, excerpt } = pointAt(d.location, source);
  const out = [`${d.warning ? "Aviso" : "Error"} ${d.code}${place}`, "", excerpt, "", `Problema: ${d.message}`];
  if (d.help) out.push(`Solución: ${d.help}`);
  return out.join("\n");
}

/** Dónde está el error, en palabras y con la línea señalada. */
export function pointAt({ file, line, column, endLine, endColumn }: SourceLocation, source: Sources): { place: string; excerpt: string } {
  const text = linesOf(typeof source === "string" ? source : source.get(file) ?? "")[line - 1] ?? "";
  if (endLine > line) endColumn = text.trimEnd().length + 1; // sigue abajo: se señala la primera línea
  const pad = " ".repeat(String(line).length);
  // Los tabuladores se conservan para que las marcas queden alineadas.
  const lead = text.slice(0, column - 1).replace(/[^\t]/g, " ");
  const marks = "^".repeat(Math.max(1, endColumn - column));
  return {
    place: ` en ${file}, línea ${line}, columna ${column}`,
    excerpt: `  ${line} | ${text}\n  ${pad} | ${lead}${marks}`
  };
}

/** Quita tildes: "acción" y "accion" son la misma palabra del lenguaje. */
export function fold(word: string): string {
  return word.normalize("NFD").replace(/\p{M}/gu, "");
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** Busca el nombre más parecido, para decir "¿quisiste decir...?". */
export function suggest(name: string, candidates: Iterable<string>): string | undefined {
  const key = fold(name).toLowerCase();
  let best: string | undefined;
  let bestDistance = key.length <= 3 ? 2 : 3;
  for (const candidate of candidates) {
    const d = distance(key, fold(candidate).toLowerCase());
    if (d < bestDistance) { best = candidate; bestDistance = d; }
  }
  return best && `¿Quisiste decir "${best}"?`;
}
