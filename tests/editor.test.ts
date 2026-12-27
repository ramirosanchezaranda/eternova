import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import oniguruma from "vscode-oniguruma";
import textmate, { type IGrammar, type IRawGrammar, type StateStack } from "vscode-textmate";
import { grammar } from "../editor/vscode/gramatica.js";
import { analyze, bring, completions, fixes, namesIn } from "../editor/vscode/src/analisis.js";
import { fold } from "../src/diagnostics.js";
import { build, format } from "../src/index.js";
import { newProject } from "../src/nuevo.js";
import { VERBS } from "../src/natural.js";
import { CONTEXTUAL, parse, RESERVED } from "../src/parser/parser.js";
import { colorLines, highlight } from "../sitio/src/colores.js";
import { examples, from, program } from "./ayuda.js";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

// ---------- colores ----------

/** Los colores que pone VS Code: con su mismo motor. */
const vscode: IGrammar = await (async () => {
  await oniguruma.loadWASM(readFileSync(createRequire(import.meta.url).resolve("vscode-oniguruma/release/onig.wasm")));
  const registry = new textmate.Registry({
    onigLib: Promise.resolve({ createOnigScanner: p => new oniguruma.OnigScanner(p), createOnigString: s => new oniguruma.OnigString(s) }),
    loadGrammar: async () => grammar() as unknown as IRawGrammar
  });
  return (await registry.loadGrammar("source.nova"))!;
})();

interface Piece { text: string; line: number; start: number; scopes: string }
function colors(source: string): Piece[] {
  let state: StateStack | null = null;
  return source.split("\n").flatMap((text, line) => {
    const { tokens, ruleStack } = vscode.tokenizeLine(text, state);
    state = ruleStack;
    return tokens.filter(t => t.startIndex < text.length).map(t => ({ text: text.slice(t.startIndex, t.endIndex), line, start: t.startIndex, scopes: t.scopes.slice(1).join(" ") }));
  });
}
const colorOf = (source: string, text: string, nth = 0) => colors(source).filter(p => p.text.includes(text))[nth]?.scopes;
const KEYWORD = /(^| )(keyword|storage|constant\.language|variable\.language|support\.type)\.[^ ]*$/;

/** Las palabras que valen solo en su lugar, usadas también como nombres. */
const NAMES = `programa "Nombres"

usar filtrar, ordenar_por de "listas"

estructura Caja de A:
  contenido: A
  veces: entero = 1 # cuántas
  prueba: texto = "a, b: c"
  de: lista de A = [f(1, 2), {"a": 1}]
  a: diccionario de texto a lista de entero

opciones Forma de A a B:
  círculo(radio: decimal, de: A = 1)
  caso
  otra(a: B)

acción a de A a B(de: entero, a: lista de entero, con: acción(A, texto) devuelve B, en: Caja de A) devuelve opcional diccionario de entero a texto o falla:
  requiere a.largo() > de y no hay en
  asegura resultado es distinto de nada
  repetir veces veces:
    cambiar a a de
    cambiar a[de + 1] a a[de] + 1
    cambiar en.veces a en.veces - 1
    agregar a a a
    agregar a a en.de[a]
    agregar "x a y" a de
    seguir
  repetir a[1] veces:
    cortar
  por cada a en en:
    mostrar a
  por cada a, de en en.de:
    mostrar a - de
  por cada desde desde a hasta de + 1 de a de:
    mostrar desde
  por cada i desde a hasta a + b de a -1: # nota
    mostrar i
  si a es menor que de y a es menor o igual que de o a es mayor o igual a con:
    devolver nada
  si no si no a es distinto de de:
    devolver a si a es igual a de si no con
  si a es caso o no (a es otra):
    fallar "a {a} de {de} {con(a, de)}"
  según a:
    caso caso:
      mostrar 1
    caso otra(a: x), "b", -1:
      mostrar 1
    si no:
      mostrar 2
  intentar:
    mostrar de_json(a) como lista de Caja de texto si falla []
    mostrar (de_json(a) como diccionario de texto a entero)["a"] si falta 1
  si falla como:
    mostrar como
  devolver a.filtrar(con a: a > de).ordenar_por(con a, de: a + de)

acción sin_nada(
  a: entero, # uno
  b: entero
):
  mostrar a + b

dato a: diccionario de texto a entero = {"a": 1, "de": 2} guardado en "a.json"
dato con = [1, 2]
fijo prueba = "prueba"
fijo opciones = 1
fijo igual: booleano = verdadero o falso
fijo caso: acción(texto) devuelve entero = largo
quitar a["a"]
quitar con[a]
comprobar(1)
publicar(2)
prueba.mostrar_todo()
permitir "http://localhost:5173"
publicar prueba
mostrar Caja(contenido: a, de: de, veces: 3, y: 1)
mostrar {a: de, de: a}
mostrar opciones * a + de / con - en % igual
mostrar a.a.de(con, a)

prueba "una prueba de a":
  comprobar a == 1
  comprobar (a + 1) == 2
  comprobar falla entero(a)
  comprobar no a

atender "POST /a/{de}" con con:
  devolver html "<b>{a}</b>"

escuchar 3000 en "0.0.0.0"`;

