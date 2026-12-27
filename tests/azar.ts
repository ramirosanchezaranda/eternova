/**
 * Inventa programas y comprueba que los dos motores muestren exactamente lo mismo.
 * Busca sobre todo valores que se comparten y se modifican: es donde un compilador se equivoca sin que se note.
 * Necesita Rust.
 *   npm run azar                   10 programas, desde la semilla 1
 *   npm run azar -- 200 50         50 programas, desde la semilla 200
 * Si encuentra una diferencia, muestra la semilla y deja el programa en la carpeta temporal.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, buildNative, NovaError, render } from "../src/index.js";
import { nodeHost } from "../src/node.js";

type Type = "entero" | "texto" | "lista de entero" | "Caja" | "diccionario de texto a lista de entero" | "opcional Caja" | "Forma";
const TYPES: Type[] = ["entero", "texto", "lista de entero", "lista de entero", "Caja", "diccionario de texto a lista de entero", "opcional Caja", "Forma"];
/** "cost": cuántas instrucciones puede llegar a hacer. Evita inventar programas que no terminan nunca. */
interface Action { name: string; takes: Type[]; gives: Type; fails: boolean; cost: number; /** El último parámetro tiene un valor por defecto. */ short: boolean }

export function invent(seed: number): string {
  let state = seed * 2654435761 >>> 0;
  const below = (n: number) => { // xorshift: la misma semilla da siempre el mismo programa
    state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0;
    return state % n;
  };
  const pick = <T>(items: T[]): T => items[below(items.length)];
  const actions: Action[] = [];
  const lines: string[] = ['usar filtrar, convertir, acumular, ordenar, invertir, insertar, buscar_posición, claves, valores de "listas"', "", "acción correr(f: acción() devuelve lista de entero) devuelve lista de entero:", "  devolver corta(f() + f())", "",
    "# Sin esto, una lista que se duplica en cada vuelta no entra en la memoria.", "acción corta(xs: lista de entero) devuelve lista de entero:", "  devolver xs si largo(xs) < 60 si no [largo(xs)]", "", "estructura Caja:", "  n: entero", "  xs: lista de entero = [7]", "",
    "opciones Forma:", "  punto", "  círculo(radio: entero)", "  grupo(partes: lista de entero, caja: Caja)", ""];
  let names = 0;
  let attended = false; // si lo que falla acá está atendido
  let [cost, times] = [0, 1]; // de la acción que se está inventando, y cuántas veces se repite lo de ahora

  type Scope = { name: string; type: Type; free: boolean }[];
  const literal = (type: Type): string => {
    switch (type) {
      case "entero": return String(below(9));
      case "texto": return `"${pick(["a", "ñ", "👍🏽", "", "b c"])}"`;
      case "lista de entero": return `[${Array.from({ length: below(4) }, () => below(9)).join(", ")}]`;
      case "Caja": return `Caja(n: ${below(9)}, xs: ${literal("lista de entero")})`;
      case "opcional Caja": return below(3) ? literal("Caja") : "nada";
      case "Forma": return pick(["Forma.punto", `Forma.círculo(radio: ${below(9)})`, `Forma.grupo(partes: ${literal("lista de entero")}, caja: ${literal("Caja")})`]);
      default: return `{${["a", "b", "c"].slice(0, below(4)).map(k => `"${k}": ${literal("lista de entero")}`).join(", ")}}`;
    }
  };
  /** Datos fijos con un valor escrito. Se declaran al final del programa: tienen que valer desde el principio igual. */
  const start = below(9);
  const fixed: [name: string, type: Type, value: string][] = [["K0", "entero", String(start)], ["K1", "lista de entero", `[K0, ${below(9)}]`], ["K2", "Caja", below(2) ? "Caja(n: K0, xs: K1)" : "Caja(n: K0)"], ["K3", "opcional Caja", pick(["K2", "nada"])], ["K4", "Forma", pick(["Forma.punto", "Forma.círculo(radio: K0)", "Forma.grupo(partes: K1, caja: K2)"])], ["K5", "diccionario de texto a lista de entero", '{"a": K1, "b": []}'], ["K6", "texto", literal("texto")]];
  /** Donde nadie dice qué tipo se espera, "[]", "{}" y "nada" solos no alcanzan para deducirlo. */
  const typed = (type: Type, scope: Scope, depth = 2): string => {
    for (;;) {
      const code = value(type, scope, depth);
      if (!["[]", "{}", "nada"].includes(code)) return code;
    }
  };
  const condition = (scope: Scope): string => {
    const shapes = scope.filter(v => v.type === "Forma").map(v => v.name);
    if (shapes.length && below(2)) return `${pick(shapes)} es ${pick(["punto", "círculo", "grupo"])}`;
    return `${value("entero", scope, 1)} ${pick([">", "<", "==", "!="])} ${value("entero", scope, 1)}`;
  };
  const value = (type: Type, scope: Scope, depth = 2): string => {
    const known = scope.filter(v => v.type === type).map(v => v.name);
    const options: (() => string)[] = known.length ? [() => pick(known), () => pick(known), () => pick(known)] : [];
    options.push(() => literal(type));
    if (depth > 0) {
      const inner = (t: Type) => value(t, scope, depth - 1);
      options.push(() => `(${typed(type, scope, depth - 1)} si ${condition(scope)} si no ${inner(type)})`);
      const callable = actions.filter(a => a.gives === type && (attended || !a.fails) && a.cost * times < 500);
      if (callable.length) {
        const call = () => { const a = pick(callable); cost += a.cost * times; return `${a.name}(${a.takes.slice(0, a.short && below(2) ? -1 : undefined).map(inner).join(", ")})`; };
        options.push(call, call);
      }
      const boxes = scope.filter(v => v.type === "Caja").map(v => v.name);
      if (type === "entero") {
        options.push(() => `(${inner("entero")} ${pick(["+", "-"])} ${inner("entero")})`, () => `largo(${typed("lista de entero", scope, depth - 1)})`);
        if (boxes.length) options.push(() => `${pick(boxes)}.n`);
      }
      if (type === "texto") options.push(() => `"{${typed(pick(["entero", "lista de entero", "Caja"]), scope, depth - 1)}}"`);
      if (type === "lista de entero") {
        if (boxes.length) options.push(() => `${pick(boxes)}.xs`);
        const books = scope.filter(v => v.type === "diccionario de texto a lista de entero").map(v => v.name);
        if (books.length) options.push(() => `(${pick(books)}["${pick(["a", "b"])}"] si falta ${inner("lista de entero")})`, () => `corta(valores(${pick(books)}).acumular([0], con a, b: a + b))`, () => `[largo(claves(${pick(books)}))]`);
      }
      if (type === "lista de entero") {
        const list = () => `(${typed("lista de entero", scope, depth - 1)})`;
        options.push(() => `corta(${typed("lista de entero", scope, depth - 1)} + ${inner("lista de entero")})`, () => `ordenar(${list()})`, () => `invertir(${list()})`);
        options.push(() => `insertar(${list()}, 0, ${inner("entero")})`, () => {
          const outside = attended;
          attended = false; // adentro de una acción corta nadie atiende una falla
          const body = value(type, scope.filter(v => !v.free), depth - 1);
          attended = outside;
          return `correr(con nada: ${body})`;
        });
        const x = `x${names++}`;
        const own: Scope = [...scope, { name: x, type: "entero", free: false }];
        options.push(() => `${list()}.filtrar(con ${x}: ${x} ${pick([">", "<", "!="])} ${value("entero", scope.filter(v => !v.free), 0)})`, () => `${list()}.convertir(con ${x}: ${attended ? x : value("entero", own.filter(v => !v.free), 1)})`);
      }
      if (type === "entero") options.push(() => { const x = `x${names++}`; return `((${typed("lista de entero", scope, depth - 1)}).buscar_posición(con ${x}: ${x} > ${below(9)}) si falta ${below(9)})`; });
      if (type === "entero") options.push(() => `acumular((${typed("lista de entero", scope, depth - 1)}), ${below(9)}, con a, b: (a + b) % 1000)`);
      if (type === "Caja") options.push(() => `Caja(n: ${inner("entero")})`);
      if (type === "Forma") options.push(() => `Forma.grupo(partes: ${inner("lista de entero")}, caja: ${inner("Caja")})`, () => `Forma.círculo(radio: ${inner("entero")})`);
      if (type === "Caja") {
        options.push(() => `Caja(n: ${inner("entero")}, xs: ${inner("lista de entero")})`);
        const maybe = scope.filter(v => v.type === "opcional Caja").map(v => v.name);
        if (maybe.length) options.push(() => `(${pick(maybe)} si falta ${literal("Caja")})`);
      }
    }
    return pick(options)();
  };

  let loops = 0;
  const block = (scope: Scope, indent: string, depth: number, size: number): void => {
    scope = [...scope];
    for (let i = 0; i < size; i++) statement(scope, indent, depth);
    lines.push(`${indent}mostrar "${scope.slice(-4).map(v => `{${v.name}}`).join(" ")}"`);
  };
  const statement = (scope: Scope, indent: string, depth: number): void => {
    cost += times;
    const put = (line: string) => lines.push(indent + line);
    const free = scope.filter(v => v.free);
    const declare = () => {
      const type = pick(TYPES);
      const name = `v${names++}`;
      put(`dato ${name}: ${type} = ${value(type, scope)}`);
      scope.push({ name, type, free: true });
    };
    const kinds: (() => void)[] = [declare, declare];
    if (free.length) kinds.push(...[0, 1, 2].map(() => () => { const v = pick(free); put(`cambiar ${v.name} a ${value(v.type, scope)}`); }));
    const lists = [...free.filter(v => v.type === "lista de entero").map(v => v.name), ...free.filter(v => v.type === "Caja").map(v => `${v.name}.xs`)];
    if (lists.length) {
      kinds.push(...[0, 1, 2].map(() => () => { const l = pick(lists); put(`si largo(${l}) < 10:`); put(`  agregar ${value("entero", scope)} a ${l}`); }));
      kinds.push(() => { const l = pick(lists); put(`si largo(${l}) > 1:`); put(`  cambiar ${l}[1] a ${value("entero", scope)}`); });
      kinds.push(() => { const l = pick(lists); put(`si largo(${l}) > 0:`); put(`  quitar ${l}[0]`); });
    }
    const books = free.filter(v => v.type === "diccionario de texto a lista de entero").map(v => v.name);
    if (books.length) kinds.push(() => put(`cambiar ${pick(books)}["${pick(["a", "b", "z"])}"] a ${value("lista de entero", scope)}`));
    if (depth > 0) {
      kinds.push(() => {
        put(`si ${condition(scope)}:`);
        block(scope, `${indent}  `, depth - 1, 2);
        if (below(2)) { put("si no:"); block(scope, `${indent}  `, depth - 1, 2); }
      });
      kinds.push(() => { put(`repetir ${1 + below(3)} veces:`); times *= 3; loops++; block(scope, `${indent}  `, depth - 1, 2); loops--; times /= 3; });
      if (loops) kinds.push(() => { put(`si ${condition(scope)}:`); put(`  ${pick(["cortar", "seguir", "nada"])}`); });
      kinds.push(() => {
        const name = `v${names++}`;
        put(`por cada ${name} desde ${below(4)} hasta ${below(6)}${pick(["", " de a 2", " de a -1"])}:`);
        times *= 5; loops++;
        block([...scope, { name, type: "entero", free: false }], `${indent}  `, depth - 1, 2);
        times /= 5; loops--;
      });
      const shapes = scope.filter(v => v.type === "Forma").map(v => v.name);
      if (shapes.length) kinds.push(() => {
        const [a, b, c] = [`v${names++}`, `v${names++}`, `v${names++}`];
        put(`según ${pick(shapes)}:`);
        put("  caso punto:");
        block(scope, `${indent}    `, depth - 1, 1);
        put(`  caso círculo(radio: ${a}):`);
        block([...scope, { name: a, type: "entero", free: false }], `${indent}    `, depth - 1, 1);
        if (below(2)) {
          put(`  caso grupo(partes: ${b}, caja: ${c}):`);
          block([...scope, { name: b, type: "lista de entero", free: false }, { name: c, type: "Caja", free: false }], `${indent}    `, depth - 1, 2);
        } else {
          put("  si no:");
          block(scope, `${indent}    `, depth - 1, 1);
        }
      });
      kinds.push(() => {
        put(`según ${value("entero", scope)}:`);
        put(`  caso ${pick(["K0", `K0, ${start + 1}`, `${start + 1}, K0`])}:`);
        block(scope, `${indent}    `, depth - 1, 1);
        put(`  caso ${start + 2}, -1:`);
        block(scope, `${indent}    `, depth - 1, 1);
        put("  si no:");
        block(scope, `${indent}    `, depth - 1, 1);
      });
      kinds.push(() => {
        const name = `v${names++}`;
        const at: Scope = below(2) ? [{ name: `v${names++}`, type: "entero", free: false }] : [];
        put(`por cada ${at.map(v => `${v.name}, `).join("")}${name} en ${typed("lista de entero", scope)}:`);
        times *= 10; loops++;
        block([...scope, ...at, { name, type: "entero", free: false }], `${indent}  `, depth - 1, 2);
        times /= 10; loops--;
      });
      kinds.push(() => {
        const [at, name] = [`v${names++}`, `v${names++}`];
        put(`por cada ${at}, ${name} en ${typed("texto", scope)}:`);
        times *= 10; loops++;
        block([...scope, { name: at, type: "entero", free: false }, { name, type: "texto", free: false }], `${indent}  `, depth - 1, 2);
        times /= 10; loops--;
      });
      const maybe = scope.filter(v => v.type === "opcional Caja").map(v => v.name);
      if (maybe.length) kinds.push(() => {
        const name = `v${names++}`;
        put(`si hay ${name} = ${pick(maybe)}:`);
        block([...scope, { name, type: "Caja", free: false }], `${indent}  `, depth - 1, 2);
      });
      // Desde la comprobación, y mientras nadie la deje en nada, es una Caja más.
      if (maybe.length) kinds.push(() => {
        const name = pick(maybe);
        const known: Scope = scope.map(v => v.name === name ? { ...v, type: "Caja" } : v);
        put(`si no hay ${name}${pick(["", ` o ${name}.n > ${below(9)}`, ` o largo(${name}.xs) == ${below(3)}`])}:`);
        if (loops && below(3) === 0) put(`  ${pick(["cortar", "seguir"])}`);
        else if (known.some(v => v.name === name && v.free)) put(`  cambiar ${name} a ${value("Caja", scope, 1)}`);
        else { put(`  mostrar ${name} si falta ${literal("Caja")}`); put("si no:"); block(known, `${indent}  `, depth - 1, 2); return; }
        for (let i = 0; i < 3; i++) statement(known, indent, depth - 1);
        put(`mostrar "{${name}.n} {${name}.xs} {${value("Caja", known, 1)}}"`);
      });
      if (maybe.length) kinds.push(() => { const v = pick(maybe); put(`mostrar ${v}.n + ${value("entero", scope.map(x => x.name === v ? { ...x, type: "Caja", free: false } : x), 1)} si hay ${v} si no ${value("entero", scope, 1)}`); });
      const failing = actions.filter(a => a.fails && a.cost * times < 500);
      if (failing.length) kinds.push(() => {
        const a = pick(failing);
        cost += a.cost * times;
        const name = `v${names++}`;
        put("intentar:");
        const outside = attended;
        attended = true;
        put(`  dato ${name}: ${a.gives} = ${a.name}(${a.takes.map(t => value(t, scope)).join(", ")})`);
        block([...scope, { name, type: a.gives, free: true }], `${indent}  `, depth - 1, 2);
        attended = outside;
        put(`si falla e${name}:`);
        block([...scope, { name: `e${name}`, type: "texto", free: false }], `${indent}  `, depth - 1, 1);
      });
    }
    pick(kinds)();
  };

  for (let i = 0; i < 12; i++) {
    const action: Action = { name: `a${i}`, takes: Array.from({ length: 1 + below(3) }, () => pick(TYPES)), gives: pick(TYPES), fails: below(3) === 0, cost: 0, short: below(3) === 0 };
    cost = 0;
    const scope: Scope = action.takes.map((type, j) => ({ name: `p${j}`, type, free: false }));
    const last = action.takes.at(-1)!;
    const usual = action.short ? ` = ${pick([literal(last), fixed.find(([, type]) => type === last)![0]])}` : "";
    lines.push(`acción ${action.name}(${scope.map(v => `${v.name}: ${v.type}`).join(", ")}${usual}) devuelve ${action.gives}${action.fails ? " o falla" : ""}:`);
    attended = action.fails;
    const own: Scope = [...fixed.filter(() => below(3) === 0).map(([name, type]) => ({ name, type, free: false })), ...scope];
    for (let k = 0; k < 6; k++) statement(own, "  ", 2);
    if (action.fails) lines.push(`  si ${value("entero", own)} > ${below(6)}:`, `    fallar "falló ${action.name}: {${pick(own).name}}"`);
    lines.push(`  devolver ${value(action.gives, own)}`, "");
    action.cost = cost;
    actions.push(action);
  }
  attended = false;
  actions.forEach((a, i) => {
    const call = `${a.name}(${a.takes.map(literal).join(", ")})`;
    if (a.fails) lines.push("intentar:", `  mostrar "${a.name}: {${call}}"`, `si falla e${i}:`, `  mostrar e${i}`);
    else lines.push(`mostrar "${a.name}: {${call}}"`);
  });
  lines.push(...fixed.map(([name, type, written]) => `fijo ${name}: ${type} = ${written}`));
  return lines.join("\n");
}

