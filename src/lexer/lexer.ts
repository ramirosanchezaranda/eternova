import type { Place } from "../ast/nodes.js";
import { fold, linesOf, type Diagnostic, type SourceLocation } from "../diagnostics.js";
import { foreign, foreignSign, isForeignInstruction } from "../foreign.js";
import { isNaturalVerb } from "../natural.js";
import { HtmlScanner, type Problem } from "./html.js";

export type TokenKind = "LINE" | "INDENT" | "DEDENT" | "STRING" | "HTML" | "NUMBER" | "WORD" | "PUNCT" | "EOF";

/** Código entre llaves, con su posición de origen. En el html, además, el lugar donde cae. */
export interface CodePart { source: string; line: number; column: number; place?: Place }
export type StringPart = string | CodePart;

export interface Token {
  kind: TokenKind;
  value: string;
  location: SourceLocation;
  parts?: StringPart[];
  /** Solo en "html:" y "texto:": en qué línea termina el bloque, y cuántas letras de cada línea son margen. */
  block?: { last: number; margin: number };
  /** Un "-", "(" o "[" que empieza un valor, en vez de seguir a otro. Lo anota el parser, para dar formato. */
  starts?: boolean;
}

export interface LexResult {
  tokens: Token[];
  diagnostics: Diagnostic[];
}

type Report = (code: string, message: string, line: number, from: number, to: number, help?: string) => void;

const PUNCT = ["==", "!=", ">=", "<=", ">", "<", "=", "+", "-", "*", "/", "%", ":", ",", ".", "(", ")", "[", "]", "{", "}"];
/** Comillas de otros lenguajes, y la que las cierra. */
const QUOTES: Record<string, string> = { "'": "'", "`": "`", "“": "”" };
const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", '"': '"', "\\": "\\", "{": "{", "}": "}" };

/**
 * Separa un programa en tokens. Con "free", cada bloque puede tener cualquier indentación, con espacios
 * o tabuladores, mientras sus líneas coincidan: es para acomodar un programa desparejo.
 */
export function lex(source: string, file = "<memoria>", free = false): LexResult {
  const tokens: Token[] = [];
  const diagnostics: Diagnostic[] = [];
  const lines = linesOf(source);
  const indents = [0];
  const margins = [""]; // lo que hay escrito al comienzo de cada nivel
  const report: Report = (code, message, line, from, to, help) =>
    diagnostics.push({ code, message, help, location: at(file, line, from + 1, to + 1) });

  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n];
    if (/^\s*(#.*)?$/.test(raw)) continue;
    const leading = raw.match(/^\s*/)![0];
    const width = leading.length;

    if (leading.includes("\t") && !free) {
      report("N101", "no se permiten tabuladores para indentar", n + 1, 0, width, "usá dos espacios por nivel");
      continue;
    }
    const current = indents[indents.length - 1];
    if (width > current) {
      if (width !== current + 2 && !free) {
        report("N101", "cada bloque se indenta con dos espacios más que el anterior", n + 1, 0, width);
        continue;
      }
      indents.push(width);
      margins.push(leading);
      tokens.push({ kind: "INDENT", value: "", location: at(file, n + 1, 1, width + 1) });
    }
    while (width < indents[indents.length - 1]) {
      indents.pop();
      margins.pop();
      tokens.push({ kind: "DEDENT", value: "", location: at(file, n + 1, width + 1, width + 2) });
    }
    if (leading !== margins.at(-1)) {
      report("N101", "la indentación no coincide con ningún bloque abierto", n + 1, 0, width);
      continue;
    }
    const before = diagnostics.length;
    const line = lexLine(raw, file, n + 1, width, 0);
    diagnostics.push(...line.diagnostics);

    // Con un signo abierto, la instrucción sigue en las líneas de abajo.
    const first = n;
    const open: Token[] = [];
    track(line.tokens, open);
    const block = blockKind(line.tokens) !== undefined;
    for (;;) {
      let next = n + 1;
      while (next < lines.length && /^\s*(#.*)?$/.test(lines[next])) next++;
      const inner = lines[next]?.match(/^\s*/)![0].length ?? -1;
      // Una línea que empieza con punto sigue a la anterior:  personas  .filtrar(...)
      if (!open.length && (block || inner <= width || lines[next][inner] !== ".")) break;
      if (inner < width || (inner === width && !/^\s*[)\]}]/.test(lines[next]))) {
        const { value, location } = open.at(-1)!;
        // Si ya hay un error en esta instrucción, quizás el signo estaba en lo que no se pudo leer.
        if (diagnostics.length === before) diagnostics.push({ code: "N201", message: `falta cerrar "${value}"`, location, help: "las líneas que siguen a un signo abierto van más adentro, hasta cerrarlo" });
        break;
      }
      const more = lexLine(lines[next], file, next + 1, inner, 0);
      diagnostics.push(...more.diagnostics);
      track(more.tokens, open);
      line.tokens.push(...more.tokens);
      n = next;
    }
    const end = at(file, n + 1, lines[n].length + 1, lines[n].length + 2);

    const kind = n === first ? blockKind(line.tokens) : undefined;
    if (kind) {
      const [word] = line.tokens.splice(-2);
      const last = blockEnd(lines, n + 1, free ? width + 1 : width + 2);
      const inside = lines.slice(n + 1, last + 1).filter(l => l.trim());
      const margin = free ? Math.min(...inside.map(l => l.match(/^\s*/)![0].length)) : width + 2;
      if (last === n) report("N201", `falta el contenido después de "${word.value}:"`, n + 1, word.location.column - 1, raw.length, "escribilo debajo, con dos espacios más");
      const template = new Template(report, kind === "HTML");
      for (let i = n + 1; i <= last; i++) {
        if (i > n + 1) template.literal("\n", i + 1, margin);
        template.read(lines[i].slice(margin), 0, i + 1, margin, false);
      }
      line.tokens.push({ kind, value: word.value, block: { last: last + 1, margin }, parts: template.finish(last + 1, 0, lines[last].length), location: word.location });
      n = last;
    }
    tokens.push(...line.tokens, { kind: "LINE", value: "", location: end });
  }

  const end = at(file, lines.length, 1, 2);
  for (; indents.length > 1; indents.pop()) tokens.push({ kind: "DEDENT", value: "", location: end });
  tokens.push({ kind: "EOF", value: "", location: end });
  // Un texto escrito en dos líneas abre en una y cierra en otra: es un solo error.
  let open = false;
  return { tokens, diagnostics: diagnostics.filter(d => d.message !== UNCLOSED || (open = !open)) };
}