/** Las palabras de las frases, usadas como nombres, y las frases que no aparecen en los ejemplos. */
const PHRASES = String.raw`acción sumar(un: entero, una: entero = 1) devuelve entero:
  devolver un + una

acción crear() devuelve texto:
  devolver "a"

Creemos un dato que que vale 3 y no cambia
crear un dato lista (diccionario de texto a entero) que empieza en {"a": 1}, guardado en "a.json"
creemos un dato vale que empieza con sumar(1, 2)
creemos un dato fijo pagina (texto) que vale texto:
  hola {que}
creemos un dato tipo que empieza en [3, que]
creemos un diccionario de texto a entero llamado dicho que empieza con {"a": 1}, guardado en "b.json"
creemos un diccionario de texto a lista de texto llamado otro
sumar(1, 2)
sumar 1 a vale
restemos que de vale
sumemos (vale + 1) * 2 a tipo[0]
crear()
cambiemos lista["a"] a que
quitemos lista["a"]
armemos una lista largos con cada un de tipo que cumpla: un > 1
armemos una lista dobles con un * 2 por cada un de largos
ordenemos tipo, de mayor a menor
armemos una estructura Caja de A que tiene:
  un un (A)  # uno
  unos de (lista de A) que empieza en []
armemos un tipo Pago que puede ser:
  efectivo
  tarjeta(cuotas: entero)
creemos una lista de Caja de entero llamada cajas
ordenemos cajas por un, de menor a mayor
ordenemos cajas por un
armemos una función pagar que recibe un con (texto), una de (entero) que empieza en que y un a (acción(entero) devuelve entero) y devuelve una lista de texto y puede fallar:
  si de está vacía o con no está vacío:
    fallemos con el motivo "x"
  fallemos con con
función corta(a: entero):
  no hagamos nada
preguntemos "a" y guardemos la respuesta en a como un número entero
preguntemos "b {que}" y guardemos la respuesta en b como decimal
leamos el archivo "a" + "b" y guardemos el texto en el
escribamos el en el archivo "x{que}"
borremos el archivo el
intentemos:
  mostremos (1 + 2) * 3
si falla por una cosa:
  mostremos cosa
para cada un desde que hasta 10 de a 2:
  si un es igual a 3:
    sigamos
  cortemos
mostremos sumar(1) + que

armemos una prueba "x" con respuestas ["1"], momento "2026-12-27 15:30":
  comprobemos que falla pagar("a", 1, largo) con "x"
  comprobemos 1 == 1

cuando alguien mande algo a "/a/{de}" con con:
  respondamos con la página:
    <b>{de}</b>

cuando alguien entre a "/{la}":
  respondamos con la

permitamos "http://localhost:5173"
publiquemos la carpeta "publico" + "s"
escuchemos en el puerto 3000 en "0.0.0.0"`;

