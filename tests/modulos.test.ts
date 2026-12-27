import { describe, expect, it } from "vitest";
import { build, load, render } from "../src/index.js";
import type { Host } from "../src/runtime/runtime.js";
import { from, program, run } from "./ayuda.js";
import { LIBRARY, libraryNames } from "../src/stdlib.js";

function output(files: Record<string, string>, ...lines: string[]): string[] {
  const result = run(program(...lines), { files });
  expect(result.diagnostics).toEqual([]);
  return result.lines;
}
/** "N301 principal.nova:1" */
const errors = (files: Record<string, string>, ...lines: string[]) =>
  run(program(...lines), { files }).diagnostics.map(d => `${d.code} ${d.location.file}:${d.location.line}`);
const help = (files: Record<string, string>, ...lines: string[]) => run(program(...lines), { files }).diagnostics[0].help;

const cuentas = program(
  "estructura Cuenta:", "  dueño: texto", "  saldo: entero",
  "dato creadas = 0", "fijo mínimo = 100",
  "acción crear(dueño: texto) devuelve Cuenta:", "  cambiar creadas a creadas + 1", "  devolver Cuenta(dueño: dueño, saldo: mínimo)"
);

describe("usar otros archivos", () => {
  it("acciones, estructuras y datos", () => {
    expect(output({ "cuentas.nova": cuentas },
      'usar crear, Cuenta, creadas, mínimo de "cuentas.nova"',
      "acción sumar(c: Cuenta) devuelve Cuenta:", "  dato otra = c", "  cambiar otra.saldo a otra.saldo + mínimo", "  devolver otra",
      'mostrar sumar(crear("Ana"))', 'mostrar crear("Leo") == Cuenta(dueño: "Leo", saldo: 100)', "mostrar creadas"))
      .toEqual(['Cuenta(dueño: "Ana", saldo: 200)', "verdadero", "2"]);
  });
  it("cada archivo se ejecuta una sola vez, antes que quien lo usa", () => {
    expect(output({
      "a.nova": 'usar base de "comun.nova"\nmostrar "a"\nfijo de_a = base + 1',
      "b.nova": 'usar base de "comun.nova"\nmostrar "b"\nfijo de_b = base + 2',
      "comun.nova": 'mostrar "común"\nfijo base = 10'
    }, 'usar de_b de "b.nova"', 'usar de_a de "a.nova"', "mostrar de_a + de_b")).toEqual(["común", "b", "a", "23"]);
  });
  it("la ubicación se cuenta desde cada archivo", () => {
    expect(output({ "partes/precios.nova": 'usar iva de "../comun/fiscal.nova"\nusar "./otra.nova"\nacción total(n: entero) devuelve entero:\n  devolver n + iva', "comun/fiscal.nova": "fijo iva = 21", "partes/otra.nova": 'mostrar "otra"' },
      'usar total de "partes/precios.nova"', "mostrar total(100)")).toEqual(["otra", "121"]);
    expect(run('usar x de "../b.nova"\nmostrar x', { file: "/casa/a/p.nova", files: { "/casa/b.nova": "fijo x = 1" } }).lines).toEqual(["1"]);
  });
  it("dos archivos pueden tener cosas distintas con el mismo nombre", () => {
    const files = { "otro.nova": "estructura Persona:\n  edad: entero\nacción nueva() devuelve Persona:\n  devolver ayuda()\nacción ayuda() devuelve Persona:\n  devolver Persona(edad: 5)" };
    expect(output(files, 'usar nueva de "otro.nova"', "estructura Persona:", "  nombre: texto", "acción ayuda() devuelve texto:", '  devolver "mía"',
      'mostrar Persona(nombre: "Ana")', "mostrar nueva()", "mostrar nueva().edad", "mostrar ayuda()")).toEqual(['Persona(nombre: "Ana")', "Persona(edad: 5)", "5", "mía"]);
    expect(errors(files, 'usar nueva de "otro.nova"', "estructura Persona:", "  nombre: texto", "dato p: Persona = nueva()")).toEqual(["N303 principal.nova:4"]);
  });
  it("un error al ejecutar señala el archivo donde pasó", () => {
    const { diagnostics, sources } = run('usar dividir de "cuentas/mate.nova"\nmostrar dividir(1, 0)', { files: { "cuentas/mate.nova": "# mate\nacción dividir(a: entero, b: entero) devuelve decimal:\n  devolver a / b" } });
    expect(render(diagnostics[0], sources)).toBe(program(
      "Error N402 en cuentas/mate.nova, línea 3, columna 16", "", "  3 |   devolver a / b", "    |                ^", "",
      "Problema: no se puede dividir por cero", "Solución: comprobá antes que el divisor sea distinto de 0"));
  });
  it("desde JavaScript, load devuelve las acciones del archivo principal", () => {
    const { actions } = load('usar doble de "a.nova"\nacción cuádruple(n: entero) devuelve entero:\n  devolver doble(doble(n))', undefined, "p.nova", from({ "a.nova": "acción doble(n: entero) devuelve entero:\n  devolver n * 2" }));
    expect(Object.keys(actions!)).toEqual(["cuádruple"]);
    expect(actions!.cuádruple(3)).toBe(12);
  });
});

