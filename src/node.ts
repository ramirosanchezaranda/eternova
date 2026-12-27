import { scryptSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import { appendFileSync, closeSync, createReadStream, existsSync, fsyncSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { pipeline } from "node:stream";
import { isatty } from "node:tty";
import { Worker } from "node:worker_threads";
import type { Diagnostic } from "./diagnostics.js";
import { textOf } from "./runtime/encoding.js";
import { isMultipart } from "./runtime/forms.js";
import { FileProblem, toText, type Files, type Host, type Reply, type Server } from "./runtime/runtime.js";

const MAX_BODY = 1_000_000;
/** Un formulario con archivos, y todos los que están llegando a la vez. */
const [MAX_FORM, MAX_ARRIVING] = [20_000_000, 200_000_000];

/** Lo que el lenguaje necesita de Node: pantalla, teclado, red y cifrado. */
export function nodeHost(report: (problem: Diagnostic) => void, print: (line: string) => void = console.log): Host {
  return {
    report,
    print,
    files,
    env: name => process.env[name],
    wait: pause,
    curl(config) {
      const { status, stdout, error } = spawnSync("curl", ["-q", "--config", "-"], { input: config, maxBuffer: 32_000_000 });
      if ((error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") return { problem: "sin curl" };
      // La marca del principio del contenido no es parte de lo que dice.
      return status === 0 ? { out: (textOf(stdout) ?? toText(stdout)).replace("\r\n\r\n\uFEFF", "\r\n\r\n") } : { problem: String(status) };
    },
    ask(question) {
      process.stdout.write(`${question} `);
      return readLine();
    },
    temporary(contents) {
      const folder = mkdtempSync(join(tmpdir(), "eternova-"));
      const discard = () => rmSync(folder, { recursive: true, force: true });
      try {
        return { discard, paths: contents.map((content, i) => { const path = join(folder, String(i)); writeFileSync(path, content); return path; }) };
      } catch (error) {
        discard();
        throw error;
      }
    },
    scrypt: (password, salt, length, { N, r, p }) => scryptSync(password, salt, length, { N, r, p, maxmem: 256 * N * r }),
    serve: server => serve(server, report, print)
  };
}

/** Detiene el programa. No hay otra forma de esperar sin "await". */
function pause(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Pone un archivo en el lugar de otro. En Windows, un antivirus puede tener tomado el viejo un instante: se reintenta. */
export function replaceFile(from: string, to: string, rename: (from: string, to: string) => void = renameSync): void {
  for (let tries = 1; ; tries++) {
    try {
      rename(from, to);
      return;
    } catch (error) {
      if (tries === 10 || !["EPERM", "EACCES", "EBUSY"].includes((error as NodeJS.ErrnoException).code!)) throw error;
      pause(20);
    }
  }
}

/** Por qué Windows no acepta un nombre de archivo o de carpeta. Nada, si lo acepta. */
export function refused(path: string): string | undefined {
  for (const name of path.replace(/^[\\/]{2}[?.][\\/]/, "").replace(/^[a-z]:/i, "").split(/[\\/]/)) {
    if (name.includes("\n")) return '"\\n" es un salto de línea: separá las carpetas con "/"'; // "D:\notas"
    const wrong = name.match(/[\x00-\x1F<>:"|?*]/)?.[0];
    if (wrong) return wrong < " " ? "no puede llevar signos invisibles" : `no puede llevar ${JSON.stringify(wrong)}`;
    if (/[. ]$/.test(name) && name !== "." && name !== "..") return "no puede terminar en punto ni en espacio";
    const base = name.split(".")[0].trimEnd();
    if (/^(con|prn|aux|nul|(com|lpt)[1-9])$/i.test(base)) return `"${base}" es un nombre reservado`;
    if (name.length > 255) return "es demasiado largo";
  }
  return undefined;
}

/** Hace algo con un archivo y traduce los problemas del sistema. */
function attempt<T>(path: string, work: () => T, folder = false): T {
  const why = process.platform === "win32" ? refused(path) : undefined;
  if (why) throw new FileProblem("nombre", path, why);
  try {
    const isFolder = fileWithBar(path) ? undefined : statSync(path, { throwIfNoEntry: false })?.isDirectory();
    if (isFolder === !folder) throw new FileProblem(isFolder ? "carpeta" : "no es carpeta", path);
    // En Windows, Node no mira la barra del final: "nuevo/" sería "nuevo".
    if (!folder && process.platform === "win32" && /[\\/]$/.test(path)) throw new FileProblem("no existe", path);
    return work();
  } catch (error) {
    if (error instanceof FileProblem) throw error;
    const { code } = error as NodeJS.ErrnoException;
    // ENOTDIR: algo del camino es un archivo. EISDIR: "nuevo/" no existe, y termina en barra.
    throw new FileProblem(["ENOENT", "ENOTDIR", "EISDIR"].includes(code!) ? "no existe" : code === "EACCES" || code === "EPERM" ? "sin permiso" : code === "ENOTEMPTY" ? "no está vacía" : "otro", path);
  }
}

/** Crea una carpeta y las de arriba. No usa "recursive": en Windows, Node no termina nunca si el sistema no acepta el nombre. */
export function makeFolders(path: string): void {
  path = path.replace(process.platform === "win32" ? /(?<=[^\\/])[\\/]+$/ : /(?<=[^/])\/+$/, "");
  if (existsSync(path)) {
    if (files.isFolder(path)) return;
    throw new FileProblem("no es carpeta", path);
  }
  const parent = dirname(path);
  if (parent !== path) makeFolders(parent);
  try {
    mkdirSync(path);
  } catch (error) {
    if (!files.isFolder(path)) throw error; // si está, otro programa la creó justo antes
  }
}

/** Escribe al lado y después reemplaza: si algo sale mal, el archivo queda como estaba. */
function rewrite(path: string, fill: (file: number) => void): void {
  const draft = `${path}.nuevo`;
  try {
    const file = openSync(draft, "w");
    try {
      fill(file);
      fsyncSync(file);
    } finally {
      closeSync(file);
    }
    replaceFile(draft, path);
  } catch (error) {
    rmSync(draft, { force: true });
    throw error;
  }
}

/** "notas.txt/" no es un archivo, aunque en Windows Node lo encuentre. */
const fileWithBar = (path: string): boolean => process.platform === "win32" && /[\\/]$/.test(path) && !files.isFolder(path);

const files: Files = {
  read: path => attempt(path, () => {
    const text = textOf(readFileSync(path));
    if (text === undefined) throw new FileProblem("no es texto", path);
    return text;
  }),
  write: (path, text) => attempt(path, () => rewrite(path, file => writeFileSync(file, text))),
  append: (path, text) => attempt(path, () => appendFileSync(path, text)),
  copy(from, to) {
    let source: number | undefined = attempt(from, () => openSync(from, "r"));
    const close = () => {
      if (source !== undefined) closeSync(source);
      source = undefined;
    };
    try {
      const chunk = Buffer.alloc(1 << 16);
      attempt(to, () => rewrite(to, file => {
        for (let count; (count = readSync(source!, chunk)) > 0;) writeFileSync(file, chunk.subarray(0, count));
        close(); // si es el mismo archivo, Windows no deja reemplazarlo mientras está abierto
      }));
    } finally {
      close();
    }
  },
  move(from, to) {
    attempt(from, () => statSync(from));
    attempt(to, () => {
      try {
        replaceFile(from, to);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
        files.copy(from, to); // están en discos distintos
        rmSync(from);
      }
    });
  },
  remove: path => attempt(path, () => rmSync(path)),
  exists: path => existsSync(path) && !fileWithBar(path),
  list: path => attempt(path, () => readdirSync(path), true),
  makeFolder: path => attempt(path, () => makeFolders(path), true),
  removeFolder: path => attempt(path, () => rmdirSync(path), true),
  isFolder: path => orElse(() => statSync(path).isDirectory(), false),
  isFile: path => orElse(() => statSync(path).isFile(), false) && !fileWithBar(path),
  isLink: path => orElse(() => lstatSync(path).isSymbolicLink(), false),
  // La versión "native" también cambia los nombres cortos de Windows: "GIT~1" es ".git".
  real: path => orElse(() => realpathSync.native(path).split(sep).join("/").replace(/\/$/, ""), undefined),
  mark: path => attempt(path, () => {
    const info = statSync(path);
    if (!info.isFile()) throw new FileProblem("otro", path); // un dispositivo dejaría el programa esperando
    closeSync(openSync(path, "r"));
    return `${info.size}-${Math.max(0, Math.floor(info.mtimeMs))}`;
  })
};

function orElse<T>(work: () => T, fallback: T): T {
  try {
    return work();
  } catch {
    return fallback;
  }
}

/**
 * En la consola de Windows, "readSync" recibe las letras en una codificación vieja: "ñ" llega rota.
 * Node las lee bien solo como un flujo, que necesita seguir andando. Lo hace otro hilo, y este espera.
 */
const CONSOLE_READER = `
const { workerData: { state, bytes } } = require("node:worker_threads");
let size = 0;
const end = result => {
  Atomics.store(state, 1, size);
  Atomics.store(state, 0, result);
  Atomics.notify(state, 0);
};
try {
  const input = new (require("node:tty").ReadStream)(0);
  const stop = result => { input.destroy(); end(result); };
  input.on("data", chunk => {
    const part = chunk.subarray(0, bytes.length - size);
    bytes.set(part, size);
    size += part.length;
    if (part.includes(10) || size === bytes.length) stop(1);
  });
  input.on("end", () => stop(1));
  input.on("error", () => stop(2));
} catch {
  end(2);
}`;
function readConsole(): { line?: string } | undefined {
  const state = new Int32Array(new SharedArrayBuffer(8));
  const bytes = new Uint8Array(new SharedArrayBuffer(1 << 17));
  new Worker(CONSOLE_READER, { eval: true, execArgv: [], workerData: { state, bytes } });
  Atomics.wait(state, 0, 0);
  if (state[0] === 2) return undefined;
  const text = Buffer.from(bytes.slice(0, state[1])).toString("utf8");
  return { line: text && !text.startsWith("\x1A") ? text.replace(/\r?\n$/, "") : undefined }; // Ctrl+Z es el final
}

/** Lee una línea del teclado (o de un archivo) y espera a que llegue. */
function readLine(): string | undefined {
  if (process.platform === "win32" && isatty(0)) {
    const typed = readConsole();
    if (typed) return typed.line;
  }
  const bytes: number[] = [];
  const byte = Buffer.alloc(1);
  for (;;) {
    let count = 0;
    try {
      count = readSync(0, byte, 0, 1, null);
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code === "EAGAIN") {
        pause(20); // sin datos todavía
        continue;
      }
      if (code !== "EOF") throw error; // Windows avisa así el final
    }
    if (count === 0 && !bytes.length) return undefined;
    if (count === 0 || byte[0] === 10) return Buffer.from(bytes).toString("utf8").replace(/\r$/, "");
    bytes.push(byte[0]);
  }
}

/** Para publicar una web en internet hace falta adelante un servidor con HTTPS. */
function serve({ port, address, handle, reject, failure }: Server, report: (problem: Diagnostic) => void, print: (line: string) => void): void {
  const options = { maxHeaderSize: 16_384, headersTimeout: 10_000, requestTimeout: 240_000, keepAliveTimeout: 5_000, connectionsCheckingInterval: 1_000 };
  const server = createServer(options, async (req, res) => {
    const headers: [string, string][] = [];
    for (let i = 0; i < req.rawHeaders.length; i += 2) headers.push([req.rawHeaders[i], req.rawHeaders[i + 1]]);
    try {
      const body = await receive(req);
      if (typeof body === "number") {
        send(req, res, reject(body, headers), true);
        return;
      }
      const reply = handle({ method: req.method!, target: req.url!, headers, body, ip: req.socket.remoteAddress ?? "" });
      if (reply) send(req, res, reply);
      else req.socket.destroy();
    } catch (error) {
      if (req.destroyed && !req.complete) return; // el visitante cortó antes de terminar
      const gone = (error as NodeJS.ErrnoException).code === "ENOENT"; // borraron el archivo justo antes de mandarlo
      if (!gone) {
        console.error("Esto es un error interno de eterNova, no de tu programa.");
        console.error(error);
      }
      if (!res.headersSent) send(req, res, reject(gone ? 404 : 500, headers), true);
    }
  });
  server.maxConnections = 256;
  server.timeout = 30_000; // un visitante que dejó de leer no ocupa su lugar para siempre
  server.on("error", (error: NodeJS.ErrnoException) => {
    const problem = ["EADDRNOTAVAIL", "EAFNOSUPPORT"].includes(error.code!) ? failure(`la dirección "${address}" no es de esta computadora`, 'con "0.0.0.0" atiende en todas las que tenga')
      : failure(error.code === "EADDRINUSE" ? `el puerto ${port} ya está en uso` : error.code === "EACCES" ? `no hay permiso para usar el puerto ${port}` : `no se pudo abrir el puerto ${port}`);
    report(problem.diagnostic);
    process.exitCode = 1;
  });
  const name = address === "127.0.0.1" ? "localhost" : address.includes(":") ? `[${address}]` : address;
  server.listen(port, address, () => print(`Escuchando en http://${name}:${port}`));
}

let arriving = 0;

/** El cuerpo del pedido, o el estado con el que hay que rechazarlo. */
async function receive(req: IncomingMessage): Promise<Buffer | number> {
  if (!/^\/[\x21-\x7e]*$/.test(req.url!)) return 400;
  if ((req.headersDistinct.host?.length ?? 0) > 1) return 400;
  if (req.headers["transfer-encoding"] !== undefined) return 411;
  const size = Number(req.headers["content-length"] ?? 0);
  const form = isMultipart(req.headers["content-type"] ?? "");
  if (size > (form ? MAX_FORM : MAX_BODY)) return 413;
  if (form && arriving + size > MAX_ARRIVING) return 503;
  // Treinta segundos, y uno más por cada 100 KB: una foto grande llega aunque la conexión sea lenta.
  const late = setTimeout(() => req.destroy(), 30_000 + size / 100);
  if (form) arriving += size;
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    return Buffer.concat(chunks);
  } finally {
    clearTimeout(late);
    if (form) arriving -= size;
  }
}

function send(req: IncomingMessage, res: ServerResponse, { status, headers, body, file }: Reply, close = false): void {
  const bytes = Buffer.from(body);
  const empty = status === 204 || status === 304;
  const silent = empty || req.method === "HEAD";
  const source = file?.count && !silent ? openSync(file.path, "r") : undefined; // antes de escribir nada: si falla, se contesta otra cosa
  res.statusCode = status;
  for (const [name, value] of headers) res.appendHeader(name, value);
  if (!empty) res.setHeader("Content-Length", file?.count ?? bytes.length);
  if (close) res.setHeader("Connection", "close");
  if (close && !req.complete) {
    // Termina de leer lo que falte: cerrar de golpe haría que la respuesta no llegue.
    if (silent) res.flushHeaders();
    else res.write(bytes);
    req.socket.end();
    const enough = setTimeout(() => req.socket.destroy(), 30_000);
    req.resume().once("close", () => { clearTimeout(enough); req.socket.destroy(); });
    return;
  }
  if (source === undefined) {
    res.end(silent ? undefined : bytes);
    return;
  }
  const { from, count } = file!;
  const stream = createReadStream("", { fd: source, start: from, end: from + count - 1 });
  // Si el archivo se achicó mientras se mandaba, faltan bytes: se corta para que el visitante no los espere.
  pipeline(stream, res, () => { if (stream.bytesRead < count) req.socket.destroy(); });
}
