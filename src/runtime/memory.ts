import { textOf } from "./encoding.js";
import { FileProblem, type Files, type Host } from "./runtime.js";

/** Lo que tiene un archivo: un texto o, si no lo es, sus bytes. */
type Content = string | Uint8Array<ArrayBuffer>;
const toBytes = (content: Content): Uint8Array<ArrayBuffer> => typeof content === "string" ? new TextEncoder().encode(content) : content;
function toContent(bytes: Uint8Array): Content {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return bytes.slice();
  }
}

const wrongText = (path: string): never => { throw new FileProblem("no es texto", path); };

export interface MemoryFiles extends Files {
  /** Los de texto que quedaron en la carpeta del programa. */
  all(): Record<string, string>;
  bytes(path: string): Uint8Array<ArrayBuffer>;
  temporary: NonNullable<Host["temporary"]>;
}

/** Archivos de mentira: viven en memoria y fallan con los mismos motivos que los de verdad. Empiezan con los de "initial". */
export function memoryFiles(initial: Record<string, Content> = {}): MemoryFiles {
  // null es una carpeta. El programa se ejecuta en "/casa": así también existe una carpeta de arriba.
  const all = new Map<string, Content | null>([["", null], ["/casa", null], ["/tmp", null]]);
  let [changes, arrivals] = [0, 0];
  const times = new Map<string, number>();

  /** La ubicación completa, o el motivo por el que no se puede llegar. La última parte puede no existir. */
  const find = (path: string): string => {
    const wrong = (why: "no existe" | "otro"): never => { throw new FileProblem(why, path); };
    if (path.includes("\0")) wrong("otro");
    if (!path) wrong("no existe");
    let here = path.startsWith("/") ? "" : "/casa";
    const parts = path.split("/").filter((part, i, list) => part || i === list.length - 1);
    for (const part of parts) {
      // Lo que sigue después de una barra tiene que estar adentro de una carpeta que exista.
      if (!all.has(here)) wrong("no existe");
      if (all.get(here) !== null) wrong("no existe");
      if (part === "..") here = here.slice(0, Math.max(here.lastIndexOf("/"), 0));
      else if (part && part !== ".") here += `/${part}`;
    }
    return here;
  };
  const inspect = (path: string) => {
    try {
      const place = find(path);
      return all.has(place) ? { place, content: all.get(place)! } : undefined;
    } catch {
      return undefined;
    }
  };
  /** Dónde está un archivo que ya existe. */
  const file = (path: string): string => {
    if (inspect(path)?.content === null) throw new FileProblem("carpeta", path);
    const place = find(path);
    if (!all.has(place)) throw new FileProblem("no existe", path);
    return place;
  };
  /** Dónde escribir: puede no existir todavía. */
  const target = (path: string): string => {
    if (inspect(path)?.content === null) throw new FileProblem("carpeta", path);
    const place = find(path);
    times.set(place, ++changes);
    return place;
  };
  /** Lo mismo, cuando no se escribe al lado primero: el sistema no crea un archivo que se llame "nuevo/". */
  const direct = (path: string): string => {
    const name = path.replace(/\/+$/, "");
    if (name && name !== path && !inspect(name) && find(name)) throw new FileProblem("no existe", path);
    return target(path);
  };
  const folder = (path: string): string => {
    const place = find(path);
    if (!all.has(place)) throw new FileProblem("no existe", path);
    if (all.get(place) !== null) throw new FileProblem("no es carpeta", path);
    return place;
  };

  const files: MemoryFiles = {
    all: () => Object.fromEntries([...all].flatMap(([path, content]) => typeof content === "string" && path.startsWith("/casa/") ? [[path.slice("/casa/".length), content]] : [])),
    bytes: path => toBytes(all.get(file(path))!),
    temporary(contents) {
      const folder = `/tmp/eternova-${++arrivals}`;
      const paths = contents.map((_, i) => `${folder}/${i}`);
      all.set(folder, null);
      contents.forEach((content, i) => all.set(paths[i], toContent(content)));
      return { paths, discard() { for (const path of [folder, ...paths]) all.delete(path); } };
    },
    read(path) {
      return textOf(toBytes(all.get(file(path))!)) ?? wrongText(path);
    },
    write(path, text) { all.set(target(path), text); },
    append(path, text) {
      const place = direct(path);
      const before = all.get(place) ?? "";
      all.set(place, typeof before === "string" ? before + text : toContent(Uint8Array.of(...before, ...toBytes(text))));
    },
    copy(from, to) { const content = all.get(file(from))!; all.set(target(to), content); },
    move(from, to) {
      const source = file(from);
      const place = direct(to);
      const content = all.get(source)!;
      all.delete(source);
      all.set(place, content);
    },
    remove(path) { all.delete(file(path)); },
    exists: path => !!inspect(path),
    isFolder: path => inspect(path)?.content === null,
    isFile: path => inspect(path)?.content != null,
    isLink: () => false,
    list(path) {
      const start = `${folder(path)}/`;
      return [...all.keys()].filter(p => p.startsWith(start) && p.length > start.length && !p.slice(start.length).includes("/")).map(p => p.slice(start.length));
    },
    makeFolder(path) {
      if (inspect(path)?.content != null) throw new FileProblem("no es carpeta", path);
      const parts = path.split("/");
      for (let i = 1; i <= parts.length; i++) {
        const part = parts.slice(0, i).join("/");
        if (!part && i < parts.length) continue;
        const place = find(part);
        if (!all.has(place)) all.set(place, null);
        else if (all.get(place) !== null) throw new FileProblem("no es carpeta", part);
      }
    },
    removeFolder(path) {
      const place = folder(path);
      if (/(^|\/)\.\/?$/.test(path)) throw new FileProblem("otro", path); // la de ahora no se borra
      if (files.list(path).length) throw new FileProblem("no está vacía", path);
      all.delete(place);
    },
    real: path => inspect(path)?.place,
    mark: path => { const place = file(path); return `${toBytes(all.get(place)!).length}-${times.get(place) ?? 0}`; }
  };
  for (const [path, content] of Object.entries(initial)) {
    try {
      if (path.includes("/")) files.makeFolder(path.slice(0, path.lastIndexOf("/")));
      all.set(target(path), toContent(toBytes(content)));
    } catch (error) {
      throw error instanceof FileProblem ? new FileProblem(error.trouble, path) : error;
    }
  }
  return files;
}
