import type { ActionNode, Expression, Limits, NovaType, Parameter, ProgramNode, Statement, StructNode, TestNode, UnionNode } from "./ast/nodes.js";
import type { SourceLocation } from "./diagnostics.js";
import { fold } from "./diagnostics.js";

export const isList = (t?: NovaType): t is { list: NovaType } => typeof t === "object" && "list" in t;
export const isDict = (t?: NovaType): t is { key: NovaType; value: NovaType } => typeof t === "object" && "key" in t;
export const isOptional = (t?: NovaType): t is { optional: NovaType } => typeof t === "object" && "optional" in t;
export const isVariable = (t?: NovaType): t is { variable: string } => typeof t === "object" && "variable" in t;
export const isFunction = (t?: NovaType): t is { params: NovaType[]; returns: NovaType } => typeof t === "object" && "params" in t;
export const isStruct = (t?: NovaType): t is { struct: string; args?: NovaType[] } => typeof t === "object" && "struct" in t;
export const isNumber = (t: NovaType) => t === "entero" || t === "decimal" || t === "desconocido";

export function typeName(type: NovaType): string {
  if (isStruct(type)) return type.struct.split("@")[0] + (type.args?.length ? ` de ${type.args.map(typeName).join(" a ")}` : ""); // "Persona@2": otra Persona, de otro archivo
  if (isVariable(type)) return type.variable.replace("'", ""); // la A de la acción que se está llamando: ver "fit"
  if (isFunction(type)) return `acción(${type.params.map(typeName).join(", ")})${type.returns === "nada" ? "" : ` devuelve ${typeName(type.returns)}`}`;
  if (isList(type)) return type.list === "desconocido" ? "lista vacía" : `lista de ${typeName(type.list)}`;
  if (isDict(type)) return type.key === "desconocido" ? "diccionario vacío" : `diccionario de ${typeName(type.key)} a ${typeName(type.value)}`;
  if (isOptional(type)) return type.optional === "desconocido" ? "nada" : `opcional ${typeName(type.optional)}`;
  return type;
}

/** ¿Son el mismo tipo? Lo desconocido (una lista vacía, un error previo) combina con todo. */
export function same(a: NovaType, b: NovaType): boolean {
  if (a === "desconocido" || b === "desconocido") return true;
  if (isList(a)) return isList(b) && same(a.list, b.list);
  if (isDict(a)) return isDict(b) && same(a.key, b.key) && same(a.value, b.value);
  if (isOptional(a)) return isOptional(b) && same(a.optional, b.optional);
  if (isStruct(a)) return isStruct(b) && a.struct === b.struct && (a.args ?? []).every((x, i) => same(x, b.args?.[i] ?? "desconocido"));
  if (isVariable(a)) return isVariable(b) && a.variable === b.variable;
  if (isFunction(a)) return isFunction(b) && a.params.length === b.params.length && a.params.every((p, i) => same(p, b.params[i])) && same(a.returns, b.returns);
  return a === b;
}

/** Cambia cada tipo variable por el que le tocó. */
export function replace(type: NovaType, bound: Record<string, NovaType>): NovaType {
  if (isVariable(type)) return bound[type.variable] ?? type;
  if (isList(type)) return { list: replace(type.list, bound) };
  if (isDict(type)) return { key: replace(type.key, bound), value: replace(type.value, bound) };
  if (isOptional(type)) {
    const optional = replace(type.optional, bound);
    return isOptional(optional) ? optional : { optional };
  }
  if (isStruct(type)) return type.args ? { struct: type.struct, args: type.args.map(a => replace(a, bound)) } : type;
  if (isFunction(type)) return { params: type.params.map(p => replace(p, bound)), returns: replace(type.returns, bound) };
  return type;
}

/** Deduce qué es cada tipo variable comparando lo que se espera con lo que llegó. */
export function learn(expected: NovaType, actual: NovaType, bound: Record<string, NovaType>): void {
  if (isVariable(expected)) {
    const known = bound[expected.variable];
    if (actual !== "desconocido") bound[expected.variable] = known ? unify(known, actual) ?? known : actual;
  } else if (isOptional(expected)) learn(expected.optional, isOptional(actual) ? actual.optional : actual, bound);
  else if (isList(expected) && isList(actual)) learn(expected.list, actual.list, bound);
  else if (isDict(expected) && isDict(actual)) {
    learn(expected.key, actual.key, bound);
    learn(expected.value, actual.value, bound);
  }
  else if (isStruct(expected) && isStruct(actual) && expected.struct === actual.struct) expected.args?.forEach((x, i) => learn(x, actual.args?.[i] ?? "desconocido", bound));
  else if (isFunction(expected) && isFunction(actual)) {
    expected.params.forEach((p, i) => learn(p, actual.params[i] ?? "desconocido", bound));
    learn(expected.returns, actual.returns, bound);
  }
}

