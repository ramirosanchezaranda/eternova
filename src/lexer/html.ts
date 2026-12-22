import type { Place } from "../ast/nodes.js";

export interface Problem { message: string; help?: string }

// El navegador no busca etiquetas adentro de estas: las llaves son llaves comunes.
const RAW = new Set(["script", "style", "noscript", "iframe", "xmp", "noembed", "noframes", "plaintext"]);
// Adentro de estas solo hay texto.
const PLAIN = new Set(["title", "textarea"]);
const ADDRESSES = new Set([
  "href", "xlink:href", "src", "srcset", "imagesrcset", "action", "formaction", "cite", "data", "poster",
  "background", "ping", "manifest", "archive", "codebase", "classid", "longdesc", "usemap", "profile", "icon"
]);

type State =
  | "text" | "open" | "bang" | "comment" | "declaration"      // fuera de las etiquetas
  | "name" | "tag" | "attribute" | "after" | "before" | "quoted" | "bare" // dentro de una
  | "raw" | "plain";                                            // adentro de <script>, <title>...

/**
 * Sigue el html letra por letra, con las mismas reglas que un navegador, para saber
 * dónde cae cada valor. Un texto protegido es inofensivo entre etiquetas o entre
 * comillas, pero no como nombre de atributo ni adentro de onclick: ahí se rechaza.
 */
export class HtmlScanner {
  private state: State = "text";
  private tag = "";
  private closing = false; // </etiqueta>
  private attribute = "";
  private quote = "";
  private value = ""; // lo escrito hasta ahora en el atributo
  private tail = "";  // últimas letras, para reconocer cierres

  /** Avanza una letra. Devuelve un problema si esa letra no se admite. */
  feed(c: string): Problem | undefined {
    const space = /\s/.test(c);
    switch (this.state) {
      case "text":
        if (c === "<") this.start();
        return;
      case "open":
        if (/[a-z]/i.test(c)) {
          this.state = "name";
          this.tag = c.toLowerCase();
        } else if (c === "/" && !this.closing) this.closing = true;
        else if (c === "!" && !this.closing) {
          this.state = "bang";
          this.tail = "";
        } else if (c === "?" || (this.closing && c !== ">")) this.state = "declaration";
        else { // un "<" suelto es texto
          this.state = "text";
          return this.feed(c);
        }
        return;
      case "bang":
        this.tail += c;
        if (c === ">") this.state = "text";
        else if (this.tail === "--") {
          this.state = "comment";
          this.tail = "";
        } else if (c === "[") return { message: "eterNova no admite secciones CDATA en el html" };
        else if (this.tail !== "-") this.state = "declaration";
        return;
      case "comment":
        this.tail += c;
        if (this.tail === ">" || this.tail === "->" || /--!?>$/.test(this.tail)) this.state = "text";
        else if (this.tail.length > 8) this.tail = `x${this.tail.slice(-4)}`;
        return;
      case "declaration":
        if (c === ">") this.state = "text";
        return;
      case "name":
        if (c === ">") this.end();
        else if (space || c === "/") this.state = "tag";
        else this.tag += c.toLowerCase();
        return;
      case "tag":
      case "after":
        if (c === ">") this.end();
        else if (c === "=" && this.state === "after") this.assign();
        else if (c === "/") this.state = "tag";
        else if (!space) {
          this.state = "attribute";
          this.attribute = c.toLowerCase();
        }
        return;
      case "attribute":
        if (c === ">") this.end();
        else if (c === "=") this.assign();
        else if (c === "/") this.state = "tag";
        else if (space) this.state = "after";
        else this.attribute += c.toLowerCase();
        return;
      case "before":
        if (c === ">") this.end();
        else if (c === '"' || c === "'") {
          this.state = "quoted";
          this.quote = c;
        } else if (!space) this.state = "bare";
        return;
      case "quoted":
        if (c === this.quote) this.state = "tag";
        else this.value += c;
        return;
      case "bare":
        if (c === ">") this.end();
        else if (space) this.state = "tag";
        return;
      case "raw":
        this.tail = (this.tail + c.toLowerCase()).slice(-16);
        if ((space || c === "/" || c === ">") && this.tail.slice(0, -1).endsWith(`</${this.tag}`)) this.close(c);
        else if (this.tag === "script" && this.tail.endsWith("<!--")) {
          return { message: 'eterNova no admite "<!--" adentro de <script>', help: "para comentar en JavaScript usá //" };
        }
        return;
      case "plain": {
        if (!this.tail) {
          if (c === "<") this.tail = c;
          return;
        }
        this.tail += c.toLowerCase();
        const expected = `</${this.tag}`;
        if (expected.startsWith(this.tail)) return;
        if (this.tail.length === expected.length + 1 && this.tail.startsWith(expected) && (space || c === "/" || c === ">")) {
          this.close(c);
          return;
        }
        this.tail = "";
        return { message: `adentro de <${this.tag}> no van etiquetas`, help: 'para mostrar el signo escribí "&lt;"' };
      }
    }
  }

