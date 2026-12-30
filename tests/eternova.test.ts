import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildNative, execute, explain, load, NovaFailure, render, review, runTests } from "../src/index.js";
import { EXPLANATIONS } from "../src/explain.js";
import { program, run } from "./ayuda.js";

function output(source: string, answers: string[] = []): string[] {
  const { lines, diagnostics } = run(source, { answers });
  expect(diagnostics).toEqual([]);
  return lines;
}
/** Códigos y líneas de los errores: "N301@2". */
function errors(source: string): string[] {
  return run(source).diagnostics.map(d => `${d.code}@${d.location.line}`);
}
const show = (expression: string) => output(`mostrar ${expression}`)[0];

describe("valores y expresiones", () => {
  it.each([
    ["2 + 3 * 4", "14"], ["(2 + 3) * 4", "20"], ["-5 + 2", "-3"], ["10 - 3 - 2", "5"], ["7 % 3", "1"],
    ["0.1 + 0.2", "0.3"], ["2.5", "2.5"], ["10 / 4", "2.5"], ["cociente(10, 4)", "2"], ["cociente(-7, 2)", "-3"], ["redondear(2.5)", "3"], ["redondear(-2.5)", "-3"],
    ["1 + 0.5", "1.5"], ["1 == 1.0", "verdadero"], ["[1, 2.5]", "[1, 2.5]"], ['contiene("hola", "ol")', "verdadero"], ["contiene([1, 2], 3)", "falso"], ['minusculas(recortar(" ANA "))', "ana"],
    ["2333333416666667 + 1", "2333333416666668"], ['"a" + "b"', "ab"], ["[1, 2] == [1, 2]", "verdadero"],
    ["1 es igual a 1", "verdadero"], ["1 es distinto de 1", "falso"], ["3 es mayor que 2", "verdadero"],
    ["3 es menor que 2", "falso"], ["2 es mayor o igual que 2", "verdadero"], ["2 es menor o igual a 1", "falso"],
    ["no falso y verdadero", "verdadero"], ["falso y falso o verdadero", "verdadero"],
    ['["a", "b"]', '["a", "b"]'], ["[[1], []]", "[[1], []]"], ['largo("año")', "3"], ["[10, 20][1]", "20"],
    ['"{1 + 1} y {"x"}"', "2 y x"], ['"\\{no\\}"', "{no}"], ['""', ""]
  ])("%s → %s", (source, expected) => expect(show(source)).toBe(expected));

  it("y / o no evalúan de más", () => {
    expect(show("falso y 1 / 0 > 1")).toBe("falso");
    expect(show("verdadero o 1 / 0 > 1")).toBe("verdadero");
  });
});

describe("instrucciones", () => {
  it("dato, fijo y cambiar", () => {
    expect(output(program("dato edad: entero = 25", "fijo uno = 1", "cambiar edad a edad + uno", "mostrar edad"))).toEqual(["26"]);
  });
  it("las listas se copian, no se comparten", () => {
    expect(output(program("dato x = [1]", "dato z = x", "agregar 2 a z", "cambiar z[0] a 9", "mostrar x", "mostrar z"))).toEqual(["[1]", "[9, 2]"]);
  });
  it("si no: y si no <condición>: son distintos", () => {
    expect(output(program("si no falso:", '  mostrar "negada"', "si falso:", "  mostrar 1", "sino si falso:", "  mostrar 2", "si no:", "  mostrar 3"))).toEqual(["negada", "3"]);
  });
  it("mientras y repetir", () => {
    expect(output(program("dato n = 0", "mientras n < 3:", "  cambiar n a n + 1", "repetir 2 veces:", "  cambiar n a n * 2", "mostrar n"))).toEqual(["12"]);
  });
  it("devolver corta un bucle, y la recursión funciona", () => {
    expect(output(program(
      "acción primero(xs: lista de entero) devuelve entero:", "  por cada x en xs:", "    si x > 1:", "      devolver x", "  devolver 0",
      "acción factorial(n: entero) devuelve entero:", "  si n <= 1:", "    devolver 1", "  devolver n * factorial(n - 1)",
      "mostrar primero([1, 5, 9])", "mostrar factorial(5)"))).toEqual(["5", "120"]);
  });
  it("acepta palabras del lenguaje sin tilde, comentarios, CRLF y tildes sueltas (NFD)", () => {
    expect(output("# hola\r\naccion f(n: entero): # nota\r\n  mostrar n\r\nf(1)")).toEqual(["1"]);
    expect(output(program("acción f():", "  mostrar 1", "f()").normalize("NFD"))).toEqual(["1"]);
  });
  it("\"a\" se puede usar como nombre", () => {
    expect(output(program("dato a = 1", "dato xs = [0]", "cambiar a a a + 1", "agregar a a xs", "mostrar xs"))).toEqual(["[0, 2]"]);
  });
});

