/** VS Code's terminal settings, translated to xterm.js options. */

export type CursorStyle = "block" | "bar" | "underline";
export type InactiveCursorStyle = CursorStyle | "outline" | "none";

/** VS Code says "line" where xterm.js says "bar". */
export function cursorStyle(value: unknown): CursorStyle {
  return value === "line" ? "bar" : value === "underline" ? "underline" : "block";
}

export function inactiveCursorStyle(value: unknown): InactiveCursorStyle {
  if (value === "line") return "bar";
  return value === "block" || value === "underline" || value === "none" ? value : "outline";
}

export const DEFAULT_SCROLLBACK = 5000;

/** Lines to keep above the screen. Takes the user's own value, or undefined if they never set one. */
export function scrollbackLines(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : DEFAULT_SCROLLBACK;
}