/** Anota los signos que quedan abiertos al final de una línea. */
function track(tokens: Token[], open: Token[]): void {
  for (const token of tokens) {
    if (token.kind !== "PUNCT") continue;
    if ("([{".includes(token.value)) open.push(token);
    else if (")]}".includes(token.value)) open.pop();
  }
}

/** "fijo pie = html:" y "devolver texto:" abren un bloque que se lee tal cual, sin comillas. */
function blockKind(tokens: Token[]): "HTML" | "STRING" | undefined {
  const [word, colon] = tokens.slice(-2);
  if (tokens.length < 3 || colon.value !== ":" || word.kind !== "WORD") return undefined;
  const natural = isNaturalVerb(tokens[0].value) && !["funcion", "accion"].includes(fold(tokens[2].value)); // "... y devuelve un texto:"
  if (!natural && !["dato", "fijo", "cambiar", "devolver", "mostrar", "comprobar"].includes(fold(tokens[0].value))) return undefined;
  if (natural && fold(word.value) === "pagina" && fold(tokens.at(-3)!.value) === "la") return "HTML"; // respondamos con la página:
  return word.value === "html" ? "HTML" : word.value === "texto" ? "STRING" : undefined;
}

/** Última línea del bloque: todo lo que esté más adentro, y los renglones vacíos del medio. */
function blockEnd(lines: string[], first: number, base: number): number {
  let last = first - 1;
  for (let i = first; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    if (lines[i].match(/^\s*/)![0].length < base) break;
    last = i;
  }
  return last;
}

/** Arma las partes de un texto: lo literal y el código entre llaves. */
class Template {
  private readonly parts: StringPart[] = [];
  private text = "";
  private readonly html?: HtmlScanner;

  constructor(private readonly report: Report, html: boolean) {
    if (html) this.html = new HtmlScanner();
  }

  literal(text: string, line: number, column: number): void {
    this.text += text;
    for (const c of text) this.complain(this.html?.feed(c), line, column, column + 1);
  }

  /**
   * Lee desde i y devuelve dónde terminó: en la comilla si es un texto común ("inline"),
   * o al final de la línea si es un bloque. Devuelve -1 si no tiene sentido seguir: falta cerrar una llave, o una barra está mal.
   */
  read(raw: string, i: number, line: number, offset: number, inline: boolean): number {
    while (i < raw.length && !(inline && raw[i] === '"')) {
      // En un bloque la barra es una barra común, salvo para escribir una llave.
      if (raw[i] === "\\" && (inline || raw[i + 1] === "{" || raw[i + 1] === "}")) {
        const escaped = ESCAPES[raw[i + 1]];
        if (escaped === undefined) {
          this.report("N102", `"\\${raw[i + 1] ?? ""}" no significa nada en un texto`, line, offset + i, offset + i + 2, WRONG_BAR);
          return -1; // lo que sigue puede estar mal por esto mismo: "C:\Users\" deja sin cerrar las comillas
        }
        this.literal(escaped, line, offset + i);
        i += 2;
      } else if (raw[i] === "{" && !this.html?.literalBraces) {
        const end = closingBrace(raw, i);
        if (end < 0) {
          this.report("N102", 'falta cerrar la llave "}"', line, offset + i, offset + i + 1, 'para escribir una llave literal usá "\\{"');
          return -1;
        }
        const place = this.html?.place();
        if (typeof place === "object") this.complain(place, line, offset + i, offset + end + 1);
        if (this.text) this.parts.push(this.text);
        this.text = "";
        this.parts.push({ source: raw.slice(i + 1, end), line, column: offset + i + 1, place: typeof place === "string" ? place : undefined });
        this.html?.filled();
        i = end + 1;
      } else {
        this.literal(raw[i], line, offset + i);
        i++;
      }
    }
    return i;
  }

