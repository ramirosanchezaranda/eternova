import { isOptional } from "../types.js";
import { PERMITS } from "../permits.js";
import {
  NovaError, fail, fold, linesOf, suggest, type Diagnostic, type SourceLocation
} from "../diagnostics.js";
import type {
  ActionNode, BinaryOp, CaseNode, Contract, OptionNode, UnionNode, DictEntry, Expression, Limits, FieldValue, NovaType, Parameter, Permit, ProgramNode, Statement, StructNode, GivenName, GivenNode, TestNode, UseNode
} from "../ast/nodes.js";
import { foreign, foreignSign, isForeignInstruction } from "../foreign.js";
import { lex, lexLine, type CodePart, type Token } from "../lexer/lexer.js";
import { toShort, type Short } from "../natural.js";

export interface ParseResult {
  ast?: ProgramNode;
  diagnostics: Diagnostic[];
  tokens: Token[];
  /** El mismo programa en la forma corta. */
  short?: Short;
}

// Palabras que no pueden usarse como nombres (sin tildes: ver fold).
export const RESERVED = new Set([
  "programa", "dato", "fijo", "cambiar", "agregar", "mostrar", "accion", "estructura", "devolver", "requiere", "asegura",
  "si", "no", "sino", "mientras", "repetir", "por", "y", "o", "es", "verdadero", "falso", "resultado", "largo",
  "nada", "hay", "falta", "falla", "fallar", "intentar", "quitar", "usar", "atender", "escuchar", "segun"
]);
/** Las que son del lenguaje solo en su lugar: en los demás se pueden usar como nombres. */
export const CONTEXTUAL = new Set([
  "a", "archivos", "argumentos", "cada", "caso", "como", "comprobar", "con", "cortar", "de", "desde", "devuelve", "distinto", "en", "entorno", "entre", "guardado", "hasta", "igual", "internet",
  "mayor", "menor", "momento", "opciones", "permitir", "preguntas", "prueba", "publicar", "que", "respuestas", "seguir", "usa", "veces"
]);
const STATEMENTS = ["dato", "fijo", "cambiar", "agregar", "quitar", "mostrar", "acción", "estructura", "devolver", "si", "mientras", "repetir", "por cada", "intentar", "fallar", "atender", "escuchar", "publicar", "permitir", "prueba", "comprobar", "cortar", "seguir", "opciones", "según"];
const TYPES: Record<string, NovaType> = { texto: "texto", entero: "entero", decimal: "decimal", booleano: "booleano", html: "html" };
/** Palabras de otros lenguajes que van delante de un valor: el error recién se nota en lo que sigue. */
const PREFIXES = ["not", "new", "await", "lambda"];
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
/** Con qué puede empezar una prueba, y cómo se escribe. */
const GIVEN: Record<GivenName, string> = { respuestas: 'respuestas ["Ana", "30"]', argumentos: 'argumentos ["--todo"]', archivos: 'archivos {"notas.txt": "hola"}', entorno: 'entorno {"CLAVE": "abc"}', internet: 'internet {"https://api.com/hora": "12:30"}', momento: 'momento "2026-12-27 15:30"' };

class Parser {
  private index = 0;
  private depth = 0; // bloques abiertos: las acciones solo van en el nivel principal
  private testing = false;
  readonly diagnostics: Diagnostic[] = [];
  private readonly typeRefs: ProgramNode["typeRefs"] = [];
  /** Tipos variables de lo que se está leyendo. */
  private variables: string[] = [];

  constructor(private readonly tokens: Token[], private readonly lines: string[]) {}

  program(): ProgramNode {
    let name: string | undefined;
    if (this.word("programa")) {
      name = this.expect("STRING", "el nombre del programa entre comillas").value.slice(1, -1);
      this.endLine();
    }
    const uses = this.uses();
    const body = this.statements();
    return { name, uses, body, typeRefs: this.typeRefs };
  }

  /** usar a, b de "archivo.nova"   o   usar "archivo.nova" */
  private uses(): UseNode[] {
    const uses: UseNode[] = [];
    while (this.isWord("usar")) {
      const start = this.index;
      try {
        this.advance();
        const names: UseNode["names"] = [];
        if (!this.is("STRING")) {
          do {
            const { value, location } = this.name("el nombre de lo que querés usar");
            names.push({ name: value, location });
          } while (this.punct(","));
          this.expectWord("de", 'se escribe: usar nombre de "archivo.nova"');
        }
        const token = this.expect("STRING", "el nombre del archivo entre comillas");
        const [path] = token.parts!;
        if (token.parts!.length > 1 || typeof path !== "string") fail("N206", "el nombre del archivo no puede llevar valores", token.location);
        this.endLine();
        uses.push({ names, path, location: token.location });
      } catch (error) {
        this.note(error, start);
      }
    }
    return uses;
  }

  // ---------- instrucciones ----------

  private statements(): Statement[] {
    const body: Statement[] = [];
    while (!this.is("EOF") && !this.is("DEDENT")) {
      const start = this.index;
      try {
        body.push(this.statement());
      } catch (error) {
        this.note(error, start);
      }
    }
    return body;
  }

