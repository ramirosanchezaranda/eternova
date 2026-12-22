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

describe("a quien viene de otro lenguaje se le dice cómo es acá", () => {
  it.each([
    ["let x = 1", "N201", '"dato"'], ["const x = 1", "N201", '"fijo"'], ["function f():\n  mostrar 1", "N201", '"acción"'],
    ["if 1 == 1:\n  mostrar 1", "N201", '"si"'], ["if (1 == 1) {\n  mostrar 1\n}", "N201", '"si"'], ["for i in [1]:\n  mostrar i", "N201", '"por cada"'],
    ["for (let i = 0; i < 3; i++) {\n  mostrar i\n}", "N201", '"por cada"'], ["while verdadero:\n  mostrar 1", "N201", '"mientras"'],
    ["switch 1:\n  mostrar 1", "N201", '"según"'], ["class P:\n  a: texto", "N201", '"estructura"'], ['import f from "a"', "N201", '"usar"'],
    ["acción f():\n  return\nf()", "N201", '"devolver"'], ["print(1)", "N301", '"mostrar"'], ['console.log("a")', "N301", '"mostrar"'],
    ["dato x = null", "N301", '"nada"'], ["dato x = True", "N301", '"verdadero"'], ['dato s: string = "a"', "N203", '"texto"'], ["dato n: number = 1", "N203", '"entero"'],
    ["mostrar 1 == 1 and 2 == 2", "N201", '"y"'], ["si 1 == 1 or 2 == 2:\n  mostrar 1", "N201", '"o"'], ["mostrar not verdadero", "N201", '"no"'],
    ["mostrar 1 == 1 && 2 == 2", "N103", '"y"'], ["mostrar !verdadero", "N103", '"no"'], ["mostrar 1 === 1", "N201", "=="],
    ['mostrar 1 == 1 ? "a" : "b"', "N103", "valor si condición si no otro_valor"], ["dato i = 0\ni += 1", "N201", "cambiar i a i + 1"], ["dato i = 0\ni++", "N201", "cambiar i a i + 1"],
    ["fijo f: acción(entero) devuelve entero = n => n + 1", "N201", "con n:"], ["mostrar [1].convertir(n => n + 1)", "N201", "con n:"],
    ["// nota\nmostrar 1", "N201", '"#"'], ["mostrar 1 // nota", "N201", '"#"'], ["mostrar 'hola'", "N103", '"así"'], ["mostrar `hola`", "N103", '"Hola, {nombre}"'],
    ["mostrar acumular([1], 0, (a, b) => a + b)", "N201", "con n:"], ["mostrar correr(() => 1)", "N201", "con n:"],
    ["dato x = 2,5", "N201", "2.5"], ["dato mi-nombre = 1", "N201", "mi_nombre"], ["dato x = 1\nsi x = 1:\n  mostrar x", "N201", '"=="'],
    ["fijo xs = [1]\nmostrar xs.length", "N307", '"largo"'], ["dato xs = [1]\nxs.push(2)", "N301", "agregar"], ["mostrar [1].map(con n: n)", "N301", '"convertir"']
  ])("%s", (source, code, help) => {
    const { diagnostics } = run(source);
    expect(diagnostics.map(d => d.code)).toEqual([code]);
    expect(diagnostics[0].help).toContain(help);
  });
  it.each([
    ["una opción sin su tipo", program("opciones Luz:", "  roja", "  verde", "fijo l: Luz = roja"), "Luz.roja"],
    ["una opción con datos, sin su tipo", program("opciones Pago:", "  tarjeta(cuotas: entero)", "fijo p = tarjeta(cuotas: 3)"), "Pago.tarjeta"],
    ["una acción sin paréntesis", program("estructura P:", "  n: entero", "acción doble(p: P) devuelve entero:", "  devolver p.n * 2", "mostrar P(n: 2).doble"), "doble()"],
    ["una acción incluida, sin paréntesis", "mostrar [1].largo", "largo()"],
    ["según sin caso", program("dato x = 2", "según x:", "  mostrar 1"), "caso 1:"]
  ])("%s", (_, source, help) => expect(run(source).diagnostics[0].help).toContain(help));
  it("una acción propia puede llamarse como una palabra de otro lenguaje", () => {
    const { lines, diagnostics } = run(program("acción print(n: entero):", "  mostrar n", "acción para(n: entero) devuelve entero:", "  devolver n", "print(para(1))"));
    expect(diagnostics).toEqual([]);
    expect(lines).toEqual(["1"]);
  });
});
