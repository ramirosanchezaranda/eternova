/**
 * Los colores de eterNova, en el formato de VS Code (TextMate). La página usa los mismos.
 * Después de tocarlos: npm run editor:gramatica
 *
 * Las expresiones usan solo lo que VS Code y JavaScript entienden igual: sin \b, que en
 * JavaScript no conoce las tildes, y con largo fijo para mirar hacia atrás.
 */
import { VERBS } from "../../src/natural.js";

export interface Rule {
  name?: string;
  contentName?: string;
  match?: string;
  begin?: string;
  end?: string;
  while?: string;
  captures?: Record<string, Rule>;
  beginCaptures?: Record<string, Rule>;
  endCaptures?: Record<string, Rule>;
  include?: string;
  patterns?: Rule[];
}
export interface Grammar { name: string; scopeName: string; patterns: Rule[]; repository: Record<string, Rule> }

const LETTER = "[\\p{L}\\p{Nd}_]";
const NAME = `[\\p{L}_]${LETTER}*`;
/** Alguna de esas palabras, entera y con o sin tildes. */
const word = (...all: string[]): string => `(?<!${LETTER})(?:${all.map(w => w.replace("ó", "[oó]").replace("ú", "[uú]").replace("á", "[aá]").replace("í", "[ií]")).join("|")})(?!${LETTER})`;
const END = "\\s*(?:#.*)?$";
/** Entre dos valores: después de algo que terminó, y antes de algo que empieza. */
const AFTER = `(?<=[\\p{L}\\p{Nd}_)\\]}"] )`;
const BEFORE = "(?=\\s+-?[^\\s=+*/%<>!.,:)-])";

const KEYWORD = "keyword.control.nova";
const STORAGE = "storage.type.nova";
const TYPE = "entity.name.type.nova";
const ACTION = "entity.name.function.nova";
const FIELD = "variable.other.property.nova";
const VARIABLE = "variable.other.nova";
const SIGN = "keyword.operator.nova";

const use = (...names: string[]): Rule[] => names.map(name => ({ include: `#${name}` }));
const named = (...names: (string | Rule | undefined)[]): Record<string, Rule> =>
  Object.fromEntries(names.flatMap((name, i) => name ? [[String(i + 1), typeof name === "string" ? { name } : name]] : []));

/**
 * Lo que va adentro de un html. "stop" es dónde se corta aunque falte cerrar algo: en una sola línea,
 * en la comilla que termina el texto; en un bloque, en ningún lado. "quote" es cómo se escriben las comillas.
 */
function markup(prefix: string, quote: string, stop: string, escape: string): Record<string, Rule> {
  const attributes = `${prefix}atributos`;
  const string = (mark: string, name: string): Rule => ({
    name: `string.quoted.${name}.html`, begin: mark, end: `${mark}${stop}`, patterns: use(escape, "llaves", "entidad")
  });
  return {
    [prefix]: {
      patterns: [
        ...use(escape, "llaves", "entidad"),
        { name: "comment.block.html", begin: "<!--", end: `-->${stop}` },
        { name: "meta.tag.html", begin: "<!", end: `>${stop}` },
        {
          begin: `(<)(script|style|noscript|iframe|xmp|noembed|noframes)(?![^\\s/>])((?:"[^"]*"|'[^']*'|[^>"'])*)(>)`, end: `(</)(\\2)\\s*(>)${stop}`, contentName: "source.embedded.html",
          beginCaptures: named("punctuation.definition.tag.html", "entity.name.tag.html", { patterns: use(attributes) }, "punctuation.definition.tag.html"),
          endCaptures: named("punctuation.definition.tag.html", "entity.name.tag.html", "punctuation.definition.tag.html")
        },
        {
          name: "meta.tag.html", begin: "(</?)([A-Za-z][^\\s/>{}\"'\\\\]*)", end: `(/?>)${stop}`,
          beginCaptures: named("punctuation.definition.tag.html", "entity.name.tag.html"), endCaptures: named("punctuation.definition.tag.html"), patterns: use(attributes)
        }
      ]
    },
    [attributes]: { patterns: [string(quote, "double"), string("'", "single"), ...use("llaves"), { name: "entity.other.attribute-name.html", match: "[^\\s=/>\"'{}\\\\]+" }] }
  };
}