  private statement(): Statement {
    const token = this.current();
    const location = token.location;
    if (token.kind === "INDENT") fail("N201", "indentación inesperada", location, "este bloque no pertenece a ninguna instrucción");

    if (this.isWord("dato") || this.isWord("fijo")) {
      const mutable = fold(this.advance().value) === "dato";
      const name = this.name("el nombre del dato");
      const type = this.punct(":") ? this.type() : undefined;
      const limits = type && this.limits(type);
      const dashed = this.isPunct("-") && this.tokens[this.index + 1].kind === "WORD"; // mi-nombre
      this.expectPunct("=", dashed ? `un nombre no lleva guion medio: ${name.value}_${this.tokens[this.index + 1].value}` : "todo dato necesita un valor inicial");
      const value = this.expression();
      let saved: { path: string; location: SourceLocation } | undefined;
      if (this.word("guardado")) {
        this.expectWord("en", 'se escribe: guardado en "cuentas.json"');
        const file = this.expect("STRING", "el nombre del archivo entre comillas");
        if (file.parts!.length > 1 || typeof file.parts![0] !== "string") fail("N201", "el nombre del archivo no puede llevar valores", file.location);
        if (!mutable) fail("N201", "un dato fijo no se guarda: siempre vale lo mismo", file.location, 'declaralo con "dato"');
        if (this.depth > 0) fail("N202", "los datos guardados se declaran en el nivel principal", file.location, "sacalo fuera de este bloque");
        if (!type) fail("N203", `falta el tipo de "${name.value}"`, name.location, `un dato guardado lo necesita, por ejemplo: dato ${name.value}: diccionario de texto a entero = {} guardado en "${file.parts![0]}"`);
        saved = { path: file.parts![0] as string, location: file.location };
      }
      this.endLine();
      return { kind: "Declare", name: name.value, mutable, type, ...(limits && { limits }), value, saved, location: name.location };
    }
    if (this.word("cambiar")) {
      const target = this.place();
      this.expectWord("a", "se escribe: cambiar nombre a valor");
      const value = this.expression();
      this.endLine();
      return { kind: "Change", target, value, location };
    }
    if (this.word("agregar")) {
      const value = this.expression();
      this.expectWord("a", "se escribe: agregar valor a lista");
      const target = this.place();
      this.endLine();
      return { kind: "Append", target, value, location };
    }
    if (this.word("quitar")) {
      const target = this.place();
      if (target.kind !== "Index") fail("N201", "falta decir qué quitar", target.location, 'se escribe: quitar notas[0] o quitar edades["Ana"]');
      this.endLine();
      return { kind: "Remove", target, location };
    }
    if (this.word("fallar")) {
      const value = this.expression();
      this.endLine();
      return { kind: "Fail", value, location };
    }
    if (this.word("intentar")) {
      const body = this.block();
      if (!this.isWord("si") || !this.isWord("falla", 1)) {
        fail("N201", 'falta "si falla:" después de "intentar"', this.current().location, "escribí qué hacer si algo falla, con la misma indentación que intentar");
      }
      this.advance(); this.advance();
      const error = this.is("WORD") ? this.name("el nombre del error").value : undefined;
      return { kind: "Try", body, error, handler: this.block(), location };
    }
    if (this.word("mostrar")) {
      const value = this.expression();
      this.endLine();
      return { kind: "Print", value, location };
    }
    if (this.word("devolver")) {
      const value = this.is("LINE") ? undefined : this.expression();
      this.endLine();
      return { kind: "Return", value, location };
    }
    if (this.isWord("accion")) return this.action();
    if (this.isWord("atender")) return this.route();
    if (this.word("escuchar")) {
      if (this.depth > 0) fail("N202", "escuchar va en el nivel principal", location, "ponelo al final del programa, sin indentación");
      const port = this.expression();
      const address = this.word("en") ? this.expression() : undefined;
      this.endLine();
      return { kind: "Listen", port, address, location };
    }
    if (this.isWord("usar")) fail("N201", '"usar" va al principio del archivo', location, "movelo arriba de todo, antes de las demás instrucciones");
    if (this.isWord("estructura")) return this.struct();
    if (this.isWord("opciones") && this.tokens[this.index + 1].kind === "WORD") return this.union();
    if (this.word("segun")) return this.match(location);
    if (this.isElse()) fail("N201", '"si no" sin un "si" antes', location, "tiene que ir justo después del bloque del si, con la misma indentación");
    if (this.isWord("si") && this.isWord("falla", 1)) fail("N201", '"si falla" sin un "intentar" antes', location, "tiene que ir justo después del bloque de intentar, con la misma indentación");
    if (this.word("si")) return this.conditional(location);
    if (this.word("mientras")) {
      const condition = this.expression();
      return { kind: "While", condition, body: this.block(), location };
    }
    if (this.word("repetir")) {
      // "con veces:" parece una acción corta, pero acá es un dato que se llama "con".
      const count = this.isWord("con") && this.isWord("veces", 1) ? this.place() : this.expression();
      this.expectWord("veces", "se escribe: repetir 3 veces:");
      return { kind: "Repeat", count, body: this.block(), location };
    }
    if (this.word("por")) {
      this.expectWord("cada", "se escribe: por cada elemento en lista:");
      const name = this.name("el nombre del elemento");
      if (this.word("desde")) {
        const from = this.expression();
        this.expectWord("hasta", "se escribe: por cada i desde 1 hasta 10:");
        const to = this.expression();
        let step: Expression | undefined;
        if (this.word("de")) {
          this.expectWord("a", "se escribe: por cada i desde 1 hasta 10 de a 2:");
          step = this.expression();
        }
        return { kind: "Count", name: name.value, from, to, step, body: this.block(), location: name.location };
      }
      const valueName = this.punct(",") ? this.name("el nombre del valor").value : undefined;
      this.expectWord("en", "se escribe: por cada elemento en lista:");
      const list = this.expression();
      if (this.isWord("hasta")) fail("N201", 'se esperaba ":"', this.current().location, `para contar se escribe: por cada ${name.value} desde 1 hasta 10:`);
      return { kind: "ForEach", name: name.value, valueName, list, body: this.block(), location: name.location };
    }
    if (this.isWord("requiere") || this.isWord("asegura")) {
      fail("N201", `"${token.value}" va al principio de una acción`, location);
    }

    const next = this.tokens[this.index + 1];
    if ((this.isWord("cortar") || this.isWord("seguir")) && next?.kind === "LINE") {
      const kind = fold(this.advance().value) === "cortar" ? "Break" : "Continue";
      this.endLine();
      return { kind, location };
    }
    if (this.isWord("nada") && next?.kind === "LINE") {
      this.advance();
      this.endLine();
      return { kind: "Pass", location };
    }
    // Son palabras del lenguaje solo acá: seguidas de "(" o "=", son algo del programa que se llama así.
    const named = next?.kind === "PUNCT" && ["(", ".", "[", "="].includes(next.value);
    if ((this.isWord("publicar") || this.isWord("permitir")) && !named) {
      const word = fold(this.advance().value);
      if (this.depth > 0) fail("N202", `${word} va en el nivel principal`, location, "sacalo fuera de este bloque");
      const value = this.expression();
      this.endLine();
      return word === "publicar" ? { kind: "Publish", folder: value, location } : { kind: "Allow", origin: value, location };
    }
    if (this.isWord("prueba") && next?.kind === "STRING") return this.test();
    if (this.isWord("comprobar") && (this.testing ? !(named && next.value === "=") : !named)) {
      this.advance();
      if (!this.testing) fail("N202", '"comprobar" va adentro de una prueba', location, 'se escribe: prueba "nombre": y debajo, con dos espacios más, lo que hay que comprobar');
      const fails = this.word("falla");
      const value = this.expression();
      if (!fails && this.isWord("con")) fail("N201", '"con" dice por qué tenía que fallar', this.current().location, 'se escribe: comprobar falla acción(...) con "motivo"');
      const reason = this.word("con") ? this.expression() : undefined;
      this.endLine();
      return { kind: "Expect", value, fails, reason, text: this.textOf(value.location), location };
    }
    if (this.isWord("caso") && next && ["WORD", "STRING", "NUMBER"].includes(next.kind)) fail("N201", '"caso" va adentro de un "según"', location, "arriba va qué se compara, por ejemplo: según día:");
    if (token.kind === "WORD" && next?.kind === "PUNCT" && next.value === "(") {
      const value = this.expression();
      if (!this.is("LINE") && isForeignInstruction(token.value)) fail("N201", "instrucción no reconocida", location, foreign(token.value)); // if (x == 1) {
      this.endLine();
      if (value.kind !== "Call") fail("N201", "este valor se crea pero no se usa", value.location, 'usá "mostrar" o guardalo con "dato"');
      return { kind: "Expression", value, location };
    }
    // ana.saludar()
    if (token.kind === "WORD" && next?.kind === "PUNCT" && (next.value === "." || next.value === "[")) {
      const start = this.index;
      const value = this.postfix();
      if (value.kind === "Call" || value.kind === "Apply") {
        this.endLine();
        return { kind: "Expression", value, location };
      }
      this.index = start;
    }
    if (token.kind === "WORD" && next?.kind === "PUNCT" && ["=", ".", "["].includes(next.value)) {
      fail("N201", `falta una palabra antes de "${token.value}"`, location,
        next.value === "=" ? `usá "dato ${token.value} = ..." para crearlo o "cambiar ${token.value} a ..." para modificarlo`
          : `para modificarlo se escribe: cambiar ${token.value}${next.value}... a valor`);
    }
    const sign = foreignSign(this.glued(this.index)) ?? foreignSign(this.glued(this.index + 1)); // "// nota" o "i += 1"
    const help = token.kind === "WORD" ? foreign(token.value) ?? (sign && foreign(sign)) ?? suggest(token.value, STATEMENTS) : sign && foreign(sign);
    fail("N201", "instrucción no reconocida", location, help);
  }

