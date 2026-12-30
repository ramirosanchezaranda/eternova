import { fold, pointAt, type SourceLocation } from "../diagnostics.js";
import type { ActionNode, Expression, HtmlValue, Limits, NovaType, Statement, StructNode, UnionNode } from "../ast/nodes.js";
import type { Module } from "../modules.js";
import { dispatcherOf, finite, freeNames, hasCall, isDict, isFunction, isList, isOptional, isSecret, isStruct, isVariable, limitedType, limitRule, pathOf, replace, splitProgram, storable } from "../types.js";
import { lastUses } from "../uses.js";
import { CRYPTO } from "./crypto.js";
import { FORMS } from "./forms.js";
import { JSON_RS } from "./json.js";
import { PRELUDE } from "./prelude.js";
import { SERVER } from "./server.js";

interface Variable { code: string; ready?: string; movable: boolean; /** Marca de que cambió, si es un dato guardado. */ changed?: string }

class Scope {
  readonly names = new Map<string, Variable>();
  constructor(readonly parent?: Scope) {}
  find(name: string): Variable { return this.names.get(name) ?? this.parent!.find(name); }
}

/** Texto entre comillas de Rust. */
function quote(text: string): string {
  return `"${text.replace(/["\\\p{C}\p{Z}]/gu, c => c === " " ? c : c === '"' || c === "\\" ? `\\${c}` : `\\u{${c.codePointAt(0)!.toString(16)}}`)}"`;
}

const usesJson = (node: unknown): boolean => typeof node === "object" && node !== null
  && ((node as { kind?: string }).kind === "FromJson" || !!(node as { saved?: object }).saved || Object.values(node).some(usesJson));

/** Tipos que Rust copia solos. */
function isCopy(type?: NovaType): boolean {
  if (isOptional(type)) return isCopy(type.optional);
  return typeof type !== "object" && type !== "texto" && type !== "html";
}

/** ¿Esta acción recibe el lugar de quien la llama, para señalarlo si algo sale mal? */
const ends = ({ min, max }: Limits): string => `${min}f64, ${max === undefined ? "f64::INFINITY" : `${max}f64`}`;
const takesPlace = (action: ActionNode) => action.requires.length > 0 || !!action.library;

function callsAction(node: unknown): boolean {
  if (typeof node !== "object" || node === null) return false;
  const { kind, callee } = node as { kind?: string; callee?: string };
  return (kind === "Call" && callee !== undefined) || kind === "Apply" || Object.values(node).some(callsAction);
}

/**
 * Traduce un programa ya revisado a Rust. Los datos globales viven en G, que cada
 * acción recibe como "g". Una expresión tiene dos formas: value (un valor propio)
 * y ref (una referencia, para leer sin copiar).
 */
class NativeCompiler {
  private readonly locations: SourceLocation[] = [];
  private readonly actions = new Map<string, ActionNode>();
  private readonly structs = new Map<string, StructNode>();
  private readonly unions = new Map<string, UnionNode>();
  private readonly ids = new Map<string, string>();
  private readonly out: string[] = [];
  private counter = 0;
  private inAction = false;
  /** Cómo se guarda y se recupera cada dato guardado. */
  private readonly saved: { field: string; path: string; l: number | "l" }[] = [];
  private action?: ActionNode;
  /** Qué hacer con una falla en este punto: el más interno al final. */
  private readonly handlers: string[] = [];
  /** Etiquetas de los bucles abiertos: "cortar" adentro de "intentar" necesita decir de cuál sale. */
  private readonly loops: string[] = [];

  program(modules: Module[], sources: Map<string, string>): string {
    for (const { ast } of modules) {
      for (const s of ast.body) {
        if (s.kind === "Action") this.actions.set(s.id, s);
        if (s.kind === "Struct") this.structs.set(s.id, s);
        if (s.kind === "Union") this.unions.set(s.id, s);
      }
    }
    for (const struct of this.structs.values()) this.struct(struct);
    for (const union of this.unions.values()) this.union(union);
    const find = (id: string) => this.structs.get(id) ?? this.unions.get(id);
    const json = modules.some(m => usesJson(m.ast) || (m.library && m.file === "json"));
    if (json) for (const node of [...this.structs.values(), ...this.unions.values()]) if (storable({ struct: node.id }, find)) this.json(node);

    this.saves = modules.some(m => m.ast.body.some(s => s.kind === "Declare" && s.saved));
    const files = new Map(modules.map(module => [module, { globals: new Scope(), ...splitProgram(module.ast) }]));
    this.out.push("#[derive(Default)]", "struct G {", "published: T,", "allowed: L<T>,");
    for (const [module, { globals, main, unready }] of files) {
      for (const [use, target] of module.targets) {
        for (const { name } of use.names) {
          const variable = files.get(target)!.globals.names.get(name);
          if (variable) globals.names.set(name, variable);
        }
      }
      for (const s of main) if (s.kind === "Declare") this.field(s, globals, unready.has(s.name));
    }
    this.out.push("}");
    for (const [{ ast }, { globals }] of files) for (const s of ast.body) if (s.kind === "Action") this.compileAction(s, globals);
    this.out.push("fn run(g: &mut G) {");
    for (const { globals, main } of files.values()) {
      for (const s of main) {
        if (s.kind !== "Declare") {
          this.statement(s, globals);
          if (this.saves) this.out.push("save(g);");
          continue;
        }
        const { code, ready } = globals.find(s.name);
        if (s.saved) {
          const kept = { field: code.slice(2), path: s.saved.path, l: this.at(s.saved.location) };
          this.saved.push(kept);
          this.out.push(`{ let x = keep(${quote(kept.path)}, ${kept.l}, || ${this.value(s.value, globals)}, ${s.limits ? `|x| inside(x, ${ends(s.limits)}, ${quote(limitedType(s.type!, s.limits))}, Seg::Field(""), &mut Vec::new())` : "Ok"}); g.b_${kept.field} = x.clone(); ${code} = x; }`);
        } else this.out.push(`{ let x = ${this.value(s.value, globals)}; ${code} = x; }`);
        if (ready) this.out.push(`${ready} = true;`);
        if (this.saves) this.out.push("save(g);");
      }
    }
    this.out.push("}", "fn save(g: &mut G) {",
      ...this.saved.map(({ field, path, l }) => `if g.d_${field} { store(${quote(path)}, &g.${field}, ${l}); g.b_${field} = g.${field}.clone(); g.d_${field} = false; }`),
      "}", "fn restore(g: &mut G) {", ...this.saved.map(({ field }) => `g.${field} = g.b_${field}.clone(); g.d_${field} = false;`), "}");
    const dispatch = dispatcherOf(modules);
    if (dispatch) this.dispatch(dispatch);

    const table = this.locations.map(l => {
      const { place, excerpt } = pointAt(l, sources);
      return `(${quote(place)}, ${quote(excerpt)}),`;
    });
    const parts = [PRELUDE];
    if (dispatch) parts.push(SERVER, FORMS);
    if (modules.some(m => m.library && ["seguridad", "azar"].includes(m.file))) parts.push(CRYPTO);
    if (json) parts.push(JSON_RS);
    return [...parts, `static LOCATIONS: [(&str, &str); ${table.length}] = [`, ...table, "];", ...this.out, ""].join("\n");
  }

