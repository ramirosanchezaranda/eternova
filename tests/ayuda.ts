import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { nodeHost } from "../src/node.js";
import { NovaError, build, showProblem, type Diagnostic, type Host, type ReadFile, type Reply, type Server } from "../src/index.js";

export const program = (...lines: string[]) => lines.join("\n");

/** Busca los archivos en memoria. */
export const from = (files: Record<string, string>): ReadFile => path => Object.hasOwn(files, path) ? files[path] : undefined;

const newFolder = () => mkdtempSync(join(tmpdir(), "eternova-"));
/** Las que siguen en uso hasta que terminen las pruebas. */
const folders: string[] = [];
process.once("exit", () => { for (const folder of folders) rmSync(folder, { recursive: true, force: true }); });

function inside<T>(folder: string, work: () => T): T {
  const home = process.cwd();
  process.chdir(folder);
  try {
    return work();
  } finally {
    process.chdir(home);
  }
}

/** Hace algo en una carpeta vacía: los programas de prueba pueden crear archivos sin ensuciar el proyecto. */
export function inFolder<T>(work: () => T): T {
  const folder = newFolder();
  try {
    return inside(folder, work);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Crea archivos en una carpeta, con las carpetas que hagan falta. */
export function writeAll(folder: string, files: Record<string, string | Uint8Array>): void {
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), content);
  }
}

interface Options { answers?: string[]; files?: Record<string, string>; file?: string; /** Archivos que ya están en la carpeta. */ disk?: Record<string, string | Uint8Array> }

/** Ejecuta un programa en una carpeta vacía y sin red: si escucha, le hace un pedido a "/" y guarda los errores que dé. */
export const run = (source: string, options: Options = {}) => inFolder(() => {
  writeAll(".", options.disk ?? {});
  return runHere(source, options);
});

/** Todo lo que se ve en la terminal: las preguntas con sus respuestas, lo que el programa muestra y los errores. */
export const terminal = (source: string, { answers = [], files = {}, file = "principal.nova", disk = {} }: Options = {}) => inFolder(() => {
  writeAll(".", disk);
  const pending = [...answers];
  let seen = "";
  const { program, diagnostics, sources } = build(source, file, from(files));
  try {
    program?.run({
      ...nodeHost(d => diagnostics.push(d), line => { seen += `${line}\n`; }),
      ask(question) {
        const answer = pending.shift();
        if (answer !== undefined) seen += `${question} ${answer}\n`;
        return answer;
      }
    });
  } catch (error) {
    if (!(error instanceof NovaError)) throw error;
    diagnostics.push(error.diagnostic);
  }
  return seen + diagnostics.map(d => `\n${showProblem(d, sources)}\n`).join("");
});

export function runHere(source: string, { answers = [], files = {}, file = "principal.nova" }: Options = {}) {
  const lines: string[] = [];
  const { program, diagnostics, sources } = build(source, file, from(files));
  if (program) {
    try {
      program.run({
        ...nodeHost(d => diagnostics.push(d), line => lines.push(line)),
        ask: () => answers.shift(),
        serve: server => { visit(server, "GET /"); }
      });
    } catch (error) {
      if (!(error instanceof NovaError)) throw error;
      diagnostics.push(error.diagnostic);
    }
  }
  return { lines, diagnostics, sources };
}

export interface Visit { headers?: Record<string, string>; form?: Record<string, string>; body?: string | Uint8Array<ArrayBuffer>; ip?: string }

/** Las cabeceras y el cuerpo que mandaría un navegador. En un formulario, "<gato.txt>miau" es un archivo. */
export function payload({ headers = {}, form, body }: Visit): { headers: Record<string, string>; body?: string | Uint8Array<ArrayBuffer> } {
  if (!form) return { headers, body };
  const fileOf = (value: string) => value.match(/^<([^>]+)>([\s\S]*)$/);
  if (!Object.values(form).some(fileOf)) return { headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(form).toString() };
  const parts = Object.entries(form).map(([name, value]) => {
    const file = fileOf(value);
    return `--limite\r\nContent-Disposition: form-data; name="${name}"${file ? `; filename="${file[1]}"\r\nContent-Type: text/plain` : ""}\r\n\r\n${file ? file[2] : value}\r\n`;
  });
  return { headers: { "content-type": "multipart/form-data; boundary=limite", ...headers }, body: `${parts.join("")}--limite--\r\n` };
}