  private conditional(location: SourceLocation): Statement {
    const present = this.binding();
    const condition = present ? present.value : this.expression();
    const then = this.block();
    let otherwise: Statement[] | undefined;
    if (this.isElse()) {
      if (!this.word("sino")) { this.advance(); this.advance(); }
      const nested = this.current().location;
      otherwise = this.word("si") ? [this.conditional(nested)] : this.block();
    }
    return present ? { kind: "IfPresent", ...present, then, otherwise, location: present.location }
      : { kind: "If", condition, then, otherwise, location };
  }

  /** "si hay x:" o "si hay x = valor:" crean x adentro del bloque, ya comprobado. */
  private binding(): { name: string; value: Expression; location: SourceLocation } | undefined {
    const [, name, next] = this.tokens.slice(this.index, this.index + 3);
    if (!this.isWord("hay") || name?.kind !== "WORD" || next?.kind !== "PUNCT" || (next.value !== ":" && next.value !== "=")) return undefined;
    this.advance();
    const token = this.name("el nombre de un dato");
    const { value, location } = token;
    return { name: value, location, value: this.punct("=") ? this.expression() : { kind: "Name", name: value, location } };
  }

  /** "si no:" es la alternativa; "si no activo:" es una condición negada. */
  private isElse(): boolean {
    if (this.isWord("sino")) return true;
    if (!this.isWord("si") || !this.isWord("no", 1)) return false;
    const next = this.tokens[this.index + 2];
    return (next?.kind === "PUNCT" && next.value === ":") || this.isWord("si", 2);
  }

  private action(): ActionNode {
    const keyword = this.advance();
    if (this.depth > 0) fail("N202", "las acciones solo se definen en el nivel principal", keyword.location, "sacala fuera de este bloque");
    const name = this.name("el nombre de la acción");
    const variables = this.typeVariables();
    this.expectPunct("(", `se escribe: acción ${name.value}():`);
    const params = this.parameters("el nombre del parámetro");
    const returns = this.word("devuelve") ? this.type() : "nada";
    if (returns !== "nada" && (this.isWord("entre") || this.isWord("desde"))) fail("N203", "los límites van en un dato, un parámetro o un campo", this.current().location, "para lo que devuelve una acción está asegura: asegura resultado >= 0");
    const fails = this.word("o");
    if (fails) this.expectWord("falla", `se escribe: acción ${name.value}(...) o falla:`);
    const permits = this.word("usa") ? this.permits() : undefined;
    if (this.isReturnType()) {
      const [, type, next] = this.tokens.slice(this.index, this.index + 3);
      fail("N201", "lo que devuelve va antes de los dos puntos", type.location, `se escribe: acción ${name.value}(...) devuelve ${next.kind === "LINE" && !foreign(type.value, true) ? type.value : "entero"}:`);
    }
    const requires: Contract[] = params.flatMap(p => p.limits ? [limitContract(p, p.limits)] : []);
    const ensures: Contract[] = [];
    const body = this.block(() => {
      while (this.isWord("requiere") || this.isWord("asegura")) {
        const list = fold(this.advance().value) === "requiere" ? requires : ensures;
        const condition = this.expression();
        this.endLine();
        list.push({ condition, location: condition.location, text: this.textOf(condition.location) });
      }
    });
    this.variables = [];
    return { kind: "Action", name: name.value, id: "", variables, params, returns, fails, ...(permits && { permits }), requires, ensures, body, location: name.location };
  }

  /** usa archivos, internet   o   usa nada */
  private permits(): Permit[] {
    if (this.word("nada")) return [];
    const found: Permit[] = [];
    do {
      const token = this.current();
      const permit = PERMITS.find(p => this.word(p));
      if (!permit) return fail("N201", token.kind === "WORD" ? `no hay un permiso "${token.value}"` : "falta decir qué usa", token.location, (token.kind === "WORD" ? suggest(token.value, PERMITS) : undefined) ?? `puede ser: ${PERMITS.join(", ")} o nada`);
      if (!found.includes(permit)) found.push(permit);
    } while (this.punct(","));
    return found;
  }

  /** acción doble(n: entero): entero, como en TypeScript. */
  private isReturnType(): boolean {
    const [, word, next] = this.tokens.slice(this.index, this.index + 3);
    if (!this.isPunct(":") || word?.kind !== "WORD") return false;
    const key = fold(word.value);
    return Object.hasOwn(TYPES, key) || ["lista", "diccionario", "opcional"].includes(key) || (next?.kind === "LINE" && !["cortar", "seguir", "devolver"].includes(key));
  }

