import type { ILink, ILinkProvider, Terminal } from "@xterm/xterm";
import { findPaths, type PathCandidate } from "./paths";

type Cell = { x: number; y: number };

/** Links on file names in the output. `exists` asks the extension which of the names are files. */
export class FileLinkProvider implements ILinkProvider {
  constructor(
    private readonly term: Terminal,
    private readonly exists: (paths: string[]) => Promise<boolean[]>,
    private readonly open: (event: MouseEvent, target: PathCandidate) => void
  ) {}

  provideLinks(row: number, callback: (links: ILink[] | undefined) => void): void {
    const { text, cells } = this.readLine(row - 1);
    const candidates = findPaths(text);
    if (candidates.length === 0) return callback(undefined);
    void this.exists(candidates.map((c) => c.path)).then((exists) => {
      const kept: PathCandidate[] = [];
      candidates.forEach((c, i) => {
        if (exists[i] && !kept.some((k) => c.start < k.end && k.start < c.end)) kept.push(c);
      });
      callback(
        kept.map((c) => ({
          range: { start: cells[c.start], end: cells[c.end - 1] },
          text: text.slice(c.start, c.end),
          activate: (event) => this.open(event, c),
        }))
      );
    });
  }

  /** The whole line around a row, wrapped rows included, with the cell of each character. */
  private readLine(row: number): { text: string; cells: Cell[] } {
    const buffer = this.term.buffer.active;
    let first = row;
    while (first > 0 && buffer.getLine(first)?.isWrapped) first--;
    let text = "";
    const cells: Cell[] = [];
    for (let y = first; y === first || buffer.getLine(y)?.isWrapped; y++) {
      const line = buffer.getLine(y);
      if (!line) break;
      for (let x = 0; x < line.length; x++) {
        const cell = line.getCell(x);
        if (!cell || cell.getWidth() === 0) continue; // the second half of a wide character
        const chars = cell.getChars() || " ";
        text += chars;
        for (let i = 0; i < chars.length; i++) cells.push({ x: x + 1, y: y + 1 });
      }
    }
    return { text, cells };
  }
}
