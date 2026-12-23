import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { build, load, NovaError, type Server } from "../src/index.js";
import { sha256 } from "../src/runtime/sha256.js";
import { program, run, start, visit as visitServer, type Visit } from "./ayuda.js";

const html = (...lines: string[]) => {
  const result = run(program(...lines));
  expect(result.diagnostics).toEqual([]);
  return result.lines.join("\n");
};
const errors = (...lines: string[]) => run(program(...lines)).diagnostics.map(d => `${d.code}@${d.location.line}`);

describe("html", () => {
  const evil = `dato x = "<b a='1' c=\\"2\\">&"`;
  it("protege los textos según dónde caen", () => {
    expect(html(evil, 'mostrar html "<p>{x}</p>"')).toBe("<p>&lt;b a=&#39;1&#39; c=&quot;2&quot;&gt;&amp;</p>");
    expect(html(evil, `mostrar html "<p title='{x}' data-href='{x}'>"`)).toBe("<p title='&lt;b a=&#39;1&#39; c=&quot;2&quot;&gt;&amp;' data-href='&lt;b a=&#39;1&#39; c=&quot;2&quot;&gt;&amp;'>");
    expect(html(evil, `mostrar html "<a href='/ver/{x}?q={"ñ /"}'>"`)).toBe("<a href='/ver/%3Cb%20a%3D&#39;1&#39;%20c%3D%222%22%3E%26?q=%C3%B1%20%2F'>");
    expect(html("mostrar html \"{1 + 1} {2.5} {verdadero}\"")).toBe("2 2.5 verdadero");
  });
  it("el html ya hecho entra tal cual, solo o en listas", () => {
    expect(html("dato filas: lista de html = []", 'por cada n en ["a", "<"]:', '  agregar html "<li>{n}</li>" a filas', 'dato pie = html "<hr>"', 'mostrar html "<ul>{filas}</ul>{pie}" + pie')).toBe("<ul><li>a</li><li>&lt;</li></ul><hr><hr>");
  });
  it("los bloques conservan la sangría, y en el css las llaves son llaves", () => {
    expect(html("dato c = \"<\"", "acción página() devuelve html:", "  devolver html:", "    <style>", "      p { color: red } /* {c} */", "    </style>", "", "    <!-- {c} -->", "    <p>{c}</p>", "mostrar página()"))
      .toBe("<style>\n  p { color: red } /* {c} */\n</style>\n\n<!-- {c} -->\n<p>&lt;</p>");
  });
  it.each([
    ["nombre de etiqueta", "<{x}>"], ["nombre de atributo", "<p {x}>"], ["sin comillas", "<p title={x}>"], ["evento", "<p onclick='f({x})'>"], ["style", "<p style='{x}'>"], ["srcdoc", "<iframe srcdoc='{x}'></iframe>"],
    ["comienzo de una dirección", "<a href='{x}'>"], ["dirección con espacios adelante", "<a href=' {x}'>"], ["javascript:", "<a href='javascript:f({x})'>"], ["data:", "<img src='data:{x}'>"], ["con mayúsculas", "<A HREF='{x}'>"],
    ["animación", "<svg><set to='{x}'></svg>"], ["sin cerrar la etiqueta", "<p title='{x}'"], ["sin cerrar style", "<style>"], ["sin cerrar un comentario", "<!-- a"], ["etiqueta en title", "<title><b>{x}</b></title>"],
    ["CDATA", "<svg><![CDATA[ {x} ]]></svg>"], ["comentario en script", "<script><!-- </script>"]
  ])("rechaza: %s", (_, source) => expect(errors('dato x = "a"', `mostrar html "${source}"`)[0]).toBe("N104@2"));
  it.each([
    ["una lista", 'html "{[1]}"', "N303@1"], ["un opcional", 'html "{{"a": 1}["a"]}"', "N310@1"], ["html en un atributo", `html "<p title='{html "a"}'>"`, "N303@1"], ["html en title", 'html "<title>{html "a"}</title>"', "N303@1"],
    ["sumar texto", 'html "a" + "b"', "N303@1"]
  ])("no mezcla: %s", (_, source, expected) => expect(errors(`mostrar ${source}`)).toEqual([expected]));
  it("un texto no sirve como html", () => expect(errors('dato h: html = "<b>"')).toEqual(["N303@1"]));
});

const siteSource = readFileSync(new URL("./programas/web/sitio.nova", import.meta.url), "utf8");
const lineOf = (text: string) => siteSource.split("\n").findIndex(l => l.includes(text)) + 1;
const site = start(siteSource);
const { visit, problems } = site;

