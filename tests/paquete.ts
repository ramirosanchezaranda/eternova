/**
 * Arma el paquete igual que lo recibiría cualquiera, lo instala en una carpeta vacía y lo usa.
 *   npm run paquete
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const folder = mkdtempSync(join(tmpdir(), "eternova-paquete-"));
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
let failed = 0;

function check(what: string, ok: boolean, detail: unknown = ""): void {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${what}${ok ? "" : `\n${typeof detail === "string" ? detail : JSON.stringify(detail, null, 2)}`}`);
}

/** En Windows, npm y npx son archivos .cmd, que solo se ejecutan con la terminal en el medio. */
function run(command: string, args: string[], cwd: string, input = ""): { status: number | null; out: string; all: string } {
  const windows = process.platform === "win32";
  const { status, stdout, stderr, error } = spawnSync(command, windows ? args.map(a => `"${a}"`) : args, { cwd, input, encoding: "utf8", shell: windows });
  return { status, out: stdout, all: `${stdout}${stderr}${error ?? ""}` };
}

const packed = run("npm", ["pack", "--json", "--foreground-scripts=false", "--pack-destination", folder], root);
const [pack] = packed.status === 0 ? JSON.parse(packed.out) as { filename: string; size: number; unpackedSize: number; files: { path: string }[] }[] : [];
check("se puede armar", pack !== undefined, packed.all);
check("dist no trae las pruebas: npm test las correría dos veces", !existsSync(join(root, "dist/tests")));
if (pack) {
  check(`pesa menos de 1 MB: ${Math.round(pack.size / 1000)} KB, y ${Math.round(pack.unpackedSize / 1000)} KB instalado`, pack.unpackedSize < 1_000_000);
  const extra = pack.files.map(f => f.path).filter(p => !/^(dist\/src\/.*|package\.json|README\.md|LICENSE)$/.test(p));
  check("no trae nada de más", extra.length === 0, extra);
  check("trae la licencia", pack.files.some(f => f.path === "LICENSE"));

  const home = join(folder, "casa");
  mkdirSync(home);
  writeFileSync(join(home, "package.json"), '{ "private": true, "type": "module" }');
  const installed = run("npm", ["install", "--no-audit", "--no-fund", join(folder, pack.filename)], home);
  check("se instala", installed.status === 0, installed.all);
  const tree = JSON.parse(run("npm", ["ls", "--all", "--json"], home).out) as { dependencies: Record<string, { dependencies?: unknown }> };
  check("no depende de ningún otro", Object.keys(tree.dependencies).join() === "eternova" && !tree.dependencies.eternova.dependencies, tree);

  const use = (args: string[], wanted: string | RegExp, input?: string) => {
    const { status, out, all } = run("npx", ["eternova", ...args], home, input);
    check(`eternova ${args.join(" ")}`, status === 0 && (typeof wanted === "string" ? out === wanted : wanted.test(out)), `terminó con ${status}\n${all}`);
  };
  use(["--versión"], `${version}\n`);
  use(["nuevo", "prueba", "--web"], /^Listo\./);
  use(["nuevo", "saludo"], /^Listo\./);
  use(["probar", "prueba", "saludo"], /\n3 pruebas: 3 bien\n$/);
  use(["revisar"], "Sin errores.\n");
  use(["formatear", "--revisar"], "Todo está parejo.\n");
  use(["saludo/principal.nova"], /, Ñandú 🙂\n$/, "Ñandú 🙂\n");
  writeFileSync(join(home, "a.nova"), 'mostrar "ñ🙂"\n');
  use(["a.nova"], "ñ🙂\n");
  if (spawnSync("rustc", ["--version"]).error) console.log("– sin Rust, no se prueba compilar");
  else {
    use(["compilar", "a.nova"], `Listo: a${process.platform === "win32" ? ".exe" : ""}\n`);
    const { out } = run(join(home, process.platform === "win32" ? "a.exe" : "a"), [], home);
    check("el ejecutable anda", out === "ñ🙂\n", out);
  }
  writeFileSync(join(home, "a.js"), `
    import { build, load } from "eternova";
    import { nodeHost } from "eternova/node";
    const { actions } = load("acción doble(n: entero) devuelve entero:\\n  devolver n * 2");
    console.log(actions.doble(21));
    build('usar existe de "archivos"\\nmostrar existe("a.js")').program.run(nodeHost(console.error));
  `);
  const used = run(process.execPath, ["a.js"], home);
  check("se usa desde JavaScript", used.out === "42\nverdadero\n", used.all);
}
rmSync(folder, { recursive: true });
console.log(failed ? `${failed} mal` : "El paquete está bien.");
process.exit(failed ? 1 : 0);
