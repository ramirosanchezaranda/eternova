import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { program, run } from "./ayuda.js";
import { libraryErrors } from "./casos.js";

describe("un error adentro de la biblioteca señala el programa", () => {
  it.each(libraryErrors)("%s: %s", (use, call, code) => {
    const { diagnostics } = run(program(`usar ${use}`, `mostrar ${call}`));
    expect(diagnostics.map(d => `${d.code} ${d.location.file}:${d.location.line}`)).toEqual([`${code} principal.nova:${use.split("\n").length + 1}`]);
  });

  it("en una acción corta tuya, señala tu cuenta", () => {
    const { diagnostics } = run(program('usar acumular de "listas"', "mostrar [1, 2].acumular(0,", "  con a, b: a + b + 9007199254740991)"));
    expect(diagnostics.map(d => `${d.code} ${d.location.file}:${d.location.line}`)).toEqual(["N402 principal.nova:3"]);
  });

  it("señala la llamada entera, y no la línea de adentro", () => {
    const [{ location }] = run(program('usar repetir_texto de "textos"', 'mostrar "x" + repetir_texto("a", -1)')).diagnostics;
    expect([location.column, location.endColumn]).toEqual([15, 37]);
  });

  it("si la llama otra acción de la biblioteca, también", () => {
    const [{ location, message }] = run(program('usar completar de "textos"', "acción f():", '  mostrar completar("a", 9007199254740991, "ab")', "f()")).diagnostics;
    expect([location.file, location.line]).toEqual(["principal.nova", 3]);
    expect(message).toContain("completar");
  });
});

it(".env: lo que se escribe de otras formas", () => {
  const value = (text: string | Uint8Array, name = "A") => {
    const { lines, diagnostics } = run(program('usar variable de "sistema"', `mostrar variable("${name}") si falta "no está"`), { disk: { ".env": text } });
    return lines[0] ?? diagnostics.map(d => `${d.code} ${d.message}`).join();
  };
  expect(["A=1", "\n A = 1 \nA=2", "export A=1", "\uFEFFA=1", "B=2\r\nA=1\r\n", "A='1' # nota", "#A=2\nA=1", "A=1 # A=2"].map(t => value(t))).toEqual(Array(8).fill("1"));
  expect([value("A= #1"), value('A="a\\nb"'), value('A="sin cerrar'), value("A=a#b"), value("A=''"), value("A=ñ 🙂 = x")]).toEqual(["", "a\\nb", '"sin cerrar', "a#b", "", "ñ 🙂 = x"]);
  expect([value("a=1"), value("AB=1"), value("A"), value("")]).toEqual(Array(4).fill("no está"));
  expect(value(Uint8Array.of(0xFF, 0xFE, 65, 0, 61, 0, 49, 0))).toBe("1"); // UTF-16
  expect(value(Uint8Array.of(0xFF, 65, 0))).toBe('N406 ".env" no es un archivo de texto');
});

it("repetir un texto vacío muchas veces termina enseguida", () => {
  expect(run(program('usar repetir_texto de "textos"', 'mostrar largo(repetir_texto("", 9007199254740991))')).lines).toEqual(["0"]);
}, 2000);

it("repetir_texto da lo mismo que antes", () => {
  const { lines } = run(program('usar repetir_texto de "textos"', "por cada n en [0, 1, 2, 3, 7, 8]:", '  mostrar repetir_texto("ñ🙂", n)'));
  expect(lines).toEqual([0, 1, 2, 3, 7, 8].map(n => "ñ🙂".repeat(n)));
});

it("una acción de la biblioteca que se llama a sí misma sin fin: el error es de quien la usa", () => {
  const source = program('usar convertir de "listas"', "acción f(n: entero) devuelve lista de entero:", "  devolver [n].convertir(con x: largo(f(x)))", "mostrar f(1)");
  const [{ code, message, location }] = run(source).diagnostics;
  expect([code, location.file, location.line]).toEqual(["N403", "principal.nova", 2]);
  expect(message).toContain('"f"');
});

it("una fecha con el año en dos cifras no se lee como del año 26", () => {
  const { lines } = run(program('usar fecha_de_texto, fecha_iso de "fechas"', 'por cada t en ["1/1/26", "26-1-1", "1/1/2026", "2026-1-1"]:', "  intentar:", "    mostrar fecha_iso(fecha_de_texto(t))", "  si falla motivo:", "    mostrar motivo"));
  expect(lines).toEqual(['"1/1/26" no es una fecha: se escribe 21/12/2026', '"26-1-1" no es una fecha: se escribe 21/12/2026', "2026-01-01", "2026-01-01"]);
});

it("guardar en una carpeta que no existe dice qué hacer", () => {
  const { diagnostics } = run(program('dato n: entero = 0 guardado en "datos/n.json"', "cambiar n a 1"));
  expect(diagnostics.map(d => d.code)).toEqual(["N409"]);
  expect(diagnostics[0].help).toContain("la carpeta tiene que existir");
});

describe("un nombre de la biblioteca está libre mientras no se traiga", () => {
  it("se puede usar para una acción propia", () => {
    const { lines, diagnostics } = run(readFileSync(new URL("./programas/propias.nova", import.meta.url), "utf8"));
    expect(diagnostics).toEqual([]);
    expect(lines).toEqual(["3", "3", "2", "chau", "verdadero", "mío: x", "[100, 200]", "4"]);
  });
  it.each([
    ["hecha en cada motor", program('usar suma de "listas"', "acción suma(a: entero, b: entero) devuelve entero:", "  devolver a + b", "mostrar suma(1, 2)")],
    ["escrita en eterNova", program('usar invertir de "listas"', "acción invertir(a: entero, b: entero) devuelve entero:", "  devolver a - b", "mostrar invertir(1, 2)")],
    ["incluida siempre", program("fijo t = 1", "acción minúsculas(a: entero, b: entero) devuelve entero:", "  devolver a + b", "mostrar minúsculas(1, 2)")]
  ])("si se trae, choca, y es un solo error: %s", (_, source) => {
    expect(run(source).diagnostics.map(d => `${d.code}@${d.location.line}`)).toEqual(["N302@2"]);
  });
});
