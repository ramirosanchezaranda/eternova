import { checkPermits } from "../permits.js";
import { BUILTINS } from "../builtins.js";
import { fold, suggest, type Diagnostic, type SourceLocation } from "../diagnostics.js";
import { foreign } from "../foreign.js";
import type { ActionNode, Expression, HtmlValue, Limits, NovaType, Parameter, Statement, StructNode, UnionNode } from "../ast/nodes.js";
import type { Module } from "../modules.js";
import { LIBRARY, libraryNames } from "../stdlib.js";
import { alwaysLeaves, asAction, asStored, DEFINITIONS, finite, fits, involves, isComplete, isDict, isFunction, isList, isNumber, isOptional, isStruct, isVariable, learn, momentOf, replace, same, storable, typeName, unify, written, limitRule, within } from "../types.js";

interface Variable {
  limits?: Limits;
  type: NovaType;
  mutable: boolean;
  why?: string;
  from?: string;
  /** Del nivel principal de este archivo. */
  global?: boolean;
  /** Cambia adentro de una acción: cualquier llamada lo puede cambiar. */
  shared?: boolean;
  /** Lo que tiene escrito un dato fijo del nivel principal, si no hay que calcularlo. */
  written?: Expression;
  id?: number;
}

/** Lo que seguro tiene un valor en un punto del programa: "3" es un dato, y "3.nota", un campo suyo. */
type Known = ReadonlyMap<string, Variable>;
const NONE: Known = new Map();
/** Lo que se sabe sumando dos comprobaciones, y lo que vale en las dos. */
const join = (a: Known, b: Known): Known => b.size ? new Map([...a, ...b]) : a;
const both = (a: Known, b: Known): Known => new Map([...a].filter(([path]) => b.has(path)));
/** Lo que vale llegando desde cualquiera de estos puntos. */
const meet = (points: Known[], none: Known): Known => points.length ? points.reduce(both) : none;

/** Lo que se puede nombrar en el nivel principal de un archivo. */
interface Names {
  structs: Map<string, StructNode>;
  unions: Map<string, UnionNode>;
  /** Acciones de la biblioteca hechas en cada motor, como ordenar. */
  builtins: Set<string>;
  actions: Map<string, ActionNode>;
  globals: Scope;
  /** Lo que no se pudo traer con "usar": ya dio su error. */
  lost: Set<string>;
  /** Datos del nivel principal que cambian adentro de una acción. */
  shared: Set<string>;
}

class Scope {
  readonly names = new Map<string, Variable>();
  constructor(readonly parent?: Scope, readonly isAction = false) {}

  find(name: string): Variable | undefined {
    return this.names.get(name) ?? this.parent?.find(name);
  }
  /** Repetido dentro de la misma acción. Un parámetro sí puede llamarse como un dato global. */
  taken(name: string): boolean {
    return this.names.has(name) || (!this.isAction && !!this.parent?.taken(name));
  }
  all(): string[] {
    return [...this.names.keys(), ...(this.parent?.all() ?? [])];
  }
}

const OPTIONAL_HELP = 'comprobalo con "si hay ...:" o dale un reemplazo con "... si falta valor"';
const FAILS_HELP = 'usá "... si falla valor", un bloque "intentar", o agregá "o falla" a la acción que la usa';

const RENAME = "elegí otro nombre";

/** Mientras se deduce, "A" de quien se llama es "A'": no se confunde con la "A" de quien llama. */
const isFresh = (t: NovaType) => isVariable(t) && t.variable.endsWith("'");

/** Cómo se nombra una acción en un mensaje. */
const label = (action: ActionNode) => action.route ? `la ruta "${action.name}"` : `"${action.name}"`;

class Checker {
  readonly diagnostics: Diagnostic[] = [];
  /** Estructuras de todos los archivos, por identificador. */
  private readonly structs = new Map<string, StructNode>();
  private readonly unions = new Map<string, UnionNode>();
  private readonly names = new Map<Module, Names>();
  private readonly used = new Set<string>();
  /** El archivo que se está revisando, y lo que se puede nombrar en él. */
  private module!: Module;
  private here!: Names;
  private action?: ActionNode;
  /** ¿Hay alguien que atienda una falla en este punto? Y cuántas cosas pueden fallar acá. */
  private handled = false;
  private failures = 0;
  /** Cuántos errores había al empezar esta instrucción: si ya tiene uno, no se le suman los que salen de él. */
  private begun = 0;
  /** Archivos de los datos guardados. */
  private readonly files = new Set<string>();
  /** Bucles abiertos en este punto. */
  private loops = 0;
  /** Los opcionales que ya se comprobaron en este punto. */
  private known: Known = NONE;
  private count = 0;
  /** Qué se sabía en cada lugar que puede fallar, en cada "seguir" y en cada "cortar". */
  private failing: Known[] = [];
  private jumps: { next: Known[]; out: Known[] } = { next: [], out: [] };
  /** Adentro de una acción corta: de los datos locales se lleva una copia, pero los del nivel principal los lee cuando la llaman. */
  private later = false;
  /** Lugares donde un opcional se comprobó, pero no se puede dar por comprobado: ahí la ayuda explica por qué. */
  private readonly refused = new Map<SourceLocation, string>();

  constructor(private readonly main: Module) {}

  check(module: Module): void {
    const { body, typeRefs } = module.ast;
    const actions = body.filter(s => s.kind === "Action");
    const structs = body.filter(s => s.kind === "Struct");
    const unions = body.filter(s => s.kind === "Union");
    this.module = module;
    this.known = NONE;
    const shared = new Set(changes([...actions, ...body.filter(s => s.kind === "Test")]).map(s => rootOf(s.target)));
    this.here = { structs: new Map(), unions: new Map(), builtins: new Set(), actions: new Map(), globals: new Scope(), lost: new Set(), shared };
    this.names.set(module, this.here);
    this.bringNames(module);

    for (const struct of structs) {
      this.newName(struct.name, struct.location, "estructura");
      struct.id = this.unique(struct.name);
      this.here.structs.set(struct.name, struct);
      this.structs.set(struct.id, struct);
    }
    for (const union of unions) {
      this.newName(union.name, union.location, "lista de opciones");
      union.id = this.unique(union.name);
      this.here.unions.set(union.name, union);
      this.unions.set(union.id, union);
    }
    const wrong = new Set<object>();
    for (const ref of typeRefs) {
      const struct = this.here.structs.get(ref.name) ?? this.here.unions.get(ref.name);
      const [n, given] = [struct?.variables.length ?? 0, ref.type.args?.length ?? 0];
      if (!struct || n !== given) wrong.add(ref.type);
      if (struct) {
        ref.type.struct = struct.id;
        if (n !== given) this.report("N203", n ? `falta decir de qué es "${ref.name}"` : `"${ref.name}" no lleva "de"`, ref.location, n ? `se escribe: ${ref.name} de ${["texto", "entero"].slice(0, n).join(" a ")}` : undefined);
      } else {
        this.unknown(ref.name, `el tipo "${ref.name}" no existe`, ref.location,
          this.elsewhere(ref.name) ?? foreign(ref.name, true) ?? suggest(ref.name, ["texto", "entero", "decimal", "booleano", "opcional", "html", ...this.here.structs.keys()])
          ?? "los tipos son: texto, entero, decimal, booleano, html, lista de ..., diccionario de ... a ..., opcional ... y tus estructuras", "N203");
      }
    }
    if (wrong.size) forget(body, wrong);
    // Primero qué dice cada valor por defecto y recién después si está bien: uno puede crear una estructura que completa otro.
    const fields = [...structs, ...unions.flatMap(u => u.options)].flatMap(s => s.fields);
    for (const f of fields) this.settleDefault(f);
    for (const { params } of actions) for (const p of params) this.settleDefault(p, params);
    for (const f of fields) this.checkEnds(f);
    for (const struct of structs) this.checkStruct(struct);
    for (const union of unions) this.checkUnion(union);

    for (const action of actions) {
      if (!action.route) {
        this.newName(action.name, action.location, "acción");
        if (this.isBuiltin(action.name)) {
          const { from } = BUILTINS[fold(action.name)];
          this.report("N302", `"${action.name}" ya ${from ? `se trajo de "${from}"` : "viene con el lenguaje"}`, action.location, RENAME);
        }
        this.here.actions.set(action.name, action);
      } else {
        const web = this.names.get(module.web!)!;
        action.params[0].type = { struct: web.structs.get("Pedido")!.id };
        action.returns = { struct: web.structs.get("Respuesta")!.id };
      }
      action.id = this.unique(action.route ? "ruta" : action.name);
      for (const p of action.params) this.checkDefault(p);
    }
    module.routes?.forEach((action, i) => this.here.actions.set(`_ruta${i}`, action));

    for (const statement of body) this.statement(statement, this.here.globals);
    // Las acciones se revisan al final: pueden usar cualquier dato global.
    for (const action of actions) this.checkAction(action, this.here.globals);
    const tests = new Set<string>();
    for (const test of body.filter(s => s.kind === "Test")) {
      if (tests.has(test.name)) this.report("N302", `la prueba "${test.name}" ya existe`, test.location, RENAME);
      tests.add(test.name);
      for (const given of test.given) {
        const { name, value } = given;
        const wanted: NovaType = name === "momento" ? "texto" : name === "respuestas" || name === "argumentos" ? { list: "texto" } : { key: "texto", value: "texto" };
        const known = this.settled(value);
        if (!known) {
          this.report("N209", "con lo que empieza una prueba tiene que estar escrito ahí mismo", value.location, "se usa antes de que el programa empiece: puede ser un valor escrito, con los textos sin llaves, o un dato fijo que lo tenga");
          continue;
        }
        given.value = known;
        this.assign(wanted, known, new Scope(), `"${name}" lleva ${typeName(wanted)}`);
        if (name === "momento" && known.kind === "Literal" && typeof known.value === "string" && momentOf(known.value) === undefined) this.report("N209", `"${known.value}" no es un momento`, known.location, 'se escribe con el año adelante: "2026-12-27 15:30", o solo "2026-12-27"');
      }
      this.checkAction(asAction(test), this.here.globals);
    }
  }