  /** atender "GET /ver/{id}" con pedido: es una acción que recibe el pedido y las partes de la ruta que cambian. */
  private route(): ActionNode {
    const keyword = this.advance();
    if (this.depth > 0) fail("N202", "las rutas solo se definen en el nivel principal", keyword.location, "sacala fuera de este bloque");
    const token = this.expect("STRING", 'el método y la ruta, por ejemplo "GET /"');
    const bad = (message: string, help: string): never => fail("N207", message, token.location, help);

    const values: Parameter[] = [];
    let text = "";
    for (const part of token.parts!) {
      if (typeof part === "string") {
        text += part;
        continue;
      }
      const name = part.source.trim();
      if (!/^[\p{L}_][\p{L}\p{Nd}_]*$/u.test(name) || RESERVED.has(fold(name))) {
        bad(`"{${part.source}}" no es un nombre`, "entre llaves va cómo querés llamar a esa parte de la ruta, por ejemplo {id}");
      }
      const { file } = token.location;
      values.push({ name, type: "texto", location: { file, line: part.line, column: part.column + 1, endLine: part.line, endColumn: part.column + 1 + part.source.length } });
      text += "\0";
    }
    const [, method, address] = text.match(/^(\S+) \/(\S*)$/) ?? bad("la ruta está mal escrita", 'lleva el método, un espacio y la dirección: atender "GET /ver/{id}":');
    if (!METHODS.includes(method)) bad(`el método "${method}" no existe`, `los métodos son ${METHODS.join(", ")}, en mayúsculas`);
    if (address.includes("?")) bad('la ruta no lleva "?"', "lo que sigue al ? llega en pedido.consulta");
    const path = address.split("/").map(part => part === "\0" ? null : part);
    if (path.some(part => part?.includes("\0"))) bad("un valor tiene que ocupar toda una parte de la ruta", "por ejemplo: /ver/{id} o /ver/{id}/fotos");

    // "@" no se puede escribir en un nombre: si el pedido no se pide, no choca con nada.
    const request = this.word("con") ? this.name("cómo querés llamar al pedido") : { value: "pedido@", location: token.location };
    const params: Parameter[] = [{ name: request.value, type: "desconocido", location: request.location }, ...values];
    const body = this.block();
    let n = 0;
    const name = `${method} /${path.map(part => part ?? `{${values[n++].name}}`).join("/")}`;
    return {
      kind: "Action", name, id: "", variables: [], route: { method, path },
      params, returns: "desconocido", fails: false, requires: [], ensures: [], body, location: token.location
    };
  }

  private test(): TestNode {
    const keyword = this.advance();
    if (this.depth > 0) fail("N202", "las pruebas van en el nivel principal", keyword.location, "sacala fuera de este bloque");
    const { parts, location } = this.advance();
    const [name] = parts!;
    if (parts!.length > 1 || typeof name !== "string") fail("N201", "el nombre de la prueba no puede llevar valores", location);
    const given: GivenNode[] = [];
    if (this.word("con")) {
      do {
        const token = this.current();
        const word = (Object.keys(GIVEN) as GivenName[]).find(w => this.word(w));
        if (!word) return fail("N201", "falta decir con qué empieza la prueba", token.location, `puede ser: ${Object.values(GIVEN).join(", ")}`);
        if (given.some(g => g.name === word)) fail("N201", `"${word}" está dos veces`, token.location, "juntalas en una");
        if (this.isPunct(":")) fail("N201", `falta el valor de "${word}"`, token.location, `se escribe: ${GIVEN[word]}`);
        given.push({ name: word, value: this.expression(), location: token.location });
      } while (this.punct(","));
    }
    this.testing = true;
    try {
      return { kind: "Test", name, given, body: this.block(), location };
    } finally {
      this.testing = false;
    }
  }

  private struct(): StructNode {
    const keyword = this.advance();
    if (this.depth > 0) fail("N202", "las estructuras solo se definen en el nivel principal", keyword.location, "sacala fuera de este bloque");
    const name = this.name("el nombre de la estructura");
    const variables = this.typeVariables();
    this.expectPunct(":", `se escribe: estructura ${name.value}:`);
    this.endLine();
    if (!this.is("INDENT")) fail("N201", "la estructura no tiene campos", name.location, "escribí los campos debajo, por ejemplo:   nombre: texto");
    const fields: Parameter[] = [];
    this.lineByLine(() => {
      fields.push(this.parameter("el nombre de un campo", true));
      this.endLine();
    });
    this.variables = [];
    return { kind: "Struct", name: name.value, id: "", variables, fields, location: name.location };
  }

  /** "de A" o "de A a B", después del nombre de una definición. */
  private typeVariables(): string[] {
    this.variables = [];
    if (this.word("de")) {
      do this.variables.push(this.name("el nombre del tipo variable").value); while (this.word("a") && this.variables.length < 2);
    }
    return this.variables;
  }

  private parameters(what: string, field = false): Parameter[] {
    const params: Parameter[] = [];
    if (this.punct(")")) return params;
    do params.push(this.parameter(what, field)); while (this.punct(",") && !this.isPunct(")"));
    this.expectPunct(")");
    return params;
  }

  private union(): UnionNode {
    const keyword = this.advance();
    if (this.depth > 0) fail("N202", "las opciones solo se definen en el nivel principal", keyword.location, "sacala fuera de este bloque");
    const name = this.name("el nombre del tipo");
    const variables = this.typeVariables();
    this.expectPunct(":", `se escribe: opciones ${name.value}:`);
    this.endLine();
    if (!this.is("INDENT")) fail("N201", "no hay ninguna opción", name.location, "escribí las opciones debajo, una por línea");
    const options: OptionNode[] = [];
    this.lineByLine(() => {
      const option = this.name("el nombre de una opción");
      if (this.isPunct(":")) fail("N201", "sobra código al final de la instrucción", this.current().location, `los datos de una opción van entre paréntesis: ${option.value}(nombre: texto)`);
      options.push({ name: option.value, location: option.location, fields: this.punct("(") ? this.parameters("el nombre de un dato", true) : [] });
      this.endLine();
    });
    this.variables = [];
    return { kind: "Union", name: name.value, id: "", variables, options, location: name.location };
  }

  private match(location: SourceLocation): Statement {
    const value = this.expression();
    this.expectPunct(":", 'los bloques empiezan con ":" al final de la línea');
    this.endLine();
    if (!this.is("INDENT")) fail("N201", "según no tiene ningún caso", location, "escribí cada caso debajo, con dos espacios más: caso ...:");
    const cases: CaseNode[] = [];
    let otherwise: Statement[] | undefined;
    this.lineByLine(() => {
      if (!otherwise && this.isWord("caso")) {
        cases.push(this.case());
        return;
      }
      if (otherwise || !this.isElse()) fail("N201", 'adentro de "según" solo van "caso" y, al final, "si no"', this.current().location, "por ejemplo: caso 1:");
      if (!this.word("sino")) { this.advance(); this.advance(); }
      otherwise = this.block();
    });
    return { kind: "Match", value, cases, otherwise, location };
  }

  /** Lee un bloque de definiciones o de casos. Un error en una línea no arrastra a las que siguen. */
  private lineByLine(read: () => void): void {
    this.advance();
    while (!this.is("DEDENT") && !this.is("EOF")) {
      const start = this.index;
      try {
        read();
      } catch (error) {
        this.note(error, start);
      }
    }
    this.advance();
  }

