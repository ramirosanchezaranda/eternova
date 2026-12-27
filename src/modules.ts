import type { ActionNode, Expression, ProgramNode, UseNode } from "./ast/nodes.js";
import { suggest, type Diagnostic, type SourceLocation } from "./diagnostics.js";
import { LIBRARY } from "./stdlib.js";
import { parse } from "./parser/parser.js";

/** Devuelve el contenido de un archivo, o undefined si no existe. */
export type ReadFile = (path: string) => string | undefined;

export interface Module {
  file: string;
  ast: ProgramNode;
  /** Es parte de la biblioteca de eterNova, o lo generó eterNova. */
  library: boolean;
  /** A qué archivo lleva cada "usar". */
  targets: Map<UseNode, Module>;
  /** La biblioteca web, si este archivo atiende rutas. */
  web?: Module;
  /** Solo en el archivo generado que reparte los pedidos: las rutas, en el orden en que se prueban. */
  routes?: ActionNode[];
}

export interface Loaded {
  /** Cada archivo después de los que usa. */
  modules: Module[];
  main?: Module;
  sources: Map<string, string>;
  diagnostics: Diagnostic[];
}

/** Lee un programa y todos los archivos que usa. */
export function loadModules(source: string, file: string, read: ReadFile = () => undefined): Loaded {
  const modules: Module[] = [];
  const sources = new Map<string, string>();
  const diagnostics: Diagnostic[] = [];
  const known = new Map<string, Module | "leyendo" | "con errores">();

  const load = (path: string, text: string, library: boolean): Module | undefined => {
    known.set(path, "leyendo");
    sources.set(path, text);
    const { ast, diagnostics: errors } = parseFile(text, path);
    diagnostics.push(...errors);
    if (!ast) {
      known.set(path, "con errores");
      return undefined;
    }
    if (library) for (const s of ast.body) if (s.kind === "Action") s.library = true;
    const module: Module = { file: path, ast, library, targets: new Map() };
    for (const use of ast.uses) {
      const target = follow(use, path);
      if (target) module.targets.set(use, target);
    }
    if (ast.body.some(s => s.kind === "Listen" || (s.kind === "Action" && s.route))) module.web = fromLibrary("web");
    known.set(path, module);
    modules.push(module);
    return module;
  };

  const fromLibrary = (name: string): Module => {
    const module = known.get(name);
    return typeof module === "object" ? module : load(name, LIBRARY[name], true)!;
  };

  const follow = (use: UseNode, from: string): Module | undefined => {
    const problem = (message: string, help?: string): undefined => {
      diagnostics.push({ code: "N206", message, help, location: use.location });
    };
    if (Object.hasOwn(LIBRARY, use.path)) return fromLibrary(use.path);
    if (!use.path.endsWith(".nova")) {
      const names = Object.keys(LIBRARY);
      return problem(`"${use.path}" no es un archivo de eterNova`, suggest(use.path, names)
        ?? `los archivos terminan en ".nova"; la biblioteca tiene ${names.map(n => `"${n}"`).join(", ")}`);
    }
    if (/^\/|^[a-z]:|\\/i.test(use.path)) return problem("la ubicación tiene que ser relativa a este archivo", 'se escribe con barras comunes, por ejemplo: "partes/precios.nova"');

    const path = normalize(from.slice(0, from.lastIndexOf("/") + 1) + use.path);
    const module = known.get(path);
    if (path === from) return problem("un archivo no puede usarse a sí mismo", "lo que está en este archivo ya se puede usar");
    if (module === "leyendo") return problem(`"${use.path}" también usa este archivo, directamente o a través de otro`, "pasá lo que comparten a un tercer archivo, y usalo desde los dos");
    if (module === "con errores") return undefined;
    if (module) return module;
    const text = read(path);
    return text === undefined ? problem(`no se encontró el archivo "${use.path}"`, `tiene que estar en ${path}`) : load(path, text, false);
  };

  const main = load(normalize(file.replaceAll("\\", "/")), source, false); // "C:\programas\principal.nova"
  if (main && !diagnostics.length) {
    const routes = modules.flatMap(m => m.ast.body.filter(s => s.kind === "Action" && s.route) as ActionNode[]);
    const publishes = modules.some(m => m.ast.body.some(s => s.kind === "Publish"));
    if (routes.length || publishes) modules.push(dispatcher(routes, publishes, fromLibrary("web"), sources));
  }
  return { modules, main, sources, diagnostics };
}