  /** Trae lo que este archivo usa de otros. */
  private bringNames(module: Module): void {
    for (const [use, target] of module.targets) {
      const { structs, unions, actions, globals } = this.names.get(target)!;
      const file = `"${use.path}"`;
      for (const { name, location } of use.names) {
        const hidden = name.startsWith("_") && !(target.library && module.library);
        if (target.library && BUILTINS[fold(name)]?.from === target.file) {
          this.here.builtins.add(fold(name));
          continue;
        }
        const [struct, union, action, variable] = [structs.get(name), unions.get(name), actions.get(name), globals.names.get(name)];
        // Solo lo que el otro archivo define, no lo que a su vez usa de un tercero.
        const own = target.ast.body.some(s => (s.kind === "Struct" || s.kind === "Union" || s.kind === "Action" || s.kind === "Declare") && s.name === name);
        if (hidden && own && !target.library) {
          this.report("N301", `"${name}" es privado de ${file}`, location, "lo que empieza con _ solo se usa en su archivo; para usarlo afuera, sacale el _");
          this.here.lost.add(name);
          continue;
        }
        if (hidden || !own) {
          const part = target.library && Object.keys(LIBRARY).find(p => libraryNames(p).includes(name));
          const offered = this.offered(target);
          const common = Object.hasOwn(BUILTINS, fold(name)) ? BUILTINS[fold(name)] : undefined;
          const everywhere = common && !common.internal && !common.from;
          this.report("N301", `"${name}" no está en ${file}`, location, part ? `está en "${part}"` : everywhere ? "está en todos los programas: se usa sin traerla" : suggest(name, offered) ?? (offered.length ? `ahí hay: ${offered.join(", ")}` : "ese archivo no define nada para usar"));
          this.here.lost.add(name);
          continue;
        }
        if ([this.here.structs, this.here.unions, this.here.actions, this.here.globals.names].some(names => names.has(name))) {
          this.report("N302", `"${name}" ya se está usando de otro archivo`, location, "si son dos cosas distintas, cambiale el nombre a una en su archivo");
          continue; // queda la primera
        }
        if (struct) this.here.structs.set(name, struct);
        if (union) this.here.unions.set(name, union);
        if (action) this.here.actions.set(name, action);
        if (variable) this.here.globals.names.set(name, { type: variable.type, mutable: false, why: `es de ${file} y solo se cambia ahí`, from: file, shared: variable.shared, written: variable.written });
      }
    }
  }

  private offered(module: Module): string[] {
    if (module.library) return libraryNames(module.file); // también lo que hace cada motor
    return module.ast.body.flatMap(s => ((s.kind === "Action" && !s.route) || s.kind === "Struct" || s.kind === "Union" || s.kind === "Declare") && !s.name.startsWith("_") ? [s.name] : []);
  }

  /** ¿Está en otro archivo del programa, o en la biblioteca? Es lo que pasa al olvidarse un "usar". */
  private elsewhere(name: string): string | undefined {
    for (const part of Object.keys(LIBRARY)) {
      if (libraryNames(part).includes(name)) return `está en la biblioteca: agregá arriba de todo: usar ${name} de "${part}"`;
    }
    const module = [...this.names.keys()].find(m => m !== this.module && !m.library && this.offered(m).includes(name));
    return module && `está en ${module.file}: hay que agregarlo a un "usar" de ese archivo`;
  }

  /** "roja" suelta, cuando es una opción de Luz. */
  private asOption(name: string): string | undefined {
    const union = [...this.here.unions.values()].find(u => u.options.some(o => o.name === name));
    return union && `es una opción de "${union.name}": se escribe ${union.name}.${name}`;
  }

  /** xs.largo, sin los paréntesis. */
  private asAction(name: string): string | undefined {
    return this.here.actions.has(name) || this.isBuiltin(name) ? `es una acción, así que lleva paréntesis: .${name}()` : undefined;
  }

  /** ¿Es una acción hecha en cada motor, y se puede usar en este archivo? */
  private isBuiltin(name: string): boolean {
    const key = fold(name);
    if (!Object.hasOwn(BUILTINS, key)) return false;
    return !!this.module.library || (!BUILTINS[key].internal && (!BUILTINS[key].from || this.here.builtins.has(key)));
  }

  private newName(name: string, location: SourceLocation, what: "estructura" | "acción" | "lista de opciones"): void {
    const { structs, actions, unions } = this.here;
    const other = structs.has(name) ? "estructura" : actions.has(name) ? "acción" : unions.has(name) ? "lista de opciones" : undefined;
    if (other === what) this.report("N302", `la ${what} "${name}" ya existe`, location, RENAME);
    else if (other) this.report("N302", `ya hay una ${other} llamada "${name}"`, location, RENAME);
  }

  private checkUnion(union: UnionNode): void {
    const names = new Set<string>();
    for (const option of union.options) {
      if (names.has(option.name)) this.report("N302", `la opción "${option.name}" está repetida`, option.location, RENAME);
      names.add(option.name);
      const fields = new Set<string>();
      for (const f of option.fields) {
        this.checkDefault(f);
        if (fields.has(f.name)) this.report("N302", `el dato "${f.name}" está repetido`, f.location, RENAME);
        fields.add(f.name);
      }
    }
    this.usesAll(union, union.options.flatMap(o => o.fields));
    if (!finite(union, id => this.unions.get(id) ?? this.structs.get(id))) this.report("N308", `"${union.name}" nunca terminaría: para crear una haría falta otra`, union.location, "agregá una opción que no la contenga");
  }

  /** Dos archivos pueden tener cosas distintas con el mismo nombre. */
  private unique(name: string): string {
    let id = name;
    for (let n = 2; this.used.has(id); n++) id = `${name}@${n}`;
    this.used.add(id);
    return id;
  }

  /** Lo que se revisa mirando todos los archivos juntos. */
  checkServer(modules: Module[]): void {
    const seen = new Map<string, ActionNode>();
    const routes = modules.flatMap(m => m.ast.body.filter(s => s.kind === "Action").filter(a => a.route));
    for (const action of routes) {
      const key = `${action.route!.method} ${action.route!.path.map(part => part ?? "{}").join("/")}`;
      const other = seen.get(key);
      if (other) this.report("N302", `la ruta "${action.name}" ya existe`, action.location, `está en ${other.location.file}, línea ${other.location.line}`);
      seen.set(key, action);
    }
    const folders = modules.flatMap(m => m.ast.body.filter(s => s.kind === "Publish"));
    const [first, ...others] = folders;
    for (const { location } of others) this.report("N302", "se puede publicar una sola carpeta", location, `ya está en ${first.location.file}, línea ${first.location.line}`);

    const listen = this.main.ast.body.find(s => s.kind === "Listen");
    const allowed = modules.flatMap(m => m.ast.body).find(s => s.kind === "Allow");
    if (!listen && routes.length) this.report("N207", "hay rutas pero nadie las escucha", routes[0].location, 'agregá "escuchar 3000" al final del programa principal');
    else if (!listen && first) this.report("N207", "se publica una carpeta pero nadie escucha", first.location, 'agregá "escuchar 3000" al final del programa principal');
    else if (!listen && allowed) this.report("N207", "se permite otra web pero nadie escucha", allowed.location, 'agregá "escuchar 3000" al final del programa principal');
    if (listen && !routes.length && !first) this.report("N207", "no hay ninguna ruta para atender", listen.location, 'definí al menos una: atender "GET /": o publicá una carpeta: publicar "publico"');
  }

  private checkStruct(struct: StructNode): void {
    const names = new Set<string>();
    for (const field of struct.fields) this.checkDefault(field);
    this.usesAll(struct, struct.fields);
    for (const field of struct.fields) {
      if (names.has(field.name)) this.report("N302", `el campo "${field.name}" está repetido`, field.location, "elegí otro nombre");
      names.add(field.name);
      // Un campo opcional también guarda la estructura adentro, así que tampoco puede contenerse.
      const type = isOptional(field.type) ? field.type.optional : field.type;
      if (isStruct(type) && this.contains(type.struct, struct.id)) {
        this.report("N308", `"${struct.name}" se contiene a sí misma y nunca terminaría`, field.location,
          `usá una lista, que puede estar vacía: ${field.name}: lista de ${typeName(type)}`);
      }
    }
  }

  private usesAll({ name, variables, location }: StructNode | UnionNode, fields: Parameter[]): void {
    for (const v of variables) {
      if (!fields.some(f => involves(f.type, t => isVariable(t) && t.variable === v))) this.report("N203", `"${v}" no aparece en ningún campo de "${name}"`, location, "sacala, o usala en un campo");
    }
  }

  /** Lo que tiene escrito un dato fijo del nivel principal, de este archivo o de otro. */
  private fixed(name: string, open: string[] = []): Expression | undefined {
    const own = this.module.ast.body.find((s): s is Statement & { kind: "Declare" } => s.kind === "Declare" && s.name === name);
    if (!own) return this.here.globals.names.get(name)?.written;
    if (own.mutable || open.includes(name)) return;
    const value = written(own.value, other => this.fixed(other, [...open, name]), e => this.creation(e));
    return value && own.type ? asStored(own.type, value) : value;
  }

  /** Un valor que tiene que estar escrito, con los datos fijos cambiados por lo que valen. */
  private settled(e: Expression, visible: (name: string) => boolean = () => true): Expression | undefined {
    const value = written(e, name => visible(name) ? this.fixed(name) : undefined, e => this.creation(e));
    return value && unchecked(value);
  }

  /** "Caja()", "Pago.tarjeta()" y "Pago.efectivo", que crean algo con todos sus valores por defecto. */
  private creation(e: Expression): Expression | undefined {
    const { location } = e;
    if (e.kind === "Call" && !e.args.length) return this.here.structs.has(e.name) ? { kind: "Create", name: e.name, fields: [], location } : undefined;
    const owner = e.kind === "Field" ? e.target : e.kind === "Call" && e.dotted && e.args.length === 1 ? e.args[0] : undefined;
    if (owner?.kind !== "Name" || (e.kind !== "Field" && e.kind !== "Call")) return;
    return this.here.unions.get(owner.name)?.options.some(o => o.name === e.name) ? { kind: "Create", name: owner.name, option: e.name, fields: [], location } : undefined;
  }

  /** "others": los parámetros de la acción. Un nombre que también es el de uno de ellos no se sabe a cuál se refiere. */
  private settleDefault(p: Parameter, others: Parameter[] = []): void {
    if (!p.default) return;
    const value = this.settled(p.default, used => !others.some(o => o.name === used));
    if (value) p.default = value;
    else this.refuseDefault(p, "el valor por defecto tiene que estar escrito ahí mismo", "puede ser un número, un texto sin llaves, verdadero, falso, nada, una opción, una estructura, una lista o un diccionario de esos valores, o un dato fijo que valga alguno");
  }

  private refuseDefault(p: Parameter, problem: string, help: string): void {
    this.report("N209", problem, p.default!.location, help);
    p.default!.type = "desconocido"; // que no dé otro error en cada lugar donde se usa
  }

  /** Una A con una lista de A que por defecto tiene otra A: para completarla hace falta completarla. */
  private checkEnds(p: Parameter): void {
    const endless = (value: Expression, open: Expression[]): boolean => value.type !== "desconocido" && (open.includes(value) || creations(value).some(e => {
      const fields = e.option === undefined ? this.here.structs.get(e.name)?.fields : this.here.unions.get(e.name)?.options.find(o => o.name === e.option)?.fields;
      return fields?.some(f => f.default && !e.fields.some(g => g.name === f.name) && endless(f.default, [...open, value]));
    }));
    if (p.default && endless(p.default, [])) this.refuseDefault(p, `el valor por defecto de "${p.name}" nunca terminaría`, "para completarlo hace falta otro igual: escribí ese dato adentro, o empezá con una lista vacía");
  }

  private checkDefault(p: Parameter): void {
    const { name, type, default: value } = p;
    if (!value || value.type === "desconocido") return;
    const before = this.diagnostics.length;
    this.assign(type, value, new Scope(), `"${name}" es de tipo ${typeName(type)}`);
    if (p.limits) this.limit(p.limits, name, value, false);
    if (this.diagnostics.length > before) value.type = "desconocido";
    else if (value.kind === "Create" && involves(type, isVariable)) this.refuseDefault(p, `el valor por defecto de "${name}" depende de un tipo variable`, "sacalo, y completalo al crear cada una");
  }

