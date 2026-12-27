/** Lee docs/especificacion.md y prueba sus ejemplos. Lo usan especificacion.test.ts y progreso.ts. */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, buildNative, format, review, runTests, showTests, summary } from "../src/index.js";
import { examples, from, payload, run, start, writeAll, type Example } from "./ayuda.js";

export interface Section { id: string; title: string; done: boolean; examples: Example[] }

/** Cada "### 1.2 Título" es una sección. Si debajo dice "✓ Hecho", ya anda en los dos motores. */
export function sections(): Section[] {
  const text = readFileSync(new URL("../docs/especificacion.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  // Adentro de un bloque de código, "# algo" es un comentario y no un título.
  let inside = false;
  const titles = lines.map(l => { if (l.startsWith("```")) inside = !inside; return inside ? "" : l; });
  const heads = titles.flatMap((l, i) => {
    const m = l.match(/^### (\d+\.\d+) (.*)$/);
    return m ? [{ line: i, id: m[1], title: m[2], done: lines[i + 2]?.trim() === "✓ Hecho" }] : [];
  });
  return heads.map(({ line, ...head }) => {
    const next = titles.findIndex((l, j) => j > line && /^##? |^### /.test(l));
    // Las líneas de antes quedan vacías: así cada ejemplo conserva su número de línea.
    const body = lines.slice(0, next < 0 ? undefined : next).map((l, j) => j < line ? "" : l).join("\n");
    return { ...head, examples: examples(body) };
  });
}

/** Cómo se prueba cada herramienta: recibe el programa y devuelve lo que muestra. Se agregan acá a medida que existen. */
export const TOOLS: Record<string, (source: string, file?: string) => string> = {
  avisos: source => review(source).diagnostics.map(d => `${d.code} línea ${d.location.line}: ${d.message}`).join("\n"),
  formatear: source => format(source).code.trimEnd(),
  probar(source, file = "principal.nova") {
    const report = runTests(source, file);
    return `${showTests(report)}\n\n${summary([report])}`;
  },
  revisar: source => build(source).diagnostics.map(d => `${d.code} línea ${d.location.line}: ${d.message}`).join("\n")
};

export interface Outcome { ok: boolean; wanted: string; got: string }

function outcome({ error, output = "" }: Example, codes: string[], shown: string): Outcome {
  const wanted = error ? `error ${error}` : output;
  const got = codes.length ? `error ${[...new Set(codes)].join(", ")}` : shown.trimEnd();
  return { ok: wanted === got, wanted, got };
}

/** Prueba un ejemplo con JavaScript. */
export function tryExample(example: Example): Outcome {
  const { source, answers, files, disk, file, request, tool } = example;
  try {
    if (tool) return tool in TOOLS ? outcome(example, [], TOOLS[tool](source)) : { ok: false, wanted: example.output ?? "", got: `falta la herramienta "${tool}"` };
    if (request) {
      const { problems, visit } = start(source, files, undefined, disk);
      const { body } = visit(request.route, request);
      return outcome(example, problems.map(d => d.code), body);
    }
    const { lines, diagnostics } = run(source, { answers, files, file, disk });
    return outcome(example, diagnostics.map(d => d.code), lines.join("\n"));
  } catch (error) {
    return { ok: false, wanted: example.error ? `error ${example.error}` : example.output ?? "", got: `no anduvo: ${(error as Error).message}` };
  }
}

const freePort = () => new Promise<number>(done => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address() as AddressInfo;
    server.close(() => done(port));
  });
});

/** Lo mismo con el ejecutable nativo. Necesita Rust. */
export async function tryNative(example: Example): Promise<Outcome> {
  const { answers, files, disk, file = "principal.nova", request } = example;
  const port = await freePort();
  const source = example.source.replace(/^escuchar 3000/m, `escuchar ${port}`);
  const { rust, diagnostics } = buildNative(source, file, from(files));
  if (!rust) return outcome(example, diagnostics.map(d => d.code), "");

  const folder = mkdtempSync(join(tmpdir(), "eternova-"));
  try {
    writeAll(folder, { ...disk, "p.rs": rust });
    const compiled = await launch("rustc", ["--edition", "2021", "-C", "debuginfo=0", "-o", "p.exe", "p.rs"], folder);
    if (compiled.status !== 0) return { ok: false, wanted: "que rustc lo acepte", got: compiled.err.slice(0, 700) };
    const listens = /^escuchar /m.test(source);
    const { out, err } = await launch(join(folder, "p.exe"), [], folder, answers.map(a => `${a}\n`).join(""), listens ? async at => {
      const [method, target] = (request?.route ?? "GET /").split(" ");
      const reply = await fetch(`http://127.0.0.1:${at}${target}`, { method, ...payload(request ?? {}), redirect: "manual" });
      return reply.text();
    } : undefined);
    // Las preguntas quedan pegadas a lo que sigue: en los ejemplos no se muestran.
    const questions = [...source.matchAll(/preguntar(?:_\w+)?\("([^"]*)"\)/g)].map(m => `${m[1]} `);
    const shown = questions.reduce((text, q) => text.replaceAll(q, ""), out);
    return outcome(example, [...err.matchAll(/^Error (N\d+)/gm)].map(m => m[1]), listens && !request ? "" : shown);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Ejecuta un programa. Si se pasa "visit", espera a que escuche, lo visita en su puerto y lo cierra. */
function launch(command: string, args: string[], cwd: string, input = "", visit?: (port: string) => Promise<string>) {
  return new Promise<{ status: number | null; out: string; err: string }>((done, fail) => {
    const child = spawn(command, args, { cwd });
    let [out, err, reply, visited] = ["", "", "", false];
    child.stdout.setEncoding("utf8").on("data", d => {
      out += d;
      const at = out.match(/^Escuchando en \S+:(\d+)$/m)?.[1];
      if (!visit || visited || !at) return;
      visited = true;
      visit(at).then(text => { reply = text; }, fail).finally(() => child.kill());
    });
    child.stderr.setEncoding("utf8").on("data", d => { err += d; });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
    child.on("error", fail);
    child.on("close", status => done({ status, out: visit ? reply : out, err }));
  });
}

export const hasRust = () => !spawnSync("rustc", ["--version"]).error;
