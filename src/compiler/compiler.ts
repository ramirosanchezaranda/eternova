import { fail, fold, NovaError, type SourceLocation } from "../diagnostics.js";
import type { Module } from "../modules.js";
import { lastUses } from "../uses.js";
import { asAction, dispatcherOf, freeNames, hasCall, isDict, isVariable, isList, isOptional, isSecret, isStruct, limitedType, limitRule, pathOf, splitProgram } from "../types.js";
import type { ActionNode, Expression, HtmlValue, Limits, NovaType, Parameter, Statement, StructNode, UnionNode } from "../ast/nodes.js";
import { createRuntime, NovaExit, NovaFailure, toText, type Host, type Reply, type Request, type Server } from "../runtime/runtime.js";
import { partsOf, type Part } from "../runtime/forms.js";
import { createBridge, type Compiled } from "./bridge.js";

interface Variable { js: string; global: boolean; loop: boolean; unready: boolean; saved?: string }

class Scope {
  readonly names = new Map<string, Variable>();
  constructor(readonly parent?: Scope) {}
  find(name: string): Variable { return this.names.get(name) ?? this.parent!.find(name); }
}

/** ¿Puede ser una lista, un diccionario o una estructura? */
const isCompound = (e: Expression) => typeof (isOptional(e.type) ? e.type.optional : e.type) === "object";
/** ¿El valor ya está guardado en algún dato? Entonces guardarlo en otro lado lo comparte. */
const isPlace = (e: Expression): boolean => e.kind === "Name" || e.kind === "Index" || e.kind === "Field"
  || ((e.kind === "IfMissing" || e.kind === "IfFails") && (isPlace(e.value) || isPlace(e.fallback)))
  || (e.kind === "Choose" && (isPlace(e.then) || isPlace(e.otherwise)));
const isDecimal = (e: Expression): e is Expression & { kind: "Binary"; type: "decimal" } =>
  e.kind === "Binary" && e.type === "decimal";

/** "Persona@2" no es un nombre válido en JavaScript, pero "Persona$2" sí. */
const jsName = (id: string) => id.replace("@", "$");


/**
 * Traduce un programa ya revisado a JavaScript. Como los tipos ya se conocen,
 * los números y condiciones pasan a ser operaciones directas que V8 optimiza.
 */
class Compiler {
  readonly locations: SourceLocation[] = [];
  private readonly actions = new Map<string, ActionNode>();
  private readonly structs = new Map<string, StructNode>();
  private readonly unions = new Map<string, UnionNode>();
  private readonly out: string[] = [];
  private counter = 0;
  private inAction = false;
  private inLibrary = false;
  private saves = false;

  /** Todos los archivos quedan en un solo programa, cada uno después de los que usa. */
  program(modules: Module[], main: Module, tests: ActionNode[]): string {
    for (const { ast } of modules) {
      for (const s of ast.body) {
        if (s.kind === "Action") this.actions.set(s.id, s);
        if (s.kind === "Struct") this.structs.set(s.id, s);
        if (s.kind === "Union") this.unions.set(s.id, s);
      }
    }
    this.saves = modules.some(m => m.ast.body.some(s => s.kind === "Declare" && s.saved));
    this.shapes = this.saves || modules.some(m => usesJson(m.ast));
    this.out.push('"use strict";');
    for (const { id, name, fields } of this.structs.values()) this.record(`s_${jsName(id)}`, name, fields);
    for (const { id, fields, variables } of this.structs.values()) this.describe(`s_${jsName(id)}`, fields, variables);
    // Cada opción es como una estructura; "$option" dice cuál es. Las que no llevan datos son siempre la misma.
    for (const { id, options, variables } of this.unions.values()) {
      options.forEach((o, i) => {
        const js = `o_${jsName(id)}_${i}`;
        this.record(js, o.name, o.fields);
        this.out.push(`${js}.prototype.$option = ${i};`);
        if (!o.fields.length) this.out.push(`${js}.only = new ${js}();`);
        this.describe(js, o.fields, variables);
      });
    }

    const files = new Map(modules.map(module => [module, { globals: new Scope(), ...splitProgram(module.ast) }]));
    for (const [module, { globals, main, unready }] of files) {
      for (const [use, target] of module.targets) {
        for (const { name } of use.names) {
          const variable = files.get(target)!.globals.names.get(name);
          if (variable) globals.names.set(name, variable);
        }
      }
      for (const s of main) {
        if (s.kind === "Declare") this.out.push(`let ${this.declare(globals, s.name, { global: true, unready: unready.has(s.name), saved: s.saved?.path }).js};`);
      }
    }
    for (const [{ ast }, { globals }] of files) for (const s of ast.body) if (s.kind === "Action") this.action(s, globals);
    // Van antes que el programa: si termina con "salir", las pruebas se pueden ejecutar igual.
    if (tests.length) {
      for (const test of tests) this.action(test, files.get(main)!.globals);
      this.out.push(`$.define([${tests.map(t => `a_${t.id}`).join(", ")}]);`);
    }
    for (const { globals, main } of files.values()) {
      for (const s of main) {
        if (s.kind === "Declare") {
          const { js } = globals.find(s.name);
          const value = this.stored(s.value, globals);
          this.out.push(s.saved ? `${js} = $.keep(${JSON.stringify(s.saved.path)}, ${this.limited(s.type!, s.limits)}, () => ${value}, () => ${js}, x => { ${js} = x; }, ${this.at(s.saved.location)});` : `${js} = ${value};`);
        } else this.statement(s, globals);
        if (this.saves) this.out.push("$.save();");
      }
    }
    const list = (ids: Iterable<string>, prefix: string) => [...ids].map(id => `${JSON.stringify(id)}: ${prefix}${jsName(id)}`).join(", ");
    this.out.push(`return { actions: { ${list(this.actions.keys(), "a_")} }, structs: { ${list(this.structs.keys(), "s_")} }, options: { ${[...this.unions.values()].map(u => `${JSON.stringify(u.id)}: [${u.options.map((_, i) => `o_${jsName(u.id)}_${i}`).join(", ")}]`).join(", ")} } };`);
    return this.out.join("\n");
  }