  private contains(from: string, wanted: string, seen = new Set<string>()): boolean {
    if (from === wanted) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return !!this.structs.get(from)?.fields.some(f => {
      const type = isOptional(f.type) ? f.type.optional : f.type;
      return isStruct(type) && this.contains(type.struct, wanted, seen);
    });
  }

  private checkAction(action: ActionNode, globals: Scope): void {
    this.action = action;
    this.loops = 0;
    action.params.forEach((p, i) => {
      if (!p.default && action.params[i - 1]?.default) this.report("N209", `"${p.name}" necesita un valor por defecto`, p.location, "los parámetros con valor por defecto van al final");
    });
    const params = new Scope(globals, true);
    for (const p of action.params) this.declare(params, p.name, { type: p.type, mutable: false, why: "es un parámetro" }, p.location);
    for (const v of action.variables) {
      if (!action.params.some(p => involves(p.type, t => isVariable(t) && t.variable === v))) this.report("N203", `"${v}" no aparece en lo que recibe la acción`, action.location, "sin eso no hay forma de deducir qué es");
    }
    this.known = NONE;
    for (const c of action.requires) this.sure(c.condition, params, '"requiere" necesita una condición');
    const { known } = this;
    const after = new Scope(params);
    if (action.returns !== "nada") after.names.set("resultado", { type: action.returns, mutable: false });
    for (const c of action.ensures) this.sure(c.condition, after, '"asegura" necesita una condición');
    this.known = known;
    this.handled = action.fails;
    this.block(action.body, params);
    this.handled = false;
    if (action.returns !== "nada" && action.returns !== "desconocido" && !alwaysLeaves(action.body)) {
      this.report("N306", `${label(action)} no siempre devuelve ${action.route ? "una respuesta" : "un valor"}`, action.location,
        `todos los caminos tienen que terminar en "devolver" con ${action.route ? "html o una Respuesta" : `un valor de tipo ${typeName(action.returns)}`}`);
    }
    this.action = undefined;
  }

  private block(body: Statement[], parent: Scope): void {
    const scope = new Scope(parent);
    for (const statement of body) this.statement(statement, scope);
  }

  private statement(s: Statement, scope: Scope): void {
    this.begun = this.diagnostics.length;
    switch (s.kind) {
      case "Declare": {
        const actual = s.type ? this.assign(s.type, s.value, scope, `"${s.name}" es de tipo ${typeName(s.type)}`) : this.value(s.value, scope);
        if (!s.type && typeof actual === "object" && !isComplete(actual) && this.diagnostics.length === this.begun) {
          this.report("N303", `no se puede deducir el tipo de "${s.name}"`, s.value.location,
            `escribilo, por ejemplo: dato ${s.name}: ${isDict(actual) ? "diccionario de texto a entero" : isOptional(actual) ? "opcional texto" : "lista de entero"} = ...`);
        }
        if (s.limits) this.limit(s.limits, s.name, s.value);
        if (s.saved) {
          this.storable(s.type!, s.location);
          if (this.files.has(s.saved.path)) this.report("N302", `"${s.saved.path}" ya guarda otro dato`, s.saved.location, "cada dato guardado va en su propio archivo");
          this.files.add(s.saved.path);
        }
        const global = scope === this.here.globals;
        const fixed = global ? this.fixed(s.name) : undefined;
        s.written = !!fixed;
        this.declare(scope, s.name, { type: s.type ?? actual, limits: s.limits, mutable: s.mutable, why: "es fijo", global, shared: global && s.mutable && this.here.shared.has(s.name), written: fixed }, s.location);
        break;
      }
      case "Change": {
        const expected = this.place(s.target, scope);
        const actual = this.assign(expected, s.value, scope, `ese lugar guarda ${typeName(expected)}`);
        const { target } = s;
        const owner = target.kind === "Field" && isStruct(target.target.type) ? this.structs.get(target.target.type.struct) : undefined;
        const limits = target.kind === "Name" ? scope.find(target.name)?.limits : target.kind === "Field" ? owner?.fields.find(f => f.name === target.name)?.limits : undefined;
        if (limits) this.limit(limits, (target as { name: string }).name, s.value);
        this.drop(s.target, scope);
        if (isOptional(expected) && !isOptional(actual)) this.known = join(this.known, this.present(s.target, scope));
        break;
      }
      case "Append": {
        const type = this.place(s.target, scope, true);
        if (isDict(type)) {
          this.report("N303", "a un diccionario no se le agrega: se le pone un valor a una clave", s.target.location, "se escribe: cambiar edades[\"Ana\"] a 30");
          this.value(s.value, scope);
          break;
        }
        const expected = this.element(type, s.target.location);
        this.assign(expected, s.value, scope, `la lista guarda ${typeName(expected)}`);
        break;
      }
      case "Remove": this.place(s.target, scope); break;
      case "Print": this.value(s.value, scope); break;
      case "Return": this.checkReturn(s, scope); break;
      case "Fail":
        this.assign("texto", s.value, scope, '"fallar" lleva un texto que explica qué pasó');
        this.canFail('"fallar"', s.location, this.action && !this.action.route
          ? `agregá "o falla" antes de los dos puntos de "${this.action.name}"` : 'acá solo se usa dentro de "intentar"');
        break;
      case "If": {
        this.condition(s.condition, scope);
        const { yes, no } = this.facts(s.condition, scope);
        this.ways([{ body: s.then, scope, facts: yes }, { body: s.otherwise ?? [], scope, facts: no }]);
        break;
      }
      case "IfPresent": {
        const type = this.maybe(s.value, scope);
        const inner = new Scope(scope);
        const known = isOptional(type) ? type.optional : "desconocido";
        if (!isOptional(type) && type !== "desconocido") this.report("N310", `esto siempre tiene un valor: es ${typeName(type)}`, s.value.location, '"si hay" se usa con valores opcionales');
        const variable = { type: known, mutable: false, why: 'lo creó "si hay"' };
        // "si hay x:" tapa a propósito la x opcional con la ya comprobada.
        if (s.value.kind === "Name" && s.value.name === s.name) inner.names.set(s.name, variable);
        else this.declare(inner, s.name, variable, s.location);
        this.ways([{ body: s.then, scope: inner, facts: this.present(s.value, scope) }, { body: s.otherwise ?? [], scope }]);
        break;
      }
      case "Try": {
        const { known, failing } = this;
        this.failing = [];
        this.withHandler(s.location, () => this.block(s.body, scope));
        const done = alwaysLeaves(s.body, true) ? [] : [this.known];
        this.known = meet(this.failing, known);
        this.failing = failing;
        const inner = new Scope(scope);
        if (s.error) this.declare(inner, s.error, { type: "texto", mutable: false, why: "es el error" }, s.location);
        this.block(s.handler, inner);
        if (!alwaysLeaves(s.handler, true)) done.push(this.known);
        this.known = meet(done, known);
        break;
      }
      case "While": this.loop(s.body, scope, s.condition); break;
      case "Repeat":
        this.assign("entero", s.count, scope, "la cantidad de veces tiene que ser un entero");
        this.loop(s.body, scope);
        break;
      case "Count": {
        for (const e of [s.from, s.to, s.step]) if (e) this.assign("entero", e, scope, '"desde", "hasta" y "de a" llevan enteros');
        const inner = new Scope(scope);
        this.declare(inner, s.name, { type: "entero", mutable: false, why: 'lo maneja "por cada"' }, s.location);
        this.loop(s.body, inner);
        break;
      }
      case "Break": case "Continue":
        this.jumps[s.kind === "Break" ? "out" : "next"].push(this.known);
        if (!this.loops) this.report("N208", `"${s.kind === "Break" ? "cortar" : "seguir"}" solo se usa dentro de un bucle`, s.location, "los bucles son mientras, repetir y por cada; para salir de una acción está devolver");
        break;
      case "ForEach": this.forEach(s, scope); break;
      case "Match": this.matching(s, scope); break;
      case "Expression": this.expression(s.value, scope); break;
      case "Listen": {
        this.assign("entero", s.port, scope, "el puerto es un número, por ejemplo 3000");
        if (s.address) this.assign("texto", s.address, scope, 'la dirección es un texto, por ejemplo "0.0.0.0"');
        const { body } = this.module.ast;
        const last = body.findLast(other => !DEFINITIONS.includes(other.kind));
        if (this.module !== this.main) this.report("N207", "solo el programa principal puede escuchar", s.location, "sacalo de este archivo y ponelo al final del principal");
        else if (last !== s) this.report("N207", '"escuchar" tiene que ser la última instrucción', s.location, "el programa se queda atendiendo ahí: lo que siga no se ejecutaría nunca");
        break;
      }
      case "Publish": this.assign("texto", s.folder, scope, 'lo que se publica es una carpeta, por ejemplo: publicar "publico"'); break;
      case "Allow": this.assign("texto", s.origin, scope, 'lo que se permite es la dirección de una web, por ejemplo: permitir "https://mi-front.com"'); break;
      case "Expect":
        if (s.fails) this.withHandler(s.value.location, () => this.expression(s.value, scope));
        else this.sure(s.value, scope, '"comprobar" lleva una condición: algo que sea verdadero o falso');
        if (s.reason) this.assign("texto", s.reason, scope, "el motivo de una falla es un texto");
        break;
      case "Action": case "Struct": case "Union": case "Test": case "Pass": break;
    }
  }

