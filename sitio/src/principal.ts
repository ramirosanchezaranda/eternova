/** La página para probar eterNova. */
import { analyze, type Mark } from "../../editor/vscode/src/analisis.js";
import { fromLink, MAX_LINES, toLink } from "../../src/browser.js";
import type { Diagnostic } from "../../src/diagnostics.js";
import { format } from "../../src/index.js";
import { createEditor } from "./editor.js";
import { EXAMPLES } from "./ejemplos.js";
import { planet } from "./planeta.js";
import type { FromWorker, ToWorker } from "./trabajador.js";
import { Browser, pathOf, type Answer, type Notice, type Sent, type Visit } from "./visitas.js";

/** El código del trabajador entero: lo pone sitio/armar.ts. Así la página anda también abierta como archivo. */
declare const WORKER: string;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const [choose, run, status, output, address, path, frame, filesBox] = [$<HTMLSelectElement>("elegir"), $<HTMLButtonElement>("ejecutar"), $("estado-programa"), $("salida"), $<HTMLFormElement>("visitar"), $<HTMLInputElement>("ruta"), $<HTMLIFrameElement>("pagina"), $("archivos")];
const FILE = "programa.nova";

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

// ---------- el programa que se está escribiendo ----------

/** Lo que escribió cada uno queda en su navegador. Si no se puede guardar, la página anda igual. */
const STORE = "eternova:programas";
function saved(): string[] {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(all) ? all.filter(p => typeof p === "string") : [];
  } catch {
    return [];
  }
}
const mine = saved();
function save(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(mine));
  } catch { /* sin permiso o sin lugar */ }
}

