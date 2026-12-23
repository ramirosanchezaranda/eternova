import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { program, run, start } from "./ayuda.js";
import { hiddenPaths, publicFiles as disk, publicPaths, ranges } from "./casos.js";

const site = start(program('publicar "publico"', 'atender "GET /":', '  devolver html "inicio"', 'atender "POST /contacto/":', '  devolver html "enviado"', "escuchar 3000"), {}, "p.nova", disk);

describe("publicar", () => {
  it.each(publicPaths)("entrega %s", (path, type, body) => {
    const reply = site.visit(`GET ${path}`);
    expect([reply.status, reply.header("content-type"), reply.body]).toEqual([200, type, body]);
  });
  it.each(hiddenPaths)("no entrega %s", path => {
    expect(site.visit(`GET ${path}`).status).toBe(404);
  });
  it("una carpeta sin la barra redirige, con su consulta y bien escrita", () => {
    const to = (path: string) => { const r = site.visit(`GET ${path}`); return [r.status, r.header("location")]; };
    expect(to("/sub")).toEqual([301, "/sub/"]);
    expect(to("/sub?a=1&b=%C3%B1")).toEqual([301, "/sub/?a=1&b=%C3%B1"]);
    expect(to("/100%25%20ya%23")).toEqual([301, "/100%25%20ya%23/"]);
  });
  it("las rutas van primero; si atienden otro método, el archivo se entrega igual", () => {
    expect(site.visit("GET /contacto/").body).toBe("contacto");
    expect(site.visit("POST /contacto/").body).toBe("enviado");
    expect(site.visit("DELETE /contacto/")).toMatchObject({ status: 405 });
    expect(site.visit("POST /estilos.css").status).toBe(404);
    expect(site.visit("HEAD /estilos.css").status).toBe(200);
  });
  it("si no cambió, 304 y sin contenido", () => {
    const etag = site.visit("GET /estilos.css").header("etag")!;
    expect(etag).toMatch(/^"5-\d+"$/);
    for (const value of [etag, `W/${etag}`, `"x", W/${etag}`, "*"]) {
      const again = site.visit("GET /estilos.css", { headers: { "if-none-match": value } });
      expect([again.status, again.body, again.header("cache-control"), again.header("etag"), again.header("content-type")]).toEqual([304, "", "no-cache", etag, undefined]);
    }
    expect(site.visit("GET /estilos.css", { headers: { "if-none-match": '"otra"' } }).status).toBe(200);
  });
  it.skipIf(process.platform === "win32")("de los enlaces, sigue solo los que quedan adentro de la carpeta", () => {
    const link = (to: string, name: string) => symlinkSync(join(site.folder, to), join(site.folder, "publico", name));
    link("fuera.txt", "afuera.txt"); link("publico/estilos.css", "adentro.css"); link("publico/.secreto", "secreto.txt"); link(".", "arriba");
    expect(["afuera.txt", "adentro.css", "secreto.txt", "arriba/fuera.txt"].map(name => site.visit(`GET /${name}`).status)).toEqual([404, 200, 404, 404]);
  });
  it("404.html es la página de lo que no existe", () => {
    const { visit } = start(program('publicar "publico"', 'atender "POST /contacto":', '  devolver html ""', "escuchar 3000"), {}, "p.nova", { ...disk, "publico/404.html": "no está" });
    for (const path of ["/no", "/otra/cosa", "/.secreto", "/%2e%2e/fuera.txt"]) {
      const reply = visit(`GET ${path}`, { headers: { "if-none-match": "*", range: "bytes=0-1" } });
      expect([reply.status, reply.header("content-type"), reply.body]).toEqual([404, "text/html; charset=utf-8", "no está"]);
    }
    expect(visit("POST /no").body).toBe("no está");
    expect(visit("PUT /contacto").status).toBe(405);
    expect(site.visit("GET /no").body).toContain("Esta página no existe");
  });
  it("sin ninguna ruta, también anda", () => {
    const { visit } = start(program('publicar "publico"', "escuchar 3000"), {}, "p.nova", disk);
    expect([visit("GET /").body, visit("GET /no").status]).toEqual(["índice", 404]);
  });
  it("puede estar en otro archivo", () => {
    const { visit } = start(program('usar "archivos.nova"', "escuchar 3000"), { "archivos.nova": 'dato carpeta = "publico"\npublicar carpeta' }, "p.nova", disk);
    expect(visit("GET /").body).toBe("índice");
  });
});

describe("pedir una parte de un archivo, como hacen los videos", () => {
  const ask = (range: string, more = {}) => {
    const r = site.visit("GET /video.mp4", { headers: { range, ...more } });
    return [r.status, r.header("content-range"), r.body];
  };
  it.each(ranges)("%s", (range, expected) => expect(ask(range)).toEqual(expected));
  it("con If-Range, solo si es la misma versión", () => {
    const etag = site.visit("GET /video.mp4").header("etag")!;
    expect(ask("bytes=0-3", { "if-range": etag })[0]).toBe(206);
    expect(ask("bytes=0-3", { "if-range": '"vieja"' })[0]).toBe(200);
  });
  it("avisa que se puede, y un archivo vacío va entero", () => {
    expect(site.visit("GET /video.mp4").header("accept-ranges")).toBe("bytes");
    expect(site.visit("GET /nada.txt", { headers: { range: "bytes=0-" } }).status).toBe(200);
  });
});

