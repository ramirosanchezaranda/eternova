import type { UseNode } from "./ast/nodes.js";
import { fail, fold, NovaError, suggest, type Diagnostic } from "./diagnostics.js";
import { lexLine, type Token } from "./lexer/lexer.js";

/**
 * La forma natural: "creemos un dato total que empieza en 0" es "dato total = 0".
 * Cada frase se pasa a la forma corta antes de analizar el programa, así que de acá en adelante hay una sola.
 * Son frases fijas: las palabras que se pueden cambiar son los verbos ("creemos", "armar") y poco más.
 */

export const VERBS: Record<string, string> = {};
const verb = (name: string, forms: string) => { for (const form of forms.split(" ")) VERBS[form] = name; };
verb("crear", "creemos armemos crear armar");
verb("usar", "traigamos usemos traer");
verb("mostrar", "mostremos");
verb("cambiar", "cambiemos");
verb("agregar", "agreguemos");
verb("quitar", "quitemos");
verb("sumar", "sumemos sumar");
verb("restar", "restemos restar");
verb("preguntar", "preguntemos preguntar");
verb("repetir", "repitamos");
verb("ordenar", "ordenemos ordenar");
verb("devolver", "devolvamos");
verb("responder", "respondamos responder");
verb("intentar", "intentemos");
verb("fallar", "fallemos");
verb("borrar", "borremos borrar");
verb("escribir", "escribamos escribir");
verb("leer", "leamos leer");
verb("escuchar", "escuchemos");
verb("publicar", "publiquemos");
verb("permitir", "permitamos");
verb("comprobar", "comprobemos");
verb("cortar", "cortemos terminemos");
verb("seguir", "sigamos");

/** Verbos que dicen lo mismo, para ayudar a quien los prueba. */
const MEANT: Record<string, string> = {};
const meant = (right: string, others: string) => { for (const other of others.split(" ")) MEANT[other] = right; };
meant("armemos", "hagamos hacer construyamos generemos definamos declaremos inventemos formemos preparemos iniciemos empecemos");
meant("mostremos", "imprimamos digamos escribamos veamos enseñemos");
meant("cambiemos", "modifiquemos actualicemos reemplacemos");
meant("agreguemos", "pongamos metamos añadamos anotemos incluyamos guardemos");
meant("quitemos", "saquemos eliminemos");
meant("preguntemos", "consultemos pidamos");
meant("traigamos", "importemos carguemos");
meant("respondamos", "contestemos mandemos enviemos");
meant("devolvamos", "retornemos regresemos");
meant("repitamos", "iteremos");
meant("borremos", "suprimamos");

const ARTICLES = ["un", "una", "unos", "unas"];
/** Lo que se puede crear, para sugerirlo. */
const THINGS = ["dato", "lista", "diccionario", "función", "estructura", "tipo", "prueba"];
const PLURALS: Record<string, string> = { textos: "texto", enteros: "entero", decimales: "decimal", booleanos: "booleano", listas: "lista", diccionarios: "diccionario" };

/** ¿Es el primer verbo de una frase natural? Lo usa el lexer, para los bloques "html:" y "texto:". */
export const isNaturalVerb = (word: string): boolean => Object.hasOwn(VERBS, key(word));
const key = (word: string): string => fold(word).toLowerCase();

/** ¿Está escrito en la forma natural? */
export const speaks = (source: string): boolean => [...source.matchAll(/^[ \t]*(\p{L}+)[ \t]/gmu)].some(([, word]) => /mos$/i.test(word) && isNaturalVerb(word));