  /** Un dato del nivel principal. */
  private field(s: Statement & { kind: "Declare" }, globals: Scope, unready: boolean): void {
    const field = this.fresh(s.name);
    const variable: Variable = { code: `g.${field}`, movable: false };
    this.out.push(`${field}: ${this.type(s.type ?? s.value.type!)},`);
    if (unready) {
      variable.ready = `g.r_${field}`;
      this.out.push(`r_${field}: bool,`);
    }
    if (s.saved) {
      variable.changed = `g.d_${field}`;
      this.out.push(`b_${field}: ${this.type(s.type!)},`, `d_${field}: bool,`);
    }
    globals.names.set(s.name, variable);
  }

  /** Une el servidor con el programa: el pedido entra y la respuesta sale como estructuras de la biblioteca "web". */
  private dispatch({ id, params, returns }: ActionNode): void {
    const raw = params[0].type as { struct: string };
    const itemOf = (name: string) => this.type((this.structs.get(raw.struct)!.fields.find(f => f.name === name)!.type as { list: NovaType }).list);
    const f = (name: string) => this.id("f", name);
    this.out.push(
      "fn dispatch(g: &mut G, r: Raw) -> Reply {",
      `let pairs = |all: Vec<(String, String)>| Rc::new(all.into_iter().map(|(n, v)| ${itemOf("cabeceras")} { ${f("nombre")}: T::new(n), ${f("valor")}: T::new(v) }).collect());`,
      `let files = r.files.into_iter().map(|u| ${itemOf("subidos")} { ${f("campo")}: T::new(u.field), ${f("nombre")}: T::new(u.name), ${f("tipo")}: T::new(u.kind), ${f("tamaño")}: u.size, ${f("temporal")}: T::new(u.path) }).collect();`,
      `let x = ${this.id("a", id)}(g, ${this.type(raw)} { ${f("método")}: T::new(r.method), ${f("destino")}: T::new(r.target), ${f("cabeceras")}: pairs(r.headers), ${f("campos")}: pairs(r.fields), ${f("subidos")}: Rc::new(files),`,
      `${f("cuerpo")}: T::new(String::from_utf8_lossy(&r.body).into_owned()), ${f("ip")}: T::new(r.ip), ${f("problema")}: r.problem, ${f("carpeta")}: g.published.clone(), ${f("permitidas")}: g.allowed.clone() });`,
      `let x: ${this.type(returns)} = x;`,
      `let headers = x.${f("cabeceras")}.iter().map(|h| (h.${f("nombre")}.s().to_string(), h.${f("valor")}.s().to_string())).collect();`,
      `let path = x.${f("archivo")}.s().to_string();`,
      `let piece = if path.is_empty() { None } else { Some(Piece { path, from: x.${f("desde")} as u64, count: x.${f("cantidad")} as u64 }) };`,
      `Reply { status: x.${f("estado")}, headers, body: x.${f("cuerpo")}.s().to_string(), piece }`,
      "}"
    );
  }

  private saves = false;
  /** Usos en los que un dato local se puede entregar sin copiarlo. */
  private last = new Set<Expression>();

  /** Cómo pasa a JSON una estructura o unas opciones, y cómo se lee. */
  private json(node: StructNode | UnionNode): void {
    const id = this.id("S", node.id);
    const [, uses] = this.generics(node.variables);
    const bounds = node.variables.length ? `<${node.variables.map(v => `${this.id("X", v)}: Val + Json`).join(", ")}>` : "";
    const write = (fields: StructNode["fields"], at: (i: number) => string, level: string) => [
      "let mut first = true; o.push('{');",
      ...fields.map((f, i) => `if !${at(i)}.absent() { key(o, ${level}, &mut first, ${quote(f.name)}); ${at(i)}.to_json(o, next(${level})); }`),
      `close(o, ${level}, first, '}');`
    ].join(" ");
    const read = (f: StructNode["fields"][number]) => f.limits ? `inside(${plain(f)}, ${ends(f.limits)}, ${quote(limitedType(f.type, f.limits))}, Seg::Field(${quote(f.name)}), path)?` : plain(f);
    const plain = (f: StructNode["fields"][number]) => `field(d, ${quote(f.name)}, path, ${f.default ? `Some((|| ${this.value(f.default, new Scope())}) as fn() -> ${this.type(f.type)})` : "None"})?`;
    this.out.push(`impl${bounds} Json for ${id}${uses} {`, "fn to_json(&self, o: &mut String, level: Level) {");
    if (node.kind === "Struct") {
      this.out.push(write(node.fields, i => `self.${this.id("f", node.fields[i].name)}`, "level"), "}",
        "fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<Self, String> {", "let d = object(j, path)?;",
        `Ok(${id} { ${node.fields.map(f => `${this.id("f", f.name)}: ${read(f)}`).join(", ")} })`);
    } else {
      this.out.push("match self {", ...node.options.map((o, i) => o.fields.length
        ? `${id}::O${i}(p) => { let mut one = true; o.push('{'); key(o, level, &mut one, ${quote(o.name)}); { ${write(o.fields, n => `p.${n}`, "next(level)")} } close(o, level, one, '}'); }`
        : `${id}::O${i} => T::S(${quote(o.name)}).show(true, o),`), "}", "}",
      "fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<Self, String> {",
      "let one = match j { J::Obj(d) if d.index.len() == 1 => d.iter().next(), _ => None };",
      "match (j, one) {", ...node.options.map((o, i) => o.fields.length
        ? `(_, Some((name, j))) if name == ${quote(o.name)} => { path.push(Seg::Field(${quote(o.name)})); let d = object(j, path)?; let r = ${id}::O${i}(Rc::new((${o.fields.map(f => `${read(f)},`).join(" ")}))); path.pop(); Ok(r) }`
        : `(J::Str(name), _) if name == ${quote(o.name)} => Ok(${id}::O${i}),`),
      `_ => must(path, ${quote(`una de estas opciones: ${node.options.map(o => o.name).join(", ")}`)}),`, "}");
    }
    this.out.push("}", "}");
  }

