#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { suggest } from "./diagnostics.js";
import { build, buildNative, explain, format, guide, NovaError, review, runTests, showProblem, showTests, summary, testHost, type Diagnostic } from "./index.js";
import { makeFolders, nodeHost, replaceFile } from "./node.js";
import { newProject } from "./nuevo.js";
import { textOf } from "./runtime/encoding.js";

const USAGE = `eterNova: un lenguaje de programación en español

  eternova principal.nova             ejecuta un programa
  eternova nuevo tienda               crea la carpeta tienda con un programa para empezar; con --web, una web
  eternova probar                     ejecuta las pruebas de esta carpeta, o las de un archivo: probar precios.nova
  eternova revisar                    busca errores y descuidos en esta carpeta, sin ejecutar; con --json, para otro programa
  eternova formatear                  deja parejo el código de esta carpeta; con --revisar, solo avisa
                                      con --natural o --corto, además lo pasa a esa forma de escribir
  eternova compilar principal.nova    crea un ejecutable (necesita Rust)
  eternova explicar N303              explica un error, con ejemplos
  eternova guía                       todo lo que necesita una IA para escribir eterNova
  eternova traducir principal.nova    muestra el JavaScript que genera; con rust al final, el Rust
  eternova --versión                  dice qué versión es`;

/** El 1.85 es de febrero de 2025. */
const OLDEST_RUST = 85;

function stop(message: string): never {
  console.error(message);
  process.exit(2);
}

function read(path: string): string | undefined {
  try {
    return textOf(readFileSync(path));
  } catch {
    return undefined;
  }
}