describe("errores antes de ejecutar", () => {
  it.each([
    ["nombre inexistente", "mostrar edda", "N301@1"],
    ["cambiar un fijo", "fijo x = 1\ncambiar x a 2", "N304@2"],
    ["agregar a un fijo", "fijo x = [1]\nagregar 2 a x", "N304@2"],
    ["cambiar un parámetro", "acción f(x: entero):\n  cambiar x a 2", "N304@2"],
    ["nombre repetido", "dato x = 1\ndato x = 2", "N302@2"],
    ["acción repetida", "acción f():\n  mostrar 1\nacción f():\n  mostrar 2", "N302@3"],
    ["tipo declarado", 'dato x: entero = "hola"', "N303@1"],
    ["cambiar de tipo", 'dato x = 1\ncambiar x a "a"', "N303@2"],
    ["texto + número", 'mostrar "a" + 1', "N303@1"],
    ["decimal en un entero", "dato x = 1\ncambiar x a x / 2", "N303@2"],
    ["repetir decimal", "repetir 1.5 veces:\n  mostrar 1", "N303@1"],
    ["lista de entero como decimal", "dato x = [1]\ndato z: lista de decimal = x", "N303@2"],
    ["tipo número", "dato x: número = 1", "N203@1"],
    ["condición no booleana", "si 1:\n  mostrar 1", "N303@1"],
    ["lista mezclada", 'mostrar [1, "a"]', "N303@1"],
    ["lista vacía sin tipo", "dato x = []", "N303@1"],
    ["argumentos", "acción f(x: entero):\n  mostrar x\nf()", "N305@3"],
    ["no siempre devuelve", "acción f() devuelve entero:\n  si verdadero:\n    devolver 1", "N306@1"],
    ["usar lo que no devuelve", "acción f():\n  mostrar 1\ndato x = f()", "N303@3"],
    ["devolver sin declararlo", "acción f():\n  devolver 1", "N306@2"],
    ["variable fuera de su bloque", "si verdadero:\n  dato x = 1\nmostrar x", "N301@3"],
    ["parámetro sin tipo", "acción f(x):\n  mostrar x", "N203@1"],
    ["acción anidada", "si verdadero:\n  acción f():\n    mostrar 1", "N202@2"],
    ["punto final", "dato x = 25.", "N103@1"],
    ["tabulador", "si verdadero:\n\tmostrar 1", "N101@2"],
    ["texto sin cerrar", 'mostrar "hola', "N102@1"],
    ["palabra reservada", "dato si = 1", "N204@1"],
    ["falta dato/cambiar", "x = 1", "N201@1"]
  ])("%s", (_, source, expected) => expect(errors(source)).toEqual([expected]));

  it("informa varios errores sin encadenar falsos", () => {
    expect(errors(program("si 1 > :", "  mostrar 1", "  mostrar 2", "mostrar 3", "mostar 4", "si verdadero:", "mostrar 5"))).toEqual(["N201@1", "N201@5", "N201@6"]);
  });
  it("no ejecuta nada si hay un error más abajo", () => {
    const lines: string[] = [];
    execute("mostrar 1\nmostrar z", { print: l => lines.push(l) });
    expect(lines).toEqual([]);
  });
});

describe("errores al ejecutar", () => {
  it.each([
    ["división por cero", "mostrar 1 / 0", "N402@1"],
    ["cociente por cero", "mostrar cociente(1, 0)", "N402@1"],
    ["exactitud perdida a mitad de la cuenta", "mostrar 9007199254740991 * 3 % 10", "N402@1"],
    ["pérdida de exactitud", "mostrar 9007199254740991 + 1", "N402@1"],
    ["posición inexistente", "dato x = [1]\nmostrar x[1]", "N404@2"],
    ["repetir negativo", "repetir -1 veces:\n  mostrar 1", "N404@1"],
    ["recursión infinita", "acción f():\n  f()\nf()", "N403@1"],
    ["global sin valor aún", "acción f():\n  mostrar x\nf()\ndato x = 1", "N401@2"]
  ])("%s", (_, source, expected) => expect(errors(source)).toEqual([expected]));
});

