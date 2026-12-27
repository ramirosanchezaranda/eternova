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
    ["un dato fijo que se llama como un parámetro: no se sabe cuál es", program("fijo a = 5", "acción f(a: entero, b: entero = a):", "  mostrar a + b", "f(1)"), ["N209@2"]],
    ["un valor por defecto que nunca termina, y otro que lo usa", program("estructura A:", "  n: entero", "  xs: lista de A = [A(n: 1)]", "estructura B:", "  a: lista de A = [A(n: 2)]", "mostrar A(n: 1)", "mostrar B()"), ["N209@3"]],
    ["dos valores por defecto que se necesitan", program("opciones O:", '  x(m: diccionario de texto a P = {"a": P()})', "estructura P:", "  o: lista de O = [O.x]", "mostrar P()", "mostrar O.x()"), ["N209@4"]],
    ["una estructura que se contiene, con su valor por defecto", program("estructura A:", "  a: opcional A = A()", "mostrar 1"), ["N308@2", "N209@2"]],
    ["un valor por defecto mal, en una estructura que otra usa antes", program("estructura A:", "  b: B = B()", "estructura B:", '  n: entero = "x"', "mostrar A()", "mostrar B()"), ["N303@4"]],
    ["dos datos fijos que dependen uno del otro", program("fijo a = b", "fijo b = a", "acción f(n: entero = a):", "  mostrar n", "f()"), ["N301@1", "N209@3"]],
    ["el tipo de un dato fijo por defecto se mira donde se usa", program('fijo partes = ["a", "b"]', "acción f(n: lista de entero = partes):", "  mostrar n", "f()"), ["N303@2"]],
    ["un caso con un dato que cambia", program("dato a = 5", "según 5:", "  caso a:", "    mostrar 1", "  si no:", "    mostrar 2"), ["N303@3"]],
    ["un caso con un dato de la acción, que tapa al fijo", program("fijo a = 5", "acción f(a: entero):", "  según 5:", "    caso a:", "      mostrar 1", "    si no:", "      mostrar 2", "f(5)"), ["N303@4"]],
    ["una acción de la biblioteca traída de otra parte", program('usar tramo de "textos"', 'mostrar tramo("a", 0, 1)', 'mostrar "ab".tramo(0, 1) + 1'), ["N301@1"]],
    ["un tipo de la biblioteca traído de otra parte", program('usar Fecha, hoy de "tiempo"', "dato f: Fecha = hoy()", "mostrar f.día", "mostrar Fecha(año: 1, mes: 1, día: 1)", "cambiar f a hoy()", "mostrar hoy"), ["N301@1", "N301@1"]],
    ["algo de la biblioteca sin traer", program("fijo xs = [1, 2]", "mostrar xs.filtrar(con n: n > 1)"), ["N301@2"]],
    ["una cuenta con los dos lados mal", program("acción sumar de A(a: A, b: A) devuelve A:", "  devolver a + b", "mostrar sumar(1, 2)"), ["N303@2"]],
    ["dos condiciones sumadas", "mostrar verdadero + falso > 1", ["N303@1"]],
    ["una acción que devuelve un tipo que no existe", program("acción a(n: entero) devuelve Persona:", "  si n > 0:", "    devolver n", "a(1)"), ["N203@1"]],
    ["un valor de otro tipo en una acción de cualquier tipo", program("acción primero de A(xs: lista de A) devuelve A:", "  devolver xs[0]", "mostrar primero(7)"), ["N303@3"]],
    ["lo mismo, con dos tipos", program('usar claves de "listas"', "mostrar claves([1])"), ["N303@2"]],
    ["lo mismo, con una acción corta", program('usar filtrar de "listas"', "mostrar filtrar(5, con x: x + 1)"), ["N303@2"]],
    ["dos tipos que no se pueden deducir", program('usar claves de "listas"', "mostrar claves({})"), ["N303@2"]],
    ["una lista vacía con una acción corta", program('usar filtrar de "listas"', "mostrar filtrar([], con x: x > 1)"), ["N303@2"]],
    ["una acción corta que no recibe nada, sin tipo", "dato f = con nada: 1", ["N303@1"]],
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
    ['fijo d = {"a": 1}\nmostrar keys(d)', "N301", 'usar claves de "listas"'], ["mostrar [1].findIndex(con x: x > 1)", "N301", 'usar buscar_posición de "listas"'], ['mostrar "a".padEnd(5)', "N301", 'usar completar_al_final de "textos"'],
    ['mostrar fetch("https://a.com")', "N301", 'usar pedir de "internet"'], ['mostrar readFileSync("a.txt")', "N301", 'usar leer_archivo de "archivos"'], ["exit(1)", "N301", 'usar salir de "sistema"'], ["por cada x en enumerate([1]):\n  mostrar x", "N301", "por cada i, x en lista:"],
    ["let x = 1", "N201", '"dato"'], ["const x = 1", "N201", '"fijo"'], ["function f():\n  mostrar 1", "N201", '"acción"'],
    ["if 1 == 1:\n  mostrar 1", "N201", '"si"'], ["if (1 == 1) {\n  mostrar 1\n}", "N201", '"si"'], ["for i in [1]:\n  mostrar i", "N201", '"por cada"'],
    ["for (let i = 0; i < 3; i++) {\n  mostrar i\n}", "N201", '"por cada"'], ["while verdadero:\n  mostrar 1", "N201", '"mientras"'],
    ["switch 1:\n  mostrar 1", "N201", '"según"'], ["class P:\n  a: texto", "N201", '"estructura"'], ['import f from "a"', "N201", '"usar"'],
    ["acción f():\n  return\nf()", "N201", '"devolver"'], ["print(1)", "N301", '"mostrar"'], ['console.log("a")', "N301", '"mostrar"'],
    ["dato x = null", "N301", '"nada"'], ["dato x = True", "N301", '"verdadero"'], ['dato s: string = "a"', "N203", '"texto"'], ["dato n: number = 1", "N203", '"entero"'],
    ["mostrar 1 == 1 and 2 == 2", "N201", '"y"'], ["si 1 == 1 or 2 == 2:\n  mostrar 1", "N201", '"o"'], ["mostrar not verdadero", "N201", '"no"'],
    ["mostrar 1 == 1 && 2 == 2", "N103", '"y"'], ["mostrar !verdadero", "N103", '"no"'], ["mostrar 1 === 1", "N201", "=="],
    ['mostrar 1 == 1 ? "a" : "b"', "N103", "valor si condición si no otro_valor"], ["dato i = 0\ni += 1", "N201", "cambiar i a i + 1"], ["dato i = 0\ni++", "N201", "cambiar i a i + 1"],
    ['fijo d = {"a": 1}\nmostrar d["b"] si nada 0', "N201", "valor si falta otro_valor"], ['mostrar entero("x") si error 0', "N201", "valor si falla otro_valor"],
    ["fijo f: acción(entero) devuelve entero = n => n + 1", "N201", "con n:"], ["mostrar [1].convertir(n => n + 1)", "N201", "con n:"],
    ["// nota\nmostrar 1", "N201", '"#"'], ["mostrar 1 // nota", "N201", '"#"'], ["mostrar 'hola'", "N103", '"así"'], ["mostrar `hola`", "N103", '"Hola, {nombre}"'],
    ["mostrar acumular([1], 0, (a, b) => a + b)", "N201", "con n:"], ["mostrar correr(() => 1)", "N201", "con nada:"],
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

