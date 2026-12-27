/**
 * Visitar una web escrita en eterNova sin salir de la página: nada viaja por la red.
 * Cada página se muestra aislada, y un script que se le agrega avisa los clics, los formularios y los "fetch".
 */
/** Un texto, o los bytes de algo que no lo es. */
type Body = string | Uint8Array<ArrayBuffer>;
export interface Visit { method: string; target: string; headers: [name: string, value: string][]; body: Body }
export interface Answer { status: number; headers: [name: string, value: string][]; body: Body }

/** Lo que avisa la página visitada. Con "pedir" manda también por dónde contestarle. */
export type Notice =
  | { kind: "ir"; method: string; url: string; sent?: Sent }
  | { kind: "pedir"; method: string; url: string; headers: [string, string][]; body: Body };

/** Lo que manda un formulario. */
export interface Sent { type: string; body: Body }

/** Las que terminan en ".invalid" no existen, y no pueden existir: lo que se escape no llega a ningún lado. */
const SITE = "http://sitio.invalid";

/** La ruta de una dirección de esta web, con la parte a la que apunta ("#abajo"). Nada, si lleva a otra. */
export function pathOf(url: string, from = "/"): string | undefined {
  try {
    const { origin, pathname, search, hash } = new URL(url, SITE + from);
    return origin === SITE ? pathname + search + hash : undefined;
  } catch {
    return undefined;
  }
}

const header = (answer: Answer, name: string) => answer.headers.find(([n]) => n.toLowerCase() === name)?.[1];
const textOf = ({ body }: Answer) => typeof body === "string" ? body : new TextDecoder().decode(body);

/** Un archivo escrito adentro de su propia dirección. */
function dataUrl(answer: Answer): string {
  const type = header(answer, "content-type") ?? "";
  if (typeof answer.body === "string") return `data:${type},${encodeURIComponent(answer.body)}`;
  let bytes = "";
  for (const byte of answer.body) bytes += String.fromCharCode(byte);
  return `data:${type};base64,${btoa(bytes)}`;
}

export class Browser {
  private readonly cookies = new Map<string, string>();

  /** "send" lleva el pedido hasta el programa. "port" es el que figura en "escuchar". */
  constructor(private readonly send: (visit: Visit) => Promise<Answer>, private readonly port: number) {}

  private async request(method: string, target: string, headers: [string, string][], body: Body): Promise<Answer> {
    const host = `localhost:${this.port}`;
    const cookies = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    const answer = await this.send({
      method, target: target.split("#")[0], body,
      headers: [["host", host], ...(method === "GET" || method === "HEAD" ? [] : [["origin", `http://${host}`] as [string, string]]), ...(cookies ? [["cookie", cookies] as [string, string]] : []), ...headers]
    });
    for (const [name, value] of answer.headers) {
      const [, key, text] = name.toLowerCase() === "set-cookie" ? value.match(/^([^=;]+)=([^;]*)/) ?? [] : [];
      if (key === undefined) continue;
      if (/;\s*max-age=(0|-\d+)/i.test(value)) this.cookies.delete(key);
      else this.cookies.set(key, text);
    }
    return answer;
  }

  /** Lo que haría un navegador: pide, sigue a donde lo manden y prepara la página para mostrarla. */
  async open(method: string, target: string, sent?: Sent): Promise<{ target: string; page: string }> {
    const send = (how: string, what?: Sent) => this.request(how, target, [["accept", "text/html"], ...(what ? [["content-type", what.type] as [string, string]] : [])], what?.body ?? "");
    let answer = await send(method, sent);
    for (let jumps = 0; jumps < 10; jumps++) {
      const place = answer.status >= 300 && answer.status < 400 ? pathOf(header(answer, "location") ?? "", target) : undefined;
      if (place === undefined) break;
      target = place;
      const again = answer.status === 307 || answer.status === 308;
      answer = await send(again ? method : "GET", again ? sent : undefined);
    }
    return { target, page: await this.prepare(answer, target) };
  }

  /** Contesta un "fetch" de la página visitada. */
  async fetch({ method, url, headers, body }: Extract<Notice, { kind: "pedir" }>): Promise<Answer | undefined> {
    const target = pathOf(url);
    return target === undefined ? undefined : this.request(method, target, headers, body);
  }

