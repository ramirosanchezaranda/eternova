import { fail, NovaError, type Diagnostic, type SourceLocation } from "../diagnostics.js";
import { BadJson, fromJson, toJson, type Shape } from "./json.js";
import { sha256 } from "./sha256.js";

/**
 * Funciones que usa el código compilado.
 *
 * Listas y estructuras se comportan como valores: copiarlas en otro dato nunca
 * los deja enganchados. Para no copiar siempre, un valor guardado en dos lugares
 * se marca como compartido ($s) y recién se copia si alguien lo modifica.
 */
export type Value = string | number | boolean | null | List | Dict | Struct; // null es "nada"
export type List = Value[] & { $s?: boolean };
export interface Struct {
  $s: boolean;
  $name: string;
  $fields: string[];
  $copy(): Struct;
  /** Solo en las opciones: cuál es. */
  $option?: number;
  [field: string]: unknown;
}

export class Dict extends Map<string | number, Value> {
  $s = false;
}

/** Una falla que el programa puede atender con "intentar" o "si falla". */
export class NovaFailure extends Error {
  override name = "NovaFailure";
}

/** "salir" termina el programa desde cualquier lado. */
export class NovaExit extends Error {
  constructor(readonly code: number) { super("salir"); }
}

export type FileTrouble = "no existe" | "sin permiso" | "carpeta" | "no es carpeta" | "no está vacía" | "no es texto" | "nombre" | "otro";
export class FileProblem extends Error {
  /** "why" es lo que tiene de malo el nombre. */
  constructor(readonly trouble: FileTrouble, readonly path: string, readonly why = "") { super(trouble); }
}
/** Archivos. Cada función avisa con FileProblem si no puede. */
export interface Files {
  /** Lo que dice, sin la marca del principio. */
  read(path: string): string;
  /** Solo la tienen los de mentira. */
  bytes?(path: string): Uint8Array;
  /** Lo reemplaza entero, o no toca nada. */
  write(path: string, text: string): void;
  append(path: string, text: string): void;
  /** Copia los bytes, sean o no un texto. */
  copy(from: string, to: string): void;
  move(from: string, to: string): void;
  remove(path: string): void;
  exists(path: string): boolean;
  list(path: string): string[];
  makeFolder(path: string): void;
  /** Solo si está vacía. */
  removeFolder(path: string): void;
  isFolder(path: string): boolean;
  /** Un archivo común: ni una carpeta, ni un dispositivo del sistema. */
  isFile(path: string): boolean;
  isLink(path: string): boolean;
  /** La ubicación completa, sin enlaces, con "/" entre carpetas y sin "/" al final. Nada si no existe. */
  real(path: string): string | undefined;
  /** "tamaño-milisegundos" de un archivo que se puede leer. */
  mark(path: string): string;
}

export interface Host {
  /** Se está ejecutando una prueba: nada de lo de afuera está. */
  testing?: boolean;
  files?: Files;
  args?: string[];
  env?(name: string): string | undefined;
  wait?(milliseconds: number): void;
  /** Bytes al azar. Si no está, los da el sistema. */
  random?(length: number): Uint8Array;
  /** Milisegundos desde 1970. Si no está, la hora del sistema. */
  now?(): number;
  exit?(code: number): void;
  /** Ejecuta curl con esa configuración. Devuelve lo que escribió, o el código con el que falló. */
  curl?(config: string): { out: string } | { problem: string };
  print(line: string): void;
  /** Hace una pregunta y espera la respuesta. undefined: no hay más entrada. */
  ask?(question: string): string | undefined;
  /** En una prueba, todo lo que se vio hasta ahora. */
  screen?(): string;
  /** Atiende pedidos por la red. Lo necesita "escuchar". */
  serve?(server: Server): void;
  /** Deja en el disco los archivos que llegaron, mientras dura el pedido. */
  temporary?(contents: Uint8Array[]): { paths: string[]; discard(): void };
  /** Un error al atender un pedido: el programa sigue, pero hay que avisar. */
  report?(problem: Diagnostic): void;
  /** Cifrado de claves (RFC 7914). */
  scrypt?(password: Uint8Array, salt: Uint8Array, length: number, cost: { N: number; r: number; p: number }): Uint8Array;
}