/** Las ayudas están en la forma corta: a quien escribe en la natural se le contesta en la natural. */
export function answer(problem: Diagnostic, source = ""): Diagnostic {
  if (!problem.help || !speaks(source)) return problem;
  const help = problem.help
    .replace(/declaralo con "dato"/, 'crealo con "que empieza en" en lugar de "que vale"')
    .replace(/declaralo con "fijo"/, 'escribí "que vale" en lugar de "que empieza en"').replace('ese "usar"', 'ese "traigamos"')
    .replace(/(?<=: )usar (?=.* de ")/, "traigamos ")
    .replace(/(?<=: )(cambiar|agregar|quitar) /, (_, word: string) => `${{ cambiar: "cambiemos", agregar: "agreguemos", quitar: "quitemos" }[word]} `)
    .replace(/(?<=: )por cada (.*?) en /, "para cada $1 de ").replace(/(?<=: )por cada /, "para cada ")
    .replace(/(?<=: )dato (\S+): lista de entero = \.\.\./, "creemos una lista de enteros llamada $1");
  return { ...problem, help };
}

export interface Short {
  tokens: Token[];
  /** Lo que las frases usan de la biblioteca. */
  uses: UseNode[];
  diagnostics: Diagnostic[];
  /** Las líneas que cambiaron: qué palabras había y cuáles van. */
  changes: Change[];
}
export interface Change { from: Token[]; to: Token[] }

/** Pasa las frases naturales a la forma corta. Las demás líneas quedan como están. */
export function toShort(tokens: Token[]): Short {
  const result: Short = { tokens: [], uses: [], diagnostics: [], changes: [] };
  eachLine(tokens, result.tokens, line => {
    try {
      const phrase = new Phrase([...line], result.uses);
      const to = phrase.short();
      if (to) result.changes.push({ from: line, to });
      return to ?? line;
    } catch (error) {
      if (!(error instanceof NovaError)) throw error;
      result.diagnostics.push(error.diagnostic);
      return line;
    }
  });
  return result;
}

/** Recorre las instrucciones, sin sus LINE, INDENT y DEDENT. */
export function eachLine(tokens: Token[], out: Token[], change: (line: Token[]) => Token[]): void {
  let line: Token[] = [];
  const close = () => { if (line.length) out.push(...change(line)); line = []; };
  for (const token of tokens) {
    if (["LINE", "INDENT", "DEDENT", "EOF"].includes(token.kind)) {
      close();
      out.push(token);
    } else line.push(token);
  }
}

/** Una palabra o un signo nuevo, en el lugar de otro. */
export function put(value: string, at: Token): Token {
  return { kind: value[0] === '"' ? "STRING" : /^[\p{L}_]/u.test(value) ? "WORD" : /^\d/.test(value) ? "NUMBER" : "PUNCT", value, location: at.location, ...(value[0] === '"' && { parts: [value.slice(1, -1)] }) };
}
export const isPunct = (token: Token | undefined, value: string): boolean => token?.kind === "PUNCT" && token.value === value;
export const isWord = (token: Token | undefined, ...words: string[]): boolean => token?.kind === "WORD" && words.includes(key(token.value));

/** El signo que cierra al que está en esa posición. */
function closing(line: Token[], open: number): number {
  let depth = 0;
  for (let i = open; i < line.length; i++) {
    if (line[i].kind !== "PUNCT") continue;
    if ("([{".includes(line[i].value)) depth++;
    else if (")]}".includes(line[i].value) && --depth === 0) return i;
  }
  return -1;
}

/** Las posiciones que no están adentro de ningún signo abierto. */
export function outside(line: Token[], from = 0): number[] {
  const found: number[] = [];
  for (let i = from; i < line.length; i++) {
    found.push(i);
    if (line[i].kind === "PUNCT" && "([{".includes(line[i].value)) {
      const end = closing(line, i);
      if (end < 0) break;
      i = end;
    }
  }
  return found;
}

/** ¿Se calcula después de una suma? */
const LOOSE = (token: Token): boolean => isWord(token, "si", "y", "o", "no", "es", "esta", "hay", "con", "como") || (token.kind === "PUNCT" && ["+", "-", "==", "!=", "<", ">", "<=", ">="].includes(token.value));

class Phrase {
  private i = 0;
  constructor(private readonly line: Token[], private readonly uses: UseNode[]) {}

  private get here(): Token { return this.line[this.i] ?? this.line.at(-1)!; }
  private at(...words: string[]): boolean { return words.every((w, n) => isWord(this.line[this.i + n], ...w.split("|"))); }
  private take(...words: string[]): boolean {
    if (!this.at(...words)) return false;
    this.i += words.length;
    return true;
  }
  private get ended(): boolean { return this.i >= this.line.length; }
  private rest(to = this.line.length): Token[] {
    const part = this.line.slice(this.i, to);
    this.i = to;
    return part;
  }
  private bad(message: string, help: string, at = this.here, code = "N201"): never { return fail(code, message, at.location, help); }
  private new(...values: string[]): Token[] { return values.map(v => put(v, this.line[0])); }

  /** Dónde empiezan esas palabras, fuera de todo signo: la última vez, o la primera. */
  private find(words: string[], last = true, ends = true): number {
    const spots = outside(this.line, this.i + 1).filter(i => (ends || i + words.length < this.line.length) && words.every((w, n) => isWord(this.line[i + n], ...w.split("|"))));
    return (last ? spots.at(-1) : spots[0]) ?? -1;
  }
  /** Lo que hay hasta esas palabras, y las saltea. */
  private until(words: string[], help: string, last = true): Token[] {
    const spot = this.find(words, last, false);
    if (spot < 0) this.bad(`falta "${words[0].split("|")[0]}"`, help, this.line.at(-1));
    const part = this.rest(spot);
    this.i += words.length;
    if (!part.length) this.bad("falta algo en esta frase", help);
    return part;
  }
  /** El valor que sigue, hasta el final. */
  private value(help: string): Token[] {
    if (this.ended) this.bad("la frase está incompleta", help);
    return this.rest();
  }
  private name(help: string): Token {
    if (this.here.kind !== "WORD" || this.ended) this.bad("falta un nombre", help);
    return this.line[this.i++];
  }
  /** Un tipo: "textos" es "texto". */
  private type(to: number): Token[] {
    return this.rest(to).map(t => t.kind === "WORD" && Object.hasOwn(PLURALS, fold(t.value)) ? put(PLURALS[fold(t.value)], t) : t);
  }
  /** Trae de la biblioteca una acción que usa la frase. */
  private bring(name: string, path: string): Token {
    const { location } = this.line[0];
    if (!this.uses.some(u => u.names[0].name === name)) this.uses.push({ names: [{ name, location }], path, location });
    return put(name, this.line[0]);
  }

  /** La forma corta de esta línea, o nada si ya está en esa forma. */
  short(): Token[] | undefined {
    const [first, second] = this.line;
    if (first.kind !== "WORD") return undefined;
    if (isWord(first, ...ARTICLES) && second?.kind === "WORD" && isPunct(this.line[2], "(")) return this.field();
    if (this.take("para", "cada")) return this.each();
    if (this.take("cuando", "alguien")) return this.when();
    if (this.at("si", "falla", "por", "un|una")) return [first, second, ...this.line.slice(4)];
    if (this.at("no", "hagamos", "nada")) return this.line.slice(2);
    if (this.at("funcion") && second?.kind === "WORD") return [put("acción", first), ...this.line.slice(1)];

    const word = key(first.value);
    const action = Object.hasOwn(VERBS, word) ? VERBS[word] : undefined;
    if (!action) return this.unknown(word);
    if (this.isOther(action, word)) return undefined;
    this.i = 1;
    const to = this.sentence(action);
    if (!this.ended) this.bad("sobra algo al final de la frase", "cada frase va en su propia línea");
    return to;
  }

  /** "sumar(2, 3)" llama a una acción, y "sumar = 1" es un error que explica el parser. */
  private isOther(action: string, word: string): boolean {
    const next = this.line[1];
    if (!next) return !["cortar", "seguir", "intentar"].includes(action) && !/mos$/.test(word);
    if (next.kind !== "PUNCT") return false;
    if ("=.".includes(next.value) || (next.value === ":" && action !== "intentar")) return true; // "mostremos: texto" es un campo
    if (next.value === "[") return !/mos$/.test(word);
    if (next.value !== "(") return false;
    if (["mostrar", "devolver", "fallar", "permitir", "publicar", "comprobar"].includes(action)) return false; // mostremos (a + b)
    const after = this.line[closing(this.line, 1) + 1];
    return !after || isPunct(after, ".") || isPunct(after, "[") || isPunct(after, "(");
  }

  private unknown(word: string): undefined {
    const next = this.line[1];
    if (next && next.kind === "PUNCT") return undefined;
    const right = Object.entries(MEANT).find(([other]) => fold(other) === word)?.[1]
      ?? (/(emos|amos|imos)$/.test(word) ? suggest(word, Object.keys(VERBS))?.match(/"(.*)"/)?.[1] : undefined);
    if (!right) {
      if (/(emos|amos|imos)$/.test(word) && next) this.bad(`"${this.line[0].value}" no empieza ninguna frase`, `las frases empiezan con: ${["creemos", "armemos", "mostremos", "cambiemos", "agreguemos", "preguntemos"].join(", ")}...`);
      return undefined;
    }
    const example = this.line.slice(1, 3).every(t => t.kind === "WORD") ? this.line.slice(1, 3).map(t => ` ${t.value}`).join("") : "";
    return this.bad(`"${this.line[0].value}" no empieza ninguna frase`, `¿Quisiste decir "${right}${example}"?`);
  }

  private sentence(action: string): Token[] {
    const line = this.line;
    switch (action) {
      case "crear": return this.create();
      case "usar": {
        const help = 'se escribe: traigamos hoy de "fechas"';
        if (this.take("todo", "de")) return [...this.new("usar"), ...this.value(help)];
        return [...this.new("usar"), ...this.value(help).map(t => isWord(t, "y") ? put(",", t) : t)];
      }
      case "mostrar": return [...this.new("mostrar"), ...this.value('se escribe: mostremos "Hola"')];
      case "devolver": return [...this.new("devolver"), ...this.rest()];
      case "fallar": {
        this.take("con") && this.take("el", "motivo");
        return [...this.new("fallar"), ...this.value('se escribe: fallemos con "motivo"')];
      }
      case "cambiar": {
        const help = "se escribe: cambiemos total a 10";
        return [...this.new("cambiar"), ...this.until([this.find(["a"]) < 0 ? "por" : "a"], help, false), ...this.new("a"), ...this.value(help)];
      }
      case "agregar": return [...this.new("agregar"), ...this.rest()];
      case "quitar": return [...this.new("quitar"), ...this.rest()];
      case "sumar": case "restar": {
        const [sign, link, help] = action === "sumar" ? ["+", "a", "se escribe: sumemos 1 a total"] : ["-", "de", "se escribe: restemos 1 de total"];
        const amount = this.until([link], help);
        const target = this.value(help);
        return [...this.new("cambiar"), ...target, ...this.new("a"), ...target, ...this.new(sign), ...this.wrap(amount)];
      }
      case "preguntar": {
        const help = 'se escribe: preguntemos "¿Cómo te llamás?" y guardemos la respuesta en nombre';
        const question = this.until(["y", "guardemos", "la", "respuesta", "en"], help);
        const name = this.name(help);
        let ask = "preguntar";
        if (this.take("como")) {
          this.take("un"); this.take("numero");
          if (this.at("entero") || this.at("decimal")) ask = `preguntar_${key(this.line[this.i++].value)}`;
          else this.bad("falta decir qué número es", `puede ser entero o decimal: ... en ${name.value} como entero`);
        }
        return [...this.new("fijo"), name, ...this.new("=", ask, "("), ...question, ...this.new(")")];
      }
      case "repetir": return [...this.new("repetir"), ...this.rest()];
      case "ordenar": return this.sort();
      case "intentar": return [...this.new("intentar"), ...this.rest()];
      case "cortar": return [...this.new("cortar"), ...this.rest()];
      case "seguir": return [...this.new("seguir"), ...this.rest()];
      case "comprobar": {
        this.take("que");
        return [...this.new("comprobar"), ...this.value("se escribe: comprobemos que doble(2) == 4")];
      }
      case "escuchar": {
        this.take("en"); this.take("el"); this.take("puerto");
        return [...this.new("escuchar"), ...this.value("se escribe: escuchemos en el puerto 3000")];
      }
      case "publicar": {
        this.take("la", "carpeta");
        return [...this.new("publicar"), ...this.value('se escribe: publiquemos la carpeta "publico"')];
      }
      case "permitir": return [...this.new("permitir"), ...this.value('se escribe: permitamos "https://mi-front.com"')];
      case "borrar": {
        const help = 'se escribe: borremos el archivo "viejo.txt"';
        if (!this.take("el", "archivo")) this.bad("falta decir qué borrar", `${help}; para sacar algo de una lista está: quitemos lista[0]`);
        return [this.bring("borrar_archivo", "archivos"), ...this.new("("), ...this.value(help), ...this.new(")")];
      }
      case "escribir": {
        const help = 'se escribe: escribamos "hola" en el archivo "notas.txt"';
        if (this.find(["en", "el", "archivo"]) < 0) this.bad("falta decir dónde escribirlo", `${help}; para verlo en la pantalla está: mostremos`, line[0]);
        const text = this.until(["en", "el", "archivo"], help);
        return [this.bring("escribir_archivo", "archivos"), ...this.new("("), ...this.value(help), ...this.new(","), ...text, ...this.new(")")];
      }
      case "leer": {
        const help = 'se escribe: leamos el archivo "notas.txt" y guardemos el texto en notas';
        if (!this.take("el", "archivo")) this.bad("falta decir qué leer", help);
        const file = this.until(["y", "guardemos", "el", "texto", "en"], help);
        return [...this.new("fijo"), this.name(help), ...this.new("="), this.bring("leer_archivo", "archivos"), ...this.new("("), ...file, ...this.new(")")];
      }
      default: return this.respond();
    }
  }

  /** Entre paréntesis, si adentro hay algo que se calcula después de una suma. */
  private wrap(value: Token[]): Token[] {
    return outside(value).some(i => LOOSE(value[i])) ? [...this.new("("), ...value, ...this.new(")")] : value;
  }

  // ---------- creemos, armemos ----------

  private create(): Token[] {
    if (!this.take("un") && !this.take("una")) this.bad("falta decir qué crear", `por ejemplo: ${this.line[0].value} un dato total que empieza en 0`);
    const what = this.here;
    if (this.take("dato")) return this.data();
    if (this.at("lista", "de")) return this.collection("[", "]");
    if (this.at("diccionario")) return this.collection("{", "}");
    if (this.take("lista")) return this.filtered();
    if (this.take("funcion") || this.take("accion")) return this.action();
    if (this.take("estructura")) return this.definition("estructura", ["que", "tiene"], "armemos una estructura Producto que tiene:");
    if (this.take("tipo")) return this.definition("opciones", ["que", "puede", "ser"], "armemos un tipo Pago que puede ser:");
    if (this.take("prueba")) return [...this.new("prueba"), ...this.rest()];
    const near = what.kind === "WORD" ? suggest(what.value, THINGS)?.match(/"(.*)"/)?.[1] : undefined;
    return this.bad(`no se puede crear "${what.value}"`, near ? `¿Quisiste decir "${near}"?` : `se puede crear: ${THINGS.join(", ")}`, what);
  }

  /** ", guardado en "x.json"" al final. */
  private saved(): Token[] {
    const spot = this.find(["guardado|guardada", "en"]);
    if (spot < 0 || spot + 3 !== this.line.length || this.line[spot + 2].kind !== "STRING") return [];
    const file = this.line.splice(spot).at(-1)!;
    if (isPunct(this.line.at(-1), ",")) this.line.pop();
    return [...this.new("guardado", "en"), file];
  }

  /** "y no cambia" al final. */
  private unchanging(): boolean {
    const found = isWord(this.line.at(-1), "cambia") && isWord(this.line.at(-2), "no") && isWord(this.line.at(-3), "y");
    if (found) this.line.splice(-3);
    return found;
  }

  private data(): Token[] {
    const help = "se escribe: creemos un dato total que empieza en 0";
    let fixed = this.take("fijo");
    const saved = this.saved();
    if (this.unchanging()) fixed = true;
    const name = this.name(help);
    const type = isPunct(this.here, "(") ? this.parens() : undefined;
    this.take("que");
    if (this.take("vale")) fixed = true; // lo que vale, vale siempre; lo que empieza en algo, puede cambiar
    else if (!this.take("empieza", "en") && !this.take("empieza", "con")) this.bad(`falta decir cuánto vale "${name.value}"`, help);
    return [...this.new(fixed ? "fijo" : "dato"), name, ...(type ? [...this.new(":"), ...type] : []), ...this.new("="), ...this.value(help), ...saved];
  }

  /** El tipo entre paréntesis. */
  private parens(): Token[] {
    const end = closing(this.line, this.i);
    this.i++;
    const type = this.type(end);
    this.i++;
    return type;
  }

  /** una lista de textos llamada nombres, un diccionario de texto a entero llamado edades */
  private collection(open: string, close: string): Token[] {
    const list = open === "[";
    const help = list ? "se escribe: creemos una lista de textos llamada nombres" : "se escribe: creemos un diccionario de texto a entero llamado edades";
    const saved = this.saved();
    let fixed = this.unchanging();
    const spot = this.find(["llamada|llamado"], false);
    if (spot < 0) this.bad("falta decir cómo se llama", help, this.line.at(-1));
    const type = this.type(spot);
    this.i++;
    const name = this.name(help);
    let value = this.new(open, close);
    if (!this.ended) {
      this.take("que");
      if (this.take("vale")) fixed = true;
      else if (!this.take("empieza", "con") && !this.take("empieza", "en") && !this.take("con")) this.bad("sobra algo al final de la frase", `si ya tiene elementos se escribe: ... ${name.value} que empieza con ${list ? '["Ana"]' : '{"Ana": 30}'}`);
      value = this.value(help);
    }
    return [...this.new(fixed ? "fijo" : "dato"), name, ...this.new(":"), ...type, ...this.new("="), ...value, ...saved];
  }

  /** una lista baratos con cada p de productos que cumpla: p.precio < 1000   o   una lista dobles con x * 2 por cada x de xs */
  private filtered(): Token[] {
    const help = "se escribe: armemos una lista baratos con cada producto de productos que cumpla: producto.precio < 1000";
    const name = this.name(help);
    if (!this.take("con")) this.bad("falta decir de qué es la lista, o de dónde sale", `vacía se escribe: creemos una lista de textos llamada ${name.value}; con lo que hay en otra: ${help.slice(12)}`);
    const start = [...this.new("fijo"), name, ...this.new("=")];
    if (this.take("cada")) {
      const item = this.name(help);
      if (!this.take("de") && !this.take("en")) this.bad("falta decir de qué lista", help);
      const from = this.until(["que", "cumpla|cumple"], help, false);
      if (isPunct(this.here, ":")) this.i++;
      return [...start, this.bring("filtrar", "listas"), ...this.new("("), ...from, put(",", item), put("con", item), item, put(":", item), ...this.value(help), ...this.new(")")];
    }
    const other = "se escribe: armemos una lista dobles con n * 2 por cada n de numeros";
    const result = this.until(["por", "cada"], other, false);
    const item = this.name(other);
    if (!this.take("de") && !this.take("en")) this.bad("falta decir de qué lista", other);
    return [...start, this.bring("convertir", "listas"), ...this.new("("), ...this.value(other), put(",", item), put("con", item), item, put(":", item), ...result, ...this.new(")")];
  }

  private definition(word: string, link: string[], help: string): Token[] {
    const name = this.until(link, `se escribe: ${help}`, false);
    return [...this.new(word), ...name, ...this.rest()];
  }

  /** una función saludar que recibe un nombre (texto) y devuelve un texto y puede fallar: */
  private action(): Token[] {
    const help = "se escribe: armemos una función saludar que recibe un nombre (texto) y devuelve un texto:";
    const name: Token[] = [this.name(help)]; // y "de A a B", si vale para varios tipos
    while (!this.ended && !this.at("que") && !isPunct(this.here, ":")) name.push(this.line[this.i++]);
    const out = [...this.new("acción"), ...name, ...this.new("(")];
    this.take("que");
    if (this.take("no", "recibe", "nada")) { /* sin parámetros */ }
    else if (this.take("recibe")) {
      do {
        if (!isPunct(out.at(-1), "(")) out.push(...this.new(","));
        out.push(...this.parameter(help));
      } while (this.another());
    }
    out.push(...this.new(")"));
    const link = () => { if (isPunct(this.here, ",") && !this.ended) this.i++; this.take("y"); };
    const facts = [["puede", "fallar"], ["usa"], ["no", "usa"]]; // lo que puede venir después de lo que devuelve
    link();
    if (this.take("devuelve")) {
      this.take(ARTICLES.join("|"));
      const end = [...facts.map(f => this.find(f, false)), this.line.findIndex((t, n) => n >= this.i && isPunct(t, ":"))].filter(n => n >= 0);
      let to = end.length ? Math.min(...end) : this.line.length;
      if (isWord(this.line[to - 1], "y")) to--;
      if (isPunct(this.line[to - 1], ",")) to--;
      out.push(...this.new("devuelve"), ...this.type(to));
    }
    let fails = false;
    let permits: Token[] | undefined;
    for (link(); !this.ended; link()) {
      if (this.take("puede", "fallar")) fails = true;
      else if (this.take("no", "usa", "nada")) permits = this.new("nada");
      else if (this.take("usa")) permits = this.permits();
      else break;
    }
    if (fails) out.push(...this.new("o", "falla"));
    if (permits) out.push(...this.new("usa"), ...permits);
    if (!isPunct(this.here, ":")) this.bad("la frase no se entiende desde acá", help);
    return [...out, ...this.rest()];
  }

  /** archivos, internet y preguntas; antes de una "i" va "e". */
  private permits(): Token[] {
    const out: Token[] = [];
    while (this.here.kind === "WORD" && !this.ended) {
      out.push(...(out.length ? this.new(",") : []), this.line[this.i++]);
      const next = this.i + (isPunct(this.here, ",") ? 1 : 0);
      const word = next + (isWord(this.line[next], "y", "e") ? 1 : 0);
      if (word === this.i || isWord(this.line[word], "puede", "no")) break;
      this.i = word;
    }
    return out;
  }

  /** ¿Sigue otro parámetro? Saltea la coma o la "y". */
  private another(): boolean {
    let next = this.i;
    if (isPunct(this.line[next], ",")) next++;
    if (isWord(this.line[next], "y")) next++;
    if (next === this.i) return false;
    const start = next;
    if (isWord(this.line[next], ...ARTICLES)) next++;
    if (this.line[next]?.kind !== "WORD" || !isPunct(this.line[next + 1], "(")) return false;
    this.i = start;
    return true;
  }

  /** un stock (entero) que empieza en 0 */
  private parameter(help: string): Token[] {
    this.take(ARTICLES.join("|"));
    const name = this.name(help);
    if (!isPunct(this.here, "(")) this.bad(`falta el tipo de "${name.value}"`, `va entre paréntesis: un ${name.value} (texto)`, name, "N203");
    const out = [name, ...this.new(":"), ...this.parens()];
    if (!this.take("que", "empieza", "en") && !this.take("que", "empieza", "con")) return out;
    let end = this.i;
    for (const spot of outside(this.line, this.i)) {
      const [a, b, c] = this.line.slice(spot, spot + 3);
      if (isPunct(a, ":") || (isWord(a, "y") && (isWord(b, "devuelve", "puede", "usa") || (isWord(b, "no") && isWord(c, "usa")))) || ((isPunct(a, ",") || isWord(a, "y")) && (isWord(b, ...ARTICLES) || isPunct(c, "(") || isWord(b, "devuelve", "puede", "usa")))) break;
      end = spot + 1;
      if ("([{".includes(a.value) && a.kind === "PUNCT") end = closing(this.line, spot) + 1;
    }
    return [...out, ...this.new("="), ...this.rest(end)];
  }

  /** Un campo de una estructura. */
  private field(): Token[] {
    const out = this.parameter("se escribe: un nombre (texto)");
    if (!this.ended) this.bad("sobra algo después del campo", "cada campo va en su propia línea: un precio (entero) que empieza en 0");
    return out;
  }

  // ---------- las demás ----------

  /** para cada nombre de nombres:   para cada i desde 1 hasta 10: */
  private each(): Token[] {
    const out = [...this.new("por", "cada")];
    const link = this.line.findIndex((t, n) => n > 1 && isWord(t, "de", "en", "desde"));
    if (link < 0) return [...out, ...this.rest()];
    return [...out, ...this.line.slice(2, link), isWord(this.line[link], "de") ? put("en", this.line[link]) : this.line[link], ...this.line.slice(link + 1)];
  }

  /** cuando alguien entre a "/productos":   cuando alguien mande un formulario a "/anotar" con pedido: */
  private when(): Token[] {
    const help = 'se escribe: cuando alguien entre a "/productos":  o  cuando alguien mande un formulario a "/anotar" con pedido:';
    let method = "GET";
    if (!this.take("entre", "a")) {
      if (!this.take("mande")) this.bad("falta decir qué hace esa persona", help);
      method = "POST";
      if (!this.take("un", "formulario", "a") && !this.take("datos", "a") && !this.take("algo", "a")) this.bad("falta decir qué manda", help);
    }
    const route = this.here;
    if (route.kind !== "STRING" || this.ended) this.bad("falta la dirección, entre comillas", help);
    this.i++;
    const [first, ...others] = route.parts!;
    const parts = typeof first === "string" ? [`${method} ${first}`, ...others] : [`${method} `, first, ...others];
    return [...this.new("atender"), { ...route, value: `"${method} ${route.value.slice(1)}`, parts }, ...this.rest()];
  }

  /** ordenemos productos por precio, de mayor a menor */
  private sort(): Token[] {
    const help = "se escribe: ordenemos productos por precio, de mayor a menor";
    let down = false;
    const order = this.find(["de", "mayor|menor", "a", "mayor|menor"]);
    if (order >= 0 && order + 4 === this.line.length) {
      down = isWord(this.line[order + 1], "mayor");
      this.line.splice(order);
      if (isPunct(this.line.at(-1), ",")) this.line.pop();
    }
    const by = this.find(["por"]);
    const list = this.rest(by < 0 ? this.line.length : by);
    if (!list.length) this.bad("falta decir qué ordenar", help);
    let sorted = [...list];
    if (by >= 0) {
      this.i++;
      const field = this.value(help);
      sorted = [this.bring("ordenar_por", "listas"), ...this.new("("), ...list, ...this.new(",", "con", "cada_uno", ":", "cada_uno", "."), ...field, ...this.new(")")];
    } else sorted = [this.bring("ordenar", "listas"), ...this.new("("), ...list, ...this.new(")")];
    if (down) sorted = [this.bring("invertir", "listas"), ...this.new("("), ...sorted, ...this.new(")")];
    return [...this.new("cambiar"), ...list, ...this.new("a"), ...sorted];
  }

  /** respondamos con la página "<h1>Hola</h1>"   respondamos con json(...) */
  private respond(): Token[] {
    const help = 'se escribe: respondamos con la página "<h1>Hola</h1>"';
    if (!this.take("con")) this.bad("falta decir con qué responder", help);
    const block = this.at("la") ? this.line[this.i + 1] : undefined;
    if (block?.block && key(block.value) === "pagina") { // "la página:" y abajo lo que lleva
      this.i += 2;
      return [...this.new("devolver"), { ...block, value: "html" }];
    }
    if (!this.take("la", "pagina")) return [...this.new("devolver"), ...this.value(help)];
    const page = this.here;
    if (this.ended || page.kind !== "STRING") return [...this.new("devolver"), ...this.value(help)];
    if (this.i + 1 < this.line.length) this.bad("sobra algo después de la página", help, this.line[this.i + 1]);
    this.i++;
    const { file, line, column } = page.location;
    const { tokens, diagnostics } = lexLine(`html ${page.value}`, file, line, 0, column - 6);
    if (diagnostics.length) throw new NovaError(diagnostics[0]);
    return [...this.new("devolver"), tokens[0]];
  }
}

// ---------- de la forma corta a la natural ----------

/** Pasa a la forma natural las instrucciones que tienen una. El resultado dice lo mismo que el original. */
export function toNatural(source: string, tokens: Token[]): Change[] {
  const text = placesOf(source);
  const changes: Change[] = [];
  const blocks: string[] = []; // qué abrió cada bloque: "atender", "estructura"...
  const hidden = new Map<string, number>(); // cuántas veces se fue de la vista cada acción de la biblioteca
  const uses: Token[][] = [];
  const own = namesOfOthers(tokens);
  const brought: UseNode[] = []; // lo que ya traen las frases que hay
  let opener = "";
  const lines: Token[][] = [];
  let line: Token[] = [];
  const close = () => {
    if (!line.length) return;
    lines.push(line);
    opener = line[0].kind === "WORD" ? key(line[0].value) : "";
    if (opener === "usar" || VERBS[opener] === "usar") uses.push(line);
    const out: string[] = [];
    let natural = new Reverse(line, blocks, out, own).natural();
    const phrase = short(line, brought);
    if (phrase && isWord(line[2], "dato")) { // "creemos un dato x que vale filtrar(...)" tiene una frase mejor
      const better = new Reverse(phrase, blocks, out, own).natural();
      if (isWord(better?.[0], "preguntemos", "leamos") || isWord(better?.[2], "lista")) natural = better;
      else out.length = 0;
    }
    if (natural && !losesNote({ from: line, to: natural }, text)) {
      changes.push({ from: line, to: natural });
      for (const name of out) hidden.set(name, (hidden.get(name) ?? 0) + 1);
    }
    line = [];
  };
  for (const token of tokens) {
    if (token.kind === "INDENT") blocks.push(opener);
    else if (token.kind === "DEDENT") blocks.pop();
    else if (token.kind === "LINE" || token.kind === "EOF") close();
    else line.push(token);
  }
  // Lo que las frases traen solas no hace falta traerlo.
  for (const use of uses) {
    let change = changes.find(c => c.from === use);
    const names = outside(use, 1).filter(i => use[i].kind === "WORD" && !isWord(use[i], "de", "y"));
    const extra = names.filter(i => {
      const times = lines.reduce((sum, l) => sum + (l === use ? 0 : l.filter(t => t.kind === "WORD" && fold(t.value) === fold(use[i].value)).length), 0);
      return times === (hidden.get(fold(use[i].value)) ?? 0) && (times > 0 || brought.some(u => fold(u.names[0].name) === fold(use[i].value)));
    });
    if (!extra.length || isWord(use[1], "todo") || !fromLibrary(use)) continue;
    if (!change) changes.push(change = { from: use, to: use });
    const left = names.filter(i => !extra.includes(i)).map(i => use[i]);
    change.to = left.length ? [put("traigamos", use[0]), ...listed(left), ...use.slice(names.at(-1)! + 1)] : [];
  }
  changes.sort((a, b) => a.from[0].location.line - b.from[0].location.line);
  return changes;
}

/** La forma corta de una frase, si es una y está bien. */
function short(line: Token[], uses: UseNode[]): Token[] | undefined {
  try {
    return new Phrase([...line], uses).short();
  } catch (error) {
    if (error instanceof NovaError) return undefined;
    throw error;
  }
}

const fromLibrary = (use: Token[]): boolean => ['"listas"', '"archivos"'].includes(use.at(-1)!.value);
/** Las acciones del programa, y las que trae de otros archivos: una frase nunca las usa. */
function namesOfOthers(tokens: Token[]): Set<string> {
  const names = new Set<string>();
  eachLine(tokens, [], line => {
    const theirs = isWord(line[0], "accion", "funcion") ? line.slice(1, 2) : isWord(line[0], "usar") && !fromLibrary(line) ? line.slice(1, -2) : [];
    for (const t of theirs) names.add(fold(t.value));
    return line;
  });
  return names;
}

/** a, b y c */
const listed = (names: Token[], last = "y"): Token[] => names.flatMap((n, i) => i === 0 ? [n] : [put(i === names.length - 1 ? last : ",", n), n]);
const SINGLE = ["dia", "mapa", "problema", "tema", "sistema", "programa", "idioma", "clima", "planeta", "poema", "esquema", "cometa", "turista", "deportista"];
/** ¿"un", "una", "unos" o "unas"? Por cómo termina la palabra. */
const article = (name: string, many = false): string => {
  const word = key(name).split("_")[0];
  const one = word.replace(/(?<=[aeo])s$/, "");
  const several = one !== word && (many || /[ao]s$/.test(word));
  const feminine = !SINGLE.includes(one) && /..a$|(cion|sion|dad|tud)e?$/.test(one) || one === "clave";
  return several ? feminine ? "unas" : "unos" : feminine ? "una" : "un";
};
const MANY: Record<string, string> = { texto: "textos", entero: "enteros", decimal: "decimales", booleano: "booleanos", lista: "listas", diccionario: "diccionarios" };

/** nombres.filtrar(con n: ...) es filtrar(nombres, con n: ...), que tiene su frase. */
export function undotted(value: Token[], own = new Set<string>()): Token[] {
  const dot = outside(value).findLast(i => isPunct(value[i], ".")) ?? -1;
  const name = value[dot + 1];
  if (dot < 1 || !isWord(name, "filtrar", "convertir") || own.has(key(name.value)) || !isPunct(value[dot + 2], "(") || !isWord(value[dot + 3], "con")
    || closing(value, dot + 2) !== value.length - 1 || outside(value).some(i => i < dot && LOOSE(value[i]))) return value;
  return [name, value[dot + 2], ...value.slice(0, dot), put(",", name), ...value.slice(dot + 3)];
}

class Reverse {
  constructor(private readonly line: Token[], private readonly blocks: string[], private readonly hidden: string[], private readonly own: Set<string>) {}

  private new(...values: string[]): Token[] { return values.map(v => put(v, this.line[0])); }
  private spot(value: string, from = 1): number { return outside(this.line, from).find(i => isPunct(this.line[i], value) || isWord(this.line[i], value)) ?? -1; }
  /** Esa acción de la biblioteca ya no se escribe: la trae la frase. */
  private hide(...names: string[]): void { this.hidden.push(...names); }

  natural(): Token[] | undefined {
    const { line } = this;
    const [first, second] = line;
    if (first.kind !== "WORD") return undefined;
    // Un tipo que se llama "textos" se confundiría con el plural de "texto".
    if (line.some((t, i) => t.kind === "WORD" && Object.hasOwn(PLURALS, fold(t.value)) && (isPunct(line[i - 1], ":") || isWord(line[i - 1], "de", "a", "devuelve", "opcional")))) return undefined;
    if (this.blocks.at(-1) === "estructura" && isPunct(second, ":")) return this.parameter(line);
    const rest = line.slice(1);
    const called = !this.own.has(key(first.value)) && isPunct(second, "(") && closing(line, 1) === line.length - 1 ? this.args(line, 1) : undefined;
    switch (key(first.value)) {
      case "borrar_archivo":
        if (called?.length !== 1) return undefined;
        this.hide("borrar_archivo");
        return [...this.new("borremos", "el", "archivo"), ...called[0]];
      case "escribir_archivo":
        if (called?.length !== 2) return undefined;
        this.hide("escribir_archivo");
        return [...this.new("escribamos"), ...called[1], ...this.new("en", "el", "archivo"), ...called[0]];
    }
    if (!second && isWord(first, "nada")) return this.new("no", "hagamos", "nada");
    if (!second && !["cortar", "seguir"].includes(first.value)) return undefined;
    if (second?.kind === "PUNCT" && ["=", ".", ":"].includes(second.value) && first.value !== "intentar") return undefined;
    switch (key(first.value)) {
      case "usar": {
        const end = this.spot("de");
        if (end !== line.length - 2) return undefined;
        const names = outside(line, 1).filter(i => i < end && line[i].kind === "WORD").map(i => line[i]);
        return isWord(second, "todo") ? [...this.new("traigamos"), ...rest] : [...this.new("traigamos"), ...listed(names), ...line.slice(end)];
      }
      case "dato": case "fijo": return this.data();
      case "cambiar": return this.change();
      case "mostrar": return [...this.new("mostremos"), ...rest];
      case "agregar": return [...this.new("agreguemos"), ...rest];
      case "quitar": return [...this.new("quitemos"), ...rest];
      case "repetir": return [...this.new("repitamos"), ...rest];
      case "fallar": return [...this.new("fallemos", "con"), ...rest];
      case "cortar": return second ? undefined : this.new("cortemos");
      case "seguir": return second ? undefined : this.new("sigamos");
      case "intentar": return isPunct(second, ":") ? [...this.new("intentemos"), ...rest] : undefined;
      case "comprobar": return [...this.new("comprobemos", "que"), ...rest];
      case "prueba": return [...this.new("armemos", "una", "prueba"), ...rest];
      case "escuchar": return [...this.new("escuchemos", "en", "el", "puerto"), ...rest];
      case "publicar": return [...this.new("publiquemos", "la", "carpeta"), ...rest];
      case "permitir": return [...this.new("permitamos"), ...rest];
      case "si": return isWord(second, "falla") && line[2]?.kind === "WORD" && !isWord(line[2], "por") ? [first, second, ...this.new("por", "un"), ...line.slice(2)] : undefined;
      case "por": {
        const link = this.spot("en");
        if (!isWord(second, "cada") || (link < 0 && this.spot("desde") < 0)) return undefined;
        return [...this.new("para", "cada"), ...line.slice(2).map((t, i) => i + 2 === link ? put("de", t) : t)];
      }
      case "accion": case "funcion": return this.action();
      case "estructura": return [...this.new("armemos", "una"), first, ...line.slice(1, -1), ...this.new("que", "tiene"), line.at(-1)!];
      case "opciones": return [...this.new("armemos", "un", "tipo"), ...line.slice(1, -1), ...this.new("que", "puede", "ser"), line.at(-1)!];
      case "atender": {
        const [method, ...path] = second.value.slice(1).split(" ");
        if (second.kind !== "STRING" || path.length !== 1 || !["GET", "POST"].includes(method)) return undefined;
        return [...this.new("cuando", "alguien"), ...this.new(...(method === "GET" ? ["entre", "a"] : ["mande", "un", "formulario", "a"])), put(`"${path[0]}`, second), ...line.slice(2)];
      }
      case "devolver": {
        if (!this.blocks.includes("atender")) return undefined;
        if (second.kind !== "HTML" || line.length > 2) return [...this.new("respondamos", "con"), ...rest];
        return [...this.new("respondamos", "con", "la", "página"), ...(second.block ? [] : [put(second.value.slice(second.value.indexOf('"')), second)])];
      }
    }
    return undefined;
  }

  /** Lo que va adentro de los paréntesis que abren ahí, separado por las comas. */
  private args(line: Token[], open: number): Token[][] {
    const end = closing(line, open);
    if (end === open + 1) return [];
    const parts: Token[][] = [[]];
    const loose = new Set(outside(line, open + 1).filter(i => i < end));
    for (let i = open + 1; i < end; i++) {
      if (loose.has(i) && isPunct(line[i], ",")) parts.push([]);
      else parts.at(-1)!.push(line[i]);
    }
    if (!parts.at(-1)!.length) parts.pop(); // la coma del final
    return parts;
  }

  /** Si ese valor es solo una llamada a esa acción, lo que recibe. */
  private call(value: Token[], ...names: string[]): Token[][] | undefined {
    return isWord(value[0], ...names) && !this.own.has(key(value[0].value)) && isPunct(value[1], "(") && closing(value, 1) === value.length - 1 ? this.args(value, 1) : undefined;
  }

  private many([first, ...others]: Token[]): Token[] {
    return [Object.hasOwn(MANY, first.value) ? put(MANY[first.value], first) : first, ...others];
  }

  private data(): Token[] {
    const { line } = this;
    const fixed = isWord(line[0], "fijo");
    const equal = this.spot("=");
    const name = line[1];
    const type = isPunct(line[2], ":") ? line.slice(3, equal) : undefined;
    let value = line.slice(equal + 1);
    let where: Token | undefined;
    if (isWord(value.at(-3), "guardado") && isWord(value.at(-2), "en")) {
      where = value.at(-1);
      value = value.slice(0, -3);
    }
    const saved = (word: string): Token[] => where ? [...this.new(",", word, "en"), where] : [];

    const full = value.length > 2 ? [...this.new("que", ...(fixed ? ["vale"] : ["empieza", "con"])), ...value] : fixed ? this.new("que", "vale", ...value.map(v => v.value)) : [];
    if (type && isWord(type[0], "lista") && isWord(type[1], "de") && isPunct(value[0], "[") && closing(value, 0) === value.length - 1) {
      return [...this.new("creemos", "una", "lista", "de"), ...this.many(type.slice(2)), ...this.new("llamada"), name, ...full, ...saved("guardada")];
    }
    if (type && isWord(type[0], "diccionario") && isWord(type[1], "de") && isPunct(value[0], "{") && closing(value, 0) === value.length - 1) {
      return [...this.new("creemos", "un"), ...type, ...this.new("llamado"), name, ...full, ...saved("guardado")];
    }
    const typed = type ? [...this.new("("), ...type, ...this.new(")")] : [];
    if (!fixed) return [...this.new("creemos", "un", "dato"), name, ...typed, ...this.new("que", "empieza", "en"), ...value, ...saved("guardado")];

    if (!type) {
      const ask = this.call(value, "preguntar", "preguntar_entero", "preguntar_decimal");
      const kind = value[0].value.split("_")[1];
      if (ask?.length === 1) return [...this.new("preguntemos"), ...ask[0], ...this.new("y", "guardemos", "la", "respuesta", "en"), name, ...(kind ? this.new("como", kind) : [])];
      const file = this.call(value, "leer_archivo");
      if (file?.length === 1) {
        this.hide("leer_archivo");
        return [...this.new("leamos", "el", "archivo"), ...file[0], ...this.new("y", "guardemos", "el", "texto", "en"), name];
      }
      value = undotted(value, this.own);
      const made = this.call(value, "filtrar", "convertir");
      if (made?.length === 2 && isWord(made[1][0], "con") && isPunct(made[1][2], ":")) {
        const [from, [, item, , ...body]] = made;
        const start = [...this.new("armemos", "una", "lista"), name, ...this.new("con")];
        this.hide(key(value[0].value));
        if (isWord(value[0], "filtrar")) return [...start, ...this.new("cada"), item, ...this.new("de"), ...from, ...this.new("que", "cumpla", ":"), ...body];
        return [...start, ...body, ...this.new("por", "cada"), item, ...this.new("de"), ...from];
      }
    }
    const constant = value.length === 1 && !value[0].block && value[0].kind !== "WORD";
    return [...this.new("creemos", "un", "dato"), name, ...typed, ...this.new("que", "vale"), ...value, ...(constant ? this.new("y", "no", "cambia") : [])];
  }

  private change(): Token[] | undefined {
    const { line } = this;
    const link = outside(line, 2).find(i => isWord(line[i], "a"));
    if (link === undefined) return undefined;
    const target = line.slice(1, link);
    const value = line.slice(link + 1);
    const same = (a: Token[], b: Token[]) => a.length === b.length && a.every((t, i) => t.value === b[i].value);
    if (same(target, value.slice(0, target.length)) && ["+", "-"].includes(value[target.length]?.value)) {
      let amount = value.slice(target.length + 1);
      const simple = (part: Token[]) => part.length > 0 && !part.some(t => t.block) && outside(part).every(i => !LOOSE(part[i]));
      const inner = isPunct(amount[0], "(") && closing(amount, 0) === amount.length - 1 ? amount.slice(1, -1) : undefined;
      if (inner && !simple(inner)) amount = inner;
      else if (!simple(amount)) return [...this.new("cambiemos"), ...line.slice(1)];
      return value[target.length].value === "+" ? [...this.new("sumemos"), ...amount, ...this.new("a"), ...target] : [...this.new("restemos"), ...amount, ...this.new("de"), ...target];
    }
    const turned = this.call(value, "invertir");
    const sorted = turned?.length === 1 ? turned[0] : value;
    const [plain, by] = [this.call(sorted, "ordenar"), this.call(sorted, "ordenar_por")];
    const down = turned ? this.new(",", "de", "mayor", "a", "menor") : [];
    if (plain?.length === 1 && same(plain[0], target)) {
      this.hide("ordenar", ...(turned ? ["invertir"] : []));
      return [...this.new("ordenemos"), ...target, ...down];
    }
    if (by?.length === 2 && same(by[0], target) && isWord(by[1][0], "con") && isPunct(by[1][2], ":") && by[1][3]?.value === by[1][1].value && isPunct(by[1][4], ".") && by[1].length === 6) {
      this.hide("ordenar_por", ...(turned ? ["invertir"] : []));
      return [...this.new("ordenemos"), ...target, ...this.new("por"), by[1][5], ...down];
    }
    return [...this.new("cambiemos"), ...line.slice(1)];
  }

  /** nombre: texto = "Ana" → un nombre (texto) que empieza en "Ana" */
  private parameter(part: Token[]): Token[] | undefined {
    const equal = outside(part).find(i => isPunct(part[i], "=")) ?? part.length;
    if (!isPunct(part[1], ":") || equal < 3) return undefined;
    return [...this.new(article(part[0].value, isWord(part[2], "lista", "diccionario"))), part[0], ...this.new("("), ...part.slice(2, equal), ...this.new(")"), ...(equal < part.length ? [...this.new("que", "empieza", "en"), ...part.slice(equal + 1)] : [])];
  }

  private action(): Token[] | undefined {
    const { line } = this;
    const open = this.spot("(");
    if (open < 0 || line.slice(2, open).some(t => isWord(t, "que"))) return undefined;
    const params = this.args(line, open).map(p => this.parameter(p));
    if (params.some(p => !p)) return undefined;
    let after = line.slice(closing(line, open) + 1, -1);
    const uses = after.findIndex(t => isWord(t, "usa"));
    const permits = uses < 0 ? [] : after.slice(uses + 1).filter(t => t.kind === "WORD");
    if (uses >= 0) after = after.slice(0, uses);
    const fails = isWord(after.at(-1), "falla") && isWord(after.at(-2), "o");
    if (fails) after = after.slice(0, -2);
    const out = [...this.new("armemos", "una", "función"), ...line.slice(1, open)];
    const facts: Token[][] = [];
    if (params.length) facts.push([...this.new("recibe"), ...params.flatMap((p, i) => i === 0 ? p! : [...this.new(i === params.length - 1 ? "y" : ","), ...p!])]);
    if (after.length) {
      const type = after.slice(1);
      facts.push([...this.new("devuelve"), ...this.new(isWord(type[0], "accion") ? "una" : article(type[0].value)), ...type]);
    }
    if (fails) facts.push(this.new("puede", "fallar"));
    if (isWord(permits[0], "nada")) facts.push(this.new("no", "usa", "nada"));
    else if (permits.length) facts.push([...this.new("usa"), ...listed(permits, isWord(permits.at(-1), "internet") ? "e" : "y")]);
    return [...out, ...facts.flatMap((f, i) => [...this.new(i ? "y" : "que"), ...f]), line.at(-1)!];
  }
}

/** Lo que hay escrito desde el final de una palabra hasta el principio de otra, y dónde empieza y termina cada una. */
function placesOf(source: string) {
  const starts = [0];
  for (let i = source.indexOf("\n"); i >= 0; i = source.indexOf("\n", i + 1)) starts.push(i + 1);
  const from = ({ location: { line, column } }: Token) => starts[line - 1] + column - 1;
  const to = ({ location: { endLine, endColumn } }: Token) => starts[endLine - 1] + endColumn - 1;
  return { from, to, starts, between: (a: Token, b: Token) => source.slice(to(a), from(b)) };
}

/** Un comentario entre dos palabras que se separan se perdería: esa instrucción queda como está. */
function losesNote({ from, to }: Change, { between }: ReturnType<typeof placesOf>): boolean {
  const place = new Map(from.map((t, i) => [t, i]));
  const notes = (part: Token[]) => part.slice(1).filter((t, i) => place.has(t) && place.get(part[i]) === place.get(t)! - 1 && between(part[i], t).includes("#")).length;
  // Lo mismo si queda un renglón cortado afuera de los paréntesis.
  const cut = outside(to).some(i => i > 0 && place.has(to[i]) && place.get(to[i - 1]) === place.get(to[i])! - 1 && between(to[i - 1], to[i]).includes("\n"));
  return cut || notes(from) !== notes(to);
}

/** Escribe los cambios en el programa: lo que no se tocó queda igual, con sus comentarios. */
export function rewrite(source: string, changes: Change[]): string {
  const text = placesOf(source);
  let code = source;
  for (const change of [...changes].reverse()) {
    if (losesNote(change, text)) continue;
    const last = change.from.at(-1)!;
    let [start, end] = [text.from(change.from[0]), text.to(last)];
    if (!change.to.length) {
      const next = text.starts[last.location.endLine] ?? source.length;
      if (source.slice(end, next).trim()) continue; // tiene un comentario
      [start, end] = [text.starts[change.from[0].location.line - 1], next];
    }
    const place = new Map(change.from.map((t, i) => [t, i]));
    let written = "";
    change.to.forEach((token, i) => {
      const before = change.to[i - 1];
      const known = place.get(token);
      // Dos palabras que ya estaban juntas llevan en el medio lo mismo que antes.
      if (i) written += known !== undefined && place.get(before) === known - 1 ? text.between(before, token) : " ";
      written += known === undefined ? token.value : source.slice(text.from(token), text.to(token));
    });
    code = code.slice(0, start) + written + code.slice(end);
  }
  return code;
}