describe("rutas", () => {
  it("elige la más precisa y pasa las partes que cambian", () => {
    expect(visit("GET /ver/5").body).toBe("<p>ver 5</p>");
    expect(visit("GET /ver/nuevo").body).toBe("<p>nuevo</p>");
    expect(visit("GET /ver/a%2Fb/fotos/%C3%B1+%zz").body).toBe("a/b|ñ+%zz");
    expect(visit("GET /ver/%3Cb%3E").body).toBe("<p>ver &lt;b&gt;</p>");
    expect(visit("POST /ver/7")).toMatchObject({ status: 201, body: "creado 7" });
  });
  it("lo que no existe: 404, o 405 con los métodos que sí", () => {
    for (const path of ["/", "/ver", "/ver/", "/ver/1/", "/otra", "//ver/1"]) expect(visit(`GET ${path}`).status).toBe(404);
    expect(visit("DELETE /ver/1")).toMatchObject({ status: 405 });
    expect(visit("DELETE /ver/1").header("allow")).toBe("GET, POST, HEAD");
  });
  it("lee consulta, formulario, cookies y cabeceras", () => {
    expect(visit("GET /datos?a=1&b=dos+tres&a=9&c&=x&d=%26%3D", { headers: { cookie: "u=1; dos = a%20b ;u=9; mal", "X-A": "hola", "x-forwarded-for": "1.1.1.1, 2.2.2.2" } }).body)
      .toBe('GET /datos {"a": "1", "b": "dos tres", "c": "", "": "x", "d": "&="} {"u": "1", "dos": "a b", "mal": ""} 2.2.2.2 hola');
    expect(visit("POST /datos", { form: { "nombre y": "Ana & <Paz>=ñ" } }).body).toBe('{"nombre y": "Ana & <Paz>=ñ"}|nombre+y=Ana+%26+%3CPaz%3E%3D%C3%B1');
    expect(visit("POST /datos", { body: '{"a":1}', headers: { "content-type": "application/json" } }).body).toBe('{}|{"a":1}');
  });
  it("HEAD responde como GET", () => expect(visit("HEAD /ver/5").status).toBe(200));
  it("cada respuesta lleva cabeceras seguras, y se pueden reemplazar", () => {
    const { headers } = visit("GET /cabecera");
    expect(headers).toEqual([["X-Content-Type-Options", "nosniff"], ["Cache-Control", "no-store"], ["Content-Type", "text/html; charset=utf-8"], ["x-frame-options", "DENY"], ["X-A", "1"]]);
  });
  it("las cookies salen protegidas; con https, además Secure", () => {
    const cookie = "uno=a%3B%20b%3D%C3%B1; Max-Age=60; Path=/; HttpOnly; SameSite=Lax";
    expect(visit("GET /cookie").header("set-cookie")).toBe(cookie);
    expect(visit("GET /cookie").header("location")).toBe("/a%C3%B1o%20nuevo");
    expect(visit("GET /cookie", { headers: { host: "mi-web.com" } }).header("set-cookie")).toBe(`${cookie}; Secure`);
  });
});

it("json lleva su tipo y su estado", () => {
  const { visit } = start(program('usar json de "web"', 'atender "GET /":', '  devolver json("[1]", 201)', 'atender "GET /simple":', '  devolver json("1")', "escuchar 3000"));
  const reply = visit("GET /");
  expect([reply.status, reply.header("content-type"), reply.body]).toEqual([201, "application/json; charset=utf-8", "[1]"]);
  expect(visit("GET /simple").status).toBe(200);
});

it("quien espera datos recibe los errores en JSON", () => {
  const { visit, problems } = start(program('publicar "publico"', 'atender "GET /error":', '  devolver html "{1 / largo("")}"', "escuchar 3000"), {}, "p.nova", { "publico/404.html": "no está" });
  const ask = (route: string, headers: Record<string, string>) => { const r = visit(route, { headers }); return [r.status, r.header("content-type"), r.body]; };
  const type = "application/json; charset=utf-8";
  for (const accept of ["application/json", "application/json, text/plain, */*"]) {
    expect(ask("GET /nada", { accept })).toEqual([404, type, '{"error":"Esta página no existe"}']);
    expect(ask("PUT /error", { accept })).toEqual([405, type, '{"error":"Esto no se puede hacer acá"}']);
    expect(ask("GET /error", { accept })).toEqual([500, type, '{"error":"Algo salió mal"}']);
  }
  expect(ask("POST /nada", { "content-type": "application/json" })).toEqual([404, type, '{"error":"Esta página no existe"}']);
  expect(ask("PUT /error", { origin: "http://malo.com", accept: "application/json" })[2]).toBe('{"error":"Este envío vino de otra web"}');
  for (const headers of [{}, { accept: "*/*" }, { accept: "text/html,application/json;q=0.9" }] as Record<string, string>[]) expect(ask("GET /nada", headers)).toEqual([404, "text/html; charset=utf-8", "no está"]);
  expect(problems).toHaveLength(2);
});