/** ¿Este tipo cumple "test", o lo cumple algo de lo que guarda? */
export function involves(type: NovaType, test: (t: NovaType) => boolean): boolean {
  if (test(type)) return true;
  if (isList(type)) return involves(type.list, test);
  if (isDict(type)) return involves(type.key, test) || involves(type.value, test);
  if (isOptional(type)) return involves(type.optional, test);
  if (isStruct(type)) return !!type.args?.some(a => involves(a, test));
  return isFunction(type) && (type.params.some(p => involves(p, test)) || involves(type.returns, test));
}

/** ¿Se puede guardar "actual" donde se espera "expected"? Un entero sirve como decimal, y un valor como opcional. */
export function fits(expected: NovaType, actual: NovaType): boolean {
  return same(expected, actual) || (expected === "decimal" && actual === "entero")
    || (isOptional(expected) && !isOptional(actual) && fits(expected.optional, actual));
}

/** Tipo común de los elementos de una lista, o undefined si no hay. */
export function unify(a: NovaType, b: NovaType): NovaType | undefined {
  if (a === "desconocido") return b;
  if (b === "desconocido") return a;
  if (isOptional(a) || isOptional(b)) {
    const inner = unify(isOptional(a) ? a.optional : a, isOptional(b) ? b.optional : b);
    return inner && { optional: inner };
  }
  if (isList(a) && isList(b)) {
    const list = unify(a.list, b.list);
    return list && { list };
  }
  if (isDict(a) && isDict(b)) {
    const [key, value] = [unify(a.key, b.key), unify(a.value, b.value)];
    return key && value && { key, value };
  }
  if (isStruct(a) && isStruct(b) && a.struct === b.struct && a.args) {
    const args = a.args.map((x, i) => unify(x, b.args![i]));
    return args.every(x => x !== undefined) ? { struct: a.struct, args: args as NovaType[] } : undefined;
  }
  if (same(a, b)) return a;
  return isNumber(a) && isNumber(b) ? "decimal" : undefined;
}

/** ¿Está entre sus límites? "nada" siempre. */
export const within = ({ min, max = Infinity }: Limits, value: unknown): boolean => value === null || value === undefined || (Number(value) >= min && Number(value) <= max);
/** Qué tiene que cumplir, para un error. */
export const limitRule = (name: string, { min, max }: Limits): string => max === undefined ? `"${name}" no puede ser menor que ${min}` : `"${name}" tiene que estar entre ${min} y ${max}`;
/** Lo mismo, para un valor que llega de afuera: "un entero entre 0 y 120". */
export const limitedType = (type: NovaType, { text }: Limits): string => `un ${(isOptional(type) ? type.optional : type) === "entero" ? "entero" : "número"} ${text}`;

export function isComplete(type: NovaType): boolean {
  if (isList(type)) return isComplete(type.list);
  if (isDict(type)) return isComplete(type.key) && isComplete(type.value);
  if (isOptional(type)) return isComplete(type.optional);
  if (isStruct(type)) return !type.args || type.args.every(isComplete);
  return type !== "desconocido";
}

/** ¿Hay un "cortar" que termine el bucle que tiene este bloque? */
function breaks(body: Statement[]): boolean {
  return body.some(s => {
    if (s.kind === "Break") return true;
    if (s.kind === "If" || s.kind === "IfPresent") return breaks(s.then) || breaks(s.otherwise ?? []);
    if (s.kind === "Match") return s.cases.some(c => breaks(c.body)) || breaks(s.otherwise ?? []);
    return s.kind === "Try" && (breaks(s.body) || breaks(s.handler));
  });
}

/** ¿Es "salir(1)", la de la biblioteca? */
const isExit = (s: Statement): boolean => s.kind === "Expression" && s.value.kind === "Call" && !s.value.callee && fold(s.value.name) === "salir";