it("los programas extremos dan un error de eterNova, no de JavaScript", () => {
  const nested = "(".repeat(20000) + "1" + ")".repeat(20000);
  expect(errors(`mostrar 1\nmostrar ${nested}`)).toEqual(["N205@2"]);
  const deep = "1 + (".repeat(50) + "f()" + ")".repeat(50);
  expect(errors(`acción f() devuelve entero:\n  devolver ${deep}\nmostrar f()`)).toEqual(["N403@1"]);
});

describe("contratos", () => {
  const half = program("acción mitad(n: entero) devuelve decimal:", "  requiere n > 0", "  asegura resultado < n", "  devolver n / 2");
  it("si se cumplen, no molestan", () => expect(output(half + "\nmostrar mitad(4)")).toEqual(["2"]));
  it("requiere señala a quien llama", () => expect(errors(half + "\nmostrar mitad(0)")).toEqual(["N501@5"]));
  it("no muestra las claves en el error, y corta los valores largos", () => {
    const source = program("acción entrar(clave: texto, nota: texto):", "  requiere largo(clave) > 5", "  mostrar 1", 'dato x = "ab"', "repetir 10 veces:", "  cambiar x a x + x", 'entrar("1234", x)');
    expect(run(source).diagnostics[0].help).toBe(`revisá los valores; recibió clave = (oculto), nota = "${"ab".repeat(99)}a…`);
  });
  it("asegura señala a la acción", () => expect(errors(half.replace("n / 2", "n * 2") + "\nmostrar mitad(4)")).toEqual(["N502@3"]));
});

it("muestra el error señalando el código", () => {
  const source = "fijo mínima = 18\ncambiar mínima a 20";
  const [error] = execute(source, { print() {} }, "a.nova");
  expect(render(error, source)).toBe(program(
'Error N304 en a.nova, línea 2, columna 9', "",
    "  2 | cambiar mínima a 20", "    |         ^^^^^^", "",
    'Problema: no se puede cambiar "mínima" porque es fijo',
    'Solución: si tiene que cambiar, declaralo con "dato"'));
});

it("los ejemplos funcionan", () => {
  const example = (name: string) => readFileSync(new URL(`../examples/${name}.nova`, import.meta.url), "utf8");
  expect(output(example("agenda"), ["2", "Ana", "30", "Leo", "12"])).toEqual(["Ana es mayor de edad", "Leo es menor de edad"]);
  expect(output(example("edad"))).toEqual(["Hola, Ana"]);
  expect(output(example("listas")).at(-1)).toBe("Promedio: 7.4");
  expect(errors(example("contratos"))).toEqual(["N501@15"]);
});

describe("estructuras", () => {
  const persona = program("estructura Persona:", "  nombre: texto", "  edad: entero", 'dato ana = Persona(nombre: "Ana", edad: 30)', "");
  it("crear, leer, cambiar, mostrar y comparar", () => {
    expect(output(persona + program("cambiar ana.edad a ana.edad + 1", "mostrar ana", 'mostrar ana == Persona(edad: 31, nombre: "Ana")')))
      .toEqual(['Persona(nombre: "Ana", edad: 31)', "verdadero"]);
  });
  it("se copian, también anidadas en listas y otras estructuras", () => {
    expect(output(persona + program(
      "estructura Equipo:", "  gente: lista de Persona", "dato e = Equipo(gente: [ana, ana])", "dato copia = e",
      "cambiar copia.gente[0].edad a 1", "agregar ana a copia.gente", "cambiar ana.edad a 2",
      'mostrar "{e.gente[0].edad} {e.gente[1].edad} {largo(e.gente)}"', 'mostrar "{copia.gente[0].edad} {copia.gente[1].edad} {largo(copia.gente)} {ana.edad}"')))
      .toEqual(["30 30 2", "1 30 3 2"]);
  });
  it("puede contener una lista de sí misma", () => {
    expect(output(program("estructura Nodo:", "  valor: entero", "  hijos: lista de Nodo",
      "acción sumar(n: Nodo) devuelve entero:", "  dato t = n.valor", "  por cada h en n.hijos:", "    cambiar t a t + sumar(h)", "  devolver t",
      "mostrar sumar(Nodo(valor: 1, hijos: [Nodo(valor: 2, hijos: [])]))"))).toEqual(["3"]);
  });
  it.each([
    ["campo inexistente", "mostrar ana.edda", "N307@5"],
    ["falta un campo", 'mostrar Persona(nombre: "x")', "N307@5"],
    ["campo de más", 'mostrar Persona(nombre: "x", edad: 1, dni: 2)', "N307@5"],
    ["sin nombres", 'mostrar Persona("x", 1)', "N307@5"],
    ["tipo de campo", "mostrar Persona(nombre: 1, edad: 1)", "N303@5"],
    ["punto en un número", "mostrar ana.edad.x", "N307@5"],
    ["estructura fija", "fijo f = ana\ncambiar f.edad a 1", "N304@6"],
    ["tipo inexistente", "acción f(p: Persna):\n  mostrar 1", "N203@5"],
    ["asignar sin cambiar", "ana.edad = 3", "N201@5"]
  ])("%s", (_, source, expected) => expect(errors(persona + source)).toEqual([expected]));
  it("detecta un ciclo entre dos estructuras", () => {
    expect(errors(program("estructura A:", "  b: B", "estructura B:", "  a: A"))).toEqual(["N308@2", "N308@4"]);
  });
});