  private shapes = false;
  /** Usos en los que un dato local se puede entregar sin compartirlo. */
  private last = new Set<Expression>();

  /** Qué forma tiene un tipo, para leerlo de un JSON. */
  private shape(type: NovaType, variables: string[] = []): string {
    const inner = (t: NovaType) => this.shape(t, variables);
    if (isList(type)) return `{ list: ${inner(type.list)} }`;
    if (isDict(type)) return `{ key: ${inner(type.key)}, value: ${inner(type.value)} }`;
    if (isOptional(type)) return `{ optional: ${inner(type.optional)} }`;
    if (isVariable(type)) return `t${variables.indexOf(type.variable)}`;
    if (!isStruct(type)) return JSON.stringify(type);
    const args = `[${(type.args ?? []).map(inner).join(", ")}]`;
    const union = this.unions.get(type.struct);
    return union ? `{ options: [${union.options.map((_, i) => `o_${jsName(union.id)}_${i}`).join(", ")}], args: ${args} }` : `{ struct: s_${jsName(type.struct)}, args: ${args} }`;
  }

  private limited(type: NovaType, limits: Limits | undefined, variables: string[] = []): string {
    if (!limits) return this.shape(type, variables);
    const shape = `{ limit: ${JSON.stringify(isOptional(type) ? type.optional : type)}, min: ${limits.min}, max: ${limits.max ?? "Infinity"}, text: ${JSON.stringify(limitedType(type, limits))} }`;
    return isOptional(type) ? `{ optional: ${shape} }` : shape;
  }

  private describe(js: string, fields: Parameter[], variables: string[]): void {
    if (this.shapes) this.out.push(`${js}.$types = (${variables.map((_, i) => `t${i}`).join(", ")}) => [${fields.map(f => this.limited(f.type, f.limits, variables)).join(", ")}];`);
    if (this.shapes || fields.some(f => f.default)) this.out.push(`${js}.$defaults = [${fields.map(f => f.default ? `() => ${this.expression(f.default, new Scope())}` : "undefined").join(", ")}];`);
  }

  private record(js: string, name: string, fields: Parameter[]): void {
    const params = fields.map((_, i) => `p${i}`).join(", ");
    const copy = fields.map(f => typeof f.type === "object" ? `$.share(this.f_${f.name})` : `this.f_${f.name}`).join(", ");
    this.out.push(
      `class ${js} {`,
      `constructor(${params}) { this.$s = false; ${fields.map((f, i) => `this.f_${f.name} = p${i};`).join(" ")} }`,
      `$copy() { return new ${js}(${copy}); }`,
      "}",
      `${js}.prototype.$name = ${JSON.stringify(name)};`,
      `${js}.prototype.$fields = ${JSON.stringify(fields.map(f => f.name))};`
    );
  }

  private action(action: ActionNode, globals: Scope): void {
    this.inAction = true;
    this.inLibrary = !!action.library;
    this.last = lastUses(action);
    const scope = new Scope(globals);
    const params = action.params.map(p => this.declare(scope, p.name).js);
    this.out.push(`function a_${jsName(action.id)}(${[...params, "$l"].join(", ")}) {`, "let $r;");
    for (const c of action.requires) {
      const names = JSON.stringify(action.params.map(p => p.name));
      const values = params.map((js, i) => isSecret(action.params[i]) ? "$.HIDDEN" : js);
      this.out.push(`if (!${this.expression(c.condition, scope)}) $.requires(${JSON.stringify(action.name)}, ${JSON.stringify(c.text)}, ${names}, [${values.join(", ")}], $l);`);
    }
    // "devolver" sale del bloque $b, así "asegura" siempre se comprueba.
    this.out.push("$b: {");
    this.block(action.body, scope);
    this.out.push("}");
    const after = new Scope(scope);
    after.names.set("resultado", { js: "$r", global: false, loop: false, unready: false });
    for (const c of action.ensures) {
      this.out.push(`if (!${this.expression(c.condition, after)}) $.ensures(${JSON.stringify(action.name)}, ${JSON.stringify(c.text)}, $r, ${this.at(c.location)});`);
    }
    this.out.push("return $r;", "}");
    this.inAction = this.inLibrary = false;
    this.last = new Set();
  }

  private block(body: Statement[], parent: Scope): void {
    const scope = new Scope(parent);
    for (const s of body) this.statement(s, scope);
  }