/** ¿Este bloque termina siempre en "devolver", "fallar" o "salir", o no termina nunca? "jumps": también vale "cortar" o "seguir". */
export function alwaysLeaves(body: Statement[], jumps = false): boolean {
  const leaves = (inside: Statement[]) => alwaysLeaves(inside, jumps);
  return body.some(s => {
    if (s.kind === "Return" || s.kind === "Fail" || isExit(s)) return true;
    if (s.kind === "Break" || s.kind === "Continue") return jumps;
    if (s.kind === "While") return s.condition.kind === "Literal" && s.condition.value === true && !breaks(s.body);
    if (s.kind === "Match") return s.cases.every(c => leaves(c.body)) && (!s.otherwise || leaves(s.otherwise));
    if (s.kind === "If" || s.kind === "IfPresent") return !!s.otherwise && leaves(s.then) && leaves(s.otherwise);
    return s.kind === "Try" && leaves(s.body) && leaves(s.handler);
  });
}

/** ¿Se puede crear una sin tener ya otra? Una opción que se contiene necesita que haya otra que no. */
export function finite(node: UnionNode | StructNode, find: (id: string) => UnionNode | StructNode | undefined, open: ReadonlySet<string> = new Set()): boolean {
  if (open.has(node.id)) return false;
  const inside = new Set(open).add(node.id);
  const ok = (fields: Parameter[]) => fields.every(({ type }) => {
    const next = isStruct(type) ? find(type.struct) : undefined;
    return !next || finite(next, find, inside);
  });
  return node.kind === "Union" ? node.options.some(o => ok(o.fields)) : ok(node.fields);
}

/** ¿Se puede pasar a JSON? Todo menos el html, las acciones y lo que todavía no se sabe qué es. */
export function storable(type: NovaType, find: (id: string) => UnionNode | StructNode | undefined, seen = new Set<string>()): boolean {
  return !involves(type, t => {
    if (t === "html" || isFunction(t)) return true;
    if (!isStruct(t) || seen.has(t.struct)) return false;
    seen.add(t.struct);
    const node = find(t.struct);
    const fields = !node ? [] : node.kind === "Union" ? node.options.flatMap(o => o.fields) : node.fields;
    return fields.some(f => !storable(f.type, find, seen));
  });
}

/**
 * El valor, si está escrito sin cuentas: es lo que puede ir como valor por defecto. Si no, undefined.
 * "find" da lo que tiene escrito un dato fijo, que queda en el lugar de su nombre, y "create", lo que crea un "A()".
 */
export function written(e: Expression, find: (name: string) => Expression | undefined, create: (e: Expression) => Expression | undefined): Expression | undefined {
  const all = <T>(parts: T[], change: (part: T) => T | undefined): T[] | undefined => {
    const changed = parts.map(change);
    return changed.every(part => part !== undefined) ? changed as T[] : undefined;
  };
  switch (e.kind) {
    case "Literal": case "Nothing": return e;
    case "Name": return moved(find(e.name), e.location);
    case "Call": return create(e);
    case "Field": return create(e) ?? (e.target.kind === "Name" && !find(e.target.name) ? e : undefined); // si no existe, al revisarlo se dice
    case "Unary": {
      const operand = written(e.operand, find, create);
      return e.op === "-" && operand?.kind === "Literal" ? { ...e, operand } : undefined;
    }
    case "List": {
      const items = all(e.items, item => written(item, find, create));
      return items && { ...e, items };
    }
    case "Dict": {
      const entries = all(e.entries, x => {
        const [key, value] = [written(x.key, find, create), written(x.value, find, create)];
        return key && value && { key, value };
      });
      return entries && { ...e, entries };
    }
    case "Create": {
      const fields = all(e.fields, f => {
        const value = written(f.value, find, create);
        return value && { ...f, value };
      });
      return fields && { ...e, fields };
    }
  }
}

/** Una copia en otro lugar del programa: si algo está mal, se señala dónde se usa. */
function moved<T>(node: T, location: SourceLocation): T {
  if (Array.isArray(node)) return node.map(n => moved(n, location)) as T;
  if (typeof node !== "object" || node === null) return node;
  return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, key === "location" ? location : moved(child, location)])) as T;
}