/** Un bloque: empieza con esa línea y sigue mientras haya más indentación. */
const block = (header: string, more: Rule): Rule => ({ begin: `^(\\s*)${header}`, while: `^(?=\\1\\s+\\S|\\s*$)`, ...more });

// ---------- la forma natural ----------

/** Los verbos que dicen eso, al empezar la línea. Pueden ir con mayúscula. */
/** usa archivos, internet y preguntas */
const PERMITS: Rule = { begin: `(?<!${LETTER})(usa)(?!${LETTER})`, end: `(?=:${END}|y\\s+(?:puede|no)|,\\s*(?:puede|no))|$`, beginCaptures: named(KEYWORD), patterns: [{ name: KEYWORD, match: `(?<!${LETTER})(?:archivos|internet|preguntas|nada|y|e)(?!${LETTER})` }] };
const verbs = (...actions: string[]): string => `^\\s*(${word(...Object.keys(VERBS).filter(v => actions.includes(VERBS[v])).map(v => `[${v[0].toUpperCase()}${v[0]}]${v.slice(1)}`))})`;
/** Todas esas palabras son del lenguaje: cada una entre paréntesis, para nombrarlas. */
const said = (phrase: string): string => phrase.split(" ").map(w => `(${w.replace(/[óúáí]/g, v => ({ ó: "[oó]", ú: "[uú]", á: "[aá]", í: "[ií]" })[v]!)})`).join("\\s+") + `(?!${LETTER})`;
const words = (n: number): string[] => Array<string>(n).fill(KEYWORD);
const phrase = (text: string): Rule => ({ match: `(?<!${LETTER})${said(text)}`, captures: named(...words(text.split(" ").length)) });
const ONE = "una|unos|unas|un";
/** Después de un verbo, no es una frase si sigue como un nombre: "sumar(1, 2)", "leer = 1". */
const FREE = "(?=\\s+[^=.\\s])";
const saved: Rule = { match: `(?<!${LETTER})(guardad[oa])\\s+(en)(?=\\s*"[^"]*"${END})`, captures: named(...words(2)) };
const fixed: Rule = { match: `(?<!${LETTER})(y)\\s+(no)\\s+(cambia)(?=${END})`, captures: named(...words(3)) };
/** un nombre (texto) que empieza en "Ana" */
const field = (stop: string): Rule[] => [
  { begin: `(?:(?<!${LETTER})(${ONE})\\s+)?(?<!${LETTER})(${NAME})\\s*\\(`, end: "\\)|$", beginCaptures: named(KEYWORD, FIELD), patterns: use("tipo") },
  { begin: `(?<!${LETTER})(que)\\s+(empieza)\\s+(en|con)(?!${LETTER})`, end: stop, beginCaptures: named(...words(3)), patterns: use("valor") }
];
const MANY: Rule = { name: "support.type.nova", match: word("textos", "enteros", "decimales", "booleanos", "listas", "diccionarios") };