describe("enviar_archivo", () => {
  const send = (...call: string[]) => start(program('usar enviar_archivo, responder de "web"', 'atender "GET /":', "  intentar:", `    devolver enviar_archivo(${call.map(c => JSON.stringify(c)).join(", ")})`, "  si falla motivo:", '    devolver responder(404, html "{motivo}")', "escuchar 3000"), {}, "p.nova", disk).visit;
  it("con nombre se descarga, con tildes y todo", () => {
    const reply = send("fuera.txt", 'día "1" (it\'s).txt')("GET /");
    expect([reply.status, reply.body, reply.header("content-type"), reply.header("cache-control")]).toEqual([200, "x", "text/plain; charset=utf-8", "no-store"]);
    expect(reply.header("content-disposition")).toBe("attachment; filename*=UTF-8''d%C3%ADa%20%221%22%20%28it%27s%29.txt");
  });
  it("sin nombre se muestra, y se puede pedir una parte", () => {
    const visit = send("publico/video.mp4");
    expect(visit("GET /").header("content-disposition")).toBeUndefined();
    expect(visit("GET /", { headers: { range: "bytes=2-3" } })).toMatchObject({ status: 206, body: "23" });
  });
  it("un nombre que llega de afuera no puede llevar a otra carpeta", () => {
    for (const path of ["publico/../fuera.txt", "../x", "publico\\..\\fuera.txt", ".."]) expect(send(path)("GET /")).toMatchObject({ status: 404, body: "la ubicación no puede llevar &quot;..&quot;" });
    expect(send("fuera.txt", "..")("GET /").status).toBe(200);
  });
  it("con otro estado va entero, aunque pidan una parte", () => {
    const { visit } = start(program('usar enviar_archivo, responder de "web"', 'atender "GET /":', '  dato r = enviar_archivo("fuera.txt") si falla responder(500, html "no")', "  cambiar r.estado a 404", '  cambiar r.cabeceras["cache-control"] a "max-age=60"', "  devolver r", "escuchar 3000"), {}, "p.nova", disk);
    const reply = visit("GET /", { headers: { range: "bytes=0-0", "if-none-match": "*" } });
    expect([reply.status, reply.body, reply.header("cache-control")]).toEqual([404, "x", "max-age=60"]);
  });
  it("si el archivo no está al responder, se avisa y se ve una página de error", () => {
    const { visit, problems } = start(program('usar Respuesta de "web"', 'atender "GET /":', '  devolver Respuesta(estado: 200, tipo: "", cuerpo: "", cabeceras: {}, cookies: {}, archivo: "no.txt")', "escuchar 3000"));
    expect(visit("GET /").status).toBe(500);
    expect(problems.map(p => `${p.code}@${p.location.line} ${p.message}`)).toEqual(['N408@2 no existe "no.txt"']);
  });
  it("si no está, o es una carpeta, falla", () => {
    expect(send("no.txt")("GET /").body).toBe("no existe &quot;no.txt&quot;");
    expect(send("publico")("GET /").body).toBe("&quot;publico&quot; es una carpeta");
  });
});

describe("errores de publicar", () => {
  const ok = ['atender "GET /":', '  devolver html ""', "escuchar 3000"];
  it.each([
    ["en un bloque", ["si verdadero:", '  publicar "a"', ...ok], "N202@2"],
    ["dos veces", ['publicar "a"', 'publicar "b"', "escuchar 3000"], "N302@2"],
    ["sin escuchar", ['publicar "a"'], "N207@1"],
    ["algo que no es un texto", ["publicar 5", "escuchar 3000"], "N303@1"],
    ["sin decir qué", ["publicar", "escuchar 3000"], "N201@1"],
    ["una carpeta que no existe", ['publicar "no-existe"', "escuchar 3000"], "N407@1"],
    ["la carpeta del programa", ['publicar "."', "escuchar 3000"], "N407@1"],
    ["la carpeta del programa, sin querer", ['publicar ""', "escuchar 3000"], "N407@1"],
    ["la de arriba", ['publicar "../"', "escuchar 3000"], "N407@1"]
  ])("%s", (_, lines, expected) => expect(run(program(...lines)).diagnostics.map(d => `${d.code}@${d.location.line}`)).toEqual([expected]));
  it("dos archivos no pueden publicar cada uno su carpeta", () => {
    const { diagnostics } = run(program('usar "a.nova"', 'publicar "b"', "escuchar 3000"), { files: { "a.nova": 'publicar "a"' } });
    expect(diagnostics.map(d => `${d.code} ${d.location.file} ${d.help}`)).toEqual(["N302 principal.nova ya está en a.nova, línea 1"]);
  });
  it("con paréntesis, se explica cómo se escribe", () => {
    expect(run(program('publicar("a")', "escuchar 3000")).diagnostics.map(d => `${d.code} ${d.help}`)[0]).toBe('N301 va sin paréntesis: publicar "publico"');
  });
  it("sigue sirviendo de nombre", () => {
    expect(run(program("dato publicar = 1", "acción permitir(n: entero):", "  mostrar n", "permitir(publicar)", "cambiar publicar a 2", "mostrar publicar")).lines).toEqual(["1", "2"]);
  });
});
