/**
 * Compila cada programa a nativo y comprueba que muestre exactamente lo mismo que en JavaScript,
 * errores incluidos. Con los que atienden rutas, les hace los mismos pedidos a los dos.
 * Necesita Rust. Usa los ejemplos, el manual, las explicaciones y tests/programas.
 *   npm run test:nativo                 todos
 *   npm run test:nativo -- lista.json   además, [{ source, answers }] de un archivo
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { createServer as createSite } from "node:http";
import { createServer, connect, type AddressInfo } from "node:net";
import { availableParallelism, networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXPLANATIONS } from "../src/explain.js";
import { build, buildNative, NovaError, render, type ReadFile } from "../src/index.js";
import { nodeHost, refused } from "../src/node.js";
import { newProject } from "../src/nuevo.js";
import { textOf } from "../src/runtime/encoding.js";
import { boundaryOf, parseForm } from "../src/runtime/forms.js";
import { examples, from, inFolder, payload, writeAll } from "./ayuda.js";
import { hiddenPaths, libraryErrors, publicFiles, publicPaths, ranges, stockDay } from "./casos.js";

interface Case { name: string; source: string; answers: string[]; file?: string; read?: ReadFile; /** Archivos que ya están en la carpeta donde se inicia, y enlaces a ellos. */ disk?: Record<string, string | Uint8Array>; links?: Record<string, string> }
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const read: ReadFile = path => readFileSync(path, "utf8");
const fromDisk = (path: string): Case => ({ name: path, file: here(path), source: read(here(path))!, answers: ["2", "Ana", "30", "Leo", "12"], read });

const started = (web: boolean): Case => {
  const { "principal.nova": source, ...disk } = newProject("tienda", web);
  return { name: `nuevo tienda${web ? " --web" : ""}`, source, disk, answers: ["Ana"], file: "principal.nova" };
};
const cases: Case[] = [fromDisk("./programas/archivos/principal.nova"), started(false), { ...fromDisk("../examples/stock/principal.nova"), ...stockDay }];
for (const folder of ["../examples/", "./programas/"]) {
  for (const file of readdirSync(here(folder)).filter(f => f.endsWith(".nova"))) cases.push(fromDisk(folder + file));
}
for (const { line, files, tool, ...example } of examples(read(here("../docs/manual.md"))!)) {
  if (tool) continue; // no se ejecuta: necesita internet
  cases.push({ ...example, name: `manual, línea ${line}`, read: from(files) });
}
for (const [code, { wrong, right }] of Object.entries(EXPLANATIONS)) {
  cases.push({ name: `${code} mal`, source: wrong, answers: [] }, { name: `${code} bien`, source: right, answers: [] });
}
for (const env of ["# nota\r\nexport CLAVE = 'a b' # c\n", "OTRA=1", Uint8Array.of(0xFF, 0xFE, 65), "\uFEFFCLAVE=ñ#1 #2"]) cases.push({ name: ".env", source: 'usar variable de "sistema"\nmostrar variable("CLAVE") si falta "no está"', answers: [], disk: { ".env": env } });
for (const [source, saved] of [["dato n: entero entre 0 y 5 = 1 guardado en \"n.json\"\ncambiar n a n + 1\nmostrar n", "9"], ["dato n: entero entre 0 y 5 = 1 guardado en \"n.json\"\ncambiar n a n + 1\nmostrar n", "5"],
  ["dato n: opcional decimal desde 0 = nada guardado en \"n.json\"\ncambiar n a 1 - (n si falta 0) * 2\nmostrar n", "0.75"], ["acción f(n: opcional entero entre 1 y 3):\n  mostrar n\nfijo x = 2\nf(nada)\nf(x)\nf(x * 2)", ""]]) {
  cases.push({ name: "límites", source, answers: [], disk: { "n.json": saved } });
}
for (const [use, call] of libraryErrors) cases.push({ name: `biblioteca: ${call}`, source: `usar ${use}\nmostrar ${call}`, answers: [] });
if (process.argv[2]) (JSON.parse(readFileSync(process.argv[2], "utf8")) as Omit<Case, "name">[]).forEach((c, i) => cases.push({ ...c, name: `lista ${i}` }));

if (spawnSync("rustc", ["--version"]).error) {
  console.error("Estas pruebas necesitan Rust: https://rustup.rs");
  process.exit(2);
}

let [checked, failed] = [0, 0];
function differ(name: string, source: string, javascript: string, native: string): void {
  failed++;
  console.error(`✗ ${name}\n${source}\n--- JavaScript\n${javascript}\n--- nativo\n${native}`);
}

/** Lo que muestra el motor JavaScript, con el mismo formato que la terminal. */
function expected({ source, answers, file = "p.nova", read }: Case): string {
  const pending = [...answers];
  let shown = "";
  const { program, diagnostics, sources } = build(source, file, read);
  try {
    program?.run({
      ...nodeHost(() => {}, line => { shown += `${line}\n`; }),
      ask: question => { shown += `${question} `; return pending.shift(); }
    });
  } catch (error) {
    if (!(error instanceof NovaError)) throw error;
    diagnostics.push(error.diagnostic);
  }
  return shown + diagnostics.map(d => `\n${render(d, sources)}\nMás detalle: eternova explicar ${d.code}\n`).join("");
}

const folder = mkdtempSync(join(tmpdir(), "eternova-test-"));
const run = (command: string, args: string[], input = "", cwd = folder, env = process.env) => new Promise<{ status: number | null; out: string; err: string }>(done => {
  const child = spawn(command, args, { cwd, env });
  let [out, err] = ["", ""];
  child.stdout.setEncoding("utf8").on("data", d => { out += d; });
  child.stderr.setEncoding("utf8").on("data", d => { err += d; });
  child.stdin.on("error", () => {});
  child.stdin.end(input);
  child.on("close", status => done({ status, out, err }));
});