  private matching(s: Statement & { kind: "Match" }, scope: Scope): void {
    let type = this.value(s.value, scope);
    if (isOptional(type)) {
      this.report("N310", "puede no haber un valor", s.value.location, OPTIONAL_HELP);
      type = type.optional;
    }
    const union = this.unionOf(type);
    if (!union && !["texto", "entero", "decimal", "booleano", "desconocido"].includes(type as string)) {
      this.report("N303", `"según" no se puede usar con ${typeName(type)}`, s.value.location, "sirve con opciones, textos, números y booleanos");
      type = "desconocido";
    }
    let wrong = false; // con un caso mal escrito no se puede decir cuáles faltan
    const ways: { body: Statement[]; scope: Scope }[] = [];
    const seen = new Set<string>();
    const once = (key: string, what: string, location: SourceLocation) => {
      if (seen.has(key)) this.report("N311", `el caso ${what} está repetido`, location, "juntalos en uno");
      seen.add(key);
    };
    for (const c of s.cases) {
      const inner = new Scope(scope);
      const visible = (name: string): boolean => scope.find(name) !== undefined && scope.find(name) === this.here.globals.names.get(name);
      // "caso ENTER:" con un dato fijo es lo mismo que escribir lo que vale.
      if (!union && !c.binds.length) {
        c.options = c.options.filter(({ name, location }) => {
          const value = this.settled({ kind: "Name", name, location }, visible);
          if (value) c.values.push(value);
          return !value;
        });
      }
      for (const { name, location } of c.options) {
        const option = union?.options.find(o => o.name === name);
        wrong ||= !option;
        if (union && !option) this.report("N307", `"${union.name}" no tiene la opción "${name}"`, location, suggest(name, union.options.map(o => o.name)) ?? `sus opciones son: ${union.options.map(o => o.name).join(", ")}`);
        else if (!union && type !== "desconocido") this.report("N303", `acá va un valor de tipo ${typeName(type)}`, location, 'un caso lleva un valor escrito, como "lunes" o 3, o un dato fijo que lo tenga; para todo lo demás va "si no:" al final');
        else once(name, `"${name}"`, location);
        for (const b of c.binds) {
          const field = option?.fields.find(f => f.name === b.field);
          if (option && !field) this.report("N307", `"${name}" no tiene un dato "${b.field}"`, b.location, suggest(b.field, option.fields.map(f => f.name)) ?? (option.fields.length ? `sus datos son: ${option.fields.map(f => f.name).join(", ")}` : "no lleva ninguno"));
          this.declare(inner, b.name, { type: field ? this.inside(field.type, union!, type) : "desconocido", mutable: false, why: 'lo trajo "caso"' }, b.location);
        }
      }
      for (const [i, given] of c.values.entries()) {
        const v = this.settled(given, visible);
        if (union) this.report("N303", `acá va el nombre de una opción de "${union.name}"`, given.location, `por ejemplo: caso ${union.options[0].name}:`);
        else if (!v) this.report("N303", "acá va un valor escrito", given.location, given.kind === "Binary" && given.op === "o" ? 'varios valores se separan con coma: caso "sábado", "domingo":' : 'por ejemplo: caso "lunes":');
        else {
          c.values[i] = v;
          this.assign(type, v, scope, `se compara con un valor de tipo ${typeName(type)}`);
          const shown = v.kind === "Unary" ? `-${(v.operand as { value?: unknown }).value}` : JSON.stringify((v as { value?: unknown }).value);
          once(shown, shown, v.location);
        }
      }
      ways.push({ body: c.body, scope: inner });
    }
    this.ways(s.otherwise ? [...ways, { body: s.otherwise, scope }] : ways);
    if (type === "desconocido" || wrong) return;
    const all = union ? union.options.map(o => o.name) : type === "booleano" ? ["true", "false"] : undefined;
    const missing = all?.filter(name => !seen.has(name));
    if (missing && !missing.length && s.otherwise) this.report("N311", 'el "si no" sobra: ya están todos los casos', s.location, "sacalo, así eterNova te avisa si algún día agregás otra opción");
    if (!s.otherwise && (!missing || missing.length)) {
      const names = missing?.map(m => union ? `"${m}"` : m === "true" ? "verdadero" : "falso").join(", ");
      this.report("N311", names ? `falta el caso ${names}` : 'falta el "si no"', s.location, names ? 'agregalo, o poné "si no:" al final para todo lo demás' : "un texto o un número puede tener cualquier otro valor");
    }
  }

  private unionOf(type: NovaType): UnionNode | undefined {
    return isStruct(type) ? this.unions.get(type.struct) : undefined;
  }

  /** El tipo de un campo, sabiendo qué son los tipos variables de su dueño. */
  private inside(type: NovaType, owner: UnionNode | StructNode, whole: NovaType): NovaType {
    const args = isStruct(whole) ? whole.args ?? [] : [];
    return replace(type, Object.fromEntries(owner.variables.map((v, i) => [v, args[i] ?? "desconocido"])));
  }

  /** De [] o {} escritos sueltos no se puede sacar un elemento: no se sabe de qué tipo sería. */
  private notEmpty(e: Expression): void {
    if ((e.kind === "List" && !e.items.length) || (e.kind === "Dict" && !e.entries.length)) {
      this.report("N303", "no se puede deducir el tipo de los elementos porque está vacío", e.location, "guardalo antes en un dato con su tipo");
    }
  }

  private forEach(s: Statement & { kind: "ForEach" }, scope: Scope): void {
    const type = this.value(s.list, scope);
    this.notEmpty(s.list);
    const inner = new Scope(scope);
    const why = 'lo maneja "por cada"';
    if (isDict(type)) {
      if (!s.valueName) this.report("N303", "un diccionario se recorre con dos nombres", s.location, `se escribe: por cada ${s.name}, valor en ...:`);
      this.declare(inner, s.name, { type: type.key, mutable: false, why }, s.location);
      if (s.valueName) this.declare(inner, s.valueName, { type: type.value, mutable: false, why }, s.location);
    } else {
      // Con dos nombres, el primero es la posición.
      const element = type === "texto" ? "texto" : this.element(type, s.list.location);
      if (s.valueName) this.declare(inner, s.name, { type: element === "desconocido" ? element : "entero", mutable: false, why }, s.location);
      this.declare(inner, s.valueName ?? s.name, { type: element, mutable: false, why }, s.location);
    }
    this.loop(s.body, inner);
  }

  /** Al empezar cada vuelta vale lo que se sabía antes del bucle, si también vale al terminar la vuelta anterior. */
  private loop(body: Statement[], scope: Scope, condition?: Expression): void {
    const risky = changes(body).flatMap(s => this.path(s.target, scope)?.[0] ?? []);
    const survives = () => [...this.known.keys()].every(key => !risky.some(path => key === path || key.startsWith(`${path}.`)));
    // Si adentro cambia algo comprobado, se ensaya con una copia hasta encontrar qué queda en pie. Con más de cinco bucles anidados no se ensaya, porque cada uno repetiría a los de adentro: se olvida.
    if (!survives() && this.loops > 4) for (const s of changes(body)) this.drop(s.target, scope);
    while (!survives()) {
      const { known, failures, diagnostics: { length } } = this;
      const { next } = this.turn(structuredClone(body), scope, structuredClone(condition));
      this.failures = failures;
      this.diagnostics.length = length;
      this.known = both(known, next);
      if (this.known.size === known.size) break;
    }
    this.known = this.turn(body, scope, condition).after;
  }

  /** Revisa una vuelta. "next" es lo que se sabe al empezar otra, y "after", al salir del bucle. */
  private turn(body: Statement[], scope: Scope, condition?: Expression): { next: Known; after: Known } {
    const { known, jumps } = this;
    this.jumps = { next: [], out: [] };
    if (condition) {
      this.condition(condition, scope);
      const { yes, no } = this.facts(condition, scope);
      if (!(condition.kind === "Literal" && condition.value === true)) this.jumps.out.push(join(known, no));
      this.known = join(known, yes);
    } else this.jumps.out.push(known);
    this.loops++;
    this.block(body, scope);
    this.loops--;
    if (!alwaysLeaves(body, true)) this.jumps.next.push(this.known);
    const { next, out } = this.jumps;
    this.jumps = jumps;
    return { next: meet(next, known), after: meet(out, known) };
  }

  // ---------- lo que ya se comprobó ----------

  /** Revisa los caminos posibles. Después vale lo que se sabe en todos los que siguen de largo. */
  private ways(ways: { body: Statement[]; scope: Scope; facts?: Known }[]): void {
    const { known } = this;
    const after: Known[] = [];
    for (const { body, scope, facts } of ways) {
      this.known = join(known, facts ?? NONE);
      this.block(body, scope);
      if (!alwaysLeaves(body, true)) after.push(this.known);
    }
    this.known = meet(after, known);
  }

  /** Una condición que se tiene que cumplir para seguir. */
  private sure(condition: Expression, scope: Scope, help: string): void {
    this.assign("booleano", condition, scope, help);
    this.known = join(this.known, this.facts(condition, scope).yes);
  }

  /** Revisa una expresión sabiendo algo más. */
  private given(facts: Known, e: Expression, scope: Scope, expected?: NovaType): NovaType {
    const { known } = this;
    this.known = join(known, facts);
    const type = this.value(e, scope, expected);
    this.known = known;
    return type;
  }

  /** Qué tiene un valor si la condición se cumple, y qué si no se cumple. */
  private facts(e: Expression, scope: Scope): { yes: Known; no: Known } {
    if (e.kind === "Unary" && e.op === "hay") return { yes: this.present(e.operand, scope), no: NONE };
    if (e.kind === "Unary" && e.op === "no") {
      const { yes, no } = this.facts(e.operand, scope);
      return { yes: no, no: yes };
    }
    if (e.kind === "Binary" && (e.op === "y" || e.op === "o")) {
      const [a, b] = [this.facts(e.left, scope), this.facts(e.right, scope)];
      return e.op === "y" ? { yes: join(a.yes, b.yes), no: both(a.no, b.no) } : { yes: both(a.yes, b.yes), no: join(a.no, b.no) };
    }
    if (e.kind === "Binary" && (e.op === "==" || e.op === "!=")) {
      const present = e.right.kind === "Nothing" ? this.present(e.left, scope) : e.left.kind === "Nothing" ? this.present(e.right, scope) : NONE;
      return e.op === "==" ? { yes: NONE, no: present } : { yes: present, no: NONE };
    }
    return { yes: NONE, no: NONE };
  }

  /** Un dato, o un campo suyo. Lo demás no se recuerda. */
  private path(e: Expression, scope: Scope): [string, Variable] | undefined {
    if (e.kind === "Field") {
      const inside = this.path(e.target, scope);
      return inside && [`${inside[0]}.${e.name}`, inside[1]];
    }
    const variable = e.kind === "Name" ? scope.find(e.name) : undefined;
    return variable && [String(variable.id ??= this.count++), variable];
  }

  private present(e: Expression, scope: Scope): Known {
    const path = this.path(e, scope);
    return path ? new Map([path]) : NONE;
  }

  /** Si es opcional y ya se comprobó que está, el tipo de adentro. */
  private seen(e: Expression & { kind: "Name" | "Field" }, type: NovaType, scope: Scope): NovaType {
    const path = isOptional(type) ? this.path(e, scope) : undefined;
    if (!isOptional(type) || !path || !this.known.has(path[0])) return type;
    const why = path[1].shared ? "cambia adentro de una acción: entre medio puede quedar en nada" : this.later && path[1].global && path[1].mutable ? "puede cambiar antes de que alguien use la acción corta" : undefined;
    if (why) {
      this.refused.set(e.location, `"${rootOf(e)}" ${why}. Guardalo antes: fijo valor = ${dotted(e)}`);
      return type;
    }
    e.known = true;
    return type.optional;
  }

  /** Un valor que puede faltar. Comprobarlo dos veces no es un error: para eso sigue siendo opcional. */
  private maybe(e: Expression, scope: Scope): NovaType {
    const { known } = this;
    const path = this.path(e, scope);
    if (path) this.known = new Map([...known].filter(([key]) => key !== path[0]));
    const type = this.value(e, scope);
    this.known = known;
    return type;
  }

  /** Cambió: lo que se sabía de eso, y de lo que tiene adentro, ya no vale. */
  private drop(target: Expression, scope: Scope): void {
    const path = this.path(target, scope);
    if (path) this.known = new Map([...this.known].filter(([key]) => key !== path[0] && !key.startsWith(`${path[0]}.`)));
  }

