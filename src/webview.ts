import { Terminal, type ILinkHandler, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import { BidiAddon } from "xterm-addon-bidi";
import { FileLinkProvider } from "./file-links";
import { FindBar } from "./find";
import { RTL_ALIAS, rtlFontFace, withRtlFallback } from "./fonts";
import { isLetter, isPaste, shiftEnter } from "./keys";
import { DEFAULT_SCROLLBACK } from "./terminal-options";
import type { FromWebview, TerminalSettings, ToWebview } from "./protocol";

declare function acquireVsCodeApi(): { postMessage(message: FromWebview): void };
const vscode = acquireVsCodeApi();

/** Terminal colours from the active VS Code theme. While finding, the selection is the match. */
function themeFromCss(finding = false): ITheme {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(`--vscode-${name}`).trim() || undefined;
  return {
    background: v("terminal-background") ?? v("panel-background"),
    foreground: v("terminal-foreground") ?? v("foreground"),
    cursor: v("terminalCursor-foreground") ?? v("terminal-foreground"),
    selectionBackground: v("terminal-selectionBackground"),
    selectionInactiveBackground: (finding ? v("terminal-findMatchBackground") ?? v("editor-findMatchBackground") : undefined) ?? v("terminal-inactiveSelectionBackground") ?? v("terminal-selectionBackground"),
    black: v("terminal-ansiBlack"),
    red: v("terminal-ansiRed"),
    green: v("terminal-ansiGreen"),
    yellow: v("terminal-ansiYellow"),
    blue: v("terminal-ansiBlue"),
    magenta: v("terminal-ansiMagenta"),
    cyan: v("terminal-ansiCyan"),
    white: v("terminal-ansiWhite"),
    brightBlack: v("terminal-ansiBrightBlack"),
    brightRed: v("terminal-ansiBrightRed"),
    brightGreen: v("terminal-ansiBrightGreen"),
    brightYellow: v("terminal-ansiBrightYellow"),
    brightBlue: v("terminal-ansiBrightBlue"),
    brightMagenta: v("terminal-ansiBrightMagenta"),
    brightCyan: v("terminal-ansiBrightCyan"),
    brightWhite: v("terminal-ansiBrightWhite"),
  };
}

const isMac = navigator.platform.startsWith("Mac");
const isWindows = navigator.platform.startsWith("Win");
/** Whether the terminal runs PowerShell. */
let powerShell = false;

/** Links open on Ctrl+click (Cmd+click on macOS), like in VS Code's terminal. */
const opensLink = (event: MouseEvent) => (isMac ? event.metaKey : event.ctrlKey);
function openLink(event: MouseEvent, uri: string): void {
  if (opensLink(event)) vscode.postMessage({ type: "openLink", uri });
}

/** Links whose text can differ from their address (OSC 8): show the address on hover. */
const linkHandler: ILinkHandler = {
  activate: openLink,
  hover: (_event, uri) => (term.element!.title = uri),
  leave: () => term.element!.removeAttribute("title"),
};

const term: Terminal = new Terminal({ allowProposedApi: true, scrollback: DEFAULT_SCROLLBACK, theme: themeFromCss(), linkHandler });
term.loadAddon(new WebLinksAddon(openLink));

const fileQueries = new Map<number, (exists: boolean[]) => void>();
let lastQuery = 0;
const filesExist = (paths: string[]) =>
  new Promise<boolean[]>((resolve) => {
    const id = ++lastQuery;
    fileQueries.set(id, resolve);
    vscode.postMessage({ type: "findFiles", id, paths });
  });
term.registerLinkProvider(
  new FileLinkProvider(term, filesExist, (event, { path, line, column }) => {
    if (opensLink(event)) vscode.postMessage({ type: "openFile", path, line, column });
  })
);
// Shells that report their folder: OSC 7 (fish, many zsh and bash setups) and OSC 9;9 (Windows prompts).
term.parser.registerOscHandler(7, (report) => {
  vscode.postMessage({ type: "folder", report });
  return true;
});
term.parser.registerOscHandler(9, (data) => {
  if (!data.startsWith("9;")) return false;
  vscode.postMessage({ type: "folder", report: data.slice(2) });
  return true;
});

const fit = new FitAddon();
term.loadAddon(fit);
term.open(document.getElementById("terminal")!);
try {
  const webgl = new WebglAddon();
  webgl.onContextLoss(() => webgl.dispose());
  term.loadAddon(webgl);
} catch {
  // No WebGL: xterm.js keeps its DOM renderer, which the BiDi addon also supports.
}

let bidi: BidiAddon | undefined;
const fontStyle = document.createElement("style");
document.head.appendChild(fontStyle);

let lastSettings: TerminalSettings | undefined;

async function applySettings(s: TerminalSettings): Promise<void> {
  lastSettings = s;
  let family = s.fontFamily;
  if (s.rtlFonts.length > 0) {
    fontStyle.textContent = rtlFontFace(s.rtlFonts, s.rtlFontScale);
    // Load the alias before xterm.js measures and rasterizes with it.
    await document.fonts.load(`${s.fontSize}px "${RTL_ALIAS}"`, "سא").catch(() => undefined);
    // Newer settings arrived while the font loaded.
    if (lastSettings !== s) return;
    family = withRtlFallback(family, [RTL_ALIAS]);
  } else {
    fontStyle.textContent = "";
  }
  term.options.fontFamily = family;
  term.options.fontSize = s.fontSize;
  term.options.lineHeight = s.lineHeight;
  if (term.options.scrollback !== s.scrollback) {
    term.options.scrollback = s.scrollback;
    findBar.reset();
  }
  term.options.cursorBlink = s.cursorBlink;
  term.options.cursorStyle = s.cursorStyle;
  term.options.cursorInactiveStyle = s.cursorInactiveStyle;
  if (!bidi || bidi.options.direction !== s.direction || bidi.options.reorder !== s.reorder) {
    bidi?.dispose();
    bidi = new BidiAddon({ direction: s.direction, reorder: s.reorder });
    term.loadAddon(bidi);
  }
  fit.fit();
}

const findBar = new FindBar(term, () => new SearchAddon(), () => applyTheme());
function applyTheme(): void {
  term.options.theme = themeFromCss(findBar.isOpen);
}
window.addEventListener(
  "keydown",
  (e) => {
    const mod = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
    if (!mod || e.shiftKey || e.altKey || !isLetter(e, "f")) return;
    e.preventDefault();
    e.stopPropagation();
    findBar.open();
  },
  true
);

// Copy with Ctrl+C when text is selected (Cmd+C on macOS works natively); otherwise Ctrl+C goes to the shell.
term.attachCustomKeyEventHandler((e) => {
  if (e.type === "keydown" && e.ctrlKey && !e.shiftKey && !e.altKey && isLetter(e, "c") && term.hasSelection()) {
    void navigator.clipboard.writeText(term.getSelection());
    term.clearSelection();
    return false;
  }
  if (e.type === "keydown" && isPaste(e, { windows: isWindows, mac: isMac, bracketedPaste: term.modes.bracketedPasteMode, powerShell })) {
    // Keep the browser and VS Code from pasting a second time.
    e.preventDefault();
    e.stopPropagation();
    void paste();
    return false;
  }
  const newLine = shiftEnter(e, term.modes.bracketedPasteMode);
  if (newLine) {
    // Also swallow the keypress that follows, which would send Enter.
    e.preventDefault();
    if (e.type === "keydown") term.input(newLine);
    return false;
  }
  return true;
});

async function paste(): Promise<void> {
  const text = await navigator.clipboard.readText().catch(() => "");
  if (text) term.paste(text);
  // No text, maybe an image: let the program look at the clipboard.
  else term.input("\x16");
}

term.onData((data) => vscode.postMessage({ type: "input", data }));
term.onResize(({ cols, rows }) => vscode.postMessage({ type: "resize", cols, rows }));

window.addEventListener("message", (event: MessageEvent<ToWebview>) => {
  const message = event.data;
  switch (message.type) {
    case "settings":
      void applySettings(message.settings);
      break;
    case "started":
      powerShell = message.powerShell;
      break;
    case "output":
      term.write(message.data);
      break;
    case "filesFound":
      fileQueries.get(message.id)?.(message.exists);
      fileQueries.delete(message.id);
      break;
    case "exit":
      // Wait for pending output, then undo the screen, mouse and paste modes a killed program may have left on.
      // Only leave the alternate screen when it is active: the sequence also moves the cursor.
      term.write("", () => term.write(`${term.buffer.active.type === "alternate" ? "\x1b[?1049l" : ""}\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?2004l\x1b[?1l\x1b[?25h\x1b[0m\r\n\x1b[2m[process exited with code ${message.code}, press Enter to start again]\x1b[0m\r\n`));
      break;
  }
});

new ResizeObserver(() => fit.fit()).observe(document.getElementById("terminal")!);
// Theme changes rewrite the CSS variables on <html>.
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });

fit.fit();
term.focus();
vscode.postMessage({ type: "ready", cols: term.cols, rows: term.rows });
