import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("sitio/estilos.css"), page = read("sitio/index.html"), guide = read("docs/diseno.md");
const root = css.slice(css.indexOf(":root {"), css.indexOf("}\n", css.indexOf(":root {")));
const colors = new Map([...root.matchAll(/--(\S+): (#[0-9a-f]{6});/g)].map(([, name, hex]) => [name, hex.toUpperCase()]));

const light = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

test("los estilos usan solo los colores de la paleta", () => {
  expect(css.replace(root, "").match(/#[0-9a-f]{3,8}\b(?=[^{]*;)|rgba?\(/gi)).toBeNull();
});

test("la página y la guía muestran los colores que se usan", () => {
  const shown = [...page.matchAll(/--color: var\(--(\S+?)\).*?<code>(#\w+)<\/code>/g)];
  expect(shown).toHaveLength(9);
  for (const [, name, hex] of shown) expect(hex, name).toBe(colors.get(name));
  const listed = [...guide.matchAll(/^\| \S+ \| `--(\S+)` \| `(#\w+)` \|/gm)].map(([, name, hex]) => [name, hex]);
  expect(listed).toEqual([...colors]);
});

test("los contrastes que se informan son los reales, y alcanzan para leer", () => {
  const said = [...page.matchAll(/--color: var\(--(\S+?)\).*?Con (\w+), ([\d,]+):1/g)];
  expect(said).toHaveLength(5);
  for (const [, name, text, ratio] of said) {
    const real = contrast(colors.get(name)!, colors.get(text)!);
    expect(real.toFixed(1).replace(".", ","), name).toBe(ratio);
  }
  for (const name of ["blanco", "lapiz", "lavanda", "durazno", "coral"]) expect(contrast(colors.get(name)!, colors.get("carbon")!), name).toBeGreaterThan(4.5);
});