describe("ataques a la web", () => {
  it("rechaza envíos desde otra web, pero no los propios ni los de programas", () => {
    const send = (headers: Record<string, string>) => visit("POST /ver/1", { headers }).status;
    expect(send({ origin: "http://malo.com" })).toBe(403);
    expect(send({ origin: "null" })).toBe(403);
    expect(send({ origin: "http://localhost:3000.malo.com" })).toBe(403);
    expect(send({ "sec-fetch-site": "cross-site", origin: "http://localhost:3000" })).toBe(403);
    expect(send({ "sec-fetch-site": "same-site" })).toBe(403);
    expect(send({ origin: "http://localhost:3000" })).toBe(201);
    expect(send({ "sec-fetch-site": "same-origin", origin: "null" })).toBe(201);
    expect(send({})).toBe(201);
    expect(visit("GET /ver/1", { headers: { "sec-fetch-site": "cross-site" } }).status).toBe(200);
  });
  it("redirigir no puede sacar a otra web", () => {
    for (const to of ["//malo.com", "https://malo.com", "malo.com", ""]) {
      problems.length = 0;
      expect(visit(`GET /ir?a=${encodeURIComponent(to)}`).status).toBe(500);
      expect(problems.map(p => `${p.code}@${p.location.line}`)).toEqual([`N501@${lineOf("devolver redirigir(p.consulta")}`]);
    }
    expect(visit("GET /ir?a=/%5Cmalo.com").header("location")).toBe("/%5Cmalo.com");
    expect(visit("GET /ir?a=/%09/malo.com").header("location")).toBe("/%09/malo.com");
    expect(visit("GET /ir?a=/x%0d%0aSet-Cookie:a=1").header("location")).toBe("/x%0D%0ASet-Cookie:a=1");
  });
  it.each([
    ["salto de línea en el valor", "/cabecera?v=a%0d%0aSet-Cookie:x=1"], ["letra con tilde", "/cabecera?v=%C3%B1"], ["nombre con espacio", "/cabecera?n=a%20b"], ["nombre vacío", "/cabecera?n="],
    ["cabecera del servidor", "/cabecera?n=Content-Length"], ["estado imposible", "/estado/99"], ["estado grande", "/estado/600"]
  ])("no envía una respuesta inválida: %s", (_, target) => {
    problems.length = 0;
    expect(visit(`GET ${target}`)).toMatchObject({ status: 500 });
    expect(problems.map(p => p.code)).toEqual(["N408"]);
    expect(problems[0].location.file).toBe("principal.nova");
  });
  it("los datos quedan de un pedido al otro", () => {
    expect(["ana", "leo", "ana"].map(who => visit(`GET /visitas/${who}`).body)).toEqual(["1", "1", "2"]);
  });
  it("un error en una ruta da 500 sin contar detalles, y sigue atendiendo", () => {
    problems.length = 0;
    const reply = visit("GET /error");
    expect(reply.status).toBe(500);
    expect(reply.body).not.toContain("cero");
    expect(problems.map(p => `${p.code}@${p.location.line}`)).toEqual([`N402@${lineOf("1 / 0")}`]);
    expect(visit("GET /sin-fin").status).toBe(500);
    expect(problems.at(-1)!.code).toBe("N403");
    expect(visit("GET /ver/5").status).toBe(200);
  });
});

