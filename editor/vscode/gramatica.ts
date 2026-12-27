/**
 * Los colores de eterNova, en el formato de VS Code (TextMate). La página usa los mismos.
 * Después de tocarlos: npm run editor:gramatica
 *
 * Las expresiones usan solo lo que VS Code y JavaScript entienden igual: sin \b, que en
 * JavaScript no conoce las tildes, y con largo fijo para mirar hacia atrás.
 */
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
const word = (...all: string[]): string => `(?<!${LETTER})(?:${all.map(w => w.replace("ó", "[oó]").replace("ú", "[uú]")).join("|")})(?!${LETTER})`;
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
/** "fijo pie = html:" y "devolver texto:", con lo que va debajo. */
const text = (kind: string, more: Rule): Rule => block(`(?:(${word("comprobar")})|(?=${word("dato", "fijo", "cambiar", "devolver", "mostrar")}))(.*(?<!${LETTER}))(${kind})(\\s*:${END})`, { beginCaptures: named(undefined, KEYWORD, { patterns: use("código") }, "support.type.nova", { patterns: use("comentario") }), ...more });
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
        text("html", { contentName: "text.html.nova", patterns: use("en_bloque") }),
        text("texto", { contentName: "string.unquoted.block.nova", patterns: use("escape_de_bloque", "llaves") }),
        definition("estructura", use("comentario", "campo", "por_defecto")),
        definition("opciones", [...use("comentario"), { begin: "\\(", end: "\\)|$", patterns: use("comentario", "campo", "por_defecto") }, { name: "variable.other.enummember.nova", match: NAME }]),
        {
          // Termina en los dos puntos del final. Si faltan, en la próxima línea que empiece sin indentación.
          begin: `(${word("acción")})\\s+(${NAME})`, end: `:(?=${END})|^(?=[^\\s)#])`, beginCaptures: named(STORAGE, ACTION),
          patterns: [...use("comentario"), { begin: `(${word("acción")})\\(`, end: "\\)|$", beginCaptures: named(STORAGE), patterns: use("tipo") }, { begin: "\\(", end: "\\)|^(?=[^\\s)#])", patterns: use("comentario", "campo") }, { match: `(${word("o")})\\s+(${word("falla")})`, captures: named(KEYWORD, KEYWORD) }, ...use("tipo")]
        },
        { begin: `(${word("dato", "fijo")})\\s+(${NAME})\\s*:`, end: "(?=[=#])|$", beginCaptures: named(STORAGE, VARIABLE), patterns: use("tipo") }
      ]
    },

    // Las palabras que valen solo en su lugar: cada instrucción conoce las suyas.
    instrucción: {
      patterns: [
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