describe("un dato fijo de otro archivo como valor escrito", () => {
  const datos = program("estructura Punto:", "  x: entero = 7", "  y: entero = 0", "opciones Luz:", "  roja", "  de(color: texto)",
    "fijo cero = 0", "fijo origen = Punto(y: cero)", "fijo luces = [Luz.roja, Luz.de(color: \"azul\")]", "fijo razón: decimal = 2", "fijo tamaños: diccionario de texto a decimal = {\"a\": 1, \"b\": -2}", "dato cambia = 1");
  it("con sus estructuras y opciones, aunque acá no se usen", () => {
    expect(output({ "datos.nova": datos }, 'usar origen, luces, razón, tamaños de "datos.nova"',
      "acción ver(veces: decimal = razón, otra: diccionario de texto a decimal = tamaños):", '  mostrar "{veces} {otra}"', "ver()",
      "según 2.0:", "  caso razón:", '    mostrar "dos"', "  si no:", '    mostrar "otro"')).toEqual(['2 {"a": 1, "b": -2}', "dos"]);
    expect(output({ "datos.nova": datos }, 'usar origen, luces, Punto, Luz de "datos.nova"', "estructura Dibujo:", "  desde: Punto = origen", "  luz: lista de Luz = luces", "mostrar Dibujo()")).toEqual(['Dibujo(desde: Punto(x: 7, y: 0), luz: [roja, de(color: "azul")])']);
  });
  it("uno que cambia o que se calcula no sirve", () => {
    expect(errors({ "datos.nova": datos }, 'usar cambia de "datos.nova"', "acción f(n: entero = cambia):", "  mostrar n", "f()")).toEqual(["N209 principal.nova:2"]);
    expect(errors({ "datos.nova": "fijo hoy = 1 + 1" }, 'usar hoy de "datos.nova"', "acción f(n: entero = hoy):", "  mostrar n", "f()")).toEqual(["N209 principal.nova:2"]);
  });
});