const programs: [name: string, source: string][] = [
  ["nombres", NAMES], ["frases", PHRASES],
  ...["manual", "especificacion"].flatMap(doc => examples(read(`../docs/${doc}.md`)).map(e => [`${doc}, línea ${e.line}`, e.source] as [string, string])),
  ...[false, true].map(web => [`nuevo${web ? " --web" : ""}`, newProject("tienda", web)["principal.nova"]] as [string, string]),
  ...["../examples/login/cuentas.nova", "../examples/login/paginas.nova", "./programas/web/sitio.nova", "./programas/fallas.nova"].map(path => [path, read(path)] as [string, string])
];
// Y todo lo que está escrito en la forma natural, también en la corta.
for (const [name, source] of [...programs]) {
  const { code, diagnostics } = format(source, "p.nova", "corta");
  if (!diagnostics.length && !programs.some(([, s]) => s.trimEnd() === code.trimEnd())) programs.push([`${name}, corta`, code]);
}

/** La misma palabra con otra tilde. Para el lenguaje es igual; un nombre, en cambio, pasa a ser otro. */
const ACCENTS: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú", y: "ý", n: "ń", l: "ĺ", m: "ḿ", r: "ŕ", s: "ś", c: "ć", p: "ṕ", g: "ǵ", z: "ź", k: "ḱ", w: "ẃ" };
function disguised(word: string): string | undefined {
  if (fold(word) !== word) return fold(word);
  const at = [...word].findIndex(c => ACCENTS[c]);
  return at < 0 ? undefined : word.slice(0, at) + ACCENTS[word[at]] + word.slice(at + 1);
}
const tree = (source: string) => JSON.stringify(parse(source).ast, (key, value) => key === "text" ? undefined : value);