describe("entrada de datos", () => {
  it("preguntar_decimal y preguntar_entero insisten hasta recibir un número", () => {
    expect(output(program('dato n = preguntar("?")', 'dato e = preguntar_decimal("?")', 'dato i = preguntar_entero("?")', 'mostrar "{n} {e + 1} {i}"'), ["Ana", "veinte", "1.500", "3,5", "2.5", "7"]))
      .toEqual([expect.stringContaining("no es un número"), expect.stringContaining("no es un número"), expect.stringContaining("no es un número entero"), "Ana 4.5 7"]);
  });
  it("convertir textos", () => {
    expect(output(program('mostrar decimal("0.125") si falla 0', 'mostrar es_entero("1e5")', 'mostrar es_entero(" -2 ")', 'mostrar es_decimal("1,5")', 'mostrar entero("8") si falla 0'))).toEqual(["0.125", "falso", "verdadero", "verdadero", "8"]);
  });
  it("avisa si se termina la entrada", () => expect(errors('mostrar preguntar("?")')).toEqual(["N405@1"]));
});

describe("copias y llamadas", () => {
  it("una acción que cambia un global no altera lo que ya se leyó", () => {
    expect(output(program("dato xs = [1, 2]", "acción f() devuelve entero:", "  cambiar xs[0] a 9", "  devolver 0",
      "mostrar xs[f()]", "mostrar xs", "dato ys = [1, 2]", "acción g(p: lista de entero):", "  agregar 3 a ys", "  mostrar p", "g(ys)",
      "por cada y1 en ys:", "  agregar y1 a ys", "mostrar largo(ys)"))).toEqual(["1", "[9, 2]", "[1, 2]", "6"]);
  });
  it("devolver un elemento o un global entrega una copia", () => {
    expect(output(program("dato m = [[1], [2]]", "acción primero() devuelve lista de entero:", "  por cada x en m:", "    devolver x", "  devolver []",
      "acción todo() devuelve lista de lista de entero:", "  devolver m",
      "dato p = primero()", "agregar 5 a p", "dato t = todo()", "agregar 6 a t[1]", "mostrar m"))).toEqual(["[[1], [2]]"]);
  });
  it("un local puede llamarse como un global ya leído", () => {
    expect(output(program("dato x = 1", "acción f():", "  mostrar x", "  dato x = x + 1", "  mostrar x", "f()"))).toEqual(["1", "2"]);
  });
});

