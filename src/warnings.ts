import type { Expression, ProgramNode, Statement } from "./ast/nodes.js";
import { BUILTINS } from "./builtins.js";
import { fold, type Diagnostic, type SourceLocation } from "./diagnostics.js";
import { LIBRARY } from "./stdlib.js";
import { pathOf } from "./types.js";

/** Un dato de adentro de una acción: cuántas veces se lee y cuántas se cambia. */
interface Local { location: SourceLocation; mutable: boolean; reads: number; changes: number }
class Scope {
  /** undefined es un nombre que tapa a otro, pero del que no se avisa: un parámetro, o el de un "por cada". */
  readonly names = new Map<string, Local | undefined>();
  constructor(readonly parent?: Scope) {}
  find(name: string): Local | undefined { return this.names.has(name) ? this.names.get(name) : this.parent?.find(name); }
}

const CALCULATE = ["listas", "textos", "números", "fechas", "json"];
/** Acciones que solo calculan y nunca fallan: usarlas sin mirar lo que dan no hace nada. */
const PURE = new Set([
  ...Object.entries(BUILTINS).filter(([key, b]) => !b.internal && !b.fails && !key.startsWith("preguntar") && (!b.from || CALCULATE.includes(b.from))).map(([key]) => key),
  ...CALCULATE.flatMap(part => [...LIBRARY[part].matchAll(/^acción ([\p{L}][\p{L}\p{Nd}_]*).* devuelve (?!.* o falla:).*:$/gmu)].map(m => fold(m[1])))
]);

/** Lo que anda, pero seguro no era la idea. Recibe el programa recién leído, sin revisar. */
export function warnings({ uses, body, typeRefs }: ProgramNode): Diagnostic[] {
  const found: Diagnostic[] = [];
  const warn = (code: string, message: string, location: SourceLocation, help: string) => found.push({ code, message, location, help, warning: true });
  const used = new Set(typeRefs.map(r => r.name));
  const own = new Set(body.flatMap(s => s.kind === "Action" ? [s.name] : []));

  const read = (node: unknown, scope: Scope): void => {
    if (typeof node !== "object" || node === null) return;
    const e = node as Expression;
    if (e.kind === "Name" || e.kind === "Call" || e.kind === "Create") {
      used.add(e.name);
      const local = scope.find(e.name);
      if (local) local.reads++;
    }
    if (e.kind === "FromJson") used.add("de_json");
    if (e.kind === "Lambda") {
      const inner = new Scope(scope);
      for (const p of e.params) inner.names.set(p.name, undefined);
      read(e.body, inner);
      return;
    }
    for (const child of Object.values(node)) read(child, scope);
  };
  /** Cambiar un dato no es usarlo, pero para llegar a xs[i] se usa la i. */
  const change = (target: Expression, scope: Scope): void => {
    const { root, steps } = pathOf(target);
    const local = scope.find(root);
    if (local) local.changes++;
    for (const step of steps) if (step.kind === "Index") read(step.index, scope);
  };

  /** "names" son los que crea el bloque mismo. */
  const block = (statements: Statement[], parent: Scope, names: string[] = []): void => {
    const scope = new Scope(parent);
    for (const name of names) scope.names.set(name, undefined);
    for (const s of statements) statement(s, scope);
    const out = statements.findIndex(s => ["Return", "Fail", "Break", "Continue"].includes(s.kind));
    const lost = out >= 0 ? statements[out + 1] : undefined;
    if (lost) warn("N602", "esto nunca se ejecuta", lost.location, "la instrucción de arriba ya sale de acá: sacalo, o ponelo antes");
    for (const [name, local] of scope.names) {
      if (!local || name.startsWith("_")) continue;
      if (!local.reads) warn("N601", `"${name}" no se usa`, local.location, 'sacalo; si es a propósito, ponele un nombre que empiece con "_"');
      else if (local.mutable && !local.changes) warn("N603", `"${name}" nunca cambia: puede ser fijo`, local.location, `declaralo con "fijo": así, si alguien lo cambia sin querer, hay un error`);
    }
  };
  const statement = (s: Statement, scope: Scope): void => {
    switch (s.kind) {
      case "Declare":
        read(s.value, scope);
        scope.names.set(s.name, { location: s.location, mutable: s.mutable, reads: 0, changes: 0 });
        return;
      case "Change": case "Append": read(s.value, scope); change(s.target, scope); return;
      case "Remove": change(s.target, scope); return;
      case "Expression":
        read(s.value, scope);
        if (s.value.kind === "Call" && PURE.has(fold(s.value.name)) && !own.has(s.value.name) && !scope.find(s.value.name)) {
          warn("N601", `el resultado de "${s.value.name}" no se usa`, s.value.location, "solo calcula, no cambia lo que recibe: guardá lo que devuelve, o mostralo");
        }
        return;
      case "If": read(s.condition, scope); block(s.then, scope); if (s.otherwise) block(s.otherwise, scope); return;
      case "IfPresent": read(s.value, scope); block(s.then, scope, [s.name]); if (s.otherwise) block(s.otherwise, scope); return;
      case "Try": block(s.body, scope); block(s.handler, scope, s.error ? [s.error] : []); return;
      case "While": read(s.condition, scope); block(s.body, scope); return;
      case "Repeat": read(s.count, scope); block(s.body, scope); return;
      case "Count": for (const e of [s.from, s.to, s.step]) read(e, scope); block(s.body, scope, [s.name]); return;
      case "ForEach": read(s.list, scope); block(s.body, scope, [s.name, ...(s.valueName ? [s.valueName] : [])]); return;
      case "Match":
        read(s.value, scope);
        for (const c of s.cases) {
          read(c.values, scope);
          for (const { name } of c.options) used.add(name); // puede ser un dato fijo: caso ENTER
          block(c.body, scope, c.binds.map(b => b.name));
        }
        if (s.otherwise) block(s.otherwise, scope);
        return;
      case "Action": read([s.requires, s.ensures, s.params], new Scope()); block(s.body, new Scope(), s.params.map(p => p.name)); return;
      case "Test": read(s.given.map(g => g.value), new Scope()); block(s.body, new Scope()); return;
      default: read(s, scope); // las demás solo tienen expresiones
    }
  };

  // Los datos del nivel principal los puede usar cualquiera, también otro archivo: de esos no se avisa.
  const top = new Scope();
  for (const s of body) {
    statement(s, top);
    top.names.clear();
  }
  for (const { name, location } of uses.flatMap(u => u.names)) if (!used.has(name) && !name.startsWith("_")) warn("N601", `"${name}" no se usa`, location, 'sacalo de ese "usar"');
  return found.sort((a, b) => a.location.line - b.location.line || a.location.column - b.location.column);
}