function javascript(source: string): string {
  let shown = "";
  const { program, diagnostics, sources } = build(source, "p.nova");
  try {
    program?.run(nodeHost(() => {}, line => { shown += `${line}\n`; }));
  } catch (error) {
    if (!(error instanceof NovaError)) throw error;
    diagnostics.push(error.diagnostic);
  }
  return shown + diagnostics.map(d => `\n${render(d, sources)}\nMás detalle: eternova explicar ${d.code}\n`).join("");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [first, count] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 10)];
  const folder = mkdtempSync(join(tmpdir(), "eternova-azar-"));
  let [same, invalid] = [0, 0];
  for (let seed = first; seed < first + count; seed++) {
    const source = invent(seed);
    const file = join(folder, `${seed}`);
    writeFileSync(`${file}.nova`, source);
    const { rust, diagnostics } = buildNative(source, "p.nova");
    if (!rust) {
      invalid++;
      console.error(`Semilla ${seed}: el programa inventado no pasa la revisión (corregí tests/azar.ts): ${diagnostics[0].message}, línea ${diagnostics[0].location.line} de ${file}.nova`);
      continue;
    }
    writeFileSync(`${file}.rs`, rust);
    const compiled = spawnSync("rustc", ["--edition", "2021", "-A", "warnings", "-C", "debuginfo=0", "-o", `${file}.exe`, `${file}.rs`], { encoding: "utf8" });
    const native = compiled.status === 0 ? spawnSync(`${file}.exe`, { encoding: "utf8", maxBuffer: 1 << 28 }) : { stdout: "", stderr: `rustc lo rechazó:\n${compiled.stderr.slice(0, 2000)}` };
    const [wanted, got] = [javascript(source), native.stdout + native.stderr];
    if (wanted === got) { same++; continue; }
    const [a, b] = [wanted.split("\n"), got.split("\n")];
    const at = a.findIndex((line, i) => line !== b[i]);
    console.error(`✗ Semilla ${seed}: línea ${at + 1} de lo que muestra. Programa: ${file}.nova\n  JavaScript: ${a[at]}\n  nativo:     ${b[at] ?? "(nada)"}`);
  }
  console.log(`${same} de ${count} programas muestran lo mismo en los dos motores`);
  process.exitCode = same === count && invalid === 0 ? 0 : 1;
}
