import { describe, expect, it } from "vitest";
import { format } from "../src/index.js";
import { program, run } from "./ayuda.js";

const problems = (source: string, files: Record<string, string> = {}) => run(source, { files }).diagnostics.map(d => `${d.code}@${d.location.line} ${d.message}`);
const NET = 'usar pedir de "internet"';
const FILES = 'usar existe de "archivos"';

describe("una acción que dice qué usa", () => {
  it.each([
    ["directo", program(FILES, "acción f() devuelve booleano usa internet:", '  devolver existe("a")', "mostrar f()"), ['N312@3 "f" dice que usa internet, y acá usa archivos']],
    ["a través de otras dos", program(NET, "acción a() o falla:", '  mostrar pedir("x").cuerpo', "acción b() o falla:", "  a()", "acción c() o falla usa nada:", "  mostrar 1", "  b()"), ['N312@8 "c" dice que no usa nada, y acá usa internet a través de "b"']],
    ["a través de la biblioteca", program('usar enviar_archivo, Respuesta de "web"', "acción f() devuelve Respuesta o falla usa nada:", '  devolver enviar_archivo("a.txt")'), ['N312@3 "f" dice que no usa nada, y acá usa archivos a través de "enviar_archivo"']],
    ["con una pregunta", program("acción f() devuelve texto usa archivos, internet:", '  devolver preguntar("¿?")'), ['N312@2 "f" dice que usa archivos e internet, y acá usa preguntas']],
    ["dos permisos que faltan", program(FILES, "acción f() usa nada:", '  si existe("a"):', '    mostrar preguntar("¿?")'), ['N312@3 "f" dice que no usa nada, y acá usa archivos', 'N312@4 "f" dice que no usa nada, y acá usa preguntas']],
    ["dos acciones que se llaman entre sí", program(FILES, "acción a(n: entero) usa nada:", "  si n > 0:", "    b(n - 1)", "acción b(n: entero):", '  si existe("a"):', "    a(n)"), ['N312@4 "a" dice que no usa nada, y acá usa archivos a través de "b"']],
    ["adentro de una acción corta", program(FILES, 'usar filtrar de "listas"', "acción f(xs: lista de texto) devuelve lista de texto usa nada:", "  devolver xs.filtrar(con x: existe(x))"), ['N312@4 "f" dice que no usa nada, y acá usa archivos']],
    ["pasada como valor", program(FILES, 'usar filtrar de "listas"', "acción está(x: texto) devuelve booleano:", "  devolver existe(x)", "acción f(xs: lista de texto) devuelve lista de texto usa nada:", "  devolver xs.filtrar(está)"), ['N312@6 "f" dice que no usa nada, y acá usa archivos a través de "está"']],
    ["guardada en un dato", program(FILES, "fijo ver: acción(texto) devuelve booleano = con x: existe(x)", "acción f() devuelve booleano usa nada:", '  devolver ver("a")'), ['N312@4 "f" dice que no usa nada, y acá usa archivos a través de "ver"']],
    ["en un requiere", program(FILES, "acción f(a: texto) usa nada:", "  requiere existe(a)", "  mostrar 1"), ['N312@3 "f" dice que no usa nada, y acá usa archivos']],
    ["agregar a una lista guardada", program('dato xs: lista de entero = [] guardado en "xs.json"', "acción f() usa nada:", "  agregar 1 a xs"), ['N312@3 "f" dice que no usa nada, y acá usa archivos']],
    ["un permiso mal escrito", program("acción f() usa archibos:", "  mostrar 1"), ['N201@1 no hay un permiso "archibos"']],
    ["ninguno", program("acción f() usa:", "  mostrar 1"), ["N201@1 falta decir qué usa"]]
  ])("falta: %s", (_, source, expected) => expect(problems(source)).toEqual(expected));

  it("de otro archivo", () => {
    const files = { "b.nova": program(FILES, 'dato n = 0 ', "acción ver() devuelve booleano:", '  devolver existe("a")') };
    expect(problems(program('usar ver de "b.nova"', "acción f() devuelve booleano usa nada:", "  devolver ver()"), files)).toEqual(['N312@3 "f" dice que no usa nada, y acá usa archivos a través de "ver"']);
  });

  it.each([
    ["dice más de lo que usa", program("acción f() usa archivos, internet:", "  mostrar 1", "f()")],
    ["quien la llama no dice nada", program(FILES, "acción f() usa archivos:", '  mostrar existe("a")', "acción g():", "  f()", "g()")],
    ["recibe una acción: el permiso es de quien la pasa", program(FILES, "acción f(ver: acción(texto) devuelve booleano) usa nada:", '  mostrar ver("a")', "f(con x: existe(x))")],
    ["lee un dato guardado", program('dato n: entero = 3 guardado en "n.json"', "acción f() usa nada:", "  mostrar n", "f()")],
    ["usa la hora y el azar", program('usar ahora de "tiempo"', "acción f() usa nada:", "  mostrar ahora() > 0", "f()")],
    ["un dato que se llama como un permiso", program("fijo archivos = 2", "fijo usa = 3", "fijo preguntas = 4", "mostrar archivos + usa + preguntas")]
  ])("está bien: %s", (_, source) => expect(problems(source)).toEqual([]));
});

it.each([
  ["armemos una función f que no usa nada:", "acción f() usa nada:"],
  ["armemos una función f que usa archivos:", "acción f() usa archivos:"],
  ["armemos una función f que recibe un n (entero) y usa archivos, internet y preguntas:", "acción f(n: entero) usa archivos, internet, preguntas:"],
  ["armemos una función f que recibe un n (entero) que empieza en 1 y devuelve un entero y puede fallar y usa archivos e internet:", "acción f(n: entero = 1) devuelve entero o falla usa archivos, internet:"],
  ["armemos una función f que recibe un n (booleano) que empieza en verdadero y no usa nada:", "acción f(n: booleano = verdadero) usa nada:"]
])("%s", (long, brief) => {
  const [a, b] = [`${long}\n  mostremos 1`, `${brief}\n  mostrar 1`];
  expect(format(a, "p.nova", "corta").code.trimEnd()).toBe(b);
  expect(format(b, "p.nova", "natural").code.trimEnd()).toBe(a);
});

it.each([
  "armemos una función f que recibe un n (entero), puede fallar y usa archivos:",
  "armemos una función f que recibe un n (entero) y usa archivos y puede fallar:",
  "armemos una función f que recibe un n (entero) y usa archivos, puede fallar:"
])("en cualquier orden: %s", line => {
  expect(format(`${line}\n  mostremos 1`, "p.nova", "corta").code).toContain("acción f(n: entero) o falla usa archivos:");
});