describe("explicaciones", () => {
  it.each(Object.entries(EXPLANATIONS))("%s: el ejemplo malo falla y el bueno anda", (code, { wrong, right }) => {
    // N406 no puede pasar en la terminal: se prueba con un motor que solo sabe mostrar.
    const tested = (source: string) => runTests(source, "p.nova").results.flatMap(r => r.problem?.code ?? []);
    if (code.startsWith("N6")) { // un aviso: los dos andan, y solo el malo avisa
      expect([review(wrong), review(right)].map(r => r.diagnostics.map(d => d.code))).toEqual([[code], []]);
      expect([...errors(wrong), ...errors(right)]).toEqual([]);
      return;
    }
    const codes = code === "N406" ? load(wrong).diagnostics.map(d => d.code) : [...errors(wrong).map(e => e.split("@")[0]), ...tested(wrong)];
    expect(codes).toEqual([code]);
    expect([...errors(right), ...tested(right)]).toEqual([]);
  });
  it("todos los códigos que usa el lenguaje están explicados", () => {
    const files = ["modules", "permits", "lexer/lexer", "parser/parser", "checker/checker", "types", "compiler/compiler", "runtime/runtime", "runtime/json", "node", "warnings"];
    const used = files.flatMap(f => readFileSync(new URL(`../src/${f}.ts`, import.meta.url), "utf8").match(/N\d{3}/g) ?? []);
    expect([...new Set(used)].sort()).toEqual(Object.keys(EXPLANATIONS).sort());
    expect(explain("n303")).toContain("Tipo incorrecto");
    expect(explain("N999")).toBeUndefined();
  });
});

describe("usar acciones desde JavaScript", () => {
  const code = program("estructura P:", "  n: entero", "  xs: lista de decimal", "acción sumar(p: P) devuelve P:", "  dato r = p", "  cambiar r.n a r.n + 1", "  agregar 0.5 a r.xs", "  devolver r",
    "acción mitad(n: entero) devuelve decimal:", "  requiere n > 0", "  devolver n / 2", "acción f():", "  f()");
  const actions = load(code).actions!;
  it("convierte estructuras y listas, sin tocar el original", () => {
    const input = { n: 1, xs: [2] };
    expect(actions.sumar(input)).toEqual({ n: 2, xs: [2, 0.5] });
    expect(input).toEqual({ n: 1, xs: [2] });
  });
  it("rechaza valores del tipo equivocado", () => {
    expect(() => actions.mitad("4")).toThrow("mitad: n: se esperaba entero");
    expect(() => actions.mitad(1.5)).toThrow(TypeError);
    expect(() => actions.mitad()).toThrow("recibe 1");
    expect(() => actions.sumar({ n: 1 })).toThrow("sumar: p.xs: se esperaba lista de decimal");
    expect(() => actions.sumar({ n: 1, xs: ["a"] })).toThrow("p.xs[0]");
  });
  it("no deja entrar html armado afuera", () => {
    const { ver } = load("acción ver(h: html):\n  mostrar h").actions!;
    expect(() => ver("<b>hola</b>")).toThrow("no se puede recibir desde JavaScript");
  });
  const pagos = load(program("opciones Pago:", "  efectivo", '  tarjeta(cuotas: entero, banco: texto = "Nación")', "estructura Venta:", "  total: entero", "  pago: Pago = Pago.efectivo", "  notas: lista de texto = []",
    "acción eco(p: Pago) devuelve Pago:", "  devolver p", "acción vender(v: Venta) devuelve Venta:", "  dato r = v", '  agregar "vendida" a r.notas', "  devolver r")).actions!;
  it("las opciones entran y salen como en JSON", () => {
    expect(pagos.eco("efectivo")).toBe("efectivo");
    expect(pagos.eco({ tarjeta: { cuotas: 3 } })).toEqual({ tarjeta: { cuotas: 3, banco: "Nación" } });
    for (const wrong of ["cheque", {}, 5, null, "tarjeta", { efectivo: {} }]) expect(() => pagos.eco(wrong)).toThrow('eco: p: se esperaba Pago: "efectivo" o { tarjeta: { ... } }');
    expect(() => pagos.eco({ tarjeta: { cuotas: "3" } })).toThrow("eco: p.tarjeta.cuotas: se esperaba entero");
    expect(() => pagos.eco({ tarjeta: {} })).toThrow("p.tarjeta.cuotas");
  });
  it("lo que falta en una estructura toma su valor por defecto, sin compartirlo", () => {
    expect(pagos.vender({ total: 5 })).toEqual({ total: 5, pago: "efectivo", notas: ["vendida"] });
    expect(pagos.vender({ total: 5 })).toEqual({ total: 5, pago: "efectivo", notas: ["vendida"] });
  });
  it("las acciones entran y salen como funciones", () => {
    const { aplicar, multiplicador, avisar } = load(program("acción aplicar(f: acción(lista de entero) devuelve entero) devuelve entero:", "  devolver f([1, 2]) + 1", "acción multiplicador(factor: entero) devuelve acción(entero) devuelve entero:",
      "  devolver con n: n * factor", "acción avisar(f: acción(texto)):", '  f("hola")')).actions!;
    expect(aplicar((xs: number[]) => xs.length)).toBe(3);
    expect(() => aplicar(() => "x")).toThrow("aplicar: f: lo que devuelve: se esperaba entero");
    expect(() => aplicar(5)).toThrow("se esperaba acción(lista de entero) devuelve entero");
    const por10 = multiplicador(10) as (...values: unknown[]) => unknown;
    expect(por10(4)).toBe(40);
    expect(() => por10("4")).toThrow(TypeError);
    expect(() => por10()).toThrow("recibe 1");
    const heard: string[] = [];
    avisar((t: string) => { heard.push(t); });
    expect(heard).toEqual(["hola"]);
  });
  it("las estructuras con tipos variables se revisan con su tipo", () => {
    const { abrir, cualquiera } = load(program("estructura Caja de A:", "  valor: A", "acción abrir(c: Caja de texto) devuelve Caja de entero:", "  devolver Caja(valor: largo(c.valor))", "acción cualquiera de A(x: A) devuelve A:", "  devolver x")).actions!;
    expect(abrir({ valor: "hola" })).toEqual({ valor: 4 });
    expect(() => abrir({ valor: 5 })).toThrow("abrir: c.valor: se esperaba texto");
    expect(() => cualquiera("a")).toThrow("sirve para varios tipos");
  });
  it("los errores de eterNova llegan con su ubicación", () => {
    expect(() => actions.mitad(0)).toThrow(expect.objectContaining({ diagnostic: expect.objectContaining({ code: "N501", location: expect.objectContaining({ line: 9 }) }) }));
    expect(() => actions.f()).toThrow("demasiadas veces");
  });
});