  private checkReturn(s: Statement & { kind: "Return" }, scope: Scope): void {
    const { action } = this;
    if (action?.route && s.value) {
      if (this.value(s.value, scope) !== "html") {
        this.settle(action.returns, s.value, 'una ruta devuelve html, o una Respuesta de la biblioteca "web"');
        return;
      }
      // Devolver html es devolver una página con ese contenido.
      const page = this.names.get(this.module.web!)!.actions.get("página")!;
      s.value = { kind: "Call", name: page.name, callee: page.id, args: [s.value], type: page.returns, location: s.value.location };
      return;
    }
    if (action && action.returns !== "nada" && s.value) {
      this.assign(action.returns, s.value, scope, `"${action.name}" devuelve ${typeName(action.returns)}`);
      return;
    }
    const actual = s.value ? this.value(s.value, scope) : "nada";
    if (!action) this.report("N306", '"devolver" solo se usa dentro de una acción', s.location);
    else if (action.returns !== "nada") this.report("N306", "falta el valor a devolver", s.location, action.route ? "una ruta devuelve html o una Respuesta" : `"${action.name}" devuelve ${typeName(action.returns)}`);
    else if (s.value) {
      this.report("N306", `"${action.name}" no declara qué devuelve`, s.value.location, `agregá "devuelve ${typeName(actual)}" antes de los dos puntos de la acción`);
    }
  }

  // ---------- fallas ----------

  private canFail(what: string, location: SourceLocation, help: string): void {
    this.failures++;
    this.failing.push(this.known);
    if (!this.handled) this.report("N309", `${what} puede fallar y nadie lo atiende`, location, help);
  }

  private withHandler<T>(location: SourceLocation, work: () => T): T {
    const { handled, failures } = this;
    this.handled = true;
    this.failures = 0;
    const result = work();
    if (!this.failures) {
      this.report("N309", "acá no hay nada que pueda fallar", location,
        'solo fallan las acciones marcadas "o falla", como entero("..."); un error del programa, como dividir por cero, se corrige y no se atiende');
    }
    this.handled = handled;
    this.failures = failures;
    return result;
  }

  // ---------- expresiones ----------

  /** "expected" es el tipo del lugar donde va, si se sabe. Lo que ya se revisó no se revisa de nuevo. */
  private expression(e: Expression, scope: Scope, expected?: NovaType): NovaType {
    return e.type ??= this.infer(e, scope, expected);
  }

  private infer(e: Expression, scope: Scope, expected?: NovaType): NovaType {
    const inner = isOptional(expected) ? expected.optional : expected;
    switch (e.kind) {
      case "Literal":
        return typeof e.value === "string" ? "texto" : typeof e.value === "boolean" ? "booleano" : e.decimal ? "decimal" : "entero";
      case "Nothing": return { optional: "desconocido" };
      case "Limit": return e.value.as ?? this.expression(e.value, scope, expected); // ya se revisó
      case "Template":
        for (const part of e.parts) if (typeof part !== "string") this.value(part, scope);
        return "texto";
      case "Html":
        for (const part of e.parts) if (typeof part !== "string") this.htmlValue(part, scope);
        return "html";
      case "Name": {
        const variable = scope.find(e.name);
        if (variable) return this.seen(e, variable.type, scope);
        const action = this.here.actions.get(e.name);
        if (action && isFunction(inner)) return this.actionValue(e, action);
        if (isFunction(inner) && this.isBuiltin(e.name)) {
          this.report("N303", `"${e.name}" no se puede usar como valor porque viene con el lenguaje`, e.location, wrapped(e.name, inner.params.length));
          return "desconocido";
        }
        const struct = this.here.structs.get(e.name);
        const help = this.here.actions.has(e.name) ? `es una acción: se usa así: ${e.name}(...)`
          : struct ? `es una estructura: ${this.example(struct)}`
          : this.here.unions.has(e.name) ? `falta decir cuál: ${e.name}.${this.here.unions.get(e.name)!.options[0].name}`
          : e.name === "resultado" ? 'solo existe en "asegura", dentro de una acción que devuelve algo'
          : this.asOption(e.name) ?? this.elsewhere(e.name) ?? foreign(e.name) ?? suggest(e.name, isFunction(inner) ? [...scope.all(), ...this.here.actions.keys()] : scope.all());
        this.unknown(e.name, `"${e.name}" no existe`, e.location, help);
        return "desconocido";
      }
      case "List": return { list: this.common(e.items, scope, "todos los elementos de una lista son del mismo tipo", isList(inner) ? inner.list : undefined) };
      case "Dict": {
        const key = this.common(e.entries.map(x => x.key), scope, "todas las claves son del mismo tipo");
        const value = this.common(e.entries.map(x => x.value), scope, "todos los valores son del mismo tipo", isDict(inner) ? inner.value : undefined);
        if (key !== "texto" && key !== "entero" && key !== "desconocido") this.report("N303", "las claves de un diccionario son texto o entero", e.entries[0].key.location);
        if (isOptional(value)) this.report("N303", "los valores de un diccionario no pueden ser opcionales", e.location, "si no hay valor, no guardes la clave");
        return { key, value };
      }
      case "Unary":
        if (e.op === "no") {
          this.assign("booleano", e.operand, scope, '"no" se aplica a una condición');
          return "booleano";
        }
        if (e.op === "hay") {
          const type = this.maybe(e.operand, scope);
          if (!isOptional(type) && type !== "desconocido") this.report("N310", `esto siempre tiene un valor: es ${typeName(type)}`, e.operand.location, '"hay" se usa con valores opcionales');
          return "booleano";
        }
        return this.numeric(this.value(e.operand, scope), e.operand.location, "-");
      case "IfMissing": {
        const type = this.maybe(e.value, scope);
        if (!isOptional(type)) {
          if (type !== "desconocido") this.report("N310", `esto siempre tiene un valor: es ${typeName(type)}`, e.value.location, '"si falta" se usa con valores opcionales');
          this.value(e.fallback, scope);
          return type;
        }
        if (type.optional === "desconocido") {
          const actual = this.value(e.fallback, scope);
          this.settle({ optional: actual }, e.value, "");
          return actual;
        }
        this.assign(type.optional, e.fallback, scope, `el reemplazo tiene que ser ${typeName(type.optional)}`);
        return type.optional;
      }
      case "IfFails": {
        const type = this.withHandler(e.value.location, () => this.value(e.value, scope));
        this.assign(type, e.fallback, scope, `el reemplazo tiene que ser ${typeName(type)}`);
        return type;
      }
      case "Choose": {
        this.condition(e.condition, scope);
        const { yes, no } = this.facts(e.condition, scope);
        this.given(yes, e.then, scope, expected);
        this.given(no, e.otherwise, scope, expected);
        return this.common([e.then, e.otherwise], scope, "los dos valores tienen que ser del mismo tipo", expected);
      }
      case "Index": {
        const target = this.value(e.target, scope);
        this.notEmpty(e.target);
        if (isDict(target)) {
          this.assign(target.key, e.index, scope, `las claves son de tipo ${typeName(target.key)}`);
          return { optional: target.value };
        }
        this.assign("entero", e.index, scope, "la posición tiene que ser un entero");
        return this.element(target, e.target.location);
      }
      case "Field": {
        if (e.target.kind === "Name" && !scope.find(e.target.name) && this.here.unions.has(e.target.name)) {
          return this.infer(become(e, { kind: "Create", name: e.target.name, option: e.name, fields: [] }), scope, expected);
        }
        return this.seen(e, this.field(e, this.value(e.target, scope)), scope);
      }
      case "Create": return this.create(e, scope, inner);
      case "Is": {
        const type = this.value(e.value, scope);
        const union = this.unionOf(type);
        if (isOptional(type)) this.report("N310", "puede no haber un valor", e.value.location, OPTIONAL_HELP);
        else if (!union) {
          if (type !== "desconocido") this.report("N303", `"es ${e.option}" se usa con opciones, y esto es ${typeName(type)}`, e.location, "para comparar está: es igual a");
        } else if (!union.options.some(o => o.name === e.option)) this.report("N307", `"${union.name}" no tiene la opción "${e.option}"`, e.location, suggest(e.option, union.options.map(o => o.name)) ?? `sus opciones son: ${union.options.map(o => o.name).join(", ")}`);
        return "booleano";
      }
      case "Lambda": return this.lambda(e, scope, inner);
      case "ActionValue": throw new Error("ya revisado");
      case "FromJson":
        if (!this.module.library && !this.here.builtins.has("de_json")) this.report("N301", 'la acción "de_json" no existe', e.location, this.elsewhere("de_json"));
        this.assign("texto", e.value, scope, '"de_json" lee un texto');
        this.storable(e.target, e.location);
        this.canFail('"de_json"', e.location, FAILS_HELP);
        return e.target;
      case "Apply": {
        const type = this.value(e.target, scope);
        if (!isFunction(type)) {
          if (type !== "desconocido") this.report("N303", `esto es ${typeName(type)}, no una acción`, e.target.location);
          return this.ignore(e.args, scope);
        }
        if (e.args.length !== type.params.length) this.report("N305", `esta acción recibe ${type.params.length} ${type.params.length === 1 ? "valor" : "valores"} y le pasaste ${e.args.length}`, e.location);
        e.args.forEach((arg, i) => type.params[i] ? this.assign(type.params[i], arg, scope, `ahí va ${typeName(type.params[i])}`) : this.value(arg, scope));
        return type.returns;
      }
      case "Binary": return this.binary(e, scope);
      case "Call": return this.call(e, scope, expected);
    }
  }

  /** con x: cuenta */
  private lambda(e: Expression & { kind: "Lambda" }, scope: Scope, expected?: NovaType): NovaType {
    if (isFunction(expected) && expected.params.some(p => involves(p, t => t === "desconocido"))) return "desconocido"; // otro valor ya dio su error: ver "fit"
    if (!isFunction(expected) || expected.params.some(p => !isComplete(p) || involves(p, isFresh))) {
      const [param] = e.params;
      if (this.diagnostics.length > this.begun) return "desconocido";
      if (param) this.report("N303", `no se puede deducir el tipo de "${param.name}"`, e.location, "escribilo donde la guardás, por ejemplo: fijo f: acción(entero) devuelve entero = con n: n + 1");
      else this.report("N303", "falta decir qué tipo de acción es", e.location, "escribilo donde la guardás, por ejemplo: fijo f: acción() devuelve entero = con nada: 1");
      return "desconocido";
    }
    if (expected.params.length !== e.params.length) {
      this.report("N303", `se esperaba ${typeName(expected)}, pero esta recibe ${e.params.length} ${e.params.length === 1 ? "valor" : "valores"}`, e.location);
      return "desconocido";
    }
    const inner = new Scope(scope);
    e.params.forEach((p, i) => this.declare(inner, p.name, { type: expected.params[i], mutable: false, why: 'lo recibe "con"' }, p.location));
    const { handled, later } = this;
    this.handled = false; // la falla tiene que atenderse adentro: afuera ya no hay nadie
    this.later = true;
    let { returns } = expected;
    if (returns === "nada") this.expression(e.body, inner);
    else if (involves(returns, isFresh)) returns = this.value(e.body, inner);
    else this.assign(returns, e.body, inner, `tiene que devolver ${typeName(returns)}`);
    [this.handled, this.later] = [handled, later];
    return { params: expected.params, returns };
  }

