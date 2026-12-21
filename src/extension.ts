import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import { loadNodePty, type Pty } from "./pty";
import { RTL_FONTS } from "./fonts";
import { clampSize, type FromWebview, type TerminalSettings, type ToWebview } from "./protocol";

let counter = 0;

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.commands.registerCommand("bidiTerminal.new", () => openTerminal(context)));
}

export function deactivate(): void {}

function readSettings(): TerminalSettings {
  const term = vscode.workspace.getConfiguration("terminal.integrated");
  const editor = vscode.workspace.getConfiguration("editor");
  const own = vscode.workspace.getConfiguration("bidiTerminal");
  const family = term.get<string>("fontFamily") || editor.get<string>("fontFamily") || "monospace";
  const scale = own.get<number>("rtlFontScale") ?? 85;
  return {
    fontFamily: family,
    rtlFonts: own.get<string[] | null>("rtlFonts") ?? RTL_FONTS[process.platform] ?? [],
    rtlFontScale: Math.min(Math.max(scale, 50), 150),
    fontSize: term.get<number>("fontSize") || editor.get<number>("fontSize") || 14,
    lineHeight: term.get<number>("lineHeight") || 1,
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

function openTerminal(context: vscode.ExtensionContext): void {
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
  const disposables: vscode.Disposable[] = [];

  const start = (cols: number, rows: number) => {
    let nodePty;
    try {
      nodePty = loadNodePty(vscode.env.appRoot);
    } catch (error) {
      post({ type: "output", data: `\x1b[31m${(error as Error).message.replace(/\n/g, "\r\n")}\x1b[0m\r\n` });
      return;
    }
    const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.env.USERPROFILE ?? process.env.HOME;
    const size = clampSize(cols, rows);
    pty = nodePty.spawn(defaultShell(), [], {
      name: "xterm-256color",
      cols: size.cols,
      rows: size.rows,
      cwd,
      env: { ...process.env, TERM_PROGRAM: "bidi-terminal", COLORTERM: "truecolor" },
    });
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
          if (!pty) start(message.cols, message.rows);
          break;
        case "input":
          pty?.write(message.data);
          break;
        case "resize": {
          const size = clampSize(message.cols, message.rows);
          pty?.resize(size.cols, size.rows);
          break;
        }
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
</style>
</head>
<body>
<div id="terminal"></div>
<script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}
