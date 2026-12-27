import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { program, run } from "./ayuda.js";

const start = ["estructura P:", "  n: entero", "  nota: opcional texto = nada", "  xs: opcional lista de entero = nada"];
/** El cuerpo de una acción que recibe un opcional de cada clase. */
const action = (...body: string[]) => program(...start, "acción a(x: opcional entero, w: opcional entero, p: opcional P, d: diccionario de texto a entero) devuelve texto:", ...body.map(line => `  ${line}`), '  devolver "fin"', "mostrar a(1, 2, P(n: 3, nota: \"hola\", xs: [1]), {\"k\": 5})");
const outcome = (source: string) => {
  const { lines, diagnostics } = run(source);
  return diagnostics.length ? diagnostics.map(d => `${d.code}@${d.location.line - 5}`).join() : lines.join(" ");
};

describe("lo que ya se comprobó", () => {
  it.each<[string, string[], string]>([
    ["después de devolver", ["si no hay x:", '  devolver "nada"', "mostrar x + 1"], "2 fin"],
    ["con == nada", ["si x == nada:", '  devolver "nada"', "mostrar x + 1"], "2 fin"],
    ["con != nada", ["si x != nada:", "  mostrar x + 1"], "2 fin"],
    ["al revés: nada != x", ["si nada != x:", "  mostrar x + 1"], "2 fin"],
    ["con una condición en vez de un bloque propio", ["si hay x y hay w:", "  mostrar x + w"], "3 fin"],
    ["en lo que sigue de la condición", ["si hay x y x > 0:", "  mostrar x + 1"], "2 fin"],
    ["con o", ["si no hay x o x > 5:", '  devolver "chau"', "mostrar x + 1"], "2 fin"],
    ["dos en la misma salida", ["si no hay x o no hay w:", '  devolver "chau"', "mostrar x + w"], "3 fin"],
    ["con no y paréntesis", ["si no (hay x y hay w):", '  devolver "chau"', "mostrar x + w"], "3 fin"],
    ["en el si no", ["si no hay x:", "  mostrar 0", "si no:", "  mostrar x + 1"], "2 fin"],
    ["en un si no si", ["si no hay x:", "  mostrar 0", "si no si x > 0:", "  mostrar x + 1"], "2 fin"],
    ["si el que termina es el si no", ["si hay x:", "  mostrar 0", "si no:", '  devolver "chau"', "mostrar x + 1"], "0 2 fin"],
    ["si los dos caminos lo dejan con valor", ["dato z = d[\"no\"]", "si no hay z:", "  cambiar z a 7", "mostrar z + 1"], "8 fin"],
    ["en valor si condición si no otro", ["mostrar x + 1 si hay x si no 0", "mostrar 0 si no hay p si no p.n"], "2 3 fin"],
    ["en mientras", ["dato z = x", "mientras hay z:", "  mostrar z + 1", "  cambiar z a nada"], "2 fin"],
    ["después de un mientras no hay", ["dato z = d[\"no\"]", "mientras no hay z:", "  cambiar z a 4", "mostrar z + 1"], "5 fin"],
    ["cortar y seguir", ["por cada k en [\"no\", \"k\"]:", "  fijo z = d[k]", "  si no hay z:", "    seguir", "  mostrar z + 1"], "6 fin"],
    ["un campo", ["si no hay p:", '  devolver "chau"', "si hay p.nota y largo(p.nota) > 2:", "  mostrar p.nota + \"!\""], "hola! fin"],
    ["un campo de algo sin comprobar por separado", ["si hay p y hay p.xs:", "  mostrar largo(p.xs)"], "1 fin"],
    ["cambiar un campo de lo comprobado", ["dato q = p", "si no hay q:", '  devolver "chau"', "cambiar q.n a q.n + 1", "si hay q.xs:", "  agregar 9 a q.xs", "  cambiar q.xs[0] a 8", "  mostrar q.xs", "mostrar q"], '[8, 9] P(n: 4, nota: "hola", xs: [8, 9]) fin'],
    ["cambiarlo por otro valor", ["dato z = d[\"no\"]", "cambiar z a 3", "mostrar z + 1"], "4 fin"],
    ["agregarle a un texto", ["dato t: opcional texto = nada", "si no hay t:", '  cambiar t a ""', "por cada i desde 1 hasta 3:", '  cambiar t a t + "{i}"', "mostrar t"], "123 fin"],
    ["en un bucle que lo cambia por algo que está", ["dato z = x", "si no hay z:", '  devolver "chau"', "repetir 2 veces:", "  cambiar z a z * 3", "dato q = p", "si no hay q:", '  devolver "chau"', "repetir 2 veces:", "  cambiar q a P(n: q.n + 1)", "mostrar z + q.n"], "14 fin"],
    ["en un bucle, si lo nuevo es otro dato que está", ["dato z = x", "si no hay z:", '  devolver "chau"', "por cada n en [5, 6]:", "  mostrar z", "  si n > 5:", "    seguir", "  cambiar z a n", "mostrar z + 1"], "1 5 6 fin"],
    ["al salir de un bucle con cortar", ["dato z: opcional entero = nada", "dato i = 0", "mientras verdadero:", "  cambiar i a i + 1", '  cambiar z a d["k"] si i > 2 si no nada', "  si hay z:", "    cortar", "mostrar z + i"], "8 fin"],
    ["en lo que atiende la falla, si no llegó a cambiar", ["dato z = x", "si no hay z:", '  devolver "chau"', "intentar:", '  cambiar z a entero("no")', "si falla:", "  mostrar z + 1", "mostrar z + 2"], "2 3 fin"],
    ["en una acción corta", ["si no hay x:", '  devolver "chau"', "fijo f: acción(entero) devuelve entero = con n: n + x", "mostrar f(1)"], "2 fin"],
    ["un caso que termina", ["según 1:", "  caso 1:", "    si no hay x:", '      devolver "chau"', "  si no:", '    devolver "chau"', "mostrar x + 1"], "2 fin"],
    ["intentar, si lo que atiende la falla termina", ["dato z = x", "intentar:", "  cambiar z a entero(\"5\")", "si falla:", '  devolver "chau"', "mostrar z + 1"], "6 fin"],
    ["volver a comprobar no molesta", ["si no hay x:", '  devolver "chau"', "si hay x:", "  mostrar x", "mostrar x si falta 0", "mostrar hay x"], "1 1 verdadero fin"],
    ["sigue siendo opcional donde se espera uno", ["si no hay x:", '  devolver "chau"', "dato z: opcional entero = x", "mostrar [x, nada]", "mostrar x == w", "mostrar z"], "[1, nada] falso 1 fin"],
    ["pasarlo a otra acción", ["si no hay p:", '  devolver "chau"', "dato todos = [p]", "agregar p a todos", "mostrar largo(todos)"], "2 fin"]
  ])("%s", (_, body, expected) => expect(outcome(action(...body))).toBe(expected));

  it.each<[string, string[], string]>([
    ["si el bloque no termina", ["si no hay x:", "  mostrar 0", "mostrar x + 1"], "N310@3"],
    ["afuera del bloque", ["si hay x y hay w:", "  mostrar x", "mostrar x + 1"], "N310@3"],
    ["con o no se sabe cuál", ["si hay x o hay w:", "  mostrar x + 1"], "N310@2"],
    ["con y, en el si no", ["si hay x y hay w:", "  mostrar 1", "si no:", "  mostrar x + 1"], "N310@4"],
    ["después de cambiarlo por algo que puede faltar", ["dato z = x", "si no hay z:", '  devolver "chau"', "cambiar z a w", "mostrar z + 1"], "N310@5"],
    ["después de un bloque que lo cambia", ["dato z = x", "si no hay z:", '  devolver "chau"', "si z > 0:", "  cambiar z a nada", "mostrar z + 1"], "N310@6"],
    ["en un bucle que lo cambia más abajo", ["dato z = x", "si no hay z:", '  devolver "chau"', "repetir 2 veces:", "  mostrar z + 1", "  cambiar z a nada"], "N310@5"],
    ["después de un bucle que lo cambia", ["dato z = x", "si no hay z:", '  devolver "chau"', "repetir 2 veces:", "  cambiar z a nada", "mostrar z + 1"], "N310@6"],
    ["en la condición de un bucle que lo cambia", ["dato z = x", "si no hay z:", '  devolver "chau"', "mientras z > 0:", "  cambiar z a nada"], "N310@4"],
    ["después de un mientras con cortar", ["dato z = d[\"no\"]", "mientras no hay z:", "  cortar", "mostrar z + 1"], "N310@4"],
    ["en lo que atiende la falla", ["dato z = x", "si no hay z:", '  devolver "chau"', "intentar:", "  cambiar z a nada", "  cambiar z a entero(\"5\")", "si falla:", "  mostrar z + 1"], "N310@8"],
    ["un campo, si cambia el dueño", ["dato q = p", "si no hay q o no hay q.nota:", '  devolver "chau"', "cambiar q a P(n: 1)", "mostrar largo(q.nota)"], "N310@5"],
    ["un campo, si cambia ese campo", ["dato q = p", "si no hay q o no hay q.nota:", '  devolver "chau"', "cambiar q.nota a nada", "mostrar largo(q.nota)"], "N310@5"],
    ["un campo, en un bucle que cambia el dueño", ["dato q = p", "si no hay q o no hay q.nota:", '  devolver "chau"', "repetir 2 veces:", "  mostrar largo(q.nota)", "  cambiar q a P(n: 1)"], "N310@5"],
    ["en un bucle, si lo nuevo sale de una acción que puede no encontrar nada", ["dato z = x", "si no hay z:", '  devolver "chau"', "repetir 2 veces:", "  mostrar z + 1", '  cambiar z a d["k"]'], "N310@5"],
    ["si una vuelta lo deja en nada antes de seguir", ["dato z = x", "si no hay z:", '  devolver "chau"', "por cada n en [5, 6]:", "  mostrar z + 1", "  si n > 5:", "    cambiar z a nada", "    seguir", "  cambiar z a n"], "N310@5"],
    ["si un dato arrastra a otro", ["dato z = x", "dato v = w", "si no hay z o no hay v:", '  devolver "chau"', "repetir 3 veces:", "  mostrar z + 1", "  cambiar z a v", "  cambiar v a nada"], "N310@6"],
    ["al salir de un bucle con cortar, si uno de los caminos no lo tiene", ["dato z: opcional entero = nada", "mientras verdadero:", '  cambiar z a d["k"]', "  si hay z:", "    cortar", "  si w == 2:", "    cortar", "mostrar z + 1"], "N310@8"],
    ["lo que sale de un diccionario", ["si no hay d[\"k\"]:", '  devolver "chau"', "mostrar d[\"k\"] + 1"], "N310@3"]
  ])("no vale: %s", (_, body, expected) => expect(outcome(action(...body))).toBe(expected));

  it("en requiere y en asegura", () => {
    expect(run(program("acción mitad(n: opcional entero) devuelve opcional decimal:", "  requiere hay n", "  asegura no hay resultado o resultado * 2 == n", "  devolver n / 2", "mostrar mitad(5)")).lines).toEqual(["2.5"]);
  });
  it("comprobar vale para el resto de la prueba", () => {
    expect(run(program('prueba "a":', '  fijo x = {"k": 1}["k"]', "  comprobar hay x", "  comprobar x + 1 == 2")).diagnostics).toEqual([]);
  });
  it("salir también termina", () => {
    expect(run(program('usar salir de "sistema"', "fijo x: opcional entero = 1", "si no hay x:", "  salir(1)", "mostrar x + 1")).lines).toEqual(["2"]);
    expect(run(program('usar salir de "sistema"', "acción a(n: entero) devuelve entero:", "  si n > 0:", "    devolver n", "  salir(3)", "mostrar a(1)")).lines).toEqual(["1"]);
    expect(run(program("acción salir(n: entero):", "  mostrar n", "acción a() devuelve entero:", "  salir(3)", "a()")).diagnostics.map(d => d.code)).toEqual(["N306"]);
  });
  describe("en el nivel principal", () => {
    const shared = (...lines: string[]) => run(program(...lines));
    it("un dato que solo cambia ahí, sí", () => {
      expect(shared("dato x: opcional entero = 1", "si no hay x:", "  cambiar x a 2", "mostrar x + 1", "cambiar x a nada", "mostrar x").lines).toEqual(["2", "nada"]);
    });
    it("uno que cambia en una acción, no: y dice qué hacer", () => {
      const { diagnostics } = shared("dato x: opcional entero = 1", "acción a():", "  cambiar x a nada", "acción b():", "  si no hay x:", "    devolver", "  a()", "  mostrar x + 1", "b()");
      expect(diagnostics.map(d => `${d.code}@${d.location.line} ${d.help}`)).toEqual(['N310@8 "x" cambia adentro de una acción: entre medio puede quedar en nada. Guardalo antes: fijo valor = x']);
    });
    it("tampoco uno de otro archivo que cambia en una acción suya", () => {
      const files = { "a.nova": "dato x: opcional entero = 1\nfijo w: opcional entero = 1\ndato z: opcional entero = 1\nacción a():\n  cambiar x a nada" };
      const found = (name: string) => run(program(`usar ${name} de "a.nova"`, `si hay ${name} y ${name} > 0:`, `  mostrar ${name} + 1`), { files });
      expect(found("x").diagnostics.map(d => d.code)).toEqual(["N310", "N310"]);
      expect(found("w").lines).toEqual(["2"]);
      expect(found("z").lines).toEqual(["2"]);
    });
    it("una acción corta lee los del nivel principal en el momento", () => {
      expect(shared("dato x: opcional entero = 1", "si no hay x:", "  cambiar x a 1", "fijo f: acción(entero) devuelve entero = con n: n + x", "cambiar x a nada", "mostrar f(1)").diagnostics.map(d => `${d.code}@${d.location.line} ${d.help}`)).toEqual(['N310@4 "x" puede cambiar antes de que alguien use la acción corta. Guardalo antes: fijo valor = x']);
      expect(shared("fijo x: opcional entero = 1", "si hay x y x > 0:", "  fijo f: acción(entero) devuelve entero = con n: n + x", "  mostrar f(1)").lines).toEqual(["2"]);
    });
    it("lo que se comprobó afuera no vale adentro de una acción", () => {
      expect(shared("fijo x: opcional entero = 1", "si no hay x:", "  cortar_todo()", "acción a():", "  mostrar x + 1", "acción cortar_todo():", "  mostrar 1").diagnostics.map(d => `${d.code}@${d.location.line}`)).toEqual(["N310@5"]);
    });
  });
  it("muchos bucles anidados no tardan", () => {
    const nested = (depth: number) => outcome(action("dato z = x", "si no hay z:", '  devolver "chau"', ...Array.from({ length: depth }, (_, i) => [`${"  ".repeat(i)}repetir 1 veces:`, `${"  ".repeat(i + 1)}cambiar z a z + 1`]).flat(), "mostrar z"));
    expect(nested(5)).toBe("6 fin");
    const before = performance.now();
    expect(nested(60)).toMatch(/^N310@/); // tan adentro no se ensaya: hay que comprobarlo de nuevo
    expect(performance.now() - before).toBeLessThan(5000);
  });
  it("los dos motores: un programa con todo", () => {
    expect(run(readFileSync(new URL("./programas/comprobado.nova", import.meta.url), "utf8")).diagnostics).toEqual([]);
  });
});