  /** "<A: Val>" para definir y "<A>" para usar, o nada. */
  private generics(variables: string[]): [string, string] {
    const names = variables.map(v => this.id("X", v));
    return names.length ? [`<${names.map(n => `${n}: Val`).join(", ")}>`, `<${names.join(", ")}>`] : ["", ""];
  }

  /** Los datos de cada opción van en una tupla compartida: así puede contenerse a sí misma, y copiarla no cuesta. */
  private union(union: UnionNode): void {
    const id = this.id("S", union.id);
    const [bounds, uses] = this.generics(union.variables);
    const o = union.options.map((option, i) => ({ ...option, code: `O${i}` }));
    const find = (x: string) => this.unions.get(x) ?? this.structs.get(x);
    const first = o.find(x => finite({ ...union, options: [x] }, find))!;
    this.out.push("#[derive(Clone, PartialEq)]", `enum ${id}${bounds} {`,
      ...o.map(x => x.fields.length ? `${x.code}(Rc<(${x.fields.map(f => `${this.type(f.type)},`).join(" ")})>),` : `${x.code},`), "}",
      `impl${bounds} Default for ${id}${uses} { fn default() -> Self { ${id}::${first.code}${first.fields.length ? `(Rc::new((${first.fields.map(() => "Default::default(),").join(" ")})))` : ""} } }`,
      `impl${bounds} Show for ${id}${uses} {`, "fn show(&self, _: bool, o: &mut String) {", "match self {",
      ...o.map(x => x.fields.length
        ? `${id}::${x.code}(p) => { ${x.fields.map((f, i) => `o.push_str(${quote(`${i ? ", " : `${x.name}(`}${f.name}: `)}); p.${i}.show(true, o);`).join(" ")} o.push(')'); }`
        : `${id}::${x.code} => o.push_str(${quote(x.name)}),`),
      "}", "}", "}");
  }

  private struct({ id: unique, name, variables, fields }: StructNode): void {
    const id = this.id("S", unique);
    const [bounds, uses] = this.generics(variables);
    this.out.push("#[derive(Clone, PartialEq, Default)]", `struct ${id}${bounds} {`, ...fields.map(f => `${this.id("f", f.name)}: ${this.type(f.type)},`), "}",
      `impl${bounds} Show for ${id}${uses} {`, "fn show(&self, _: bool, o: &mut String) {",
      ...fields.map((f, i) => `o.push_str(${quote(`${i ? ", " : `${name}(`}${f.name}: `)}); self.${this.id("f", f.name)}.show(true, o);`),
      "o.push(')');", "}", "}");
  }

  private compileAction(action: ActionNode, globals: Scope): void {
    this.action = action;
    this.inAction = true;
    this.last = lastUses(action);
    const scope = new Scope(globals);
    const params = action.params.map(p => ({ ...p, code: this.declare(scope, p.name) }));
    const returns = this.type(action.returns);
    const list = ["g: &mut G", ...params.map(p => `${p.code}: ${this.type(p.type)}`), ...(takesPlace(action) ? ["l: usize"] : [])];
    this.out.push(`fn ${this.id("a", action.id)}${this.generics(action.variables)[0]}(${list.join(", ")}) -> ${action.fails ? `Result<${returns}, T>` : returns} {`);
    if (callsAction(action.body) && !action.library) this.out.push(`deep(${quote(action.name)}, ${this.at(action.location)});`);
    for (const c of action.requires) {
      const values = params.map(p => `(${quote(p.name)}, ${isSecret(p) ? '"(oculto)".to_string()' : `shown(&${p.code}, true)`})`).join(", ");
      this.out.push(`if !${this.value(c.condition, scope)} { broken_requires(${quote(action.name)}, ${quote(c.text)}, &[${values}], l) }`);
    }
    // "devolver" sale del bloque 'b, así "asegura" siempre se comprueba.
    this.out.push(`let r: ${returns} = 'b: {`);
    if (action.fails) this.handlers.push("return Err(x)");
    this.block(action.body, scope);
    if (action.fails) this.handlers.pop();
    this.out.push(action.returns === "nada" ? "" : "unreachable!()", "};");
    const after = new Scope(scope);
    after.names.set("resultado", { code: "r", movable: false });
    for (const c of action.ensures) {
      const result = action.returns === "nada" ? "None" : "Some(shown(&r, true))";
      this.out.push(`if !${this.value(c.condition, after)} { broken_ensures(${quote(action.name)}, ${quote(c.text)}, ${result}, ${this.at(c.location)}) }`);
    }
    this.out.push(action.fails ? "Ok(r)" : "r", "}");
    this.inAction = false;
    this.action = undefined;
    this.last = new Set();
  }

  // ---------- instrucciones ----------

  private block(body: Statement[], parent: Scope): void {
    const scope = new Scope(parent);
    for (const s of body) this.statement(s, scope);
  }

