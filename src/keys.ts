/**
 * Whether a key event is for the given Latin letter. Persian, Arabic and Hebrew
 * layouts type another letter there, so for those the key's position decides.
 * Latin layouts such as Dvorak keep their own letter positions.
 */
export function isLetter(e: { key: string; code: string }, letter: string): boolean {
  if (/^[\x20-\x7e]$/.test(e.key)) return e.key.toLowerCase() === letter;
  return e.code === `Key${letter.toUpperCase()}`;
}

export interface PasteContext {
  windows: boolean;
  mac: boolean;
  /** The program marks pasted text (bracketed paste), as Claude Code, bash and zsh do. */
  bracketedPaste: boolean;
  /** PowerShell reads the clipboard itself on Ctrl+V, and keeps several lines together that way. */
  powerShell: boolean;
}

type KeyPress = { key: string; code: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean };

/**
 * Whether a key press pastes: Ctrl+Shift+V, and on Windows Ctrl+V too. Elsewhere Ctrl+V
 * belongs to the shell. macOS pastes with Cmd+V, which the browser handles.
 */
export function isPaste(e: KeyPress, c: PasteContext): boolean {
  if (c.mac || !e.ctrlKey || e.altKey || e.metaKey || !isLetter(e, "v")) return false;
  return e.shiftKey || (c.windows && (c.bracketedPaste || !c.powerShell));
}

/**
 * What Shift+Enter sends, or undefined for a plain Enter. Claude Code and similar prompts start
 * a new line on a line feed; bash, zsh and vim treat it as Enter.
 */
export function shiftEnter(e: KeyPress, bracketedPaste: boolean): string | undefined {
  return e.key === "Enter" && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && bracketedPaste ? "\n" : undefined;
}