  private case(): CaseNode {
    const { location } = this.advance();
    const node: CaseNode = { options: [], binds: [], values: [], body: [], location };
    do {
      const token = this.current();
      if (token.kind !== "WORD" || RESERVED.has(fold(token.value))) {
        node.values.push(this.expression());
        continue;
      }
      this.advance();
      if (this.isPunct(".")) fail("N201", "en un caso va la opción sola", token.location, `se escribe: caso ${this.tokens[this.index + 1].value}:`);
      node.options.push({ name: token.value, location: token.location });
      if (!this.punct("(")) continue;
      do {
        const field = this.expect("WORD", "el nombre de un dato");
        const name = this.punct(":") ? this.name("cómo querés llamarlo").value : field.value;
        if (RESERVED.has(fold(name))) fail("N204", `"${name}" es una palabra del lenguaje`, field.location, `dale otro nombre: ${name}: otro_nombre`);
        node.binds.push({ field: field.value, name, location: field.location });
      } while (this.punct(",") && !this.isPunct(")"));
      this.expectPunct(")");
    } while (this.punct(","));
    if (node.binds.length && node.options.length > 1) fail("N201", "un caso con varias opciones no puede traer datos", location, "separalo en un caso por opción");
    if (!this.isPunct(":") && !this.is("LINE")) fail("N201", 'se esperaba ":"', this.current().location, 'un caso nombra una opción o un valor exacto; para comparar está "si"');
    node.body = this.block();
    return node;
  }

  /** nombre: tipo = valor por defecto */
  private parameter(what: string, field = false): Parameter {
    // Un campo va siempre después de un punto o antes de ":", así que puede llamarse "y" u "o".
    const { value: name, location } = field ? this.expect("WORD", what) : this.name(what);
    if (!this.punct(":")) fail("N203", `falta el tipo de "${name}"`, location, `por ejemplo: ${name}: texto`);
    const type = this.type();
    const limits = this.limits(type);
    return { name, type, ...(limits && { limits }), location, default: this.punct("=") ? this.expression() : undefined };
  }

  /** entre 0 y 120, o desde 0, después de un tipo. */
  private limits(type: NovaType): Limits | undefined {
    const { location } = this.current();
    const open = this.word("desde");
    if (!open && !this.word("entre")) return undefined;
    const base = isOptional(type) ? type.optional : type;
    if (base !== "entero" && base !== "decimal") fail("N203", "los límites van en un número", location, "por ejemplo: edad: entero entre 0 y 120; para una lista, poné el número en una estructura");
    const number = (): number => {
      const minus = this.isPunct("-");
      if (minus) this.advance().starts = true;
      const token = this.expect("NUMBER", "un número escrito");
      if (base === "entero" && token.value.includes(".")) fail("N203", "los límites de un entero son enteros", token.location, "si puede tener coma, el tipo es decimal");
      return minus ? -Number(token.value) : Number(token.value);
    };
    const min = number();
    if (open) return { min, text: `desde ${min}` };
    this.expectWord("y", "se escribe: entero entre 0 y 120");
    const max = number();
    if (min > max) fail("N203", "los límites están al revés", location, `primero va el menor: entre ${max} y ${min}`);
    return { min, max, text: `entre ${min} y ${max}` };
  }

  /** El código tal como está escrito. Si ocupa varias líneas, lo junta en una. */
  private textOf({ line, column, endLine, endColumn }: SourceLocation): string {
    if (line === endLine) return this.lines[line - 1].slice(column - 1, endColumn - 1);
    const middle = this.lines.slice(line, endLine - 1);
    return [this.lines[line - 1].slice(column - 1), ...middle, this.lines[endLine - 1].slice(0, endColumn - 1)].map(l => l.trim()).join(" ");
  }

  private block(header?: () => void): Statement[] {
    this.expectPunct(":", this.isPunct("=") ? 'para comparar se escribe "==" o "es igual a"' : 'los bloques empiezan con ":" al final de la línea');
    if (!this.is("LINE")) fail("N201", "el bloque va en la línea de abajo", this.current().location, "escribilo debajo, con dos espacios más");
    this.endLine();
    if (!this.is("INDENT")) fail("N201", "falta el bloque indentado", this.tokens[this.index - 1].location, "escribí las instrucciones debajo, con dos espacios más; si no hay nada que hacer, lleva: nada");
    this.advance();
    this.depth++;
    try {
      header?.();
      const errors = this.diagnostics.length;
      const body = this.statements();
      if (!body.length && this.diagnostics.length === errors) {
        fail("N201", "el bloque no tiene instrucciones", this.tokens[this.index - 1].location);
      }
      if (this.is("DEDENT")) this.advance();
      return body;
    } finally {
      this.depth--;
    }
  }

  private type(): NovaType {
    const token = this.expect("WORD", "un tipo");
    const key = fold(token.value);
    if (key === "opcional") {
      const optional = this.type();
      if (typeof optional === "object" && "optional" in optional) fail("N203", "opcional está repetido", token.location, "alcanza con escribirlo una vez");
      return { optional };
    }
    if (key === "diccionario") {
      const help = "por ejemplo: diccionario de texto a entero";
      this.expectWord("de", help);
      const keyToken = this.current();
      const dictKey = this.type();
      if (dictKey !== "texto" && dictKey !== "entero") fail("N203", "las claves de un diccionario son texto o entero", keyToken.location, help);
      this.expectWord("a", help);
      const valueToken = this.current();
      const value = this.type();
      if (typeof value === "object" && "optional" in value) fail("N203", "los valores de un diccionario no pueden ser opcionales", valueToken.location, "si no hay valor, no guardes la clave");
      return { key: dictKey, value };
    }
    if (key === "lista") {
      this.expectWord("de", "por ejemplo: lista de entero");
      return { list: this.type() };
    }
    if (key === "accion") {
      const params: NovaType[] = [];
      this.expectPunct("(", "se escribe: acción(texto) devuelve entero");
      if (!this.punct(")")) {
        do params.push(this.type()); while (this.punct(",") && !this.isPunct(")"));
        this.expectPunct(")");
      }
      return { params, returns: this.word("devuelve") ? this.type() : "nada" };
    }
    if (this.variables.includes(token.value)) return { variable: token.value };
    if (Object.hasOwn(TYPES, key)) return TYPES[key];
    if (key === "numero") fail("N203", 'el tipo "número" no existe', token.location, "usá entero (25) o decimal (2.5)");
    const type: { struct: string; args?: NovaType[] } = { struct: token.value };
    if (this.word("de")) {
      type.args = [this.type()];
      if (this.word("a")) type.args.push(this.type());
    }
    this.typeRefs.push({ name: token.value, type, location: token.location });
    return type;
  }

  // ---------- expresiones, de menor a mayor precedencia ----------