  private statement(s: Statement, scope: Scope): void {
    switch (s.kind) {
      case "Declare": {
        const value = this.value(s.value, scope); // antes de declarar: puede usar un global del mismo nombre
        const type = this.type(s.type ?? s.value.type!);
        this.out.push(`let mut ${this.declare(scope, s.name)}: ${type} = ${value};`);
        return;
      }
      case "Change": case "Append": case "Remove": this.modify(s, scope); return;
      case "Print": this.out.push(`print(${this.ref(s.value, scope)});`); return;
      case "Return": {
        if (!s.value) {
          this.out.push("break 'b;");
          return;
        }
        // Un dato local muere al volver: se entrega en vez de copiarse.
        const variable = s.value.kind === "Name" ? scope.find(s.value.name) : undefined;
        const moved = variable?.movable && !this.action!.ensures.length;
        this.out.push(`break 'b ${moved ? this.coerce(this.taken(variable.code, s.value), s.value) : this.value(s.value, scope)};`);
        return;
      }
      case "Fail": this.out.push(`{ let x = ${this.value(s.value, scope)}; ${this.handlers.at(-1)}; }`); return;
      case "If":
        this.out.push(`if ${this.value(s.condition, scope)} {`);
        this.block(s.then, scope);
        this.otherwise(s.otherwise, scope);
        return;
      case "IfPresent": {
        const value = this.value(s.value, scope);
        const inner = new Scope(scope);
        this.out.push(`{ let x = ${value}; if let Some(${this.declare(inner, s.name)}) = x {`);
        this.block(s.then, inner);
        this.otherwise(s.otherwise, scope);
        this.out.push("}");
        return;
      }
      case "Try": {
        // Si algo falla, sale de 'h con el motivo; si no, sale de 't sin pasar por lo que atiende la falla.
        const id = this.counter++;
        const inner = new Scope(scope);
        const error = s.error ? this.declare(inner, s.error) : "_";
        this.out.push(`'t${id}: {`, `let ${error}: T = 'h${id}: {`);
        this.handlers.push(`break 'h${id} x`);
        this.block(s.body, scope);
        this.handlers.pop();
        this.out.push(`break 't${id};`, "};");
        this.block(s.handler, inner);
        this.out.push("}");
        return;
      }
      case "While":
        this.loop(`while ${this.value(s.condition, scope)} {`, s.body, scope);
        return;
      case "Repeat":
        this.loop(`for _ in 0..times(${this.value(s.count, scope)}, ${this.at(s.count.location)}) {`, s.body, scope);
        return;
      case "Count": {
        const inner = new Scope(scope);
        const [from, to] = [this.value(s.from, scope), this.value(s.to, scope)];
        const step = s.step && `step(${this.value(s.step, scope)}, ${this.at(s.step.location)})`;
        const name = this.declare(inner, s.name);
        if (!step) {
          this.out.push(`{ let (a, b) = (${from}, ${to});`);
          this.loop(`for ${name} in a..b + 1 {`, s.body, inner);
        } else {
          // Avanza antes del cuerpo: "seguir" salta directo a la próxima vuelta.
          this.out.push(`{ let (mut n, b, p) = (${from}, ${to}, ${step});`);
          this.loop(`while if p > 0 { n <= b } else { n >= b } { let ${name} = n; n += p;`, s.body, inner);
        }
        this.out.push("}");
        return;
      }
      case "Match": {
        const union = isStruct(s.value.type) ? this.unions.get(s.value.type.struct) : undefined;
        this.out.push(`{ let m = ${this.value(s.value, scope)};`);
        if (union) {
          const id = this.id("S", union.id);
          this.out.push("match &m {");
          for (const c of s.cases) {
            const inner = new Scope(scope);
            const which = c.options.map(o => union.options.findIndex(x => x.name === o.name));
            this.out.push(`${which.map(i => `${id}::O${i}${!union.options[i].fields.length ? "" : c.binds.length ? "(p)" : "(..)"}`).join(" | ")} => {`);
            for (const b of c.binds) this.out.push(`let ${this.declare(inner, b.name)} = p.${union.options[which[0]].fields.findIndex(f => f.name === b.field)}.clone();`);
            this.block(c.body, inner);
            this.out.push("}");
          }
          if (s.otherwise) {
            this.out.push("_ => {");
            this.block(s.otherwise, scope);
            this.out.push("}");
          }
        } else {
          s.cases.forEach((c, i) => {
            const last = i === s.cases.length - 1 && !s.otherwise; // ya se revisó que están todos
            this.out.push(`${i ? "} else " : ""}${last ? "" : `if ${c.values.map(v => `m == ${this.value(v, scope)}`).join(" || ")} `}{`);
            this.block(c.body, new Scope(scope));
          });
          if (s.otherwise) {
            this.out.push(s.cases.length ? "} else {" : "{");
            this.block(s.otherwise, scope);
          }
        }
        this.out.push("} }");
        return;
      }
      case "Break": this.out.push(`break ${this.loops.at(-1)};`); return;
      case "Continue": this.out.push(`continue ${this.loops.at(-1)};`); return;
      case "ForEach": {
        const inner = new Scope(scope);
        const list = this.value(s.list, scope);
        const names = [s.name, ...(s.valueName ? [s.valueName] : [])].map(n => this.declare(inner, n));
        const pattern = names.length > 1 ? `(${names.join(", ")})` : names[0];
        if (names.length > 1 && !isDict(s.list.type)) {
          const [items, item] = s.list.type === "texto" ? ["s().chars()", "one(c)"] : ["iter()", "c.clone()"];
          this.out.push(`{ let x = ${list};`);
          this.loop(`for (i, c) in x.${items}.enumerate() { let ${names[0]} = i as i64; let ${names[1]} = ${item};`, s.body, inner);
        } else if (s.list.type === "texto") {
          this.out.push(`{ let x = ${list};`);
          this.loop(`for c in x.s().chars() { let ${names[0]} = one(c);`, s.body, inner);
        } else {
          this.out.push(`{ let x = ${list};`);
          this.loop(`for ${pattern} in x.iter() { ${names.map(n => `let ${n} = ${n}.clone();`).join(" ")}`, s.body, inner);
        }
        this.out.push("}");
        return;
      }
      case "Expression": this.out.push(`${this.value(s.value, scope)};`); return;
      case "Listen": this.out.push(`let x = ${this.value(s.port, scope)};`, `let y = ${s.address ? this.value(s.address, scope) : 'T::S("127.0.0.1")'};`, `serve(g, x, &y, ${this.at(s.location)});`); return;
      case "Publish": this.out.push(`g.published = publish(${this.value(s.folder, scope)}, ${this.at(s.location)});`); return;
      case "Allow": this.out.push(`let x = ${this.value(s.origin, scope)};`, `allow(&mut g.allowed, x, ${this.at(s.location)});`); return;
      case "Action": case "Struct": case "Union": case "Test": case "Expect": return; // las pruebas usan el motor de JavaScript
    }
  }

  private loop(head: string, body: Statement[], scope: Scope): void {
    const label = `'l${this.counter++}`;
    this.out.push(`${label}: ${head}`);
    this.loops.push(label);
    this.block(body, scope);
    this.loops.pop();
    this.out.push("}");
  }

  private otherwise(body: Statement[] | undefined, scope: Scope): void {
    if (body) {
      this.out.push("} else {");
      this.block(body, scope);
    }
    this.out.push("}");
  }