/** Un 2 guardado como decimal es un decimal también donde se lo copia. */
export function asStored(type: NovaType, e: Expression): Expression {
  if (isOptional(type)) return asStored(type.optional, e);
  if (type === "decimal" && e.kind === "Literal") return { ...e, decimal: true };
  if (e.kind === "Unary") return { ...e, operand: asStored(type, e.operand) };
  if (e.kind === "List" && isList(type)) return { ...e, items: e.items.map(item => asStored(type.list, item)) };
  if (e.kind === "Dict" && isDict(type)) return { ...e, entries: e.entries.map(x => ({ key: asStored(type.key, x.key), value: asStored(type.value, x.value) })) };
  return e;
}

/** Los nombres que usa una expresión y no define ella misma. */
export function freeNames(node: unknown, own: string[] = [], found = new Set<string>()): Set<string> {
  if (typeof node !== "object" || node === null) return found;
  const { kind, name, params } = node as { kind?: string; name?: string; params?: { name: string }[] };
  if (kind === "Name" && !own.includes(name!)) found.add(name!);
  const inner = kind === "Lambda" ? [...own, ...params!.map(p => p.name)] : own;
  for (const child of Object.values(node)) freeNames(child, inner, found);
  return found;
}

export function hasCall(node: unknown): boolean {
  if (typeof node !== "object" || node === null) return false;
  return ["Call", "Apply"].includes((node as { kind?: string }).kind!) || Object.values(node).some(hasCall);
}

/** Un texto que por su nombre parece una clave: no se muestra en los errores, que suelen quedar guardados. */
export function isSecret({ name, type }: Parameter): boolean {
  return type === "texto" && /clave|contrasena|password|secret|token/.test(fold(name).toLowerCase());
}

export type Step = Expression & { kind: "Index" | "Field" };

/** Separa a.b[0].c en su dato raíz y los pasos para llegar. */
export function pathOf(target: Expression): { root: string; rootNode: Expression; steps: Step[] } {
  const steps: Step[] = [];
  let node = target;
  while (node.kind === "Index" || node.kind === "Field") {
    steps.unshift(node);
    node = node.target;
  }
  if (node.kind !== "Name") throw new Error("destino no modificable");
  return { root: node.name, rootNode: node, steps };
}

/** "2026-12-27 15:30" en milisegundos desde 1970. En las pruebas no hay huso horario. */
export function momentOf(text: string): number | undefined {
  const parts = text.match(/^(\d{4})-(\d\d)-(\d\d)(?: ([01]\d|2[0-3]):([0-5]\d))?$/)?.slice(1).map(n => Number(n ?? 0));
  if (!parts) return;
  const [year, month, day, hour, minute] = parts;
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.getTime() : undefined;
}

/** Una prueba se revisa y se traduce como una acción que puede fallar. Ningún nombre empieza con un número: el suyo no choca con otro. */
export function asAction({ name, body, location }: TestNode, i = 0): ActionNode {
  return { kind: "Action", name, id: `${i}prueba`, variables: [], params: [], returns: "nada", fails: true, requires: [], ensures: [], body, location };
}

/** La acción generada que recibe cada pedido y elige la ruta, si el programa atiende rutas. */
export function dispatcherOf(modules: { ast: ProgramNode; routes?: unknown }[]): ActionNode | undefined {
  return modules.find(m => m.routes)?.ast.body.find(s => s.kind === "Action");
}

/** Lo que no se ejecuta al pasar por ahí. */
export const DEFINITIONS: Statement["kind"][] = ["Action", "Struct", "Union", "Test"];

/**
 * Separa las instrucciones del nivel principal. Los datos fijos con un valor escrito no dependen de nada: van
 * primero. "unready" son los demás que se declaran después de la primera llamada: una acción podría leerlos
 * antes de que tengan valor.
 */
export function splitProgram(program: ProgramNode): { main: Statement[]; unready: Set<string> } {
  const isWritten = (s: Statement): boolean => s.kind === "Declare" && !!s.written;
  const all = program.body.filter(s => !DEFINITIONS.includes(s.kind));
  const main = [...all.filter(isWritten), ...all.filter(s => !isWritten(s))];
  const first = main.findIndex(hasCall);
  const late = first < 0 ? [] : main.slice(first);
  return { main, unready: new Set(late.flatMap(s => s.kind === "Declare" ? [s.name] : [])) };
}
