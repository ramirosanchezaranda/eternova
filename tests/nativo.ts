/**
 * Compila cada programa a nativo y comprueba que muestre exactamente lo mismo que en JavaScript,
 * errores incluidos. Con los que atienden rutas, les hace los mismos pedidos a los dos.
 * Necesita Rust. Usa los ejemplos, el manual, las explicaciones y tests/programas.
 *   npm run test:nativo                 todos
 *   npm run test:nativo -- lista.json   además, [{ source, answers }] de un archivo
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer, connect, type AddressInfo } from "node:net";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXPLANATIONS } from "../src/explain.js";
import { build, buildNative, NovaError, render, type ReadFile } from "../src/index.js";
import { nodeHost } from "../src/node.js";
import { examples, from, inFolder, writeAll } from "./ayuda.js";
import { hiddenPaths, libraryErrors, publicFiles, publicPaths, ranges } from "./casos.js";

interface Case { name: string; source: string; answers: string[]; file?: string; read?: ReadFile; /** Archivos que ya están en la carpeta donde se inicia. */ disk?: Record<string, string | Uint8Array> }
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const read: ReadFile = path => readFileSync(path, "utf8");
const fromDisk = (path: string): Case => ({ name: path, file: here(path), source: read(here(path))!, answers: ["2", "Ana", "30", "Leo", "12"], read });

const cases: Case[] = [fromDisk("./programas/archivos/principal.nova")];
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
const run = (command: string, args: string[], input = "", cwd = folder) => new Promise<{ status: number | null; out: string; err: string }>(done => {
  const child = spawn(command, args, { cwd });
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
  if (/^escuchar/m.test(c.source)) return;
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

// ---------- programas que atienden rutas ----------

const freePort = () => new Promise<number>(done => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address() as AddressInfo;
    server.close(() => done(port));
  });
});

/** Manda bytes y devuelve la respuesta entera, sin lo que cambia de una vez a otra. */
const send = (port: number, request: string) => new Promise<string>((done, fail) => {
  let reply = "";
  const socket = connect(port, "127.0.0.1", () => socket.write(request));
  socket.setEncoding("utf8").on("data", d => { reply += d; }).on("error", fail).on("close", () => {
    const [head, ...body] = reply.split("\r\n\r\n");
    const [status, ...headers] = head.split("\r\n");
    done([status.slice(0, 12), ...headers.filter(h => !/^(date|connection|keep-alive):/i.test(h)).sort(), "", ...body].join("\n").replace(/sesion=[\w-]{43}/g, "sesion=<código>"));
  });
});

/** "broken": pedidos mal hechos, que Node rechaza con una página propia. Alcanza con que el estado sea el mismo. */
interface Step { route: string; headers?: Record<string, string>; form?: string; version?: string; broken?: boolean }
async function compareServer(c: Case, steps: Step[]): Promise<void> {
  const [mine, theirs] = [await freePort(), await freePort()];
  const on = (port: number) => ({ ...c, source: c.source.replace(/^escuchar 3000/m, `escuchar ${port}`) });
  const program = await compile(on(theirs), "servidor", 1);
  if (!program) return;
  const [mineAt, theirsAt] = [0, 1].map(() => {
    const cwd = mkdtempSync(join(folder, "d"));
    writeAll(cwd, c.disk ?? {});
    for (const name of Object.keys(c.disk ?? {})) utimesSync(join(cwd, name), 1_766_450_000.789, 1_766_450_000.789); // la versión de un archivo sale de su fecha
    return cwd;
  });
  const cli = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), "-e", `
    import { build, render } from ${JSON.stringify(new URL("../src/index.ts", import.meta.url).href)};
    import { nodeHost } from ${JSON.stringify(new URL("../src/node.ts", import.meta.url).href)};
    import { readFileSync } from "node:fs";
    const { program, sources } = build(${JSON.stringify(on(mine).source)}, ${JSON.stringify(c.file)}, p => readFileSync(p, "utf8"));
    program.run(nodeHost(d => console.error("\\n" + render(d, sources) + "\\nMás detalle: eternova explicar " + d.code)));`, "--input-type=module"], { cwd: mineAt });
  const native = spawn(program, [], { cwd: theirsAt });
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
    for (const { route, headers = {}, form, version = "HTTP/1.1", broken } of steps) {
      const replies = await Promise.all([mine, theirs].map((port, side) => {
        const all: Record<string, string> = { Host: "localhost:3000", Connection: "close", ...(cookies[side] && { Cookie: cookies[side] }), ...(form !== undefined && { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": String(Buffer.byteLength(form)) }), ...headers };
        const lines = Object.entries(all).filter(([, v]) => v !== "-").map(([k, v]) => `${k}: ${v}\r\n`).join("");
        return send(port, `${route} ${version}\r\n${lines}\r\n${form ?? ""}`).then(reply => broken ? reply.split("\n")[0] : reply);
      }));
      checked++;
      if (replies[0] !== replies[1]) differ(`${c.name}: ${route}`, JSON.stringify({ headers, form }), replies[0], replies[1]);
      // Cada servidor inventa sus códigos de sesión: se guarda el de cada uno.
      if (/Set-Cookie: sesion=/.test(replies[0])) {
        for (const [side, port] of [mine, theirs].entries()) cookies[side] = await sessionOf(port, steps);
      }
    }
    const clean = (text: string) => text.replace(/localhost:\d+/, "localhost").replace(/escuchar \d+/g, "escuchar");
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
  { route: "GET /cookie", headers: { Host: "mi-web.com" } }, { route: "DELETE /ver/1" }, { route: "OPTIONS /ver/1" }, { route: "HEAD /ver/1" }
]);

const version = '"10-1766450000789"';
await compareServer({ ...fromDisk("./programas/web/publico.nova"), disk: { ...publicFiles, "publico/grande.bin": Buffer.alloc(30_000_000, "eterNova\n") } }, [
  ...[...publicPaths.map(([path]) => path), ...hiddenPaths, "/sub", "/sub?a=1&b=%C3%B1", "/100%25%20ya%23", "/contacto", "/grande.bin",
    "/archivo", "/archivo?n=d%C3%ADa+%221%22+(it's)*.txt", "/archivo?a=no.txt", "/archivo?a=publico", "/archivo?a=publico/../fuera.txt", "/archivo?a=fuera.txt/x", "/archivo?a=a%00b", "/como/404", "/como/204", "/como/200?a=no"].map(path => ({ route: `GET ${path}` })),
  { route: "HEAD /estilos.css" }, { route: "HEAD /grande.bin" }, { route: "POST /estilos.css" }, { route: "POST /contacto/" }, { route: "DELETE /contacto/" },
  ...ranges.map(([range]) => ({ route: "GET /video.mp4", headers: { Range: range } })),
  ...[version, `W/${version}`, '"x"', "*"].flatMap(v => [{ route: "GET /video.mp4", headers: { "If-None-Match": v } }, { route: "GET /video.mp4", headers: { "If-Range": v, Range: "bytes=2-3" } }]),
  { route: "GET /nada.txt", headers: { Range: "bytes=0-" } }, { route: "GET /grande.bin", headers: { Range: "bytes=29999990-" } }, { route: "GET /como/404", headers: { Range: "bytes=0-0", "If-None-Match": "*" } }
]);

await compareExit();

const queue = cases.map((c, i) => () => compare(c, i));
await Promise.all(Array.from({ length: availableParallelism() }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) await job();
}));
rmSync(folder, { recursive: true });
console.log(`${checked} comparaciones, ${failed} con diferencias`);
process.exit(failed ? 1 : 0);