  private modify(s: Statement & { kind: "Change" | "Append" | "Remove" }, scope: Scope): void {
    const { root, rootNode, steps } = pathOf(s.target);
    const variable = scope.find(root);
    const sure = (e: Expression) => (e.kind === "Name" || e.kind === "Field") && e.known ? "let p = some_mut(p);" : "";
    const check = (this.inAction && variable.ready ? `ready(${variable.ready}, ${quote(root)}, ${this.at(s.target.location)});` : "")
      + (variable.changed ? `${variable.changed} = true;` : "");

    // cambiar x a x + y
    if (s.kind === "Change" && !steps.length && s.value.kind === "Binary" && (s.value.type === "texto" || s.value.type === "html")
      && s.value.left.kind === "Name" && s.value.left.name === root && !s.value.left.known && !hasCall(s.value.right)) {
      this.out.push(`{ ${check} let x = ${this.value(s.value.right, scope)}; grow(&mut ${variable.code}, &x, ${this.at(s.value.location)}); }`);
      return;
    }

    this.out.push("{");
    if (s.kind !== "Remove") this.out.push(`let x = ${this.value(s.value, scope)};`);
    steps.forEach((step, i) => {
      if (step.kind === "Index") this.out.push(`let k${i} = ${this.value(step.index, scope)};`);
    });
    this.out.push(check);
    if (!steps.length && s.kind === "Change") {
      this.out.push(`${variable.code} = x;`, "}");
      return;
    }
    this.out.push(`let p = &mut ${variable.code};${sure(rootNode)}`);
    steps.forEach((step, i) => {
      const last = i === steps.length - 1 && s.kind !== "Append";
      if (step.kind === "Field") {
        const field = `p.${this.id("f", step.name)}`;
        this.out.push(last ? `${field} = x;` : `let p = &mut ${field};${sure(step)}`);
        return;
      }
      const l = this.at(step.index.location);
      if (isDict(step.target.type)) {
        this.out.push(!last ? `let p = need(p, &k${i}, ${l});` : `Rc::make_mut(p).${s.kind === "Remove" ? `remove(&k${i})` : `set(k${i}, x)`};`);
      } else {
        this.out.push(!last ? `let p = at_mut(p, k${i}, ${l});` : s.kind === "Remove" ? `remove_at(p, k${i}, ${l});` : `*at_mut(p, k${i}, ${l}) = x;`);
      }
    });
    if (s.kind === "Append") this.out.push("Rc::make_mut(p).push(x);");
    this.out.push("}");
  }

  // ---------- expresiones ----------

  private value(e: Expression, scope: Scope): string {
    return this.coerce(this.raw(e, scope), e);
  }

  /** Convierte al tipo del lugar donde se guarda: entero a decimal, valor a opcional. */
  private coerce(code: string, e: Expression): string {
    let [type, as] = [e.type, e.as];
    if (!as || !type) return code;
    const wrap = isOptional(as) && !isOptional(type);
    if (isOptional(as) && wrap) as = as.optional;
    if (type === "entero" && as === "decimal") code = `(${code} as f64)`;
    return wrap ? `Some(${code})` : code;
  }

  /** Un dato local que se entrega en vez de copiarse. */
  private taken(code: string, e: Expression): string {
    return e.kind === "Name" && e.known ? `${code}.unwrap()` : code;
  }

  private ref(e: Expression, scope: Scope): string {
    if (this.coerce("", e) !== "") return `(&(${this.value(e, scope)}))`;
    const sure = (ref: string) => (e as { known?: boolean }).known ? `some(${ref})` : ref;
    if (e.kind === "Name") {
      const { code, ready } = scope.find(e.name);
      return this.inAction && ready ? `({ ready(${ready}, ${quote(e.name)}, ${this.at(e.location)}); ${sure(`&${code}`)} })` : sure(`(&${code})`);
    }
    if (e.kind === "Field") return sure(`(&${this.ref(e.target, scope)}.${this.id("f", e.name)})`);
    if (e.kind === "Index" && isList(e.target.type) && !hasCall(e.index)) {
      return `at(${this.ref(e.target, scope)}, ${this.value(e.index, scope)}, ${this.at(e.index.location)})`;
    }
    return `(&(${this.raw(e, scope)}))`;
  }

  /** Referencia que sigue valiendo aunque "later" llame a una acción que modifique los datos. */
  private held(e: Expression, later: Expression | Expression[], scope: Scope): string {
    return hasCall(later) ? `(&(${this.value(e, scope)}))` : this.ref(e, scope);
  }

