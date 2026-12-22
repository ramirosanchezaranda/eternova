import { describe, expect, it } from "vitest";
import { program, run } from "./ayuda.js";

const codes = (source: string) => run(source).diagnostics.map(d => `${d.code}@${d.location.line}`);

describe("un error no trae otros", () => {
  it.each([
    ["una acción sin tipo", program("fijo f = con n: n + 1", "mostrar f(1)", "mostrar f(2)"), ["N303@1"]],
    ["un tipo que no existe", program("dato x: Persna = 3", "mostrar x", "cambiar x a 4"), ["N203@1"]],
    ["un tipo que no existe, adentro de otro", program("dato xs: lista de Persna = [3]", "mostrar xs[0] + 1"), ["N203@1"]],
    ["un parámetro de un tipo que no existe", program("acción f(a: Persna) devuelve entero:", "  devolver a", "mostrar f(3)"), ["N203@1"]],
    ["un valor por defecto de otro tipo", program('acción f(a: entero = "x"):', "  mostrar a", "f()", "f()"), ["N303@1"]],
    ["un valor por defecto que no se puede", program("acción f(a: entero, b: entero = a):", "  mostrar a + b", "f(1)"), ["N209@1"]],
    ["algo de la biblioteca sin traer", program("fijo xs = [1, 2]", "mostrar xs.filtrar(con n: n > 1)"), ["N301@2"]],
    ["un nombre repetido con otro tipo", program("dato x = 1", 'dato x = "a"', "cambiar x a x + 1"), ["N302@2"]]
  ])("%s", (_, source, expected) => expect(codes(source)).toEqual(expected));
});

it("dos archivos con opciones del mismo nombre: hay que elegir", () => {
  const files = { "a.nova": "opciones Luz:\n  roja", "b.nova": "opciones Luz:\n  azul" };
  const { diagnostics } = run(program('usar Luz de "a.nova"', 'usar Luz de "b.nova"', "mostrar Luz.roja"), { files });
  expect(diagnostics.map(d => `${d.code}@${d.location.line}`)).toEqual(["N302@2"]);
});