describe("los colores", () => {
  it("el archivo de VS Code está al día (si falla: npm run editor:gramatica)", () => {
    expect(JSON.parse(read("../editor/vscode/syntaxes/nova.tmLanguage.json"))).toEqual(grammar());
  });

  it("pinta como palabra del lenguaje exactamente lo que el lenguaje toma como palabra", () => {
    const seen = new Set<string>();
    const wrong: string[] = [];
    for (const [name, source] of programs) {
      const original = tree(source);
      if (!original) continue; // tiene un error a propósito
      const pieces = colors(source);
      const lines = source.split("\n");
      lines.forEach((text, line) => {
        for (const { 0: word, index } of text.matchAll(/[\p{L}_][\p{L}\p{Nd}_]*/gu)) {
          const piece = pieces.find(p => p.line === line && p.start <= index && index < p.start + p.text.length)!;
          if (/comment/.test(piece.scopes)) continue;
          const other = disguised(word);
          // "html" y el "texto:" de un bloque van siempre sin tilde, y "de_json" es una acción que el lenguaje conoce.
          if (!other || word === "html" || word === "de_json" || /^texto\s*:$/.test(text.slice(index))) continue;
          const changed = [...lines.slice(0, line), text.slice(0, index) + other + text.slice(index + word.length), ...lines.slice(line + 1)].join("\n");
          const isWord = tree(changed) === original;
          if (isWord) seen.add(fold(word));
          if (isWord !== KEYWORD.test(piece.scopes)) wrong.push(`${name}: "${word}" en ${JSON.stringify(text)} es ${isWord ? "una palabra" : "un nombre"}, y se pinta ${piece.scopes || "como nada"}`);
        }
      });
    }
    expect(wrong).toEqual([]);
    // Cada palabra apareció alguna vez, y no falta ninguna en las listas.
    const phrases = `${Object.keys(VERBS).join(" ")} alguien algo archivo cambia carpeta cuando cumpla el empieza entre esta formulario funcion guardada guardemos hagamos la llamada llamado mande motivo numero
      pagina para puede puerto recibe respuesta ser tiene tipo todo un una unas unos vacia vacio vale textos enteros`.split(/\s+/);
    const all = new Set([...RESERVED, ...[...CONTEXTUAL].map(fold)]);
    expect([...all].filter(w => !seen.has(w) && w !== "largo")).toEqual([]);
    expect([...seen].map(w => w.toLowerCase()).filter(w => !all.has(w) && ![...phrases, "texto", "entero", "decimal", "booleano", "lista", "diccionario", "opcional"].includes(w))).toEqual([]);
  });

  it("da igual con o sin tildes", () => {
    for (const [name, source] of programs) {
      const plain = source.replace(/(?<!\p{L})(acción|según)(?!\p{L})/gu, fold);
      expect(colors(plain).map(p => p.scopes), name).toEqual(colors(source).map(p => p.scopes));
    }
  });

  it("lo de adentro de las llaves es código, y un # adentro de un texto no es un comentario", () => {
    const line = 'mostrar "hola {largo(x)} # no es comentario" # esto sí';
    expect(colorOf(line, "largo")).toMatch(/string.* meta\.embedded.* entity\.name\.function/);
    expect(colorOf(line, "# no es")).toMatch(/^string\.quoted\.double\.nova$/);
    expect(colorOf(line, "esto sí")).toMatch(/^comment/);
    expect(colorOf('mostrar "{unir(xs, ", ")} {{"a": 1}["a"]} fin"', "fin")).toBe("string.quoted.double.nova");
    expect(colorOf('mostrar "a \\"b\\" \\{c} d"', "c}")).toBe("string.quoted.double.nova");
  });

  it("los bloques de texto y de html terminan con la indentación", () => {
    const source = ["fijo pie = texto:", "  mostrar 1 # nada {largo(x)}", "", "  otro", "mostrar pie", "acción a() devuelve html:", "  devolver html: # nota", '    <a class="b {c}" href=/x>si &amp; no</a> <!-- {no} -->', "    <style>a { color: red }</style> {d}", "", "    fin", "  mostrar 1"].join("\n");
    expect(colorOf(source, "mostrar")).toBe("string.unquoted.block.nova");
    expect(colorOf(source, "largo")).toMatch(/entity\.name\.function/);
    expect(colorOf(source, "otro")).toBe("string.unquoted.block.nova");
    expect(colorOf(source, "mostrar", 1)).toMatch(/keyword/);
    expect(colorOf(source, "nota")).toMatch(/comment/);
    for (const [line, kind] of [["fijo pie = texto:", "texto"], ["  devolver html: # nota", "html"]]) expect(colors(source).find(p => p.line === source.split("\n").indexOf(line) && p.text === kind)!.scopes).toMatch(KEYWORD);
    const test = 'prueba "a":\n  comprobar carta() == texto:\n    mostrar {n}\n  mostrar 1';
    expect([colorOf(test, "mostrar"), colorOf(test, "mostrar", 1)]).toEqual(["string.unquoted.block.nova", expect.stringMatching(/keyword/)]);
    expect(colorOf(source, "class")).toMatch(/entity\.other\.attribute-name/);
    expect(colorOf(source, "b ")).toMatch(/string\.quoted\.double\.html/);
    expect(colors(source).find(p => p.text === "c")!.scopes).toMatch(/string\.quoted\.double\.html.* meta\.embedded.* variable/);
    expect(colorOf(source, "si ")).toBe("text.html.nova");
    expect(colorOf(source, "&amp;")).toMatch(/constant\.character\.entity/);
    expect(colorOf(source, "{no}")).toMatch(/comment\.block\.html/);
    expect(colorOf(source, "color: red")).toBe("text.html.nova source.embedded.html");
    expect(colors(source).find(p => p.text === "d")!.scopes).toMatch(/^text\.html\.nova meta\.embedded.* variable/);
    expect(colorOf(source, "fin")).toMatch(/^text\.html\.nova$/);
    expect(colors(source).at(-1)!.scopes).toMatch(/constant\.numeric/);
  });

  it("html en una línea: las comillas de adentro no lo cierran", () => {
    const source = 'mostrar html "<a href=\\"/ver/{id}\\" title=\'x\'>{texto_a}</a> fin" + pie';
    expect(colorOf(source, "href")).toMatch(/entity\.other\.attribute-name/);
    expect(colorOf(source, "/ver/")).toMatch(/string\.quoted\.double\.html/);
    expect(colorOf(source, "id")).toMatch(/string.*meta\.embedded/);
    expect(colorOf(source, "fin")).toBe("meta.html.nova text.html.nova");
    expect(colorOf(source, "pie")).toBe("variable.other.nova");
  });

  it("algo a medio escribir no despinta lo que sigue", () => {
    for (const broken of ['mostrar "hola', 'mostrar "hola {largo(', 'mostrar html "<a href=\\"', 'mostrar html "<!--', 'mostrar html "<script>', "acción a(b: ", "acción a(b: lista de", "estructura", "dato x: ", "cambiar x", "por cada x", "agregar 1", "usar a", "repetir 3", "fijo x = (1 +"]) {
      expect(colors(`${broken}\nmostrar 5\n`).filter(p => p.line === 1).map(p => p.scopes), broken).toEqual(colors("\nmostrar 5\n").filter(p => p.line === 1).map(p => p.scopes));
    }
  });
});