/** Cuál está abierto: uno propio, por su lugar en la lista, o ninguno, si es un ejemplo o vino en un enlace. */
let own: number | undefined;
const title = (source: string) => source.split("\n").map(l => l.replace(/^[#\s]+/, "").trim()).find(Boolean)?.slice(0, 40) ?? "Programa vacío";
function fillChoices(current: string): void {
  const group = (label: string, items: [value: string, text: string][]) => {
    const all = make("optgroup");
    all.label = label;
    all.append(...items.map(([value, text]) => new Option(text, value)));
    return all;
  };
  choose.replaceChildren(
    ...(current === "enlace" ? [new Option("El del enlace", "enlace")] : []), ...(mine.length ? [group("Propios", mine.map((source, i): [string, string] => [`tuyo:${i}`, title(source)]).reverse())] : []),
    group("Ejemplos", EXAMPLES.map(({ name }, i): [string, string] => [`ejemplo:${i}`, name])), new Option("Uno nuevo", "nuevo")
  );
  choose.value = current;
}

const editor = createEditor($("editor"), {
  describedBy: "salir",
  onInput() {
    // Al tocar un ejemplo, pasa a ser un programa propio: el ejemplo y los demás quedan como estaban.
    if (own === undefined) {
      own = mine.push("") - 1;
      if (mine.length > 30) { mine.shift(); own--; }
    }
    mine[own] = editor.text();
    clearTimeout(typing);
    typing = setTimeout(() => {
      settle();
      review();
    }, 400);
  },
  onRun: () => start(),
  onFormat: tidy
});
/** Está esperando que pare de escribir para guardar y volver a revisar. */
let typing: ReturnType<typeof setTimeout> | undefined;
function settle(): void {
  if (typing === undefined) return;
  clearTimeout(typing);
  typing = undefined;
  save();
  fillChoices(`tuyo:${own}`);
}

/** Si ya se ejecutó y había errores, las correcciones siguen a la vista hasta que no quede ninguna. */
let correcting = false;
function review(): Mark[] {
  const marks = analyze(editor.text(), FILE, () => undefined);
  const errors = marks.filter(m => !m.warning);
  if (listed && correcting) list(errors);
  if (!marks.length) correcting = false;
  editor.correct(marks, correcting);
  return errors;
}

/** En la hoja de al lado está la lista de lo que hay que corregir: cambia a medida que se corrige. */
let listed = false;
function list(errors: Mark[]): void {
  if (!errors.length) return clear("Ya no quedan errores. Puede ejecutar el programa.");
  output.replaceChildren();
  say(errors.length === 1 ? "Hay un error." : `Hay ${errors.length} errores.`);
  point(errors);
  listed = true;
}

function open(source: string, choice: string): void {
  settle();
  stop();
  own = choice.startsWith("tuyo:") ? Number(choice.slice(5)) : undefined;
  [files, correcting] = [{}, false];
  editor.open(source);
  fillChoices(choice);
  clear("Presione Ejecutar para ver aquí el resultado.");
  review();
}

choose.addEventListener("change", () => {
  const [kind, n] = choose.value.split(":");
  open(kind === "ejemplo" ? EXAMPLES[Number(n)].source : kind === "tuyo" ? mine[Number(n)] : "", choose.value);
  if (kind === "nuevo") editor.focus();
});

function tidy(): void {
  const { code, diagnostics } = format(editor.text());
  if (diagnostics.length) {
    correcting = true;
    review();
    say("Para dar formato, primero corrija lo señalado en rojo.");
  } else if (code !== editor.text()) editor.rewrite(code);
}
$("formatear").addEventListener("click", tidy);

$("enlace").addEventListener("click", async ({ currentTarget }) => {
  const button = currentTarget as HTMLButtonElement;
  const link = new URL(toLink(editor.text()), location.href).href;
  try {
    history.replaceState(null, "", link);
    await navigator.clipboard.writeText(link);
    button.textContent = "Enlace copiado";
    setTimeout(() => { button.textContent = "Copiar enlace"; }, 2500);
  } catch {
    prompt("Copie el enlace:", link);
  }
});

// ---------- ejecutar ----------

const workerUrl = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
let worker: Worker | undefined;
/** Lo que dejó guardado el programa, para la próxima vez que se ejecute. */
let files: Record<string, string> = {};
let slow: ReturnType<typeof setTimeout> | undefined;
let visits = new Map<number, (answer: Answer) => void>();
let browser: Browser | undefined;

const tell = (message: ToWorker) => worker!.postMessage(message);
const say = (text: string) => { status.textContent = text; };

function newWorker(): Worker {
  const fresh = new Worker(workerUrl);
  fresh.addEventListener("message", ({ data }: MessageEvent<FromWorker>) => { if (worker === fresh) hear(data); });
  fresh.addEventListener("error", event => {
    if (worker !== fresh) return;
    stop();
    say("Ocurrió una falla en eterNova, no en su programa.");
    output.append(make("p", "problema", event.message));
  });
  return fresh;
}

function clear(invitation = ""): void {
  listed = false;
  output.replaceChildren(...(invitation ? [make("p", "invitacion", invitation)] : []));
  [address.hidden, frame.hidden, browser] = [true, true, undefined];
  frame.srcdoc = "";
  say("");
  showFiles();
}

/** Mientras trabaja, el botón sirve para frenarlo. */
function busy(working: boolean): void {
  run.textContent = working ? "Detener" : "Ejecutar";
  run.classList.toggle("frenar", working);
  clearTimeout(slow);
  if (working) slow = setTimeout(() => say("El programa sigue en ejecución. Puede detenerlo."), 10_000);
}

function stop(): void {
  worker?.terminate();
  worker = undefined;
  output.querySelector(".pregunta")?.remove();
  busy(false);
}

function start(focus = true): void {
  settle();
  stop();
  clear();
  correcting = true;
  const errors = review();
  if (errors.length) return list(errors);
  asking = focus;
  worker = newWorker();
  busy(true);
  tell({ kind: "ejecutar", source: editor.text(), files });
  below = focus;
}
/** En el teléfono el resultado está abajo: al llegar lo primero, se baja hasta ahí. */
let below = false;
function showBelow(): void {
  if (below && innerWidth < 860) document.querySelector(".barra")!.scrollIntoView();
  below = false;
}
/** Al abrir la página se ejecuta un ejemplo solo: ahí no hay que llevarse el teclado a la pregunta. */
let asking = true;

run.addEventListener("click", () => {
  if (run.classList.contains("frenar")) {
    stop();
    say("Programa detenido.");
  } else start();
});
addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.defaultPrevented) start();
});

/** Lo último que se mostró queda a la vista, salvo que alguien haya subido a leer. */
const sheet = document.querySelector(".resultado")!;
let pinned = true;
sheet.addEventListener("scroll", () => { pinned = sheet.scrollHeight - sheet.scrollTop - sheet.clientHeight < 40; });
function bottom(): void {
  if (pinned) sheet.scrollTop = sheet.scrollHeight;
}

/** Dónde están los errores, para ir con un toque. */
function point(marks: Mark[]): void {
  const box = output.appendChild(make("p", "problema", "Las correcciones figuran en rojo en el programa. "));
  for (const line of new Set(marks.map(m => m.from[0] + 1))) {
    const button = make("button", "", `Ir a la línea ${line}`);
    button.type = "button";
    button.addEventListener("click", () => editor.goTo(line));
    box.append(button, " ");
  }
}

