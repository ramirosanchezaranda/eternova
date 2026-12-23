import { describe, expect, it } from "vitest";
import { boundaryOf, parseForm } from "../src/runtime/forms.js";

const bytes = (text: string) => new Uint8Array(Buffer.from(text));
/** El cuerpo de un formulario, con separador X. Cada parte es [cabeceras, contenido]. */
const form = (...parts: [head: string, content: string | Uint8Array][]) => new Uint8Array(Buffer.concat([
  ...parts.flatMap(([head, content]) => [Buffer.from(`--X\r\n${head}\r\n\r\n`), Buffer.from(content), Buffer.from("\r\n")]), Buffer.from("--X--\r\n")
]));
const field = (name: string, content: string): [string, string] => [`Content-Disposition: form-data; name="${name}"`, content];
const file = (name: string, content: string | Uint8Array = "x"): [string, string | Uint8Array] => [`Content-Disposition: form-data; name="foto"; filename="${name}"\r\nContent-Type: image/png`, content];
const parse = (...parts: Parameters<typeof form>) => parseForm(form(...parts), "X")?.map(p => ({ ...p, content: Buffer.from(p.content).toString() }));
const nameOf = (written: string) => parse(file(written))?.[0].file?.name;
const headOf = (head: string) => parse([head, "x"])?.map(p => [p.field, p.file?.name, p.file?.type]);

describe("un formulario con archivos", () => {
  it("campos y archivos, en orden", () => {
    expect(parse(field("nota", "hola"), file("gato.png"), field("año", "ñ🙂"))).toEqual([
      { field: "nota", content: "hola" }, { field: "foto", file: { name: "gato.png", type: "image/png" }, content: "x" }, { field: "año", content: "ñ🙂" }
    ]);
    expect(parseForm(bytes("--X--\r\n"), "X")).toEqual([]);
  });
  it.each([
    ["los 256 bytes posibles", Uint8Array.from({ length: 256 }, (_, i) => i)], ["nada", ""], ["renglones", "a\r\nb\n\r\n\r\n"], ["algo parecido al separador", "\r\n--\r\n--Y\r\n-X\r\n--X1\r\n--X-\r\n--X \t-\r\n--"], ["un separador en medio de un renglón", "a--X\r\nb--X--"]
  ])("el contenido llega igual: %s", (_, content) => {
    const [part, last] = parseForm(form(file("a.bin", content), field("n", "fin")), "X")!;
    expect(Buffer.from(part.content).equals(Buffer.from(content))).toBe(true);
    expect(last.field).toBe("n");
  });
  it.each([
    ["C:\\fakepath\\gato.png", "gato.png"], ["../../etc/passwd", "passwd"], ["a/b\\c.txt", "c.txt"], ["", "archivo"], ["..", "archivo"], ["carpeta/", "archivo"], ["año ñ.txt", "año ñ.txt"], ["a%22b.txt", 'a"b.txt'], ['a\\"b.txt', 'a"b.txt'],
    ["a%0D%0Ab", "a\r\nb"], ["100%25", "100%25"], ["a; name=b", "a; name=b"], [".env", ".env"]
  ])("el nombre %j llega como %j", (written, expected) => expect(nameOf(written)).toBe(expected));
  it("si no se eligió ninguno, no aparece", () => expect(parse(field("nota", "a"), file("", ""))).toEqual([{ field: "nota", content: "a" }]));
  it("un archivo vacío sí aparece", () => expect(parse(file("b.txt", ""))).toHaveLength(1));
  it.each([
    ['content-disposition: FORM-DATA; NAME="a%22b"', [['a"b', undefined, undefined]]], ["Content-Disposition:form-data;name=a", [["a", undefined, undefined]]], ['X-Otra: 1\r\nContent-Disposition: form-data; filename="a; name=b"; name="c"', [["c", "a; name=b", "application/octet-stream"]]],
    [`Content-Disposition: form-data; name="a"; filename*=utf-8''a%C3%B1o%20%22.txt`, [["a", 'año ".txt', "application/octet-stream"]]], [`Content-Disposition: form-data; name="a"; filename="x.txt"; filename*=UTF-8''..%2Fy.txt`, [["a", "y.txt", "application/octet-stream"]]]
  ])("otras formas de escribirlo: %j", (head, expected) => expect(headOf(head)).toEqual(expected));
  it.each([
    ["sin el final", "--X\r\nContent-Disposition: form-data; name=\"a\"\r\n\r\nx\r\n"], ["cortado", "--X\r\nContent-Disposition: form-data; na"], ["sin la línea vacía", "--X\r\nContent-Disposition: form-data; name=\"a\"\r\n--X--\r\n"],
    ["una parte sin nombre", "--X\r\nContent-Disposition: form-data\r\n\r\nx\r\n--X--"], ["una parte sin cabeceras", "--X\r\n\r\nx\r\n--X--"], ["otro separador", "--Y\r\nContent-Disposition: form-data; name=\"a\"\r\n\r\nx\r\n--Y--"], ["vacío", ""],
    ["no es de un formulario", "--X\r\nContent-Disposition: attachment; name=\"a\"\r\n\r\nx\r\n--X--"], ["cabeceras de más de 8 KB", `--X\r\nContent-Disposition: form-data; name="${"a".repeat(8200)}"\r\n\r\nx\r\n--X--`]
  ])("mal hecho: %s", (_, body) => expect(parseForm(bytes(body), "X")).toBeUndefined());
  it("lo que está antes del primer separador y después del último no cuenta", () => {
    expect(parseForm(bytes('nada\r\n--X  \r\nContent-Disposition: form-data; name="a"\r\n\r\nx\r\n--X--\r\n--X\r\nbasura'), "X")).toHaveLength(1);
  });
  it("20 MB se separan rápido, aunque estén hechos para molestar", () => {
    for (const piece of ["\r", "\r\n--", "\r\n--X\tz", "\r\n--X-", "a"]) {
      const content = piece.repeat(Math.floor(20_000_000 / piece.length));
      const before = performance.now();
      expect(parseForm(form(file("a", content)), "X")?.[0].content.length).toBe(content.length);
      expect(performance.now() - before).toBeLessThan(3000);
    }
  });
});

it.each([
  ['multipart/form-data; boundary="X"', "X"], ["multipart/form-data; boundary=X; charset=utf-8", "X"], ["Multipart/Form-Data;charset=utf-8;BOUNDARY=----WebKit'()+_,-./:=?a", "----WebKit'()+_,-./:=?a"], ['multipart/form-data; boundary="a b"', "a b"],
  [`multipart/form-data; boundary=${"a".repeat(70)}`, "a".repeat(70)], [`multipart/form-data; boundary=${"a".repeat(71)}`, undefined], ["multipart/form-data", undefined], ["multipart/form-data; boundary=", undefined], ['multipart/form-data; boundary=""', undefined],
  ["multipart/form-data; boundary=ñ", undefined], ['multipart/form-data; boundary="a "', undefined], ["multipart/mixed; boundary=X", undefined], ["text/plain", undefined], ["", undefined]
])("el separador de %j", (type, expected) => expect(boundaryOf(type)).toBe(expected));
