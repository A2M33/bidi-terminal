import { statSync } from "node:fs";
import * as path from "node:path";

/** The folder to start in for a path picked in the Explorer: itself, or its parent when it is a file. */
export function folderOf(fsPath: string): string {
  try {
    return statSync(fsPath).isDirectory() ? fsPath : path.dirname(fsPath);
  } catch {
    return path.dirname(fsPath);
  }
}
