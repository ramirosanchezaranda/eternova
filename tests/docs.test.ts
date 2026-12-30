import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GUIDE, MANUAL, withErrorTable } from "../docs/generar.js";
import { fold } from "../src/diagnostics.js";
import { build, buildNative, format, guide, review } from "../src/index.js";
import { RESERVED } from "../src/parser/parser.js";
import { LIBRARY, libraryNames } from "../src/stdlib.js";
import { examples, from, run, start, terminal } from "./ayuda.js";
import { TOOLS } from "./especificacion.js";

const read = (path: string | URL) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const manual = read(MANUAL);
const documents: [name: string, text: string, main?: string][] = [["manual", manual], ["README", read("../README.md")], ["aprender", read("../docs/aprender.md"), "gastos.nova"], ["guía para una IA", guide()]];

for (const [name, text, main] of documents) {
  describe(`ejemplos: ${name}`, () => {
    it.each(examples(text, main))("línea $line", ({ source, answers, files, disk, file, error, output, screen, request, tool }) => {
      if (screen !== undefined) {
        expect(terminal(source, { answers, files, file, disk }).replace(/ +$/gm, "").trim()).toBe(screen.trim());
        return;
      }
      if (tool) {
        expect(TOOLS[tool](source, file)).toBe(output ?? "");
        return;
      }
      if (request) {
        const site = start(source, files, undefined, disk);
        expect(site.visit(request.route, request).body.trimEnd()).toBe(output);
        expect(site.problems).toEqual([]);
        return;
      }
      const { lines, diagnostics } = run(source, { answers, files, file, disk });
      expect(diagnostics.map(d => d.code)).toEqual(error ? [error] : []);
      if (output !== undefined) expect(lines.join("\n")).toBe(output);
      else if (!error) expect(lines, "falta el bloque salida").toEqual([]);
    });
  });
}

it.each(documents)("los ejemplos no dan avisos, y están parejos: %s", (_, text) => {
  for (const { source, line, tool, file, files } of examples(text)) {
    if (tool !== "avisos") expect(review(source, file, from(files)).diagnostics.filter(d => d.warning), `línea ${line}`).toEqual([]);
    if (tool !== "formatear") expect(format(source).code.trimEnd(), `línea ${line}`).toBe(source);
  }
});

it("la tabla de errores está al día (si falla: npm run docs)", () => {
  expect(withErrorTable(manual)).toBe(manual);
});

it("la guía para una IA está al día (si falla: npm run docs)", () => {
  expect(read(GUIDE)).toBe(guide());
  for (const name of Object.keys(LIBRARY)) for (const offered of libraryNames(name)) expect(guide(), offered).toContain(offered);
});

it("la traducción que muestra la guía es la real", () => {
  const guide = read("../docs/como-funciona.md");
  const block = (kind: string) => guide.match(new RegExp("```" + kind + "\\n([\\s\\S]*?)\\n```"))![1];
  expect(build(block("nova")).program!.code).toContain(block("js"));
  expect(buildNative(block("nova")).rust!.replace(/\n+/g, "\n")).toContain(block("rust"));
});

it("los enlaces del índice existen", () => {
  const headings = (level: number) => [...manual.matchAll(new RegExp(`^${"#".repeat(level)} (.*)$`, "gm"))].map(m => m[1].toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").replace(/ /g, "-"));
  const anchors = headings(2);
  const links = (text: string) => [...text.matchAll(/\]\(#(.*?)\)/g)].map(m => m[1]);
  expect(links(manual.split("\n").find(l => l.startsWith("**Contenido"))!)).toEqual(anchors);
  expect(links(manual).filter(l => ![...anchors, ...headings(3)].includes(l))).toEqual([]);
});

it("el manual nombra todas las palabras reservadas y toda la biblioteca", () => {
  const codes = (line: string) => [...line.matchAll(/`([^`]+)`/g)].map(m => m[1]);
  const lineWith = (start: string) => manual.split("\n").find(l => l.startsWith(start))!;
  expect(codes(lineWith("**Palabras reservadas")).map(fold).sort()).toEqual([...RESERVED].sort());
  for (const name of Object.keys(LIBRARY)) expect(codes(lineWith(`| \`"${name}"`)).slice(1).sort()).toEqual(libraryNames(name).sort());
});