export interface Request {
  method: string;
  /** Tal como llega: "/ver?id=5" */
  target: string;
  headers: [name: string, value: string][];
  body: Uint8Array;
  ip: string;
}
export interface Reply {
  status: number;
  headers: [name: string, value: string][];
  body: string;
  /** Bytes de un archivo, en vez de "body". */
  file?: { path: string; from: number; count: number };
}

/** Lo que recibe Host.serve. Los pedidos se atienden de a uno, enteros. */
export interface Server {
  port: number;
  /** A quién atiende: "127.0.0.1" es solo esta computadora, y "0.0.0.0", toda la red. */
  address: string;
  /** Nada: el programa terminó con "salir", y la conexión se corta sin contestar. */
  handle(request: Request): Reply | undefined;
  /** Página para un pedido que la red ya rechazó: 400, 413... "headers" son las que hayan llegado. */
  reject(status: number, headers?: Request["headers"]): Reply;
  /** Error a mostrar si no se puede empezar a escuchar. */
  failure(reason: string, help?: string): NovaError;
}

const MAX_TEXT = 2 ** 28;
const encoder = new TextEncoder();
// Los bytes que no son texto válido se cambian por "\uFFFD"; no se descarta nada.
const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
export const toText = (bytes: Uint8Array): string => decoder.decode(bytes);

/** Reemplaza cada %C3%B1 por la letra que representa. */
export function decodePercent(text: string): string {
  if (!text.includes("%")) return text;
  const input = encoder.encode(text);
  const output: number[] = [];
  for (let i = 0; i < input.length; i++) {
    const hex = input[i] === 37 ? String.fromCharCode(...input.subarray(i + 1, i + 3)) : "";
    if (/^[\da-f]{2}$/i.test(hex)) {
      output.push(parseInt(hex, 16));
      i += 2;
    } else output.push(input[i]);
  }
  return toText(Uint8Array.from(output));
}

const encodePercent = (text: string) => encodeURIComponent(text.replace(/\p{Surrogate}/gu, "\uFFFD"));
const HTML: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, c => HTML[c]);

// Letras con marca y su letra base, para ordenar como un diccionario en español. La ñ va aparte: después de la n.
const BASES: Record<string, string> = { a: "áàâäãåāăą", c: "çćĉċč", d: "ďđ", e: "éèêëēĕėęě", g: "ĝğġģ", h: "ĥħ", i: "íìîïĩīĭįı", j: "ĵ", k: "ķ", l: "ĺļľŀł", n: "ńņňŉ", o: "óòôöõøōŏő", r: "ŕŗř", s: "śŝşš", t: "ţťŧ", u: "úùûüũūŭůűų", w: "ŵ", y: "ýÿŷ", z: "źżž" };
const BASE_OF = new Map(Object.entries(BASES).flatMap(([base, all]) => [...all].map(c => [c, base] as const)));
const WEIGHTS = new Map([...BASE_OF].map(([c, base]) => [c.codePointAt(0)!, base.codePointAt(0)! * 2]));
WEIGHTS.set("ñ".codePointAt(0)!, "n".codePointAt(0)! * 2 + 1);
function weight(c: string): number {
  const code = c.toLowerCase().codePointAt(0)!;
  return WEIGHTS.get(code) ?? code * 2;
}
const compare = (a: Value, b: Value) => typeof a === "string" ? order(a, b as string) : (a as number) - (b as number);
function plain(c: string): string {
  const lower = c.toLowerCase();
  const base = lower === "ñ" ? "n" : BASE_OF.get(lower);
  return !base ? c : lower === c ? base : base.toUpperCase();
}
/** Menor que 0 si a va antes que b. Solo da 0 si son iguales. */
export function order(a: string, b: string): number {
  const [x, y] = [[...a], [...b]];
  for (let i = 0; i < x.length && i < y.length; i++) {
    const d = weight(x[i]) - weight(y[i]);
    if (d) return d;
  }
  if (x.length !== y.length) return x.length - y.length;
  const i = x.findIndex((c, j) => c !== y[j]);
  return i < 0 ? 0 : x[i].codePointAt(0)! - y[i].codePointAt(0)!;
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=+$/, "");
/** Con letras que valen en una dirección y en un nombre de archivo. */
const urlSafe = (bytes: Uint8Array) => toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_");
// Costo recomendado por OWASP: 32 MB de memoria por intento.
const SCRYPT = { ln: 15, r: 8, p: 3 };