describe("errores en las rutas", () => {
  const ok = ['atender "GET /":', '  devolver html ""'];
  it.each([
    ["sin escuchar", ok, "N207@1"],
    ["escuchar sin rutas", ["escuchar 3000"], "N207@1"],
    ["escuchar no es lo último", [...ok, "escuchar 3000", "mostrar 1"], "N207@3"],
    ["método en minúsculas", ['atender "get /":', '  devolver html ""', "escuchar 3000"], "N207@1"],
    ["con consulta", ['atender "GET /a?b":', '  devolver html ""', "escuchar 3000"], "N207@1"],
    ["valor mezclado con texto", ['atender "GET /a-{id}":', '  devolver html ""', "escuchar 3000"], "N207@1"],
    ["valor que no es un nombre", ['atender "GET /{1 + 1}":', '  devolver html ""', "escuchar 3000"], "N207@1"],
    ["ruta repetida", ['atender "GET /{a}":', '  devolver html ""', 'atender "GET /{b}":', '  devolver html ""', "escuchar 3000"], "N302@3"],
    ["valor repetido", ['atender "GET /{a}/{a}":', '  devolver html ""', "escuchar 3000"], "N302@1"],
    ["devolver un texto", ['atender "GET /":', '  devolver "hola"', "escuchar 3000"], "N303@2"],
    ["no siempre devuelve", ['atender "GET /":', "  si verdadero:", '    devolver html ""', "escuchar 3000"], "N306@1"],
    ["devolver sin valor", ['atender "GET /":', "  devolver", "escuchar 3000"], "N306@2"],
    ["falla sin atender", ['atender "GET /{n}":', '  devolver html "{entero(n)}"', "escuchar 3000"], "N309@2"],
    ["en un bloque", ["si verdadero:", '  atender "GET /":', '    devolver html ""', ...ok, "escuchar 3000"], "N202@2"],
    ["puerto que no es entero", [...ok, 'escuchar "3000"'], "N303@3"]
  ])("%s", (_, lines, expected) => expect(errors(...lines)).toEqual([expected]));
  it("una acción propia no puede reemplazar lo interno", () => {
    const { visit } = start(program("acción _despachar(x: entero):", "  mostrar x", "estructura Pedido:", "  a: entero", 'atender "GET /" con p:', '  devolver html "{p.ruta} {Pedido(a: 1).a}"', "escuchar 3000"));
    expect(visit("GET /").body).toBe("/ 1");
  });
  it("las rutas pueden estar en varios archivos; escuchar, solo en el principal", () => {
    const { visit } = start(program('usar "a.nova"', 'usar "b.nova"', "escuchar 3000"), { "a.nova": 'atender "GET /a":\n  devolver html "a"', "b.nova": 'atender "GET /b":\n  devolver html "b"' });
    expect([visit("GET /a").body, visit("GET /b").body]).toEqual(["a", "b"]);
    expect(run('usar "a.nova"\nescuchar 3000', { files: { "a.nova": 'atender "GET /a":\n  devolver html "a"\nescuchar 3000' } }).diagnostics.map(d => `${d.code} ${d.location.file}`)).toEqual(["N207 a.nova"]);
  });
});

it("la huella es SHA-256, con cualquier largo", () => {
  for (let n = 0; n <= 200; n++) {
    const text = "ñ🙂a".repeat(n).slice(0, n);
    expect(Buffer.from(sha256(Buffer.from(text))).toString("hex")).toBe(createHash("sha256").update(Buffer.from(text)).digest("hex"));
  }
  expect(run('usar huella de "seguridad"\nmostrar huella("abc")\nmostrar largo(huella("{1 + 1}"))').lines).toEqual(["ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0", "43"]);
});