/** Compila y devuelve el ejecutable, o undefined si el programa tiene errores o rustc lo rechazó. */
async function compile({ name, source, file = "p.nova", read }: Case, id: string, level: number): Promise<string | undefined> {
  const { rust, diagnostics } = buildNative(source, file, read);
  if (!rust) { // error de revisión: es igual en los dos motores
    if (name.endsWith(".nova")) differ(name, "no pasa la revisión", diagnostics.map(d => d.message).join("\n"), "");
    return undefined;
  }
  const program = join(folder, `${id}.exe`);
  writeFileSync(join(folder, `${id}.rs`), rust);
  const { status, err } = await run("rustc", ["--edition", "2021", "-C", `opt-level=${level}`, "-C", "debuginfo=0", "-o", program, join(folder, `${id}.rs`)]);
  checked++;
  if (status === 0) return program;
  differ(name, source, "", `rustc lo rechazó:\n${err.slice(0, 3000)}`);
  return undefined;
}

async function compare(c: Case, i: number): Promise<void> {
  if (/^escuch(ar|emos)/m.test(c.source)) return;
  const program = await compile(c, `p${i}`, 0);
  if (!program) return;
  const cwd = mkdtempSync(join(folder, "d"));
  writeAll(cwd, c.disk ?? {});
  const { out, err } = await run(program, [], c.answers.map(a => `${a}\n`).join(""), cwd);
  const wanted = inFolder(() => {
    writeAll(".", c.disk ?? {});
    return expected(c);
  });
  if (out + err !== wanted) differ(c.name, c.source, wanted, out + err);
}

/** Los archivos de una carpeta y sus subcarpetas, sin seguir enlaces. */
const filesIn = (place: string): string[] => readdirSync(place, { withFileTypes: true }).flatMap(e => e.isDirectory() ? filesIn(join(place, e.name)) : e.isFile() ? [join(place, e.name)] : []);

/** Programas que se usan desde la terminal: lo que muestran, con qué código terminan y los archivos que dejan. */
async function compareRuns(c: Case, runs: { args: string[]; disk?: Case["disk"]; input?: string }[], links: Record<string, string> = {}): Promise<void> {
  const program = await compile(c, "terminal", 1);
  if (!program) return;
  const nowhere = "http://127.0.0.1:1"; // sin internet: lo que se pida va a un lugar donde no hay nadie
  const env = { ...process.env, https_proxy: nowhere, HTTPS_PROXY: nowhere, http_proxy: nowhere, HTTP_PROXY: nowhere };
  for (const { args, disk = {}, input } of runs) {
    checked++;
    const [mine, theirs] = await Promise.all([[process.execPath, "--import", import.meta.resolve("tsx"), here("../src/cli.ts"), c.file!], [program]].map(async ([command, ...first]) => {
      const cwd = mkdtempSync(join(folder, "d"));
      writeAll(cwd, disk);
      for (const [name, to] of Object.entries(links)) symlinkSync(join(cwd, to), join(cwd, name));
      const { status, out, err } = await run(command, [...first, ...args], input, cwd, env);
      const left = filesIn(cwd).sort().map(path => `${path.slice(cwd.length)}: ${readFileSync(path, "utf8")}`);
      return [out + err, `termina con ${status}`, ...left].join("\n");
    }));
    if (mine !== theirs) differ(`${c.name} ${args.join(" ")}`, "", mine, theirs);
  }
}

/** Lo que contesta internet, con un sitio de mentira que contesta de todas las formas que se ven por ahí. */
async function compareInternet(): Promise<void> {
  const pages: Record<string, [headers: Record<string, string>, body: string | Uint8Array, status?: number]> = {
    "/utf8": [{ "Content-Type": "text/plain; charset=utf-8", "X-Uno": "a", "x-dos": "b: c" }, "ñandú 🙂\r\n\r\nfin"],
    "/marca": [{ "Content-Type": "application/json" }, "\uFEFF[1, 2]"],
    "/viejo": [{ "Content-Type": "text/html; charset=iso-8859-1" }, Buffer.concat([Buffer.from("<p>Información: año 2026</p>", "latin1"), Buffer.of(0x80)])],
    "/foto": [{ "Content-Type": "image/png" }, Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10, 0, 255)],
    "/salto": [{ Location: "/utf8" }, "no se ve", 302], "/vacio": [{}, "", 204], "/no": [{ "Content-Type": "text/plain" }, "no está", 404]
  };
  const site = createSite((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", d => chunks.push(d)).on("end", () => {
      const [headers, body, status = 200] = pages[req.url!] ?? [{ "Content-Type": "text/plain" }, `${req.method} ${req.url} ${req.headers["content-type"]} ${req.headers["x-a"]} ${Buffer.concat(chunks)}`];
      res.writeHead(status, headers).end(body);
    });
  }).listen(0, "127.0.0.1");
  await new Promise(done => site.once("listening", done));
  const source = ['usar pedir, consultar, Consulta de "internet"', 'usar de_json de "json"', 'usar argumentos de "sistema"', "fijo sitio = argumentos()[0]",
    `por cada ruta en ${JSON.stringify([...Object.keys(pages), "/eco?a=1"])}:`, "  intentar:", "    fijo r = pedir(sitio + ruta)", '    mostrar "{ruta}: {r.estado} {r.cabeceras["content-type"] si falta "?"} {r.cabeceras["x-dos"] si falta "?"} {largo(r.cuerpo)} {r.cuerpo}"', "  si falla motivo:", "    mostrar motivo",
    "intentar:", '  mostrar de_json(pedir(sitio + "/marca").cuerpo) como lista de entero', '  mostrar pedir(sitio + "/eco", {"q": "té & mate"}).cuerpo',
    '  mostrar consultar(Consulta(dirección: sitio + "/eco", método: "PUT", cuerpo: "ñ\\"\\\\\\n🙂", cabeceras: {"X-A": "a \\"b\\" \\\\"})).cuerpo', "si falla motivo:", "  mostrar motivo"].join("\n");
  writeFileSync(join(folder, "i.nova"), source);
  const program = await compile({ name: "internet.nova", source, answers: [] }, "internet", 0);
  if (program) {
    const address = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
    const env = { ...process.env, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" };
    const [mine, theirs] = await Promise.all([[process.execPath, "--import", import.meta.resolve("tsx"), here("../src/cli.ts"), "i.nova"], [program]].map(([command, ...args]) => run(command, [...args, address], "", folder, env)));
    if (mine.out + mine.err !== theirs.out + theirs.err) differ("internet", source, mine.out + mine.err, theirs.out + theirs.err);
    const wanted = ["/marca: 200 application/json ? 6 [1, 2]", "/viejo: 200 text/html; charset=iso-8859-1 ? 29 <p>Información: año 2026</p>€", "\n[1, 2]\n"].filter(w => !mine.out.includes(w));
    if (wanted.length) differ("internet: falta", source, wanted.join("\n"), mine.out + mine.err);
  }
  site.close();
}

