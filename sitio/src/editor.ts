/** El editor: una hoja con los colores de eterNova y las correcciones escritas debajo de cada línea. */
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { indentService, indentUnit } from "@codemirror/language";
import { EditorState, RangeSet, RangeSetBuilder, StateEffect, StateField, Transaction, type Text } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, GutterMarker, gutterLineClass, highlightSpecialChars, keymap, lineNumbers, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { fixes, type Mark, type Position } from "../../editor/vscode/src/analisis.js";
import { explain } from "../../src/index.js";
import { colorLines, kindOf, type Kind } from "./colores.js";

const KINDS: Record<Kind, string> = { palabra: "c-palabra", texto: "c-valor", número: "c-valor", comentario: "c-comentario", nombre: "c-nombre", acción: "c-accion", tipo: "c-tipo", etiqueta: "c-etiqueta", signo: "c-signo" };
const colorMarks = Object.fromEntries(Object.entries(KINDS).map(([kind, name]) => [kind, Decoration.mark({ class: name })])) as Record<Kind, Decoration>;

const colors = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = this.paint(view.state.doc); }
  update({ docChanged, state }: ViewUpdate) { if (docChanged) this.decorations = this.paint(state.doc); }
  private paint(doc: Text): DecorationSet {
    const builder = new RangeSetBuilder<Decoration>();
    colorLines(doc.toString()).forEach((pieces, i) => {
      const start = doc.line(i + 1).from;
      for (const { from, to, scopes } of pieces) builder.add(start + from, start + to, colorMarks[kindOf(scopes)]);
    });
    return builder.finish();
  }
}, { decorations: plugin => plugin.decorations });

/** Lo que está mal, y si además se escribe la corrección debajo de la línea. */
interface Corrections { marks: Mark[]; notes: boolean }
const correct = StateEffect.define<Corrections>();

/** Los errores se señalan mientras se escribe, pero las correcciones aparecen recién al ejecutar. */
const corrections = StateField.define<Corrections & { decorations: DecorationSet }>({
  create: () => ({ marks: [], notes: false, decorations: Decoration.none }),
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(correct)) return { ...effect.value, decorations: decorate(effect.value, transaction.state.doc) };
    return transaction.docChanged ? { ...value, decorations: value.decorations.map(transaction.changes) } : value;
  },
  provide: field => [
    EditorView.decorations.from(field, value => value.decorations),
    gutterLineClass.compute([field], state => RangeSet.of(
      [...new Set(state.field(field).marks.filter(m => !m.warning).map(m => lineAt(state.doc, m).from))].sort((a, b) => a - b).map(from => wrong.range(from))
    ))
  ]
});
const wrong = new class extends GutterMarker { override elementClass = "mal"; };

const lineAt = (doc: Text, { from: [line] }: Mark) => doc.line(Math.min(line + 1, doc.lines));
function offset(doc: Text, [line, column]: Position): number {
  if (line >= doc.lines) return doc.length;
  const { from, to } = doc.line(line + 1);
  return Math.min(from + column, to);
}

function decorate({ marks, notes }: Corrections, doc: Text): DecorationSet {
  const ranges = marks.flatMap(mark => {
    let [from, to] = [offset(doc, mark.from), offset(doc, mark.to)];
    if (from >= to) [from, to] = [Math.max(from - 1, doc.lineAt(from).from), from]; // falta algo al final de la línea
    return from < to ? [Decoration.mark({ class: mark.warning ? "aviso" : "error" }).range(from, to)] : [];
  });
  const lines = new Map<number, Mark[]>();
  if (notes) for (const mark of marks) {
    const { to } = lineAt(doc, mark);
    lines.set(to, [...lines.get(to) ?? [], mark]);
  }
  return Decoration.set([...ranges, ...[...lines].map(([at, all]) => Decoration.widget({ widget: new Note(all), block: true, side: 1 }).range(at))], true);
}

