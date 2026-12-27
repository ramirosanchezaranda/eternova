/**
 * Arma la página en sitio/dist: archivos sueltos, para publicar en cualquier lado.
 *   npm run sitio
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
rmSync(here("dist"), { recursive: true, force: true });
mkdirSync(here("dist/fuentes"), { recursive: true });

const common = { bundle: true, platform: "browser", target: "es2022", format: "iife", minify: true, logLevel: "warning" } as const;
const { outputFiles: [worker] } = await build({ ...common, entryPoints: [here("src/trabajador.ts")], write: false });
await build({ ...common, entryPoints: [here("src/principal.ts")], outfile: here("dist/principal.js"), define: { WORKER: JSON.stringify(worker.text) } });
for (const file of ["index.html", "estilos.css", "icono.svg"]) copyFileSync(here(file), here(`dist/${file}`));
for (const family of ["next", "mono"]) {
  const from = here(`../node_modules/@fontsource-variable/atkinson-hyperlegible-${family}`);
  copyFileSync(`${from}/files/atkinson-hyperlegible-${family}-latin-wght-normal.woff2`, here(`dist/fuentes/atkinson-hyperlegible-${family}-latin-wght-normal.woff2`));
  writeFileSync(here(`dist/fuentes/LICENCIA-${family}.txt`), readFileSync(`${from}/LICENSE`));
}
console.log(`Listo: sitio/dist. Se puede abrir index.html directamente. principal.js pesa ${Math.round(readFileSync(here("dist/principal.js")).length / 1000)} KB.`);