/** Lo que se muestra de un valor en el error de un contrato. */
function clip(value: Value | typeof HIDDEN): string {
  if (value === HIDDEN) return "(oculto)";
  const letters = [...format(value, true)];
  return letters.length > 200 ? `${letters.slice(0, 200).join("")}…` : letters.join("");
}
/** Ocupa el lugar de una clave, para que no termine escrita en un registro de errores. */
const HIDDEN = Symbol("oculto");
// Más allá de este número los enteros se redondean solos: se avisa en vez de dar un resultado falso.
const MAX_NUMBER = Number.MAX_SAFE_INTEGER;
const inRange = (n: number) => n <= MAX_NUMBER && n >= -MAX_NUMBER; // también descarta infinito y NaN

const LIMIT_HELP = 'revisá la cuenta; si el valor viene de afuera, comprobalo antes con "si"';
export function format(value: Value, nested = false): string {
  if (typeof value === "boolean") return value ? "verdadero" : "falso";
  // Los decimales se muestran con 15 cifras: así 0.1 + 0.2 es 0.3
  if (typeof value === "number") return String(Number.isInteger(value) ? value : Number(value.toPrecision(15)));
  if (typeof value === "string") return nested ? JSON.stringify(value) : value;
  if (value === null) return "nada";
  if (value instanceof Dict) return `{${[...value].map(([k, v]) => `${format(k, true)}: ${format(v, true)}`).join(", ")}}`;
  if (Array.isArray(value)) return `[${value.map(v => format(v, true)).join(", ")}]`;
  if (typeof value === "function") return "acción";
  if (value.$option !== undefined && !value.$fields.length) return value.$name;
  return `${value.$name}(${value.$fields.map(f => `${f}: ${format(value[`f_${f}`] as Value, true)}`).join(", ")})`;
}

function equal(a: Value, b: Value): boolean {
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return a === b;
  if (a instanceof Dict && b instanceof Dict) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && equal(v, b.get(k)!));
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => equal(v, b[i]));
  const [x, y] = [a as Struct, b as Struct];
  return x.$option === y.$option && x.$fields.every(f => equal(x[`f_${f}`] as Value, y[`f_${f}`] as Value));
}

function toInteger(text: string): number | undefined {
  const value = /^\s*-?\d+\s*$/.test(text) ? Number(text) : NaN;
  return Number.isSafeInteger(value) ? value : undefined;
}

/** Acepta coma o punto decimal. "1.500" se rechaza: puede ser mil quinientos o uno y medio. */
function toDecimal(text: string): number | undefined {
  const clean = text.trim();
  if (!/^-?\d+([.,]\d+)?$/.test(clean) || /^-?[1-9]\d{0,2}\.\d{3}$/.test(clean)) return undefined;
  const value = Number(clean.replace(",", "."));
  return Number.isFinite(value) ? value : undefined;
}

const KINDS = {
  entero: { parse: toInteger, what: "un número entero", help: "escribilo solo con cifras, por ejemplo 1500" },
  decimal: { parse: toDecimal, what: "un número", help: "escribilo sin puntos de miles, por ejemplo 1500 o 3,5" }
};
type Kind = keyof typeof KINDS;

/** ¿Es una dirección de red, como "192.168.0.5" o "::1"? */
function isAddress(text: string): boolean {
  if (/^(0|[1-9]\d{0,2})(\.(0|[1-9]\d{0,2})){3}$/.test(text)) return text.split(".").every(n => Number(n) < 256);
  if (!/^[\da-f.]*:[\da-f:.]*$/i.test(text)) return false;
  try {
    return !!new URL(`http://[${text}]`);
  } catch {
    return false;
  }
}