  private raw(e: Expression, scope: Scope): string {
    switch (e.kind) {
      case "Literal":
        return typeof e.value === "string" ? `T::S(${quote(e.value)})` : typeof e.value === "boolean" ? String(e.value) : `${e.value}${e.decimal ? "f64" : "i64"}`;
      case "Template": {
        const parts = e.parts.map(p => typeof p === "string" ? `o.push_str(${quote(p)});` : `${this.ref(p, scope)}.show(false, &mut o);`);
        return `({ let mut o = String::new(); ${parts.join(" ")} sized(o, ${this.at(e.location)}) })`;
      }
      case "Html": {
        const parts = e.parts.map(p => typeof p === "string" ? `o.push_str(${quote(p)});` : this.htmlValue(p, scope));
        return `({ let mut o = String::new(); ${parts.join(" ")} sized(o, ${this.at(e.location)}) })`;
      }
      case "Name": case "Field": {
        if (e.kind === "Name" && this.last.has(e) && scope.find(e.name).movable && !isCopy(e.type)) return this.taken(scope.find(e.name).code, e);
        const ref = this.ref({ ...e, as: undefined }, scope);
        return isCopy(e.type) ? `(*${ref})` : `${ref}.clone()`;
      }
      case "Index": {
        const l = this.at(e.index.location);
        const index = this.value(e.index, scope);
        const read = (target: string, key: string) => isDict(e.target.type) ? `${target}.get(&${key}).cloned()` : `at(${target}, ${key}, ${l}).clone()`;
        if (hasCall(e.index)) return `({ let c = ${this.value(e.target, scope)}; let i = ${index}; ${read("(&c)", "i")} })`;
        return isDict(e.target.type) ? `(${read(this.ref(e.target, scope), `(${index})`)})` : `(${read(this.ref(e.target, scope), index)})`;
      }
      case "List": return `(Rc::new(vec![${e.items.map(i => this.value(i, scope)).join(", ")}]) as ${this.type(e.type!)})`;
      case "Dict": {
        const { key, value } = e.type as { key: NovaType; value: NovaType };
        return `D::<${this.type(key)}, ${this.type(value)}>::from(vec![${e.entries.map(x => `(${this.value(x.key, scope)}, ${this.value(x.value, scope)})`).join(", ")}])`;
      }
      case "Nothing": return `(None as ${this.type(e.type!)})`;
      case "IfMissing": return `(match ${this.value(e.value, scope)} { Some(x) => x, None => ${this.value(e.fallback, scope)} })`;
      case "IfFails": {
        const label = `'h${this.counter++}`;
        this.handlers.push(`break ${label} Err(x)`);
        const value = this.value(e.value, scope);
        this.handlers.pop();
        return `(match (${label}: { Ok::<${this.type(e.type!)}, T>(${value}) }) { Ok(x) => x, Err(_) => ${this.value(e.fallback, scope)} })`;
      }
      case "Choose": return `(if ${this.value(e.condition, scope)} { ${this.value(e.then, scope)} } else { ${this.value(e.otherwise, scope)} })`;
      case "Unary":
        return e.op === "hay" ? `${this.ref(e.operand, scope)}.is_some()` : `(${e.op === "no" ? "!" : "-"}${this.value(e.operand, scope)})`;
      case "Limit": return `limited(${this.value(e.value, scope)}, ${ends(e.limits)}, ${quote(limitRule(e.name, e.limits))}, ${this.at(e.location)})`;
      case "FromJson": return this.attended(`from_json::<${this.type(e.target)}>(${this.ref(e.value, scope)})`);
      case "Is": {
        const union = this.unions.get((e.value.type as { struct: string }).struct)!;
        const i = union.options.findIndex(o => o.name === e.option);
        return `matches!(${this.ref(e.value, scope)}, ${this.id("S", union.id)}::O${i}${union.options[i].fields.length ? "(..)" : ""})`;
      }
      case "Lambda": {
        // Se lleva una copia de los datos locales que nombra; los globales los lee de "g" en el momento.
        const { params, returns } = e.type as { params: NovaType[]; returns: NovaType };
        const inner = new Scope(scope);
        const taken = [...freeNames(e)].map(n => scope.find(n).code).filter(code => !code.startsWith("g."));
        const names = e.params.map(p => `${this.declare(inner, p.name)},`).join(" ");
        const body = this.value(e.body, inner);
        const deep = hasCall(e.body) ? `deep("", ${this.at(e.location)});` : "";
        return `({ ${taken.map(code => `let ${code} = ${code}.clone();`).join(" ")} F::new(move |g: &mut G, (${names}): (${params.map(p => `${this.type(p)},`).join(" ")})| -> ${this.type(returns)} { ${deep} ${returns === "nada" ? `${body};` : body} }) })`;
      }
      case "ActionValue": {
        const action = this.actions.get(e.id)!;
        const names = action.params.map((_, i) => `p${i}`);
        return `F::new(|g: &mut G, (${names.map(n => `${n},`).join(" ")}): (${action.params.map(p => `${this.type(p.type)},`).join(" ")})| -> ${this.type(action.returns)} { ${this.id("a", e.id)}(${["g", ...names, ...(takesPlace(action) ? [String(this.at(e.location))] : [])].join(", ")}) })`;
      }
      case "Apply": {
        const { params } = e.target.type as { params: NovaType[] };
        const args = e.args.map((a, i) => `let a${i}: ${this.type(params[i])} = ${this.value(a, scope)};`);
        return `({ let f = ${this.value(e.target, scope)}; ${args.join(" ")} f.call(g, (${args.map((_, i) => `a${i},`).join(" ")})) })`;
      }
      case "Create": {
        const { struct } = e.type as { struct: string };
        const union = this.unions.get(struct);
        if (union) {
          const i = union.options.findIndex(o => o.name === e.option);
          const { fields } = union.options[i];
          const args = (e.type as { args?: NovaType[] }).args;
          const path = `${this.id("S", struct)}${args ? `::<${args.map(a => this.type(a)).join(", ")}>` : ""}::O${i}`;
          if (!fields.length) return path;
          // Se calculan en el orden escrito y se guardan en el de la definición.
          const written = e.fields.map(f => `let f${fields.findIndex(x => x.name === f.name)} = ${this.value(f.value, scope)};`).join(" ");
          return `({ ${written} ${path}(Rc::new((${fields.map((_, n) => `f${n},`).join(" ")}))) })`;
        }
        // Rust calcula los campos en el orden escrito.
        return `(${this.type(e.type!).replace("<", "::<")} { ${e.fields.map(f => `${this.id("f", f.name)}: ${this.value(f.value, scope)}`).join(", ")} })`;
      }
      case "Binary": return this.binary(e, scope);
      case "Call": return this.call(e, scope);
    }
  }

  private binary(e: Expression & { kind: "Binary" }, scope: Scope): string {
    if (e.op === "y") return `(${this.value(e.left, scope)} && ${this.value(e.right, scope)})`;
    if (e.op === "o") return `(${this.value(e.left, scope)} || ${this.value(e.right, scope)})`;
    if (e.op === "==" || e.op === "!=") {
      const [left, right] = [this.held(e.left, e.right, scope), this.ref(e.right, scope)];
      return `(*${left} ${e.op} *${right})`;
    }
    const l = this.at(e.location);
    if (e.type === "texto" || e.type === "html") return `cat(${this.held(e.left, e.right, scope)}, ${this.ref(e.right, scope)}, ${l})`;
    if (isList(e.type)) return `joined(${this.held(e.left, e.right, scope)}, ${this.ref(e.right, scope)})`;
    if (e.left.type === "texto") return `(order(${this.held(e.left, e.right, scope)}.s(), ${this.ref(e.right, scope)}.s()) ${e.op} 0)`;
    if (e.type === "entero") {
      const left = this.value(e.left, scope);
      if (e.op === "%") return `(${left} % ${this.integerDivisor(e.right, scope)})`;
      const right = this.value(e.right, scope);
      return e.op === "*" ? `mul(${left}, ${right}, ${l})` : `exact(${left} ${e.op} ${right}, ${l})`;
    }
    if (e.type === "decimal") return `finite(${this.decimal(e, scope)}, ${l})`;
    const mixed = e.left.type !== e.right.type;
    const side = (x: Expression) => mixed ? this.asDecimal(x, scope) : this.value(x, scope);
    return `(${side(e.left)} ${e.op} ${side(e.right)})`;
  }