describe("al usar opciones, casos y acciones como valores, un solo error que dice cómo se escribe", () => {
  const luz = ["opciones Luz:", "  roja", "  verde", "dato l = Luz.roja"];
  const personas = ['usar filtrar, convertir, ordenar_por de "listas"', "estructura Persona:", "  nombre: texto", "  edad: entero", 'fijo ps = [Persona(nombre: "Ana", edad: 30)]'];
  const recibe = ["acción recibe(f: acción(texto) devuelve texto):", '  mostrar f("A")'];
  it.each([
    ["es con el tipo adelante", [...luz, "si l es Luz.verde:", "  mostrar 1"], "N201", "es verde"],
    ["un caso con el tipo adelante", [...luz, "según l:", "  caso Luz.roja:", "    mostrar 1", "  caso verde:", "    mostrar 2"], "N201", "caso roja:"],
    ["un caso sin los dos puntos", [...luz, "según l:", "  caso roja", "    mostrar 1", "  caso verde:", "    mostrar 2"], "N201", '":"'],
    ["un caso que compara", ["según 4:", "  caso mayor que 3:", "    mostrar 1", "  si no:", "    mostrar 2"], "N201", '"si"'],
    ["un caso con varios valores unidos con o", ['según "a":', '  caso "a" o "b":', "    mostrar 1", "  si no:", "    mostrar 2"], "N303", 'caso "sábado", "domingo":'],
    ["un caso para todo lo demás", ["según 4:", "  caso 1:", "    mostrar 1", "  caso otro:", "    mostrar 2"], "N303", '"si no:"'],
    ["un caso mal escrito", [...luz, "según l:", "  caso roja:", "    mostrar 1", "  caso vrde:", "    mostrar 2"], "N307", '"verde"'],
    ["un caso fuera de según", ["caso roja:", "  mostrar 1"], "N201", "según"],
    ["según con algo que puede faltar", [...luz, "dato quizás: opcional Luz = l", "según quizás:", "  caso roja:", "    mostrar 1", "  caso verde:", "    mostrar 2"], "N310", "si hay"],
    ["una opción sin datos, con paréntesis", [...luz, "mostrar Luz.verde()"], "N305", "Luz.verde"],
    ["una opción con los datos sin nombre", ["opciones Pago:", "  tarjeta(cuotas: entero)", "mostrar Pago.tarjeta(3)"], "N307", "Pago.tarjeta(cuotas: ...)"],
    ["una opción con paréntesis y sin sus datos", ["opciones Pago:", "  tarjeta(cuotas: entero)", "mostrar Pago.tarjeta()"], "N307", "Pago.tarjeta(cuotas: ...)"],
    ["un error en una opción no arrastra a las demás", ["opciones Pago:", "  efectivo", "  tarjeta: entero", "  débito", "mostrar 1"], "N201", "tarjeta(nombre: texto)"],
    ["un error en un campo no arrastra a los demás", ["estructura P:", "  a: texto", "  b texto", "  c: entero", "mostrar 1"], "N203", "b: texto"],
    ["una acción incluida, como valor", [...recibe, "recibe(minúsculas)"], "N303", "con x: minúsculas(x)"],
    ["una acción incluida que es palabra reservada", ["acción medir(f: acción(texto) devuelve entero):", '  mostrar f("A")', "medir(largo)"], "N303", "con x: largo(x)"],
    ["una de la biblioteca hecha en cada motor", ['usar máximo de "números"', "fijo f: acción(entero, entero) devuelve entero = máximo"], "N303", "con a, b: máximo(a, b)"],
    ["una acción corta sin su con", [...personas, "mostrar ps.filtrar(p.edad > 17)"], "N301", "con p: ..."],
    ["una acción corta sin su con, con tipos por deducir", [...personas, "mostrar ps.convertir(p.nombre)"], "N301", "con p: ..."],
    ["una acción corta sin su con, en una de cada motor", [...personas, "mostrar ps.ordenar_por(p.edad)"], "N301", "con p: ..."],
    ["un valor donde va una acción", [...personas, "mostrar ps.filtrar(largo(ps) > 2)"], "N303", "con x: ..."],
    ["una acción corta sin los dos puntos", ['usar filtrar de "listas"', "mostrar [1, 2].filtrar(con n n > 1)"], "N201", "con x: x + 1"],
    ["una acción mal escrita, como valor", ['usar filtrar de "listas"', "acción es_par(n: entero) devuelve booleano:", "  devolver n % 2 == 0", "mostrar [1, 2].filtrar(es_pra)"], "N301", '"es_par"'],
    ["un texto donde va una opción", [...luz, 'cambiar l a "verde"'], "N303", "Luz.roja"],
    ["comparar una opción con un texto", [...luz, 'si l == "verde":', "  mostrar 1"], "N303", "es roja"],
    ["una acción corta con un bloque", ["fijo f: acción(entero) devuelve entero = con n:", "  devolver n + 1", "mostrar f(1)"], "N201", "escribí una acción aparte"],
    ["un bloque vacío", ["dato x = 4", "si x > 3:", "mostrar x"], "N201", "si no hay nada que hacer, lleva: nada"], ["pass", ["si 1 == 1:", "  pass"], "N201", "lleva: nada"],
    ["un bloque en la misma línea", ["dato x = 4", "si x > 3: mostrar x"], "N201", "escribilo debajo"],
    ["una acción donde va un valor cualquiera", ["acción id de A(x: A) devuelve A:", "  devolver x", "acción doble(n: entero) devuelve entero:", "  devolver n * 2", "mostrar id(doble)"], "N301", "doble(...)"],
    ["lo que devuelve, escrito como en TypeScript", ["acción doble(n: entero): entero", "  devolver n * 2", "mostrar doble(2)"], "N201", "devuelve entero:"],
    ["lo que devuelve, si es una estructura", ["estructura P:", "  a: entero", "acción f(): P", "  devolver P(a: 1)", "mostrar f()"], "N201", "devuelve P:"],
    ["contar con en", ["por cada i en 1 hasta 10:", "  mostrar i"], "N201", "desde 1 hasta 10"],
    ["cortar con paréntesis", ["mientras verdadero:", "  cortar()"], "N301", "sin paréntesis"],
    ["un texto que ocupa dos líneas", ['mostrar "hola', 'chau"'], "N102", "texto:"],
    ["un texto sin cerrar, adentro de un paréntesis", ['mostrar largo("hola)', "mostrar 1"], "N102", "texto:"],
    ["una ubicación de Windows, con sus barras", ['mostrar "C:\\Users\\ana\\notas.txt"'], "N102", '"C:/Users/Ana"'],
    ["una ubicación de Windows que termina en barra", ['mostrar largo("C:\\Users\\") + largo("a")'], "N102", '"C:/Users/Ana"'],
    ["una barra que no forma nada", ['mostrar "50 \\% de \\descuento"'], "N102", 'una barra sola se escribe "\\\\"'],
    ["un valor por defecto que se calcula", ["acción f(n: entero = 1 + 1):", "  mostrar n", "f()"], "N209", "un dato fijo que valga alguno"],
    ["un valor por defecto que llama a una acción", ["estructura A:", "  n: entero = largo(\"a\")", "mostrar A()"], "N209", "un dato fijo que valga alguno"]
  ] as [string, string[], string, string][])("%s", (_, lines, code, help) => {
    const { diagnostics } = run(program(...lines));
    expect(diagnostics.map(d => d.code)).toEqual([code]);
    expect(diagnostics[0].help).toContain(help);
  });
  it("lo que se escribe parecido y está bien, anda", () => {
    const { lines, diagnostics } = run(program("opciones Pago:", "  tarjeta(cuotas: entero = 1)", "mostrar Pago.tarjeta()", "mostrar Pago.tarjeta", "dato con = 2", "repetir con veces:", '  mostrar "a"', "mostrar con"));
    expect(diagnostics).toEqual([]);
    expect(lines).toEqual(["tarjeta(cuotas: 1)", "tarjeta(cuotas: 1)", "a", "a", "2"]);
  });
});
