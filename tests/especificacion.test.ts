import { describe, expect, it } from "vitest";
import { sections, tryExample } from "./especificacion.js";

// Las secciones que dicen "✓ Hecho" no pueden volver a romperse. Las demás se miden con: npm run progreso
for (const { id, title, examples } of sections().filter(s => s.done && s.examples.length)) {
  describe(`${id} ${title}`, () => {
    it.each(examples)("línea $line", example => {
      const { wanted, got } = tryExample(example);
      expect(got).toBe(wanted);
    });
  });
}

it("la especificación tiene secciones", () => {
  expect(sections().length).toBeGreaterThan(20);
});
