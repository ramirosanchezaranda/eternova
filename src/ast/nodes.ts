import type { SourceLocation } from "../diagnostics.js";

export type NovaType =
  | "texto" | "entero" | "decimal" | "booleano" | "html"
  | { list: NovaType }
  | { struct: string; args?: NovaType[] }   // estructura u opciones, por su nombre
  | { variable: string }                     // la A de "acción primero de A"
  | { params: NovaType[]; returns: NovaType } // acción
  | { key: NovaType; value: NovaType } // diccionario
  | { optional: NovaType }
  | "nada"         // acción que no devuelve valor
  | "desconocido"; // lista vacía, o expresión que ya dio error

interface Base { location: SourceLocation }

export type BinaryOp =
  | "+" | "-" | "*" | "/" | "%"
  | "==" | "!=" | ">" | "<" | ">=" | "<="
  | "y" | "o";

/** "known" lo completa el revisor: es opcional, pero en ese punto ya se comprobó que hay un valor. */
export interface NameExpr extends Base { kind: "Name"; name: string; known?: boolean }
/** "callee" lo completa el revisor: el identificador de la acción. Sin él, es una acción incluida en el lenguaje. */
export interface CallExpr extends Base { kind: "Call"; name: string; callee?: string; /** Qué es cada tipo variable en esta llamada. */ bound?: Record<string, NovaType>; args: Expression[]; /** Escrita con punto: valor.acción() */ dotted?: boolean }

/** Dónde cae un valor dentro del html: decide cómo se lo protege. */
export type Place = "html" | "texto" | "dirección";
export interface HtmlValue { value: Expression; place: Place }

export interface FieldValue extends Base { name: string; value: Expression }

export interface DictEntry { key: Expression; value: Expression }

/**
 * Lo completa el revisor y lo usan los compiladores.
 * "type" es el tipo del valor; "as", el del lugar donde se guarda, si hay que convertirlo.
 */
export type Expression = { type?: NovaType; as?: NovaType } & (
  | (Base & { kind: "Literal"; value: string | number | boolean; decimal?: boolean })
  | (Base & { kind: "Template"; parts: (string | Expression)[] })
  | (Base & { kind: "Html"; parts: (string | HtmlValue)[] })
  | (Base & { kind: "List"; items: Expression[] })
  | (Base & { kind: "Dict"; entries: DictEntry[] })
  | (Base & { kind: "Nothing" })
  | (Base & { kind: "IfMissing" | "IfFails"; value: Expression; fallback: Expression })
  | (Base & { kind: "Choose"; condition: Expression; then: Expression; otherwise: Expression })
  | (Base & { kind: "Unary"; op: "-" | "no" | "hay"; operand: Expression })
  | (Base & { kind: "Binary"; op: BinaryOp; left: Expression; right: Expression })
  | (Base & { kind: "Index"; target: Expression; index: Expression })
  | (Base & { kind: "Field"; target: Expression; name: string; known?: boolean })
  | (Base & { kind: "Create"; name: string; option?: string; fields: FieldValue[] })
  | (Base & { kind: "Is"; value: Expression; option: string })
  | (Base & { kind: "Lambda"; params: { name: string; location: SourceLocation }[]; body: Expression })
  | (Base & { kind: "ActionValue"; id: string })
  | (Base & { kind: "FromJson"; value: Expression; target: NovaType })
  | (Base & { kind: "Apply"; target: Expression; args: Expression[] })
  /** Lo agrega el revisor donde se guarda un número con límites que recién se conoce al ejecutar. */
  | (Base & { kind: "Limit"; value: Expression; limits: Limits; name: string })
  | NameExpr
  | CallExpr
);

/** entero entre 0 y 120, o entero desde 0. "text" es eso mismo, sin el tipo. */
export interface Limits { min: number; max?: number; text: string }
export interface Parameter extends Base { name: string; type: NovaType; limits?: Limits; default?: Expression }
export interface Contract extends Base { condition: Expression; text: string }

/** Lo que una acción puede decir que usa del mundo de afuera. */
export type Permit = "archivos" | "internet" | "preguntas";

/** "GET /ver/{id}" es { method: "GET", path: ["ver", null] }: null es una parte que cambia. */
export interface Route { method: string; path: (string | null)[] }

