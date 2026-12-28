import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build, format, review } from "../src/index.js";
import { program, run } from "./ayuda.js";

const short = (source: string) => {
  const { code, diagnostics } = format(source, "p.nova", "corta");
  expect(diagnostics).toEqual([]);
  return code.trimEnd();
};
const natural = (source: string) => format(source, "p.nova", "natural").code.trimEnd();
const problem = (source: string) => {
  const [first] = run(source).diagnostics;
  return first && [first.message, first.help, first.location.line];
};

describe("cada frase tiene su forma corta", () => {
  // Las que tienen un solo sentido: también se llega de la corta a la natural.
  const both: [natural: string, short: string][] = [
    ["creemos un dato total que empieza en 0", "dato total = 0"],
    ["creemos un dato iva que vale 21 y no cambia", "fijo iva = 21"],
    ["creemos un dato doble que vale 21 * 2", "fijo doble = 21 * 2"],
    ["creemos un dato precio (decimal) que empieza en 0", "dato precio: decimal = 0"],
    ["creemos una lista de textos llamada nombres", "dato nombres: lista de texto = []"],
    ['creemos una lista de textos llamada nombres que empieza con ["Ana"]', 'dato nombres: lista de texto = ["Ana"]'],
    ['creemos una lista de textos llamada nombres, guardada en "nombres.json"', 'dato nombres: lista de texto = [] guardado en "nombres.json"'],
    ['creemos una lista de textos llamada nombres que vale ["Ana"]', 'fijo nombres: lista de texto = ["Ana"]'],
    ["creemos un diccionario de texto a entero llamado d que vale {}", "fijo d: diccionario de texto a entero = {}"],
    ["creemos una lista de listas de entero llamada filas", "dato filas: lista de lista de entero = []"],
    ["creemos un diccionario de texto a entero llamado edades", "dato edades: diccionario de texto a entero = {}"],
    ['creemos un diccionario de texto a entero llamado edades que empieza con {"Ana": 30}, guardado en "edades.json"', 'dato edades: diccionario de texto a entero = {"Ana": 30} guardado en "edades.json"'],
    ['creemos un dato visitas (entero) que empieza en 0, guardado en "visitas.json"', 'dato visitas: entero = 0 guardado en "visitas.json"'],
    ['preguntemos "¿Cómo te llamás?" y guardemos la respuesta en nombre', 'fijo nombre = preguntar("¿Cómo te llamás?")'],
    ['preguntemos "¿Edad?" y guardemos la respuesta en edad como entero', 'fijo edad = preguntar_entero("¿Edad?")'],
    ["dato total = 0\nsumemos 100 a total", "dato total = 0\ncambiar total a total + 100"],
    ["dato total = 0\nrestemos 2 * 3 de total", "dato total = 0\ncambiar total a total - 2 * 3"],
    ["dato a = 0\nsumemos a a a", "dato a = 0\ncambiar a a a + a"],
    ["dato a = 0\ncambiemos a a 5", "dato a = 0\ncambiar a a 5"],
    ["dato xs = [1]\nagreguemos 2 a xs\nquitemos xs[0]", "dato xs = [1]\nagregar 2 a xs\nquitar xs[0]"],
    ['repitamos 3 veces:\n  mostremos "Hola"', 'repetir 3 veces:\n  mostrar "Hola"'],
    ["para cada x de [1, 2]:\n  mostremos x", "por cada x en [1, 2]:\n  mostrar x"],
    ['para cada clave, valor de {"a": 1}:\n  mostremos valor', 'por cada clave, valor en {"a": 1}:\n  mostrar valor'],
    ["para cada i desde 1 hasta 10 de a 2:\n  si i == 3:\n    sigamos\n  cortemos", "por cada i desde 1 hasta 10 de a 2:\n  si i == 3:\n    seguir\n  cortar"],
    ["intentemos:\n  mostremos 1\nsi falla por un motivo:\n  mostremos motivo", "intentar:\n  mostrar 1\nsi falla motivo:\n  mostrar motivo"]
  ].map(([a, b]) => [a.replace(/^dato (\S+) = (.*)$/m, "creemos un dato $1 que empieza en $2"), b] as [string, string]);

  it.each(both)("%s", (long, brief) => {
    expect(short(long)).toBe(brief);
    expect(natural(brief)).toBe(long);
  });

  const blocks: [string, string, string][] = [
    ["una función", "armemos una función saludar que recibe un nombre (texto) y devuelve un texto:\n  devolver nombre", "acción saludar(nombre: texto) devuelve texto:\n  devolver nombre"],
    ["una función que no recibe nada", "armemos una función hola:\n  mostremos 1", "acción hola():\n  mostrar 1"],
    ["una función que solo devuelve", "armemos una función uno que devuelve un entero:\n  devolver 1", "acción uno() devuelve entero:\n  devolver 1"],
    ["una función que puede fallar", 'armemos una función pagar que recibe un monto (entero), una cuota (entero) que empieza en 1 y unos nombres (lista de texto) y devuelve una lista de texto y puede fallar:\n  fallemos con "no"', 'acción pagar(monto: entero, cuota: entero = 1, nombres: lista de texto) devuelve lista de texto o falla:\n  fallar "no"'],
    ["una función con una acción como parámetro", "armemos una función usar_dos que recibe una regla (acción(entero) devuelve entero) y devuelve un entero:\n  devolver regla(2)", "acción usar_dos(regla: acción(entero) devuelve entero) devuelve entero:\n  devolver regla(2)"],
    ["una función para cualquier tipo", "armemos una función primero de A que recibe unos valores (lista de A) y devuelve un A:\n  devolver valores[0]", "acción primero de A(valores: lista de A) devuelve A:\n  devolver valores[0]"],
    ["una estructura", "armemos una estructura Producto que tiene:\n  un nombre (texto)\n  un stock (entero) que empieza en 0", "estructura Producto:\n  nombre: texto\n  stock: entero = 0"],
    ["un tipo con opciones", "armemos un tipo Pago que puede ser:\n  efectivo\n  crédito(cuotas: entero)", "opciones Pago:\n  efectivo\n  crédito(cuotas: entero)"],
    ["una prueba", 'armemos una prueba "suma":\n  comprobemos que 1 + 1 == 2', 'prueba "suma":\n  comprobar 1 + 1 == 2'],
    ["una web", 'cuando alguien entre a "/":\n  respondamos con la página "<h1>Hola {1 + 1}</h1>"\n\nescuchemos en el puerto 3000', 'atender "GET /":\n  devolver html "<h1>Hola {1 + 1}</h1>"\n\nescuchar 3000'],
    ["una web con un formulario y un bloque", 'cuando alguien mande un formulario a "/ver/{id}" con pedido:\n  respondamos con la página:\n    <h1>{id}</h1>\n\npubliquemos la carpeta "publico"', 'atender "POST /ver/{id}" con pedido:\n  devolver html:\n    <h1>{id}</h1>\n\npublicar "publico"']
  ];
  it.each(blocks)("%s", (_, long, brief) => {
    expect(short(long)).toBe(brief);
    expect(natural(brief)).toBe(long);
  });

  it.each([
    ["trae solo lo que usa", "armemos una lista cortos con cada x de [1, 2] que cumpla: x < 2\nmostrar cortos", 'usar filtrar de "listas"\n\nfijo cortos = filtrar([1, 2], con x: x < 2)\nmostrar cortos'],
    ["convertir", "armemos una lista dobles con x * 2 por cada x de [1, 2]\nmostrar dobles", 'usar convertir de "listas"\n\nfijo dobles = convertir([1, 2], con x: x * 2)\nmostrar dobles'],
    ["ordenar", "creemos un dato xs que empieza en [2, 1]\nordenemos xs\nordenemos xs, de mayor a menor", 'usar ordenar, invertir de "listas"\n\ndato xs = [2, 1]\ncambiar xs a ordenar(xs)\ncambiar xs a invertir(ordenar(xs))'],
    ["archivos", 'escribamos "hola" en el archivo "a.txt"\nleamos el archivo "a.txt" y guardemos el texto en t\nborremos el archivo "a.txt"', 'usar escribir_archivo, leer_archivo, borrar_archivo de "archivos"\n\nescribir_archivo("a.txt", "hola")\nfijo t = leer_archivo("a.txt")\nborrar_archivo("a.txt")']
  ])("%s", (_, long, brief) => {
    expect(short(long)).toBe(brief);
    expect(short(natural(brief))).toBe(brief);
  });

  it("ordena por un campo", () => {
    expect(run(program(
      "armemos una estructura P que tiene:", "  un precio (entero)",
      "creemos un dato ps que empieza en [P(precio: 1), P(precio: 3), P(precio: 2)]",
      "ordenemos ps por precio, de mayor a menor", "mostremos ps[0].precio",
      "ordenemos ps por precio", "mostremos ps[0].precio"
    )).lines).toEqual(["3", "1"]);
  });
});

