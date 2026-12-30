import { describe, expect, it } from "vitest";
import { format, load } from "../src/index.js";
import { program, run } from "./ayuda.js";

const problems = (source: string) => run(source).diagnostics.map(d => `${d.code}@${d.location.line} ${d.message}`);

describe("un número con límites", () => {
  it.each([
    ["un valor escrito de más", "dato n: entero entre 0 y 10 = 11", ['N313@1 "n" tiene que estar entre 0 y 10, y esto es 11']],
    ["un negativo escrito", "dato n: entero desde 0 = -1", ['N313@1 "n" no puede ser menor que 0, y esto es -1']],
    ["un cambio escrito", program("dato n: entero entre 0 y 10 = 1", "cambiar n a 12"), ['N313@2 "n" tiene que estar entre 0 y 10, y esto es 12']],
    ["un valor por defecto", program("acción f(n: entero entre 1 y 3 = 5):", "  mostrar n", "f()"), ['N313@1 "n" tiene que estar entre 1 y 3, y esto es 5']],
    ["un campo por defecto", program("estructura A:", "  n: entero entre 1 y 3 = 0", "mostrar A()"), ['N313@2 "n" tiene que estar entre 1 y 3, y esto es 0']],
    ["un parámetro escrito", program("acción f(n: entero entre 1 y 3):", "  mostrar n", "f(4)"), ['N313@3 "n" tiene que estar entre 1 y 3, y esto es 4']],
    ["el dato de una opción", program("opciones Pago:", "  tarjeta(cuotas: entero entre 1 y 12)", "fijo c = 7", "mostrar Pago.tarjeta(cuotas: c * 2)"), ['N410@4 "cuotas" tiene que estar entre 1 y 12, y acá sería 14']],
    ["un campo de un campo", program("estructura A:", "  n: entero desde 0", "estructura B:", "  a: A", "dato b = B(a: A(n: 1))", "cambiar b.a.n a b.a.n - 5"), ['N410@6 "n" no puede ser menor que 0, y acá sería -4']],
    ["un campo de un elemento", program("estructura A:", "  n: entero desde 0", "dato xs = [A(n: 1)]", "cambiar xs[0].n a xs[0].n - 5"), ['N410@4 "n" no puede ser menor que 0, y acá sería -4']],
    ["un opcional", program("dato n: opcional entero entre 0 y 5 = nada", "fijo a = 3", "cambiar n a a * 2"), ['N410@3 "n" tiene que estar entre 0 y 5, y acá sería 6']],
    ["un decimal que recibe un entero", program("fijo a = 3", "dato n: decimal entre 0 y 2.5 = a"), ['N410@2 "n" tiene que estar entre 0 y 2.5, y acá sería 3']],
    ["un dato global, desde una acción", program("dato n: entero desde 0 = 0", "acción bajar():", "  cambiar n a n - 1", "bajar()"), ['N410@3 "n" no puede ser menor que 0, y acá sería -1']],
    ["un parámetro opcional", program("acción f(n: opcional entero entre 1 y 3):", "  mostrar n", "f(nada)", "fijo x = 2", "f(x)", "f(x * 2)"), ['N501@6 "f" requiere que se cumpla: n entre 1 y 3']],
    ["una acción pasada como valor", program('usar convertir de "listas"', "acción f(n: entero entre 1 y 3) devuelve entero:", "  devolver n", "mostrar [1, 9].convertir(f)"), ['N501@4 "f" requiere que se cumpla: n entre 1 y 3']],
    ["al revés", "dato n: entero entre 5 y 1 = 3", ["N203@1 los límites están al revés"]],
    ["con coma en un entero", "dato n: entero entre 0 y 1.5 = 1", ["N203@1 los límites de un entero son enteros"]],
    ["en un texto", 'dato n: texto entre 0 y 5 = "a"', ["N203@1 los límites van en un número"]],
    ["en lo que devuelve", program("acción f() devuelve entero entre 0 y 5:", "  devolver 1"), ["N203@1 los límites van en un dato, un parámetro o un campo"]],
    ["con una cuenta", program("fijo a = 5", "dato n: entero entre 0 y a = 1"), ["N201@2"]]
  ])("%s", (_, source, expected) => {
    const found = problems(source);
    expect(found.map((f, i) => expected[i]?.includes(" ") ? f : f.split(" ")[0])).toEqual(expected);
  });

  it("los extremos entran, y el tipo sigue siendo el mismo", () => {
    const { lines, diagnostics } = run(program("dato n: entero entre 0 y 10 = 10", "cambiar n a n - 10", "fijo xs: lista de entero = [n]", "dato d: decimal entre -1 y 1 = -1", "cambiar d a d + 2", "mostrar xs", "mostrar d", "fijo entre = 3", "mostrar entre"));
    expect(diagnostics).toEqual([]);
    expect(lines).toEqual(["[0]", "1", "3"]);
  });

  it("un archivo guardado que no cumple", () => {
    const { diagnostics } = run('dato n: entero entre 0 y 5 = 1 guardado en "n.json"\nmostrar n', { disk: { "n.json": "9" } });
    expect(diagnostics.map(d => [d.code, d.message])).toEqual([["N409", 'no se pudo leer "n.json": tiene que ser un entero entre 0 y 5']]);
  });

  it("desde JavaScript", () => {
    const { actions } = load("estructura A:\n  n: entero desde 0\nacción f(a: A) devuelve entero:\n  devolver a.n\nacción g(n: entero desde 1) devuelve entero:\n  devolver n");
    expect(actions!.f({ n: 2 })).toBe(2);
    expect(() => actions!.f({ n: -2 })).toThrow("tiene que ser un entero desde 0");
    expect(() => actions!.g(0)).toThrow("n desde 1");
  });
});

it.each([
  ["creemos un dato n (entero entre -5 y 10) que empieza en 1", "dato n: entero entre -5 y 10 = 1"],
  ["armemos una función f que recibe un n (entero desde 0) y un d (opcional decimal entre 0 y 1.5):\n  mostremos n", "acción f(n: entero desde 0, d: opcional decimal entre 0 y 1.5):\n  mostrar n"],
  ["armemos una estructura A que tiene:\n  un n (entero entre 1 y 3) que empieza en 1", "estructura A:\n  n: entero entre 1 y 3 = 1"]
])("%s", (long, brief) => {
  expect(format(long, "p.nova", "corta").code.trimEnd()).toBe(brief);
  expect(format(brief, "p.nova", "natural").code.trimEnd()).toBe(long);
});