  private statement(s: Statement, scope: Scope): void {
    switch (s.kind) {
      case "Declare": {
        const value = this.stored(s.value, scope); // antes de declarar: puede usar un global del mismo nombre
        this.out.push(`let ${this.declare(scope, s.name).js} = ${value};`);
        return;
      }
      case "Change": case "Append": case "Remove": this.modify(s, scope); return;
      case "Fail": this.out.push(`$.fail(${this.expression(s.value, scope)});`); return;
      case "IfPresent": {
        const inner = new Scope(scope);
        const value = this.stored(s.value, scope);
        const { js } = this.declare(inner, s.name);
        this.out.push("{", `const ${js} = ${value};`, `if (${js} !== null) {`);
        this.block(s.then, inner);
        if (s.otherwise) {
          this.out.push("} else {");
          this.block(s.otherwise, scope);
        }
        this.out.push("}", "}");
        return;
      }
      case "Try": {
        this.out.push("try {");
        this.block(s.body, scope);
        const inner = new Scope(scope);
        this.out.push("} catch ($e) {", "if (!$.isFailure($e)) throw $e;");
        if (s.error) this.out.push(`const ${this.declare(inner, s.error).js} = $e.message;`);
        this.block(s.handler, inner);
        this.out.push("}");
        return;
      }
      case "Print": this.out.push(`$.print(${this.expression(s.value, scope)});`); return;
      case "Return":
        if (s.value) {
          // Un dato local muere al volver: no hace falta marcarlo como compartido.
          const local = s.value.kind === "Name" && !scope.find(s.value.name).global && !scope.find(s.value.name).loop;
          this.out.push(`$r = ${local ? this.expression(s.value, scope) : this.stored(s.value, scope)};`);
        }
        this.out.push("break $b;");
        return;
      case "If":
        this.out.push(`if (${this.expression(s.condition, scope)}) {`);
        this.block(s.then, scope);
        if (s.otherwise) {
          this.out.push("} else {");
          this.block(s.otherwise, scope);
        }
        this.out.push("}");
        return;
      case "While":
        this.out.push(`while (${this.expression(s.condition, scope)}) {`);
        this.block(s.body, scope);
        this.out.push("}");
        return;
      case "Repeat": {
        const i = `$i${this.counter++}`;
        this.out.push(`for (let ${i} = $.times(${this.expression(s.count, scope)}, ${this.at(s.count.location)}); ${i} > 0; ${i}--) {`);
        this.block(s.body, scope);
        this.out.push("}");
        return;
      }
      case "Count": {
        const inner = new Scope(scope);
        const n = this.counter++;
        const [from, to] = [this.expression(s.from, scope), this.expression(s.to, scope)];
        const step = s.step && `$.step(${this.expression(s.step, scope)}, ${this.at(s.step.location)})`;
        this.out.push(`for (let $i${n} = ${from}, $t${n} = ${to}${step ? `, $p${n} = ${step}` : ""}; ${step ? `$p${n} > 0 ? $i${n} <= $t${n} : $i${n} >= $t${n}` : `$i${n} <= $t${n}`}; $i${n} += ${step ? `$p${n}` : 1}) {`,
          `const ${this.declare(inner, s.name, { loop: true }).js} = $i${n};`);
        this.block(s.body, inner);
        this.out.push("}");
        return;
      }
      case "Match": {
        // Una cadena de "if", y no "switch": así "cortar" sale del bucle.
        const m = `$m${this.counter++}`;
        const union = this.union(s.value);
        this.out.push("{", `const ${m} = ${this.stored(s.value, scope)};`);
        s.cases.forEach((c, i) => {
          const inner = new Scope(scope);
          const tests = union ? c.options.map(o => `${m}.$option === ${union.options.findIndex(x => x.name === o.name)}`)
            : c.values.map(v => `${m} === ${this.expression(v, scope)}`);
          const last = i === s.cases.length - 1 && !s.otherwise; // ya se revisó que están todos
          this.out.push(`${i ? "} else " : ""}${last ? (i ? "{" : "{") : `if (${tests.join(" || ")}) {`}`);
          for (const b of c.binds) this.out.push(`const ${this.declare(inner, b.name, { loop: true }).js} = $.share(${m}.f_${b.field});`);
          this.block(c.body, inner);
        });
        if (s.otherwise) {
          this.out.push(s.cases.length ? "} else {" : "{");
          this.block(s.otherwise, scope);
        }
        this.out.push("}", "}");
        return;
      }
      case "Break": this.out.push("break;"); return;
      case "Continue": this.out.push("continue;"); return;
      case "ForEach": {
        const inner = new Scope(scope);
        const list = this.stored(s.list, scope);
        const names = [s.name, ...(s.valueName ? [s.valueName] : [])].map(n => this.declare(inner, n, { loop: true }).js);
        const numbered = names.length > 1 && !isDict(s.list.type);
        if (numbered) this.out.push("{ let $i = 0;");
        this.out.push(`for (const ${numbered ? names[1] : names.length > 1 ? `[${names.join(", ")}]` : names[0]} of ${list}) {`);
        if (numbered) this.out.push(`const ${names[0]} = $i++;`);
        this.block(s.body, inner);
        this.out.push(numbered ? "} }" : "}");
        return;
      }
      case "Expression": this.out.push(`${this.expression(s.value, scope)};`); return;
      case "Listen": this.out.push(`$.listen(${this.expression(s.port, scope)}, ${s.address ? this.expression(s.address, scope) : '"127.0.0.1"'}, ${this.at(s.location)});`); return;
      case "Publish": this.out.push(`$.publish(${this.expression(s.folder, scope)}, ${this.at(s.location)});`); return;
      case "Allow": this.out.push(`$.allow(${this.expression(s.origin, scope)}, ${this.at(s.location)});`); return;
      case "Expect": this.expect(s, scope); return;
      case "Action": case "Struct": case "Union": case "Test": return;
    }
  }

  /** Si es una comparación, guarda los dos lados: al no cumplirse, se muestra cuánto dio cada uno. */
  private expect({ value: e, fails, reason, text }: Statement & { kind: "Expect" }, scope: Scope): void {
    const [n, words, l] = [this.counter++, JSON.stringify(text), this.at(e.location)];
    if (fails) {
      this.out.push(`let $x${n}, $why${n};`, `try { $x${n} = ${this.expression(e, scope)}; } catch ($e) { if (!$.isFailure($e)) throw $e; $why${n} = $e.message; }`, `if ($why${n} === undefined) $.expected(${words}, ${l}, "tenía que fallar", [$x${n}]);`);
      if (reason) this.out.push(`if ($why${n} !== ${this.expression(reason, scope)}) $.expected(${words}, ${this.at(reason.location)}, "falló, pero por otro motivo", [], $why${n});`);
      return;
    }
    if (e.kind !== "Binary" || !["==", "!=", ">", "<", ">=", "<="].includes(e.op)) {
      this.out.push(`if (!${this.expression(e, scope)}) $.expected(${words}, ${l}, "no se cumple", []);`);
      return;
    }
    const inner = new Scope(scope);
    const sides = [e.left, e.right].map((side, i) => {
      const name = `lado@${i}`; // "@" no se puede escribir en un nombre: no tapa ninguno
      const { js } = this.declare(inner, name, { loop: true });
      this.out.push(`const ${js} = ${i ? this.expression(side, scope) : this.held(side, e.right, scope)};`);
      return { js, name: { kind: "Name", name, type: side.type, location: side.location } as Expression };
    });
    this.out.push(`if (!${this.binary({ ...e, left: sides[0].name, right: sides[1].name }, inner)}) $.expected(${words}, ${l}, "no se cumple", [${sides.map(s => s.js).join(", ")}]);`);
  }

  private union(e: Expression): UnionNode | undefined {
    return isStruct(e.type) ? this.unions.get(e.type.struct) : undefined;
  }

  /** cambiar a.b[i] a valor, agregar valor a a.b, quitar a.b[i]: hace propio cada nivel del camino antes de tocarlo. */
  private modify(s: Statement & { kind: "Change" | "Append" | "Remove" }, scope: Scope): void {
    const { root, rootNode, steps } = pathOf(s.target);
    const { js, saved } = scope.find(root);
    this.out.push("{");
    if (s.kind !== "Remove") this.out.push(`const $v = ${this.stored(s.value, scope)};`);
    // Las posiciones se calculan primero: podrían llamar a una acción que modifique la lista.
    steps.forEach((step, i) => {
      if (step.kind === "Index") this.out.push(`const $k${i} = ${this.expression(step.index, scope)};`);
    });
    const ready = this.expression(rootNode, scope);
    if (ready !== js) this.out.push(`${ready};`); // comprueba que ya tenga valor
    if (saved) this.out.push(`$.changed(${JSON.stringify(saved)});`);
    if (!steps.length && s.kind === "Change") {
      this.out.push(`${js} = $v;`, "}");
      return;
    }
    this.out.push(`const $o0 = ${js} = $.own(${js});`);
    steps.forEach((step, i) => {
      const [box, key] = [`$o${i}`, `$k${i}`];
      const last = i === steps.length - 1 && s.kind !== "Append";
      if (step.kind === "Field") {
        const place = `${box}.f_${step.name}`;
        this.out.push(last ? `${place} = $v;` : `const $o${i + 1} = ${place} = $.own(${place});`);
        return;
      }
      const l = this.at(step.index.location);
      if (isDict(step.target.type)) {
        this.out.push(!last ? `const $o${i + 1} = $.own($.need(${box}, ${key}, ${l})); ${box}.set(${key}, $o${i + 1});`
          : s.kind === "Remove" ? `${box}.delete(${key});` : `${box}.set(${key}, $v);`);
        return;
      }
      this.out.push(!last ? `const $o${i + 1} = ${box}[${key}] = $.own($.at(${box}, ${key}, ${l}));`
        : `$.at(${box}, ${key}, ${l}); ${s.kind === "Remove" ? `${box}.splice(${key}, 1);` : `${box}[${key}] = $v;`}`);
    });
    if (s.kind === "Append") this.out.push(`$o${steps.length}.push($v);`);
    this.out.push("}");
  }

  // ---------- expresiones ----------

  /** Valor que va a quedar guardado en otro lugar. */
  private stored(e: Expression, scope: Scope): string {
    const code = this.expression(e, scope);
    if (this.last.has(e) && e.kind === "Name" && !scope.find(e.name).global && !scope.find(e.name).loop) return code;
    return isCompound(e) && isPlace(e) ? `$.share(${code})` : code;
  }

  /** Igual, pero solo si "later" puede modificarlo antes de que se use. */
  private held(e: Expression, later: Expression, scope: Scope): string {
    return hasCall(later) ? this.stored(e, scope) : this.expression(e, scope);
  }

  private expression(e: Expression, scope: Scope): string {
    switch (e.kind) {
      case "Literal": return JSON.stringify(e.value);
      case "Template":
        return `$.text(${e.parts.map(p => typeof p === "string" ? JSON.stringify(p) : `$.format(${this.expression(p, scope)})`).join(" + ")}, ${this.at(e.location)})`;
      case "Html": return `$.text(${e.parts.map(p => typeof p === "string" ? JSON.stringify(p) : this.htmlValue(p, scope)).join(" + ")}, ${this.at(e.location)})`;
      case "Name": {
        const v = scope.find(e.name);
        return this.inAction && v.unready ? `$.ready(${v.js}, ${JSON.stringify(e.name)}, ${this.at(e.location)})` : v.js;
      }
      case "List": return `[${e.items.map(item => this.stored(item, scope)).join(", ")}]`;
      case "Dict": return `$.dict([${e.entries.map(x => `[${this.expression(x.key, scope)}, ${this.stored(x.value, scope)}]`).join(", ")}])`;
      case "Nothing": return "null";
      case "IfMissing": return `(${this.expression(e.value, scope)} ?? ${this.expression(e.fallback, scope)})`;
      case "IfFails": return `$.orElse(() => ${this.expression(e.value, scope)}, () => ${this.expression(e.fallback, scope)})`;
      case "Choose": return `(${this.expression(e.condition, scope)} ? ${this.expression(e.then, scope)} : ${this.expression(e.otherwise, scope)})`;
      case "Unary":
        return e.op === "hay" ? `(${this.expression(e.operand, scope)} !== null)` : `(${e.op === "no" ? "!" : "-"}${this.expression(e.operand, scope)})`;
      case "Index":
        if (isDict(e.target.type)) return `$.get(${this.held(e.target, e.index, scope)}, ${this.expression(e.index, scope)})`;
        return `$.at(${this.held(e.target, e.index, scope)}, ${this.expression(e.index, scope)}, ${this.at(e.index.location)})`;
      case "Field": return `${this.expression(e.target, scope)}.f_${e.name}`;
      case "Create": {
        // Los valores se calculan en el orden escrito y se pasan en el orden de la estructura.
        const { struct: id } = e.type as { struct: string };
        const union = this.unions.get(id);
        const which = union?.options.findIndex(o => o.name === e.option);
        const { fields } = union ? union.options[which!] : this.structs.get(id)!;
        const js = union ? `o_${jsName(id)}_${which}` : `s_${jsName(id)}`;
        if (union && !fields.length) return `${js}.only`;
        const written = e.fields.map(f => this.stored(f.value, scope));
        const order = fields.map(f => e.fields.findIndex(g => g.name === f.name));
        if (order.every((n, i) => n === i)) return `new ${js}(${written.join(", ")})`;
        const names = written.map((_, i) => `p${i}`);
        return `((${names.join(", ")}) => new ${js}(${order.map(n => names[n]).join(", ")}))(${written.join(", ")})`;
      }
      case "Call": return this.call(e, scope);
      case "Binary": return this.binary(e, scope);
      case "Is": return `(${this.expression(e.value, scope)}.$option === ${this.union(e.value)!.options.findIndex(o => o.name === e.option)})`;
      case "Lambda": {
        // Se lleva una copia de los datos locales que nombra: los parámetros de afuera la guardan.
        const inner = new Scope(scope);
        const params = e.params.map(p => this.declare(inner, p.name, { loop: true }).js);
        const taken = [...freeNames(e)].map(n => scope.find(n)).filter(v => v && !v.global);
        const names = taken.map(v => v.js).join(", ");
        const made = `function w_${this.at(e.location)}(${params.join(", ")}) { return ${this.stored(e.body, inner)}; }`;
        return taken.length ? `((${names}) => ${made})(${taken.map(v => `$.share(${v.js})`).join(", ")})` : `(${made})`;
      }
      case "ActionValue": {
        const action = this.actions.get(e.id)!;
        const js = `a_${jsName(e.id)}`;
        if (!action.requires.length) return js;
        const params = action.params.map((_, i) => `p${i}`).join(", ");
        return `((${params}) => ${js}(${params ? `${params}, ` : ""}${this.at(e.location)}))`;
      }
      case "FromJson": return `$.fromJson(${this.expression(e.value, scope)}, ${this.shape(e.target)})`;
      case "Limit": return `$.limit(${this.expression(e.value, scope)}, ${e.limits.min}, ${e.limits.max ?? "Infinity"}, ${JSON.stringify(limitRule(e.name, e.limits))}, ${this.at(e.location)})`;
      case "Apply": return `${this.expression(e.target, scope)}(${e.args.map(a => this.stored(a, scope)).join(", ")})`;
    }
  }

  private htmlValue({ value, place }: HtmlValue, scope: Scope): string {
    const code = this.expression(value, scope);
    if (value.type === "html") return code;
    if (isList(value.type)) return `${code}.join("")`;
    return place === "dirección" ? `$.address(${code})` : `$.escape(${code})`;
  }

  private binary(e: Expression & { kind: "Binary" }, scope: Scope): string {
    if (e.type === "entero") {
      // Cada paso se comprueba: un resultado intermedio inexacto arruinaría el final sin que se note.
      const code = `(${this.expression(e.left, scope)} ${e.op} ${e.op === "%" ? this.divisor(e.right, scope) : this.expression(e.right, scope)})`;
      return e.op === "%" ? code : `$.exact(${code}, ${this.at(e.location)})`;
    }
    if (isDecimal(e)) return `$.finite(${this.decimal(e, scope)}, ${this.at(e.location)})`;
    if (e.op === "+" && isList(e.type)) return `$.concat(${this.held(e.left, e.right, scope)}, ${this.expression(e.right, scope)})`;
    if (e.op === "+") return `$.text(${this.expression(e.left, scope)} + ${this.expression(e.right, scope)}, ${this.at(e.location)})`;
    const left = this.held(e.left, e.right, scope);
    const right = this.expression(e.right, scope);
    if (e.op === "y") return `(${left} && ${right})`;
    if (e.op === "o") return `(${left} || ${right})`;
    if ("<>=".includes(e.op[0]) && e.op !== "==" && e.left.type === "texto") return `($.order(${left}, ${right}) ${e.op} 0)`;
    if ((e.op === "==" || e.op === "!=") && (isCompound(e.left) || isCompound(e.right))) return `${e.op === "!=" ? "!" : ""}$.equal(${left}, ${right})`;
    return `(${left} ${e.op === "==" ? "===" : e.op === "!=" ? "!==" : e.op} ${right})`;
  }

  /** Un infinito se propaga por la cuenta: alcanza con comprobar el resultado final y los divisores. */
  private decimal(e: Expression, scope: Scope): string {
    if (!isDecimal(e)) return this.expression(e, scope);
    const divides = e.op === "/" || e.op === "%";
    return `(${this.decimal(e.left, scope)} ${e.op} ${divides ? this.divisor(e.right, scope) : this.decimal(e.right, scope)})`;
  }

  private divisor(e: Expression, scope: Scope): string {
    const code = this.expression(e, scope);
    return e.kind === "Literal" && e.value !== 0 ? code : `$.divisor(${code}, ${this.at(e.location)})`;
  }

  private call(e: Expression & { kind: "Call" }, scope: Scope): string {
    if (e.callee) {
      return `a_${jsName(e.callee)}(${[...e.args.map(a => this.stored(a, scope)), this.at(e.location)].join(", ")})`;
    }
    const args = e.args.map(a => this.expression(a, scope));
    const all = args.join(", ");
    const l = this.at(e.location);
    switch (fold(e.name)) {
      case "largo": return `$.size(${all})`;
      case "contiene": return `$.contains(${this.held(e.args[0], e.args[1], scope)}, ${args[1]})`;
      case "minusculas": return `$.lower(${all})`;
      case "recortar": return `$.trim(${all})`;
      case "redondear": return `$.round(${all}, ${l})`;
      case "cociente": return `Math.trunc(${args[0]} / ${this.divisor(e.args[1], scope)})`;
      case "preguntar": return `$.ask(${all}, ${l})`;
      case "preguntar_entero": return `$.askNumber("entero", ${all}, ${l})`;
      case "preguntar_decimal": return `$.askNumber("decimal", ${all}, ${l})`;
      case "entero": return `$.number("entero", ${all})`;
      case "decimal": return `$.number("decimal", ${all})`;
      case "es_entero": return `$.isNumber("entero", ${all})`;
      case "es_decimal": return `$.isNumber("decimal", ${all})`;
      case "separar": return `$.split(${all})`;
      case "unir": return `$.join(${this.held(e.args[0], e.args[1], scope)}, ${args[1]}, ${l})`;
      case "reemplazar": return `$.replace(${all}, ${l})`;
      case "empieza_con": return `$.starts(${all})`;
      case "termina_con": return `$.ends(${all})`;
      case "ordenar": return `$.sort(${all})`;
      case "ordenar_por": return `$.sortBy(${all})`;
      case "suma": return `$.sum(${all}, ${l})`;
      case "mayor": return `$.extreme(${all}, 1)`;
      case "menor": return `$.extreme(${all}, -1)`;
      case "claves": return `$.keys(${all})`;
      case "valores": return `$.values(${all})`;
      case "tramo": return `$.slice(${[this.stored(e.args[0], scope), ...args.slice(1)].join(", ")})`;
      case "posicion": return `$.position(${this.held(e.args[0], e.args[1], scope)}, ${args[1]})`;
      case "absoluto": return `Math.abs(${all})`;
      case "maximo": return `Math.max(${all})`;
      case "minimo": return `Math.min(${all})`;
      case "raiz": return `$.root(${all}, ${l})`;
      case "potencia": return `$.power(${all}, ${l})`;
      case "seno": return `Math.sin(${all})`;
      case "coseno": return `Math.cos(${all})`;
      case "tangente": return `Math.tan(${all})`;
      case "arcotangente": return `Math.atan(${all})`;
      case "logaritmo": return `$.logarithm(${all}, ${l})`;
      case "exponencial": return `$.exponential(${all}, ${l})`;
      case "a_json": return `$.toJson(${all})`;
      case "a_json_legible": return `$.toJson(${all}, 0)`;
      case "leer_archivo": return `$.readFile(${all}, ${l})`;
      case "escribir_archivo": return `$.writeFile(${all}, ${l})`;
      case "agregar_a_archivo": return `$.appendFile(${all}, ${l})`;
      case "copiar_archivo": return `$.copyFile(${all}, ${l})`;
      case "mover_archivo": return `$.moveFile(${all}, ${l})`;
      case "borrar_archivo": return `$.removeFile(${all}, ${l})`;
      case "existe": return `$.exists(${all}, ${l})`;
      case "es_carpeta": return `$.isFolder(${all}, ${l})`;
      case "es_archivo": return `$.isFile(${all}, ${l})`;
      case "es_enlace": return `$.isLink(${all}, ${l})`;
      case "listar_carpeta": return `$.listFolder(${all}, ${l})`;
      case "crear_carpeta": return `$.makeFolder(${all}, ${l})`;
      case "borrar_carpeta": return `$.removeFolder(${all}, ${l})`;
      case "argumentos": return "$.args()";
      case "_variable": return `$.env(${all})`;
      case "_env": return `$.dotenv(${l})`;
      case "esperar": return `$.wait(${all}, ${l})`;
      case "salir": return `$.exit(${all})`;
      case "_desfase": return `$.zone(${all})`;
      case "_azar_entero": return "$.randomInt()";
      case "_curl": return `$.curl(${all}, ${l})`;
      case "_mayusculas": return `$.upper(${all})`;
      case "_sin_tildes": return `$.plain(${all})`;
      case "_codigo": return `$.code(${all})`;
      case "_letra": return `$.letter(${all})`;
      case "_marca": return `$.mark(${all}, ${l})`;
      case "_ubicacion": return `$.real(${all}, ${l})`;
      case "_decodificar": return `$.decode(${all})`;
      case "_codificar": return `$.encode(${all})`;
      case "_direccion": return `$.location(${all})`;
      case "_es_palabra": return `$.isWord(${all})`;
      case "_es_visible": return `$.isVisible(${all})`;
      case "_respuesta_invalida": return `$.badReply(${all}, ${l})`;
      case "_ahora": return "$.now()";
      case "_azar": return "$.secret()";
      case "_cifrar": return `$.hash(${all}, ${l})`;
      case "huella": return `$.digest(${all})`;
      case "_visitar": return `$.visit(${all}, ${l})`;
      case "pantalla": return `$.screen(${l})`;
      case "_clave_coincide": return `$.verify(${all}, ${l})`;
    }
    throw new Error(`acción desconocida: ${e.name}`);
  }

  // ---------- utilidades ----------

  private declare(scope: Scope, name: string, extra: Partial<Variable> = {}): Variable {
    const variable = { js: `v${this.counter++}_${name.replace("@", "")}`, global: false, loop: false, unready: false, ...extra };
    scope.names.set(name, variable);
    return variable;
  }

  /** Qué lugar señala un error. Adentro de la biblioteca, el de quien la llamó: es lo que se puede corregir. */
  private at(location: SourceLocation): number | "$l" {
    return this.inLibrary ? "$l" : this.locations.push(location) - 1;
  }
}

const usesJson = (node: unknown): boolean => typeof node === "object" && node !== null
  && ((node as { kind?: string }).kind === "FromJson" || Object.values(node).some(usesJson));

export type NovaFunction = (...args: unknown[]) => unknown;

export interface Program {
  code: string;
  /** Las pruebas del archivo principal. Vacío si no se pidieron al traducir. */
  tests: { name: string; location: SourceLocation; given: Given }[];
  /** Ejecuta el programa desde cero y después esa prueba. Lanza NovaError si sale mal. */
  test(index: number, host: Host): void;
  /** Ejecuta el programa y devuelve las acciones del archivo principal, para llamarlas desde JavaScript. */
  run(host: Host): Record<string, NovaFunction>;
}

/** Con qué empieza una prueba, ya como valores de JavaScript. */
export interface Given { respuestas?: string[]; argumentos?: string[]; archivos?: Record<string, string>; entorno?: Record<string, string>; internet?: Record<string, string>; momento?: string }

/** Un valor escrito, que el revisor ya aceptó: un texto, o una lista o un diccionario de textos. */
function plain(e: Expression): unknown {
  if (e.kind === "List") return e.items.map(plain);
  return e.kind === "Dict" ? Object.fromEntries(e.entries.map(x => [plain(x.key), plain(x.value)])) : (e as Expression & { kind: "Literal" }).value;
}

export function compile(modules: Module[], main: Module, options: { tests?: boolean } = {}): Program {
  const compiler = new Compiler();
  const written = options.tests ? main.ast.body.filter(s => s.kind === "Test") : [];
  const tests = written.map(asAction);
  const code = compiler.program(modules, main, tests);
  const start = new Function("$", code) as (runtime: ReturnType<typeof createRuntime>) => Compiled;
  const actions = new Map(modules.flatMap(m => m.ast.body.flatMap(s => s.kind === "Action" ? [[s.id, s]] : [])));
  const own = main.ast.body.filter(s => s.kind === "Action").filter(a => !a.route);
  const locations = [...compiler.locations, ...own.map(a => a.location)];

  /** La recursión sin fin agota la pila; la traza dice qué acción estaba corriendo. */
  const guard = <T>(work: () => T): T => {
    try {
      return work();
    } catch (error) {
      if (error instanceof NovaError) throw error;
      const overflow = error instanceof RangeError || (error as Error)?.name === "InternalError";
      const names = overflow ? (error as Error).stack?.matchAll(/\ba_([\p{L}\p{Nd}_$]+)/gu) ?? [] : [];
      const action = [...names].map(m => actions.get(m[1].replace("$", "@"))).find(a => a && !a.library);
      const made = overflow && (error as Error).stack?.match(/\bw_(\d+)/)?.[1];
      if (!action && made) fail("N403", "esta acción se llamó a sí misma demasiadas veces", locations[Number(made)], "revisá que tenga un caso en el que termina sin volver a llamarse");
      if (!action) throw error;
      fail("N403", `"${action.name}" se llamó a sí misma demasiadas veces`, action.location, "revisá que tenga un caso en el que termina sin volver a llamarse");
    }
  };

  /** Ejecuta el programa hasta el final. */
  const begin = (host: Host): { runtime: ReturnType<typeof createRuntime>; actions: Record<string, NovaFunction> } => {
    const runtime = createRuntime(host, locations);
    let compiled!: Compiled;
    try {
      compiled = guard(() => start(runtime));
    } catch (error) {
      if (!(error instanceof NovaExit)) throw error;
      host.exit?.(error.code);
      return { runtime, actions: {} };
    }
    const { enter, leave, callable } = createBridge(compiled, modules, guard);

    const listening = runtime.listening();
    if (listening) {
      const { port, address, l } = listening;
      const failure = (reason: string, help = "elegí otro puerto, o cerrá el programa que lo está usando") => new NovaError({ code: "N407", message: reason, location: locations[l], help });
      if (!host.serve) throw new NovaError({ code: "N407", message: "acá no se puede escuchar pedidos", location: locations[l], help: "ejecutalo desde la terminal" });
      const dispatch = dispatcherOf(modules)!;
      const temporary = (files: Part[]) => {
        if (!host.temporary) throw new NovaError({ code: "N406", message: "acá no se pueden recibir archivos", location: locations[l], help: "ejecutalo desde la terminal" });
        try {
          return host.temporary(files.map(f => f.content));
        } catch {
          throw new NovaError({ code: "N406", message: "no se pudieron guardar los archivos que llegaron", location: locations[l], help: "revisá que haya lugar en el disco, y permiso para usar la carpeta de temporales" });
        }
      };
      /** El pedido entra y sale como estructuras de eterNova: ver la biblioteca "web". */
      const answer = (raw: Request, problem: number, fields: Part[] = [], files: Part[] = [], paths: string[] = []): Reply => {
        const request = {
          "método": raw.method, destino: raw.target, cabeceras: raw.headers.map(([nombre, valor]) => ({ nombre, valor })),
          cuerpo: toText(raw.body), ip: raw.ip, problema: problem, carpeta: runtime.published(), permitidas: runtime.allowed(), campos: fields.map(p => ({ nombre: p.field, valor: toText(p.content) })),
          subidos: files.map(({ field, file, content }, i) => ({ campo: field, nombre: file!.name, tipo: file!.type, "tamaño": content.length, temporal: paths[i] }))
        };
        const reply = leave(guard(() => compiled.actions[dispatch.id](enter(request, dispatch.params[0].type, "pedido"), l)), dispatch.returns) as { estado: number; cabeceras: { nombre: string; valor: string }[]; cuerpo: string; archivo: string; desde: number; cantidad: number };
        return {
          status: reply.estado, headers: reply.cabeceras.map(c => [c.nombre, c.valor]), body: reply.cuerpo,
          file: reply.archivo ? { path: reply.archivo, from: reply.desde, count: reply.cantidad } : undefined
        };
      };
      // De un pedido rechazado solo importa cómo contestarle: si viene de una web permitida, y si espera datos.
      const reject = (status: number, headers: Request["headers"] = []) =>
        answer({ method: "GET", target: "/", headers: headers.filter(([name]) => ["origin", "accept", "content-type"].includes(name.toLowerCase())), body: new Uint8Array(), ip: "" }, status);
      const server: Server = {
        port, address, reject, failure,
        handle(request) {
          const parts = partsOf(request);
          if (typeof parts === "number") return reject(parts, request.headers);
          const files = parts?.filter(p => p.file) ?? [];
          let held: ReturnType<typeof temporary> | undefined;
          try {
            if (files.length) held = temporary(files);
            const reply = answer(parts ? { ...request, body: new Uint8Array() } : request, 0, parts?.filter(p => !p.file), files, held?.paths);
            runtime.save();
            return reply;
          } catch (error) {
            if (error instanceof NovaExit && !host.testing) { // "salir" ya guardó
              host.exit?.(error.code);
              return undefined;
            }
            runtime.restore();
            if (!(error instanceof NovaError) || host.testing) throw error; // en una prueba, es ella la que sale mal
            host.report?.(error.diagnostic);
            return reject(500, request.headers);
          } finally {
            held?.discard();
          }
        }
      };
      runtime.attach(server);
      host.serve(server);
    }

    return { runtime, actions: Object.fromEntries(own.map((action, i) => [action.name, action.variables.length
      ? () => { throw new TypeError(`${action.name}: sirve para varios tipos, y desde JavaScript no se sabe cuál: hacé una acción que la use con uno`); }
      : callable(action.name, action.params, action.returns, (...values) => compiled.actions[action.id](...values, compiler.locations.length + i))])) };
  };

  return {
    code,
    run: host => begin(host).actions,
    tests: written.map(({ name, location, given }) => ({ name, location, given: Object.fromEntries(given.map(g => [g.name, plain(g.value)])) })),
    test(index, host) {
      const { tests: all, finish } = begin(host).runtime;
      finish();
      const { location } = tests[index];
      try {
        guard(all[index]);
      } catch (error) {
        if (error instanceof NovaFailure) fail("N503", `la prueba falló: ${error.message}`, location, "si tenía que fallar, escribí: comprobar falla ...");
        if (error instanceof NovaExit) fail("N503", `la prueba terminó con salir(${error.code})`, location, "lo que sigue no se llegó a comprobar");
        throw error;
      }
    }
  };
}
