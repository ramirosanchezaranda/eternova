/** Lo que la extensión sabe de eterNova, sin nada de VS Code. */
import { BUILTINS } from "../../../src/builtins.js";
import { fold, linesOf, type SourceLocation } from "../../../src/diagnostics.js";
import { review, type ReadFile } from "../../../src/index.js";
import { normalize } from "../../../src/modules.js";
import { CONTEXTUAL, RESERVED } from "../../../src/parser/parser.js";
import { speaks } from "../../../src/natural.js";
import { LIBRARY } from "../../../src/stdlib.js";
import { typeName } from "../../../src/types.js";

/** Línea y columna, desde cero. */
export type Position = [line: number, column: number];
export interface Mark { from: Position; to: Position; code: string; message: string; help?: string; warning: boolean }
export interface Fix { title: string; from: Position; to: Position; text: string }
export interface Completion { label: string; kind: "palabra" | "acción" | "tipo" | "dato"; detail: string; /** Qué hay que traer con "usar", y de dónde. */ needs?: [name: string, from: string] }

const NAME = String.raw`[\p{L}_][\p{L}\p{Nd}_]*`;

/** Los "usar" de otros archivos de eterNova: dónde está escrito cada uno y qué archivo es. */
function filesUsed(text: string, file: string): { path: string; line: number; from: number; to: number }[] {
  const folder = file.slice(0, file.lastIndexOf("/") + 1);
  return linesOf(text).flatMap((source, line) => {
    const [, before, path] = source.match(/^((?:usar|traigamos|usemos|traer)\s[^"#]*|usar\s*)"([^"]+\.nova)"/i) ?? [];
    return path ? [{ path: normalize(folder + path), line, from: before.length, to: before.length + path.length + 2 }] : [];
  });
}

/** Los errores de un programa o, si no tiene, los avisos. */
export function analyze(text: string, file: string, read: ReadFile): Mark[] {
  const main = normalize(file);
  const reaches = (path: string, wanted: string, seen = new Set<string>()): boolean => {
    if (path === wanted) return true;
    if (seen.has(path)) return false;
    seen.add(path);
    return filesUsed(read(path) ?? "", path).some(u => reaches(u.path, wanted, seen));
  };
  return review(text, file, read).diagnostics.map(({ code, message, help, location, warning = false }) => {
    const { from, to } = positions(location);
    if (location.file === main) return { from, to, code, message, help, warning };
    // Está en otro archivo: se marca la línea que lo trae.
    const use = filesUsed(text, main).find(u => reaches(u.path, location.file));
    const folder = main.slice(0, main.lastIndexOf("/") + 1);
    const where = location.file.startsWith(folder) ? location.file.slice(folder.length) : location.file;
    return { from: [use?.line ?? 0, use?.from ?? 0], to: [use?.line ?? 0, use?.to ?? 1], code, message: `En ${where}, línea ${location.line}: ${message}`, help, warning };
  });
}

const positions = ({ line, column, endLine, endColumn }: SourceLocation): { from: Position; to: Position } => ({ from: [line - 1, column - 1], to: [endLine - 1, endColumn - 1] });

/** Dónde y qué escribir para traer algo de la biblioteca. Nada, si ya está. */
export function bring(text: string, name: string, part: string): { at: Position; text: string } | undefined {
  const lines = linesOf(text);
  const uses = lines.flatMap((l, i) => /^(usar|traigamos|usemos|traer)(?!\p{L})/iu.test(l) ? [i] : []);
  for (const line of uses) {
    const [, names, from] = lines[line].match(/^\p{L}+\s+([^"#]*?)\s+de\s*"([^"]*)"/u) ?? [];
    if (from !== part) continue;
    if (names.split(/\s*,\s*|\s+y\s+/).includes(name)) return undefined;
    // "traigamos a y b" pasa a ser "traigamos c, a y b".
    const start = lines[line].indexOf(names);
    return /\s+y\s+/.test(names) ? { at: [line, start], text: `${name}, ` } : { at: [line, start + names.length], text: `, ${name}` };
  }
  const line = `${speaks(text) ? "traigamos" : "usar"} ${name} de "${part}"\n`;
  const last = uses.at(-1) ?? lines.findIndex(l => /^programa\s/.test(l));
  if (last >= 0) return { at: [last + 1, 0], text: last + 1 < lines.length ? line : `\n${line}` };
  const first = lines.findIndex(l => l.trim() && !l.startsWith("#"));
  return { at: [Math.max(first, 0), 0], text: `${line}\n` };
}

/** El arreglo de un error, cuando la ayuda dice exactamente cuál es. */
export function fixes(text: string, { from, to, help = "" }: Mark): Fix[] {
  const [, name] = help.match(/^¿Quisiste decir "([^"]+)"\?$/) ?? [];
  if (name) return [{ title: `Cambiarlo por "${name}"`, from, to, text: name }];
  const [, wanted, part] = help.match(/está en la biblioteca: .*(?:usar|traigamos) (\S+) de "([^"]+)"$/) ?? [];
  const use = wanted && bring(text, wanted, part);
  return use ? [{ title: `Traer ${wanted} de "${part}"`, from: use.at, to: use.at, text: use.text }] : [];
}

/** Las que van con tilde o juntas, como se escriben. */
const PHRASES = [
  "creemos un dato", "creemos una lista de", "creemos un diccionario de", "armemos una lista", "armemos una función", "armemos una estructura", "armemos un tipo", "armemos una prueba",
  "traigamos", "mostremos", "cambiemos", "agreguemos", "quitemos", "sumemos", "restemos", "preguntemos", "y guardemos la respuesta en", "repitamos", "para cada", "ordenemos", "de mayor a menor", "de menor a mayor",
  "intentemos", "si falla por un motivo", "fallemos con", "cortemos", "sigamos", "comprobemos que", "cuando alguien entre a", "cuando alguien mande un formulario a", "respondamos con", "respondamos con la página",
  "escuchemos en el puerto", "publiquemos la carpeta", "permitamos", "borremos el archivo", "escribamos", "en el archivo", "leamos el archivo",
  "que empieza en", "que empieza con", "que vale", "y no cambia", "que recibe", "y devuelve", "y puede fallar", "que tiene", "que puede ser", "que cumpla", "guardado en", "guardada en", "llamada", "llamado", "está vacía"
];
const SPELLED = ["acción", "según", "por cada", "si no", "si falla", "si falta", "o falla"];
const TYPES = ["texto", "entero", "decimal", "booleano", "html", "lista de", "diccionario de", "opcional"];

/** Todo lo que trae el lenguaje, para completar. */
export function completions(): Completion[] {
  const spelled = new Set(SPELLED.flatMap(s => s.split(" ")).map(fold).filter(w => !["o", "si", "no", "en"].includes(w)).concat("guardado"));
  const words = [...PHRASES, ...SPELLED, ...[...RESERVED, ...CONTEXTUAL].filter(w => !spelled.has(w) && w !== "largo")];
  const library = Object.entries(LIBRARY).flatMap(([part, source]) =>
    [...source.matchAll(new RegExp(`^(acción|estructura|opciones|fijo) (?!_)(${NAME})(.*)$`, "gmu"))].map(([, kind, name, rest]): Completion => ({
      label: name, kind: kind === "acción" ? "acción" : kind === "fijo" ? "dato" : "tipo", needs: [name, part],
      detail: kind === "acción" ? `${name}${rest.replace(/:$/, "")}` : `${kind} ${name}`
    })));
  const builtins = Object.values(BUILTINS).filter(b => !b.internal).map(({ name, params, returns, fails, from }): Completion => {
    const type = (t: typeof returns | typeof params[number]) => typeof t === "string" ? t : typeName(t);
    return { label: name, kind: "acción", detail: `${name}(${params.map(type).join(", ")})${returns === "nada" ? "" : ` devuelve ${type(returns)}`}${fails ? " o falla" : ""}`, ...(from && { needs: [name, from] }) };
  });
  return [
    ...words.map((label): Completion => ({ label, kind: "palabra", detail: "" })), ...TYPES.map((label): Completion => ({ label, kind: "tipo", detail: "" })),
    ...builtins, ...library
  ];
}

/** Los nombres que ya usa el programa, en el orden en que aparecen. */
export function namesIn(text: string): Completion[] {
  const found = new Map<string, Completion>();
  const source = linesOf(text).join("\n");
  for (const [, kind, name, rest] of source.matchAll(new RegExp(`^(acci[óo]n|estructura|opciones) (${NAME})(.*)$`, "gmu"))) {
    found.set(name, { label: name, kind: fold(kind) === "accion" ? "acción" : "tipo", detail: fold(kind) === "accion" ? `${name}${rest.replace(/:\s*(#.*)?$/, "")}` : `${kind} ${name}` });
  }
  for (const [, word, name, rest] of source.matchAll(new RegExp(`^\\p{L}+ una? (funci[óo]n|acci[óo]n|estructura|tipo) (${NAME})(.*)$`, "gmu"))) {
    const action = /^(funci|acci)/.test(word);
    found.set(name, { label: name, kind: action ? "acción" : "tipo", detail: `${name}${action ? rest.replace(/:\s*(#.*)?$/, "") : ""}` });
  }
  const phrases = speaks(text) ? new Set([...PHRASES.flatMap(p => p.split(" ")), "un", "unos", "unas", "función", "dato", "tipo"]) : undefined;
  const code = source.replace(/"(?:\\.|[^"\\\n])*"?|#.*/g, piece => piece[0] === "#" ? "" : [...piece.matchAll(/\{([^}]*)\}?/g)].map(m => ` ${m[1]} `).join(" "));
  const order: Completion[] = [];
  for (const [word] of code.matchAll(new RegExp(`(?<![\\p{L}\\p{Nd}_])${NAME}`, "gu"))) {
    if (RESERVED.has(fold(word)) || phrases?.has(word) || CONTEXTUAL.has(word) || TYPES.some(t => t.split(" ")[0] === word) || order.some(c => c.label === word)) continue;
    order.push(found.get(word) ?? { label: word, kind: "dato", detail: "" });
  }
  return order;
}