describe("login de ejemplo", () => {
  const read = (name: string) => readFileSync(new URL(`../examples/login/${name}.nova`, import.meta.url), "utf8");
  const files = Object.fromEntries(["reglas", "cuentas", "paginas"].map(name => [`${name}.nova`, read(name)]));
  const own = { origin: "http://localhost:3000" };
  const login = (folder?: string) => {
    const site = start(read("login"), files, "login.nova", folder);
    return { ...site, send: (path: string, correo: string, clave: string) => site.visit(`POST ${path}`, { headers: own, form: { correo, clave } }) };
  };
  const { visit, problems, send } = login();
  const session = (reply: ReturnType<typeof visit>) => reply.header("set-cookie")!.split(";")[0];

  it("crear cuenta, ver la página privada, salir y volver a entrar", () => {
    expect(visit("GET /").header("location")).toBe("/ingresar");
    const created = send("/crear-cuenta", " Ana@Mail.com", "una clave larga");
    expect(created).toMatchObject({ status: 303 });
    const cookie = session(created);
    expect(visit("GET /", { headers: { cookie } }).body).toContain("Ingresaste como ana@mail.com");
    expect(session(visit("POST /salir", { headers: { ...own, cookie } }))).toBe("sesion=");
    expect(visit("GET /", { headers: { cookie } }).status).toBe(303); // la cookie vieja ya no sirve
    expect(send("/crear-cuenta", "ana@mail.com", "otra clave larga").body).toContain("Ya hay una cuenta");
    expect(send("/ingresar", "ana@mail.com", "otra clave larga").status).toBe(401);
    expect(session(send("/ingresar", "ana@mail.com", "una clave larga"))).toMatch(/^sesion=[\w-]{43}$/);
  });
  it("cerrar el programa no saca a nadie, y los archivos no sirven para entrar", () => {
    const first = login();
    const cookie = session(first.send("/crear-cuenta", "ana@mail.com", "una clave larga"));
    const second = login(first.folder); // otro programa, sobre los mismos archivos
    expect(second.visit("GET /", { headers: { cookie } }).body).toContain("Ingresaste como ana@mail.com");
    expect(second.send("/ingresar", "ana@mail.com", "una clave larga").status).toBe(303);
    const saved = ["cuentas.json", "sesiones.json"].map(name => readFileSync(join(first.folder, name), "utf8")).join();
    expect(saved).toContain("ana@mail.com");
    expect(saved).not.toContain(cookie.slice("sesion=".length));
    expect(saved).not.toContain("una clave larga");
  });
  it("avisa lo que falta, y muestra lo escrito sin ejecutarlo", () => {
    expect(send("/ingresar", "", "").body).toMatch(/Escribí tu correo.*Escribí tu contraseña/);
    const { body } = send("/ingresar", '"><script>alert(1)</script>@x', "x");
    expect(body).toContain('value="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;@x"');
    expect(body).not.toContain("<script>");
    expect(send("/crear-cuenta", "leo@mail.com", "corta").body).toContain("al menos 10");
  });
  it("bloquea al quinto fallo, y ni con la clave correcta se entra", () => {
    send("/crear-cuenta", "eva@mail.com", "una clave larga");
    for (let i = 0; i < 5; i++) expect(send("/ingresar", "eva@mail.com", "mala").body).toContain("Correo o contraseña incorrectos");
    expect(send("/ingresar", "eva@mail.com", "una clave larga")).toMatchObject({ status: 401, body: expect.stringContaining("Probá de nuevo en 15 min") });
    expect(problems).toEqual([]);
  });
  it("las reglas, solas: el bloqueo vence, y los fallos viejos se olvidan", () => {
    const rules = load(read("reglas")).actions!;
    expect(rules.decidir_ingreso({ fallos: 5, hasta: 1900 }, true, 1899)).toMatchObject({ permitido: false });
    expect(rules.decidir_ingreso({ fallos: 5, hasta: 1900 }, true, 1900)).toMatchObject({ permitido: true, intentos: { fallos: 0, hasta: 0 } });
    expect(rules.decidir_ingreso({ fallos: 4, hasta: 1900 }, false, 1950)).toMatchObject({ intentos: { fallos: 1, hasta: 2850 } });
  });
  it("el contrato frena un cambio que dejaría entrar sin la clave", () => {
    const broken = load(read("reglas").replace("si clave_correcta:", "si clave_correcta o verdadero:")).actions!;
    expect(() => broken.decidir_ingreso({ fallos: 0, hasta: 0 }, false, 0)).toThrow("no resultado.permitido o clave_correcta");
  });
});

it("salir adentro de un pedido guarda, no contesta y termina", () => {
  const { visit, exits, problems, folder } = start(program('usar salir de "sistema"', 'dato n: entero = 0 guardado en "n.json"',
    'atender "GET /":', "  cambiar n a n + 1", "  salir(3)", '  devolver html ""', "escuchar 3000"));
  expect(visit("GET /")).toBeUndefined();
  expect(exits).toEqual([3]);
  expect(problems).toEqual([]);
  expect(readFileSync(join(folder, "n.json"), "utf8")).toBe("1\n");
});

