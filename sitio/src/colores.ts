/** Pinta un programa con las mismas reglas que VS Code. Hace lo que hace su motor (TextMate), con lo que usa eterNova. */
import { grammar, type Rule } from "../../editor/vscode/gramatica.js";

export type Kind = "palabra" | "texto" | "número" | "comentario" | "nombre" | "acción" | "tipo" | "etiqueta" | "signo";
export interface Piece { text: string; kind: Kind }
/** Un pedazo de una línea, con todos los nombres que le tocan, de afuera hacia adentro. */
export interface Scoped { from: number; to: number; scopes: readonly string[] }

/** Una regla abierta. Las listas no cambian nunca: cada línea guarda con cuáles empezó. */
interface Frame { rule: Rule; end?: string; outer: readonly string[]; inner: readonly string[]; parent?: Frame }

const { patterns, repository } = grammar();
const BASE: Frame = { rule: { patterns }, outer: [], inner: [] };

const compiled = new Map<string, RegExp>();
function regex(source: string): RegExp {
  let found = compiled.get(source);
  if (!found) compiled.set(source, found = new RegExp(source, "dgmu"));
  return found;
}
function find(source: string, text: string, from: number): RegExpExecArray | null {
  const r = regex(source);
  r.lastIndex = from;
  return r.exec(text);
}

/** Las reglas que se pueden abrir adentro de otra, con cada "include" reemplazado por lo que nombra. */
const flat = new Map<Rule, Rule[]>();
function candidates(rule: Rule): Rule[] {
  let found = flat.get(rule);
  if (found) return found;
  const expand = (r: Rule, open: Rule[]): Rule[] => {
    if (r.include) return expand(repository[r.include.slice(1)], open);
    if (r.match ?? r.begin) return [r];
    return open.includes(r) ? [] : (r.patterns ?? []).flatMap(p => expand(p, [...open, r]));
  };
  flat.set(rule, found = (rule.patterns ?? []).flatMap(p => expand(p, [rule])));
  return found;
}