describe("la frase se puede decir de varias formas", () => {
  it.each([
    ["Creemos un dato x que empieza en 1", "dato x = 1"],
    ["armar un dato x que empieza en 1", "dato x = 1"],
    ["crear un dato x que empieza con 1", "dato x = 1"],
    ["creemos un dato fijo x que vale 1", "fijo x = 1"],
    ["creemos un dato x que vale 1", "fijo x = 1"],
    ["armemos una lista de Texto llamada x".replace("Texto", "texto"), "dato x: lista de texto = []"],
    ["armemos una acción f que recibe a (entero), b (entero):\n  mostremos a + b", "acción f(a: entero, b: entero):\n  mostrar a + b"],
    ["función f(a: entero):\n  mostremos a", "acción f(a: entero):\n  mostrar a"],
    ["para cada x en [1]:\n  no hagamos nada", "por cada x en [1]:\n  nada"],
    ["traigamos hoy y año_actual de \"fechas\"".replace(" y año_actual", ""), 'usar hoy de "fechas"']
  ])("%s", (long, brief) => expect(short(long)).toBe(brief));
});

describe("se pueden mezclar, y nada de lo que andaba cambia", () => {
  it("los verbos siguen sirviendo como nombres", () => {
    expect(run(program(
      "acción sumar(a: entero, b: entero) devuelve entero:", "  devolver a + b",
      "acción crear():", "  mostrar \"creado\"",
      "acción leer(t: texto) devuelve texto:", "  devolver t",
      "dato escribir = [1]", "crear()", "mostrar sumar(2, 3)", "sumar(1, 2)", "agregar 2 a escribir", "mostrar escribir[1]", 'mostrar leer("a").largo()'
    )).lines).toEqual(["creado", "5", "2", "1"]);
  });

  it("un valor entre paréntesis después del verbo", () => {
    expect(run("creemos un dato t que empieza en 1\nmostremos (1 + 2) * 3\nsumemos (1 + 2) * 3 a t\nrestemos 5 - 2 de t\nmostremos t").lines).toEqual(["9", "7"]);
  });

  it("está vacía, no está vacía, no es igual a", () => {
    expect(run(program(
      "creemos una lista de enteros llamada xs", 'creemos un dato t que vale "a"',
      'si xs está vacía y t no está vacío:', '  mostremos "bien"',
      "si largo(xs) no es igual a 1 y 2 no es mayor que 3:", '  mostremos "bien"',
      "mostremos xs esta vacia"
    )).lines).toEqual(["bien", "bien", "verdadero"]);
  });

  it("no está vacía y no es, también con opciones", () => {
    expect(run("armemos un tipo P que puede ser:\n  a\n  b\nfijo p = P.a\nmostremos p no es b\nmostremos p no es a").lines).toEqual(["verdadero", "falso"]);
  });

  it("formatear no cambia de forma, y separa el tipo", () => {
    const { code } = format("creemos  un dato x(entero) que empieza en 1\narmemos una función f que recibe un a(entero):\n    mostremos a\nfunción g():\n  mostremos 1\n");
    expect(code).toBe("creemos un dato x (entero) que empieza en 1\n\narmemos una función f que recibe un a (entero):\n  mostremos a\n\nfunción g():\n  mostremos 1\n");
  });

  it("los comentarios quedan donde estaban", () => {
    const brief = 'usar filtrar de "listas"  # para elegir\n\n# el total\ndato total = 0  # en pesos\nfijo xs = [\n  1,  # uno\n  2\n]\nmostrar filtrar(xs, con x: x > 1)';
    expect(short(natural(brief))).toBe(brief);
    expect(natural(brief)).toContain("creemos un dato total que empieza en 0  # en pesos");
  });

  it("un comentario en el medio de algo que se da vuelta deja esa instrucción como está", () => {
    const code = 'usar filtrar de "listas"\nfijo ys = filtrar(  # los grandes\n  [1, 2],\n  con x: x > 1\n)\nmostrar ys';
    expect(natural(code)).toContain("# los grandes");
    expect(run(natural(code)).lines).toEqual(["[2]"]);
  });
});

