import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build, format, memoryFiles, NovaError, review, runTests, testHost } from "../src/index.js";
import { nodeHost } from "../src/node.js";
import { randomFrom } from "../src/runtime/random.js";

const examples = fileURLToPath(new URL("../examples", import.meta.url));
const read = (path: string): string | undefined => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
};
/** Los programas de una carpeta. */
const programs = readdirSync(examples, { recursive: true, encoding: "utf8" }).filter(name => name.endsWith(".nova")).map(name => join(examples, name).replaceAll("\\", "/"));

describe("todos los ejemplos", () => {
  it.each(programs.map(path => [path.slice(examples.length + 1), path]))("%s: sus pruebas dan bien, no tiene avisos y está parejo", (_, path) => {
    const source = read(path)!;
    expect(review(source, path, read).diagnostics).toEqual([]);
    expect(format(source, path).code).toBe(source);
    const { results } = runTests(source, path, read, given => testHost(nodeHost(() => {}).scrypt, given));
    expect(results.filter(r => r.problem)).toEqual([]);
  });
});

it("cada LEEME dice bien cuántas pruebas hay", () => {
  const guides = readdirSync(examples, { recursive: true, encoding: "utf8" }).filter(name => /.[\\/]LEEME\.md$/.test(name));
  expect(guides).toHaveLength(6);
  for (const guide of guides) {
    const folder = dirname(join(examples, guide)).replaceAll("\\", "/");
    const count = programs.filter(p => dirname(p) === folder).reduce((n, p) => n + build(read(p)!, p, read, { tests: true }).program!.tests.length, 0);
    expect(read(join(examples, guide)), guide).toContain(`sus ${count} pruebas`);
  }
});

it("las cuentas de la web de tareas son las del login: si cambia uno, cambia el otro", () => {
  for (const name of ["cuentas", "reglas"]) expect(read(join(examples, `tareas/${name}.nova`))).toBe(read(join(examples, `login/${name}.nova`)));
});

/** Los archivos que deja un programa, para que los encuentre la próxima vez. */
type Disk = ReturnType<typeof memoryFiles>;

/** Usa un programa de la terminal, sin internet: devuelve todo lo que se vio, con las respuestas en su lugar. */
function use(name: string, answers: string[], { disk = memoryFiles(), args = [] as string[], now = Date.UTC(2026, 11, 27, 15) } = {}): string {
  const path = join(examples, name).replaceAll("\\", "/");
  const { program, diagnostics } = build(read(path)!, path, read);
  if (!program) throw new Error(diagnostics.map(d => d.message).join("\n"));
  let screen = "";
  const left = [...answers];
  try {
    program.run({
      ...nodeHost(d => { screen += `${d.code} ${d.message}\n`; }, line => { screen += `${line}\n`; }),
      files: disk, args, now: () => now, wait() {}, curl: () => ({ problem: "6" }), random: randomFrom(7),
      ask(question) {
        const answer = left.shift();
        screen += `${question} ${answer ?? "(sin respuesta)"}\n`;
        return answer;
      },
      exit: code => { screen += `(sale con ${code})\n`; }
    });
  } catch (error) {
    if (!(error instanceof NovaError)) throw error;
    screen += `${error.diagnostic.code} ${error.diagnostic.message}\n`;
  }
  expect(left).toEqual([]);
  return screen;
}

