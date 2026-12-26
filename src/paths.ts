/** Finds text in terminal output that may name a file. The extension then keeps only names of files that exist. */

export interface PathCandidate {
  /** Range in the text, end exclusive. */
  start: number;
  end: number;
  path: string;
  /** 1-based, as compilers print them. */
  line?: number;
  column?: number;
}

const MAX_TEXT = 4000;
const MAX_CANDIDATES = 60;

const OPENING = `([{<'"\`«`;
const CLOSING = `)]}>'"\`».,;:!?،؛؟`;

/** Splits "a.ts:12:3" and "a.ts(12,3)" into the path and its position. */
function splitPosition(text: string): Pick<PathCandidate, "path" | "line" | "column"> {
  const m = /^(.+?)(?::(\d+)(?::(\d+))?|\((\d+)(?:,\s?(\d+))?\))$/.exec(text);
  if (!m) return { path: text };
  const line = Number(m[2] ?? m[4]);
  const column = m[3] ?? m[5];
  return column === undefined ? { path: m[1], line } : { path: m[1], line, column: Number(column) };
}

/** Candidates in one line of output. Those that come first win where ranges overlap. */
export function findPaths(text: string): PathCandidate[] {
  if (text.length > MAX_TEXT) return [];
  const found: PathCandidate[] = [];
  const add = (start: number, end: number, position?: { line: number }) => {
    const raw = text.slice(start, end);
    if (!raw || raw.includes("://") || !/[\p{L}\p{N}]/u.test(raw)) return;
    if (found.length < MAX_CANDIDATES) found.push({ start, end, ...splitPosition(raw), ...position });
  };

  // The whole line: "ls" prints names with spaces as they are.
  const start = text.search(/\S/);
  if (start < 0) return [];
  add(start, text.trimEnd().length);

  // Quoted names, also the way Python prints them: File "a b.py", line 3
  for (const m of text.matchAll(/(["'`])(.+?)\1(?:, line (\d+))?/g)) {
    const from = m.index + 1;
    add(from, from + m[2].length, m[3] ? { line: Number(m[3]) } : undefined);
  }

  for (const m of text.matchAll(/\S+/g)) {
    let from = m.index;
    let to = from + m[0].length;
    while (from < to && OPENING.includes(text[from])) from++;
    while (to > from && CLOSING.includes(text[to - 1])) {
      // Keep the bracket of "a.ts(12,3)" and of "copy(1)".
      if (text[to - 1] === ")" && text.slice(from, to).includes("(")) break;
      to--;
    }
    add(from, to);
    // "a.ts:12:some text", as grep -n prints it
    const grep = /^(?:[A-Za-z]:)?[^:]+?(?::\d+(?::\d+)?|\(\d+(?:,\d+)?\))(?=:)/.exec(text.slice(from, to));
    if (grep) add(from, from + grep[0].length);
  }
  return found;
}