describe("errores entre archivos", () => {
  it("lo que no se pudo traer da un solo error", () => {
    expect(errors({ "b.nova": "fijo x = 1" }, 'usar v, Z, w de "b.nova"', "mostrar v", "mostrar v(1)", "dato z: Z = Z(a: 1)", "cambiar w a 2", "agregar 1 a w", "acción f(n: lista de Z) devuelve Z:", "  devolver n[0]", "mostrar otro")).toEqual(["N301 principal.nova:1", "N301 principal.nova:1", "N301 principal.nova:1", "N301 principal.nova:9"]);
  });
  it("si está en otra parte de la biblioteca, la ayuda dice en cuál", () => {
    expect(help({}, 'usar tramo de "textos"')).toBe('está en "listas"');
    expect(help({}, 'usar mayúscula de "textos"')).toBe('¿Quisiste decir "mayúsculas"?');
    expect(help({}, 'usar inventado de "tiempo"')).toBe("ahí hay: ahora");
    expect(help({}, 'usar leer_archivos de "archivos"')).toBe('¿Quisiste decir "leer_archivo"?');
    expect(help({}, 'usar separar de "textos"')).toBe('está en todos los programas: se usa sin traerla');
    expect(help({}, 'usar constructor de "textos"')).toMatch(/^ahí hay: /);
  });
  it("con una ubicación de Windows, encuentra los demás archivos", () => {
    const read = from({ "C:/Mis cosas/partes/b.nova": 'usar uno de "../a.nova"\nfijo dos = uno + 1', "C:/Mis cosas/a.nova": "fijo uno = 1" });
    const main = 'usar dos de "partes/b.nova"\nmostrar dos';
    const { program, diagnostics } = build(main, "C:\\Mis cosas\\principal.nova", read);
    expect(diagnostics).toEqual([]);
    expect(build(main, "\\\\servidor\\datos\\principal.nova", from({ "//servidor/datos/partes/b.nova": "fijo dos = 2" })).diagnostics).toEqual([]);
    const lines: string[] = [];
    program!.run({ print: line => lines.push(line) } as Host);
    expect(lines).toEqual(["2"]);
  });
  it.each(Object.keys(LIBRARY))('"%s": la ayuda dice todo lo que hay', part => {
    const [, names] = help({}, `usar xxxxxxxxxxxx de "${part}"`)!.match(/^ahí hay: (.*)$/)!;
    expect(names.split(", ").sort()).toEqual(libraryNames(part).sort());
  });
  const files = {
    "cuentas.nova": cuentas, "roto.nova": "dato x = 1\ndato y1 = \n", "mal.nova": 'dato x = 1\ncambiar x a "a"\nfijo ok = 1',
    "yo.nova": 'usar b de "vos.nova"\nfijo a1 = 1', "vos.nova": 'usar a1 de "yo.nova"\nfijo b = 1', "puente.nova": 'usar crear de "cuentas.nova"\nfijo propio = 1'
  };
  it.each([
    ["no existe", ['usar x de "nada.nova"', "mostrar x"], "N206 principal.nova:1"],
    ["sin .nova", ['usar x de "cuentas"', "mostrar x"], "N206 principal.nova:1"],
    ["ubicación absoluta", ['usar x de "/etc/x.nova"', "mostrar x"], "N206 principal.nova:1"],
    ["a sí mismo", ['usar x de "principal.nova"', "mostrar x"], "N206 principal.nova:1"],
    ["se usan entre sí", ['usar a1 de "yo.nova"', "mostrar a1"], "N206 vos.nova:1"],
    ["un nombre que no está", ['usar crer de "cuentas.nova"', "mostrar 1"], "N301 principal.nova:1"],
    ["lo que ese archivo trae de un tercero", ['usar crear de "puente.nova"', "mostrar 1"], "N301 principal.nova:1"],
    ["cambiar un dato ajeno", ['usar creadas de "cuentas.nova"', "cambiar creadas a 5"], "N304 principal.nova:2"],
    ["repetir un nombre traído", ['usar creadas de "cuentas.nova"', "dato creadas = 5"], "N302 principal.nova:2"],
    ["repetir una acción traída", ['usar crear de "cuentas.nova"', "acción crear():", "  mostrar 1"], "N302 principal.nova:2"],
    ["traer dos veces", ['usar crear, crear de "cuentas.nova"', "mostrar 1"], "N302 principal.nova:1"],
    ["usar en el medio", ["mostrar 1", 'usar crear de "cuentas.nova"'], "N201 principal.nova:2"],
    ["mal escrito en el otro archivo", ['usar x de "roto.nova"', "mostrar x"], "N201 roto.nova:2"],
    ["error de tipos en el otro archivo", ['usar ok de "mal.nova"', "mostrar ok"], "N303 mal.nova:2"],
    ["lo interno de la biblioteca", ['usar _leer de "web"', "mostrar 1"], "N301 principal.nova:1"],
    ["acciones internas", ["mostrar _azar()"], "N301 principal.nova:1"],
    ["un usar roto no arrastra otros errores", ["usar crear cuentas.nova", 'usar mínimo de "cuentas.nova"', "mostrar mínimo"], "N201 principal.nova:1"]
  ])("%s", (_, lines, expected) => expect(errors(files, ...lines)).toEqual([expected]));

  it("dice qué falta traer, y de dónde", () => {
    expect(help({}, "mostrar ahora()")).toBe('está en la biblioteca: agregá arriba de todo: usar ahora de "tiempo"');
    expect(help({}, "acción f(p: Pedido):", "  mostrar p.ruta")).toContain('usar Pedido de "web"');
    expect(help(files, 'usar mínimo de "cuentas.nova"', 'mostrar crear("Ana")')).toContain("está en cuentas.nova");
    expect(help(files, 'usar crer de "cuentas.nova"', "mostrar 1")).toBe('¿Quisiste decir "crear"?');
  });
});
