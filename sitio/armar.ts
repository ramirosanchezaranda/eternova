/**
 * Arma la página en sitio/dist: archivos sueltos, para publicar en cualquier lado.
 *   npm run sitio
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
rmSync(here("dist"), { recursive: true, force: true });
mkdirSync(here("dist/fuentes"), { recursive: true });

const common = { bundle: true, platform: "browser", target: "es2022", format: "iife", minify: true, logLevel: "warning" } as const;
const { outputFiles: [worker] } = await build({ ...common, entryPoints: [here("src/trabajador.ts")], write: false });
const { metafile } = await build({ ...common, entryPoints: [here("src/principal.ts")], outfile: here("dist/principal.js"), define: { WORKER: JSON.stringify(worker.text) }, metafile: true });

// Lo que va adentro de principal.js y no es nuestro se publica con su licencia.
const others = new Set(Object.keys(metafile.inputs).flatMap(path => path.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1] ?? []));
writeFileSync(here("dist/LICENCIAS.txt"), [...others].sort().map(name => {
  const folder = here(`../node_modules/${name}`);
  const license = readdirSync(folder).find(file => /^licen[cs]e/i.test(file));
  if (!license) throw new Error(`${name} no trae su licencia: hay que ver cuál es antes de publicar la página.`);
  return `${name}\n\n${readFileSync(`${folder}/${license}`, "utf8").trim()}\n`;
}).join(`\n${"-".repeat(70)}\n\n`));
for (const file of ["index.html", "estilos.css", "icono.svg", "vista.png"]) copyFileSync(here(file), here(`dist/${file}`));
for (const family of ["next", "mono"]) {
  const from = here(`../node_modules/@fontsource-variable/atkinson-hyperlegible-${family}`);
  copyFileSync(`${from}/files/atkinson-hyperlegible-${family}-latin-wght-normal.woff2`, here(`dist/fuentes/atkinson-hyperlegible-${family}-latin-wght-normal.woff2`));
  writeFileSync(here(`dist/fuentes/LICENCIA-${family}.txt`), readFileSync(`${from}/LICENSE`));
}
console.log(`Listo: sitio/dist. Se puede abrir index.html directamente. principal.js pesa ${Math.round(readFileSync(here("dist/principal.js")).length / 1000)} KB.`);