function report(problems: Diagnostic[]): void {
  const marks = problems.map(({ code, message, help, location: { line, column, endLine, endColumn } }): Mark => ({ from: [line - 1, column - 1], to: [endLine - 1, endColumn - 1], code, message, help, warning: false }));
  editor.correct(marks, true);
  point(marks);
}

function hear(message: FromWorker): void {
  switch (message.kind) {
    case "líneas":
      output.append(...message.lines.map(line => make("p", "linea", line)));
      bottom();
      return;
    case "pregunta":
      busy(false);
      ask(message.question);
      return showBelow();
    case "respuesta":
      busy(false);
      ({ files } = message);
      showFiles();
      if (message.problems.length) report(message.problems);
      visits.get(message.id)?.(message.answer);
      visits.delete(message.id);
      return;
    case "fin":
      busy(false);
      ({ files } = message);
      showFiles();
      if (message.problems.length) {
        say("El programa se detuvo por un error.");
        report(message.problems);
      } else if (message.port !== undefined) visitSite(message.port);
      else if (message.stopped) say(`El programa se detuvo al llegar a ${MAX_LINES.toLocaleString("es")} líneas.`);
      else say(message.exit ? `Finalizó con código ${message.exit}.` : "Finalizado.");
      showBelow();
  }
}

function ask(question: string): void {
  const form = make("form", "pregunta");
  const [label, input, button] = [make("label", "", question), make("input"), make("button", "", "Responder")];
  [input.id, input.autocomplete, label.htmlFor] = ["respuesta", "off", "respuesta"];
  form.append(label, input, button);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const line = make("p", "linea", `${question} `);
    line.append(make("span", "mio", input.value));
    form.replaceWith(line);
    asking = true;
    busy(true);
    tell({ kind: "contestar", text: input.value });
  });
  output.append(form);
  bottom();
  if (asking) input.focus();
  say("En espera de su respuesta.");
}

// ---------- visitar una web ----------

function visitSite(port: number): void {
  let last = 0;
  browser = new Browser((visit: Visit) => new Promise(done => {
    visits.set(++last, done);
    busy(true);
    tell({ kind: "visitar", id: last, visit });
  }), port);
  $("sitio").textContent = `localhost:${port}`;
  [address.hidden, frame.hidden] = [false, false];
  void go("GET", "/");
}

async function go(method: string, target: string, sent?: Sent): Promise<void> {
  const { target: place, page } = await browser!.open(method, target, sent);
  path.value = place;
  frame.srcdoc = page;
  say("La página web está en funcionamiento.");
}

address.addEventListener("submit", event => {
  event.preventDefault();
  void go("GET", pathOf(path.value.startsWith("/") ? path.value : `/${path.value}`) ?? "/");
});

addEventListener("message", async ({ source, data, ports: [port] }) => {
  const notice: Notice | undefined = data?.eterNova;
  if (source !== frame.contentWindow || !notice || !browser) return;
  if (notice.kind === "pedir") return port.postMessage(await browser.fetch(notice));
  const target = pathOf(notice.url);
  if (target !== undefined) await go(notice.method, target, notice.sent);
  else say(`Ese enlace lleva a otro sitio: ${notice.url}`);
});

// ---------- archivos ----------

function showFiles(): void {
  const all = Object.entries(files);
  filesBox.hidden = !all.length;
  $("lista").replaceChildren(...all.map(([name, text]) => {
    const details = make("details");
    details.append(make("summary", "", name), make("pre", "", text));
    return details;
  }));
}
$("borrar").addEventListener("click", () => {
  files = {};
  showFiles();
  say("Archivos borrados. La próxima ejecución comienza de cero.");
});

// ---------- empezar ----------

planet($<HTMLCanvasElement>("planeta"));

function fromAddress(): boolean {
  const source = fromLink(location.hash);
  if (source === undefined) return false;
  open(source, "enlace");
  $("demostracion").scrollIntoView();
  return true;
}
addEventListener("hashchange", fromAddress);
addEventListener("pagehide", settle);
if (!fromAddress()) {
  if (mine.length) open(mine.at(-1)!, `tuyo:${mine.length - 1}`);
  else {
    open(EXAMPLES[0].source, "ejemplo:0");
    start(false);
  }
}