  expression(): Expression {
    let value = this.either();
    while (this.isWord("si")) {
      this.advance();
      if (!this.isWord("falta") && !this.isWord("falla")) {
        const condition = this.either();
        if (!this.isElseWord()) {
          const meant = condition.kind === "Nothing" ? "si falta" : condition.kind === "Name" && ["error", "fallo"].includes(fold(condition.name)) ? "si falla" : undefined;
          fail("N201", 'falta "si no"', this.current().location, `se escribe: valor ${meant ?? "si condición si no"} otro_valor`);
        }
        if (!this.word("sino")) { this.advance(); this.advance(); }
        const otherwise = this.expression();
        return { kind: "Choose", condition, then: value, otherwise, location: join(value.location, otherwise.location) };
      }
      const kind = fold(this.advance().value) === "falta" ? "IfMissing" : "IfFails";
      const fallback = this.either();
      value = { kind, value, fallback, location: join(value.location, fallback.location) };
    }
    return value;
  }

  private either(): Expression {
    return this.binary(() => this.binary(() => this.negation(), () => this.word("y") && "y"), () => this.word("o") && "o");
  }

  private negation(): Expression {
    const { location } = this.current();
    if (this.word("hay")) {
      const operand = this.postfix();
      return { kind: "Unary", op: "hay", operand, location: join(location, operand.location) };
    }
    if (!this.word("no")) return this.comparison();
    const operand = this.negation();
    return { kind: "Unary", op: "no", operand, location: join(location, operand.location) };
  }

  private comparison(): Expression {
    const left = this.binary(() => this.sum(), () => !this.isOptionTest() && this.comparisonOp());
    // "total no es igual a 0", "nombres está vacía", "nombres no está vacía"
    const denied = this.isWord("no") && (this.isWord("es", 1) || this.isWord("esta", 1));
    if (denied) this.advance();
    if (this.isWord("esta") && (this.isWord("vacia", 1) || this.isWord("vacio", 1))) {
      this.advance();
      const location = join(left.location, this.advance().location);
      const size: Expression = { kind: "Call", name: "largo", args: [left], location };
      return { kind: "Binary", op: denied ? "!=" : "==", left: size, right: { kind: "Literal", value: 0, decimal: false, location }, location };
    }
    if (denied) {
      const negate = (operand: Expression): Expression => ({ kind: "Unary", op: "no", operand, location: operand.location });
      if (this.isOptionTest()) {
        this.advance();
        const option = this.advance();
        return negate({ kind: "Is", value: left, option: option.value, location: join(left.location, option.location) });
      }
      const op = this.comparisonOp();
      if (!op) fail("N201", 'comparación incompleta después de "no"', this.current().location, "por ejemplo: no es igual a, no está vacía");
      const right = this.sum();
      return negate({ kind: "Binary", op, left, right, location: join(left.location, right.location) });
    }
    if (!this.isOptionTest()) return left;
    this.advance();
    const option = this.advance();
    if (this.isPunct(".")) fail("N201", 'después de "es" va la opción sola', option.location, `se escribe: es ${this.tokens[this.index + 1].value}`);
    return { kind: "Is", value: left, option: option.value, location: join(left.location, option.location) };
  }

  /** "pago es efectivo", y no "edad es mayor que 18". */
  private isOptionTest(): boolean {
    const next = this.tokens[this.index + 1];
    return this.isWord("es") && next?.kind === "WORD" && !RESERVED.has(fold(next.value)) && !["igual", "distinto", "mayor", "menor"].includes(fold(next.value));
  }

  private comparisonOp(): BinaryOp | false {
    const symbol = this.anyPunct("==", "!=", ">=", "<=", ">", "<");
    if (symbol) return symbol;
    if (!this.word("es")) return false;
    if (this.word("igual")) { this.expectWord("a"); return "=="; }
    if (this.word("distinto")) { this.expectWord("de"); return "!="; }
    const greater = this.word("mayor");
    if (greater || this.word("menor")) {
      const orEqual = this.word("o");
      if (orEqual) this.expectWord("igual");
      if (!this.word("que") && !(orEqual && this.word("a"))) this.expectWord("que");
      return greater ? (orEqual ? ">=" : ">") : (orEqual ? "<=" : "<");
    }
    fail("N201", 'comparación incompleta después de "es"', this.current().location,
      "opciones: es igual a, es distinto de, es mayor que, es menor que, es mayor o igual que, es menor o igual que");
  }

  private sum(): Expression {
    return this.binary(() => this.product(), () => this.anyPunct("+", "-"));
  }

  private product(): Expression {
    return this.binary(() => this.unary(), () => this.anyPunct("*", "/", "%"));
  }

  private unary(): Expression {
    const sign = this.current();
    const { location } = sign;
    if (!this.punct("-")) return this.postfix();
    sign.starts = true;
    const operand = this.unary();
    return { kind: "Unary", op: "-", operand, location: join(location, operand.location) };
  }

  private postfix(): Expression {
    return this.path(this.primary());
  }

  /** Lo que sigue a un valor: posiciones "[0]" y campos ".nombre". */
  private path(target: Expression): Expression {
    for (;;) {
      const token = this.current();
      // de_json(texto) como Persona
      if (target.kind === "Call" && fold(target.name) === "de_json" && target.args.length === 1 && this.word("como")) {
        const type = this.type();
        target = { kind: "FromJson", value: target.args[0], target: type, location: join(target.location, this.tokens[this.index - 1].location) };
        continue;
      }
      if (this.punct("[")) {
        const index = this.expression();
        const end = this.expectPunct("]");
        target = { kind: "Index", target, index, location: join(target.location, end.location) };
      } else if (this.punct(".")) {
        if (!this.is("WORD")) fail("N103", "sobra el punto", token.location, "las instrucciones no llevan punto final");
        const field = this.advance();
        if (target.kind === "Name" && this.isPunct("(") && this.tokens[this.index + 1].kind === "WORD" && this.tokens[this.index + 2]?.value === ":") {
          this.advance(); // Pago.tarjeta(cuotas: 3)
          const fields = this.fieldValues();
          target = { kind: "Create", name: target.name, option: field.value, fields, location: join(target.location, this.tokens[this.index - 1].location) };
          continue;
        }
        if (this.punct("(")) { // ana.saludar("Hola") es saludar(ana, "Hola")
          const args = [target, ...this.list(")")];
          target = { kind: "Call", name: field.value, args, dotted: true, location: join(target.location, this.tokens[this.index - 1].location) };
          continue;
        }
        target = { kind: "Field", target, name: field.value, location: join(target.location, field.location) };
      } else if (["Index", "Call", "Apply"].includes(target.kind) && this.punct("(")) { // acciones[0](5)
        const args = this.list(")");
        target = { kind: "Apply", target, args, location: join(target.location, this.tokens[this.index - 1].location) };
      } else {
        return target;
      }
    }
  }