  /** El nombre de una acción, donde se espera una acción. */
  private actionValue(e: Expression & { kind: "Name" }, action: ActionNode): NovaType {
    if (action.fails || action.variables.length) {
      this.report("N303", `"${e.name}" no se puede usar como valor porque ${action.fails ? "puede fallar" : "sirve para varios tipos"}`, e.location, `${wrapped(e.name, action.params.length)}${action.fails ? " si falla ..." : ""}`);
      return "desconocido";
    }
    become(e, { kind: "ActionValue", id: action.id });
    return { params: action.params.map(p => p.type), returns: action.returns };
  }

  /** Revisa los valores que se pasan, y deduce qué es cada tipo variable. */
  private fit(owner: { name: string; variables?: string[]; returns?: NovaType | "secuencia" }, params: { name: string; type: NovaType }[], args: Expression[], scope: Scope, location: SourceLocation, help: (p: { name: string; type: NovaType }) => string, start: Record<string, NovaType> = {}): Record<string, NovaType> {
    const variables = owner.variables ?? [];
    const rename = Object.fromEntries(variables.map(v => [v, { variable: `${v}'` }]));
    const types = params.map(p => replace(p.type, rename));
    const bound = Object.fromEntries(Object.entries(start).map(([v, t]) => [`${v}'`, t]));
    args.forEach((arg, i) => { if (types[i] && isFunction(types[i])) this.lacksWith(arg, scope); });
    const mentions = (i: number, v: string) => types[i] && involves(types[i], t => isVariable(t) && t.variable === `${v}'`);
    // Lo que no se pudo deducir porque el valor no tiene esa forma. Ese valor da su error: acá no hace falta otro.
    const missed: Record<string, NovaType> = {};
    if (variables.length) {
      // Las de "con" al final: necesitan saber qué reciben.
      for (const late of [false, true]) {
        if (late) for (const v of variables) if (!bound[`${v}'`] && args.some((arg, i) => arg.type && isComplete(arg.type) && mentions(i, v))) missed[`${v}'`] = "desconocido";
        args.forEach((arg, i) => {
          if (!types[i] || (arg.kind === "Lambda") !== late) return;
          const expected = replace(types[i], { ...bound, ...missed });
          learn(types[i], this.value(arg, scope, isFunction(expected) || !involves(expected, isFresh) ? expected : undefined), bound);
        });
      }
    }
    args.forEach((arg, i) => {
      if (types[i]) this.assign(replace(types[i], bound), arg, scope, help(params[i]));
      else this.value(arg, scope);
    });
    const result: Record<string, NovaType> = {};
    let asked = false;
    for (const v of variables) {
      const type = bound[`${v}'`];
      const known = !missed[`${v}'`] && !args.some((arg, i) => arg.type === "desconocido" && mentions(i, v));
      if (!known) result[v] = "desconocido"; // ese valor ya dio su error
      else if (!type || !isComplete(type)) {
        if (!asked) this.report("N303", `no se puede deducir qué es "${v}" en "${owner.name}"`, location, "guardá antes el valor en un dato con su tipo");
        asked = true;
      }
      else if (involves(type, isFunction)) this.report("N303", `"${v}" no puede ser una acción`, location);
      else if (isOptional(type) && [...params.map(p => p.type), (owner.returns ?? "nada") as NovaType].some(t => involves(t, x => (isOptional(x) && isVariable(x.optional) && x.optional.variable === v) || (isDict(x) && isVariable(x.value) && x.value.variable === v)))) {
        this.report("N303", `"${v}" no puede ser opcional en "${owner.name}"`, location);
      }
      result[v] ??= type ?? "desconocido";
    }
    return result;
  }

  /** personas.filtrar(p.edad > 17): a esa cuenta le falta "con p:" adelante. */
  private lacksWith(e: Expression, scope: Scope): void {
    if (e.type || e.kind === "Name") return;
    const { structs, unions, actions } = this.here;
    const stranger = looseNames(e).find(({ name }) => !scope.find(name) && !structs.has(name) && !unions.has(name) && !actions.has(name));
    if (!stranger) return;
    this.report("N301", `"${stranger.name}" no existe`, stranger.location, `si es cada elemento, falta decirlo adelante: con ${stranger.name}: ...`);
    e.type = "desconocido";
  }

  /** Un valor adentro del html: los textos se protegen solos, y el html ya hecho solo entra entre etiquetas. */
  private htmlValue({ value, place }: HtmlValue, scope: Scope): void {
    const type = this.value(value, scope);
    if (type === "texto" || type === "booleano" || isNumber(type)) return;
    if (type === "html" || (isList(type) && type.list === "html")) {
      if (place !== "html") this.report("N303", `acá va un texto, no ${typeName(type)}`, value.location, "el html entra solo entre etiquetas, no en un atributo ni en <title>");
    } else if (isOptional(type)) this.report("N310", "puede no haber un valor", value.location, OPTIONAL_HELP);
    else {
      this.report("N303", `no se puede poner ${typeName(type)} en el html`, value.location,
        isStruct(type) ? "usá sus campos uno por uno" : 'armá una "lista de html" con "por cada" y ponela acá');
    }
  }

  /** Tipo común de varios valores. Cada uno queda convertido a ese tipo. */
  private common(items: Expression[], scope: Scope, help: string, expected?: NovaType): NovaType {
    let type: NovaType = "desconocido";
    for (const item of items) {
      const actual = this.value(item, scope, expected);
      const next = unify(type, actual);
      if (next) type = next;
      else {
        this.report("N303", `se esperaba ${typeName(type)} pero esto es ${typeName(actual)}`, item.location, help);
        item.type = "desconocido"; // ya informado
      }
    }
    for (const item of items) this.settle(type, item, help);
    return type;
  }

  private field(e: Expression & { kind: "Field" }, target: NovaType): NovaType {
    if (target === "desconocido") return target;
    if (isOptional(target)) {
      this.report("N310", "puede no haber un valor", e.target.location, OPTIONAL_HELP);
      return "desconocido";
    }
    if (!isStruct(target)) {
      this.report("N307", `${typeName(target)} no tiene campos`, e.location, this.asAction(e.name) ?? foreign(e.name) ?? "el punto se usa solo con estructuras");
      return "desconocido";
    }
    const struct = this.structs.get(target.struct);
    const field = struct?.fields.find(f => f.name === e.name);
    if (field) return this.inside(field.type, struct!, target);
    if (this.unions.has(target.struct)) this.report("N307", `${typeName(target)} no tiene campos: depende de cuál opción sea`, e.location, 'usá "según" y traé el dato en su caso');
    if (struct) this.unknownField(struct, e.name, e.location);
    return "desconocido";
  }

  private unknownField(struct: Pick<StructNode, "name" | "fields">, name: string, location: SourceLocation): void {
    const names = struct.fields.map(f => f.name);
    this.report("N307", `"${struct.name}" no tiene un campo "${name}"`, location, this.asAction(name) ?? suggest(name, names) ?? `sus campos son: ${names.join(", ")}`);
  }

  private binary(e: Expression & { kind: "Binary" }, scope: Scope): NovaType {
    if (e.op === "y" || e.op === "o") {
      this.assign("booleano", e.left, scope, `"${e.op}" une dos condiciones`);
      // La segunda se mira solo si la primera se cumple, o si no se cumple.
      this.given(this.facts(e.left, scope)[e.op === "y" ? "yes" : "no"], e.right, scope);
      this.assign("booleano", e.right, scope, `"${e.op}" une dos condiciones`);
      return "booleano";
    }
    const left = this.value(e.left, scope);
    const right = this.value(e.right, scope);
    if (e.op === "==" || e.op === "!=") {
      const type = unify(left, right);
      if (!type) {
        const union = this.unionOf(left) ?? this.unionOf(right);
        this.report("N303", `no se puede comparar ${typeName(left)} con ${typeName(right)}`, e.location, union && `para saber qué opción es se escribe: es ${union.options[0].name}`);
      } else if (this.hasAction(type)) this.report("N303", "las acciones no se pueden comparar", e.location);
      else {
        this.settle(type, e.left, "los dos lados tienen que ser del mismo tipo");
        this.settle(type, e.right, "los dos lados tienen que ser del mismo tipo");
      }
      return "booleano";
    }
    if (e.op === "+" && (left === "html" || right === "html") && !isOptional(left) && !isOptional(right)) {
      if (!same(left, right)) this.report("N303", `no se puede sumar ${typeName(left)} con ${typeName(right)}`, e.location, 'para meter un valor en el html usá llaves: html "<b>{nombre}</b>"');
      return "html";
    }
    if (e.op === "+" && (left === "texto" || right === "texto") && !isOptional(left) && !isOptional(right)) {
      if (!same(left, right)) {
        this.report("N303", `no se puede sumar ${typeName(left)} con ${typeName(right)}`, e.location, 'para armar un texto usá llaves: "Edad: {edad}"');
        return "desconocido";
      }
      return "texto";
    }
    if (e.op === "+" && (isList(left) || isList(right)) && !isOptional(left) && !isOptional(right)) {
      const type = unify(left, right);
      if (!type) {
        this.report("N303", `no se puede sumar ${typeName(left)} con ${typeName(right)}`, e.location, "las dos listas tienen que guardar lo mismo");
        return "desconocido";
      }
      this.settle(type, e.left, "");
      this.settle(type, e.right, "");
      return type;
    }
    if (["<", ">", "<=", ">="].includes(e.op) && (left === "texto" || right === "texto") && !isOptional(left) && !isOptional(right)) {
      if (!same(left, right)) this.report("N303", `no se puede comparar ${typeName(left)} con ${typeName(right)}`, e.location);
      return "booleano";
    }
    if (same(left, right) && !isNumber(left) && !isOptional(left)) { // un error, y no uno por lado
      this.report("N303", `"${e.op}" no se puede usar con ${typeName(left)}`, e.location, `trabaja con enteros y decimales${isVariable(left) ? `, y "${left.variable}" puede ser cualquier tipo` : ""}`);
      return "+-*/%".includes(e.op) ? "desconocido" : "booleano";
    }
    const a = this.numeric(left, e.left.location, e.op);
    const b = this.numeric(right, e.right.location, e.op);
    if (!"+-*/%".includes(e.op)) return "booleano";
    if (a === "desconocido" || b === "desconocido") return "desconocido";
    // Dividir siempre da decimal: 10 / 4 es 2.5. Para la división entera está cociente(10, 4).
    return e.op !== "/" && a === "entero" && b === "entero" ? "entero" : "decimal";
  }

  private storable(type: NovaType, location: SourceLocation): void {
    if (storable(type, id => this.structs.get(id) ?? this.unions.get(id)) && !involves(type, isVariable)) return;
    this.report("N303", `${typeName(type)} no se puede pasar a JSON`, location, involves(type, isVariable) ? "adentro de una acción con tipos variables no se sabe qué forma tiene" : "el html y las acciones no se pueden guardar");
  }

  private hasAction(type: NovaType, seen = new Set<string>()): boolean {
    return involves(type, t => {
      if (!isStruct(t) || seen.has(t.struct)) return isFunction(t);
      seen.add(t.struct);
      const fields = this.structs.get(t.struct)?.fields ?? this.unions.get(t.struct)?.options.flatMap(o => o.fields) ?? [];
      return fields.some(f => this.hasAction(f.type, seen));
    });
  }