// ---------- programas que atienden rutas ----------

const freePort = () => new Promise<number>(done => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address() as AddressInfo;
    server.close(() => done(port));
  });
});

/** Manda bytes y devuelve la respuesta entera, sin lo que cambia de una vez a otra. Cada letra es un byte: así se nota cualquier diferencia. */
const send = (port: number, request: string, body: string | Uint8Array = "", host = "127.0.0.1") => new Promise<string>((done, fail) => {
  let reply = "";
  const socket = connect(port, host, () => { socket.write(request); socket.write(body); });
  socket.setEncoding("latin1").on("data", d => { reply += d; }).on("error", fail).on("close", () => {
    const [head, ...body] = reply.split("\r\n\r\n");
    const [status, ...headers] = head.split("\r\n");
    done([status.slice(0, 12), ...headers.filter(h => !/^(date|connection|keep-alive):/i.test(h)).sort(), "", ...body].join("\n").replace(/sesion=[\w-]{43}/g, "sesion=<código>").replace(/(ETag: "\d+)-(?!1766450000789)\d+/, "$1-<recién guardado>"));
  });
});

/** "broken": pedidos mal hechos, que Node rechaza con una página propia. Alcanza con que el estado sea el mismo. */
interface Step { route: string; headers?: Record<string, string>; form?: string; body?: string | Uint8Array; version?: string; broken?: boolean; /** Por qué dirección se conecta. */ by?: string }
/** "more" hace algo más con cada servidor, y tiene que dar "wanted" en los dos. Recibe además la carpeta de temporales. */
async function compareServer(c: Case, steps: Step[], more?: (port: number, temporary: string) => Promise<string>, wanted?: string): Promise<void> {
  const [mine, theirs] = [await freePort(), await freePort()];
  const on = (port: number) => ({ ...c, source: c.source.replace(/^(escuchar|escuchemos en el puerto) 3000/m, `$1 ${port}`) });
  const program = await compile(on(theirs), "servidor", 1);
  if (!program) return;
  const [mineAt, theirsAt] = [0, 1].map(() => {
    const cwd = mkdtempSync(join(folder, "d"));
    writeAll(cwd, c.disk ?? {});
    for (const name of Object.keys(c.disk ?? {})) utimesSync(join(cwd, name), 1_766_450_000.789, 1_766_450_000.789); // la versión de un archivo sale de su fecha
    for (const [name, to] of Object.entries(c.links ?? {})) symlinkSync(join(cwd, to), join(cwd, name));
    return cwd;
  });
  const temporaries = [0, 1].map(() => mkdtempSync(join(folder, "t")));
  const env = (side: number) => ({ ...process.env, TMPDIR: temporaries[side], TMP: temporaries[side], TEMP: temporaries[side] });
  const cli = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), "-e", `
    import { build, render } from ${JSON.stringify(new URL("../src/index.ts", import.meta.url).href)};
    import { nodeHost } from ${JSON.stringify(new URL("../src/node.ts", import.meta.url).href)};
    import { readFileSync } from "node:fs";
    const { program, sources } = build(${JSON.stringify(on(mine).source)}, ${JSON.stringify(c.file)}, p => readFileSync(p, "utf8"));
    program.run(nodeHost(d => console.error("\\n" + render(d, sources) + "\\nMás detalle: eternova explicar " + d.code)));`, "--input-type=module"], { cwd: mineAt, env: env(0) });
  const native = spawn(program, [], { cwd: theirsAt, env: env(1) });
  const watch = (child: ChildProcess) => {
    const seen = { text: "" };
    child.stdout!.setEncoding("utf8").on("data", d => { seen.text += d; });
    child.stderr!.setEncoding("utf8").on("data", d => { seen.text += d; });
    return seen;
  };
  const [cliShown, nativeShown] = [watch(cli), watch(native)];
  try {
    for (let i = 0; i < 200 && !(cliShown.text.includes("Escuchando") && nativeShown.text.includes("Escuchando")); i++) await new Promise(r => setTimeout(r, 50));
    const cookies = ["", ""];
    for (const { route, headers = {}, form, body, version = "HTTP/1.1", broken, by } of steps) {
      const replies = await Promise.all([mine, theirs].map((port, side) => {
        const all: Record<string, string> = { Host: "localhost:3000", Connection: "close", ...(cookies[side] && { Cookie: cookies[side] }), ...(form !== undefined && { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": String(Buffer.byteLength(form)) }), ...(body !== undefined && { "Content-Length": String(Buffer.byteLength(body)) }), ...headers };
        const lines = Object.entries(all).filter(([, v]) => v !== "-").map(([k, v]) => `${k}: ${v}\r\n`).join("");
        return send(port, `${route} ${version}\r\n${lines}\r\n`, form ?? body, by).then(reply => broken ? reply.split("\n")[0] : reply);
      }));
      checked++;
      if (replies[0] !== replies[1]) differ(`${c.name}: ${route}`, JSON.stringify({ headers, form }), ...replies.map(r => Buffer.from(r, "latin1").toString().slice(0, 3000)) as [string, string]);
      // Cada servidor inventa sus códigos de sesión: se guarda el de cada uno.
      if (/Set-Cookie: sesion=/.test(replies[0])) {
        for (const [side, port] of [mine, theirs].entries()) cookies[side] = await sessionOf(port, steps);
      }
    }
    if (more) {
      const [a, b] = await Promise.all([mine, theirs].map((port, side) => more(port, temporaries[side])));
      checked++;
      if (a !== wanted || b !== wanted) differ(`${c.name}: además`, `se esperaba: ${wanted}`, a, b);
    }
    const clean = (text: string) => text.replace(/(Escuchando en \S+):\d+/, "$1").replace(/(escuchar|puerto) \d+/g, "$1");
    if (clean(cliShown.text) !== clean(nativeShown.text)) differ(`${c.name}: avisos`, "", cliShown.text, nativeShown.text);
  } finally {
    cli.kill();
    native.kill();
  }
}

/** Entra con la cuenta de prueba y devuelve la cookie. */
async function sessionOf(port: number, steps: Step[]): Promise<string> {
  const form = steps.find(s => s.route === "POST /crear-cuenta")!.form!;
  return new Promise(done => {
    let reply = "";
    const socket = connect(port, "127.0.0.1", () => socket.write(`POST /ingresar HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/x-www-form-urlencoded\r\nContent-Length: ${Buffer.byteLength(form)}\r\n\r\n${form}`));
    socket.setEncoding("utf8").on("data", d => { reply += d; }).on("close", () => done(reply.match(/sesion=[\w-]{43}/)![0]));
  });
}

/** "salir" adentro de un pedido: guarda, corta la conexión sin mandar un solo byte y termina con ese código. */
async function compareExit(): Promise<void> {
  const results: string[] = [];
  for (const native of [false, true]) {
    const [port, cwd] = [await freePort(), mkdtempSync(join(folder, "d"))];
    const source = `usar salir de "sistema"\ndato n: entero = 0 guardado en "n.json"\n\natender "GET /":\n  cambiar n a n + 1\n  salir(3)\n  devolver html ""\n\nescuchar ${port}`;
    writeFileSync(join(cwd, "p.nova"), source);
    const program = native && await compile({ name: "salir en un pedido", source, answers: [] }, "salir", 0);
    if (native && !program) return;
    const child = program ? spawn(program, { cwd }) : spawn(process.execPath, ["--import", import.meta.resolve("tsx"), here("../src/cli.ts"), "p.nova"], { cwd });
    const status = new Promise<number | null>(done => child.on("close", done));
    await new Promise<void>(done => child.stdout.on("data", d => String(d).includes("Escuchando") && done()));
    const bytes = await new Promise<number>(done => {
      let received = 0;
      const socket = connect(port, "127.0.0.1", () => socket.write("GET / HTTP/1.1\r\nHost: a\r\n\r\n"));
      socket.on("data", d => { received += d.length; }).on("error", () => {}).on("close", () => done(received));
    });
    results.push(`recibió ${bytes} bytes, terminó con ${await status} y guardó ${readFileSync(join(cwd, "n.json"), "utf8").trim()}`);
  }
  for (const result of results) {
    checked++;
    const wanted = "recibió 0 bytes, terminó con 3 y guardó 1";
    if (result !== wanted) differ("salir en un pedido", "", `se esperaba: ${wanted}`, results.join("\n"));
  }
}

/** Lo que se muestra antes de esperar tiene que verse en el momento, aunque la salida vaya a un archivo o al registro de un servidor. */
async function compareWaiting(): Promise<void> {
  const source = 'usar esperar de "sistema"\nmostrar "uno"\nesperar(1.5)\nmostrar "dos"';
  const program = await compile({ name: "esperar", source, answers: [] }, "esperar", 0);
  if (!program) return;
  writeFileSync(join(folder, "p.nova"), source);
  for (const native of [false, true]) {
    checked++;
    const child = native ? spawn(program) : spawn(process.execPath, ["--import", import.meta.resolve("tsx"), here("../src/cli.ts"), "p.nova"], { cwd: folder });
    const seen: [string, number][] = [];
    child.stdout.on("data", d => seen.push([String(d).trim(), performance.now()]));
    await new Promise(done => child.on("close", done));
    if (seen.length !== 2 || seen[1][1] - seen[0][1] < 1000) differ("lo que se muestra antes de esperar", source, "uno, y un segundo y medio después dos", JSON.stringify(seen));
  }
}

const account = "correo=+Ana%2BPaz%40Mail.com&clave=una+clave+%C3%B1+larga";
const own = { Origin: "http://localhost:3000" };
await compareServer(fromDisk("../examples/login/login.nova"), [
  { route: "GET /" }, { route: "GET /ingresar" }, { route: "HEAD /ingresar" }, { route: "GET /crear-cuenta" }, { route: "GET /otra" }, { route: "PUT /ingresar" },
  { route: "POST /ingresar", form: "", headers: own }, { route: "POST /ingresar", form: "correo=%22%3E%3Cscript%3E%40&clave=x", headers: own }, { route: "POST /ingresar", form: "correo=a%40a&clave=x", headers: { Origin: "http://malo.com" } },
  { route: "POST /crear-cuenta", form: account, headers: own }, { route: "GET /" }, { route: "POST /crear-cuenta", form: account, headers: own }, { route: "POST /salir", form: "", headers: own }, { route: "GET /" },
  ...Array.from({ length: 6 }, () => ({ route: "POST /ingresar", form: "correo=leo%40mail.com&clave=mala", headers: own }))
]);
await compareServer(fromDisk("./programas/web/sitio.nova"), [
  ..."/ver/5 /ver/nuevo /ver/a%2Fb/fotos/%C3%B1+%zz /ver/%3Cb%3E /ver/%F0%9F%99%82%FF /ver/ /ver/1/ //ver/1 /ir /ir?a=//malo.com /ir?a=/%5Cmalo.com /ir?a=/%09/a%0d%0ab /cookie /cabecera /cabecera?v=a%0d%0ab /cabecera?v=%C3%B1 /cabecera?n=a%20b /cabecera?n= /cabecera?n=Content-Length /estado/99 /estado/204 /estado/304 /estado/418 /estado/600 /error /sin-fin /visitas/a /visitas/a /visitas/b"
    .split(" ").map(path => ({ route: `GET ${path}` })),
  { route: "GET /datos?a=1&b=dos+tres&a=9&c&=x&d=%26%3D&&e=%e1", headers: { Cookie: "u=1; dos = a%20b ;u=9; mal", "X-A": "hola", "x-a": "otra", "X-Forwarded-For": "1.1.1.1, 2.2.2.2" } },
  { route: "GET /datos", version: "HTTP/1.0", headers: { Host: "-" } }, { route: "GET /datos", headers: { Host: "-" }, broken: true }, { route: "GET http://a/datos" }, { route: "get /datos", broken: true },
  { route: "POST /datos", form: "nombre+y=Ana+%26+%3CPaz%3E&x=%F0%9F%99%82" }, { route: "POST /datos", form: "\u00e1=1", headers: { "Content-Type": "TEXT/plain" } }, { route: "POST /datos", form: "x", headers: { "Content-Type": "multipart/form-data" } },
  { route: "POST /datos", form: "3\r\na=1\r\n0\r\n\r\n", headers: { "Content-Length": "-", "Transfer-Encoding": "chunked" } }, { route: "POST /datos", form: "", headers: { "Content-Length": "1000001" } }, { route: "POST /datos", form: "a", headers: { "Content-Length": "1x" }, broken: true },
  { route: "POST /ver/1", form: "", headers: { "Sec-Fetch-Site": "cross-site" } }, { route: "POST /ver/1", form: "", headers: { "Sec-Fetch-Site": "same-origin" } }, { route: "POST /ver/1", form: "", headers: { Origin: "null" } },
  ...["GET /nada", "DELETE /ver/1", "GET /error", "HEAD /nada"].flatMap(route => [{ route, headers: { Accept: "application/json, text/plain, */*" } }, { route, headers: { Accept: "text/html,application/json" } }]),
  { route: "POST /nada", form: "{}", headers: { "Content-Type": "Application/json" } }, { route: "POST /datos", form: "", headers: { "Content-Length": "1000001", "Content-Type": "application/json" } },
  { route: "GET /cookie", headers: { Host: "mi-web.com" } }, { route: "DELETE /ver/1" }, { route: "OPTIONS /ver/1" }, { route: "HEAD /ver/1" }
]);

await compareServer(started(true), [
  { route: "GET /" }, { route: "GET /estilos.css" }, { route: "POST /anotar", form: "nombre=+Ana+%26+Leo+" }, { route: "POST /anotar", form: "nombre=++" }, { route: "POST /anotar", form: "" }, { route: "GET /" }, { route: "GET /nombres.json" }, { route: "GET /principal.nova" }
]);

const version = '"10-1766450000789"';
// En Windows, crear enlaces pide permisos especiales.
const links: Record<string, string> = process.platform === "win32" ? {} : { "publico/afuera.txt": "fuera.txt", "publico/adentro.css": "publico/estilos.css", "publico/secreto.txt": "publico/.secreto", "publico/arriba": "." };
await compareServer({ ...fromDisk("./programas/web/publico.nova"), links, disk: { ...publicFiles, "publico/404.html": "acá no hay nada", "publico/grande.bin": Buffer.alloc(30_000_000, "eterNova\n") } }, [
  ...["/afuera.txt", "/adentro.css", "/secreto.txt", "/arriba/fuera.txt", "/arriba/publico/estilos.css"].map(path => ({ route: `GET ${path}` })),
  ...[...publicPaths.map(([path]) => path), ...hiddenPaths, "/sub", "/sub?a=1&b=%C3%B1", "/100%25%20ya%23", "/contacto", "/grande.bin",
    "/archivo", "/archivo?n=d%C3%ADa+%221%22+(it's)*.txt", "/archivo?a=no.txt", "/archivo?a=publico", "/archivo?a=publico/../fuera.txt", "/archivo?a=fuera.txt/x", "/archivo?a=a%00b", "/como/404", "/como/204", "/como/200?a=no"].map(path => ({ route: `GET ${path}` })),
  { route: "HEAD /estilos.css" }, { route: "HEAD /grande.bin" }, { route: "POST /estilos.css" }, { route: "POST /contacto/" }, { route: "DELETE /contacto/" },
  ...ranges.map(([range]) => ({ route: "GET /video.mp4", headers: { Range: range } })),
  ...[version, `W/${version}`, '"x"', "*"].flatMap(v => [{ route: "GET /video.mp4", headers: { "If-None-Match": v } }, { route: "GET /video.mp4", headers: { "If-Range": v, Range: "bytes=2-3" } }]),
  { route: "GET /nada.txt", headers: { Range: "bytes=0-" } }, { route: "GET /grande.bin", headers: { Range: "bytes=29999990-" } }, { route: "GET /como/404", headers: { Range: "bytes=0-0", "If-None-Match": "*" } }
]);

const multipart = (body: string | Uint8Array, more: Partial<Step> = {}): Step => ({ route: "POST /", headers: { "Content-Type": "multipart/form-data; boundary=X" }, body, ...more });
const upload = (route: string, form: Record<string, string>): Step => { const { headers, body } = payload({ form }); return { route, headers, body }; };
const photo = (content: Uint8Array) => Buffer.concat([Buffer.from('--X\r\nContent-Disposition: form-data; name="foto"; filename="a.bin"\r\n\r\n'), content, Buffer.from("\r\n--X--\r\n")]);
const manyFiles = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${i}`, "<a.txt>x"]));
const leftovers = (temporary: string) => readdirSync(temporary).filter(name => name.startsWith("eternova-")).length;
await compareServer(fromDisk("./programas/web/subir.nova"), [
  upload("POST /", { nota: "hola ñ", foto: "<gato.txt>miau", otra: "<b.txt>", nada: "<>" }), upload("POST /", manyFiles(20)), upload("POST /", manyFiles(21)), upload("POST /guardar", { foto: "<a.txt>x", destino: "no-hay/a.txt" }), upload("POST /guardar", { nota: "x" }), upload("POST /error", { foto: "<a.txt>x" }),
  multipart(photo(Uint8Array.from({ length: 256 }, (_, i) => i)), { route: "POST /guardar" }), multipart(photo(Buffer.alloc(19_999_000, "eterNova\r\n--")), { route: "POST /guardar" }), multipart("--X--\r\n"), multipart("x"), multipart(""),
  multipart("x", { headers: { "Content-Type": "multipart/form-data" } }), multipart(photo(Buffer.from("x")), { headers: { "Content-Type": "multipart/form-data; boundary=X", Origin: "http://malo.com" } }),
  { route: "POST /", form: "", headers: { "Content-Length": "1000001" } }, multipart("", { headers: { "Content-Type": "multipart/form-data; boundary=X", "Content-Length": "20000001" } }), multipart("", { route: "GET /" })
], async (port, temporary) => {
  const pause = (ms: number) => new Promise(done => setTimeout(done, ms));
  const open = (size: number, sent: string | Uint8Array) => {
    const socket = connect(port, "127.0.0.1", () => { socket.write(`POST / HTTP/1.1\r\nHost: a\r\nConnection: close\r\nContent-Type: multipart/form-data; boundary=X\r\nContent-Length: ${size}\r\n\r\n`); socket.write(sent); });
    const reply = new Promise<string>(done => { let text = ""; socket.on("data", d => { text += d; }).on("error", e => done(String(e))).on("close", () => done(`${text.slice(9, 12)} ${/<h1>(.*)<\/h1>/.exec(text)?.[1] ?? text.split("\r\n\r\n")[1]}`)); });
    return { socket, reply };
  };
  const body = photo(Buffer.from("miau"));
  const half = open(body.length, body.subarray(0, body.length - 20)); // corta antes de terminar
  await pause(200);
  half.socket.destroy();
  const big = await open(21_000_000, Buffer.alloc(21_000_000)).reply; // la explicación llega aunque siga mandando
  const waiting = Array.from({ length: 10 }, () => open(20_000_000, "--X"));
  await pause(300);
  const full = await open(body.length, body).reply;
  for (const { socket } of waiting) socket.destroy();
  await pause(300);
  return [big, full, await open(body.length, body).reply, `quedan ${leftovers(temporary)}`].join("; ");
}, "413 El envío es demasiado grande; 503 Hay demasiados envíos a la vez: probá de nuevo en un rato; 200 {}||foto a.bin application/octet-stream 4; quedan 0");

const form = (route: string, form: string): Step => ({ route: `POST ${route}`, form, headers: own });
const folderOf = (path: string) => Object.fromEntries(readdirSync(here(path)).map(name => [name, new Uint8Array(readFileSync(here(`${path}/${name}`)))]));
await compareServer({ ...fromDisk("../examples/tareas/principal.nova"), disk: Object.fromEntries(Object.entries(folderOf("../examples/tareas/publico")).map(([name, content]) => [`publico/${name}`, content])) }, [
  { route: "GET /" }, { route: "GET /estilos.css" }, { route: "GET /almanaque.woff2" }, { route: "GET /nada" }, form("/tareas", "titulo=a"), form("/crear-cuenta", account), { route: "GET /" },
  upload("POST /tareas", { titulo: " Pagar la luz ", vence: "2020-01-31", adjunto: "<factura ñ.pdf>miau" }), form("/tareas", "titulo=%3Cb%3Eya%3C%2Fb%3E"), form("/tareas", "titulo=++&vence=hoy"), { route: "GET /" }, { route: "GET /tareas/1/adjunto" }, { route: "GET /tareas/2/adjunto" },
  form("/tareas/1/estado", "estado=en_curso"), { route: "GET /" }, form("/tareas/1/estado", "estado=hecha"), form("/tareas/1/estado", "estado=x"), form("/tareas/9/estado", "estado=hecha"), form("/tareas/uno/borrar", ""), { route: "GET /" },
  form("/tareas/1/borrar", ""), { route: "GET /tareas/1/adjunto" }, { route: "GET /" }, form("/salir", "")
]);

const token = { Authorization: "Bearer una clave con veinte letras" };
const change = (route: string, body: string, headers: Record<string, string> = { ...token, "Content-Type": "application/json" }): Step => ({ route, headers, body: Buffer.from(body) });
await compareServer({ ...fromDisk("../examples/api/principal.nova"), disk: { ".env": "CLAVE_API='una clave con veinte letras'\n" } }, [
  { route: "GET /productos" }, change("POST /productos", '{"nombre":" Máte \\"grande\\" ","precio":150050}'), change("POST /productos", '{"nombre":"Té","precio":1,"stock":3}'), change("POST /productos", '{"nombre":"Té"}'), change("POST /productos", '{"nombre":""'), change("POST /productos", '{"nombre":"a","precio":-1}'), change("POST /productos", '{"nombre":"a","precio":1}', {}),
  { route: "GET /productos?buscar=MATE" }, { route: "GET /productos/2" }, { route: "GET /productos/x" }, change("PATCH /productos/2", '{"precio":900,"nombre":null}'), change("PATCH /productos/2", '{"precio":"caro"}'), change("PATCH /productos/9", "{}"), change("DELETE /productos/1", ""), change("DELETE /productos/1", ""), { route: "GET /productos", headers: { Origin: "http://localhost:5173" } }
]);

await compareServer(fromDisk("./programas/web/permitir.nova"), ["http://localhost:5173", "https://mi-front.com", "http://localhost:5174", "null", undefined].flatMap(origin => {
  const headers: Record<string, string> = origin ? { Origin: origin, "Sec-Fetch-Site": "cross-site" } : {};
  return [
    { route: "GET /p/1", headers }, { route: "HEAD /p/1", headers }, { route: "PUT /p/1", form: "a", headers }, { route: "GET /nada", headers }, { route: "GET /error", headers }, { route: "DELETE /p/1", headers },
    { route: "OPTIONS /p/1", headers: { ...headers, "Access-Control-Request-Method": "PUT" } }, { route: "OPTIONS /nada", headers },
    { route: "PUT /p/1", form: "", headers: { ...headers, "Content-Length": "1000001" } }, { route: "PUT /p/1", form: "x", headers: { ...headers, "Content-Type": "multipart/form-data" } }
  ];
}));

const weather = (minutes: number) => ({ "clima.json": JSON.stringify({ "san martin": { cuándo: Math.floor(Date.now() / 1000) - minutes * 60, lugar: { nombre: "San Martín, Mendoza, Argentina", latitud: -33.08103, longitud: -68.46814 }, pronóstico: { código: 1, temperatura: -0.4, desfase: -10800, días: [{ fecha: { año: 2026, mes: 12, día: 27 }, código: 95, mínima: -3.5, máxima: 2.5, lluvia: 0 }, { fecha: { año: 2099, mes: 2, día: 28 }, código: null, mínima: null, máxima: 30, lluvia: null }] } } }) });
await compareRuns(fromDisk("../examples/clima/clima.nova"), [{ args: [] }, { args: ["Córdoba, España"] }, { args: ["San", "MARTÍN "], disk: weather(10) }, { args: ["san martin"], disk: weather(60) }, { args: ["san martin"], disk: { "clima.json": "[]" } }]);
const papers = { "uno.txt": "Una acción\r\n\totra ACCION", "sub/á/dos.txt": `${"relleno, ".repeat(60)}accion${" y más".repeat(60)}\n`, "sub/foto.bin": Uint8Array.from({ length: 300 }, (_, i) => i), ".git/x": "acción", "sub/node_modules/x": "acción", "vacío": "" };
await compareRuns(fromDisk("../examples/buscar/buscar.nova"), [[], ["."], [".", "acción"], [".", "ÁCCION", "--sin-tildes"], ["sub/", "accion"], ["sub/á/dos.txt", "accion"], ["arriba", "acción"], ["nada", "x"], [".", "x", "y"], [".", "--x"], [".", "--", "--x"]].map(args => ({ args, disk: papers })), process.platform === "win32" ? {} : { arriba: ".", "sub/arriba": ".", "sub/otro": "uno.txt" });

// Las partidas salen distintas cada vez: acá va lo que no depende del azar.
const quiz = { "preguntas.json": '[{"nivel":"difícil","pregunta":"¿Dos y dos?","correcta":"4","otras":["4 "]},{"nivel":"facil","pregunta":"","correcta":"","otras":[]}]' };
const table = { "preguntas.json": '[{"nivel":"medio","pregunta":"¿Dos y dos?","correcta":"4","otras":["5"]}]', "mejores.json": JSON.stringify([["Ñandú 🙂", 1500], ["Ana", 7]].map(([nombre, puntos]) => ({ nombre, puntos, fecha: "27/12/2026" }))) };
await compareRuns(fromDisk("../examples/preguntas/juego.nova"), [{ args: [] }, { args: [], disk: quiz }, { args: [], disk: { "preguntas.json": quiz["preguntas.json"].replace("facil", "fácil") } }, { args: [], disk: { "preguntas.json": "[]" } }, { args: [], disk: table, input: "1\n3\nocho\n8\n5\n6\n" }, { args: [], disk: table, input: "5\n" }]);

const lan = Object.values(networkInterfaces()).flat().find(i => i && !i.internal && i.family === "IPv4")?.address;
await compareServer(fromDisk("./programas/web/red.nova"), ["127.0.0.1", ...(lan ? [lan] : [])].flatMap(by => ["/ip", "/cookie"].flatMap(path => [
  {}, { Host: `${by}:3000` }, { Host: "mi-web.com", "X-Forwarded-For": "1.1.1.1, 9.9.9.9" }, { Host: "mi-web.com", "X-Forwarded-Proto": "http" }, { Host: "[::1]", "X-Forwarded-Proto": "https", "X-Forwarded-For": "" }
].map(headers => ({ route: `GET ${path}`, headers: headers as Record<string, string>, by })))));

/** Programas que no llegan a escuchar: tienen que terminar con el mismo error. */
async function compareStart(listen: string): Promise<void> {
  const source = `atender "GET /":\n  devolver html ""\nescuchar ${listen}`;
  const program = await compile({ name: listen, source, answers: [] }, "inicio", 0);
  if (!program) return;
  writeFileSync(join(folder, "p.nova"), source);
  const [a, b] = await Promise.all([run(process.execPath, ["--import", import.meta.resolve("tsx"), here("../src/cli.ts"), "p.nova"]), run(program, [])]);
  if (a.status !== 1 || a.err + a.out !== b.err + b.out || a.status !== b.status) differ(`escuchar ${listen}`, "", `${a.status} ${a.out}${a.err}`, `${b.status} ${b.out}${b.err}`);
}
await compareWaiting();
await compareInternet();
const taken = createServer().listen(0, "127.0.0.1");
await new Promise(done => taken.once("listening", done));
for (const listen of [String((taken.address() as AddressInfo).port), "0", "70000", ...["hola", "", "1.2.3", "256.1.1.1", "01.2.3.4", "::g", "[::1]", "9.9.9.9", "2001:db8::1"].map(a => `3000 en ${JSON.stringify(a)}`)]) await compareStart(listen);
taken.close();

/** El separador de formularios está escrito dos veces: tienen que dar lo mismo con cualquier cosa. */
async function compareForms(): Promise<void> {
  let state = 20261223;
  const below = (n: number) => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state % n; };
  const pick = (all: string[]) => all[below(all.length)];
  const pieces = ["\r\n", "\r\n\r\n", "--X", "\r\n--X\r\n", "\r\n--X--", "--", "-", "\r", "\n", " ", "\t", "a", "ñ", ";", ":", "=", '"', '\\"', "\\", "/", ".", "..", "%22", "%0d", "%0A", "%", "'", "*", "\u00a0", "\ufeff", "\u0085", "name", "filename", "filename*=utf-8''a%C3%B1", 'Content-Disposition: form-data; name="a"', "; filename=", "Content-Type: b/c", "form-data"];
  const some = (n: number) => Array.from({ length: below(n) }, () => pick(pieces)).join("");
  const part = () => `--X\r\nContent-Disposition: form-data; name="${some(3)}"${pick(["", `; filename="${some(5)}"`, `; filename=${some(4)}`, `; filename*=${some(5)}`, some(4)])}\r\n${pick(["", "Content-Type: a/b\r\n", `${some(4)}\r\n`])}\r\n${some(6)}\r\n`;
  const inputs = Array.from({ length: 20_000 }, (_, i) => {
    let body = i % 5 ? `${part()}${pick(["", part()])}--X--` : some(30);
    if (i % 3 === 0) { const at = below(body.length + 1); body = body.slice(0, at) + pick(pieces) + body.slice(at + below(4)); }
    return [Buffer.from(i % 4 ? "multipart/form-data; boundary=X" : `multipart/form-data;${some(3)}boundary=${some(2)}X${some(2)}`, "latin1"), Buffer.from(body)];
  });
  const text = (all: string[]) => all.join("\x1f").replace(/\n/g, "\\n").replace(/\r/g, "\\r");
  const wanted = inputs.map(([type, body]) => {
    const boundary = boundaryOf(type.toString("latin1"));
    const parts = boundary === undefined ? undefined : parseForm(body, boundary);
    return parts ? parts.map(p => text([p.field, p.file?.name ?? "-", p.file?.type ?? "-", Buffer.from(p.content).toString("hex")])).join("\x1e") : "nada";
  });
  const rust = buildNative('atender "GET /":\n  devolver html ""\nescuchar 3000', "p.nova").rust!.replace("fn main() {", "fn server() {") + String.raw`
fn main() {
    let all = std::fs::read(std::env::args().nth(1).unwrap()).unwrap();
    let mut at = 0;
    let mut next = || { let n = u32::from_be_bytes(all[at..at + 4].try_into().unwrap()) as usize; at += 4 + n; &all[at - n..at] };
    for _ in 0..${inputs.length} {
        let (kind, body) = (next().iter().map(|b| *b as char).collect::<String>(), next());
        let shown = boundary_of(&kind).and_then(|b| parse_form(body, &b)).map(|parts| parts.iter().map(|p| {
            let (name, kind) = p.file.clone().unwrap_or(("-".into(), "-".into()));
            let hex: String = body[p.from..p.to].iter().map(|b| format!("{:02x}", b)).collect();
            [p.field.clone(), name, kind, hex].join("\x1f").replace('\n', "\\n").replace('\r', "\\r")
        }).collect::<Vec<_>>().join("\x1e"));
        println!("{}", shown.unwrap_or("nada".into()));
    }
}`;
  writeFileSync(join(folder, "f.rs"), rust);
  writeFileSync(join(folder, "f.bin"), Buffer.concat(inputs.flat().flatMap(b => { const size = Buffer.alloc(4); size.writeUInt32BE(b.length); return [size, b]; })));
  const { status, err } = await run("rustc", ["--edition", "2021", "-C", "opt-level=1", "-o", join(folder, "f.exe"), join(folder, "f.rs")]);
  const got = status === 0 ? (await run(join(folder, "f.exe"), [join(folder, "f.bin")])).out.split("\n") : [err.slice(0, 3000)];
  checked++;
  const i = wanted.findIndex((w, n) => w !== got[n]);
  if (i >= 0) differ(`formularios al azar, el ${i}`, JSON.stringify(inputs[i].map(String)), wanted[i], got[i] ?? got[0]);
  else console.log(`${wanted.length} formularios al azar iguales, ${wanted.filter(w => w !== "nada").length} bien hechos`);
}
await compareForms();

/** Una función que cada motor tiene escrita por su lado: con entradas inventadas al azar, tienen que dar lo mismo. "theirs" es Rust, y recibe los bytes en "input". */
async function compareFunction(title: string, pieces: (string | number[])[], mine: (input: Buffer) => string | undefined, theirs: string): Promise<void> {
  let state = 20261227;
  const below = (n: number) => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state % n; };
  const all = pieces.map(p => Buffer.from(p as string));
  const inputs = Array.from({ length: 20_000 }, () => Buffer.concat(Array.from({ length: 1 + below(5) }, () => all[below(all.length)])));
  const rust = buildNative('usar leer_archivo de "archivos"\nmostrar leer_archivo("a") si falla ""', "p.nova").rust!.replace("fn main() {", "fn before() {") + String.raw`
fn main() {
    for line in std::fs::read_to_string(std::env::args().nth(1).unwrap()).unwrap().lines() {
        let input: Vec<u8> = (0..line.len() / 2).map(|i| u8::from_str_radix(&line[i * 2..i * 2 + 2], 16).unwrap()).collect();
        let shown: Option<String> = ${theirs};
        println!("{:?}", shown.map(|t| t.chars().map(|c| c as u32).collect::<Vec<_>>()).unwrap_or(vec![0]));
    }
}`;
  writeFileSync(join(folder, "x.rs"), rust);
  writeFileSync(join(folder, "x.txt"), inputs.map(n => n.toString("hex")).join("\n"));
  const { status, err } = await run("rustc", ["--edition", "2021", "-C", "opt-level=1", "-o", join(folder, "x.exe"), join(folder, "x.rs")]);
  const got = status === 0 ? (await run(join(folder, "x.exe"), [join(folder, "x.txt")])).out.split("\n") : [err.slice(0, 3000)];
  checked++;
  const wanted = inputs.map(mine);
  const i = wanted.findIndex((w, n) => `[${w === undefined ? 0 : [...w].map(c => c.codePointAt(0)).join(", ")}]` !== got[n]);
  if (i >= 0) differ(`${title}, el ${i}`, inputs[i].toString("latin1"), String(wanted[i]), got[i] ?? got[0]);
  else console.log(`${title}: ${inputs.length} al azar iguales; ${wanted.filter(w => w === undefined).length} sin respuesta`);
}
await compareFunction("nombres para Windows", ["a", "a", "ñ", "🙂", ".", "..", " ", ":", "\\", "/", "/", "\\\\?\\", "//./", "C:", "z:/", "con", "CON", "nul", "aux", "com1", "com0", "LPT9", "?", '"', "|", "*", "<", "\n", "\t", "\0", "x".repeat(130)],
  input => refused(input.toString()), "refused(std::str::from_utf8(&input).unwrap())");
await compareFunction("textos de cualquier programa", ["a", "hola\r\n", "ñ", "🙂", "\uFEFF", [0xFF, 0xFE], [0xFE, 0xFF], [0xFF], [0xF1], [0x80], [0x93, 0x94], [0x81], [0xD8, 0x3D], [0x3D, 0xD8], [0, 65], [65, 0], [0], [9], [12], [26], [127], [0xC3], [0xA0]], textOf, "text_of(input)");

await compareExit();

const queue = cases.map((c, i) => () => compare(c, i));
await Promise.all(Array.from({ length: availableParallelism() }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) await job();
}));
rmSync(folder, { recursive: true });
console.log(`${checked} comparaciones, ${failed} con diferencias`);
process.exit(failed ? 1 : 0);