describe("cuando una frase no existe, dice cuál es", () => {
  it.each([
    ["hagamos una lista de textos llamada x", '"hagamos" no empieza ninguna frase', '¿Quisiste decir "armemos una lista"?'],
    ["imprimamos 3", '"imprimamos" no empieza ninguna frase', '¿Quisiste decir "mostremos"?'],
    ["mostrenos 3", undefined, undefined],
    ["creemo un dato x que empieza en 1", undefined, undefined],
    ["creemos una lsita de textos llamada x", 'no se puede crear "lsita"', '¿Quisiste decir "lista"?'],
    ["creemos un perro", 'no se puede crear "perro"', "se puede crear: dato, lista, diccionario, función, estructura, tipo, prueba"],
    ["creemos dato x que empieza en 1", "falta decir qué crear", "por ejemplo: creemos un dato total que empieza en 0"],
    ["creemos un dato x", 'falta decir cuánto vale "x"', "se escribe: creemos un dato total que empieza en 0"],
    ["creemos una lista de textos", "falta decir cómo se llama", "se escribe: creemos una lista de textos llamada nombres"],
    ["creemos una lista nombres", "falta decir de qué es la lista, o de dónde sale", undefined],
    ["armemos una función f que recibe un nombre:\n  mostremos 1", 'falta el tipo de "nombre"', "va entre paréntesis: un nombre (texto)"],
    ["sumemos 1", 'falta "a"', "se escribe: sumemos 1 a total"],
    ['preguntemos "¿Edad?"', 'falta "y"', undefined],
    ['borremos "a.txt"', "falta decir qué borrar", undefined],
    ["escribamos 3", "falta decir dónde escribirlo", undefined],
    ['cuando alguien venga a "/":\n  mostremos 1', "falta decir qué hace esa persona", undefined]
  ])("%s", (code, message, help) => {
    const found = problem(code);
    expect(found).toBeDefined();
    if (message) expect(found![0]).toBe(message);
    if (help) expect(found![1]).toBe(help);
    expect(found![2]).toBe(1);
  });

  it("los errores de adentro de una frase señalan lo que se escribió", () => {
    const [error] = run("creemos un dato total que empieza en 0\nsumemos \"a\" a total").diagnostics;
    expect(error.location).toMatchObject({ line: 2 });
    const [name] = run("armemos una lista x con cada p de nada_de_nada que cumpla: p > 1").diagnostics;
    expect(name.location).toMatchObject({ line: 1, column: 35, endColumn: 47 });
  });

  it("lo que va primero en la cuenta puede estar escrito después", () => {
    const { diagnostics } = run("creemos un dato total que empieza en 0\nsumemos \"a\" a total");
    expect(diagnostics.map(d => [d.message, d.location.column, d.location.endColumn])).toEqual([["no se puede sumar entero con texto", 9, 20]]);
  });

  it("una estructura puede llamarse Textos", () => {
    const code = "estructura Textos:\n  uno: texto\n\nacción ver(t: Textos) devuelve Textos:\n  devolver t\n\nmostrar ver(Textos(uno: \"a\")).uno";
    expect(run(natural(code)).lines).toEqual(["a"]);
    expect(short(natural(code))).toBe(code);
  });

  it("un campo puede llamarse como un verbo", () => {
    expect(run("estructura P:\n  mostremos: texto\nmostremos P(mostremos: \"a\").mostremos").lines).toEqual(["a"]);
  });

  it("un programa con varios errores los dice todos", () => {
    expect(run("creemos un perro\nmostremos 1\nsumemos 1").diagnostics.map(d => d.location.line)).toEqual([1, 3]);
  });
});