describe("recibir archivos", () => {
  const { visit, temporaries, uploads, problems, exits, folder } = start(program(
    'usar archivo_de, guardar_subido, enviar_archivo, archivo, responder de "web"', 'usar leer_archivo, existe de "archivos"', 'usar salir de "sistema"', 'dato último = ""',
    'atender "POST /" con p:', '  devolver archivo("text/plain", "{p.archivos}|{p.formulario}|{p.cuerpo}")',
    'atender "POST /guardar" con p:', '  si hay foto = archivo_de(p, "foto"):', "    cambiar último a foto.temporal", "    intentar:", '      guardar_subido(foto, p.formulario["destino"] si falta "foto.bin")', '      devolver enviar_archivo(p.formulario["destino"] si falta "foto.bin")', "    si falla motivo:", '      devolver responder(500, html "{motivo}")', '  devolver html "falta la foto"',
    'atender "GET /existe":', '  devolver html "{existe(último)}"',
    'atender "POST /error":', '  devolver html "{1 / largo("")}"', 'atender "POST /salir":', "  salir(4)", '  devolver html ""', "escuchar 3000"));
  const form = { nota: "hola", foto: "<gato.txt>miau", otra: "<b.txt>" };
  /** Un archivo "foto" con cualquier contenido. */
  const photo = (content: Uint8Array) => ({ headers: { "content-type": "multipart/form-data; boundary=X" }, body: Buffer.concat([Buffer.from('--X\r\nContent-Disposition: form-data; name="foto"; filename="a.bin"\r\n\r\n'), content, Buffer.from("\r\n--X--")]) });

  it("los archivos por un lado y los campos por otro", () => {
    const [files, fields, body] = visit("POST /", { form }).body.split("|");
    expect(files.replace(/temporal: "[^"]+"/g, "temporal")).toBe('[ArchivoSubido(campo: "foto", nombre: "gato.txt", tipo: "text/plain", tamaño: 4, temporal), ArchivoSubido(campo: "otra", nombre: "b.txt", tipo: "text/plain", tamaño: 0, temporal)]');
    expect([fields, body]).toEqual(['{"nota": "hola"}', ""]);
  });
  it("si un campo se repite, vale el primero, como en los otros formularios", () => {
    const part = (name: string, value: string) => `--X\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`;
    expect(visit("POST /", { headers: { "content-type": "multipart/form-data; boundary=X" }, body: `${part("a", "1")}${part("a", "2")}${part("b", "3")}--X--` }).body).toBe('[]|{"a": "1", "b": "3"}|');
  });
  it("se guarda byte por byte", () => {
    const content = Uint8Array.from({ length: 256 }, (_, i) => i);
    const reply = visit("POST /guardar", photo(content));
    expect([reply.status, reply.header("content-length") ?? reply.file?.count]).toEqual([200, 256]);
    expect(readFileSync(join(folder, "foto.bin")).equals(Buffer.from(content))).toBe(true);
  });
  it("si no se puede guardar, falla con su motivo", () => expect(visit("POST /guardar", { form: { ...form, destino: "no-hay/a.txt" } })).toMatchObject({ status: 500, body: "no existe &quot;no-hay/a.txt&quot;" }));
  it("sin elegir ninguno, no hay archivo", () => expect(visit("POST /guardar", { form: { nota: "a", foto: "<>" } }).body).toBe("falta la foto"));
  it("los temporales duran lo que dura el pedido, aunque falle o termine el programa", () => {
    visit("POST /guardar", { form });
    expect(visit("GET /existe").body).toBe("falso");
    expect(visit("POST /error", { form }).status).toBe(500);
    expect(problems.splice(0).map(p => p.code)).toEqual(["N402"]);
    visit("POST /salir", { form });
    expect(exits).toEqual([4]);
    expect(uploads.length).toBeGreaterThan(10);
    expect(temporaries()).toEqual([]);
  });
  it.each([["mal hecho", { body: "x", headers: { "content-type": "multipart/form-data; boundary=X" } }, 400], ["sin separador", { body: "x", headers: { "content-type": "multipart/form-data" } }, 400],
    ["más de 20", { form: Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`f${i}`, "<a.txt>x"])) }, 413], ["desde otra web", { form, headers: { origin: "http://malo.com" } }, 403]
  ])("se rechaza: %s", (_, options, status) => {
    expect(visit("POST /", options as Visit).status).toBe(status);
    expect(temporaries()).toEqual([]);
  });
  it("20 archivos entran", () => expect(visit("POST /", { form: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`f${i}`, "<a.txt>x"])) }).status).toBe(200));
  it("si no hay dónde dejarlos, se avisa y el visitante ve una página de error", () => {
    const reports: string[] = [];
    let server!: Server;
    build(program('atender "POST /":', '  devolver html ""', "escuchar 3000"), "p.nova").program!.run({ print() {}, report: d => reports.push(`${d.code}@${d.location.line}`), serve: s => { server = s; }, temporary() { throw new Error("ENOSPC"); } });
    expect(visitServer(server, "POST /", { form }).status).toBe(500);
    expect(reports).toEqual(["N406@3"]);
  });
});