  private numeric(type: NovaType, location: SourceLocation, op: string): NovaType {
    if (isNumber(type)) return type;
    if (isOptional(type)) this.report("N310", "puede no haber un valor", location, OPTIONAL_HELP);
    else this.report("N303", `se esperaba un número pero esto es ${typeName(type)}`, location, `"${op}" trabaja con enteros y decimales`);
    return "desconocido";
  }

  private create(e: Expression & { kind: "Create" }, scope: Scope, expected?: NovaType): NovaType {
    const union = e.option !== undefined ? this.here.unions.get(e.name) : undefined;
    const option = union?.options.find(o => o.name === e.option);
    if (union && !option) {
      this.report("N307", `"${union.name}" no tiene la opción "${e.option}"`, e.location, suggest(e.option!, union.options.map(o => o.name)) ?? `sus opciones son: ${union.options.map(o => o.name).join(", ")}`);
      for (const f of e.fields) this.value(f.value, scope);
      return "desconocido";
    }
    if (e.option !== undefined && !union) {
      this.report("N301", `las opciones "${e.name}" no existen`, e.location, scope.find(e.name) ? "los valores de una acción van sin nombre" : this.elsewhere(e.name) ?? suggest(e.name, this.here.unions.keys()));
      for (const f of e.fields) this.value(f.value, scope);
      return "desconocido";
    }
    const struct: Omit<StructNode, "kind"> | undefined = option ? { ...option, name: `${e.name}.${option.name}`, id: union!.id, variables: union!.variables } : this.here.structs.get(e.name);
    const given = new Set<string>();
    for (const field of e.fields) {
      const declared = struct?.fields.find(f => f.name === field.name);
      if (!declared) this.value(field.value, scope);
      if (!struct) continue;
      if (given.has(field.name)) this.report("N307", `el campo "${field.name}" está repetido`, field.location);
      given.add(field.name);
      if (!declared) this.unknownField(struct, field.name, field.location);
    }
    if (!struct) {
      this.unknown(e.name, `la estructura "${e.name}" no existe`, e.location,
        this.here.actions.has(e.name) ? `es una acción: los valores van sin nombre: ${e.name}(...)` : this.asOption(e.name) ?? this.elsewhere(e.name) ?? suggest(e.name, this.here.structs.keys()));
      return "desconocido";
    }
    for (const f of struct.fields) {
      if (given.has(f.name) || !f.default) continue;
      e.fields.push({ name: f.name, value: unchecked(f.default), location: e.location });
      given.add(f.name);
    }
    const missing = struct.fields.filter(f => !given.has(f.name)).map(f => `"${f.name}"`);
    if (missing.length) this.report("N307", `falta completar ${missing.join(", ")}`, e.location, this.example(struct));
    // Lo que se sabe del lugar donde se guarda ayuda a deducir: dato p: Pila de texto = Pila()
    const known = isStruct(expected) && expected.struct === struct.id ? expected.args ?? [] : [];
    const start = Object.fromEntries(struct.variables.flatMap((v, i) => known[i] && isComplete(known[i]) && !involves(known[i], isFresh) ? [[v, known[i]]] : []));
    const fields = e.fields.filter(f => struct.fields.some(g => g.name === f.name));
    const bound = this.fit(struct, fields.map(f => struct.fields.find(g => g.name === f.name)!), fields.map(f => f.value), scope, e.location, f => `el campo "${f.name}" es de tipo ${typeName(f.type)}`, start);
    for (const f of fields) {
      const { limits } = struct.fields.find(g => g.name === f.name)!;
      if (limits) this.limit(limits, f.name, f.value);
    }
    return struct.variables.length ? { struct: struct.id, args: struct.variables.map(v => bound[v]) } : { struct: struct.id };
  }

  private example(struct: { name: string; fields: Parameter[] }): string {
    return `se crea así: ${struct.name}(${struct.fields.map(f => `${f.name}: ...`).join(", ")})`;
  }

  /** Pago.tarjeta() vale si todos sus datos tienen un valor por defecto. Pago.tarjeta(3) y Luz.roja() no. */
  private optionCall(e: Expression & { kind: "Call" }, union: UnionNode, scope: Scope, expected?: NovaType): NovaType {
    const option = union.options.find(o => o.name === e.name);
    const name = `${union.name}.${e.name}`;
    if (option && !option.fields.length) this.report("N305", `"${e.name}" no lleva datos`, e.location, `se escribe sin paréntesis: ${name}`);
    else if (option && e.args.length > 1) this.report("N307", "faltan los nombres de los datos", e.location, this.example({ ...option, name }));
    else return this.infer(become(e, { kind: "Create", name: union.name, option: e.name, fields: [] }), scope, expected);
    return this.ignore(e.args.slice(1), scope);
  }

  private call(e: Expression & { kind: "Call" }, scope: Scope, expected?: NovaType): NovaType {
    const owner = e.dotted && e.args[0].kind === "Name" && !scope.find(e.args[0].name) ? this.here.unions.get(e.args[0].name) : undefined;
    if (owner) return this.optionCall(e, owner, scope, expected);
    if (e.dotted) { // botón.al_tocar("hola"), si al_tocar es un campo
      const first = this.value(e.args[0], scope);
      const struct = isStruct(first) ? this.structs.get(first.struct) : undefined;
      const field = struct?.fields.find(f => f.name === e.name);
      if (field && isFunction(field.type)) {
        const [target, ...args] = e.args;
        return this.infer(become(e, { kind: "Apply", target: { kind: "Field", target, name: e.name, location: e.location }, args }), scope);
      }
    }
    const variable = scope.find(e.name);
    if (variable?.type === "desconocido") return this.ignore(e.args, scope);
    if (variable && isFunction(variable.type)) {
      return this.infer(become(e, { kind: "Apply", target: { kind: "Name", name: e.name, location: e.location }, args: e.args }), scope);
    }
    if (!e.args.length && this.here.structs.has(e.name)) return this.infer(become(e, { kind: "Create", name: e.name, fields: [] }), scope, expected);
    const builtin = fold(e.name);
    // Si una acción propia se llama igual, eso ya dio su error: acá vale la propia, para no dar otro.
    if (this.isBuiltin(e.name) && !this.here.actions.has(e.name)) return this.builtin(e, builtin, scope);
    const struct = this.here.structs.get(e.name);
    if (struct) {
      for (const arg of e.args) this.value(arg, scope);
      this.report("N307", "faltan los nombres de los campos", e.location, this.example(struct));
      return { struct: struct.id };
    }
    const action = this.here.actions.get(e.name);
    if (!action) {
      this.ignore(e.args, scope);
      if (e.dotted && e.args[0].type === "desconocido") return "desconocido"; // console.log("a"): ya se avisó de "console"
      this.unknown(e.name, `la acción "${e.name}" no existe`, e.location,
        ["cortar", "seguir"].includes(fold(e.name)) ? `va solo, sin paréntesis: ${e.name}` : this.elsewhere(e.name) ?? foreign(e.name) ?? suggest(e.name, [...this.here.actions.keys(), ...Object.values(BUILTINS).filter(b => !b.internal).map(b => b.name)]));
      return "desconocido";
    }
    e.callee = action.id;
    const given = e.args.length;
    for (const p of action.params.slice(given)) if (p.default) e.args.push(unchecked(p.default));
    if (e.args.length !== action.params.length) {
      const [least, most] = [action.params.filter(p => !p.default).length, action.params.length];
      const n = least === most ? `${most}` : `entre ${least} y ${most}`;
      this.report("N305", `"${e.name}" recibe ${n} ${n === "1" ? "valor" : "valores"} y le pasaste ${given}`, e.location);
    }
    const bound = this.fit(action, action.params, e.args, scope, e.location, p => `el parámetro "${p.name}" es de tipo ${typeName(p.type)}`);
    action.params.forEach((p, i) => { if (p.limits && e.args[i]) this.limit(p.limits, p.name, e.args[i], false); });
    if (action.variables.length) e.bound = bound;
    if (action.fails) this.canFail(`"${e.name}"`, e.location, FAILS_HELP);
    return replace(action.returns, bound);
  }

  private builtin(e: Expression & { kind: "Call" }, key: string, scope: Scope): NovaType {
    const { name, params, returns, fails } = BUILTINS[key];
    if (e.args.length !== params.length) {
      this.report("N305", `"${name}" recibe ${params.length} ${params.length === 1 ? "valor" : "valores"} y le pasaste ${e.args.length}`, e.location);
      for (const arg of e.args) this.value(arg, scope);
      return returns === "secuencia" ? "desconocido" : returns as NovaType;
    }
    if (BUILTINS[key].variables) {
      const { ordered, numeric } = BUILTINS[key];
      const bound = this.fit(BUILTINS[key], params.map(type => ({ name: "", type: type as NovaType })), e.args, scope, e.location, p => `"${name}" recibe ${typeName(p.type)}`);
      const wrong = (v?: string) => v && !isNumber(bound[v]) && !(v === ordered && bound[v] === "texto");
      if (wrong(ordered) || wrong(numeric)) this.report("N303", `"${name}" no sirve con ${typeName(bound[(ordered ?? numeric)!])}`, e.location, ordered ? "sirve con enteros, decimales y textos" : "sirve con enteros y decimales");
      e.bound = bound;
      return replace(returns as NovaType, bound);
    }
    if (key === "de_json") this.report("N201", "falta decir qué tipo tiene que tener", e.location, "se escribe: de_json(texto) como Persona");
    if (params[0] === "cualquiera") {
      this.storable(this.value(e.args[0], scope), e.args[0].location);
      this.notEmpty(e.args[0]);
      return returns as NovaType;
    }
    let item: NovaType = "desconocido"; // para contiene(lista, elemento)
    let whole: NovaType = "desconocido"; // para tramo(lista, desde, hasta)
    e.args.forEach((arg, i) => {
      const expected = params[i];
      if (expected === "cualquiera") return;
      if (expected === "elemento") this.assign(item, arg, scope, `se busca un valor de tipo ${typeName(item)}`);
      else if (expected !== "colección" && expected !== "secuencia") {
        this.assign(expected, arg, scope, key === "entero" ? "para pasar un decimal a entero usá redondear(...)" : `"${name}" recibe ${typeName(expected)}`);
      } else {
        const type = whole = this.value(arg, scope);
        if (key !== "largo") this.notEmpty(arg);
        if (isList(type)) item = type.list;
        else if (isDict(type) && expected === "colección") item = type.key;
        else if (type === "texto") item = "texto";
        else if (isOptional(type)) this.report("N310", "puede no haber un valor", arg.location, OPTIONAL_HELP);
        else if (type !== "desconocido") this.report("N303", `"${name}" recibe un texto${expected === "colección" ? ", una lista o un diccionario" : " o una lista"}, no ${typeName(type)}`, arg.location);
        if (item !== "desconocido" && params.includes("elemento") && this.hasAction(item)) this.report("N303", "las acciones no se pueden comparar", arg.location);
      }
    });
    if (fails) this.canFail(`"${name}"`, e.location, FAILS_HELP);
    return returns === "secuencia" ? whole : returns as NovaType;
  }

  // ---------- utilidades ----------

  /** Revisa lo que recibe algo que no existe. Una acción corta no: nadie dice qué recibe. */
  private ignore(args: Expression[], scope: Scope): NovaType {
    for (const arg of args) if (arg.kind !== "Lambda") this.value(arg, scope);
    return "desconocido";
  }