/** La corrección, escrita en los renglones de abajo. */
class Note extends WidgetType {
  constructor(private readonly marks: Mark[]) { super(); }
  override eq(other: Note) { return JSON.stringify(other.marks) === JSON.stringify(this.marks); }
  override toDOM(view: EditorView): HTMLElement {
    const box = document.createElement("div");
    for (const mark of this.marks) {
      const note = box.appendChild(document.createElement("div"));
      note.className = mark.warning ? "correccion leve" : "correccion";
      const say = (text: string) => { note.appendChild(document.createElement("p")).textContent = text; };
      say(`${mark.message[0].toUpperCase()}${mark.message.slice(1)}.`);
      const [fix] = fixes(view.state.doc.toString(), mark);
      if (mark.help && !fix) say(`${mark.help[0].toUpperCase()}${mark.help.slice(1)}${/[.?!)]$/.test(mark.help) ? "" : "."}`);
      const actions = note.appendChild(document.createElement("p"));
      const button = (text: string, act: () => void) => {
        const b = actions.appendChild(document.createElement("button"));
        [b.type, b.textContent] = ["button", text];
        b.addEventListener("click", act);
        return b;
      };
      if (fix) button(fix.title, () => {
        const { doc } = view.state;
        view.dispatch({ changes: { from: offset(doc, fix.from), to: offset(doc, fix.to), insert: fix.text }, userEvent: "input.fix" });
        view.focus();
      });
      const more = button("Explicar con ejemplos", () => {
        const [, ...lines] = explain(mark.code)!.split("\n");
        const text = note.appendChild(document.createElement("pre"));
        text.textContent = lines.join("\n").trim();
        more.remove();
        view.requestMeasure();
      });
    }
    return box;
  }
  override ignoreEvent() { return true; }
}

/** Dos espacios más después de dos puntos; si no, igual que la línea de arriba. */
const indentation = indentService.of((context, position) => {
  const { text, from } = context.lineAt(position, -1);
  const before = text.slice(0, position - from);
  const own = before.match(/^ */)![0].length;
  if (/:\s*(#.*)?$/.test(before) && !/^\s*#/.test(before)) return own + 2;
  return /^\s*(devolver|devolvamos|respondamos|cortar|cortemos|seguir|sigamos|fallar|fallemos)(?![\p{L}\p{Nd}_])/u.test(before) && !/[([{,]\s*$/.test(before) ? Math.max(own - 2, 0) : own;
});

export interface Editor {
  text(): string;
  /** Pone otro programa. No cuenta como algo que se escribió. */
  open(source: string): void;
  /** Cambia el texto por otro, y se puede deshacer. */
  rewrite(source: string): void;
  correct(marks: Mark[], notes: boolean): void;
  goTo(line: number): void;
  focus(): void;
}

export function createEditor(parent: HTMLElement, options: { describedBy: string; onInput(): void; onRun(): void; onFormat(): void }): Editor {
  const quiet = StateEffect.define<null>();
  const view = new EditorView({
    parent,
    state: EditorState.create({
      extensions: [
        lineNumbers(), history(), drawSelection(), highlightSpecialChars(), indentUnit.of("  "), EditorState.tabSize.of(2), indentation, EditorView.lineWrapping, colors, corrections,
        keymap.of([
          { key: "Mod-Enter", run: () => { options.onRun(); return true; } }, { key: "Shift-Alt-f", run: () => { options.onFormat(); return true; } },
          indentWithTab, ...defaultKeymap, ...historyKeymap
        ]),
        EditorView.contentAttributes.of({ "aria-label": "Programa", "aria-describedby": options.describedBy, autocapitalize: "off", autocorrect: "off", spellcheck: "false" }),
        EditorView.updateListener.of(({ docChanged, transactions }) => {
          if (docChanged && !transactions.some(t => t.effects.some(e => e.is(quiet)))) options.onInput();
        })
      ]
    })
  });
  const replace = (source: string) => ({ from: 0, to: view.state.doc.length, insert: source });
  return {
    text: () => view.state.doc.toString(),
    open(source) {
      view.dispatch({ changes: replace(source), selection: { anchor: 0 }, effects: [quiet.of(null), correct.of({ marks: [], notes: false })], annotations: Transaction.addToHistory.of(false) });
      // Con scrollIntoView, el editor arrastra la página entera hasta donde está él.
      view.scrollDOM.scrollTop = 0;
    },
    rewrite(source) {
      const { head } = view.state.selection.main;
      view.dispatch({ changes: replace(source), selection: { anchor: Math.min(head, source.length) }, userEvent: "input.format" });
    },
    correct(marks, notes) { view.dispatch({ effects: correct.of({ marks, notes }) }); },
    goTo(line) {
      const { from } = view.state.doc.line(Math.min(line, view.state.doc.lines));
      view.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: "center" }) });
      view.focus();
    },
    focus: () => view.focus()
  };
}