describe("opcionales", () => {
  const start = program("dato a: opcional entero = nada", "dato b: opcional entero = 5", "");
  it("si hay, si falta, hay, nada y comparación", () => {
    expect(output(start + program("si hay a:", "  mostrar a", "si no:", '  mostrar "no hay"', "si hay x = b:", "  mostrar x + 1",
      "mostrar a si falta 0", "mostrar b si falta 0", "mostrar hay a", "si no hay a y hay b:", "  mostrar 1", "mostrar a == nada", "mostrar b == 5", 'mostrar "{a} {b}"', "cambiar b a nada", "mostrar b")))
      .toEqual(["no hay", "6", "0", "5", "falso", "1", "verdadero", "verdadero", "nada 5", "nada"]);
  });
  it("si no si hay, encadenado", () => {
    expect(output(start + program("si hay a:", "  mostrar 1", "si no si hay b:", "  mostrar b", "si no:", "  mostrar 3"))).toEqual(["5"]);
  });
  it("el valor sacado de un opcional es una copia", () => {
    expect(output(program("dato x: opcional lista de entero = [1]", "dato c = x si falta []", "agregar 2 a c", "si hay y1 = x:", "  dato z = y1", "  agregar 3 a z", "mostrar x", "mostrar c"))).toEqual(["[1]", "[1, 2]"]);
  });
  it.each([
    ["usarlo sin comprobar", "mostrar b + 1", "N310@3"],
    ["guardarlo como seguro", "dato c: entero = b", "N310@3"],
    ["si hay con algo seguro", "si hay c = 5:\n  mostrar c", "N310@3"],
    ["si falta con algo seguro", "mostrar 5 si falta 1", "N310@3"],
    ["reemplazo de otro tipo", 'mostrar a si falta "x"', "N303@3"],
    ["nada en un tipo común", "dato c = 1\ncambiar c a nada", "N303@4"],
    ["nada sin tipo", "dato c = nada", "N303@3"],
    ["opcional repetido", "dato c: opcional opcional entero = nada", "N203@3"],
    ["cambiar lo comprobado", "si hay b:\n  cambiar b a 2", "N304@4"]
  ])("%s", (_, source, expected) => expect(errors(start + source)).toEqual([expected]));
});