describe("stock", () => {
  const menu = ["", "  1  Vender", "  2  Ver los productos", "  3  Cargar un producto o cambiarle el precio", "  4  Sumar o corregir stock", "  5  Borrar un producto", "  6  Resumen del día", "  7  Salir"].join("\n");
  const session = (disk: Disk, ...answers: string[]) => use("stock/principal.nova", answers, { disk }).replaceAll(`${menu}\n`, "").trimEnd().split("\n");
  const load = (name: string, price: string, count: string, minimum: string) => ["3", name, price, count, minimum];
  const filled = () => {
    const disk = memoryFiles();
    session(disk, ...load("Pan", "900", "5", "3"), ...load("Café molido", "$ 4.500,50", "1", "0"), ...load("Café en grano", "6.000", "3", "0"), "7");
    return disk;
  };

  it("cargar, vender, cerrar, abrir y ver el resumen", () => {
    const disk = filled();
    expect(session(disk, "1", "pan", "3", "", "3", "2", "s", "7")).toEqual([
      "¿Qué hacemos? 1", "¿Qué lleva? (Enter para terminar) pan", "¿Cuántos? 3", "Van $2.700,00.", "¿Qué lleva? (Enter para terminar) ",
      "  1  Efectivo", "  2  Débito", "  3  Crédito", "  4  Transferencia", "¿Cómo paga? 3", "¿En cuántas cuotas? 2", "",
      "Pan    3 x $900,00  $2.700,00", "Total               $2.700,00", "Crédito, en 2 cuotas", "¿Confirmás la venta? (s/n) s", "Listo.", "Ojo: quedan 2 de Pan, y el mínimo es 3.",
      "¿Qué hacemos? 7", "Hasta luego."
    ]);
    expect(session(disk, "6", "", "7")).toEqual([
      "¿Qué hacemos? 6", "¿De qué día? (Enter para hoy) ", "", "Ventas del domingo 27 de diciembre de 2026", "", "Crédito  $2.700,00", "Total    $2.700,00", "", "Lo más vendido", "Pan  3", "", "Para reponer", "quedan 2 de Pan, y el mínimo es 3", "¿Qué hacemos? 7", "Hasta luego."
    ]);
    expect(session(disk, "6", "26/12/2026", "7")).toContain("No hay ventas del sábado 26 de diciembre de 2026.");
  });
  it("una respuesta que no sirve se vuelve a preguntar", () => {
    expect(session(memoryFiles(), "9", "hola", "3", "Pan", "caro", "1,555", "900", "-1", "5", "tres", "3", "7").filter(line => !/^¿/.test(line))).toEqual([
      "Escribí un número del 1 al 7.", "Eso no es un número entero: escribilo solo con cifras, por ejemplo 1500.", '"caro" no es un precio. Se escribe así: 1500 o 1.500,50', '"1,555" no es un precio. Se escribe así: 1500 o 1.500,50', "Tiene que ser 0 o más.",
      "Eso no es un número entero: escribilo solo con cifras, por ejemplo 1500.", "Guardado: quedan 5 de Pan, a $900,00.", "Hasta luego."
    ]);
  });
  it("avisa que no alcanza al agregarlo, aunque esté repartido", () => {
    const disk = filled();
    const before = disk.all()["negocio.json"];
    expect(session(disk, "1", "pan", "3", "PAN", "3", "queso", "cafe", "2", "2", "", "1", "n", "7").filter(line => /^(Van|No|"|Listo)/.test(line))).toEqual([
      "Van $2.700,00.", "No alcanza: quedan 5 de Pan, y la venta lleva 6.", 'No hay ningún producto con "queso".', "No alcanza: queda 1 de Café molido, y la venta lleva 2.", "No se vendió nada."
    ]);
    expect(disk.all()["negocio.json"]).toBe(before);
  });
  it("corregir, cambiar el precio y borrar", () => {
    const disk = filled();
    expect(session(disk, "4", "pan", "-6", "4", "pan", "-1", "3", "pan", "1.000", "2", "5", "grano", "s", "2", "7").filter(line => !/^(¿|\s+\d)/.test(line))).toEqual([
      "Hoy quedan 5 de Pan.", "No se pueden sacar 6: quedan 5 de Pan.", "Hoy quedan 5 de Pan.", "Ahora quedan 4 de Pan.",
      "Ya está: quedan 4 de Pan, a $900,00. Cambiale el precio y el mínimo; para el stock hay otra opción.", "Guardado: quedan 4 de Pan, a $1.000,00.", "Borrado.",
      "Producto        Precio  Stock", "Café molido  $4.500,50    1  ", "Pan          $1.000,00    4  ", "Hasta luego."
    ]);
  });
  it("si se corta la entrada a mitad de una venta, no queda nada a medias", () => {
    const disk = filled();
    const before = disk.all()["negocio.json"];
    expect(session(disk, "1", "pan", "3").at(-1)).toBe("N405 se terminó la entrada y falta una respuesta");
    expect(disk.all()["negocio.json"]).toBe(before);
  });
});

describe("clima", () => {
  const ask = (disk: Disk, ...args: string[]) => use("clima/clima.nova", [], { disk, args });
  it("sin internet y sin nada guardado termina con código 1, y no crea el archivo", () => {
    const disk = memoryFiles();
    expect(ask(disk, "Córdoba")).toBe("No se pudo saber: no se encontró geocoding-api.open-meteo.com.\n(sale con 1)\n");
    expect(ask(disk)).toBe('¿De qué lugar? Por ejemplo: eternova clima.nova "Buenos Aires"\n(sale con 1)\n');
    expect(disk.all()).toEqual({});
  });
  it("sin comillas también se entiende, y con algo guardado termina bien", () => {
    const copy = { cuándo: Date.UTC(2026, 11, 27, 14, 45) / 1000, lugar: { nombre: "Buenos Aires, Argentina", latitud: -34.6, longitud: -58.4 }, pronóstico: { código: null, temperatura: null, desfase: -10800, días: [] } };
    expect(ask(memoryFiles({ "clima.json": JSON.stringify({ "buenos aires": copy }) }), "Buenos", "Aires")).toBe("Buenos Aires, Argentina\n\nAhora: ?, sin datos.\n\nDatos de Open-Meteo.com (CC BY 4.0)\n");
  });
});

describe("buscar", () => {
  const search = (disk: Disk, ...args: string[]) => use("buscar/buscar.nova", [], { disk, args });
  it("lo que no es de texto se saltea y se cuenta", () => {
    const disk = memoryFiles({ "a/nota.txt": "Una acción", "a/foto.jpg": Uint8Array.of(0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10), "b.bin": Uint8Array.of(0xC3, 1) });
    expect(search(disk, ".", "accion", "--sin-tildes")).toBe("a/nota.txt:1: Una acción\n\n1 línea en 1 archivo.\n2 archivos salteados: no son de texto, o no se pueden leer.\n(sale con 0)\n");
    expect(search(disk, "b.bin", "a")).toBe("No está en ningún archivo.\n1 archivo salteado: no es de texto, o no se puede leer.\n(sale con 1)\n");
    expect(search(disk, "a", "acción", "--sin-tilde")).toMatch(/^No conozco la opción --sin-tilde\.\nSe usa así: .*\n\(sale con 2\)\n$/);
  });
});

describe("preguntas", () => {
  const questions = read(join(examples, "preguntas/preguntas.json"))!;
  const play = (disk: Disk, ...answers: string[]) => use("preguntas/juego.nova", answers, { disk });
  it("las que vienen están bien hechas: diez de cada nivel, con cuatro opciones", () => {
    const all = JSON.parse(questions) as { nivel: string; correcta: string; otras: string[] }[];
    expect(["fácil", "medio", "difícil"].map(level => all.filter(q => q.nivel === level).length)).toEqual([10, 10, 10]);
    expect(all.every(q => q.otras.length === 3)).toBe(true);
    expect(play(memoryFiles({ "preguntas.json": questions }), "5", "6")).toContain("Todavía no jugó nadie.");
  });
  it("una partida entera, y después otra desde lo guardado", () => {
    const disk = memoryFiles({ "preguntas.json": questions });
    const seen = play(disk, "4", ...Array<string>(10).fill("1"), "", "6");
    const [, right, points] = seen.match(/Terminaste: (\d+) de 10 bien, (\d+) punto/)!;
    expect(seen.match(/¡Bien!/g)).toHaveLength(Number(right));
    expect(JSON.parse(disk.all()["mejores.json"])).toEqual([{ nombre: "Alguien", puntos: Number(points), fecha: "27/12/2026" }]);
    expect(play(disk, "5", "6")).toContain("Los mejores\n   1  Alguien  ");
  });
});