  /** Como expression, pero rechaza acciones que no devuelven nada. */
  private value(e: Expression, scope: Scope, expected?: NovaType): NovaType {
    const type = this.expression(e, scope, expected);
    if (type !== "nada") return type;
    this.report("N303", "esta acción no devuelve ningún valor", e.location);
    return e.type = "desconocido";
  }

  private condition(e: Expression, scope: Scope): void {
    this.assign("booleano", e, scope, "la condición tiene que ser verdadera o falsa");
  }

  /** Revisa que una expresión pueda guardarse en un lugar de ese tipo. */
  private assign(expected: NovaType, e: Expression, scope: Scope, help: string): NovaType {
    const actual = this.value(e, scope, expected);
    this.settle(expected, e, help);
    return actual;
  }

  /** Adapta un valor ya revisado al tipo del lugar: [1, 2] puede ser lista de decimal, y [] cualquier lista. */
  private settle(expected: NovaType, e: Expression, help: string): void {
    const inner = isOptional(expected) ? expected.optional : expected;
    if (e.kind === "List" && isList(inner) && isList(e.type)) {
      for (const item of e.items) this.settle(inner.list, item, `la lista guarda ${typeName(inner.list)}`);
      e.type = inner;
    } else if (e.kind === "Dict" && isDict(inner) && isDict(e.type)) {
      for (const { key, value } of e.entries) {
        this.settle(inner.key, key, `las claves son de tipo ${typeName(inner.key)}`);
        this.settle(inner.value, value, `los valores son de tipo ${typeName(inner.value)}`);
      }
      e.type = inner;
    } else if (e.kind === "Nothing" && isOptional(expected)) {
      e.type = expected;
    } else if (!this.match(expected, e.type!, e.location, help)) return;
    e.as = expected;
  }

  /** Un número escrito se controla acá; los demás, al ejecutar. En un parámetro ya los controla su "requiere". */
  private limit(limits: Limits, name: string, e: Expression, later = true): void {
    if (e.kind === "Limit" || e.kind === "Nothing" || e.type === "desconocido") return;
    const literal = e.kind === "Unary" && e.op === "-" ? e.operand : e;
    if (literal.kind === "Literal" && typeof literal.value === "number") {
      const value = literal === e ? literal.value : -literal.value;
      if (!within(limits, value)) this.report("N313", `${limitRule(name, limits)}, y esto es ${value}`, e.location, "poné un valor que cumpla, o cambiá los límites");
    } else if (later) {
      const value = { ...e } as Expression;
      const type = value.as ?? value.type;
      become(e, { kind: "Limit", value, limits, name, type, as: type });
    }
  }

  private match(expected: NovaType, actual: NovaType, location: SourceLocation, help: string): boolean {
    if (fits(expected, actual)) return true;
    if (isOptional(actual) && actual.optional !== "desconocido" && fits(expected, actual.optional)) {
      this.report("N310", "puede no haber un valor", location, OPTIONAL_HELP);
      return false;
    }
    if (expected === "entero" && actual === "decimal") help += "; para convertirlo usá redondear(...), o cociente(a, b) si querés la división entera";
    if (expected === "html" && actual === "texto") help += '; un texto entra en el html así: html "{nombre}"';
    if (typeName(expected) === typeName(actual)) {
      this.report("N303", `"${typeName(actual)}" es otro tipo con el mismo nombre, de otro archivo`, location, `hay dos tipos con ese nombre: definilo en un solo archivo y traelo a los demás con "usar"`);
      return false;
    }
    if (isOptional(actual) && actual.optional === "desconocido") help += '; solo un tipo "opcional" admite nada';
    const union = this.unionOf(expected);
    if (union && actual === "texto") help += `; una opción se escribe sin comillas: ${union.name}.${union.options[0].name}`;
    if (isFunction(expected) && !isFunction(actual)) help += `; una acción corta se escribe: con ${letters(expected.params.length)}: ...`;
    this.report("N303", `se esperaba ${typeName(expected)} pero esto es ${typeName(actual)}`, location, help);
    return false;
  }

  private element(type: NovaType, location: SourceLocation): NovaType {
    if (isList(type)) return type.list;
    if (isOptional(type)) this.report("N310", "puede no haber un valor", location, OPTIONAL_HELP);
    else if (type !== "desconocido") this.report("N303", `se esperaba una lista pero esto es ${typeName(type)}`, location);
    return "desconocido";
  }

  /** Tipo de un lugar modificable, avisando si su dato es fijo o no existe. "inside": cambia algo de adentro, así que tiene que haber un valor. */
  private place(e: Expression, scope: Scope, inside = false): NovaType {
    if (e.kind === "Field") {
      const type = this.field(e, this.place(e.target, scope, true));
      return e.type = inside ? this.seen(e, type, scope) : type;
    }
    if (e.kind === "Index") {
      const target = this.place(e.target, scope, true);
      this.assign(isDict(target) ? target.key : target === "desconocido" ? target : "entero", e.index, scope,
        isDict(target) ? `las claves son de tipo ${typeName(target.key)}` : "la posición tiene que ser un entero");
      return e.type = isDict(target) ? target.value : this.element(target, e.target.location);
    }
    if (e.kind !== "Name") return this.value(e, scope);
    const { name, location } = e;
    const variable = scope.find(name);
    if (!variable) {
      this.unknown(name, `"${name}" no existe`, location, this.elsewhere(name) ?? suggest(name, scope.all()) ?? `para crearlo: dato ${name} = ...`);
      return e.type = "desconocido";
    }
    if (!variable.mutable) {
      this.report("N304", `no se puede cambiar "${name}" porque ${variable.why}`, location,
        variable.from ? "hacé en ese archivo una acción que lo cambie, y usala desde acá"
          : variable.why === "es fijo" ? 'si tiene que cambiar, declaralo con "dato"' : "guardalo en un dato propio y cambiá ese");
    }
    return e.type = inside ? this.seen(e, variable.type, scope) : variable.type;
  }

  private declare(scope: Scope, name: string, variable: Variable, location: SourceLocation): void {
    if (scope.taken(name)) {
      const from = scope.find(name)?.from;
      this.report("N302", `"${name}" ya existe`, location, from ? `viene de ${from}: ${RENAME}` : `para modificarlo: cambiar ${name} a ...`);
      variable = { ...variable, type: "desconocido" }; // puede ser cualquiera de los dos
    }
    scope.names.set(name, variable);
  }

  /** Un nombre que no existe. Si es algo que no se pudo traer, el error ya está en su "usar". */
  private unknown(name: string, message: string, location: SourceLocation, help?: string, code = "N301"): void {
    if (!this.here.lost.has(name)) this.report(code, message, location, help);
  }

  private report(code: string, message: string, location: SourceLocation, help?: string): void {
    // Un valor por defecto se copia en cada lugar donde se usa: si está mal, el error es uno.
    const { file, line, column } = location;
    if (this.diagnostics.some(d => d.code === code && d.message === message && d.location.line === line && d.location.column === column && d.location.file === file)) return;
    this.diagnostics.push({ code, message, location, help: (code === "N310" ? this.refused.get(location) : undefined) ?? help });
  }
}

type Change = Statement & { kind: "Change" };
/** Todos los "cambiar" de estas instrucciones, también los de adentro. */
function changes(node: unknown): Change[] {
  if (typeof node !== "object" || node === null) return [];
  const s = node as Statement;
  return [...(s.kind === "Change" ? [s] : []), ...Object.values(node).flatMap(changes)];
}

/** El dato de donde sale un lugar: "a" en a.b[0].c. */
const rootOf = (e: Expression): string => e.kind === "Name" ? e.name : e.kind === "Field" || e.kind === "Index" ? rootOf(e.target) : "";
/** Un dato o un campo, como se escribe. */
const dotted = (e: Expression): string => e.kind === "Field" ? `${dotted(e.target)}.${e.name}` : rootOf(e);

/** Copia de un valor por defecto. Las listas y los "nada" se revisan de nuevo en su nuevo lugar; lo que se crea ya se revisó en su archivo. */
function unchecked(e: Expression): Expression {
  if (e.type === "desconocido") return e; // ya dio su error
  const copy = structuredClone(e);
  const clean = (node: Expression) => {
    if (node.kind === "Create") return;
    delete node.type;
    delete node.as;
    if (node.kind === "List") node.items.forEach(clean);
    if (node.kind === "Dict") node.entries.forEach(x => { clean(x.key); clean(x.value); });
    if (node.kind === "Unary") clean(node.operand);
  };
  clean(copy);
  return copy;
}

/** Cómo llamar a lo que recibe una acción corta: "x", o "a, b". */
const letters = (count: number): string => count === 1 ? "x" : [..."abcdefgh"].slice(0, count).join(", ");

/** Cómo pasar una acción que no sirve sola como valor. */
const wrapped = (name: string, count: number): string => `envolvela: con ${letters(count)}: ${name}(${letters(count)})`;

/** Los nombres que usa una cuenta, sin entrar en las acciones cortas. */
function looseNames(node: unknown): (Expression & { kind: "Name" })[] {
  if (typeof node !== "object" || node === null) return [];
  const e = node as Expression;
  return e.kind === "Lambda" ? [] : e.kind === "Name" ? [e] : Object.values(node).flatMap(looseNames);
}

/** Un tipo que ya dio su error pasa a ser "desconocido", que combina con todo. */
function forget(node: unknown, wrong: ReadonlySet<unknown>): void {
  if (typeof node !== "object" || node === null) return;
  for (const [key, child] of Object.entries(node)) {
    if (wrong.has(child)) (node as Record<string, unknown>)[key] = "desconocido";
    else forget(child, wrong);
  }
}

/** Lo que crea un valor escrito, con lo que tiene adentro. */
function creations(node: unknown): (Expression & { kind: "Create" })[] {
  if (typeof node !== "object" || node === null) return [];
  const inner = Object.values(node).flatMap(creations);
  return (node as Expression).kind === "Create" ? [node as Expression & { kind: "Create" }, ...inner] : inner;
}

/** Cambia un nodo por otro en el mismo lugar del árbol: recién acá se sabe qué era. */
function become(e: Expression, other: object): Expression {
  const { location } = e;
  for (const key of Object.keys(e)) delete (e as unknown as Record<string, unknown>)[key];
  return Object.assign(e, { location }, other);
}

/** Revisa nombres, tipos y mutabilidad de todos los archivos antes de ejecutar nada. */
export function check(modules: Module[], main: Module): Diagnostic[] {
  const checker = new Checker(main);
  const order = new Map(modules.map((m, i) => [m.file, i]));
  // El reparto de pedidos solo tiene sentido si las rutas están bien.
  for (const module of modules.filter(m => !m.routes)) checker.check(module);
  checker.checkServer(modules);
  if (!checker.diagnostics.length) for (const module of modules.filter(m => m.routes)) checker.check(module);
  if (!checker.diagnostics.length) checker.diagnostics.push(...checkPermits(modules));
  return checker.diagnostics.sort((a, b) => order.get(a.location.file)! - order.get(b.location.file)!
    || a.location.line - b.location.line || a.location.column - b.location.column);
}