it("recorrer con la posición", () => {
  expect(output(readFileSync(new URL("./programas/recorrer.nova", import.meta.url), "utf8"))).toEqual([
    "0.0 Ana: 7", "0.1 Ana: 9", "2.0 Ñandú: 3", "0: a", "1: ñ", "2: 🙂", "[0, 0, 0, 10, 21, 32]", "[5, 16, 27]", "4", "nada", "1 2 0", "2 3 0",
    '["b", "a"]', "[2, 1]", "0 a 1", "1 b 2", "0", "1", "[9, 1, 2]", '["a", "b"]', "1", "0 1", '"x" no es un número entero'
  ]);
  expect(errors("por cada i, x en 5:\n  mostrar i")).toEqual(["N303@1"]);
  expect(errors("por cada i, i en [1]:\n  mostrar i")).toEqual(["N302@1"]);
  expect(errors("por cada i, x en [1]:\n  cambiar i a 2")).toEqual(["N304@2"]);
  expect(errors("por cada i, x, y en [1]:\n  mostrar i")).toEqual(["N201@1"]);
});

describe("diccionarios", () => {
  const start = program('dato d = {"ana": 1, "leo": 2}', "");
  it("leer, poner, quitar, recorrer y comparar", () => {
    expect(output(start + program('mostrar d["ana"]', 'mostrar d["x"]', 'cambiar d["zoe"] a 3', 'cambiar d["ana"] a 9', 'quitar d["leo"]', 'quitar d["no está"]', "mostrar d", "mostrar largo(d)",
      'mostrar contiene(d, "leo")', "por cada clave, valor en d:", '  mostrar "{clave}={valor}"', 'mostrar d == {"zoe": 3, "ana": 9}')))
      .toEqual(["1", "nada", '{"ana": 9, "zoe": 3}', "2", "falso", "ana=9", "zoe=3", "verdadero"]);
  });
  it("se copian, también lo que guardan", () => {
    expect(output(program("dato g: diccionario de entero a lista de entero = {}", "cambiar g[1] a [10]", "dato h = g", "agregar 11 a h[1]", "cambiar g[1][0] a 5", "por cada k, v en g:", "  cambiar g[2] a v", "mostrar g", "mostrar h")))
      .toEqual(["{1: [5], 2: [5]}", "{1: [10, 11]}"]);
  });
  it("quitar de una lista", () => {
    expect(output(program("dato x = [1, 2, 3]", "dato z = x", "quitar z[1]", "mostrar x", "mostrar z"))).toEqual(["[1, 2, 3]", "[1, 3]"]);
    expect(errors("dato x = [1]\nquitar x[1]")).toEqual(["N404@2"]);
  });
  it.each([
    ["clave de otro tipo", "mostrar d[1]", "N303@2"],
    ["agregar", "agregar 1 a d", "N303@2"],
    ["recorrer con un nombre", "por cada k en d:\n  mostrar k", "N303@2"],
    ["vacío sin tipo", "dato e = {}", "N303@2"],
    ["clave decimal", "dato e: diccionario de decimal a texto = {}", "N203@2"],
    ["valor opcional", "dato e: diccionario de texto a opcional texto = {}", "N203@2"],
    ["quitar sin decir qué", "quitar d", "N201@2"],
    ["modificar adentro de una clave que falta", 'dato e: diccionario de texto a lista de entero = {}\nagregar 1 a e["x"]', "N404@3"]
  ])("%s", (_, source, expected) => expect(errors(start + source)).toEqual([expected]));
});

