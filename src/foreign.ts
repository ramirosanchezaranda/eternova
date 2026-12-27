import { fold } from "./diagnostics.js";

/** Lo que en otros lenguajes se llama de otra forma, y la ayuda que se muestra: quien viene de afuera aprende al equivocarse. */
const WORDS = new Map<string, string>();
/** Palabras que en otros lenguajes empiezan una instrucción. */
const KEYWORDS = new Set<string>();

const say = (here: string, others: string) => { for (const word of others.split(" ")) WORDS.set(word, `en eterNova se escribe "${here}"`); };
const instruction = (here: string, others: string) => { say(here, others); for (const word of others.split(" ")) KEYWORDS.add(word); };
const library = (part: string, names: Record<string, string>) => {
  for (const [here, others] of Object.entries(names)) for (const word of others.split(" ")) WORDS.set(word, `en eterNova se escribe "${here}", y se trae arriba de todo: usar ${here} de "${part}"`);
};

instruction("dato", "let var");
instruction("fijo", "const val");
instruction("acción", "function func fn def funcion");
instruction("devolver", "return retornar");
instruction("si", "if");
instruction("si no", "else otherwise");
instruction("si no si", "elif elseif");
instruction("por cada", "for foreach para");
instruction("mientras", "while");
instruction("según", "switch match");
instruction("caso", "case when");
instruction("cortar", "break");
instruction("seguir", "continue");
instruction("estructura", "class clase struct interface type");
instruction("opciones", "enum");
instruction("usar", "import from require include importar");
instruction("intentar", "try");
instruction("si falla", "catch except");
instruction("fallar", "throw raise");
say("mostrar", "print println printf console echo imprimir escribir puts");
say("preguntar", "input prompt leer readline");
say("verdadero", "true");
say("falso", "false");
say("nada", "null none undefined nil nulo");
say("y", "and");
say("o", "or");
say("no", "not");
say("es igual a", "is");
say("en", "in");
say("largo", "length len size count");
say("entero", "parseint int");
say("decimal", "parsefloat float");
say("contiene", "includes contains");
say("separar", "split");
say("unir", "join");
say("reemplazar", "replace replaceall");
say("recortar", "trim strip");
say("minúsculas", "tolowercase lower lowercase");
say("empieza_con", "startswith");
say("termina_con", "endswith");
say("redondear", "round");
library("textos", { mayúsculas: "touppercase upper uppercase", repetir_texto: "repeat", completar: "padstart rjust zfill", completar_al_final: "padend ljust" });
library("listas", { filtrar: "filter", convertir: "map", acumular: "reduce fold", buscar: "find", alguno: "some any", todos: "every all", ordenar: "sort sorted tosorted", invertir: "reverse reversed toreversed", tramo: "slice substring substr", posición: "indexof", buscar_posición: "findindex", insertar: "insert splice", claves: "keys", valores: "values", suma: "sum", mayor: "max", menor: "min" });
library("números", { piso: "floor", techo: "ceil", absoluto: "abs", raíz: "sqrt", potencia: "pow" });
library("azar", { entero_al_azar: "random randint" });
library("json", { a_json: "stringify dumps", de_json: "loads" });
library("archivos", {
  leer_archivo: "readfile readfilesync readtextfile", escribir_archivo: "writefile writefilesync", agregar_a_archivo: "appendfile appendfilesync", borrar_archivo: "unlink unlinksync", mover_archivo: "rename renamesync",
  existe: "exists existssync", es_carpeta: "isdir isdirectory", es_archivo: "isfile", es_enlace: "islink issymlink issymboliclink", listar_carpeta: "readdir readdirsync listdir", crear_carpeta: "mkdir mkdirsync makedirs", borrar_carpeta: "rmdir rmdirsync"
});
library("sistema", { salir: "exit", esperar: "sleep settimeout", argumentos: "argv", variable: "getenv env" });
library("internet", { pedir: "fetch" });
WORDS.set("enumerate", "la posición y el elemento se recorren con: por cada i, x en lista:");
for (const word of ["entries", "items"]) WORDS.set(word, "un diccionario se recorre con: por cada clave, valor en diccionario:");
for (const word of ["push", "append"]) WORDS.set(word, "se escribe: agregar valor a lista");
for (const word of ["str", "string", "tostring"]) WORDS.set(word, 'para pasar un valor a texto se usan llaves: "{valor}"');
WORDS.set("new", 'no hace falta: se crea con su nombre, por ejemplo Persona(nombre: "Ana")');
WORDS.set("pass", "un bloque sin nada que hacer lleva: nada");
WORDS.set("lambda", "una acción corta se escribe: con n: n + 1");
for (const word of ["await", "async"]) WORDS.set(word, "no hace falta: cada instrucción espera a que termine la anterior");

WORDS.set("publicar", 'va sin paréntesis: publicar "publico"');
WORDS.set("permitir", 'va sin paréntesis: permitir "https://mi-front.com"');

const TYPES = new Map<string, string>();
const type = (here: string, others: string) => { for (const word of others.split(" ")) TYPES.set(word, `en eterNova se escribe "${here}"`); };
type("texto", "string str char");
type("entero", "int integer long");
type("decimal", "float double");
type("booleano", "bool boolean");
type("lista de texto", "array list");
type("diccionario de texto a entero", "map dict object record");
TYPES.set("number", 'hay dos: "entero" (25) y "decimal" (2.5)');

/** De los más largos a los más cortos: "===" no es "==" y algo más. */
const SIGNS: [sign: string, help: string][] = [
  ["===", "se escribe =="], ["!==", "se escribe !="],
  ["&&", 'en eterNova se escribe "y"'], ["||", 'en eterNova se escribe "o"'], ["??", "se escribe: valor si falta otro_valor"],
  ["=>", "una acción corta se escribe: con n: n + 1"], ["->", 'lo que devuelve una acción se escribe: devuelve entero'],
  ["+=", "se escribe: cambiar i a i + 1"], ["-=", "se escribe: cambiar i a i - 1"], ["++", "se escribe: cambiar i a i + 1"], ["--", "se escribe: cambiar i a i - 1"],
  ["**", 'se escribe: potencia(2, 10), y se trae arriba de todo: usar potencia de "números"'],
  ["//", 'los comentarios empiezan con "#"'], ["/*", 'los comentarios empiezan con "#", en cada línea'],
  ["!", 'en eterNova se escribe "no"'], ["?", "se escribe: valor si condición si no otro_valor"], [";", "las instrucciones no llevan punto y coma"],
  ["'", 'los textos van entre comillas dobles: "así"'], ["“", 'los textos van entre comillas dobles: "así"'], ["”", 'los textos van entre comillas dobles: "así"'],
  ["`", 'los textos van entre comillas dobles, con los valores entre llaves: "Hola, {nombre}"']
];

/** Cómo se escribe acá una palabra o un signo de otro lenguaje, o nada si no se conoce. */
export function foreign(word: string, asType = false): string | undefined {
  const key = fold(word).toLowerCase();
  return (asType ? TYPES.get(key) : undefined) ?? WORDS.get(key) ?? SIGNS.find(([sign]) => sign === word)?.[1];
}

/** El signo de otro lenguaje con el que empieza este código. */
export const foreignSign = (code: string): string | undefined => SIGNS.find(([sign]) => code.startsWith(sign))?.[0];

/** ¿En otros lenguajes, esta palabra empieza una instrucción? */
export const isForeignInstruction = (word: string): boolean => KEYWORDS.has(fold(word).toLowerCase());
