import type { ActionNode, Expression, Statement } from "./ast/nodes.js";

/**
 * Busca los datos locales que se usan por última vez. Ahí se puede entregar el valor en vez
 * de compartirlo: si quien lo recibe lo modifica, no hace falta copiarlo.
 *
 * Recorre cada acción de atrás para adelante. "live" son los nombres que todavía se van a
 * usar después de ese punto. Ante la duda, un nombre sigue vivo: lo peor que puede pasar es copiar de más.
 */
export function lastUses(action: ActionNode): Set<Expression> {
  const found = new Set<Expression>();
  const after = new Set<string>(); // lo que miran los "asegura"
  for (const c of action.ensures) names(c.condition, after);
  /** Lo que se usa si algo falla en este punto, y lo que está vivo en el bucle más cercano. */
  let onFail = new Set<string>();
  let loop = new Set<string>();

  const block = (body: Statement[], live: Set<string>): Set<string> => {
    for (const s of [...body].reverse()) live = statement(s, new Set(live));
    return live;
  };

  /** Revisa las expresiones de una instrucción, de la última que se calcula a la primera. */
  const read = (parts: (Expression | undefined)[], live: Set<string>, all = parts): Set<string> => {
    const times = new Map<string, number>();
    for (const e of all) if (e) names(e, undefined, times);
    const visit = (e: Expression): void => {
      switch (e.kind) {
        case "Name":
          // Si se nombra dos veces en la instrucción, puede haber una referencia abierta.
          if (!live.has(e.name) && times.get(e.name) === 1) found.add(e);
          live.add(e.name);
          return;
        case "Lambda": names(e, live); return; // se lleva una copia, y puede llamarse muchas veces
        case "Choose": {
          const before = new Set(live);
          visit(e.otherwise);
          const other = live;
          live = before;
          visit(e.then);
          for (const n of other) live.add(n);
          visit(e.condition);
          return;
        }
        case "IfFails": {
          const outside = onFail;
          visit(e.fallback);
          onFail = new Set([...outside, ...live]);
          visit(e.value);
          onFail = outside;
          return;
        }
        case "Call": case "Apply": case "FromJson": for (const n of onFail) live.add(n);
      }
      for (const child of [...children(e)].reverse()) visit(child); // copia: "reverse" daría vuelta el árbol
    };
    for (const e of [...parts].reverse()) if (e) visit(e);
    return live;
  };

  /** En un bucle todo lo que se nombra puede volver a usarse en la próxima vuelta. */
  const cycle = (body: Statement[], own: string[], live: Set<string>, condition?: Expression): Set<string> => {
    const outside = loop;
    loop = new Set(live);
    names(body, loop);
    if (condition) names(condition, loop);
    for (const n of own) loop.delete(n);
    block(body, loop);
    const all = loop;
    loop = outside;
    return new Set(all);
  };

  const statement = (s: Statement, live: Set<string>): Set<string> => {
    switch (s.kind) {
      case "Declare": live.delete(s.name); return read([s.value], live);
      case "Change":
        if (s.target.kind === "Name") live.delete(s.target.name); // se pisa: el valor anterior no se usa más
        return read([s.value, ...(s.target.kind === "Name" ? [] : [s.target])], live);
      case "Append": return read([s.value, s.target], live);
      case "Remove": return read([s.target], live);
      case "Print": case "Expression": return read([s.value], live);
      case "Expect": names([s.value, s.reason], live); return live; // el valor se muestra si la comprobación no se cumple
      case "Return": return read([s.value], new Set(after));
      case "Fail": return read([s.value], new Set(onFail));
      case "Break": case "Continue": return new Set(loop);
      case "If": return read([s.condition], new Set([...block(s.then, live), ...block(s.otherwise ?? [], live)]));
      case "IfPresent": {
        const then = new Set(block(s.then, live));
        then.delete(s.name);
        return read([s.value], new Set([...then, ...block(s.otherwise ?? [], live)]));
      }
      case "Match": {
        const all = new Set(s.otherwise ? block(s.otherwise, live) : live);
        for (const c of s.cases) {
          const inside = new Set(block(c.body, live));
          for (const b of c.binds) inside.delete(b.name);
          for (const n of inside) all.add(n);
        }
        return read([s.value], all);
      }
      case "Try": {
        const handler = new Set(block(s.handler, live));
        if (s.error) handler.delete(s.error);
        const outside = onFail;
        onFail = handler;
        const result = block(s.body, live);
        onFail = outside;
        return new Set([...result, ...handler]);
      }
      case "While": return cycle(s.body, [], live, s.condition);
      case "Repeat": return read([s.count], cycle(s.body, [], live));
      case "Count": return read([s.from, s.to, s.step], cycle(s.body, [s.name], live));
      case "ForEach": return read([s.list], cycle(s.body, [s.name, s.valueName ?? s.name], live));
      default: return live;
    }
  };

  block(action.body, new Set(after));
  return found;
}

/** Las partes de una expresión, en el orden en que se calculan. */
function children(e: Expression): Expression[] {
  switch (e.kind) {
    case "Template": case "Html": return e.parts.flatMap(p => typeof p === "string" ? [] : "place" in p ? [p.value] : [p as Expression]);
    case "List": return e.items;
    case "Dict": return e.entries.flatMap(x => [x.key, x.value]);
    case "IfMissing": case "IfFails": return [e.value, e.fallback];
    case "Unary": return [e.operand];
    case "Binary": return [e.left, e.right];
    case "Index": return [e.target, e.index];
    case "Field": return [e.target];
    case "Create": return e.fields.map(f => f.value);
    case "Is": case "FromJson": case "Limit": return [e.value];
    case "Call": return e.args;
    case "Apply": return [e.target, ...e.args];
    default: return [];
  }
}

/** Todos los nombres que aparecen, y cuántas veces. */
function names(node: unknown, into?: Set<string>, times?: Map<string, number>): void {
  if (typeof node !== "object" || node === null) return;
  const { kind, name } = node as { kind?: string; name?: string };
  if (kind === "Name") {
    into?.add(name!);
    times?.set(name!, (times.get(name!) ?? 0) + 1);
  }
  for (const child of Object.values(node)) names(child, into, times);
}