  private async prepare(answer: Answer, target: string): Promise<string> {
    const type = header(answer, "content-type") ?? "";
    const doc = new DOMParser().parseFromString(/^text\/html/i.test(type) ? textOf(answer) : /^image\//i.test(type) ? "<img alt>" : "<pre></pre>", "text/html");
    if (/^image\//i.test(type)) doc.querySelector("img")!.src = dataUrl(answer);
    else if (!/^text\/html/i.test(type)) doc.querySelector("pre")!.textContent = textOf(answer) || "(sin contenido)";
    // Los estilos, scripts e imágenes de la misma web se traen ahora: la página aislada no puede pedirlos.
    // Los dos primeros se escriben adentro: hay sitios que no dejan cargarlos desde una dirección "data:".
    for (const element of doc.querySelectorAll('link[rel="stylesheet"][href], script[src], img[src]')) {
      const path = pathOf(element.getAttribute("href") ?? element.getAttribute("src")!, target);
      if (path === undefined) continue;
      const piece = await this.request("GET", path, [], "");
      if (piece.status >= 400) continue;
      if (element.matches("img")) element.setAttribute("src", dataUrl(piece));
      else if (element.matches("script")) {
        element.removeAttribute("src");
        element.textContent = textOf(piece).replace(/<(?=\/script|script|!--)/gi, "\\x3C");
        // Escrito adentro, "defer" no espera: va al final, que es cuando le toca.
        if (element.matches("[defer], [async]")) doc.body.append(element);
      } else {
        const style = doc.createElement("style");
        style.media = element.getAttribute("media") ?? "";
        style.textContent = textOf(piece).replace(/<(?=\/style)/gi, "\\3C ");
        element.replaceWith(style);
      }
    }
    const [base, script] = [doc.createElement("base"), doc.createElement("script")];
    const { origin, pathname, search, hash } = new URL(SITE + target);
    base.href = SITE + target;
    script.textContent = `(${spy.toString()})(${JSON.stringify(origin + pathname + search)}, ${JSON.stringify(hash)})`;
    doc.head.prepend(base, script);
    return `<!doctype html>${doc.documentElement.outerHTML}`;
  }
}

/**
 * Corre adentro de la página visitada: no puede usar nada de acá afuera.
 * "here" es la dirección de la página, y "part", a qué parte ir al abrirla.
 */
function spy(here: string, part: string): void {
  const tell = (notice: Notice, ...ports: MessagePort[]) => parent.postMessage({ eterNova: notice }, "*", ports);
  /** Hay sitios que no dejan ponerle <base> a la página. Ahí lo relativo se resuelve contra la de afuera, y se corrige acá. */
  const outside = new URL(document.baseURI).origin;
  const place = (address: string): URL => {
    const url = new URL(address, here);
    return url.origin === outside ? new URL(url.pathname + url.search + url.hash, here) : url;
  };
  const jump = (part: string) => {
    location.hash = part; // así se enteran también ":target" y "hashchange"
    // Si ya estaba en esa parte, lo de arriba no mueve nada.
    const target = document.querySelector(":target");
    if (target) target.scrollIntoView();
    else if (/^#?(top)?$/i.test(part)) scrollTo(0, 0);
  };
  if (part) {
    location.hash = part;
    addEventListener("load", () => jump(part));
  }

  const methodOf = (form: HTMLFormElement, submitter?: HTMLElement | null) => (submitter?.getAttribute("formmethod") ?? form.getAttribute("method") ?? "get").toUpperCase();
  const send = (form: HTMLFormElement, submitter?: HTMLElement | null) => {
    const data = new FormData(form, submitter);
    const method = methodOf(form, submitter);
    const url = place(submitter?.getAttribute("formaction") ?? form.getAttribute("action") ?? "");
    const body = new URLSearchParams([...data].map(([name, value]) => [name, typeof value === "string" ? value : value.name])).toString();
    if (method === "POST" && form.enctype === "multipart/form-data") {
      const made = new Response(data); // el navegador lo escribe como si lo mandara
      void made.arrayBuffer().then(bytes => tell({ kind: "ir", method, url: url.href, sent: { type: made.headers.get("content-type")!, body: new Uint8Array(bytes) } }));
    } else if (method === "POST") tell({ kind: "ir", method, url: url.href, sent: { type: "application/x-www-form-urlencoded", body } });
    else {
      url.search = body;
      tell({ kind: "ir", method: "GET", url: url.href });
    }
  };
  addEventListener("click", event => {
    const link = (event.target as Element).closest("a[href]");
    if (!link || event.defaultPrevented) return;
    const { href, hash, protocol } = place(link.getAttribute("href")!);
    if (protocol === "javascript:") return;
    event.preventDefault();
    // A otra parte de la misma página se va sin volver a pedirla.
    if (href.includes("#") && href.split("#")[0] === here) jump(hash);
    else tell({ kind: "ir", method: "GET", url: href });
  });
  addEventListener("submit", event => {
    const form = event.target as HTMLFormElement;
    if (event.defaultPrevented || methodOf(form, event.submitter) === "DIALOG") return; // ese solo cierra un <dialog>
    event.preventDefault();
    send(form, event.submitter);
  });
  HTMLFormElement.prototype.submit = function () { send(this); };

  window.fetch = async (input, init) => {
    const request = new Request(input instanceof Request ? input : place(String(input)), init);
    const body = new Uint8Array(await request.arrayBuffer());
    // Cada pedido tiene su propio camino de vuelta: dos a la vez no se pueden cruzar.
    const { port1, port2 } = new MessageChannel();
    const answer = await new Promise<Answer | undefined>(done => {
      port1.onmessage = ({ data }) => done(data);
      tell({ kind: "pedir", method: request.method, url: place(request.url).href, headers: [...request.headers], body }, port2);
    });
    port1.close();
    if (!answer) throw new TypeError("desde acá no se puede pedir nada a otra web");
    return new Response([204, 205, 304].includes(answer.status) ? null : answer.body, { status: answer.status, headers: answer.headers.filter(([name]) => name.toLowerCase() !== "set-cookie") });
  };
}