  /** Un valor adentro del html, protegido según dónde cae. */
  private htmlValue({ value, place }: HtmlValue, scope: Scope): string {
    const ref = this.ref(value, scope);
    if (value.type === "html") return `o.push_str(${ref}.s());`;
    if (isList(value.type)) return `for h in ${ref}.iter() { o.push_str(h.s()) }`;
    const text = value.type === "texto" ? `${ref}.s()` : `&shown(${ref}, false)`;
    return `escape(${place === "dirección" ? `&encoded(${text})` : text}, &mut o);`;
  }

  private asDecimal(e: Expression, scope: Scope): string {
    return e.type === "entero" ? `(${this.value(e, scope)} as f64)` : this.value(e, scope);
  }

  /** Un infinito se propaga por la cuenta: alcanza con comprobar el resultado final y los divisores. */
  private decimal(e: Expression, scope: Scope): string {
    if (e.kind !== "Binary" || e.type !== "decimal") return this.asDecimal(e, scope);
    const left = this.decimal(e.left, scope);
    if (e.op !== "/" && e.op !== "%") return `(${left} ${e.op} ${this.decimal(e.right, scope)})`;
    const right = this.asDecimal(e.right, scope);
    return `(${left} ${e.op} ${e.right.kind === "Literal" && e.right.value !== 0 ? right : `divisor(${right}, ${this.at(e.right.location)})`})`;
  }

  private integerDivisor(e: Expression, scope: Scope): string {
    const code = this.value(e, scope);
    return e.kind === "Literal" && e.value !== 0 ? code : `non_zero(${code}, ${this.at(e.location)})`;
  }

  private call(e: Expression & { kind: "Call" }, scope: Scope): string {
    const action = e.callee && this.actions.get(e.callee);
    if (action) {
      const bound = e.bound ?? {};
      const args = e.args.map((a, i) => `let a${i}: ${this.type(replace(action.params[i].type, bound))} = ${this.value(a, scope)};`);
      const types = action.variables.length ? `::<${action.variables.map(v => this.type(bound[v])).join(", ")}>` : "";
      const names = ["g", ...args.map((_, i) => `a${i}`), ...(takesPlace(action) ? [String(this.at(e.location))] : [])];
      const code = `({ ${args.join(" ")} ${this.id("a", action.id)}${types}(${names.join(", ")}) })`;
      return action.fails ? this.attended(code) : code;
    }
    const l = this.at(e.location);
    const [first, second, third] = e.args;
    const text = () => this.ref(first, scope);
    /** Antes de esperar algo de afuera se guarda: puede ser el último momento. */
    const waiting = (code: string) => this.saves ? `({ save(g); ${code} })` : code;
    switch (fold(e.name)) {
      case "largo":
        return first.type === "texto" ? `(${text()}.s().chars().count() as i64)` : isDict(first.type) ? `(${text()}.index.len() as i64)` : `(${text()}.len() as i64)`;
      case "contiene": {
        const [where, what] = [this.held(first, second, scope), this.ref(second, scope)];
        return first.type === "texto" ? `${where}.s().contains(${what}.s())` : isDict(first.type) ? `${where}.index.contains_key(${what})` : `${where}.contains(${what})`;
      }
      case "minusculas": return `T::new(${text()}.s().to_lowercase())`;
      case "recortar": return `T::new(trim(${text()}.s()).to_string())`;
      case "redondear": return `round(${this.value(first, scope)}, ${l})`;
      case "cociente": return `(${this.value(first, scope)} / ${this.integerDivisor(second, scope)})`;
      case "preguntar": return waiting(`ask(${text()}, ${l})`);
      case "preguntar_entero": return waiting(`ask_number(to_integer, INTEGER, INTEGER_HELP, ${text()}, ${l})`);
      case "preguntar_decimal": return waiting(`ask_number(to_decimal, DECIMAL, DECIMAL_HELP, ${text()}, ${l})`);
      case "a_json": return `to_json(${text()}, None)`;
      case "a_json_legible": return `to_json(${text()}, Some(0))`;
      case "leer_archivo": return this.attended(`read_file(${text()})`);
      case "escribir_archivo": return this.attended(`write_file(${this.held(first, second, scope)}, ${this.ref(second, scope)})`);
      case "agregar_a_archivo": return this.attended(`append_file(${this.held(first, second, scope)}, ${this.ref(second, scope)})`);
      case "copiar_archivo": return this.attended(`copy_file(${this.held(first, second, scope)}, ${this.ref(second, scope)})`);
      case "mover_archivo": return this.attended(`move_file(${this.held(first, second, scope)}, ${this.ref(second, scope)})`);
      case "borrar_archivo": return this.attended(`remove_file(${text()})`);
      case "existe": return `exists(${text()})`;
      case "es_carpeta": return `is_folder(${text()})`;
      case "es_archivo": return `is_file(${text()})`;
      case "es_enlace": return `is_link(${text()})`;
      case "listar_carpeta": return this.attended(`list_folder(${text()})`);
      case "crear_carpeta": return this.attended(`make_folder(${text()})`);
      case "borrar_carpeta": return this.attended(`remove_folder(${text()})`);
      case "argumentos": return "(Rc::new(std::env::args().skip(1).map(T::new).collect::<Vec<T>>()) as L<T>)";
      case "_variable": return `std::env::var(${text()}.s()).ok().map(T::new)`;
      case "_env": return `dotenv(${l})`;
      case "esperar": return waiting(`rest(${this.value(first, scope)})`);
      case "salir": return waiting(`({ let n = ${this.value(first, scope)}; discard(); flush(); std::process::exit(n as i32); })`);
      case "_desfase": return `zone(${this.value(first, scope)})`;
      case "_azar_entero": return "random_int()";
      case "_curl": return this.attended(waiting(`curl(${text()})`));
      case "entero": return this.attended(`(match ${text()} { t => parsed(to_integer(t.s()), t, INTEGER) })`);
      case "decimal": return this.attended(`(match ${text()} { t => parsed(to_decimal(t.s()), t, DECIMAL) })`);
      case "es_entero": return `to_integer(${text()}.s()).is_some()`;
      case "es_decimal": return `to_decimal(${text()}.s()).is_some()`;
      case "separar": return `split(${this.held(first, second, scope)}, ${this.ref(second, scope)})`;
      case "unir": return `unite(${this.held(first, second, scope)}, ${this.ref(second, scope)}, ${l})`;
      case "reemplazar": return `replace(${this.held(first, [second, third], scope)}, ${this.held(second, third, scope)}, ${this.ref(third, scope)}, ${l})`;
      case "empieza_con": return `${this.held(first, second, scope)}.s().starts_with(${this.ref(second, scope)}.s())`;
      case "termina_con": return `${this.held(first, second, scope)}.s().ends_with(${this.ref(second, scope)}.s())`;
      case "ordenar": return `sorted(${text()})`;
      case "ordenar_por": return `({ let xs = ${this.value(first, scope)}; let f = ${this.value(second, scope)}; sorted_by(g, xs, f) })`;
      case "suma": return `total(${text()}, ${l})`;
      case "mayor": return `extreme(${text()}, 1)`;
      case "menor": return `extreme(${text()}, -1)`;
      case "claves": return `Rc::new(${text()}.iter().map(|(k, _)| k.clone()).collect::<Vec<_>>())`;
      case "valores": return `Rc::new(${text()}.iter().map(|(_, v)| v.clone()).collect::<Vec<_>>())`;
      case "tramo": return `${first.type === "texto" ? "slice_text" : "slice"}(${this.held(first, [second, third], scope)}, ${this.value(second, scope)}, ${this.value(third, scope)})`;
      case "posicion": {
        const [where, what] = [this.held(first, second, scope), this.ref(second, scope)];
        return first.type === "texto" ? `find_text(${where}.s(), ${what}.s())` : `find(${where}, ${what})`;
      }
      case "absoluto": return `${this.value(first, scope)}.abs()`;
      case "maximo": return `most(${this.value(first, scope)}, ${this.value(second, scope)})`;
      case "minimo": return `least(${this.value(first, scope)}, ${this.value(second, scope)})`;
      case "raiz": return `root(${this.value(first, scope)}, ${l})`;
      case "potencia": return `power(${this.value(first, scope)}, ${this.value(second, scope)}, ${l})`;
      case "seno": return `f64::sin(${this.value(first, scope)})`;
      case "coseno": return `f64::cos(${this.value(first, scope)})`;
      case "tangente": return `f64::tan(${this.value(first, scope)})`;
      case "arcotangente": return `f64::atan(${this.value(first, scope)})`;
      case "logaritmo": return `logarithm(${this.value(first, scope)}, ${l})`;
      case "exponencial": return `finite(f64::exp(${this.value(first, scope)}), ${l})`;
      case "_mayusculas": return `T::new(${text()}.s().to_uppercase())`;
      case "_sin_tildes": return `T::new(${text()}.s().chars().map(plain).collect())`;
      case "_codigo": return `(${text()}.s().chars().next().map_or(0, |c| c as i64))`;
      case "_letra": return this.attended(`letter(${this.value(first, scope)})`);
      case "_marca": return this.attended(`mark(${text()})`);
      case "_ubicacion": return `real(${text()}.s()).map(T::new)`;
      case "_decodificar": return `decode(${text()})`;
      case "_codificar": return `T::new(encoded(${text()}.s()))`;
      case "_direccion": return `location(${text()})`;
      case "_es_palabra": return `is_word(${text()}.s())`;
      case "_es_visible": return `is_visible(${text()}.s())`;
      case "_respuesta_invalida": return `bad_reply(${text()}, ${l})`;
      case "_ahora": return "now()";
      case "_azar": return "secret()";
      case "_cifrar": return `hash_password(${text()})`;
      case "huella": return `T::new(url_safe(&Sha::new().add(${text()}.s().as_bytes()).end()))`;
      case "pantalla": return `fail("N406", "\\"pantalla\\" solo funciona en una prueba", ${l}, "se ejecuta con: eternova probar")`;
      case "_visitar": return `fail("N406", "\\"visitar\\" solo funciona en una prueba", ${l}, "se ejecuta con: eternova probar")`;
      case "_clave_coincide": return `verify_password(${this.held(first, second, scope)}, ${this.ref(second, scope)})`;
    }
    throw new Error(`acción desconocida: ${e.name}`);
  }

