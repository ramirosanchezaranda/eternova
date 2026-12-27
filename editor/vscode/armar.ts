/**
 * Arma la extensión: junta el código en dos archivos y crea editor/vscode/eternova-<versión>.vsix.
 *   npm run editor
 *   npm run editor:gramatica    solo escribe los colores, en syntaxes/nova.tmLanguage.json
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { grammar } from "./gramatica.js";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
writeFileSync(here("syntaxes/nova.tmLanguage.json"), `${JSON.stringify(grammar(), null, 1)}\n`);
if (process.argv.includes("--gramatica")) process.exit();

const { version } = JSON.parse(readFileSync(here("../../package.json"), "utf8"));
const manifest = readFileSync(here("package.json"), "utf8").replace(/"version": "[^"]*"/, `"version": "${version}"`);
writeFileSync(here("package.json"), manifest); // siempre la misma que la del lenguaje

rmSync(here("dist"), { recursive: true, force: true });
const common = { bundle: true, platform: "node", target: "node22", minify: true, logLevel: "warning" } as const;
await build({ ...common, entryPoints: [here("src/extension.ts")], outfile: here("dist/extension.cjs"), format: "cjs", external: ["vscode"] });
await build({ ...common, entryPoints: [here("../../src/cli.ts")], outfile: here("dist/cli.mjs"), format: "esm" });
copyFileSync(here("../../LICENSE"), here("LICENSE.txt"));

// Con eso se ejecutan los programas desde VS Code: que ande antes de empaquetarlo.
const { stdout, stderr } = spawnSync(process.execPath, [here("dist/cli.mjs"), "--versión"], { encoding: "utf8" });
if (stdout.trim() !== version) throw new Error(`cli.mjs no anda:\n${stdout}${stderr}`);

const { status } = spawnSync("npx", ["--yes", "@vscode/vsce@4.1.1", "package", "--no-dependencies"], { cwd: here("."), stdio: "inherit", shell: process.platform === "win32" });
process.exitCode = status ?? 1;