describe("la página pinta con las mismas reglas", () => {
  /** Los nombres que le tocan a cada letra. */
  const letters = (lines: { from: number; to: number; scopes: string }[][]) => lines.map(line => line.flatMap(({ from, to, scopes }) => Array<string>(to - from).fill(scopes)));
  const theirs = (source: string) => letters(source.split("\n").map((_, line) => colors(source).filter(p => p.line === line).map(p => ({ from: p.start, to: p.start + p.text.length, scopes: p.scopes }))));
  const mine = (source: string) => letters(colorLines(source).map(line => line.map(p => ({ ...p, scopes: p.scopes.join(" ") }))));

  it("letra por letra, en todos los programas y en la mitad de cada uno", () => {
    for (const [name, source] of programs) for (const text of [source, source.slice(0, source.length / 2)]) expect(mine(text), `${name}\n${text}`).toEqual(theirs(text));
  });
  it("también con cualquier cosa escrita", () => {
    let state = 20261224;
    const below = (n: number) => { state = Math.imul(state ^ (state >>> 15), 2246822519) >>> 0; state = Math.imul(state ^ (state >>> 13), 3266489917) >>> 0; return (state ^ (state >>> 16)) % n; };
    const pieces = [..."\n\n\n  \"\"{}[]():,.#=+-*<>/\\&;'", "  ", "\n  ", "\n    ", " a ", " de ", " en ", "html:", "html \"", "texto:", "<b class=\"", "</", "<!--", "-->", "<style>", "</style>", "&amp;", "acción ", "estructura Caja de A:", "opciones P:", "dato ", "cambiar ", "agregar ", "por cada ", "repetir ", " veces:", "es mayor que ", "si no", "con a: ", "como ", "x", "Ñandú", "12.5", "nada", "usar ", "\\\"", "\\{"];
    for (let i = 0; i < 1500; i++) {
      const text = Array.from({ length: 5 + below(40) }, () => pieces[below(pieces.length)]).join("");
      expect(mine(text), JSON.stringify(text)).toEqual(theirs(text));
    }
  });
  it("los pedazos juntos son el programa", () => {
    for (const [, source] of programs) for (const text of [source, source.slice(0, source.length / 2)]) expect(highlight(text).map(p => p.text).join("")).toBe(text);
    expect(highlight('mostrar "a {b}"  # c')).toEqual([{ text: "mostrar", kind: "palabra" }, { text: " ", kind: "signo" }, { text: '"a ', kind: "texto" }, { text: "{", kind: "signo" }, { text: "b", kind: "nombre" }, { text: "}", kind: "signo" }, { text: '"', kind: "texto" }, { text: "  ", kind: "signo" }, { text: "# c", kind: "comentario" }]);
    expect(highlight("")).toEqual([]);
  });
});