const add = (scopes: readonly string[], name?: string): readonly string[] => name ? [...scopes, name] : scopes;
/** "\1" en el final de una regla es lo que encontró su comienzo. */
const resolve = (pattern: string, match: RegExpExecArray) =>
  pattern.replace(/\\(\d)/g, (_, n) => (match[Number(n)] ?? "").replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&"));

/** Pinta desde "at" hasta el final de "text", y devuelve lo que queda abierto. */
function scan(text: string, at: number, stack: Frame, out: Scoped[]): Frame {
  let done = at;
  const produce = (scopes: readonly string[], to: number) => {
    if (to <= done) return;
    out.push({ from: done, to, scopes });
    done = to;
  };
  const captures = (match: RegExpExecArray, rules: Record<string, Rule> | undefined, scopes: readonly string[]) => {
    for (const [n, rule] of Object.entries(rules ?? {})) {
      const range = match.indices![Number(n)];
      if (!range || range[0] === range[1]) continue;
      produce(scopes, range[0]);
      if (rule.patterns) {
        scan(text.slice(0, range[1]), range[0], { rule, outer: scopes, inner: add(scopes, rule.name) }, out);
        done = range[1];
      } else produce(add(scopes, rule.name), range[1]);
    }
  };

  // Una regla de varias líneas sigue solo si esta línea también le corresponde.
  if (at === 0) {
    const open: Frame[] = [];
    for (let f: Frame | undefined = stack; f; f = f.parent) if (f.rule.while) open.unshift(f);
    for (const frame of open) {
      if (find(frame.end!, text, 0)?.index === 0) continue;
      stack = frame.parent!;
      break;
    }
  }

  const seen = new Map<string, RegExpExecArray | null>(); // lo encontrado más adelante sigue valiendo
  const next = (source: string) => {
    let match = seen.get(source);
    if (match === undefined || (match && match.index < at)) seen.set(source, match = find(source, text, at));
    return match;
  };
  for (;;) {
    let best = stack.end !== undefined && !stack.rule.while ? next(stack.end) : null;
    let rule: Rule | undefined;
    for (const candidate of candidates(stack.rule)) {
      const match = next(candidate.match ?? candidate.begin!);
      if (match && (!best || match.index < best.index)) [best, rule] = [match, candidate];
    }
    if (!best) break;
    const end = best.index + best[0].length;
    produce(stack.inner, best.index);
    if (!rule) {
      captures(best, stack.rule.endCaptures, stack.outer);
      produce(stack.outer, end);
      stack = stack.parent!;
    } else {
      const outer = add(stack.inner, rule.name);
      captures(best, rule.match ? rule.captures : rule.beginCaptures, outer);
      produce(outer, end);
      if (rule.begin) stack = { rule, end: resolve((rule.end ?? rule.while)!, best), outer, inner: add(outer, rule.contentName), parent: stack };
      else if (end === at) break; // nada avanzó
    }
    at = end;
  }
  produce(stack.inner, text.length);
  return stack;
}

/** Lo que ya se pintó de cada línea: al escribir, cambia una sola. */
const known = new Map<Frame, Map<string, { pieces: Scoped[]; next: Frame }>>();
/** Dos estados iguales tienen que ser el mismo, para encontrar lo ya pintado. */
const states = new Map<string, Frame>();
const ids = new Map<Rule, number>();
function same(frame: Frame): Frame {
  if (frame === BASE) return frame;
  const parent = same(frame.parent!);
  if (!ids.has(frame.rule)) ids.set(frame.rule, ids.size);
  const key = [ids.get(frame.rule), frame.end, frame.inner.join(" "), parent === BASE ? "" : keys.get(parent)].join("\0");
  let found = states.get(key);
  if (!found) {
    states.set(key, found = { ...frame, parent });
    keys.set(found, String(states.size));
  }
  return found;
}
const keys = new Map<Frame, string>();

export function colorLines(source: string): Scoped[][] {
  let stack = BASE;
  return source.split("\n").map(line => {
    let lines = known.get(stack);
    if (!lines) known.set(stack, lines = new Map());
    let found = lines.get(line);
    if (!found) {
      if (lines.size > 5000) lines.clear();
      const pieces: Scoped[] = [];
      const next = same(scan(`${line}\n`, 0, stack, pieces));
      lines.set(line, found = { pieces: pieces.filter(p => p.from < line.length).map(p => ({ ...p, to: Math.min(p.to, line.length) })), next });
    }
    stack = found.next;
    return found.pieces;
  });
}

const KINDS: [prefix: RegExp, kind: Kind][] = [
  [/^comment/, "comentario"], [/^(keyword\.control|keyword\.operator\.expression|storage|constant\.language|variable\.language|support\.type)/, "palabra"],
  [/^constant\.numeric/, "número"], [/^(keyword\.operator|punctuation\.definition\.template|meta\.embedded)/, "signo"], [/^entity\.name\.function/, "acción"], [/^entity\.name\.type/, "tipo"],
  [/^(entity\.name\.tag|punctuation\.definition\.tag)/, "etiqueta"], [/^(string|constant\.character|entity\.other|text\.html|source\.embedded|meta\.tag)/, "texto"], [/^variable/, "nombre"]
];
export function kindOf(scopes: readonly string[]): Kind {
  for (const scope of [...scopes].reverse()) {
    const found = KINDS.find(([prefix]) => prefix.test(scope));
    if (found) return found[1];
  }
  return "signo";
}

/** El programa en pedazos, cada uno con su color. Juntos dan exactamente el programa. */
export function highlight(source: string): Piece[] {
  const pieces: Piece[] = [];
  const push = (text: string, kind: Kind) => {
    const last = pieces.at(-1);
    if (last?.kind === kind) last.text += text;
    else if (text) pieces.push({ text, kind });
  };
  const lines = source.split("\n");
  colorLines(source).forEach((line, i) => {
    if (i) push("\n", pieces.at(-1)?.kind ?? "signo");
    for (const { from, to, scopes } of line) push(lines[i].slice(from, to), kindOf(scopes));
  });
  return pieces;
}