/** Qué le falta a Rust para poder compilar, si el problema es ese. */
function missingInRust(problem: string): string | undefined {
  if (/linker `[^`]+` not found|xcrun: error/.test(problem)) {
    return `Rust está instalado, pero le falta el enlazador, que es el que arma el ejecutable.\n${process.platform === "win32"
      ? 'Viene con las herramientas de C++ de Microsoft: https://visualstudio.microsoft.com/visual-cpp-build-tools/\nAl instalarlas, marcá "Desarrollo para el escritorio con C++".'
      : process.platform === "darwin" ? "Se instala con: xcode-select --install" : "En Debian, Ubuntu y parecidos se instala con: sudo apt install gcc"}`;
  }
  if (problem.includes("could not choose a version of rustc")) return "Rust está instalado a medias. Para terminar, ejecutá: rustup default stable";
  const minor = spawnSync("rustc", ["--version"], { encoding: "utf8" }).stdout?.match(/^rustc 1\.(\d+)/)?.[1];
  return minor && Number(minor) < OLDEST_RUST ? `Hace falta Rust 1.${OLDEST_RUST} o uno más nuevo, y este es el 1.${minor}. Para actualizarlo, ejecutá: rustup update` : undefined;
}

/** Crea el ejecutable al lado del programa y devuelve su nombre. */
function compileNative(rust: string, target: string): string {
  const output = target.slice(0, -".nova".length) + (process.platform === "win32" ? ".exe" : "");
  const name = basename(output);
  if (statSync(output, { throwIfNoEntry: false })?.isDirectory()) stop(`No se puede crear "${name}": ya hay una carpeta con ese nombre.\nCambiale el nombre al programa o a la carpeta.`);
  const folder = mkdtempSync(join(tmpdir(), "eternova-"));
  const [file, made] = [join(folder, "programa.rs"), join(folder, "programa.exe")];
  writeFileSync(file, rust);
  const result = spawnSync("rustc", ["--edition", "2021", "-C", "opt-level=3", "-C", "codegen-units=1", "-C", "strip=symbols", "-o", made, file], { encoding: "utf8" });
  const clean = () => rmSync(folder, { recursive: true, force: true });
  if ((result.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") {
    clean();
    stop("Para compilar hace falta Rust. Se instala desde https://rustup.rs\nMientras tanto podés ejecutar el programa sin compilarlo.");
  }
  if (result.error) throw result.error;
  const lacking = result.status === 0 ? undefined : missingInRust(result.stderr);
  if (lacking) {
    clean();
    stop(lacking);
  }
  if (result.status !== 0) throw new Error(`rustc rechazó el código generado (quedó en ${file}):\n${result.stderr}`);
  const draft = `${output}.nuevo`;
  try {
    copyFileSync(made, draft);
    replaceFile(draft, output); // si el de antes está andando, sigue hasta que lo cierren; en Windows no se puede reemplazar
  } catch {
    rmSync(draft, { force: true });
    clean();
    stop(`No se pudo guardar "${name}". Si el programa está abierto, cerralo y probá de nuevo; si no, fijate que tengas permiso para escribir en esa carpeta.`);
  }
  clean();
  return name;
}

/** En Windows, las ubicaciones se muestran igual que en los demás sistemas. */
const slashes = (path: string): string => process.platform === "win32" ? path.replaceAll("\\", "/") : path;

/** Los programas que hay en esos lugares. Una carpeta trae todos los suyos, en orden; sin nada, es la de ahora. */
function novaFiles(places: string[]): string[] {
  const inside = (folder: string): string[] => readdirSync(folder || ".", { withFileTypes: true })
    .sort((a, b) => a.name < b.name ? -1 : 1).flatMap(entry => {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.name.startsWith(".") || entry.name === "node_modules") return [];
      return entry.isDirectory() ? inside(path) : entry.name.endsWith(".nova") ? [path] : [];
    });
  const files = (places.length ? places : ["."]).flatMap(place => {
    const info = statSync(place, { throwIfNoEntry: false }) ?? stop(`No existe: ${place}`);
    return info.isDirectory() ? inside(place.replace(/^\.?\/*$|\/+$/, "").replace(/^\.\//, "")) : [place];
  });
  return files.length ? files : stop(`No hay ningún programa (.nova) en ${places.join(" ni en ") || "esta carpeta"}.`);
}

function test(places: string[]): void {
  const { scrypt } = nodeHost(() => {});
  const reports = novaFiles(places).flatMap(file => {
    const source = read(file) ?? stop(`No se pudo leer el archivo: ${file}`);
    if (!/^(\p{L}+\s+una\s+)?prueba\s*"/mu.test(source)) return [];
    const report = runTests(source, file, read, given => testHost(scrypt, given));
    console.log(`${showTests(report)}\n`);
    return [report];
  });
  console.log(summary(reports));
  if (reports.some(r => r.diagnostics.length || r.results.some(t => t.problem))) process.exitCode = 1;
}

function check(places: string[], json: boolean): void {
  const shown = new Set<string>(); // lo que está mal en un archivo compartido aparece en todos los que lo usan
  const problems: object[] = [];
  let errors = 0;
  for (const file of novaFiles(places)) {
    const { diagnostics, sources } = review(read(file) ?? stop(`No se pudo leer el archivo: ${file}`), file, read);
    for (const d of diagnostics) {
      const text = showProblem(d, sources);
      if (shown.has(text)) continue;
      shown.add(text);
      if (!d.warning) errors++;
      const { file: archivo, line: linea, column: columna, endLine: hasta_linea, endColumn: hasta_columna } = d.location;
      problems.push({ tipo: d.warning ? "aviso" : "error", codigo: d.code, archivo, linea, columna, hasta_linea, hasta_columna, problema: d.message, solucion: d.help });
      if (!json) console.error(`\n${text}`);
    }
  }
  if (errors) process.exitCode = 1;
  if (json) console.log(JSON.stringify({ errores: errors, avisos: problems.length - errors, problemas: problems }));
  else if (!errors) console.log(`Sin errores.${shown.size ? ` ${shown.size} ${shown.size === 1 ? "aviso" : "avisos"}.` : ""}`);
}

function tidy(places: string[], onlyCheck: boolean, style?: "natural" | "corta"): void {
  let uneven = 0;
  let broken = false;
  for (const file of novaFiles(places)) {
    const source = read(file) ?? stop(`No se pudo leer el archivo: ${file}`);
    const { code, diagnostics } = format(source, file, style);
    for (const d of diagnostics) console.error(`\n${showProblem(d, new Map([[file, source]]))}`);
    if (diagnostics.length) broken = true;
    if (code === source) continue;
    uneven++;
    if (!onlyCheck) writeFileSync(file, code);
    console.log(`${style ? onlyCheck ? "Para cambiar" : `En la forma ${style}` : onlyCheck ? "Desparejo" : "Formateado"}: ${file}`);
  }
  if (!uneven && !broken) console.log(style ? `Todo está en la forma ${style}.` : "Todo está parejo.");
  if (broken || (onlyCheck && uneven)) process.exitCode = 1;
}

/** Crea una carpeta con un programa para empezar. Nunca pisa lo que ya había. */
function create(names: string[], web: boolean): void {
  const [name] = names;
  if (names.length > 1) stop(`Un nombre con espacios va entre comillas: eternova nuevo "${names.join(" ")}"`);
  if (name === undefined) stop("Falta decir el nombre, por ejemplo: eternova nuevo tienda");
  if (!/^[\p{L}\p{N}_][\p{L}\p{M}\p{N} ._-]*(?<![ .])$/u.test(name)) stop(`"${name}" no sirve como nombre de una carpeta: usá letras, números, espacios, "-" y "_".`);
  if (existsSync(name) && !(statSync(name).isDirectory() && !readdirSync(name).length)) stop(`"${name}" ya existe y tiene algo adentro. No se tocó nada: elegí otro nombre.`);
  try {
    for (const [path, content] of Object.entries(newProject(name, web))) {
      makeFolders(dirname(join(name, path)));
      writeFileSync(join(name, path), content);
    }
  } catch (error) {
    stop(`No se pudo crear la carpeta "${name}": ${(error as Error).message}`); // sin permiso, disco lleno, un nombre que el sistema no admite
  }
  console.log(`Listo. Para ${web ? "prenderla" : "ejecutarlo"}:\n\n  cd ${name.includes(" ") ? `"${name}"` : name}\n  eternova principal.nova`);
}

/** Está al lado de src; en el paquete ya armado, una carpeta más arriba. */
function version(): string {
  const [text] = ["../package.json", "../../package.json"].flatMap(path => read(fileURLToPath(new URL(path, import.meta.url))) ?? []);
  return JSON.parse(text).version;
}

const COMMANDS = ["nuevo", "probar", "revisar", "formatear", "compilar", "explicar", "traducir", "guía", "guia"];

function main(args: string[]): void {
  const first = args[0]?.normalize();
  if (first === undefined || ["--ayuda", "--help", "-h"].includes(first)) return console.log(USAGE);
  if (["--versión", "--version", "-v"].includes(first)) return console.log(version());
  const command = COMMANDS.includes(first) ? args.shift() : undefined;
  if (command === "nuevo") return create(args.filter(a => a !== "--web"), args.includes("--web"));
  if (command === "probar") return test(args.map(slashes));
  if (command === "revisar") return check(args.filter(a => a !== "--json").map(slashes), args.includes("--json"));
  if (command === "guía" || command === "guia") return console.log(guide().trimEnd());
  if (command === "formatear") {
    const style = args.includes("--natural") ? "natural" : args.includes("--corto") ? "corta" : undefined;
    return tidy(args.filter(a => !["--revisar", "--natural", "--corto"].includes(a)).map(slashes), args.includes("--revisar"), style);
  }
  if (command === "explicar") {
    const code = args[0] ?? stop("Falta decir qué error, por ejemplo: eternova explicar N303");
    return console.log(explain(code) ?? stop(`No existe el error "${code}".`));
  }

  if (!args.length) stop(`Falta decir qué archivo, por ejemplo: eternova ${command} principal.nova`);
  const target = slashes(args[0]);
  const info = statSync(target, { throwIfNoEntry: false });
  if (info?.isDirectory()) {
    const folder = target.replace(/\/+$/, "");
    stop(`"${folder}" es una carpeta. Decí qué programa: eternova ${command ? `${command} ` : ""}${folder}/principal.nova`);
  }
  if (!info && !command && !/[./]/.test(target)) {
    const what = target.startsWith("-") ? "la opción" : "el archivo ni el comando";
    stop(`No existe ${what} "${target}".${target.startsWith("-") ? "" : ` ${suggest(target, COMMANDS) ?? ""}`.trimEnd()}\nLos comandos están en: eternova --ayuda`);
  }
  if (!info) stop(`No existe: ${target}`);
  const source = read(target) ?? stop(`No se pudo leer el archivo: ${target}`);
  if (command === "compilar" && !target.endsWith(".nova")) stop('Para compilar, el archivo tiene que terminar en ".nova".');

  const toNative = command === "compilar" || (command === "traducir" && args[1] === "rust");
  const { diagnostics, sources, rust, program }: ReturnType<typeof build> & { rust?: string } = toNative ? buildNative(source, target, read) : build(source, target, read);
  const report = (d: Diagnostic) => console.error(`\n${showProblem(d, sources)}`);
  diagnostics.forEach(report);
  if (diagnostics.length) process.exitCode = 1;
  else if (rust) console.log(command === "traducir" ? rust : `Listo: ${compileNative(rust, target)}`);
  else if (command === "traducir") console.log(program!.code);
  else {
    try {
      program!.run({
        ...nodeHost(report),
        args: args.slice(1),
        // Espera a que salga todo lo que se mostró: en Windows puede quedar algo en el camino.
        exit: code => { process.exitCode = code; process.stdout.write("", () => process.exit()); }
      });
    } catch (error) {
      if (!(error instanceof NovaError)) throw error;
      report(error.diagnostic);
      process.exitCode = 1;
    }
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error("Esto es un error interno de eterNova, no de tu programa.");
  console.error(error);
  process.exitCode = 70;
}