describe("permitir otra web", () => {
  const front = "http://localhost:5173";
  const from = (origin: string, more = {}) => ({ headers: { origin, "sec-fetch-site": "cross-site", ...more } });
  const routes = ['atender "GET /p/{id}":', '  devolver json("1")', 'atender "PUT /p/{id}":', '  devolver json("2")', 'atender "GET /error":', '  devolver html "{1 / largo("")}"', "escuchar 3000"];
  const api = (...allowed: string[]) => start(program('usar json de "web"', ...allowed.map(o => `permitir ${o}`), ...routes), {}, "p.nova", { "publico/a.json": "[]" });
  const { visit, problems } = api(`"${front}"`, '"https://" + "Mi-Front.com"');
  const permit = (reply: ReturnType<typeof visit>) => [reply.status, reply.header("access-control-allow-origin"), reply.header("vary")];

  it("la permitida puede leer y enviar", () => {
    expect(permit(visit("GET /p/1", from(front)))).toEqual([200, front, "Origin"]);
    expect(permit(visit("PUT /p/1", from(front)))).toEqual([200, front, "Origin"]);
    expect(permit(visit("PUT /p/1", from("https://mi-front.com")))).toEqual([200, "https://mi-front.com", "Origin"]);
  });
  it("las demás no", () => {
    expect(permit(visit("GET /p/1", from("http://localhost:5174")))).toEqual([200, undefined, "Origin"]);
    expect(permit(visit("PUT /p/1", from("http://localhost:5174")))).toEqual([403, undefined, "Origin"]);
    expect(permit(visit("PUT /p/1", from("null")))).toEqual([403, undefined, "Origin"]);
    expect(permit(visit("GET /p/1"))).toEqual([200, undefined, "Origin"]);
  });
  it("contesta la pregunta previa", () => {
    const ask = (path: string, origin = front) => { const r = visit(`OPTIONS ${path}`, from(origin, { "access-control-request-method": "PUT" })); return [...permit(r), r.header("access-control-allow-methods"), r.header("access-control-allow-headers"), r.header("access-control-max-age"), r.body.length > 0]; };
    expect(ask("/p/1")).toEqual([204, front, "Origin", "GET, PUT, HEAD", "Content-Type, Authorization", "600", false]);
    expect(ask("/nada")).toEqual([404, front, "Origin", undefined, undefined, undefined, true]);
    expect(ask("/p/1", "http://malo.com")).toEqual([405, undefined, "Origin", undefined, undefined, undefined, true]);
  });
  it("los errores también llevan el permiso: si no, el front no puede saber qué pasó", () => {
    expect(permit(visit("GET /nada", from(front)))).toEqual([404, front, "Origin"]);
    expect(permit(visit("GET /error", from(front)))).toEqual([500, front, "Origin"]);
    expect(problems.splice(0)).toHaveLength(1);
    expect(permit(visit("PUT /p/1", { body: "x", headers: { ...from(front).headers, "content-type": "multipart/form-data" } }))).toEqual([400, front, "Origin"]);
  });
  it('"*" permite a cualquiera', () => {
    const open = api('"*"').visit;
    expect(permit(open("PUT /p/1", from("http://otra.com")))).toEqual([200, "*", undefined]);
    expect(permit(open("GET /p/1"))).toEqual([200, "*", undefined]);
    expect(open("OPTIONS /p/1", from("null")).status).toBe(204);
  });
  it("también vale para los archivos publicados", () => {
    const { visit: ask } = start(program('publicar "publico"', `permitir "${front}"`, "escuchar 3000"), {}, "p.nova", { "publico/a.json": "[]" });
    expect(permit(ask("GET /a.json", from(front)))).toEqual([200, front, "Origin"]);
    expect(permit(ask("GET /a.json", { headers: { ...from(front).headers, "if-none-match": "*" } }))).toEqual([304, front, "Origin"]);
    expect(ask("OPTIONS /a.json", from(front)).header("access-control-allow-methods")).toBe("GET, HEAD");
  });
  it("sin permitir, nada cambia", () => expect(permit(api().visit("GET /p/1", from(front)))).toEqual([200, undefined, undefined]));
  it("puede estar en otro archivo", () => {
    const { visit: ask } = start(program('usar "red.nova"', ...routes.slice(1).filter((_, i) => i > 2)), { "red.nova": `permitir "${front}"` });
    expect(permit(ask("GET /nada", from(front)))[1]).toBe(front);
  });
  it.each(["mi-front.com", "https://mi-front.com/", "https://mi-front.com/a", "https://", "ftp://a.com", "", "https://a b", "https://ñandú.com", "https://ana@a.com", "**", "http:/a"])("no admite %j", origin => {
    expect(errors(`permitir "${origin}"`, 'atender "GET /":', '  devolver html ""', "escuchar 3000")).toEqual(["N407@1"]);
  });
  it.each([
    ["en un bloque", ["si verdadero:", '  permitir "*"', ...routes.slice(4)], "N202@2"], ["algo que no es un texto", ["permitir 5", ...routes.slice(4)], "N303@1"],
    ["sin escuchar", ['permitir "*"'], "N207@1"], ["sin rutas", ['permitir "*"', "escuchar 3000"], "N207@2"], ["con paréntesis", ['permitir("*")', ...routes.slice(4)], "N301@1"]
  ])("%s", (_, lines, expected) => expect(errors(...lines)).toEqual([expected]));
});

