/** Ejecuta el programa en otro hilo: así, uno que no termina nunca no cuelga la página y se puede frenar. */
import { newSession, runInBrowser, type Outcome, type Session } from "../../src/browser.js";
import type { Diagnostic } from "../../src/diagnostics.js";
import type { Answer, Visit } from "./visitas.js";

export type ToWorker =
  | { kind: "ejecutar"; source: string; files: Record<string, string> }
  | { kind: "contestar"; text: string }
  | { kind: "visitar"; id: number; visit: Visit };
export type FromWorker =
  | { kind: "líneas"; lines: string[] }
  | { kind: "pregunta"; question: string }
  | { kind: "fin"; problems: Diagnostic[]; exit?: number; stopped?: boolean; port?: number; files: Record<string, string> }
  | { kind: "respuesta"; id: number; answer: Answer; problems: Diagnostic[]; files: Record<string, string> };

declare function postMessage(message: FromWorker): void;

let source = "";
let session: Session;
let outcome: Outcome;

/** Junta lo que se muestra y lo manda cada tanto: un mensaje por línea ahogaría a la página. */
let lines: string[] = [];
let sent = 0;
function flush(): void {
  if (lines.length) postMessage({ kind: "líneas", lines });
  lines = [];
  sent = performance.now();
}
function print(line: string, fresh: boolean): void {
  if (!fresh) return;
  lines.push(line);
  if (performance.now() - sent > 50) flush();
}

function run(): void {
  outcome = runInBrowser(source, session, print);
  flush();
  const { problems, question, exit, stopped, server, files } = outcome;
  postMessage(question !== undefined ? { kind: "pregunta", question } : { kind: "fin", problems, exit, stopped, port: server?.port, files });
}

addEventListener("message", ({ data }: MessageEvent<ToWorker>) => {
  if (data.kind === "ejecutar") {
    ({ source } = data);
    session = newSession(undefined, undefined, data.files);
    run();
  } else if (data.kind === "contestar") {
    session.answers.push(data.text);
    run();
  } else {
    const { method, target, headers, body } = data.visit;
    const known = outcome.problems.length;
    const reply = outcome.server!.handle({ method, target, headers, body: typeof body === "string" ? new TextEncoder().encode(body) : body, ip: "127.0.0.1" });
    flush();
    // Sin respuesta: el programa terminó con "salir".
    const answer = reply ? { status: reply.status, headers: reply.headers, body: outcome.content(reply) } : { status: 503, headers: [], body: "El programa terminó." };
    postMessage({ kind: "respuesta", id: data.id, answer, problems: outcome.problems.slice(known), files: outcome.files });
  }
});