const natural: Rule[] = [
  {
    begin: `${verbs("crear")}\\s+(una)\\s+(funci[oó]n|acci[oó]n)\\s+(${NAME})`, end: `:(?=${END})|^(?=[^\\s)#])`, beginCaptures: named(KEYWORD, KEYWORD, STORAGE, ACTION),
    patterns: [
      ...use("comentario"), phrase("que no recibe nada"), phrase("que recibe"), phrase("puede fallar"), PERMITS, phrase("no usa nada"),
      { begin: `(?<!${LETTER})(devuelve)(?:\\s+(${ONE}))?(?!${LETTER})`, end: `(?=,|:${END})|(?<=\\s)(?=y\\s+(?:puede|usa|no\\s+usa)(?!${LETTER}))|$`, beginCaptures: named(...words(2)), patterns: use("tipo") },
      ...field(`(?=[,:]|\\s+y\\s+(?:devuelve|puede|usa|no\\s+usa|(?:${ONE})\\s|${NAME}\\s*\\())|$`),
      { match: `(?<!${LETTER})(de|a)\\s+(${NAME})`, captures: named(KEYWORD, TYPE) }, { name: KEYWORD, match: word("y", "que") }
    ]
  },
  block(`(${verbs("crear").slice(5, -1)})\\s+(una)\\s+(estructura)\\s+(${NAME})((?:\\s+(?:de|a)\\s+${NAME})*)\\s+(que)\\s+(tiene)\\s*(?=:)`, {
    beginCaptures: named(undefined, KEYWORD, KEYWORD, STORAGE, TYPE, { patterns: use("tipo") }, KEYWORD, KEYWORD), patterns: [...use("comentario"), ...field("$"), ...use("campo", "por_defecto")]
  }),
  block(`(${verbs("crear").slice(5, -1)})\\s+(un)\\s+(tipo)\\s+(${NAME})((?:\\s+(?:de|a)\\s+${NAME})*)\\s+(que)\\s+(puede)\\s+(ser)\\s*(?=:)`, {
    beginCaptures: named(undefined, KEYWORD, KEYWORD, STORAGE, TYPE, { patterns: use("tipo") }, KEYWORD, KEYWORD, KEYWORD), patterns: [...use("comentario"), { begin: "\\(", end: "\\)|$", patterns: use("comentario", "campo", "por_defecto") }, { name: "variable.other.enummember.nova", match: NAME }]
  }),
  {
    begin: `${verbs("crear")}\\s+(un)\\s+(dato)(?:\\s+(fijo)(?=\\s+(?!que\\s)))?\\s+(${NAME})\\s*(\\((?:[^()]|\\([^()]*\\))*\\))?(?:\\s*(que))?(?:\\s*(empieza)\\s+(en|con)|\\s*(vale))?(?!${LETTER})`, end: "$",
    beginCaptures: named(KEYWORD, KEYWORD, STORAGE, STORAGE, VARIABLE, { patterns: use("tipo") }, KEYWORD, KEYWORD, KEYWORD, KEYWORD),
    patterns: [fixed, saved, ...use("código")]
  },
  {
    begin: `${verbs("crear")}\\s+(una?)(?=\\s+(?:lista\\s+de|diccionario)(?!${LETTER}))`, end: "$", beginCaptures: named(KEYWORD, KEYWORD),
    patterns: [
      { match: `(?<!${LETTER})(llamad[oa])\\s+(${NAME})`, captures: named(KEYWORD, VARIABLE) },
      { begin: `(?<!${LETTER})(que)\\s+(?:(empieza)\\s+(en|con)|(vale))(?!${LETTER})`, end: "$", beginCaptures: named(...words(4)), patterns: [saved, fixed, ...use("código")] },
      saved, ...use("texto"), MANY, ...use("tipo")
    ]
  },
  {
    begin: `${verbs("crear")}\\s+(una)\\s+(lista)\\s+(${NAME})\\s+(con)(?!${LETTER})`, end: "$", beginCaptures: named(KEYWORD, KEYWORD, KEYWORD, VARIABLE, KEYWORD),
    patterns: [{ match: `(?<!${LETTER})(?:(por)\\s+)?(cada)\\s+(${NAME})\\s+(de|en)(?!${LETTER})`, captures: named(KEYWORD, KEYWORD, VARIABLE, KEYWORD) }, { match: `(?<!${LETTER})(que)\\s+(cumpl[ae])(?!${LETTER})`, captures: named(...words(2)) }, ...use("código")]
  },
  {
    begin: `${verbs("crear")}\\s+(una)\\s+(prueba)(?=\\s*")`, end: `(?=:${END})|$`, beginCaptures: named(...words(3)),
    patterns: [{ match: `(?:${AFTER}(con)\\s+|(?<=,\\s))(respuestas|argumentos|archivos|entorno|internet|momento)(?=\\s*[\\[{"])`, captures: named(KEYWORD, KEYWORD) }, ...use("código")]
  },
  { begin: `${verbs("usar")}(?:\\s+(todo))?${FREE}`, end: "$", beginCaptures: named(...words(2)), patterns: [{ name: KEYWORD, match: `${word("de")}(?=\\s*")` }, ...use("código")] },
  {
    begin: `^\\s*([Pp]ara)\\s+(cada)\\s+(${NAME})(?:\\s*,\\s*(${NAME}))?\\s+(de|en|desde)(?!${LETTER})`, end: "$", beginCaptures: named(KEYWORD, KEYWORD, VARIABLE, VARIABLE, KEYWORD),
    patterns: [{ name: KEYWORD, match: `${AFTER}(?:hasta|de\\s+a)${BEFORE}` }, ...use("código")]
  },
  { begin: `${verbs("repetir")}${FREE}`, end: "$", beginCaptures: named(KEYWORD), patterns: [{ name: KEYWORD, match: `${AFTER}veces(?=\\s*:${END})` }, ...use("código")] },
  { begin: `${verbs("cambiar")}\\s+(${NAME})`, end: `${AFTER}(a|por)(?=\\s)|$`, beginCaptures: named(KEYWORD, VARIABLE), endCaptures: named(KEYWORD), patterns: use("posición", "código") },
  { begin: `${verbs("agregar", "sumar")}${FREE}`, end: "$", beginCaptures: named(KEYWORD), patterns: [{ name: KEYWORD, match: `${AFTER}a(?=\\s+${NAME}(?:[.\\[].*)?${END})` }, ...use("código")] },
  { begin: `${verbs("restar")}${FREE}`, end: "$", beginCaptures: named(KEYWORD), patterns: [{ name: KEYWORD, match: `${AFTER}de(?=\\s+${NAME}(?:[.\\[].*)?${END})` }, ...use("código")] },
  {
    begin: `${verbs("preguntar", "leer")}${FREE}`, end: "$", beginCaptures: named(KEYWORD),
    patterns: [
      { match: `(?<!${LETTER})(y)\\s+(guardemos)\\s+(la)\\s+(respuesta)\\s+(en)\\s+(${NAME})(?:\\s+(como)(?:\\s+(un))?(?:\\s+(n[uú]mero))?\\s+(entero|decimal))?(?=${END})`, captures: named(...words(5), VARIABLE, ...words(4)) },
      { match: `(?<!${LETTER})(y)\\s+(guardemos)\\s+(el)\\s+(texto)\\s+(en)\\s+(${NAME})(?=${END})`, captures: named(...words(5), VARIABLE) },
      { match: `(?<=\\s)(el)\\s+(archivo)(?=\\s)`, captures: named(...words(2)) }, ...use("código")
    ]
  },
  {
    begin: `${verbs("ordenar")}\\s+(${NAME})`, end: "$", beginCaptures: named(KEYWORD, VARIABLE),
    patterns: [
      { match: `(?<!${LETTER})(de)\\s+(mayor|menor)\\s+(a)\\s+(mayor|menor)(?=${END})`, captures: named(...words(4)) },
      { match: `(?<=\\s)(por)\\s+(${NAME})`, captures: named(KEYWORD, FIELD) }, ...use("posición", "código")
    ]
  },
  { match: `^\\s*([Cc]uando)\\s+(alguien)\\s+(?:(entre)\\s+(a)|(mande)\\s+(?:(un)\\s+(formulario)|(datos|algo))\\s+(a))(?=\\s*")`, captures: named(...words(9)) },
  { match: `${verbs("responder")}\\s+(con)(?:\\s+(la)\\s+(p[aá]gina)(?=\\s+[^\\s=.]))?(?!${LETTER})`, captures: named(...words(4)) },
  { begin: `${verbs("escuchar")}\\s+(en)\\s+(el)\\s+(puerto)`, end: "$", beginCaptures: named(...words(4)), patterns: [{ name: KEYWORD, match: `${AFTER}en${BEFORE}` }, ...use("código")] },
  { match: `${verbs("publicar")}\\s+(la)\\s+(carpeta)(?!${LETTER})`, captures: named(...words(3)) },
  { match: `${verbs("borrar")}\\s+(el)\\s+(archivo)(?!${LETTER})`, captures: named(...words(3)) },
  { begin: `${verbs("escribir")}${FREE}`, end: "$", beginCaptures: named(KEYWORD), patterns: [{ match: `(?<=\\s)(en)\\s+(el)\\s+(archivo)(?=\\s)`, captures: named(...words(3)) }, ...use("código")] },
  { match: `^\\s*(si)\\s+(falla)\\s+(por)\\s+(una?)(?!${LETTER})`, captures: named(...words(4)) },
  { match: `^\\s*([Nn]o)\\s+(hagamos)\\s+(nada)(?=${END})`, captures: named(...words(3)) },
  { match: `${verbs("fallar")}\\s+(con)(?:\\s+(el)\\s+(motivo)(?=\\s+\\S))?(?!${LETTER})`, captures: named(...words(4)) },
  { begin: `${verbs("comprobar")}\\s+(que)\\s+(falla)(?!${LETTER})`, end: "$", beginCaptures: named(...words(3)), patterns: [{ name: KEYWORD, match: `${AFTER}con(?=\\s+(?!${NAME}\\s*[,:]|nada\\s*:))` }, ...use("código")] },
  { match: `${verbs("comprobar")}(?:\\s+(que)(?!${LETTER}))?`, captures: named(...words(2)) },
  { match: `${verbs("mostrar", "devolver", "fallar", "quitar", "permitir", "publicar", "escuchar", "intentar", "cortar", "seguir")}(?!\\s*[=.])`, captures: named(KEYWORD) }
];

