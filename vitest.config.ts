import { defineConfig } from "vitest/config";

// Algunas pruebas cifran claves de verdad o abren la terminal: en una computadora lenta u ocupada tardan más de los 5 segundos de siempre.
export default defineConfig({ test: { testTimeout: 60_000 } });
