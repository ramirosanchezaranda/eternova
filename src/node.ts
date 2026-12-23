import { scryptSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import { appendFileSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Diagnostic } from "./diagnostics.js";
import { FileProblem, type Files, type Host, type Reply, type Server } from "./runtime/runtime.js";

const MAX_BODY = 1_000_000;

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
      return status === 0 ? { out: new TextDecoder("utf-8", { ignoreBOM: true }).decode(stdout) } : { problem: String(status) };
    },
    ask(question) {
      process.stdout.write(`${question} `);
      return readLine();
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

/** Hace algo con un archivo y traduce los problemas del sistema. */
function attempt<T>(path: string, work: () => T, folder = false): T {
  try {
    if (!folder && statSync(path, { throwIfNoEntry: false })?.isDirectory()) throw new FileProblem("carpeta", path);
    return work();
  } catch (error) {
    if (error instanceof FileProblem) throw error;
    const { code } = error as NodeJS.ErrnoException;
    throw new FileProblem(code === "ENOENT" ? "no existe" : code === "EACCES" || code === "EPERM" ? "sin permiso" : "otro", path);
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

const files: Files = {
  read: path => attempt(path, () => {
    try {
      return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
    } catch (error) {
      if (error instanceof TypeError) throw new FileProblem("no es texto", path);
      throw error;
    }
  }),
  write: (path, text) => attempt(path, () => rewrite(path, file => writeFileSync(file, text))),
  append: (path, text) => attempt(path, () => appendFileSync(path, text)),
  copy(from, to) {
    const source = attempt(from, () => openSync(from, "r"));
    try {
      const chunk = Buffer.alloc(1 << 16);
      attempt(to, () => rewrite(to, file => {
        for (let count; (count = readSync(source, chunk)) > 0;) writeFileSync(file, chunk.subarray(0, count));
      }));
    } finally {
      closeSync(source);
    }
  },
  remove: path => attempt(path, () => rmSync(path)),
  exists: path => existsSync(path),
  list: path => attempt(path, () => readdirSync(path), true),
  makeFolder: path => attempt(path, () => { mkdirSync(path, { recursive: true }); }, true)
};

/** Lee una línea del teclado (o de un archivo) y espera a que llegue. */
function readLine(): string | undefined {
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

/** Solo escucha en esta máquina: para publicar una web hace falta adelante un servidor con HTTPS. */
function serve({ port, handle, reject, failure }: Server, report: (problem: Diagnostic) => void, print: (line: string) => void): void {
  const options = { maxHeaderSize: 16_384, headersTimeout: 10_000, requestTimeout: 30_000, keepAliveTimeout: 5_000, connectionsCheckingInterval: 1_000 };
  const server = createServer(options, async (req, res) => {
    try {
      const body = await receive(req);
      if (typeof body === "number") {
        send(req, res, reject(body), true);
        return;
      }
      const headers: [string, string][] = [];
      for (let i = 0; i < req.rawHeaders.length; i += 2) headers.push([req.rawHeaders[i], req.rawHeaders[i + 1]]);
      const reply = handle({ method: req.method!, target: req.url!, headers, body, ip: req.socket.remoteAddress ?? "" });
      if (reply) send(req, res, reply);
      else req.socket.destroy();
    } catch (error) {
      if (req.destroyed && !req.complete) return; // el visitante cortó antes de terminar
      console.error("Esto es un error interno de eterNova, no de tu programa.");
      console.error(error);
      if (!res.headersSent) send(req, res, reject(500), true);
    }
  });
  server.maxConnections = 256;
  server.on("error", (error: NodeJS.ErrnoException) => {
    const reason = error.code === "EADDRINUSE" ? `el puerto ${port} ya está en uso`
      : error.code === "EACCES" ? `no hay permiso para usar el puerto ${port}` : `no se pudo abrir el puerto ${port}: ${error.message}`;
    report(failure(reason).diagnostic);
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () => print(`Escuchando en http://localhost:${port}`));
}

/** El cuerpo del pedido, o el estado con el que hay que rechazarlo. */
async function receive(req: IncomingMessage): Promise<Buffer | number> {
  if (!/^\/[\x21-\x7e]*$/.test(req.url!)) return 400;
  if ((req.headersDistinct.host?.length ?? 0) > 1) return 400;
  if (req.headers["transfer-encoding"] !== undefined) return 411;
  if (Number(req.headers["content-length"] ?? 0) > MAX_BODY) return 413;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function send(req: IncomingMessage, res: ServerResponse, { status, headers, body }: Reply, close = false): void {
  const bytes = Buffer.from(body);
  const empty = status === 204 || status === 304;
  res.statusCode = status;
  for (const [name, value] of headers) res.appendHeader(name, value);
  if (!empty) res.setHeader("Content-Length", bytes.length);
  if (close) res.setHeader("Connection", "close");
  res.end(empty || req.method === "HEAD" ? undefined : bytes);
}