/** "fijo pie = html:" y "devolver texto:", con lo que va debajo. */
const text = (kind: string, more: Rule): Rule => ({
  begin: `^(?=(\\s*)(?:${word("dato", "fijo", "cambiar", "devolver", "mostrar", "comprobar")}|(?:${Object.keys(VERBS).map(v => `[${v[0].toUpperCase()}${v[0]}]${v.slice(1)}`).join("|")})(?!${LETTER})(?!\\s+una\\s+(?:funci|acci))))(.*(?<!${LETTER}))(${kind})(\\s*:${END})`, while: `^(?=\\1\\s+\\S|\\s*$)`,
  beginCaptures: named(undefined, { patterns: use("con_tipo", "código") }, "support.type.nova", { patterns: use("comentario") }), ...more
});
/** Una definición: "estructura Caja de A:", con sus líneas debajo. */
const definition = (kind: string, patterns: Rule[]): Rule => block(`(${kind})\\s+(${NAME})((?:\\s+(?:de|a)\\s+${NAME})*)\\s*(?=:)`, { beginCaptures: named(undefined, STORAGE, TYPE, { patterns: use("tipo") }), patterns });

export function grammar(): Grammar {
  const repository: Record<string, Rule> = {
    comentario: { name: "comment.line.number-sign.nova", match: "#.*$" },
    número: { name: "constant.numeric.nova", match: `(?<!${LETTER})\\d+(?:\\.\\d+)?` },
    escape: { name: "constant.character.escape.nova", match: "\\\\." },
    // En un bloque, la barra es una barra común, salvo para escribir una llave.
    escape_de_bloque: { name: "constant.character.escape.nova", match: "\\\\[{}]" },
    entidad: { name: "constant.character.entity.html", match: "&(?:[A-Za-z][A-Za-z0-9]*|#[0-9]+|#[xX][0-9a-fA-F]+);" },

    // "Hola, {nombre}": lo de adentro es código, que puede tener sus propios textos y llaves.
    llaves: {
      begin: "\\{", end: "\\}|$", contentName: "meta.embedded.expression.nova", patterns: use("diccionario", "código"),
      beginCaptures: { 0: { name: "punctuation.definition.template-expression.begin.nova" } }, endCaptures: { 0: { name: "punctuation.definition.template-expression.end.nova" } }
    },
    diccionario: { begin: "\\{", end: "\\}|$", patterns: use("diccionario", "código") },
    texto: { name: "string.quoted.double.nova", begin: '"', end: '"|$', patterns: use("escape", "llaves") },
    html: { name: "meta.html.nova", contentName: "text.html.nova", begin: '(?<![\\p{L}\\p{Nd}_])(html)\\s*(")', end: '(")|$', beginCaptures: named("support.type.nova", "string.quoted.double.nova"), endCaptures: named("string.quoted.double.nova"), patterns: use("en_línea") },
    ...markup("en_línea", '\\\\"', '|(?=")|$', "escape"),
    ...markup("en_bloque", '"', "", "escape_de_bloque"),

    // Lo que sigue a ":", "devuelve", "de" y "como".
    tipo: {
      patterns: [
        ...use("comentario"),
        { match: `(?<!${LETTER})(entre)\\s+(-?[\\d.]+)\\s+(y)\\s+(-?[\\d.]+)`, captures: named(KEYWORD, "constant.numeric.nova", KEYWORD, "constant.numeric.nova") },
        { match: `(?<!${LETTER})(desde)\\s+(-?[\\d.]+)`, captures: named(KEYWORD, "constant.numeric.nova") },
        { name: KEYWORD, match: word("devuelve", "de", "a") },
        { name: "storage.type.nova", match: word("acción") },
        { name: "support.type.nova", match: word("texto", "entero", "decimal", "booleano", "html", "lista", "diccionario", "opcional") },
        { name: TYPE, match: NAME },
        { begin: "\\(", end: "\\)|$", patterns: use("tipo") }
      ]
    },
    /** nombre: tipo, de un parámetro o de un campo. */
    campo: { begin: `(${NAME})\\s*:`, end: "(?=[=,)#])|$", beginCaptures: named(FIELD), patterns: use("tipo") },
    por_defecto: { begin: "=", end: "(?=[,)#])|$", beginCaptures: { 0: { name: SIGN } }, patterns: use("valor") },
    /** Un valor que puede tener comas y paréntesis adentro. */
    valor: { patterns: [{ begin: "[(\\[{]", end: "[)\\]}]|$", patterns: use("valor") }, ...use("código")] },

    definición: {
      patterns: [
        // "respondamos con la página:", y debajo lo que lleva.
        { begin: `^(?=(\\s*)\\S)(${verbs("responder").slice(1)}\\s+(con)\\s+(la)\\s+(p[aá]gina))(\\s*:${END})`, while: `^(?=\\1\\s+\\S|\\s*$)`, beginCaptures: named(undefined, undefined, ...words(4), { patterns: use("comentario") }), contentName: "text.html.nova", patterns: use("en_bloque") },
        text("html", { contentName: "text.html.nova", patterns: use("en_bloque") }),
        text("texto", { contentName: "string.unquoted.block.nova", patterns: use("escape_de_bloque", "llaves") }),
        definition("estructura", use("comentario", "campo", "por_defecto")),
        definition("opciones", [...use("comentario"), { begin: "\\(", end: "\\)|$", patterns: use("comentario", "campo", "por_defecto") }, { name: "variable.other.enummember.nova", match: NAME }]),
        {
          // Termina en los dos puntos del final. Si faltan, en la próxima línea que empiece sin indentación.
          begin: `(${word("acción", "función")})\\s+(${NAME})`, end: `:(?=${END})|^(?=[^\\s)#])`, beginCaptures: named(STORAGE, ACTION),
          patterns: [...use("comentario"), { begin: `(${word("acción")})\\(`, end: "\\)|$", beginCaptures: named(STORAGE), patterns: use("tipo") }, { begin: "\\(", end: "\\)|^(?=[^\\s)#])", patterns: use("comentario", "campo") }, { match: `(${word("o")})\\s+(${word("falla")})`, captures: named(KEYWORD, KEYWORD) }, PERMITS, ...use("tipo")]
        },
        ...use("con_tipo")
      ]
    },
    con_tipo: { begin: `(${word("dato", "fijo")})\\s+(${NAME})\\s*:`, end: "(?=[=#])|$", beginCaptures: named(STORAGE, VARIABLE), patterns: use("tipo") },

    // Las palabras que valen solo en su lugar: cada instrucción conoce las suyas.
    instrucción: {
      patterns: [
        ...natural,
        { begin: `^\\s*(${word("usar")})`, end: "$", beginCaptures: named(KEYWORD), patterns: [{ name: KEYWORD, match: `${word("de")}(?=\\s*")` }, ...use("código")] },
        {
          begin: `(${word("por")})\\s+(${word("cada")})\\s+(${NAME})(?:\\s*,\\s*(${NAME}))?`, end: "$", beginCaptures: named(KEYWORD, KEYWORD, VARIABLE, VARIABLE),
          patterns: [{ name: KEYWORD, match: `${AFTER}(?:en|desde|hasta|de\\s+a)${BEFORE}` }, ...use("código")]
        },
        { begin: `^\\s*(${word("repetir")})`, end: "$", beginCaptures: named(KEYWORD), patterns: [{ name: KEYWORD, match: `${AFTER}veces(?=\\s*:${END})` }, ...use("código")] },
        { begin: `^\\s*(${word("cambiar")})\\s+(${NAME})`, end: `${AFTER}(a)(?=\\s)|$`, beginCaptures: named(KEYWORD, VARIABLE), endCaptures: named(KEYWORD), patterns: use("posición", "código") },
        { begin: `^\\s*(${word("agregar")})`, end: "$", beginCaptures: named(KEYWORD), patterns: [{ name: KEYWORD, match: `${AFTER}a(?=\\s+${NAME}(?:[.\\[].*)?${END})` }, ...use("código")] },
        { begin: `^\\s*(${word("escuchar")})`, end: "$", beginCaptures: named(KEYWORD), patterns: [{ name: KEYWORD, match: `${AFTER}en${BEFORE}` }, ...use("código")] },
        { match: `^\\s*(${word("publicar", "permitir")})(?!\\s*[(.\\[=])`, captures: named(KEYWORD) },
        {
          begin: `^\\s*(${word("prueba")})(?=\\s*")`, end: `(?=:${END})|$`, beginCaptures: named(KEYWORD),
          patterns: [{ match: `(?:${AFTER}(con)\\s+|(?<=,\\s))(respuestas|argumentos|archivos|entorno|internet|momento)(?=\\s*[\\[{"])`, captures: named(KEYWORD, KEYWORD) }, ...use("código")]
        },
        { begin: `^\\s*(${word("comprobar")})\\s+(${word("falla")})`, end: "$", beginCaptures: named(KEYWORD, KEYWORD), patterns: [{ name: KEYWORD, match: `${AFTER}con(?=\\s+(?!${NAME}\\s*[,:]|nada\\s*:))` }, ...use("código")] },
        { match: `^\\s*(${word("comprobar")})(?![(.\\[]|\\s*=(?!=))`, captures: named(KEYWORD) },
        { match: `^\\s*(${word("cortar", "seguir")})(?=${END})`, captures: named(KEYWORD) },
        { match: `^\\s*(${word("caso")})(?=\\s*["\\p{L}\\p{Nd}_-])`, captures: named(KEYWORD) },
        { match: `^\\s*(${word("opciones")})\\s+(${NAME})`, captures: named(STORAGE, TYPE) },
        { match: `(${word("estructura")})\\s+(${NAME})`, captures: named(STORAGE, TYPE) },
        { match: `(${word("dato", "fijo")})\\s+(${NAME})`, captures: named(STORAGE, VARIABLE) },
        { name: KEYWORD, match: `${AFTER}guardado\\s+en(?=\\s*")` }
      ]
    },
    posición: { begin: "\\[", end: "\\]|$", patterns: use("posición", "código") },

    código: {
      patterns: [
        ...use("comentario", "html", "texto", "número", "instrucción"),
        { name: FIELD, match: `(?<=\\.)${NAME}(?!${LETTER}|\\()|(?<=\\(|, )${NAME}(?=\\s*:)` }, // un campo se puede llamar como una palabra: punto.y
        { name: "keyword.operator.expression.nova", match: `${word("es")}\\s+(?:igual\\s+a|distinto\\s+de|(?:mayor|menor)\\s+(?:que|o\\s+igual\\s+(?:que|a)))(?!${LETTER})` },
        { name: "keyword.operator.expression.nova", match: `${word("está")}\\s+vac[ií][oa](?!${LETTER})` },
        { match: `(${word("es")})\\s+(${NAME})`, captures: named("keyword.operator.expression.nova", "variable.other.enummember.nova") },
        { name: STORAGE, match: `${word("con")}(?=\\s+${NAME}\\s*(?:,\\s*${NAME}\\s*)*:)` },
        { begin: `(?<=\\) )como(?=\\s)`, end: `(?=[^\\p{L}\\p{Nd}_\\s]|${word("si", "sino", "y", "o", "es", "como")})|$`, beginCaptures: { 0: { name: KEYWORD } }, patterns: use("tipo") },
        { name: "constant.language.nova", match: word("verdadero", "falso", "nada") },
        { name: "variable.language.nova", match: word("resultado") },
        { name: "keyword.operator.expression.nova", match: word("y", "o", "no", "es", "hay") },
        { name: STORAGE, match: word("dato", "fijo", "acción", "estructura") },
        { name: KEYWORD, match: word("programa", "cambiar", "agregar", "quitar", "mostrar", "devolver", "requiere", "asegura", "si", "sino", "mientras", "repetir", "por", "falta", "falla", "fallar", "intentar", "usar", "atender", "escuchar", "según") },
        { name: TYPE, match: `(?<!${LETTER})\\p{Lu}${LETTER}*` },
        { name: ACTION, match: `(?<!${LETTER})${NAME}(?=\\()` },
        { name: VARIABLE, match: `(?<!${LETTER})${NAME}` },
        { name: SIGN, match: "[=!<>]=|[=<>+*/%-]" }
      ]
    }
  };
  return { name: "eterNova", scopeName: "source.nova", patterns: use("definición", "código"), repository };
}