// ---------- errores y completar ----------

describe("los errores mientras se escribe", () => {
  const marks = (text: string, files: Record<string, string> = {}, file = "a.nova") => analyze(text, file, from(files));
  it("con líneas y columnas desde cero, y qué hacer", () => {
    expect(marks("fijo edad = 1\nmostrar edda")).toEqual([{ from: [1, 8], to: [1, 12], code: "N301", message: '"edda" no existe', help: '¿Quisiste decir "edad"?', warning: false }]);
    expect(marks("mostrar 1")).toEqual([]);
    expect(marks('usar suma de "listas"').map(m => [m.code, m.warning])).toEqual([["N601", true]]);
  });
  it("lo que está mal en otro archivo va en la línea que lo trae, aunque venga de más lejos", () => {
    const files = { "b.nova": 'usar tres de "c/c.nova"\nacción dos() devuelve entero:\n  devolver tres()', "c/c.nova": "acción tres() devuelve entero:\n  devolver x", "d.nova": "fijo d = 1" };
    const text = 'usar d de "d.nova" # "b.nova"\nusar dos de "b.nova"\nmostrar dos() + d';
    expect(marks(text, files)).toEqual([{ from: [1, 12], to: [1, 20], code: "N301", message: 'En c/c.nova, línea 2: "x" no existe', help: undefined, warning: false }]);
    expect(marks(`${text}\nmostrar y y`, files, "./a.nova").map(m => m.from)).toContainEqual([3, 8]);
    expect(marks('usar dos de "b.nova"\nmostrar dos()', Object.fromEntries(Object.entries(files).map(([k, v]) => [`/mi carpeta/${k}`, v])), "/mi carpeta/a.nova")[0].message).toBe('En c/c.nova, línea 2: "x" no existe');
  });
  it("a medio escribir, siempre contesta", () => {
    for (const [, source] of programs) for (let i = 0; i < source.length; i += 37) expect(Array.isArray(marks(source.slice(0, i)))).toBe(true);
  });
  it("propone el arreglo cuando es uno solo", () => {
    const fix = (text: string) => marks(text).flatMap(m => fixes(text, m));
    expect(fix("fijo edad = 1\nmostrar edda")).toEqual([{ title: 'Cambiarlo por "edad"', from: [1, 8], to: [1, 12], text: "edad" }]);
    expect(fix("mostrar suma([1])")).toEqual([{ title: 'Traer suma de "listas"', from: [0, 0], to: [0, 0], text: 'usar suma de "listas"\n\n' }]);
    expect(fix("mostrar 1 +")).toEqual([]);
  });
});

describe("la extensión", () => {
  const json = (path: string) => JSON.parse(read(`../editor/vscode/${path}`));
  it("va con la misma versión que el lenguaje, y nombra archivos que existen", () => {
    const { version, contributes, icon } = json("package.json");
    expect(version).toBe(JSON.parse(read("../package.json")).version);
    const [language] = contributes.languages;
    for (const path of [icon, language.configuration, language.icon.light, language.icon.dark, contributes.grammars[0].path, contributes.snippets[0].path]) expect(existsSync(new URL(`../editor/vscode/${path}`, import.meta.url)), path).toBe(true);
  });
  it("las plantillas están bien escritas", () => {
    for (const [name, { body }] of Object.entries(json("snippets/nova.json") as Record<string, { body: string[] }>)) {
      let code = `${body.join("\n")}\n`;
      code = code.replace(/^( *)\$\d$/gm, "$1mostrar 1").replace(/\$\d/g, "");
      while (/\$/.test(code)) code = code.replace(/\$\{\d+:([^${}]*(?:\$\{\d+:[^{}]*\}[^${}]*)*)\}/g, "$1");
      const { diagnostics } = parse(code);
      expect(diagnostics.map(d => d.message), `${name}\n${code}`).toEqual([]);
      expect(format(code).code, name).toBe(code);
    }
  });
  it("la sangría sube después de dos puntos y baja en si no y si falla", () => {
    const { indentationRules, onEnterRules } = json("language-configuration.json");
    const [up, down, enter] = [indentationRules.increaseIndentPattern, indentationRules.decreaseIndentPattern, onEnterRules[0].beforeText].map(p => new RegExp(p));
    for (const line of ["si x:", "  por cada a en b: # nota", "devolver html:"]) expect(up.test(line), line).toBe(true);
    for (const line of ["# nota:", 'mostrar "a: b"', "dato x: entero = 1"]) expect(up.test(line), line).toBe(false);
    for (const line of ["  si no:", "  sino:", "  si no si x > 1:", "  si falla:", "  si falla motivo: # nota"]) expect(down.test(line), line).toBe(true);
    for (const line of ["  si no activo:", "  si x:", "  si falta:"]) expect(down.test(line), line).toBe(false);
    for (const line of ["  devolver x", "  devolver", "  cortar", '  fallar "no: {x}"', "    seguir"]) expect(enter.test(line), line).toBe(true);
    for (const line of ["  devolver html:", "  devolver sumar(", "  devolver [", "  mostrar 1", "  devolver suma(1,"]) expect(enter.test(line), line).toBe(false);
  });
});