  finish(line: number, from: number, to: number): StringPart[] {
    this.complain(this.html?.finish(), line, from, to);
    if (this.text || !this.parts.length) this.parts.push(this.text);
    return this.parts;
  }

  private complain(problem: Problem | undefined, line: number, from: number, to: number): void {
    if (problem) this.report("N104", problem.message, line, from, to, problem.help);
  }
}

const UNCLOSED = "texto sin comillas de cierre";
const WRONG_BAR = 'para separar carpetas usá "/", también en Windows: "C:/Users/Ana"; una barra sola se escribe "\\\\"';

/** Separa en tokens una sola línea. También se usa para el código dentro de "{...}". */
export function lexLine(raw: string, file: string, line: number, start: number, offset: number): LexResult {
  const tokens: Token[] = [];
  const diagnostics: Diagnostic[] = [];
  const loc = (from: number, to: number) => at(file, line, offset + from + 1, offset + to + 1);
  const report = (code: string, message: string, from: number, to: number, help?: string) =>
    diagnostics.push({ code, message, help, location: loc(from, to) });

  let i = start;
  while (i < raw.length) {
    const rest = raw.slice(i);
    if (/^\s/.test(rest)) { i++; continue; }
    if (rest[0] === "#") break;

    if (rest[0] === '"') {
      const previous = tokens.at(-1);
      const html = previous?.kind === "WORD" && previous.value === "html"; // html "<b>{nombre}</b>"
      if (html) tokens.pop();
      const from = html ? previous.location.column - 1 - offset : i;
      const template = new Template((code, message, _, a, b, help) => report(code, message, a - offset, b - offset, help), html);
      const end = template.read(raw, i + 1, line, offset, true);
      if (end < 0) break;
      if (end >= raw.length) {
        report("N102", UNCLOSED, i, raw.length, 'cerralo con " en la misma línea; para varias líneas está el bloque "texto:"');
        break;
      }
      i = end + 1;
      tokens.push({ kind: html ? "HTML" : "STRING", value: raw.slice(from, i), parts: template.finish(line, offset + from, offset + i), location: loc(from, i) });
      continue;
    }

    const number = rest.match(/^\d+(\.\d+)?/)?.[0];
    const word = rest.match(/^[\p{L}_][\p{L}\p{Nd}_]*/u)?.[0];
    const punct = PUNCT.find(p => rest.startsWith(p));
    const value = number ?? word ?? punct;
    if (value !== undefined) {
      const kind = number !== undefined ? "NUMBER" : word !== undefined ? "WORD" : "PUNCT";
      tokens.push({ kind, value, location: loc(i, i + value.length) });
      i += value.length;
      if (kind === "NUMBER" && /^[\p{L}_]/u.test(raw.slice(i))) {
        report("N103", "un nombre no puede empezar con un número", i - value.length, i + 1);
      }
      continue;
    }
    const first = tokens[0];
    if (first?.kind === "WORD" && isForeignInstruction(first.value)) { // for (let i = 0; ...: el problema es el "for", no los ";"
      diagnostics.push({ code: "N201", message: "instrucción no reconocida", location: first.location, help: foreign(first.value) });
      return { tokens: [first], diagnostics };
    }
    const sign = foreignSign(rest) ?? [...rest][0];
    const close = QUOTES[sign] ? rest.indexOf(QUOTES[sign], 1) : -1; // 'así' es un solo error, no dos
    report("N103", `el ${sign.length > 1 ? "signo" : "carácter"} "${sign}" no se usa en eterNova`, i, i + (close > 0 ? close + 1 : sign.length), foreign(sign));
    i += close > 0 ? close + 1 : sign.length;
  }
  return { tokens, diagnostics };
}

/** Posición de la "}" que cierra, sin contar las que estén dentro de textos. */
function closingBrace(raw: string, open: number): number {
  let depth = 0;
  let inText = false;
  for (let i = open; i < raw.length; i++) {
    if (raw[i] === "\\") i++;
    else if (raw[i] === '"') inText = !inText;
    else if (!inText && raw[i] === "{") depth++;
    else if (!inText && raw[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

function at(file: string, line: number, column: number, endColumn: number): SourceLocation {
  return { file, line, column, endLine: line, endColumn };
}