export interface ActionNode extends Base {
  kind: "Action";
  name: string;
  /** Nombre único entre todos los archivos. Lo completa el revisor. */
  id: string;
  /** Tipos variables: "acción primero de A(...)". */
  variables: string[];
  /** Es de la biblioteca: si algo sale mal adentro, el error señala a quien la llamó. */
  library?: boolean;
  /** Solo en las rutas de "atender", que son acciones que reciben un pedido. */
  route?: Route;
  params: Parameter[];
  returns: NovaType;
  fails: boolean;
  /** Lo que dice que usa. Vacío es "nada"; si falta, no dice nada y no se controla. */
  permits?: Permit[];
  requires: Contract[];
  ensures: Contract[];
  body: Statement[];
}

export interface StructNode extends Base {
  kind: "Struct";
  name: string;
  /** Nombre único entre todos los archivos. Lo completa el revisor. */
  id: string;
  variables: string[];
  fields: Parameter[];
}

export interface OptionNode extends Base { name: string; fields: Parameter[] }
export interface UnionNode extends Base {
  kind: "Union";
  name: string;
  id: string;
  variables: string[];
  options: OptionNode[];
}

/** "caso tarjeta(cuotas: c):" o "caso "a", "b":" */
export interface CaseNode extends Base {
  options: { name: string; location: SourceLocation }[];
  binds: { field: string; name: string; location: SourceLocation }[];
  values: Expression[];
  body: Statement[];
}

export type Statement =
  | (Base & { kind: "Declare"; name: string; mutable: boolean; type?: NovaType; limits?: Limits; value: Expression; /** guardado en "archivo.json" */ saved?: { path: string; location: SourceLocation }; /** Lo completa el revisor: es fijo, y vale lo que tiene escrito, sin cuentas. */ written?: boolean })
  | (Base & { kind: "Change"; target: Expression; value: Expression })
  | (Base & { kind: "Append"; target: Expression; value: Expression })
  | (Base & { kind: "Print"; value: Expression })
  | (Base & { kind: "Return"; value?: Expression })
  | (Base & { kind: "If"; condition: Expression; then: Statement[]; otherwise?: Statement[] })
  | (Base & { kind: "IfPresent"; name: string; value: Expression; then: Statement[]; otherwise?: Statement[] })
  | (Base & { kind: "Try"; body: Statement[]; error?: string; handler: Statement[] })
  | (Base & { kind: "Fail"; value: Expression })
  | (Base & { kind: "Remove"; target: Expression })
  | (Base & { kind: "While"; condition: Expression; body: Statement[] })
  | (Base & { kind: "Repeat"; count: Expression; body: Statement[] })
  | (Base & { kind: "ForEach"; name: string; valueName?: string; list: Expression; body: Statement[] })
  | (Base & { kind: "Count"; name: string; from: Expression; to: Expression; step?: Expression; body: Statement[] })
  | (Base & { kind: "Break" | "Continue" })
  /** "nada": no hace nada. Es lo que lleva un bloque que no puede quedar vacío. */
  | (Base & { kind: "Pass" })
  | (Base & { kind: "Match"; value: Expression; cases: CaseNode[]; otherwise?: Statement[] })
  | (Base & { kind: "Expression"; value: Expression })
  | (Base & { kind: "Listen"; port: Expression; /** escuchar 3000 en "0.0.0.0" */ address?: Expression })
  | (Base & { kind: "Publish"; folder: Expression })
  | (Base & { kind: "Allow"; origin: Expression })
  /** Solo en una prueba. "fails": lo que tiene que pasar es que falle, y "reason", por qué. */
  | (Base & { kind: "Expect"; value: Expression; text: string; fails: boolean; reason?: Expression })
  | ActionNode
  | StructNode
  | UnionNode
  | TestNode;

/** Lo que puede recibir una prueba: con "respuestas" a sus preguntas, con "archivos" ya guardados... */
export type GivenName = "respuestas" | "argumentos" | "archivos" | "entorno" | "internet" | "momento";
export interface GivenNode extends Base { name: GivenName; value: Expression }
/** prueba "nombre" con respuestas ["Ana"]: */
export interface TestNode extends Base { kind: "Test"; name: string; given: GivenNode[]; body: Statement[] }

/** usar a, b de "archivo.nova" */
export interface UseNode extends Base {
  names: { name: string; location: SourceLocation }[];
  path: string;
}

export interface ProgramNode {
  name?: string;
  uses: UseNode[];
  /** Tipos con nombre propio que aparecen en el código. El revisor cambia el nombre por el identificador. */
  typeRefs: { name: string; type: { struct: string; args?: NovaType[] }; location: SourceLocation }[];
  body: Statement[];
}