/** a/./b/../c → a/c */
export function normalize(path: string): string {
  const root = path.match(/^\/\/(?=[^/])|^\/?/)![0]; // en Windows, "//servidor/carpeta" está en otra computadora
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === ".." && parts.length && parts.at(-1) !== "..") parts.pop();
    else if (part !== ".." || !root) parts.push(part);
  }
  return root + parts.join("/");
}

function parseFile(source: string, file: string): Pick<ReturnType<typeof parse>, "ast" | "diagnostics"> {
  try {
    return parse(source, file);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return { diagnostics: [tooNested(new Map([[file, source]]))] };
  }
}

/** Una expresión con miles de niveles agota la pila: se señala la línea más larga. */
export function tooNested(sources: Map<string, string>): Diagnostic {
  let [longest, location]: [number, SourceLocation | undefined] = [-1, undefined];
  for (const [file, source] of sources) {
    source.split(/\r\n?|\n/).forEach((text, i) => {
      if (text.length <= longest) return;
      longest = text.length;
      location = { file, line: i + 1, column: 1, endLine: i + 1, endColumn: 2 };
    });
  }
  return { code: "N205", message: "la expresión es demasiado larga o anidada", help: "dividila en varios datos", location: location! };
}

/**
 * Escribe, en eterNova, la acción que recibe cada pedido y elige la ruta. Prueba primero
 * las más precisas: "/ver/nuevo" gana sobre "/ver/{id}", estén en el orden que estén.
 * Si ninguna atiende el pedido, busca un archivo en la carpeta publicada.
 */
function dispatcher(routes: ActionNode[], publishes: boolean, web: Module, sources: Map<string, string>): Module {
  const order = (r: ActionNode) => r.route!.path.map(part => part === null ? "1" : "0").join("");
  routes.sort((a, b) => order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0);
  const quote = (text: string) => `"${text.replace(/["\\{}]/g, "\\$&")}"`;

  const source = [
    'usar _Crudo, _Salida, _leer, _coincide, _enviar, _sin_ruta, _publicado de "web"', "",
    "acción _despachar(crudo: _Crudo) devuelve _Salida:",
    "  fijo p = _leer(crudo)",
    "  dato respuesta = p.rechazo",
    "  dato métodos: lista de texto = []",
    ...routes.flatMap(({ route, params }, i) => [
      "  si no hay respuesta:",
      `    si hay v = _coincide(p.partes, [${route!.path.map(part => part === null ? "nada" : quote(part)).join(", ")}]):`,
      `      si p.pedido.método == "${route!.method}":`,
      "        intentar:",
      `          devolver _enviar(_ruta${i}(${["p.pedido", ...params.slice(1).map((_, n) => `v[${n}]`)].join(", ")}), p)`,
      "        si falla motivo:",
      "          _respuesta_inválida(motivo)",
      `      agregar "${route!.method}" a métodos`
    ]),
    ...(publishes ? ["  si no hay respuesta:", "    cambiar respuesta a _publicado(p, crudo)"] : []),
    // Lo único que acá puede fallar es que borren el archivo justo antes de mandarlo.
    "  devolver _enviar(respuesta si falta _sin_ruta(métodos, p, crudo), p) si falla _Salida(estado: 404, cabeceras: [], cuerpo: \"\")", ""
  ].join("\n");
  sources.set("servidor", source);
  const { ast, diagnostics } = parse(source, "servidor");
  if (!ast) throw new Error(`el reparto de pedidos no se pudo generar: ${diagnostics[0].message}`);

  // Si una respuesta no sirve, el error señala la ruta que la devolvió.
  const complaints = callsTo("_respuesta_inválida", ast);
  routes.forEach((r, i) => { complaints[i].location = r.location; });
  return { file: "servidor", ast, library: true, targets: new Map(ast.uses.map(use => [use, web])), routes };
}

function callsTo(name: string, node: unknown): Expression[] {
  if (typeof node !== "object" || node === null) return [];
  const found = node as Expression;
  return found.kind === "Call" && found.name === name ? [found] : Object.values(node).flatMap(child => callsTo(name, child));
}