describe("escuchar en la red", () => {
  const show = start(program('usar archivo, Cookie, página, redirigir de "web"', 'atender "GET /ip" con p:', '  devolver archivo("text/plain", p.ip)', 'atender "GET /cookie":', '  dato r = redirigir("/")', '  cambiar r.cookies["a"] a Cookie(valor: "1", segundos: 9)', "  devolver r", 'escuchar 3000 en "0.0.0.0"'));
  it.each([
    ["127.0.0.1", "9.9.9.9"], ["127.5.5.5", "9.9.9.9"], ["10.0.0.1", "9.9.9.9"], ["172.16.0.1", "9.9.9.9"], ["172.31.0.2", "9.9.9.9"], ["192.168.1.5", "9.9.9.9"], ["::ffff:192.168.1.5", "9.9.9.9"], ["fd00::1", "9.9.9.9"], ["fc00::1", "9.9.9.9"], ["fe80::1", "9.9.9.9"], ["::1", "9.9.9.9"],
    ["8.8.8.8", "8.8.8.8"], ["172.15.0.1", "172.15.0.1"], ["172.32.0.1", "172.32.0.1"], ["192.169.0.1", "192.169.0.1"], ["2001:db8::1", "2001:db8::1"], ["::ffff:8.8.8.8", "8.8.8.8"], ["", ""]
  ])("si conecta %s, el visitante es %s", (ip, seen) => {
    expect(show.visit("GET /ip", { ip, headers: { "x-forwarded-for": "1.1.1.1, 9.9.9.9" } }).body).toBe(seen);
  });
  it("sin proxy, el visitante es quien conecta", () => {
    expect(show.visit("GET /ip", { ip: "192.168.1.5" }).body).toBe("192.168.1.5");
    expect(show.visit("GET /ip", { ip: "::ffff:192.168.1.5" }).body).toBe("192.168.1.5");
  });
  it.each<[Record<string, string>, boolean, string?]>([
    [{ host: "localhost:3000" }, false], [{ host: "LOCALHOST" }, false], [{ host: "app.localhost:3000" }, false], [{ host: "127.0.0.1:3000" }, false], [{ host: "192.168.0.5:3000" }, false], [{ host: "10.1.2.3" }, false], [{ host: "[::1]:3000" }, false], [{ host: "[fd00::5]" }, false],
    [{ host: "casa.local" }, false], [{ host: "Casa.local:3000" }, false], [{ host: "mi-web.com" }, true], [{ host: "10.com" }, true], [{ host: "192.168.0.5.malo.com" }, true], [{ host: "fdj.fr" }, true], [{ host: "8.8.8.8:3000" }, true], [{ host: "[2001:db8::1]" }, true], [{ host: "local" }, true], [{ host: "" }, true],
    [{ host: "mi-web.com", "x-forwarded-proto": "http" }, false], [{ host: "192.168.0.5", "x-forwarded-proto": "https" }, true], [{ host: "localhost", "x-forwarded-proto": "HTTPS" }, true],
    [{ host: "mi-web.com", "x-forwarded-proto": "http" }, true, "8.8.8.8"], [{ host: "192.168.0.5", "x-forwarded-proto": "https" }, false, "8.8.8.8"]
  ])("la cookie, con %j: Secure %s", (headers, secure, ip) => {
    expect(show.visit("GET /cookie", { headers, ip }).header("set-cookie")!.includes("; Secure")).toBe(secure);
  });

  const web = ['atender "GET /":', '  devolver html ""'];
  const address = (listen: string, ...before: string[]) => {
    let server: Server | undefined;
    const { program: made, diagnostics } = build(program(...before, ...web, listen), "p.nova");
    if (!made) return diagnostics.map(d => d.code).join();
    try { made.run({ print() {}, serve: s => { server = s; } }); } catch (error) { return (error as NovaError).diagnostic.message; }
    return `${server!.address} ${server!.port}`;
  };
  it("dónde escucha", () => {
    expect(address("escuchar 3000")).toBe("127.0.0.1 3000");
    expect(address('escuchar 3000 en "0.0.0.0"')).toBe("0.0.0.0 3000");
    expect(address("escuchar puerto + 1 en dirección", "fijo puerto = 8000", 'fijo dirección = "::1"')).toBe("::1 8001");
    for (const wrong of ["hola", "localhost", "", "1.2.3", "1.2.3.4.5", "256.1.1.1", "01.2.3.4", "1.2.3.4:80", "::g", "1::2::3", "[::1]", " 127.0.0.1"]) expect(address(`escuchar 3000 en ${JSON.stringify(wrong)}`)).toBe(`${JSON.stringify(wrong)} no es una dirección`);
    expect(address("escuchar 3000 en 80")).toBe("N303");
    expect(address("escuchar 3000 en")).toBe("N201");
  });
});
