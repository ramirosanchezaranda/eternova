import type { Module } from "../modules.js";
import type { NovaType, Parameter } from "../ast/nodes.js";
import { Dict, type Struct, type Value } from "../runtime/runtime.js";
import { isDict, isFunction, isList, isOptional, isStruct, limitedType, replace, typeName, within } from "../types.js";

/** La clase que el código generado tiene para una estructura, o para una opción. */
interface Made {
  new (...fields: Value[]): Struct;
  /** Las opciones sin datos son siempre la misma. */
  only?: Struct;
  $defaults?: ((() => Value) | undefined)[];
}

export interface Compiled {
  actions: Record<string, (...args: unknown[]) => Value>;
  structs: Record<string, Made>;
  options: Record<string, Made[]>;
}

/**
 * Pasa valores entre JavaScript y un programa de eterNova. Siempre copia: ninguno de los dos lados
 * puede cambiar lo del otro. Las opciones van como en JSON: "efectivo" o { tarjeta: { cuotas: 3 } }.
 */
export function createBridge(compiled: Compiled, modules: Module[], guard: <T>(work: () => T) => T) {
  const definitions = new Map(modules.flatMap(m => m.ast.body.flatMap(s => s.kind === "Struct" || s.kind === "Union" ? [[s.id, s] as const] : [])));
  /** El tipo de un campo, sabiendo qué son los tipos variables de su dueño. */
  const inside = (type: NovaType, whole: { struct: string; args?: NovaType[] }): NovaType => {
    const { variables } = definitions.get(whole.struct)!;
    return variables.length ? replace(type, Object.fromEntries(variables.map((v, i) => [v, whole.args![i]]))) : type;
  };

  const limited = (value: Value, { type, limits }: Parameter, where: string): Value => {
    if (limits && !within(limits, value)) throw new TypeError(`${where}: tiene que ser ${limitedType(type, limits)}`);
    return value;
  };

  /** Revisa y copia lo que llega de JavaScript. */
  const enter = (value: unknown, type: NovaType, where: string): Value => {
    const wrong = (more = ""): never => { throw new TypeError(`${where}: se esperaba ${typeName(type)}${more}`); };
    if (isOptional(type)) return value === null || value === undefined ? null : enter(value, type.optional, where);
    if (isDict(type)) {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return wrong();
      const entries = value instanceof Map ? [...value] : Object.entries(value).map(([k, v]) => [type.key === "entero" ? Number(k) : k, v]);
      return new Dict(entries.map(([k, v]) => [enter(k, type.key, `${where}: clave`) as string, enter(v, type.value, `${where}[${JSON.stringify(k)}]`)]));
    }
    if (isList(type)) return Array.isArray(value) ? value.map((v, i) => enter(v, type.list, `${where}[${i}]`)) : wrong();
    if (isStruct(type)) {
      const make = (made: Made, params: Parameter[], data: unknown, place: string): Struct => {
        if (typeof data !== "object" || data === null) return wrong();
        const given = new Map(Object.entries(data));
        return new made(...params.map((f, i) => {
          const initial = made.$defaults?.[i];
          return !given.has(f.name) && initial ? initial() : limited(enter(given.get(f.name), inside(f.type, type), `${place}.${f.name}`), f, `${place}.${f.name}`);
        }));
      };
      const definition = definitions.get(type.struct)!;
      if (definition.kind === "Struct") return make(compiled.structs[type.struct], definition.fields, value, where);
      const [name, data] = typeof value === "string" ? [value, undefined] : Object.entries(value ?? {})[0] ?? [];
      const i = definition.options.findIndex(o => o.name === name && o.fields.length > 0 === (data !== undefined));
      if (i < 0) wrong(`: ${definition.options.map(o => o.fields.length ? `{ ${o.name}: { ... } }` : `"${o.name}"`).join(" o ")}`);
      const made = compiled.options[type.struct][i];
      return made.only ?? make(made, definition.options[i].fields, data, `${where}.${name}`);
    }
    if (isFunction(type)) {
      if (typeof value !== "function") return wrong();
      const call = (...args: Value[]) => {
        const result = value(...type.params.map((p, i) => leave(args[i], p)));
        return type.returns === "nada" ? undefined : enter(result, type.returns, `${where}: lo que devuelve`);
      };
      return call as unknown as Value;
    }
    // El html solo se arma adentro de eterNova: así, desde afuera no entra nada sin proteger.
    if (type === "html") throw new TypeError(`${where}: el html no se puede recibir desde JavaScript; pasá un texto`);
    const valid = type === "texto" ? typeof value === "string" : type === "booleano" ? typeof value === "boolean"
      : type === "entero" ? Number.isSafeInteger(value) : Number.isFinite(value);
    return valid ? value as Value : wrong();
  };

  /** Una copia común de un valor de eterNova: los diccionarios salen como Map, y "nada" como null. */
  const leave = (value: Value | undefined, type: NovaType): unknown => {
    if (value === null || value === undefined) return value;
    if (isOptional(type)) return leave(value, type.optional);
    if (isFunction(type)) return callable("la acción", type.params.map((p, i) => ({ name: `valor ${i + 1}`, type: p })), type.returns, value as unknown as (...args: Value[]) => Value);
    if (isDict(type)) return new Map([...value as Dict].map(([k, v]) => [k, leave(v, type.value)]));
    if (isList(type)) return (value as Value[]).map(v => leave(v, type.list));
    if (!isStruct(type)) return value;
    const struct = value as Struct;
    const definition = definitions.get(type.struct)!;
    const fields = definition.kind === "Struct" ? definition.fields : definition.options[struct.$option!].fields;
    const data = Object.fromEntries(fields.map(f => [f.name, leave(struct[`f_${f.name}`] as Value, inside(f.type, type))]));
    return definition.kind === "Struct" ? data : fields.length ? { [struct.$name]: data } : struct.$name;
  };

  /** Una acción de eterNova, para llamarla desde JavaScript. */
  const callable = (name: string, params: { name: string; type: NovaType }[], returns: NovaType, action: (...args: Value[]) => Value) => (...args: unknown[]): unknown => {
    if (args.length !== params.length) throw new TypeError(`${name}: recibe ${params.length} ${params.length === 1 ? "valor" : "valores"} y le pasaste ${args.length}`);
    const values = params.map((p, i) => enter(args[i], p.type, `${name}: ${p.name}`));
    return leave(guard(() => action(...values)), returns);
  };

  return { enter, leave, callable };
}
