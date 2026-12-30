import { randomBytes, scryptSync } from "node:crypto";
import { fileURLToPath } from "node:url";
import { build as bundle } from "esbuild";
import { describe, expect, it } from "vitest";
import { fromLink, newSession, runInBrowser, toLink, type Session } from "../src/browser.js";
import { EXAMPLES } from "../sitio/src/ejemplos.js";
import { format } from "../src/index.js";
import { scrypt } from "../src/runtime/scrypt.js";
import { program } from "./ayuda.js";

/** Lo ejecuta como la página: cada respuesta lo vuelve a empezar. Lo ya mostrado no se muestra de nuevo. */
function play(source: string, answers: string[] = [], session: Session = newSession()) {
  const shown: string[] = [];
  const print = (line: string, fresh: boolean) => { if (fresh) shown.push(line); };
  let outcome = runInBrowser(source, session, print);
  const questions: string[] = [];
  for (const answer of answers) {
    questions.push(outcome.question!);
    session.answers.push(answer);
    outcome = runInBrowser(source, session, print);
  }
  return { shown, questions, session, ...outcome };
}

describe("en el navegador", () => {
  it("no usa nada de Node", async () => {
    const { outputFiles: [{ text }] } = await bundle({ entryPoints: [fileURLToPath(new URL("../src/browser.ts", import.meta.url))], bundle: true, platform: "browser", format: "esm", write: false, logLevel: "silent" });
    expect(text).not.toMatch(/from "node:|require\("node:/);
  });

  it("se detiene en cada pregunta y sigue con la respuesta", () => {
    const source = program('mostrar "antes"', 'fijo a = preguntar("¿Nombre?")', 'mostrar "hola {a}"', 'fijo n = preguntar_entero("¿Edad?")', "mostrar n + 1");
    expect(play(source)).toMatchObject({ shown: ["antes"], question: "¿Nombre?", problems: [] });
    expect(play(source, ["Ana"])).toMatchObject({ shown: ["antes", "hola Ana"], question: "¿Edad?" });
    expect(play(source, ["Ana", "muchos"])).toMatchObject({ shown: ["antes", "hola Ana", "Eso no es un número entero: escribilo solo con cifras, por ejemplo 1500."], question: "¿Edad?" });
    const end = play(source, ["Ana", "muchos", "20"]);
    expect(end).toMatchObject({ questions: ["¿Nombre?", "¿Edad?", "¿Edad?"], problems: [] });
    expect([end.shown.at(-1), end.question]).toEqual(["21", undefined]);
  });

  it("al repetirlo, el azar, la hora y los códigos dan lo mismo", () => {
    const source = program('usar entero_al_azar, mezclar de "azar"', 'usar código_secreto de "seguridad"', 'usar ahora de "tiempo"', "fijo secreto = entero_al_azar(1, 1000000)", "mostrar secreto", "mostrar mezclar([1, 2, 3, 4, 5, 6, 7, 8, 9])", "mostrar código_secreto()", "mostrar ahora()",
      'fijo _a = preguntar("a")', 'fijo _b = preguntar("b")', "mostrar secreto", "mostrar entero_al_azar(1, 1000000)");
    const session = newSession();
    const all: string[][] = [];
    for (const answers of [[], ["x"], ["x", "y"]]) {
      const lines: string[] = [];
      session.answers = answers;
      runInBrowser(source, session, (line, fresh) => lines.push(`${fresh ? "nuevo" : "repetido"} ${line}`));
      all.push(lines);
    }
    expect(all[0].length).toBe(4);
    for (const lines of all.slice(1)) expect(lines.slice(0, 4).map(l => l.replace(/^repetido/, "nuevo"))).toEqual(all[0]);
    expect(all[2][4]).toBe(all[0][0]);
    expect(play(source).shown[0]).not.toBe(play(source).shown[0]);
  });
  it("mientras se espera una respuesta, el tiempo pasa", () => {
    const source = program('usar ahora de "tiempo"', "fijo antes = ahora()", 'fijo _r = preguntar("a")', "mostrar ahora() - antes");
    let now = 1_000_000;
    const session = newSession(() => now);
    play(source, [], session);
    now += 5000;
    session.answers.push("x");
    const lines: string[] = [];
    runInBrowser(source, session, line => lines.push(line));
    expect(lines).toEqual(["5"]);
    expect(play(source, [], session).session.clock.length).toBe(2);
  });
  it("esperar espera una sola vez", () => {
    const waits: number[] = [];
    const source = program('usar esperar de "sistema"', "esperar(5)", 'fijo _a = preguntar("a")', "esperar(2)", 'fijo _b = preguntar("b")', "esperar(1)");
    const session = newSession(undefined, ms => waits.push(ms));
    play(source, ["x", "y"], session);
    expect(waits).toEqual([5000, 2000, 1000]);
  });

  it("los errores, los avisos de salir y lo que acá no hay", () => {
    expect(play("mostrar x")).toMatchObject({ shown: [], problems: [{ code: "N301" }] });
    expect(play('mostrar "a"\nmostrar 1 / 0')).toMatchObject({ shown: ["a"], problems: [{ code: "N402" }] });
    expect(play('usar salir de "sistema"\nmostrar 1\nsalir(3)\nmostrar 2')).toMatchObject({ shown: ["1"], problems: [], exit: 3 });
    expect(play('usar pedir de "internet"\nintentar:\n  mostrar pedir("https://a.com")\nsi falla:\n  mostrar 1').problems[0]).toMatchObject({ code: "N406" });
    expect(play('usar x de "b.nova"\nmostrar x').problems[0]).toMatchObject({ code: "N206" });
    expect(play("acción a(n: entero) devuelve entero:\n  devolver a(n + 1)\nmostrar a(1)").problems[0]).toMatchObject({ code: "N403" });
  });
  it("si muestra demasiado, se corta", () => {
    const { shown, stopped } = play("mientras verdadero:\n  mostrar 1");
    expect([shown.length, stopped]).toEqual([5000, true]);
  });

  it("las claves se cifran igual que con Node", () => {
    const source = program('usar cifrar_clave, clave_coincide de "seguridad"', 'fijo guardada = cifrar_clave("ñandú 🙂")', 'mostrar clave_coincide("ñandú 🙂", guardada)', 'mostrar clave_coincide("ñandu 🙂", guardada)', "mostrar guardada");
    const { shown } = play(source);
    expect(shown.slice(0, 2)).toEqual(["verdadero", "falso"]);
    const [, , cost, salt, key] = shown[2].split("$");
    expect(cost).toBe("ln=15,r=8,p=3");
    expect(scryptSync("ñandú 🙂", Buffer.from(salt, "base64"), 32, { N: 2 ** 15, r: 8, p: 3, maxmem: 2 ** 27 }).toString("base64").replace(/=+$/, "")).toBe(key);
    for (const [N, r, p, length] of [[2, 1, 1, 1], [16, 1, 1, 64], [1024, 8, 2, 64], [64, 3, 5, 33]]) {
      const [password, salt] = [randomBytes(N % 70), randomBytes(r * 9)];
      expect(Buffer.from(scrypt(password, salt, length, { N, r, p })).toString("hex")).toBe(scryptSync(password, salt, length, { N, r, p }).toString("hex"));
    }
  });
  it("lo guardado sigue estando la próxima vez, y a medio camino no", () => {
    const source = program('dato visitas: entero = 0 guardado en "v.json"', "cambiar visitas a visitas + 1", 'fijo _a = preguntar("a")', "mostrar visitas");
    const first = play(source, ["x"]);
    expect(first.shown).toEqual(["1"]);
    expect(first.files).toEqual({ "v.json": "1\n" });
    expect(play(source, ["x"], newSession(undefined, undefined, first.files)).shown).toEqual(["2"]);
  });

  it("una web se puede visitar", () => {
    const { server, problems } = play(program('dato n: entero = 0 guardado en "n.json"', 'atender "GET /":', '  devolver html "<b>{n}</b>"', 'atender "POST /sumar" con pedido:', '  cambiar n a n + (entero(pedido.formulario["cuánto"] si falta "1") si falla 0)', '  devolver html "listo"', "escuchar 3000"));
    expect(problems).toEqual([]);
    expect(server!.port).toBe(3000);
    const visit = (method: string, target: string, body = "") => server!.handle({ method, target, headers: [["host", "localhost:3000"], ["origin", "http://localhost:3000"], ["content-type", "application/x-www-form-urlencoded"]], body: new TextEncoder().encode(body), ip: "127.0.0.1" })!;
    expect(visit("GET", "/")).toMatchObject({ status: 200, body: "<b>0</b>" });
    expect(visit("POST", "/sumar", "cu%C3%A1nto=4")).toMatchObject({ status: 200, body: "listo" });
    expect(visit("GET", "/").body).toBe("<b>4</b>");
    expect(visit("GET", "/nada").status).toBe(404);
  });
  it("también manda y recibe archivos", () => {
    const { server, content, problems } = play(program('usar escribir_archivo, crear_carpeta de "archivos"', "intentar:", '  crear_carpeta("publico")', '  escribir_archivo("publico/a.css", "a \\{ color: red }")', "si falla motivo:", "  mostrar motivo", 'publicar "publico"', 'usar archivo_de, guardar_subido, enviar_archivo, responder de "web"', 'atender "POST /" con pedido:', '  fijo foto = archivo_de(pedido, "f")', "  si no hay foto:", '    devolver html "nada"', "  intentar:", '    guardar_subido(foto, "foto.png")', '    devolver html "{foto.nombre}: {foto.tamaño}"', "  si falla motivo:", '    devolver html "{motivo}"', 'atender "GET /foto":', '  devolver enviar_archivo("foto.png") si falla responder(404, html "")', "escuchar 3000").split("\n").sort((a, b) => Number(b.startsWith("usar")) - Number(a.startsWith("usar"))).join("\n"));
    const ask = (method: string, target: string, type = "", body: Uint8Array = new Uint8Array()) => server!.handle({ method, target, headers: [["host", "a"], ["content-type", type]], body, ip: "" })!;
    expect(content(ask("GET", "/a.css"))).toEqual(new TextEncoder().encode("a { color: red }"));
    expect(content(ask("GET", "/nada"))).toContain("no existe");
    const [before, after] = ['--X\r\nContent-Disposition: form-data; name="f"; filename="a.png"\r\n\r\n', "\r\n--X--"].map(text => new TextEncoder().encode(text));
    expect(ask("POST", "/", "multipart/form-data; boundary=X", Uint8Array.of(...before, 0, 255, 13, ...after)).body).toBe("a.png: 3");
    expect(content(ask("GET", "/foto"))).toEqual(Uint8Array.of(0, 255, 13));
    expect(problems).toEqual([]);
  });
  it("una pregunta adentro de una ruta no tiene quién la conteste", () => {
    const { server } = play(program('atender "GET /":', '  devolver html "{preguntar("a")}"', "escuchar 3000"));
    expect(server!.handle({ method: "GET", target: "/", headers: [["host", "a"]], body: new Uint8Array(), ip: "" })!.status).toBe(500);
  });
});