  /** ¿Acá las llaves son llaves comunes, como en el css? */
  get literalBraces(): boolean {
    return this.state === "raw" || this.state === "comment" || this.state === "declaration" || this.state === "bang";
  }

  /** Qué lugar es este para un valor, o por qué no puede haber uno. */
  place(): Place | Problem {
    switch (this.state) {
      case "text": return "html";
      case "plain": return this.tail ? { message: "acá no puede ir un valor" } : "texto";
      case "quoted": return this.inAttribute();
      case "before": case "bare":
        return { message: "el valor de un atributo va entre comillas", help: `se escribe: ${this.attribute}="{valor}"` };
      default:
        return { message: "acá no puede ir un valor", help: "los valores van entre etiquetas, o entre las comillas de un atributo" };
    }
  }

  private inAttribute(): Place | Problem {
    const name = this.attribute;
    if (name.startsWith("data-")) return "texto";
    if (name.startsWith("on")) {
      return { message: `"${name}" es código que se ejecuta: ahí no puede ir un valor`, help: 'ponelo en un atributo como data-id="{id}" y leelo desde un <script>' };
    }
    if (name === "style" || name === "srcdoc" || name === "http-equiv" || /^(animate|set$)/.test(this.tag)) {
      return { message: `en "${name}" no puede ir un valor: el navegador lo interpreta como código`, help: name === "style" ? "elegí entre clases ya escritas en el css" : undefined };
    }
    if (!ADDRESSES.has(name)) return "texto";
    if (!this.value.trim()) {
      return { message: "una dirección no puede empezar con un valor: podría llevar a cualquier lado", help: `escribí vos el comienzo, por ejemplo: ${name}="/ver/{id}"` };
    }
    if (/^\s*[^/?#]*:/.test(this.value) && !/^\s*(https?:\/\/|mailto:|tel:)/i.test(this.value)) {
      return { message: "en este tipo de dirección no puede ir un valor", help: "se puede en las que empiezan con /, https://, mailto: o tel:" };
    }
    return "dirección";
  }

  /** Avisa que se puso un valor. */
  filled(): void {
    if (this.state === "quoted") this.value += "x";
  }

  /** Cada html tiene que estar completo: así juntar varios nunca cambia el sentido de otro. */
  finish(): Problem | undefined {
    if (this.state === "text") return undefined;
    if (this.state === "raw" || this.state === "plain") return { message: `falta cerrar <${this.tag}>`, help: `agregá </${this.tag}>` };
    if (this.state === "comment") return { message: "falta cerrar el comentario del html", help: "se cierra con -->" };
    return { message: "el html termina en el medio de una etiqueta", help: "completá la etiqueta, hasta su >" };
  }

  private start(): void {
    this.state = "open";
    this.closing = false;
  }
  private assign(): void {
    this.state = "before";
    this.value = "";
  }
  private end(): void {
    this.state = this.closing ? "text" : RAW.has(this.tag) ? "raw" : PLAIN.has(this.tag) ? "plain" : "text";
    this.tail = "";
  }
  /** Después de "</script": puede seguir ">" o más cosas dentro de la etiqueta de cierre. */
  private close(c: string): void {
    this.closing = true;
    if (c === ">") this.end();
    else this.state = "tag";
  }
}