  private attended(code: string): string {
    return `(match ${code} { Ok(x) => x, Err(x) => ${this.handlers.at(-1)} })`;
  }

  // ---------- utilidades ----------

  private type(type: NovaType): string {
    if (isList(type)) return `L<${this.type(type.list)}>`;
    if (isDict(type)) return `Rc<D<${this.type(type.key)}, ${this.type(type.value)}>>`;
    if (isOptional(type)) return `Option<${this.type(type.optional)}>`;
    if (isStruct(type)) return this.id("S", type.struct) + (type.args ? `<${type.args.map(a => this.type(a)).join(", ")}>` : "");
    if (isVariable(type)) return this.id("X", type.variable);
    if (isFunction(type)) return `F<(${type.params.map(p => `${this.type(p)},`).join(" ")}), ${this.type(type.returns)}>`;
    return { texto: "T", html: "T", entero: "i64", decimal: "f64", booleano: "bool", nada: "()", desconocido: "i64" }[type];
  }

  /** Nombre válido en Rust, único y todavía legible: "está_listo" pasa a "a3_esta_listo". */
  private id(prefix: string, name: string): string {
    const key = `${prefix}:${name}`;
    if (!this.ids.has(key)) this.ids.set(key, `${prefix}${this.ids.size}_${fold(name).replace(/[^a-zA-Z0-9_]/g, "_")}`);
    return this.ids.get(key)!;
  }
  private fresh(name: string): string {
    return `v${this.counter++}_${fold(name).replace(/[^a-zA-Z0-9_]/g, "_")}`;
  }
  private declare(scope: Scope, name: string): string {
    const code = this.fresh(name);
    scope.names.set(name, { code, movable: true });
    return code;
  }
  /** Qué lugar señala un error. Adentro de la biblioteca, el de quien la llamó. */
  private at(location: SourceLocation): number | "l" {
    return this.action?.library ? "l" : this.locations.push(location) - 1;
  }
}

/** Devuelve el programa en Rust, listo para rustc. */
export function toRust(modules: Module[], sources: Map<string, string>): string {
  return new NativeCompiler().program(modules, sources);
}
