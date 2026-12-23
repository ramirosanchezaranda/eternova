#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { build, buildNative, explain, format, NovaError, review, runTests, showProblem, showTests, summary, testHost, type Diagnostic } from "./index.js";
import { nodeHost } from "./node.js";

const USAGE = `Uso:
  eternova <archivo.nova>            ejecuta el programa
  eternova revisar <archivo.nova>    busca errores sin ejecutar, y avisa de lo que parece un descuido
  eternova probar [archivo.nova]     ejecuta las pruebas de un archivo; sin nada, las de toda la carpeta
  eternova formatear [archivo.nova]  deja el código parejo; con --revisar, solo avisa cuáles no lo están
  eternova compilar <archivo.nova>   crea un ejecutable nativo (necesita Rust instalado)
  eternova explicar <código>         explica un error, por ejemplo: explicar N303
  eternova traducir <archivo.nova>   muestra el JavaScript generado; con "rust" al final, el Rust`;

function stop(message: string): never {
  console.error(message);
  process.exit(2);
}

function read(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

/** Crea el ejecutable al lado del programa y devuelve su nombre. */
function compileNative(rust: string, target: string): string {
  const output = target.slice(0, -".nova".length) + (process.platform === "win32" ? ".exe" : "");
  const folder = mkdtempSync(join(tmpdir(), "eternova-"));
  const file = join(folder, "programa.rs");
  writeFileSync(file, rust);
  const result = spawnSync("rustc", ["--edition", "2021", "-C", "opt-level=3", "-C", "codegen-units=1", "-C", "strip=symbols", "-o", resolve(output), file], { encoding: "utf8" });
  if ((result.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") {
    stop("Para compilar hace falta Rust. Se instala desde https://rustup.rs\nMientras tanto podés ejecutar el programa sin compilarlo.");
  }
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`rustc rechazó el código generado (quedó en ${file}):\n${result.stderr}`);
  rmSync(folder, { recursive: true });
  return basename(output);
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
  return (places.length ? places : ["."]).flatMap(place => {
    const info = statSync(place, { throwIfNoEntry: false }) ?? stop(`No existe: ${place}`);
    return info.isDirectory() ? inside(place.replace(/^\.?\/*$|\/+$/, "").replace(/^\.\//, "")) : [place];
  });
}

function test(places: string[]): void {
  const { scrypt } = nodeHost(() => {});
  const reports = novaFiles(places).flatMap(file => {
    const source = read(file) ?? stop(`No se pudo leer el archivo: ${file}`);
    if (!/^prueba\s*"/m.test(source)) return [];
    const report = runTests(source, file, read, () => testHost(scrypt));
    console.log(`${showTests(report)}\n`);
    return [report];
  });
  console.log(summary(reports));
  if (reports.some(r => r.diagnostics.length || r.results.some(t => t.problem))) process.exitCode = 1;
}

function check(source: string, file: string): void {
  const { diagnostics, sources } = review(source, file, read);
  for (const d of diagnostics) console.error(`\n${showProblem(d, sources)}`);
  if (diagnostics.some(d => !d.warning)) process.exitCode = 1;
  else console.log(`Sin errores.${diagnostics.length ? ` ${diagnostics.length} ${diagnostics.length === 1 ? "aviso" : "avisos"}.` : ""}`);
}

function tidy(places: string[], onlyCheck: boolean): void {
  let uneven = 0;
  let broken = false;
  for (const file of novaFiles(places)) {
    const source = read(file) ?? stop(`No se pudo leer el archivo: ${file}`);
    const { code, diagnostics } = format(source, file);
    for (const d of diagnostics) console.error(`\n${showProblem(d, new Map([[file, source]]))}`);
    if (diagnostics.length) broken = true;
    if (code === source) continue;
    uneven++;
    if (!onlyCheck) writeFileSync(file, code);
    console.log(`${onlyCheck ? "Desparejo" : "Formateado"}: ${file}`);
  }
  if (!uneven && !broken) console.log("Todo está parejo.");
  if (broken || (onlyCheck && uneven)) process.exitCode = 1;
}

function main(args: string[]): void {
  const command = ["revisar", "probar", "formatear", "compilar", "explicar", "traducir"].includes(args[0]) ? args.shift() : undefined;
  if (command === "probar") return test(args.map(slashes));
  if (command === "formatear") return tidy(args.filter(a => a !== "--revisar").map(slashes), args.includes("--revisar"));
  const target = args[0] && slashes(args[0]);
  if (!target) stop(USAGE);
  if (command === "explicar") {
    console.log(explain(target) ?? stop(`No existe el error "${target}".`));
    return;
  }
  const source = read(target) ?? stop(`No se pudo leer el archivo: ${target}`);
  if (command === "compilar" && !target.endsWith(".nova")) stop('Para compilar, el archivo tiene que terminar en ".nova".');

  if (command === "revisar") return check(source, target);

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