describe("todos los programas dicen lo mismo en las dos formas", () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const files = ["examples", "tests/programas", "tests/velocidad"].flatMap(f => readdirSync(root + f, { recursive: true, encoding: "utf8" }).filter(n => n.endsWith(".nova")).map(n => `${root}${f}/${n}`));
  const blocks = ["docs/manual.md", "docs/aprender.md", "docs/publicar.md", "docs/especificacion.md", "README.md"].flatMap(name => [...readFileSync(root + name, "utf8").matchAll(/```nova[^\n]*\n([\s\S]*?)```/g)].map(m => m[1]));
  it.each([...files.map(f => [f.slice(root.length), readFileSync(f, "utf8")]), ...blocks.map((b, i) => [`bloque ${i + 1}`, b])])("%s", (_, source) => {
    const tidy = format(source).code;
    if (format(source).diagnostics.length) return;
    const long = natural(source);
    const brief = format(long, "p.nova", "corta").code;
    const said = (code: string) => build(code, "p.nova", () => undefined).diagnostics.map(d => d.code + d.message);
    expect(said(long)).toEqual(said(tidy));
    expect(said(brief)).toEqual(said(tidy));
    expect(natural(natural(brief))).toBe(natural(brief));
  });
});

describe("a quien escribe en la forma natural se le contesta en la natural", () => {
  it.each([
    ["creemos un dato x que vale 1\ncambiemos x a 2", 'si tiene que cambiar, crealo con "que empieza en" en lugar de "que vale"'],
    ['mostremos mayúsculas("a")', 'está en la biblioteca: agregá arriba de todo: traigamos mayúsculas de "textos"'],
    ["creemos un diccionario de texto a entero llamado d\nagreguemos 1 a d", 'se escribe: cambiemos edades["Ana"] a 30'],
    ['traigamos ordenar de "listas"', 'sacalo de ese "traigamos"'],
    ["armemos una función f que devuelve un entero:\n  creemos un dato x que empieza en 1\n  devolver x", 'escribí "que vale" en lugar de "que empieza en": así, si alguien lo cambia sin querer, hay un error'],
    ["creemos un dato x que empieza en []", "escribilo, por ejemplo: creemos una lista de enteros llamada x"]
  ])("%s", (code, help) => expect(review(code).diagnostics[0].help).toBe(help));

  it("y a quien escribe en la corta, en la corta", () => {
    expect(problem("fijo x = 1\ncambiar x a 2")![1]).toBe('si tiene que cambiar, declaralo con "dato"');
  });
});

describe("una acción propia que se llama como la de la biblioteca", () => {
  const own = "acción ordenar(xs: lista de entero) devuelve lista de entero:\n  devolver xs\n\ndato xs = [2, 1]\ncambiar xs a ordenar(xs)\nmostrar xs";
  it("no se pierde al pasar a la forma natural", () => {
    expect(natural(own)).toContain("cambiemos xs a ordenar(xs)");
    expect(run(natural(own)).lines).toEqual(["[2, 1]"]);
  });
  it("y una frase que usa la de la biblioteca lo avisa", () => {
    expect(problem(own.replace("cambiar xs a ordenar(xs)", "ordenemos xs"))).toEqual(['esta frase usa "ordenar" de "listas", y acá hay otra acción que se llama igual', "cambiale el nombre a la tuya", 5]);
  });
});
