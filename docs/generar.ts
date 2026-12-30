import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { EXPLANATIONS } from "../src/explain.js";
import { guide } from "../src/guide.js";

export const MANUAL = new URL("./manual.md", import.meta.url);
export const GUIDE = new URL("./ia.md", import.meta.url);

/** Devuelve el manual con la tabla de errores al día. */
export function withErrorTable(manual: string): string {
  const rows = Object.entries(EXPLANATIONS).map(([code, { title }]) => `| ${code} | ${title} |`);
  const table = ["| Código | Significa |", "|---|---|", ...rows].join("\n");
  return manual.replace(/(<!-- errores:inicio -->)[\s\S]*(<!-- errores:fin -->)/, `$1\n${table}\n$2`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(MANUAL, withErrorTable(readFileSync(MANUAL, "utf8")));
  writeFileSync(GUIDE, guide());
}