/** Le hace un pedido al programa, como si llegara por la red: visit(server, "POST /ingresar", { form }). El cuerpo es lo que recibiría el visitante. */
export function visit(server: Server, route: string, options: Visit = {}): Reply & { header(name: string): string | undefined } {
  const [method, target] = route.split(" ");
  const { headers, body } = payload(options);
  const reply = server.handle({ method, target, headers: Object.entries({ host: "localhost:3000", ...headers }), body: typeof body === "object" ? body : new TextEncoder().encode(body), ip: options.ip ?? "127.0.0.1" })!;
  if (!reply) return reply; // el programa terminó: casi ninguna prueba lo espera, así que el tipo no lo dice
  const { file } = reply;
  return { ...reply, body: file ? readFileSync(file.path).subarray(file.from, file.from + file.count).toString() : reply.body, header: name => reply.headers.find(([n]) => n.toLowerCase() === name)?.[1] };
}

/**
 * Inicia un programa que atiende rutas, en una carpeta propia, y devuelve cómo hacerle pedidos.
 * "disk" son archivos que ya están en esa carpeta, o una carpeta que usó otro programa.
 */
export function start(source: string, files: Record<string, string> = {}, file = "principal.nova", disk: Record<string, string> | string = {}) {
  const [problems, exits]: [Diagnostic[], number[]] = [[], []];
  let server!: Server;
  const { program, diagnostics } = build(source, file, from(files));
  if (!program) throw new Error(diagnostics.map(d => `${d.code} ${d.location.file}:${d.location.line} ${d.message}`).join("\n"));
  const folder = typeof disk === "string" ? disk : newFolder();
  folders.push(folder);
  if (typeof disk === "object") writeAll(folder, disk);
  const host = nodeHost(d => problems.push(d), () => {});
  const uploads: string[] = [];
  const temporary: Host["temporary"] = contents => {
    const made = host.temporary!(contents);
    uploads.push(...made.paths, ...made.paths.map(dirname));
    return made;
  };
  inside(folder, () => program.run({ ...host, temporary, serve: s => { server = s; }, exit: code => exits.push(code) }));
  /** Lo que quedó en el disco de los archivos que llegaron. */
  const temporaries = () => uploads.filter(path => existsSync(path));
  return { problems, exits, folder, uploads, temporaries, visit: (route: string, options?: Visit) => inside(folder, () => visit(server, route, options)) };
}

export interface Example {
  line: number;
  source: string;
  answers: string[];
  /** Los demás archivos .nova del documento, por nombre. */
  files: Record<string, string>;
  /** Los de otro tipo que ya aparecieron: tienen que estar en la carpeta donde se ejecuta. */
  disk: Record<string, string>;
  file?: string;
  error?: string;
  /** Lo que muestra o, si hay un pedido, lo que responde. */
  output?: string;
  /** Todo lo que se ve en la terminal, con preguntas y errores. */
  screen?: string;
  request?: { route: string } & Visit;
  /** En vez de ejecutarse, el programa pasa por una herramienta: "revisar", "probar", "formatear" o "avisos". */
  tool?: string;
}

/** Los bloques "nova" de un documento. Lo que sigue a "nova" dice cómo probarlos: ver docs/como-funciona.md. "main" es el nombre del programa, si no dice otro. */
export function examples(markdown: string, main?: string): Example[] {
  const [files, disk]: Record<string, string>[] = [{}, {}];
  const blocks = [...markdown.matchAll(/^```(\S*) ?(.*)\n([\s\S]*?)^```$/gm)];
  return blocks.flatMap(([, kind, options, text], i) => {
    const option = (name: string) => options.match(new RegExp(`^${name}:? (.*)`))?.[1];
    const [, route, sent = ""] = option("pedido")?.match(/^(\S+ \S+) ?(.*)$/) ?? [];
    const json = /^[{[]/.test(sent);
    const file = option("archivo");
    if (file) (kind === "nova" ? files : disk)[file] = text;
    if (kind !== "nova") return [];
    const result = blocks[i + 1]?.[1] === "bash" ? blocks[i + 2] : blocks[i + 1]; // en el medio puede estar la orden que lo ejecuta
    return [{
      line: markdown.slice(0, blocks[i].index).split("\n").length, source: text.trimEnd(), files, disk: { ...disk }, file: file ?? main,
      answers: option("respuestas")?.split(" | ").map(a => a === "↵" ? "" : a) ?? [],
      error: option("error"),
      output: result?.[1] === "salida" ? result[3].trimEnd() : undefined,
      screen: result?.[1] === "terminal" ? result[3].trimEnd() : undefined,
      tool: options.match(/^(revisar|probar|formatear|avisos)$/)?.[1],
      request: route ? { route, form: sent && !json ? Object.fromEntries(new URLSearchParams(sent)) : undefined, ...(json && { body: sent, headers: { "content-type": "application/json" } }) } : undefined
    }];
  });
}
