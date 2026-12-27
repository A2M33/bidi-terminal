/** Messages between the extension and the terminal webview. */
import type { CursorStyle, InactiveCursorStyle } from "./terminal-options";

export interface TerminalSettings {
  fontFamily: string;
  /** Fonts for RTL letters, drawn through a scaled alias placed after the first font. */
  rtlFonts: string[];
  rtlFontScale: number;
  fontSize: number;
  lineHeight: number;
  scrollback: number;
  cursorBlink: boolean;
  cursorStyle: CursorStyle;
  cursorInactiveStyle: InactiveCursorStyle;
  direction: "auto" | "ltr" | "rtl";
  reorder: "auto" | "always" | "never";
}

export type ToWebview =
  | { type: "settings"; settings: TerminalSettings }
  | { type: "started"; powerShell: boolean }
  | { type: "output"; data: string }
  | { type: "filesFound"; id: number; exists: boolean[] }
  | { type: "exit"; code: number };

export type FromWebview =
  | { type: "ready"; cols: number; rows: number }
  | { type: "input"; data: string }
  | { type: "openLink"; uri: string }
  | { type: "findFiles"; id: number; paths: string[] }
  | { type: "openFile"; path: string; line?: number; column?: number }
  | { type: "folder"; report: string }
  | { type: "resize"; cols: number; rows: number };

/** Programs choose the links they print, so only web pages may open. Returns the address to open, or undefined. */
export function webLink(uri: string): string | undefined {
  try {
    const url = new URL(uri);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Keeps a terminal size sane before it reaches the pty. */
export function clampSize(cols: number, rows: number): { cols: number; rows: number } {
  const fix = (n: number, fallback: number) => (Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), 1000) : fallback);
  return { cols: fix(cols, 80), rows: fix(rows, 24) };
}
