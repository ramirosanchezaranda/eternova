import { fold, linesOf, type Diagnostic } from "./diagnostics.js";
import type { Token } from "./lexer/lexer.js";
import { parse } from "./parser/parser.js";

/** Una línea ya acomodada, sin su indentación. */
interface Row {
  text: string;
  /** Cuántos niveles va adentro. En un comentario se sabe recién al ver la línea que sigue. */
  level: number;
  /** ¿Lleva un renglón vacío arriba? */
  gap: boolean;
  kind: "instrucción" | "definición" | "sigue" | "comentario" | "contenido";
  /** Cuánto tenía de indentación. */
  width: number;
}

/** Deja un programa parejo, sin cambiar lo que hace. Si tiene un error al leerlo, no lo toca. */
export function format(source: string, file?: string): { code: string; diagnostics: Diagnostic[] } {
  let read = parse(source, file);
  if (read.diagnostics.length) read = parse(source, file, true); // puede ser solo la indentación, y eso se arregla
  if (read.diagnostics.length) return { code: source, diagnostics: read.diagnostics };
  const code = write(arrange(read.tokens, linesOf(source)));
  // Acomodar nunca puede cambiar el programa: ante la duda, no se toca.
  if (meaning(parse(code, file).tokens) !== meaning(read.tokens)) throw new Error(`al acomodar ${file ?? "el programa"} cambiaba lo que hace, así que quedó como estaba`);
  return { code: /\r\n/.test(source) ? code.replace(/\n/g, "\r\n") : code, diagnostics: [] };
}

/** Lo que dice el programa, sin mirar cómo está escrito. */
const meaning = (tokens: Token[]): string => JSON.stringify(tokens.map(t =>
  [t.kind, t.kind === "HTML" ? "" : t.kind === "WORD" ? fold(t.value) : t.value, t.parts?.map(p => typeof p === "string" ? p : [p.source, p.place])]));

const isSign = (token: Token | undefined, signs: string): boolean => token?.kind === "PUNCT" && signs.includes(token.value);

function arrange(tokens: Token[], lines: string[]): Row[] {
  // Las palabras y signos de cada línea, y a qué nivel está cada una que empieza una instrucción.
  const found = new Map<number, Token[]>();
  const starts = new Map<number, number>();
  let [depth, fresh] = [0, true];
  for (const token of tokens) {
    if (token.kind === "INDENT") depth++;
    else if (token.kind === "DEDENT") depth--;
    else if (token.kind === "LINE") fresh = true;
    else if (token.kind !== "EOF") {
      const { line } = token.location;
      if (fresh) starts.set(line, depth);
      fresh = false;
      const same = found.get(line);
      if (same) same.push(token);
      else found.set(line, [token]);
    }
  }

  const rows: Row[] = [];
  const open: number[] = []; // a qué nivel está la línea que abrió cada signo sin cerrar
  let margins: number[] = []; // cuánto tenía de indentación cada nivel abierto
  let here = 0; // el nivel de la última instrucción
  let gap = false;
  let waiting: Row[] = [];
  /** Un comentario va con la línea que sigue, salvo que esté más adentro: entonces cierra el bloque de arriba. */
  const settle = (level: number, width: number): void => {
    for (const c of waiting) c.level = level > here || c.width <= width ? level : Math.max(level, margins.findLastIndex(m => m <= c.width));
    waiting = [];
  };

  for (let n = 1; n <= lines.length; n++) {
    const text = lines[n - 1];
    const all = found.get(n);
    const width = text.length - text.trimStart().length;
    if (!text.trim()) {
      gap = true;
      continue;
    }
    if (!all) {
      const row: Row = { text: comment(text), level: open.length ? open.at(-1)! + 1 : 0, gap, kind: "comentario", width };
      rows.push(row);
      if (!open.length) waiting.push(row);
      gap = false;
      continue;
    }

    const start = starts.get(n);
    const closing = all.findIndex(t => !isSign(t, ")]}"));
    const closed = closing < 0 ? all.length : closing;
    const level = start ?? (closed ? open[open.length - closed] : (open.length ? open.at(-1)! : here) + 1 + (open.length && isSign(all[0], ".") ? 1 : 0));
    settle(level, width);
    if (start !== undefined) {
      here = start;
      margins = [...margins.slice(0, start), width];
    }
    for (const token of all) {
      if (isSign(token, "([{")) open.push(level);
      else if (isSign(token, ")]}")) open.pop();
    }

    const last = all.at(-1)!;
    const rest = text.slice(last.location.endColumn - 1).replace(last.block ? /^\s*:/ : "", "").trim();
    rows.push({ text: join(all) + (rest && `  ${comment(rest)}`), level, gap, kind: start === undefined ? "sigue" : start === 0 && defines(all) ? "definición" : "instrucción", width });
    gap = false;
    if (last.block) {
      for (; n < last.block.last; n++) rows.push({ text: lines[n].slice(last.block.margin), level: level + 1, gap: false, kind: "contenido", width });
    }
  }
  settle(0, 0);
  return rows;
}

const defines = ([first, second]: Token[]): boolean => first.kind === "WORD" && second !== undefined
  && (["accion", "estructura", "atender"].includes(fold(first.value)) || (first.value === "opciones" && second.kind === "WORD") || (first.value === "prueba" && second.kind === "STRING"));

/** #nota → # nota. Lo que empieza con otro signo, como "#!" o "##", queda como está. */
const comment = (text: string): string => text.trim().replace(/^#(?=[^\s#!])/, "# ");

function join(tokens: Token[]): string {
  return tokens.map((token, i) => (i && !together(tokens[i - 1], token) ? " " : "") + spell(token, tokens[i - 1], tokens[i + 1])).join("");
}

/** ¿Van pegados? */
function together(a: Token, b: Token): boolean {
  if (isSign(a, "([{") || isSign(b, ")]},:") || isSign(a, ".") || isSign(b, ".")) return true;
  return (isSign(a, "-") && !!a.starts) || (isSign(b, "([") && !b.starts);
}

/** Las palabras del lenguaje van con su tilde. Después de un punto o antes de dos puntos, es el nombre de un campo. */
function spell(token: Token, before?: Token, after?: Token): string {
  if (token.block) return `${token.value}:`;
  if (token.kind === "HTML") return `html ${token.value.slice(token.value.indexOf('"'))}`;
  if (token.kind !== "WORD" || isSign(before, ".") || !after || isSign(after, ":")) return token.value;
  return { accion: "acción", segun: "según" }[token.value] ?? token.value;
}

function write(rows: Row[]): string {
  // Cada definición lleva un renglón vacío arriba y otro abajo. El comentario que tiene pegado va con ella.
  let after = false;
  rows.forEach((row, i) => {
    if (row.kind === "sigue" || row.kind === "contenido" || row.level > 0) return;
    if (after) row.gap = true;
    after = row.kind === "definición";
    if (!after) return;
    let first = i;
    while (!rows[first].gap && rows[first - 1]?.kind === "comentario" && rows[first - 1].level === 0) first--;
    rows[first].gap = true;
  });
  return rows.map(({ text, level, gap }, i) => `${gap && i ? "\n" : ""}${text && "  ".repeat(level) + text}\n`).join("");
}
