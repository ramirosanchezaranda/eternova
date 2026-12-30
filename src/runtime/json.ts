import type { Dict, Struct, Value } from "./runtime.js";

/** Un JSON ya leído. No se usa JSON.parse porque cambia de lugar las claves numéricas, y los dos motores tienen que dar lo mismo. */
export type Json = null | boolean | number | string | Json[] | Map<string, Json>;

/** Qué forma tiene que tener. "types" y "defaults" reciben los tipos variables. */
export type Shape = "texto" | "entero" | "decimal" | "booleano" | { list: Shape } | { key: Shape; value: Shape } | { optional: Shape } | { limit: Shape; min: number; max: number; text: string }
  | { struct: Fields; args: Shape[] } | { options: (Fields & { prototype: Struct; only?: Struct })[]; args: Shape[] };
export interface Fields {
  new (...values: Value[]): Struct;
  $types(...args: Shape[]): Shape[];
  $defaults: ((() => Value) | undefined)[];
}

export class BadJson extends Error {}
const MAX_DEPTH = 100;

function parseJson(text: string): Json {
  let i = 0;
  const wrong = (at = i): never => { throw new BadJson(`el JSON está mal escrito en la posición ${[...text.slice(0, at)].length}`); };
  const skip = () => { while (text[i] === " " || text[i] === "\n" || text[i] === "\r" || text[i] === "\t") i++; };
  const digits = () => {
    if (!(text[i] >= "0" && text[i] <= "9")) wrong();
    while (text[i] >= "0" && text[i] <= "9") i++;
  };
  const hex = (at: number) => /^[\da-f]{4}$/i.test(text.slice(at, at + 4)) ? parseInt(text.slice(at, at + 4), 16) : -1;

  const string = (): string => {
    let out = "";
    for (i++; text[i] !== '"'; i++) {
      if (i >= text.length || text[i] < " ") wrong();
      if (text[i] !== "\\") {
        out += text[i];
        continue;
      }
      const start = i++;
      const simple = ({ '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" } as Record<string, string>)[text[i]];
      if (simple) {
        out += simple;
        continue;
      }
      let code = text[i] === "u" ? hex(i + 1) : -1;
      if (code < 0) wrong(start);
      i += 4;
      if (code >= 0xD800 && code < 0xDC00 && text[i + 1] === "\\" && text[i + 2] === "u") {
        const low = hex(i + 3);
        if (low >= 0xDC00 && low < 0xE000) {
          code = 0x10000 + (code - 0xD800) * 0x400 + low - 0xDC00;
          i += 6;
        }
      }
      out += code >= 0xD800 && code < 0xE000 ? "\uFFFD" : String.fromCodePoint(code);
    }
    i++;
    return out;
  };

  const value = (depth: number): Json => {
    if (depth > MAX_DEPTH) throw new BadJson("el JSON tiene demasiados niveles");
    skip();
    const c = text[i];
    if (c === '"') return string();
    if (c === "[") {
      const items: Json[] = [];
      i++;
      skip();
      if (text[i] === "]") { i++; return items; }
      for (;;) {
        items.push(value(depth + 1));
        skip();
        if (text[i] === "]") { i++; return items; }
        if (text[i] !== ",") wrong();
        i++;
      }
    }
    if (c === "{") {
      const entries = new Map<string, Json>();
      i++;
      skip();
      if (text[i] === "}") { i++; return entries; }
      for (;;) {
        skip();
        if (text[i] !== '"') wrong();
        const key = string();
        skip();
        if (text[i] !== ":") wrong();
        i++;
        entries.set(key, value(depth + 1));
        skip();
        if (text[i] === "}") { i++; return entries; }
        if (text[i] !== ",") wrong();
        i++;
      }
    }
    for (const [word, result] of [["true", true], ["false", false], ["null", null]] as const) {
      if (text.startsWith(word, i)) { i += word.length; return result; }
    }
    const start = i;
    if (text[i] === "-") i++;
    if (text[i] === "0") i++;
    else digits();
    if (text[i] === ".") { i++; digits(); }
    if (text[i] === "e" || text[i] === "E") {
      i++;
      if (text[i] === "+" || text[i] === "-") i++;
      digits();
    }
    return Number(text.slice(start, i));
  };

  const result = value(0);
  skip();
  if (i < text.length) wrong();
  return result;
}

/** Arma el valor de eterNova, o explica dónde no coincide. */
export function fromJson(text: string, shape: Shape, make: (entries: [string | number, Value][]) => Dict): Value {
  const path: string[] = [];
  const at = () => path.join("").replace(/^\./, "");
  const wrong = (what: string): never => { throw new BadJson(`${at()} tiene que ser ${what}`.trim()); };
  const step = (key: string) => /^[A-Za-z_áéíóúüñÁÉÍÓÚÜÑ][A-Za-z0-9_áéíóúüñÁÉÍÓÚÜÑ]*$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`;

  const fields = (json: Json, of: Fields, names: string[], args: Shape[]): Value[] => {
    if (!(json instanceof Map)) return wrong("un objeto");
    const types = of.$types(...args);
    return names.map((name, i) => {
      const type = types[i];
      if (!json.has(name)) {
        if (of.$defaults[i]) return of.$defaults[i]!();
        if (typeof type === "object" && "optional" in type) return null;
        throw new BadJson(`falta "${name}"${path.length ? ` en ${at()}` : ""}`);
      }
      path.push(`.${name}`);
      const value = read(json.get(name)!, type);
      path.pop();
      return value;
    });
  };

  const read = (json: Json, shape: Shape): Value => {
    if (shape === "texto") return typeof json === "string" ? json : wrong("un texto");
    if (shape === "booleano") return typeof json === "boolean" ? json : wrong("verdadero o falso (true o false)");
    if (shape === "entero") return Number.isSafeInteger(json) ? (json as number) + 0 : wrong("un entero");
    if (shape === "decimal") return Number.isFinite(json) ? json as number : wrong("un número");
    if ("optional" in shape) return json === null ? null : read(json, shape.optional);
    if ("limit" in shape) {
      const value = read(json, shape.limit) as number;
      return value >= shape.min && value <= shape.max ? value : wrong(shape.text);
    }
    if ("list" in shape) {
      if (!Array.isArray(json)) return wrong("una lista");
      return json.map((item, i) => {
        path.push(`[${i}]`);
        const value = read(item, shape.list);
        path.pop();
        return value;
      });
    }
    if ("key" in shape) {
      if (!(json instanceof Map)) return wrong("un objeto");
      return make([...json].map(([key, item]) => {
        path.push(step(key));
        const number = /^(0|-?[1-9]\d*)$/.test(key) ? Number(key) : NaN;
        if (shape.key === "entero" && !Number.isSafeInteger(number)) wrong("una clave entera");
        const value = read(item, shape.value);
        path.pop();
        return [shape.key === "entero" ? number : key, value];
      }));
    }
    if ("struct" in shape) return new shape.struct(...fields(json, shape.struct, shape.struct.prototype.$fields, shape.args));

    const [name, data] = json instanceof Map && json.size === 1 ? [...json][0] : [json, undefined];
    const option = shape.options.find(o => o.prototype.$name === name && !!o.prototype.$fields.length === (data !== undefined));
    if (!option) return wrong(`una de estas opciones: ${shape.options.map(o => o.prototype.$name).join(", ")}`);
    if (option.only) return option.only;
    path.push(`.${name as string}`);
    const values = fields(data!, option, option.prototype.$fields, shape.args);
    path.pop();
    return new option(...values);
  };
  return read(parseJson(text), shape);
}

/** "level" es la indentación, o undefined para escribir todo en una línea. */
export function toJson(value: Value, level?: number): string {
  const inside = level === undefined ? undefined : level + 1;
  const group = (open: string, parts: string[], close: string) => {
    if (!parts.length) return open + close;
    if (level === undefined) return open + parts.join(",") + close;
    return `${open}\n${parts.map(p => "  ".repeat(level + 1) + p).join(",\n")}\n${"  ".repeat(level)}${close}`;
  };
  const colon = level === undefined ? ":" : ": ";
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value !== "object") return String(value === 0 ? 0 : value);
  if (Array.isArray(value)) return group("[", value.map(v => toJson(v, inside)), "]");
  if (value instanceof Map) return group("{", [...(value as Dict)].map(([k, v]) => `${JSON.stringify(String(k))}${colon}${toJson(v, inside)}`), "}");
  const struct = value as Struct;
  const { $option, $name, $fields } = struct;
  const record = (deeper?: number) => {
    const parts = $fields.filter(f => struct[`f_${f}`] !== null).map(f => `${JSON.stringify(f)}${colon}${toJson(struct[`f_${f}`] as Value, deeper === undefined ? undefined : deeper + 1)}`);
    if (!parts.length) return "{}";
    return deeper === undefined ? `{${parts.join(",")}}` : `{\n${parts.map(p => "  ".repeat(deeper + 1) + p).join(",\n")}\n${"  ".repeat(deeper)}}`;
  };
  if ($option === undefined) return record(level);
  return $fields.length ? group("{", [`${JSON.stringify($name)}${colon}${record(inside)}`], "}") : JSON.stringify($name);
}
