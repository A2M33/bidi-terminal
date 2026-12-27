import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import { folderOf } from "./cwd";
import { reportedFolder, resolveFile } from "./files";
import { loadNodePty, type Pty } from "./pty";
import { RTL_FONTS } from "./fonts";
import { checkShell, isPowerShell, shellArgs, shellEnv } from "./shell";
import { cursorStyle, inactiveCursorStyle, scrollbackLines } from "./terminal-options";
import { clampSize, webLink, type FromWebview, type TerminalSettings, type ToWebview } from "./protocol";

let counter = 0;

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("bidiTerminal.new", () => openTerminal(context)),
    vscode.commands.registerCommand("bidiTerminal.openHere", (uri?: vscode.Uri) =>
      openTerminal(context, uri?.scheme === "file" ? folderOf(uri.fsPath) : undefined)
    )
  );
}

export function deactivate(): void {}

function readSettings(): TerminalSettings {
  const term = vscode.workspace.getConfiguration("terminal.integrated");
  const editor = vscode.workspace.getConfiguration("editor");
  const own = vscode.workspace.getConfiguration("bidiTerminal");
  const family = term.get<string>("fontFamily") || editor.get<string>("fontFamily") || "monospace";
  const scale = own.get<number>("rtlFontScale") ?? 85;
  // VS Code's default is 1000 lines; keep ours unless the user chose a number.
  const scrollback = term.inspect<number>("scrollback");
  return {
    fontFamily: family,
    rtlFonts: own.get<string[] | null>("rtlFonts") ?? RTL_FONTS[process.platform] ?? [],
    rtlFontScale: Math.min(Math.max(scale, 50), 150),
    fontSize: term.get<number>("fontSize") || editor.get<number>("fontSize") || 14,
    lineHeight: term.get<number>("lineHeight") || 1,
    scrollback: scrollbackLines(scrollback?.workspaceFolderValue ?? scrollback?.workspaceValue ?? scrollback?.globalValue),
    cursorBlink: term.get<boolean>("cursorBlinking") ?? false,
    cursorStyle: cursorStyle(term.get("cursorStyle")),
    cursorInactiveStyle: inactiveCursorStyle(term.get("cursorStyleInactive")),
    direction: own.get("direction") ?? "auto",
    reorder: own.get("reorder") ?? "auto",
  };
}

function defaultShell(): string {
  const own = vscode.workspace.getConfiguration("bidiTerminal").get<string>("shell");
  if (own) return own;
  if (vscode.env.shell) return vscode.env.shell;
  return process.platform === "win32" ? "powershell.exe" : process.env.SHELL || "/bin/bash";
}