  /** Algo que se puede modificar: nombre, nombre[0], nombre.campo... */
  private place(): Expression {
    const token = this.name("el nombre de un dato");
    return this.path({ kind: "Name", name: token.value, location: token.location });
  }

  private primary(): Expression {
    const token = this.current();
    const { location } = token;
    if (token.kind === "NUMBER") {
      this.advance();
      const value = Number(token.value);
      const decimal = token.value.includes(".");
      if (value > (decimal ? Number.MAX_VALUE : Number.MAX_SAFE_INTEGER)) fail("N103", "el número es demasiado grande", location);
      return { kind: "Literal", value, decimal, location };
    }
    if (token.kind === "STRING") {
      this.advance();
      return this.template(token);
    }
    if (token.kind === "HTML") {
      this.advance();
      const parts = token.parts!.map(part => typeof part === "string" ? part : { value: this.code(part, location.file), place: part.place ?? "texto" });
      return { kind: "Html", parts, location };
    }
    if (this.isArrow()) fail("N201", "se esperaba un valor", location, this.tokens[this.index + 1].value === ")" ? "una acción corta que no recibe nada se escribe: con nada: 1" : foreign("=>"));
    if (this.isPunct("(") || this.isPunct("[")) token.starts = true;
    if (this.punct("(")) {
      const inner = this.expression();
      const end = this.expectPunct(")");
      return { ...inner, location: join(location, end.location) };
    }
    if (this.punct("[")) {
      const items = this.list("]");
      return { kind: "List", items, location: join(location, this.tokens[this.index - 1].location) };
    }
    if (this.punct("{")) {
      const entries: DictEntry[] = [];
      if (!this.punct("}")) {
        do {
          const key = this.expression();
          this.expectPunct(":", 'se escribe: {"clave": valor}');
          entries.push({ key, value: this.expression() });
        } while (this.punct(",") && !this.isPunct("}"));
        this.expectPunct("}");
      }
      return { kind: "Dict", entries, location: join(location, this.tokens[this.index - 1].location) };
    }
    if (this.word("nada")) return { kind: "Nothing", location };
    // con a, b: a + b, y "con nada: 1" si no recibe ninguno. "con n n > 1" también: es la misma, y le faltan los dos puntos.
    const [first, second] = [this.tokens[this.index + 1], this.tokens[this.index + 2]];
    if (this.isWord("con") && first?.kind === "WORD" && [",", ":", first.value].includes(second?.value)) {
      this.advance();
      const params: { name: string; location: SourceLocation }[] = [];
      if (!(second.value === ":" && this.word("nada"))) do {
        const param = this.name("el nombre de lo que recibe");
        params.push({ name: param.value, location: param.location });
      } while (this.punct(","));
      this.expectPunct(":", "se escribe: con x: x + 1");
      if (this.is("LINE")) fail("N201", "una acción corta es una sola cuenta", location, "para más de un paso escribí una acción aparte, y pasá su nombre");
      const body = this.expression();
      return { kind: "Lambda", params, body, location: join(location, body.location) };
    }
    if (this.word("verdadero")) return { kind: "Literal", value: true, location };
    if (this.word("falso")) return { kind: "Literal", value: false, location };
    if (this.word("resultado")) return { kind: "Name", name: "resultado", location };
    if (token.kind === "WORD" && (fold(token.value) === "largo" || !RESERVED.has(fold(token.value)))) {
      this.advance();
      if (!this.punct("(")) return { kind: "Name", name: token.value, location };
      if (this.is("WORD") && this.tokens[this.index + 1]?.value === ":") {
        const fields = this.fieldValues();
        return { kind: "Create", name: token.value, fields, location: join(location, this.tokens[this.index - 1].location) };
      }
      const args = this.list(")");
      return { kind: "Call", name: token.value, args, location: join(location, this.tokens[this.index - 1].location) };
    }
    fail("N201", "se esperaba un valor", location, this.hint());
  }

  /** (a, b) => a + b: una acción corta escrita como en JavaScript. */
  private isArrow(): boolean {
    if (!this.isPunct("(")) return false;
    let i = this.index + 1;
    while (this.tokens[i]?.kind === "WORD" || this.tokens[i]?.value === ",") i++;
    return this.tokens[i]?.value === ")" && foreignSign(this.glued(i + 1)) === "=>";
  }

  private fieldValues(): FieldValue[] {
    const fields: FieldValue[] = [];
    do {
      const field = this.expect("WORD", "el nombre de un campo");
      this.expectPunct(":", `se escribe: ${field.value}: valor`);
      fields.push({ name: field.value, value: this.expression(), location: field.location });
    } while (this.punct(",") && !this.isPunct(")"));
    this.expectPunct(")");
    return fields;
  }

  private list(close: string): Expression[] {
    const items: Expression[] = [];
    if (this.punct(close)) return items;
    do items.push(this.expression()); while (this.punct(",") && !this.isPunct(close));
    this.expectPunct(close);
    return items;
  }

  /** Convierte "Hola, {nombre}" en sus partes, analizando el código entre llaves. */
  private template(token: Token): Expression {
    const { location } = token;
    const parts = token.parts!.map(part => typeof part === "string" ? part : this.code(part, location.file));
    if (parts.length === 1 && typeof parts[0] === "string") return { kind: "Literal", value: parts[0], location };
    return { kind: "Template", parts, location };
  }

  private code({ source, line, column }: CodePart, file: string): Expression {
    const inner = lexLine(source, file, line, 0, column);
    if (inner.diagnostics.length) throw new NovaError(inner.diagnostics[0]);
    const end = { file, line, endLine: line, column: column + source.length + 1, endColumn: column + source.length + 2 };
    const parser = new Parser([...inner.tokens, { kind: "EOF", value: "", location: end }], this.lines);
    const value = parser.expression();
    if (!parser.is("EOF")) fail("N201", "sobra código dentro de las llaves", parser.current().location, parser.hint());
    return value;
  }

  private binary(operand: () => Expression, operator: () => BinaryOp | false | undefined): Expression {
    let left = operand();
    for (let op = operator(); op; op = operator()) {
      const right = operand();
      left = { kind: "Binary", op, left, right, location: join(left.location, right.location) };
    }
    return left;
  }

  // ---------- utilidades ----------

  private current(): Token { return this.tokens[this.index] ?? this.tokens[this.tokens.length - 1]; }
  private is(kind: Token["kind"]): boolean { return this.current().kind === kind; }
  private advance(): Token {
    const token = this.current();
    if (token.kind !== "EOF") this.index++;
    return token;
  }