describe("errores recuperables", () => {
  const start = program("acción dividir(a: entero, b: entero) devuelve decimal o falla:", "  si b == 0:", '    fallar "No se puede repartir entre {b}"', "  devolver a / b", "");
  it("intentar, si falla y propagación", () => {
    expect(output(start + program("acción doble(a: entero, b: entero) devuelve decimal o falla:", "  devolver dividir(a, b) * 2",
      "intentar:", "  mostrar doble(3, 1)", "  mostrar doble(3, 0)", '  mostrar "no llega"', "si falla motivo:", "  mostrar motivo", "mostrar dividir(1, 0) si falla -1", 'mostrar entero("7") si falla 0')))
      .toEqual(["6", "No se puede repartir entre 0", "-1", "7"]);
  });
  it("lo hecho antes de la falla queda hecho", () => {
    expect(output(program("dato n = 0", "intentar:", "  cambiar n a 5", '  cambiar n a entero("x")', "si falla:", "  mostrar n"))).toEqual(["5"]);
  });
  it("devolver desde un intentar, y fallar desde quien atiende", () => {
    expect(output(program("acción leer(t: texto) devuelve entero:", "  intentar:", "    devolver entero(t)", "  si falla:", "    devolver -1", "mostrar leer(\"4\")", 'mostrar leer("x")',
      "acción otra() o falla:", "  intentar:", '    fallar "uno"', "  si falla e:", '    fallar "{e} y dos"', "intentar:", "  otra()", "si falla e:", "  mostrar e"))).toEqual(["4", "-1", "uno y dos"]);
  });
  it("un error del programa no se atiende", () => {
    expect(errors(program("intentar:", '  mostrar entero("1")', "  mostrar 1 / 0", "si falla:", "  mostrar 2"))).toEqual(["N402@3"]);
  });
  it.each([
    ["sin atender", "mostrar dividir(1, 2)", "N309@5"],
    ["en una acción que no lo declara", "acción f():\n  mostrar dividir(1, 2)", "N309@6"],
    ["fallar sin declararlo", 'acción f():\n  fallar "x"', "N309@6"],
    ["atender lo que no falla", "mostrar 1 + 1 si falla 0", "N309@5"],
    ["intentar lo que no falla", "intentar:\n  mostrar 1\nsi falla:\n  mostrar 2", "N309@5"],
    ["en un contrato", 'acción f(t: texto):\n  requiere entero(t) > 0\n  mostrar t', "N309@6"],
    ["intentar sin si falla", 'intentar:\n  mostrar 1', "N201@6"],
    ["si falla suelto", "si falla:\n  mostrar 1", "N201@5"]
  ])("%s", (_, source, expected) => expect(errors(start + source)).toEqual([expected]));
  it("desde JavaScript: NovaFailure, null y Map", () => {
    const actions = load(start + program("acción f(op: opcional entero, d: diccionario de texto a entero) devuelve diccionario de texto a entero:", "  dato r = d", '  cambiar r["n"] a op si falta 0', "  devolver r",
      "acción g() devuelve opcional texto:", "  devolver nada")).actions!;
    expect(() => actions.dividir(1, 0)).toThrow(NovaFailure);
    expect(actions.f(null, { a: 1 })).toEqual(new Map([["a", 1], ["n", 0]]));
    expect(actions.f(4, new Map())).toEqual(new Map([["n", 4]]));
    expect(actions.g()).toBeNull();
    expect(() => actions.f(1, { a: "x" })).toThrow('d["a"]: se esperaba entero');
  });
});

it("todos los ejemplos se traducen a Rust", () => {
  for (const name of ["edad", "listas", "agenda", "contratos"]) {
    expect(buildNative(readFileSync(new URL(`../examples/${name}.nova`, import.meta.url), "utf8")).rust).toContain("fn run(");
  }
});

describe("textos", () => {
  it.each([
    ['separar("a,b,,c", ",")', '["a", "b", "", "c"]'], ['separar("", ",")', '[""]'], ['separar("añ🙂", "")', '["a", "ñ", "🙂"]'],
    ['unir(["a", "b"], ", ")', "a, b"], ["unir([], \"x\")", ""], ['reemplazar("a.b.c", ".", "$&")', "a$&b$&c"], ['reemplazar("abc", "", "x")', "abc"],
    ['empieza_con("hola", "ho")', "verdadero"], ['termina_con("hola", "ho")', "falso"]
  ])("%s → %s", (source, expected) => expect(show(source)).toBe(expected));
  it("un bloque de texto se lee tal cual, con los valores entre llaves", () => {
    expect(output(program('dato n = "Ana"', "dato carta = texto:", "  Hola {n}:", "", '    "sangría" y \\n sin cambios \\{n\\}', "  # esto no es un comentario", "", "mostrar carta")))
      .toEqual(['Hola Ana:\n\n  "sangría" y \\n sin cambios {n}\n# esto no es un comentario']);
    expect(errors(program("dato x = 1", "acción f() devuelve texto:", "  devolver texto:", "    uno", "    dos {y1}", "mostrar x"))).toEqual(["N301@5"]);
    expect(errors("dato x = texto:\nmostrar x")).toEqual(["N201@1"]);
  });
  it("texto y html siguen sirviendo como nombres", () => {
    expect(output(program("dato texto: opcional entero = 5", "si hay texto:", "  mostrar texto", "dato html = 2", "mostrar html"))).toEqual(["5", "2"]);
  });
});