describe("los ejemplos de la página", () => {
  it.each(EXAMPLES.map(({ name, source }) => [name, source]))("%s: está prolijo, y anda o tiene los errores que tiene que tener", (name, source) => {
    expect(format(source).code).toBe(source);
    const { problems, question, server, shown } = play(source, name === "Saludo" ? ["Ana"] : []);
    expect(problems.map(p => p.code)).toEqual(name.startsWith("Con errores") ? ["N301", "N303"] : name.startsWith("Permisos") ? ["N312"] : []);
    if (!problems.length) expect(shown.length > 0 || question !== undefined || server !== undefined).toBe(true);
  });
});

describe("el enlace para compartir", () => {
  it.each([["", ""], ["mostrar 1", ""], ["acción ñandú🙂\n  \"{}\"", ""], ["x".repeat(20_000), ""], ["áéíóú ¿? \u{1F468}‍\u{1F469}", ""]])("va y vuelve: %j", source => {
    const link = toLink(source);
    expect(link).toMatch(/^#c=[\w-]*$/);
    expect(fromLink(link)).toBe(source);
  });
  it("uno roto no da nada", () => {
    for (const hash of ["", "#", "#c", "#x=1", "#c=%%%", "#c=a", "#c=____", "#c=gICA"]) expect(fromLink(hash), hash).toBeUndefined();
  });
});
