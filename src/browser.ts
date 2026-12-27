/** eterNova en una página: sin instalar nada, y sin tocar nada de la computadora. */
import type { Diagnostic } from "./diagnostics.js";
import { NovaError } from "./diagnostics.js";
import { build } from "./index.js";
import { memoryFiles } from "./runtime/memory.js";
import type { Reply, Server } from "./runtime/runtime.js";
import { scrypt } from "./runtime/scrypt.js";

/** Un programa que muestra más que esto seguramente no termina nunca. */
export const MAX_LINES = 5000;

/**
 * Una página no puede frenar un programa a la mitad para esperar una respuesta. Entonces, cada respuesta
 * lo ejecuta de nuevo desde el principio, con todo lo que hace falta para que haga exactamente lo mismo.
 */
export interface Session {
  answers: string[];
  /** Con la misma semilla, el azar da lo mismo. */
  seed: number;
  /** Qué hora dio cada vez que la pidió, y cuántas veces seguidas dio la misma. */
  clock: [milliseconds: number, times: number][];
  /** Los archivos con los que empieza. */
  files: Record<string, string>;
  time(): number;
  wait(milliseconds: number): void;
}

export interface Outcome {
  /** Si atiende pedidos, los errores de cada uno se van sumando acá. */
  problems: Diagnostic[];
  sources: Map<string, string>;
  /** Lo que preguntó y todavía nadie contestó. */
  question?: string;
  server?: Server;
  /** El código con el que terminó, si usó "salir". */
  exit?: number;
  /** Mostró demasiadas líneas, y se cortó. */
  stopped?: boolean;
  /** Cómo quedaron los archivos. */
  files: Record<string, string>;
  /** Lo que manda una respuesta, esté escrito en ella o en un archivo. Si no es un texto, sus bytes. */
  content(reply: Reply): string | Uint8Array<ArrayBuffer>;
}

/** Corta el programa desde adentro. No es una falla: ningún "si falla" la atiende. */
class Pause extends Error {
  constructor(readonly question?: string) { super("pausa"); }
}

/** Sin memoria compartida, que en una página pide un servidor propio, no queda otra que dar vueltas. */
function spin(milliseconds: number): void {
  const end = performance.now() + milliseconds;
  while (performance.now() < end);
}

export function newSession(time: () => number = Date.now, wait: (milliseconds: number) => void = spin, files: Record<string, string> = {}): Session {
  return { answers: [], seed: crypto.getRandomValues(new Uint32Array(1))[0], clock: [], files, time, wait };
}

/** Bytes al azar que salen de una semilla (mulberry32). Alcanzan para un juego, no para una clave de verdad. */
function randomFrom(seed: number): (length: number) => Uint8Array {
  let state = seed;
  const next = () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) & 0xFF;
  };
  return length => Uint8Array.from({ length }, next);
}

/** Da la misma hora que la vez anterior mientras haya anotada; después, la de verdad. */
function clockOf({ clock, time }: Session): () => number {
  let [entry, used] = [0, 0];
  return () => {
    if (entry < clock.length && used === clock[entry][1]) [entry, used] = [entry + 1, 0];
    if (entry === clock.length) {
      const now = Math.floor(time() / 1000) * 1000;
      if (clock.at(-1)?.[0] === now) [entry, used] = [entry - 1, clock.at(-1)![1]++];
      else clock.push([now, 1]);
    }
    used++;
    return clock[entry][0];
  };
}

/** Ejecuta el programa desde el principio. "fresh" es falso en las líneas que ya se mostraron en la vuelta anterior. */
export function runInBrowser(source: string, session: Session, print: (line: string, fresh: boolean) => void): Outcome {
  const { program, diagnostics, sources } = build(source, "programa.nova");
  const files = memoryFiles(session.files);
  const outcome: Outcome = { problems: diagnostics, sources, get files() { return files.all(); }, content: ({ file, body }) => file ? files.bytes(file.path).subarray(file.from, file.from + file.count) : body };
  if (!program) return outcome;
  const { answers } = session;
  let [asked, lines, running] = [0, 0, true];
  const isFresh = () => asked === answers.length;
  try {
    program.run({
      files, temporary: files.temporary, args: [], random: randomFrom(session.seed), now: clockOf(session),
      wait(milliseconds) { if (isFresh()) session.wait(milliseconds); },
      print(line) {
        if (++lines > MAX_LINES) throw new Pause();
        print(line, isFresh());
      },
      ask(question) {
        if (!running) return undefined; // adentro de una ruta: ya no hay a quién preguntarle
        if (isFresh()) throw new Pause(question);
        return answers[asked++];
      },
      exit(code) { outcome.exit = code; },
      serve(server) { outcome.server = server; },
      report(problem) { outcome.problems.push(problem); },
      scrypt
    });
  } catch (error) {
    if (error instanceof NovaError) outcome.problems.push(error.diagnostic);
    else if (!(error instanceof Pause)) throw error;
    else if (error.question === undefined) outcome.stopped = true;
    else outcome.question = error.question;
  }
  running = false;
  return outcome;
}

/** El programa entero en la parte de la dirección que no viaja a ningún servidor: "#c=...". */
export function toLink(source: string): string {
  let bytes = "";
  for (const byte of new TextEncoder().encode(source)) bytes += String.fromCharCode(byte);
  return `#c=${btoa(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

export function fromLink(hash: string): string | undefined {
  const [, code] = hash.match(/^#c=([\w-]*)$/) ?? [];
  if (code === undefined) return undefined;
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return undefined;
  }
}
