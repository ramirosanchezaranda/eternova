/** Une las piezas con VS Code. Lo que sabe del lenguaje está en analisis.ts. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import * as vscode from "vscode";
import { fold } from "../../../src/diagnostics.js";
import { format } from "../../../src/index.js";
import { analyze, bring, completions, fixes, namesIn, type Completion, type Mark, type Position } from "./analisis.js";

/** Cuánto espera después de la última tecla para volver a revisar. */
const DELAY = 300;
const at = ([line, column]: Position) => new vscode.Position(line, column);
const range = ({ from, to }: { from: Position; to: Position }) => new vscode.Range(at(from), at(to));
const isNova = (document: vscode.TextDocument) => document.languageId === "nova";
/** En Windows, las ubicaciones se escriben igual que en los demás sistemas. */
const pathOf = (document: vscode.TextDocument) => document.uri.fsPath.replaceAll("\\", "/");

/** Lo que está escrito ahora, aunque no se haya guardado. */
function read(path: string): string | undefined {
  const open = vscode.workspace.textDocuments.find(d => pathOf(d) === path);
  if (open) return open.getText();
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

/** Con qué se ejecutan los programas: el Node de la computadora, si alcanza; si no, el que trae VS Code. */
let runner: { command: string; env?: Record<string, string> } | undefined;
function findRunner(): NonNullable<typeof runner> {
  const [, major, minor] = spawnSync("node", ["--version"], { encoding: "utf8", windowsHide: true }).stdout?.match(/^v(\d+)\.(\d+)/) ?? [];
  return Number(major) > 22 || (major === "22" && Number(minor) >= 12) ? { command: "node" } : { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: "1" } };
}

export function activate(context: vscode.ExtensionContext): void {
  const problems = vscode.languages.createDiagnosticCollection("eternova");
  const log = vscode.window.createOutputChannel("eterNova");
  const marks = new Map<string, Mark[]>();
  let timer: NodeJS.Timeout | undefined;

  const review = () => {
    for (const document of vscode.workspace.textDocuments.filter(isNova)) {
      try {
        const found = analyze(document.getText(), pathOf(document), read);
        marks.set(document.uri.toString(), found);
        problems.set(document.uri, found.map(mark => {
          const problem = new vscode.Diagnostic(range(mark), mark.help ? `${mark.message}\n${mark.help}` : mark.message, mark.warning ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error);
          problem.source = "eterNova";
          problem.code = mark.code;
          return problem;
        }));
      } catch (error) {
        log.appendLine(`Error interno al revisar ${document.fileName}: ${(error as Error).stack}`);
      }
    }
  };
  // Un cambio en un archivo puede arreglar o romper los que lo usan: se revisan todos los abiertos.
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(review, DELAY);
  };
  const watcher = vscode.workspace.createFileSystemWatcher("**/*.nova");

  const all = completions();
  const kinds = { palabra: vscode.CompletionItemKind.Keyword, acción: vscode.CompletionItemKind.Function, tipo: vscode.CompletionItemKind.Struct, dato: vscode.CompletionItemKind.Variable };
  const complete = (text: string, own: boolean) => ({ label, kind, detail, needs }: Completion): vscode.CompletionItem => {
    const item = new vscode.CompletionItem({ label, description: needs?.[1] }, kinds[kind]);
    const use = needs && bring(text, ...needs);
    item.detail = detail || undefined;
    item.sortText = `${own ? 0 : kind === "palabra" ? 1 : needs ? 3 : 2}${label}`;
    if (fold(label) !== label) item.filterText = `${label} ${fold(label)}`; // "accion" también encuentra "acción"
    if (/ de$/.test(label)) item.insertText = `${label} `;
    if (use) item.additionalTextEdits = [vscode.TextEdit.insert(at(use.at), use.text)];
    return item;
  };

  let running: vscode.TaskExecution | undefined;
  /** Ejecuta con el compilador que trae la extensión: no hace falta instalar nada más. */
  const run = (label: string, ...command: string[]) => async (uri?: vscode.Uri) => {
    const document = uri ? await vscode.workspace.openTextDocument(uri) : vscode.window.activeTextEditor?.document;
    if (!document || !isNova(document) || !await document.save()) return;
    const file = document.uri.fsPath;
    running?.terminate(); // una web que quedó prendida se reinicia
    runner ??= findRunner();
    const task = new vscode.Task(
      { type: "eternova", file, command }, vscode.workspace.getWorkspaceFolder(document.uri) ?? vscode.TaskScope.Workspace, `${label} ${basename(file)}`, "eterNova",
      new vscode.ProcessExecution(runner.command, [join(context.extensionPath, "dist", "cli.mjs"), ...command, basename(file)], { cwd: dirname(file), env: runner.env })
    );
    task.presentationOptions = { echo: false, focus: true, clear: true, panel: vscode.TaskPanelKind.Dedicated };
    running = await vscode.tasks.executeTask(task);
  };

  context.subscriptions.push(
    problems, log, watcher, { dispose: () => clearTimeout(timer) },
    vscode.workspace.onDidOpenTextDocument(soon), vscode.workspace.onDidChangeTextDocument(({ document }) => { if (isNova(document)) soon(); }),
    vscode.workspace.onDidCloseTextDocument(document => { problems.delete(document.uri); marks.delete(document.uri.toString()); }),
    watcher.onDidChange(soon), watcher.onDidCreate(soon), watcher.onDidDelete(soon),
    vscode.tasks.onDidEndTask(({ execution }) => { if (execution === running) running = undefined; }),

    vscode.languages.registerDocumentFormattingEditProvider("nova", {
      provideDocumentFormattingEdits(document) {
        const source = document.getText();
        const { code } = format(source);
        return code === source ? [] : [vscode.TextEdit.replace(new vscode.Range(new vscode.Position(0, 0), document.positionAt(source.length)), code)];
      }
    }),
    vscode.languages.registerCompletionItemProvider("nova", {
      provideCompletionItems(document, position) {
        const text = document.getText();
        const own = namesIn(text);
        const dotted = /\.[\p{L}\p{Nd}_]*$/u.test(document.lineAt(position).text.slice(0, position.character));
        const useful = ({ kind }: Completion) => !dotted || kind === "acción" || kind === "dato"; // después de un punto va un campo o una acción
        return [...own.filter(useful).map(complete(text, true)), ...all.filter(c => useful(c) && !own.some(o => o.label === c.label)).map(complete(text, false))];
      }
    }),
    vscode.languages.registerCodeActionsProvider("nova", {
      provideCodeActions(document, where) {
        return (marks.get(document.uri.toString()) ?? []).filter(mark => range(mark).intersection(where)).flatMap(mark => fixes(document.getText(), mark).map(fix => {
          const action = new vscode.CodeAction(fix.title, vscode.CodeActionKind.QuickFix);
          action.edit = new vscode.WorkspaceEdit();
          action.edit.replace(document.uri, range(fix), fix.text);
          action.isPreferred = true;
          return action;
        }));
      }
    }),
    vscode.commands.registerCommand("eternova.ejecutar", run("Ejecutar")),
    vscode.commands.registerCommand("eternova.probar", run("Probar", "probar"))
  );
  review();
}