function openTerminal(context: vscode.ExtensionContext, folder?: string): void {
  const media = vscode.Uri.joinPath(context.extensionUri, "dist");
  const panel = vscode.window.createWebviewPanel("bidiTerminal", `BiDi Terminal${++counter > 1 ? ` ${counter}` : ""}`, vscode.ViewColumn.Active, {
    enableScripts: true,
    retainContextWhenHidden: true,
    localResourceRoots: [media],
  });
  panel.iconPath = new vscode.ThemeIcon("terminal");
  panel.webview.html = html(panel.webview, media);

  const post = (message: ToWebview) => void panel.webview.postMessage(message);
  let pty: Pty | undefined;
  let size = clampSize(80, 24);
  const disposables: vscode.Disposable[] = [];
  const startFolder = () => folder ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.env.USERPROFILE ?? process.env.HOME;
  /** Where the shell says it is, for shells that report it. */
  let shellFolder: string | undefined;
  const findFile = (name: string) => {
    const folders = [shellFolder, startFolder(), ...(vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath)];
    return resolveFile(name, [...new Set(folders.filter((f): f is string => f !== undefined))]);
  };

  const start = () => {
    const shell = defaultShell();
    const cwd = startFolder();
    shellFolder = undefined;
    try {
      checkShell(shell);
      pty = loadNodePty(vscode.env.appRoot).spawn(shell, shellArgs(shell, process.platform), {
        name: "xterm-256color",
        cols: size.cols,
        rows: size.rows,
        cwd,
        env: shellEnv(process.env, process.platform),
      });
    } catch (error) {
      const text = `Could not start ${shell} in ${cwd}\n${(error as Error).message}`;
      post({ type: "output", data: `\x1b[31m${text.replace(/\r?\n/g, "\r\n")}\x1b[0m\r\n\x1b[2m[press Enter to try again]\x1b[0m\r\n` });
      return;
    }
    post({ type: "started", powerShell: isPowerShell(shell) });
    const out = pty.onData((data) => post({ type: "output", data }));
    const exit = pty.onExit(({ exitCode }) => {
      post({ type: "exit", code: exitCode });
      pty = undefined;
    });
    disposables.push({ dispose: () => out.dispose() }, { dispose: () => exit.dispose() });
  };

  panel.webview.onDidReceiveMessage(
    (message: FromWebview) => {
      switch (message.type) {
        case "ready":
          post({ type: "settings", settings: readSettings() });
          size = clampSize(message.cols, message.rows);
          if (!pty) start();
          break;
        case "input":
          if (pty) pty.write(message.data);
          else if (message.data === "\r") start();
          break;
        case "openLink": {
          const uri = webLink(message.uri);
          if (uri) void vscode.env.openExternal(vscode.Uri.parse(uri, true));
          break;
        }
        case "findFiles":
          post({ type: "filesFound", id: message.id, exists: message.paths.map((p) => findFile(p) !== undefined) });
          break;
        case "openFile": {
          const file = findFile(message.path);
          if (!file) break;
          const at = new vscode.Position(Math.max((message.line ?? 1) - 1, 0), Math.max((message.column ?? 1) - 1, 0));
          void vscode.commands.executeCommand("vscode.open", vscode.Uri.file(file), message.line ? { selection: new vscode.Range(at, at) } : undefined);
          break;
        }
        case "folder":
          shellFolder = reportedFolder(message.report) ?? shellFolder;
          break;
        case "resize":
          size = clampSize(message.cols, message.rows);
          pty?.resize(size.cols, size.rows);
          break;
      }
    },
    undefined,
    disposables
  );

  vscode.workspace.onDidChangeConfiguration(
    (e) => {
      if (e.affectsConfiguration("terminal.integrated") || e.affectsConfiguration("editor.fontFamily") || e.affectsConfiguration("bidiTerminal")) {
        post({ type: "settings", settings: readSettings() });
      }
    },
    undefined,
    disposables
  );

  panel.onDidDispose(() => {
    pty?.kill();
    for (const d of disposables) d.dispose();
  });
}

function html(webview: vscode.Webview, media: vscode.Uri): string {
  const nonce = randomBytes(16).toString("base64");
  const script = webview.asWebviewUri(vscode.Uri.joinPath(media, "webview.js"));
  const css = webview.asWebviewUri(vscode.Uri.joinPath(media, "xterm.css"));
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<link rel="stylesheet" href="${css}">
<style>
  html, body { height: 100%; margin: 0; padding: 0; overflow: hidden; background: var(--vscode-terminal-background, var(--vscode-panel-background)); }
  #terminal { position: absolute; inset: 4px 0 0 8px; }
  #find { position: absolute; top: 0; right: 16px; z-index: 20; display: flex; align-items: center; gap: 4px; padding: 5px 6px; color: var(--vscode-editorWidget-foreground); background: var(--vscode-editorWidget-background); border: 1px solid var(--vscode-editorWidget-border, transparent); border-top: 0; border-radius: 0 0 4px 4px; box-shadow: 0 2px 8px var(--vscode-widget-shadow); font: var(--vscode-font-size) var(--vscode-font-family); }
  #find[hidden] { display: none; }
  #find input { width: 200px; padding: 3px 6px; font: inherit; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, transparent); border-radius: 2px; outline: none; }
  #find input:focus { border-color: var(--vscode-focusBorder); }
  #find button { width: 24px; height: 24px; padding: 0; font: inherit; color: inherit; background: none; border: 0; border-radius: 4px; cursor: pointer; }
  #find button:hover { background: var(--vscode-toolbar-hoverBackground); }
  #find button:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
</style>
</head>
<body>
<div id="terminal"></div>
<script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}
