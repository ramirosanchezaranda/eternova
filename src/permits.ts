import type { ActionNode, Expression, Permit, Statement } from "./ast/nodes.js";
import { BUILTINS } from "./builtins.js";
import { fold, type Diagnostic, type SourceLocation } from "./diagnostics.js";
import type { Module } from "./modules.js";
import { pathOf } from "./types.js";

export const PERMITS: Permit[] = ["archivos", "internet", "preguntas"];

/** Qué usa del mundo de afuera una acción de base. */
function permitOf(name: string): Permit | undefined {
  const key = fold(name);
  if (BUILTINS[key]?.from === "archivos" || key === "_marca" || key === "_ubicacion") return "archivos";
  return key === "_curl" ? "internet" : key.startsWith("preguntar") ? "preguntas" : undefined;
}

/** Algo que se usa: un permiso, o un camino a otra parte del programa que puede usar más. */
interface Use { location: SourceLocation; permit?: Permit; to?: string; name?: string }

/** archivos, internet y preguntas; "e" si sigue una "i". */
export const listed = (words: string[]): string => words.reduce((text, w, i) => i === 0 ? w : `${text}${i < words.length - 1 ? ", " : /^h?i/i.test(w) ? " e " : " y "}${w}`, "");

/** Cada acción que dice qué usa tiene que decirlo todo. Necesita el árbol ya revisado, que sabe a quién llama cada llamada. */
export function checkPermits(modules: Module[]): Diagnostic[] {
  const parts = new Map<string, Use[]>();
  const actions = modules.flatMap(m => m.ast.body.filter(s => s.kind === "Action"));
  if (!actions.some(a => a.permits)) return [];

  for (const module of modules) {
    const { body } = module.ast;
    const globals = new Map<string, Statement & { kind: "Declare" }>();
    for (const s of body) if (s.kind === "Declare") globals.set(s.name, s);
    for (const [use, target] of module.targets) for (const { name } of use.names) {
      const shared = target.ast.body.find(s => s.kind === "Declare" && s.name === name);
      if (shared?.kind === "Declare") globals.set(name, shared);
    }

    const read = (node: unknown, uses: Use[]): Use[] => {
      if (typeof node !== "object" || node === null) return uses;
      const e = node as Expression | Statement;
      if (e.kind === "Call") uses.push({ location: e.location, name: e.name, ...(e.callee ? { to: e.callee } : { permit: permitOf(e.name) }) });
      if (e.kind === "ActionValue") uses.push({ location: e.location, to: e.id, name: e.id.split("@")[0] });
      if (e.kind === "Name" && holders.has(e.name)) uses.push({ location: e.location, to: `${module.file}:${e.name}`, name: e.name });
      if (e.kind === "Change" || e.kind === "Append" || e.kind === "Remove") {
        const { root } = pathOf(e.target);
        if (globals.get(root)?.saved) uses.push({ location: e.location, permit: "archivos", name: root });
      }
      for (const child of Object.values(node)) read(child, uses);
      return uses;
    };
    // Un dato del nivel principal puede guardar una acción: quien lo nombra puede llamarla.
    const holders = new Map([...globals].filter(([, s]) => holdsAction(s.value)));
    for (const [name, s] of holders) parts.set(`${module.file}:${name}`, read(s.value, []));
    for (const s of body) if (s.kind === "Action") parts.set(s.id, read([s.requires, s.ensures, s.body], []));
  }

  /** ¿Se llega a ese permiso desde ahí? */
  const reaches = (from: string, permit: Permit, seen: Set<string>): boolean => {
    if (seen.has(from)) return false;
    seen.add(from);
    return !!parts.get(from)?.some(u => u.permit === permit || (u.to !== undefined && reaches(u.to, permit, seen)));
  };

  return actions.flatMap(action => {
    const { permits } = action;
    if (!permits) return [];
    return PERMITS.filter(p => !permits.includes(p)).flatMap(permit => {
      const use = parts.get(action.id)!.find(u => u.permit === permit || (u.to !== undefined && reaches(u.to, permit, new Set([action.id]))));
      return use ? [complaint(action, permits, permit, use)] : [];
    });
  });
}

function complaint({ name }: ActionNode, permits: Permit[], permit: Permit, use: Use): Diagnostic {
  const all = listed(PERMITS.filter(p => p === permit || permits.includes(p)));
  return {
    code: "N312", location: use.location,
    message: `"${name}" ${permits.length ? `dice que usa ${listed(permits)}` : "dice que no usa nada"}, y acá usa ${permit}${use.to ? ` a través de "${use.name}"` : ""}`,
    help: `si está bien que lo use, decilo: usa ${all}; si no, sacá esta parte`
  };
}

function holdsAction(node: unknown): boolean {
  if (typeof node !== "object" || node === null) return false;
  const { kind } = node as Expression;
  return kind === "Lambda" || kind === "ActionValue" || Object.values(node).some(holdsAction);
}