export function createRuntime(host: Host, locations: SourceLocation[]) {
  const share = <T extends Value>(value: T): T => {
    if (typeof value === "object" && value !== null) (value as List | Dict | Struct).$s = true;
    return value;
  };
  const finite = (n: number, l: number): number => n - n === 0 ? n : fail("N402", "el resultado es demasiado grande", locations[l]);
  const tooBig = (l: number): never => fail("N402", "el resultado es demasiado grande para calcularlo con exactitud", locations[l],
    `el máximo es ${MAX_NUMBER} (unos 9 mil billones)`);
  const ask = (question: string, l: number): string => {
    save();
    const answer = host.ask?.(question);
    if (answer !== undefined) return answer;
    if (host.testing && running) throw new NovaExit(0); // no hay quien conteste: el programa llega hasta acá, y sigue la prueba
    if (!host.ask) fail("N405", "acá no se pueden hacer preguntas", locations[l], host.testing ? 'las respuestas se dan al empezar: prueba "saluda" con respuestas ["Ana"]:' : undefined);
    return fail("N405", "se terminó la entrada y falta una respuesta", locations[l], "el programa hizo más preguntas que las respuestas que recibió");
  };
  const scrypt = (password: string, salt: Uint8Array, { ln, r, p }: typeof SCRYPT, l: number): string => {
    if (!host.scrypt) fail("N405", "acá no se pueden cifrar claves", locations[l]);
    return toBase64(host.scrypt(encoder.encode(password), salt, 32, { N: 2 ** ln, r, p }));
  };
  const random = (length: number): Uint8Array => host.random?.(length) ?? crypto.getRandomValues(new Uint8Array(length));
  const text = (s: string, l: number) => s.length < MAX_TEXT ? s : fail("N402", "el texto es demasiado largo", locations[l]);
  let listening: { port: number; address: string; l: number } | undefined;
  let published = "";
  const allowed: string[] = [];
  const tests: (() => void)[] = [];
  let server: Server | undefined;
  let running = true;
  const missing = (what: string, l: number): never => fail("N406", `acá no se puede usar ${what}`, locations[l], "ejecutalo desde la terminal");
  const TROUBLES: Record<FileTrouble, (path: string, why: string) => string> = {
    "no existe": p => `no existe ${p}`, "sin permiso": p => `no hay permiso para usar ${p}`, carpeta: p => `${p} es una carpeta`,
    "no es carpeta": p => `${p} no es una carpeta`, "no está vacía": p => `${p} no está vacía`, "no es texto": p => `${p} no es un archivo de texto`,
    nombre: (p, why) => `Windows no acepta el nombre ${p}: ${why}`, otro: p => `no se pudo usar ${p}`
  };
  /** Hace algo con un archivo. Si no se puede, es una falla que el programa atiende. */
  const file = <T>(l: number, work: (files: Files) => T): T => {
    if (!host.files) return missing("archivos", l);
    try {
      return work(host.files);
    } catch (error) {
      if (error instanceof FileProblem) throw new NovaFailure(TROUBLES[error.trouble](JSON.stringify(error.path), error.why));
      throw error;
    }
  };
  const read = <T>(work: () => T): T => {
    try {
      return work();
    } catch (error) {
      if (error instanceof BadJson) throw new NovaFailure(error.message);
      throw error;
    }
  };
  const dict = (entries: [string | number, Value][]) => new Dict(entries);

  // Datos guardados. "last" es lo último que se escribió: está marcado como compartido, así que cambiarlo crea otro.
  const kept: { path: string; get(): Value; set(value: Value): void; last: Value; changed: boolean; l: number }[] = [];
  const save = () => {
    for (const k of kept) {
      if (!k.changed) continue;
      const now = k.get();
      try {
        file(k.l, files => files.write(k.path, `${toJson(now, 0)}\n`));
      } catch (error) {
        if (error instanceof NovaFailure) fail("N409", `no se pudo guardar: ${error.message}`, locations[k.l], "la carpeta tiene que existir y permitir escribir");
        throw error;
      }
      k.last = share(now);
      k.changed = false;
    }
  };
  return {
    save,
    /** Deja todo como estaba la última vez que se guardó. */
    restore() { for (const k of kept) { k.set(k.last); k.changed = false; } },
    changed(path: string) { kept.find(k => k.path === path)!.changed = true; },
    keep(path: string, shape: Shape, initial: () => Value, get: () => Value, set: (value: Value) => void, l: number): Value {
      let value: Value;
      if (!host.files) return missing("archivos", l);
      if (!host.files.exists(path)) value = initial();
      else {
        try {
          value = read(() => fromJson(file(l, files => files.read(path)), shape, dict));
        } catch (error) {
          if (!(error instanceof NovaFailure)) throw error;
          fail("N409", `no se pudo leer ${JSON.stringify(path)}: ${error.message}`, locations[l], "corregí el archivo, o borralo para empezar de cero; si agregaste un campo, dale un valor por defecto");
        }
      }
      kept.push({ path, get, set, last: share(value), changed: false, l });
      return value;
    },
    toJson: (value: Value, level?: number) => toJson(value, level),
    fromJson: (text: string, shape: Shape) => read(() => fromJson(text, shape, dict)),
    readFile: (path: string, l: number) => file(l, files => files.read(path)),
    writeFile: (path: string, text: string, l: number) => file(l, files => files.write(path, text)),
    appendFile: (path: string, text: string, l: number) => file(l, files => files.append(path, text)),
    copyFile: (from: string, to: string, l: number) => file(l, files => files.copy(from, to)),
    moveFile: (from: string, to: string, l: number) => file(l, files => files.move(from, to)),
    removeFile: (path: string, l: number) => file(l, files => files.remove(path)),
    exists: (path: string, l: number) => file(l, files => files.exists(path)),
    isFolder: (path: string, l: number) => file(l, files => files.isFolder(path)),
    isFile: (path: string, l: number) => file(l, files => files.isFile(path)),
    isLink: (path: string, l: number) => file(l, files => files.isLink(path)),
    listFolder: (path: string, l: number): Value[] => file(l, files => files.list(path)).sort(order),
    makeFolder: (path: string, l: number) => file(l, files => files.makeFolder(path)),
    removeFolder: (path: string, l: number) => file(l, files => files.removeFolder(path)),
    mark: (path: string, l: number) => file(l, files => files.mark(path)),
    real: (path: string, l: number) => file(l, files => files.real(path)) ?? null,
    args: (): Value[] => [...host.args ?? []],
    env: (name: string) => host.env?.(name) ?? null,
    dotenv(l: number): string {
      if (!host.files?.exists(".env") || host.files.isFolder(".env")) return "";
      try {
        return host.files.read(".env");
      } catch (error) {
        if (!(error instanceof FileProblem)) throw error;
        fail("N406", TROUBLES[error.trouble]('".env"', error.why), locations[l], "de ahí salen las variables que no están en el entorno: tiene que ser un archivo de texto");
      }
    },
    wait(seconds: number, l: number) {
      save();
      if (seconds > 0) (host.wait ?? (() => missing("esperar", l)))(seconds * 1000);
    },
    exit(code: number): never {
      save();
      throw new NovaExit(code);
    },
    zone: (seconds: number) => host.testing ? 0 : -new Date(seconds * 1000).getTimezoneOffset() * 60,
    randomInt: () => { const [a, b] = new Uint32Array(random(8).buffer); return (a & 0xFFFFF) * 2 ** 32 + b; },
    curl(config: string, l: number): string {
      save();
      const result = host.curl ? host.curl(config) : missing("internet", l);
      if ("problem" in result) throw new NovaFailure(result.problem);
      return result.out;
    },
    share, equal, format, text, HIDDEN, order,
    concat(a: List, b: List): List {
      const all = [...a, ...b];
      if (typeof all[0] === "object") for (const item of all) share(item);
      return all;
    },
    sort: (list: List) => share([...list]).sort(compare),
    sortBy(list: List, key: (x: Value) => Value): List {
      const all = list.map(x => [key(x), x] as const);
      return all.sort((a, b) => compare(a[0], b[0])).map(([, x]) => share(x));
    },
    sum: (list: number[], l: number) => list.reduce((a, b) => typeof a !== "number" ? b : Number.isInteger(a + b) ? (inRange(a + b) ? a + b : tooBig(l)) : a + b, 0),
    extreme(list: List, sign: number): Value {
      let best: Value | undefined;
      for (const x of list) if (best === undefined || compare(x, best) * sign > 0) best = x;
      return best ?? null;
    },
    keys: (dict: Dict): Value[] => [...dict.keys()],
    values(dict: Dict): List {
      const all = [...dict.values()];
      for (const x of all) share(x);
      return all;
    },
    slice(value: string | List, from: number, to: number): string | List {
      const all: Value[] = typeof value === "string" ? [...value] : value;
      const part = all.slice(Math.max(from, 0), Math.max(to, 0));
      if (typeof value === "string") return part.join("");
      for (const x of part) share(x);
      return part;
    },
    position(where: string | List, what: Value): Value {
      if (typeof where !== "string") {
        const i = where.findIndex(v => equal(v, what));
        return i < 0 ? null : i;
      }
      const i = where.indexOf(what as string);
      return i < 0 ? null : [...where.slice(0, i)].length;
    },
    root: (n: number, l: number) => n >= 0 ? Math.sqrt(n) : fail("N402", "un número negativo no tiene raíz cuadrada", locations[l]),
    logarithm: (n: number, l: number) => n > 0 ? Math.log(n) : fail("N402", "solo los números mayores que 0 tienen logaritmo", locations[l]),
    exponential: (n: number, l: number) => finite(Math.exp(n), l),
    power(base: number, exponent: number, l: number): number {
      let [r, b, e] = [1, base, Math.abs(exponent)];
      for (; e > 0; e = Math.floor(e / 2)) {
        if (e % 2 === 1) r *= b;
        if (e > 1) b *= b;
      }
      if (exponent < 0 && r === 0) fail("N402", "no se puede dividir por cero", locations[l]);
      return finite(exponent < 0 ? 1 / r : r, l);
    },
    upper: (text: string) => text.toUpperCase(),
    plain: (text: string) => text.replace(/[^\0-\x7f]/gu, plain),
    code: (text: string) => text.codePointAt(0) ?? 0,
    letter(code: number): string {
      if (code < 0 || code > 0x10FFFF || (code >= 0xD800 && code <= 0xDFFF)) throw new NovaFailure(`el código ${code} no es de ninguna letra`);
      return String.fromCodePoint(code);
    },
    step: (n: number, l: number) => n !== 0 ? n : fail("N404", "el paso no puede ser 0", locations[l], "usá un número positivo para contar hacia arriba, o negativo para contar hacia abajo"),
    listening: () => listening,
    listen(port: number, address: string, l: number) {
      if (port < 1 || port > 65535) fail("N407", `el puerto ${port} no existe`, locations[l], "van de 1 a 65535; para probar se suele usar 3000");
      if (!isAddress(address)) fail("N407", `${JSON.stringify(address)} no es una dirección`, locations[l], 'se escribe "127.0.0.1", que atiende solo a esta computadora, o "0.0.0.0", que atiende a toda la red');
      listening = { port, address, l };
    },
    published: () => published,
    publish(folder: string, l: number) {
      published = folder;
      if (host.testing) return;
      const files = host.files ?? missing("archivos", l);
      if (!files.isFolder(folder)) fail("N407", `no existe la carpeta ${JSON.stringify(folder)}`, locations[l], "se cuenta desde donde se ejecuta el programa");
      if (`${files.real(".")}/`.startsWith(`${files.real(folder)}/`)) {
        fail("N407", `no se puede publicar ${JSON.stringify(folder)}: ahí está el programa`, locations[l], 'cualquiera vería el código y los datos guardados; poné lo que querés publicar en una carpeta aparte, por ejemplo "publico"');
      }
    },
    allowed: () => allowed,
    allow(origin: string, l: number) {
      if (origin !== "*" && !/^https?:\/\/[\w.:[\]-]+$/i.test(origin)) fail("N407", `${JSON.stringify(origin)} no es la dirección de una web`, locations[l], 'va completa y sin barra al final, por ejemplo "https://mi-front.com"; o "*" para permitirlas a todas');
      allowed.push(origin.toLowerCase());
    },
    print: (value: Value) => host.print(format(value)),

    /** Da una versión que se puede modificar sin afectar a otros datos. */
    own(value: List | Dict | Struct): List | Dict | Struct {
      if (!value.$s) return value;
      if (value instanceof Dict) {
        const copy = new Dict(value);
        for (const item of copy.values()) share(item);
        return copy;
      }
      if (!Array.isArray(value)) return (value as Struct).$copy();
      const copy = value.slice();
      if (typeof copy[0] === "object") for (const item of copy) share(item);
      return copy;
    },

    exact: (n: number, l: number) => inRange(n) ? n : tooBig(l),
    finite,
    divisor: (n: number, l: number) => n === 0 ? fail("N402", "no se puede dividir por cero", locations[l], "comprobá antes que el divisor sea distinto de 0")
      : n - n === 0 ? n : fail("N402", "el resultado es demasiado grande", locations[l]),

    at(list: List, i: number, l: number): Value {
      const value = list[i];
      if (value !== undefined) return value;
      fail("N404", `la posición ${format(i)} no existe`, locations[l],
        list.length ? `la lista tiene ${list.length} ${list.length === 1 ? "elemento" : "elementos"}: posiciones de 0 a ${list.length - 1}` : "la lista está vacía");
    },
    dict,
    get: (dict: Dict, key: string | number) => dict.get(key) ?? null,
    need: (dict: Dict, key: string | number, l: number): Value => dict.get(key)
      ?? fail("N404", `la clave ${format(key, true)} no existe`, locations[l], "ponele un valor antes, o comprobala con contiene(...)"),
    fail(message: string): never { throw new NovaFailure(message); },
    isFailure: (error: unknown) => error instanceof NovaFailure,
    orElse<T>(work: () => T, fallback: () => T): T {
      try {
        return work();
      } catch (error) {
        if (error instanceof NovaFailure) return fallback();
        throw error;
      }
    },
    times: (n: number, l: number) => n >= 0 ? n
      : fail("N404", `no se puede repetir ${format(n)} veces`, locations[l], "tiene que ser 0 o más"),
    ready: (value: Value | undefined, name: string, l: number) => value !== undefined ? value
      : fail("N401", `"${name}" todavía no tiene valor`, locations[l], "la acción se usó antes de la línea que lo declara: mové la declaración más arriba"),

    size: (value: string | List | Dict) => typeof value === "string" ? [...value].length : value instanceof Dict ? value.size : value.length,
    contains: (where: string | List | Dict, what: Value) => where instanceof Dict ? where.has(what as string) : typeof where === "string" ? where.includes(what as string) : where.some(v => equal(v, what)),
    lower: (text: string) => text.toLowerCase(),
    trim: (text: string) => text.trim(),
    split: (text: string, separator: string): Value[] => separator ? text.split(separator) : [...text],
    join: (list: string[], separator: string, l: number) => text(list.join(separator), l),
    replace: (where: string, what: string, other: string, l: number) => what ? text(where.split(what).join(other), l) : where,
    starts: (text: string, start: string) => text.startsWith(start),
    ends: (text: string, end: string) => text.endsWith(end),

    // Cada valor entra en el html según dónde cae. El html ya hecho entra tal cual.
    escape: (value: Value) => escapeHtml(format(value)),
    address: (value: Value) => escapeHtml(encodePercent(format(value))),

    // Lo que usa la biblioteca
    decode: decodePercent,
    encode: encodePercent,
    location: (text: string) => text.replace(/[^\x21-\x7e]|["<>\\^`{|}]/gu, encodePercent),
    isWord: (text: string) => /^[\w!#$%&'*+.^`|~-]+$/.test(text),
    isVisible: (text: string) => /^[\t\x20-\x7e]*$/.test(text),
    badReply: (reason: string, l: number): never => fail("N408", reason, locations[l], "revisá lo que devuelve esta ruta"),
    now: () => Math.floor((host.now?.() ?? Date.now()) / 1000),
    secret: () => urlSafe(random(32)),
    digest: (text: string) => urlSafe(sha256(encoder.encode(text))),
    hash(password: string, l: number): string {
      const salt = random(16);
      const { ln, r, p } = SCRYPT;
      return `$scrypt$ln=${ln},r=${r},p=${p}$${toBase64(salt)}$${scrypt(password, salt, SCRYPT, l)}`;
    },
    verify(password: string, stored: string, l: number): boolean {
      const [, ln, p, salt, key] = stored.match(/^\$scrypt\$ln=(1[0-7]),r=8,p=(\d)\$([A-Za-z\d+/]{22})\$([A-Za-z\d+/]{43})$/) ?? [];
      if (!key || p === "0") return false;
      const actual = scrypt(password, Uint8Array.from(atob(salt), c => c.charCodeAt(0)), { ln: Number(ln), r: 8, p: Number(p) }, l);
      // Compara siempre todo: el tiempo que tarda no revela cuánto coincide.
      let difference = 0;
      for (let i = 0; i < key.length; i++) difference |= key.charCodeAt(i) ^ actual.charCodeAt(i);
      return difference === 0;
    },
    // La mitad se aleja del cero: 2.5 → 3 y -2.5 → -3
    round: (n: number, l: number) => {
      const value = Math.sign(n) * Math.round(Math.abs(n));
      return inRange(value) ? value : tooBig(l);
    },
    ask,
    askNumber(kind: Kind, question: string, l: number): number {
      const { parse, what, help } = KINDS[kind];
      for (;;) {
        const value = parse(ask(question, l));
        if (value !== undefined) return value;
        host.print(`Eso no es ${what}: ${help}.`);
      }
    },
    number(kind: Kind, text: string): number {
      const { parse, what } = KINDS[kind];
      const value = parse(text);
      if (value === undefined) throw new NovaFailure(`${JSON.stringify(text)} no es ${what}`);
      return value;
    },
    isNumber: (kind: Kind, text: string) => KINDS[kind].parse(text) !== undefined,

    /** El servidor del programa, para que las pruebas le hagan pedidos. */
    attach(own: Server) { server = own; },
    screen: (l: number): string => host.screen?.() ?? fail("N406", '"pantalla" solo funciona en una prueba', locations[l], "se ejecuta con: eternova probar"),
    visit(method: string, target: string, headers: Dict, body: string, l: number): Value[] {
      if (!host.testing) fail("N406", '"visitar" solo funciona en una prueba', locations[l], "se ejecuta con: eternova probar");
      if (!server) return fail("N406", "este programa no atiende pedidos", locations[l], 'hace falta alguna ruta, y "escuchar"');
      const reply = server.handle({ method, target, headers: [...headers] as [string, string][], body: encoder.encode(body), ip: "127.0.0.1" })!;
      const { file: part } = reply;
      const content = part ? toText(file(l, files => files.bytes!(part.path)).subarray(part.from, part.from + part.count)) : reply.body;
      return [String(reply.status), content, ...reply.headers.flat()];
    },
    /** El programa ya se ejecutó hasta el final. */
    finish() { running = false; },
    tests,
    define(all: (() => void)[]) { tests.push(...all); },
    expected: (text: string, l: number, what: string, values: Value[], why?: string): never => fail("N503", `${what}: ${text}`, locations[l],
      why !== undefined ? `el motivo fue ${clip(why)}` : values.length === 2 ? `a la izquierda dio ${clip(values[0])} y a la derecha ${clip(values[1])}` : values[0] !== undefined ? `dio ${clip(values[0])}` : "revisá la acción, o la prueba"),

    limit: (value: Value, min: number, max: number, rule: string, l: number): Value =>
      value === null || ((value as number) >= min && (value as number) <= max) ? value : fail("N410", `${rule}, y acá sería ${format(value)}`, locations[l], LIMIT_HELP),

    // Si falla "requiere", la culpa es de quien llama. Si falla "asegura", de la acción.
    requires: (action: string, text: string, names: string[], values: (Value | typeof HIDDEN)[], l: number) =>
      fail("N501", `"${action}" requiere que se cumpla: ${text}`, locations[l],
        names.length ? `revisá los valores; recibió ${names.map((n, i) => `${n} = ${clip(values[i])}`).join(", ")}` : undefined),
    ensures: (action: string, text: string, result: Value | undefined, l: number) =>
      fail("N502", `"${action}" no cumplió lo que asegura: ${text}`, locations[l],
        result !== undefined ? `revisá la acción; devolvió ${clip(result)}` : "revisá la acción")
  };
}
