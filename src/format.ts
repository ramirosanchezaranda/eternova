import { fold, linesOf, type Diagnostic } from "./diagnostics.js";
import type { UseNode } from "./ast/nodes.js";
import type { Token } from "./lexer/lexer.js";
import { eachLine, isNaturalVerb, isWord, rewrite, toNatural, undotted } from "./natural.js";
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

/**
 * Deja un programa parejo, sin cambiar lo que hace. Si tiene un error al leerlo, no lo toca.
 * Con "style", además pasa sus instrucciones a la forma natural o a la corta.
 */
export function format(source: string, file?: string, style?: "natural" | "corta"): { code: string; diagnostics: Diagnostic[] } {
  let read = parse(source, file);
  if (read.diagnostics.length) read = parse(source, file, true); // puede ser solo la indentación, y eso se arregla
  if (read.diagnostics.length) return { code: source, diagnostics: read.diagnostics };
  if (style) {
    source = format(source, file).code; // una frase no puede pasar una indentación dudosa
    read = parse(source, file);
    const other = style === "corta" ? bring(rewrite(source, read.short!.changes), read.ast!) : rewrite(source, toNatural(source, read.tokens));
    const again = parse(other, file);
    if (again.diagnostics.length || short(again) !== short(read)) throw new Error(`al pasar ${file ?? "el programa"} a la forma ${style} cambiaba lo que hace, así que quedó como estaba`);
    return format(other, file);
  }
  const code = write(arrange(read.tokens, linesOf(source)));
  // Acomodar nunca puede cambiar el programa: ante la duda, no se toca.
  if (meaning(parse(code, file).tokens) !== meaning(read.tokens)) throw new Error(`al acomodar ${file ?? "el programa"} cambiaba lo que hace, así que quedó como estaba`);
  return { code: /\r\n/.test(source) ? code.replace(/\n/g, "\r\n") : code, diagnostics: [] };
}

/** Lo que dice el programa, sin mirar cómo está escrito. */
const meaning = (tokens: Token[]): string => JSON.stringify(tokens.map(t =>
  [t.kind, t.kind === "HTML" ? "" : t.kind === "WORD" ? fold(t.value) : t.value, t.parts?.map(p => typeof p === "string" ? p : [p.source, p.place])]));

/** Las frases traen solas lo que usan de la biblioteca; en la forma corta va escrito. */
function bring(source: string, { uses }: { uses: UseNode[] }): string {
  const { ast, tokens } = parse(source);
  const known = new Set(ast?.uses.flatMap(u => u.names.map(n => fold(n.name))));
  const missing = uses.filter(u => u.names.length === 1 && !known.has(fold(u.names[0].name)));
  if (!missing.length) return source;
  const lines = source.split("\n");
  const paths = [...new Set(missing.map(u => u.path))];
  // Van con los otros "usar", o antes de la primera instrucción.
  const last = tokens.filter((t, i) => isWord(t, "usar") && (i === 0 || tokens[i - 1].kind === "LINE")).at(-1);
  const at = last ? last.location.line : tokens[0].location.line - 1;
  lines.splice(at, 0, ...paths.map(path => `usar ${missing.filter(u => u.path === path).map(u => u.names[0].name).join(", ")} de "${path}"`), ...(last ? [] : [""]));
  return lines.join("\n");
}

/** Lo que hace el programa, esté en la forma que esté. Lo que se trae de la biblioteca se mira aparte: las frases lo traen solas. */
const short = ({ short }: ReturnType<typeof parse>): string => {
  const lines: string[] = [];
  eachLine(short!.tokens, [], line => {
    if (!isWord(line[0], "usar")) lines.push(meaning((isWord(line[0], "fijo") && isSign(line[2], "=") ? [...line.slice(0, 3), ...undotted(line.slice(3))] : line).filter((t, i) => !(isSign(t, ",") && isSign(line[i + 1], ")]}")))));
    return line;
  });
  return lines.join("\n");
};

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

const defines = ([first, second, third]: Token[]): boolean => first.kind === "WORD" && second !== undefined
  && ((isNaturalVerb(first.value) && ["funcion", "accion", "estructura", "tipo", "prueba"].includes(fold(third?.value ?? ""))) || (isWord(first, "cuando") && isWord(second, "alguien")) || ["accion", "funcion", "estructura", "atender"].includes(fold(first.value)) || (first.value === "opciones" && second.kind === "WORD") || (first.value === "prueba" && second.kind === "STRING"));

/** #nota → # nota. Lo que empieza con otro signo, como "#!" o "##", queda como está. */
const comment = (text: string): string => text.trim().replace(/^#(?=[^\s#!])/, "# ");

function join(tokens: Token[]): string {
  return tokens.map((token, i) => (i && (!together(tokens[i - 1], token) || isTyped(tokens, i)) ? " " : "") + spell(token, tokens[i - 1], tokens[i + 1])).join("");
}

/** En "un nombre (texto)", el tipo va separado. */
const isTyped = (tokens: Token[], i: number): boolean => isSign(tokens[i], "(") && tokens[i - 1].kind === "WORD" && isWord(tokens[i - 2], "un", "una", "unos", "unas", "dato", "fijo");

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