  private isWord(word: string, ahead = 0): boolean {
    const token = this.tokens[this.index + ahead];
    return token?.kind === "WORD" && fold(token.value) === word;
  }
  private word(word: string): boolean {
    if (!this.isWord(word)) return false;
    this.advance();
    return true;
  }
  private expectWord(word: string, help?: string): void {
    if (!this.word(word)) fail("N201", `se esperaba "${word}"`, this.current().location, help);
  }

  private anyPunct<T extends string>(...values: T[]): T | undefined {
    const token = this.current();
    const found = token.kind === "PUNCT" ? values.find(v => v === token.value) : undefined;
    if (found) this.advance();
    return found;
  }
  private isPunct(value: string): boolean {
    const token = this.current();
    return token.kind === "PUNCT" && token.value === value;
  }
  /** "si no" o "sino" en el medio de una expresión. */
  private isElseWord(): boolean { return this.isWord("sino") || (this.isWord("si") && this.isWord("no", 1)); }
  private punct(value: string): boolean { return this.anyPunct(value) !== undefined; }
  private expectPunct(value: string, help?: string): Token {
    const token = this.current();
    if (!this.punct(value)) fail("N201", `se esperaba "${value}"`, token.location, this.hint() ?? help);
    return token;
  }

  private expect(kind: Token["kind"], what: string): Token {
    if (!this.is(kind)) fail("N201", `se esperaba ${what}`, this.current().location);
    return this.advance();
  }

  private name(what: string): Token {
    const token = this.expect("WORD", what);
    if (RESERVED.has(fold(token.value))) {
      fail("N204", `"${token.value}" es una palabra del lenguaje y no puede usarse como nombre`, token.location, "elegí otro nombre");
    }
    return token;
  }

  private endLine(): void {
    if (this.is("LINE")) this.advance();
    else if (!this.is("EOF")) fail("N201", "sobra código al final de la instrucción", this.current().location, this.hint());
  }

  /** Los signos pegados que empiezan en esa posición: "=" y ">" juntos son "=>". */
  private glued(from: number): string {
    let text = "";
    for (let i = from; this.tokens[i]?.kind === "PUNCT"; i++) {
      const [before, here] = [this.tokens[i - 1]?.location, this.tokens[i].location];
      if (text && (before.line !== here.line || before.endColumn !== here.column)) break;
      text += this.tokens[i].value;
    }
    return text;
  }

  /** Si lo que no se entiende acá viene de otro lenguaje, cómo se escribe. */
  private hint(): string | undefined {
    const sign = foreignSign(this.glued(this.index)) ?? foreignSign(this.glued(this.index - 1));
    if (sign) return foreign(sign);
    const [previous, token, next] = [this.tokens[this.index - 1], this.current(), this.tokens[this.index + 1]];
    if (previous?.kind === "NUMBER" && token.value === "," && next?.kind === "NUMBER") return `los decimales se escriben con punto: ${previous.value}.${next.value}`;
    if (token.kind === "WORD" && foreign(token.value)) return foreign(token.value);
    return previous?.kind === "WORD" && PREFIXES.includes(previous.value) ? foreign(previous.value) : undefined;
  }

  /** Anota un error y sigue con la próxima instrucción. */
  private note(error: unknown, start: number): void {
    if (!(error instanceof NovaError)) throw error;
    this.diagnostics.push(error.diagnostic);
    this.recover(start);
  }

  /** Salta la instrucción con error y su bloque, para no encadenar errores falsos. */
  private recover(start: number): void {
    if (this.index === start || this.tokens[this.index - 1].kind !== "LINE") {
      while (!this.is("LINE") && !this.is("EOF")) this.advance();
      this.advance();
    }
    if (!this.is("INDENT")) return;
    let depth = 0;
    do {
      if (this.is("INDENT")) depth++;
      if (this.is("DEDENT")) depth--;
      this.advance();
    } while (depth > 0 && !this.is("EOF"));
  }
}

function join(from: SourceLocation, to: SourceLocation): SourceLocation {
  // En una frase, lo que va primero en la cuenta puede estar escrito después: "sumemos 1 a total" es total + 1.
  const early = (a: number, b: number, c: number, d: number) => a < c || (a === c && b <= d);
  const start = early(from.line, from.column, to.line, to.column) ? from : to;
  const end = early(to.endLine, to.endColumn, from.endLine, from.endColumn) ? from : to;
  return { ...start, endLine: end.endLine, endColumn: end.endColumn };
}

/** Con "free", acepta cualquier indentación pareja: ver lex. */
export function parse(source: string, file = "<memoria>", free = false): ParseResult {
  const { tokens, diagnostics } = lex(source, file, free);
  if (diagnostics.length) return { diagnostics, tokens };
  const short = toShort(tokens);
  if (short.diagnostics.length) return { diagnostics: short.diagnostics, tokens };
  const parser = new Parser(short.tokens, linesOf(source));
  try {
    const ast = parser.program();
    if (parser.diagnostics.length) return { diagnostics: parser.diagnostics, tokens };
    // Lo que usa una frase de la biblioteca se trae solo, si no está ya.
    const known = new Map(ast.uses.flatMap(u => u.names.map(n => [fold(n.name), u.path])));
    for (const s of ast.body) if (s.kind === "Action") known.set(fold(s.name), "");
    for (const use of short.uses) {
      const [{ name, location }] = use.names;
      const place = known.get(fold(name));
      if (place === undefined) ast.uses.push(use);
      else if (place !== use.path) return { diagnostics: [{ code: "N204", message: `esta frase usa "${name}" de "${use.path}", y acá hay otra acción que se llama igual`, help: "cambiale el nombre a la tuya", location }], tokens };
    }
    return { ast, diagnostics: [], tokens, short };
  } catch (error) {
    if (!(error instanceof NovaError)) throw error;
    return { diagnostics: [error.diagnostic], tokens };
  }
}

/** Un parámetro con límites es un "requiere": la culpa es de quien llama. */
function limitContract({ name, type, location }: Parameter, { min, max, text }: Limits): Contract {
  const value = (): Expression => ({ kind: "Name", name, location });
  const number = (n: number): Expression => {
    const literal: Expression = { kind: "Literal", value: Math.abs(n), decimal: !Number.isInteger(n), location };
    return n < 0 ? { kind: "Unary", op: "-", operand: literal, location } : literal;
  };
  const low: Expression = { kind: "Binary", op: ">=", left: value(), right: number(min), location };
  const inside: Expression = max === undefined ? low : { kind: "Binary", op: "y", left: low, right: { kind: "Binary", op: "<=", left: value(), right: number(max), location }, location };
  const missing: Expression = { kind: "Unary", op: "no", operand: { kind: "Unary", op: "hay", operand: value(), location }, location };
  return { condition: isOptional(type) ? { kind: "Binary", op: "o", left: missing, right: inside, location } : inside, text: `${name} ${text}`, location };
}