describe("completar", () => {
  it("ofrece todas las palabras, con su tilde, los tipos y la biblioteca entera", () => {
    const all = completions();
    const labels = all.map(c => c.label);
    for (const word of ["acción", "según", "por cada", "si falla", "mostrar", "verdadero", "lista de", "opcional", "texto", "largo", "ordenar", "Fecha", "visitar", "pi"]) expect(labels).toContain(word);
    for (const word of new Set([...RESERVED, ...CONTEXTUAL])) expect(labels.some(l => fold(l).split(" ").includes(fold(word))), word).toBe(true);
    expect(labels.filter(l => l.startsWith("_"))).toEqual([]);
    expect(all.find(c => c.label === "ordenar")).toEqual({ label: "ordenar", kind: "acción", detail: "ordenar(lista de A) devuelve lista de A", needs: ["ordenar", "listas"] });
    expect(all.find(c => c.label === "filtrar")!.detail).toMatch(/^filtrar de A\(.*\) devuelve lista de A$/);
  });
  it("lo que hay que traer se puede traer", () => {
    for (const { needs } of completions()) if (needs) expect(build(`usar ${needs[0]} de "${needs[1]}"`).diagnostics, needs.join()).toEqual([]);
  });
  it.each([
    ["mostrar 1", [0, 0], 'usar suma de "listas"\n\n'], ["", [0, 0], 'usar suma de "listas"\n\n'],
    ["# Precios\n\nmostrar 1", [2, 0], 'usar suma de "listas"\n\n'], ['programa "P"\n\nmostrar 1', [1, 0], 'usar suma de "listas"\n'],
    ['usar pi de "números"\nmostrar pi', [1, 0], 'usar suma de "listas"\n'], ['usar mayor de "listas" # a\nmostrar 1', [0, 10], ", suma"], ['usar "b.nova"', [1, 0], '\nusar suma de "listas"\n'],
    ['usar mayor, suma de "listas"', undefined, ""]
  ])("agrega el usar donde va: %j", (text, at, wanted) => {
    expect(bring(text, "suma", "listas")).toEqual(at && { at, text: wanted });
  });
  it("los nombres del programa", () => {
    const names = namesIn(program("estructura Producto:", "  precio: entero", "acción total(ps: lista de Producto) devuelve entero:", '  dato suma = 0 # nada "x"', '  mostrar "hola {ps}, chau"', "  devolver suma"));
    expect(names).toEqual([{ label: "Producto", kind: "tipo", detail: "estructura Producto" }, { label: "precio", kind: "dato", detail: "" }, { label: "total", kind: "acción", detail: "total(ps: lista de Producto) devuelve entero" }, { label: "ps", kind: "dato", detail: "" }, { label: "suma", kind: "dato", detail: "" }]);
  });
});
