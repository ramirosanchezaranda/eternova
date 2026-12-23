import { decodePercent, toText, type Request } from "./runtime.js";

/**
 * Separa un formulario con archivos ("multipart/form-data", RFC 7578).
 * src/native/forms.ts hace lo mismo en Rust, y tiene que dar lo mismo.
 */
export interface Part {
  field: string;
  /** Solo si es un archivo. */
  file?: { name: string; type: string };
  content: Uint8Array;
}

const [CR, LF, DASH, SPACE, TAB] = [13, 10, 45, 32, 9];
const MAX_HEAD = 8192;
const MAX_FILES = 20;

/** ¿Es un formulario que puede traer archivos? */
export const isMultipart = (contentType: string): boolean => /^\s*multipart\/form-data/i.test(contentType);

/** Las partes del formulario que trae un pedido, o el estado con el que hay que rechazarlo. Nada si no es de los que traen archivos. */
export function partsOf({ headers, body }: Request): Part[] | number | undefined {
  const type = headers.find(([name]) => name.toLowerCase() === "content-type")?.[1] ?? "";
  if (!isMultipart(type)) return undefined;
  const boundary = boundaryOf(type);
  const parts = boundary && parseForm(body, boundary);
  if (!parts) return 400;
  return parts.filter(p => p.file).length > MAX_FILES ? 413 : parts;
}

/** El separador que dice la cabecera Content-Type, o nada si falta o no sirve. */
export function boundaryOf(contentType: string): string | undefined {
  const [kind, ...rest] = contentType.split(";").map(p => p.trim());
  const found = rest.find(p => /^boundary=/i.test(p))?.slice("boundary=".length).replace(/^"(.*)"$/, "$1") ?? "";
  return kind.toLowerCase() === "multipart/form-data" && /^[\w'()+,./:=?-][\w'()+,./:=? -]{0,69}$/.test(found) && !found.endsWith(" ") ? found : undefined;
}

/** Las partes, o nada si está mal hecho. El contenido no se copia ni se pasa a texto. */
export function parseForm(body: Uint8Array, boundary: string): Part[] | undefined {
  const mark = Array.from(`\r\n--${boundary}`, c => c.charCodeAt(0));
  const isEnd = (i: number) => body[i] === CR && body[i + 1] === LF;

  /** El próximo separador: va al comienzo de un renglón, y termina el renglón o el formulario. Antes del primero no hace falta otro renglón. */
  const separator = (from: number): { start: number; end: number; last: boolean } | undefined => {
    for (let i = from; ; i = Math.max(i + 1, 0)) {
      if (i >= 0) i = body.indexOf(CR, i);
      if (i === -1) return undefined;
      if (!mark.every((byte, j) => i + j < 0 || body[i + j] === byte)) continue;
      let end = i + mark.length;
      if (body[end] === DASH && body[end + 1] === DASH) return { start: i, end, last: true };
      while (body[end] === SPACE || body[end] === TAB) end++;
      if (isEnd(end)) return { start: i, end: end + 2, last: false };
    }
  };

  const parts: Part[] = [];
  let here = separator(-2);
  while (here && !here.last) {
    let blank = here.end;
    while (!(isEnd(blank) && isEnd(blank + 2))) if (++blank > here.end + MAX_HEAD || blank >= body.length) return undefined;
    const headers = new Map<string, string>();
    for (const line of toText(body.subarray(here.end, blank)).split("\r\n")) {
      const colon = line.indexOf(":");
      if (colon >= 0) headers.set(line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim());
    }
    const [kind, data] = parameters(headers.get("content-disposition") ?? "");
    const field = data.get("name");
    if (kind !== "form-data" || field === undefined) return undefined;

    const next = separator(blank + 4);
    if (!next) return undefined;
    const content = body.subarray(blank + 4, next.start);
    const named = data.get("filename");
    if (named === undefined) parts.push({ field, content });
    // Sin nombre y sin nada adentro: el campo quedó sin elegir.
    else if (named || content.length) parts.push({ field, content, file: { name: withoutFolders(named), type: headers.get("content-type") || "application/octet-stream" } });
    here = next;
  }
  return here && parts;
}

/** form-data; name="foto"; filename="gato.png" */
function parameters(header: string): [kind: string, data: Map<string, string>] {
  const data = new Map<string, string>();
  for (const [, name, quoted, bare] of header.matchAll(/;\s*([^\s=;]+)=(?:"((?:\\"|[^"])*)"|([^;]*))/g)) {
    const key = name.toLowerCase();
    const value = (quoted?.replaceAll('\\"', '"') ?? bare.trim()).replace(/%(22|0D|0A)/gi, decodePercent); // así los mandan los navegadores
    // filename*=UTF-8''a%C3%B1o.txt: así lo mandan otros programas, y vale más que el común.
    if (key === "filename*") data.set("filename", decodePercent(value.replace(/^[^']*'[^']*'/, "")));
    else if (!data.has(key)) data.set(key, value);
  }
  return [header.split(";")[0].trim().toLowerCase(), data];
}

/** Algunos navegadores mandan "C:\fakepath\gato.png". Y "../../clave" no es un nombre. */
function withoutFolders(name: string): string {
  const last = name.split(/[/\\]/).at(-1)!;
  return ["", ".", ".."].includes(last) ? "archivo" : last;
}
