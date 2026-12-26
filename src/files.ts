import { statSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

/** Network paths: on Windows even looking one up sends the user's credentials to that server. */
const isNetworkPath = (p: string) => /^[\\/]{2}/.test(p);

/** Finds the file a program printed, looking in each folder for a relative path. */
export function resolveFile(name: string, folders: string[]): string | undefined {
  if (!name || name.length > 1000 || name.includes("\0") || isNetworkPath(name)) return undefined;
  const names = [name];
  // git diff prints a/src/x.ts and b/src/x.ts
  if (/^[ab]\//.test(name)) names.push(name.slice(2));
  if (/^~[\\/]/.test(name)) names.unshift(path.join(os.homedir(), name.slice(2)));
  // Git Bash prints C:\x as /c/x
  const drive = process.platform === "win32" && /^\/([a-z])\/(.*)$/i.exec(name);
  if (drive) names.unshift(`${drive[1]}:\\${drive[2]}`);

  for (const n of names) {
    for (const file of path.isAbsolute(n) ? [path.normalize(n)] : folders.map((f) => path.resolve(f, n))) {
      try {
        if (statSync(file).isFile()) return file;
      } catch {
        // Not there: try the next folder.
      }
    }
  }
  return undefined;
}

/** The folder in an OSC 7 (file://host/path) or OSC 9;9 (path) report from the shell, if it is on this computer. */
export function reportedFolder(report: string): string | undefined {
  let folder = report.replace(/^"(.*)"$/, "$1");
  if (/^file:/i.test(folder)) {
    try {
      const url = new URL(folder);
      if (url.hostname && url.hostname !== "localhost" && url.hostname.toLowerCase() !== os.hostname().toLowerCase()) return undefined;
      url.hostname = "";
      folder = fileURLToPath(url);
    } catch {
      return undefined;
    }
  }
  return path.isAbsolute(folder) && !isNetworkPath(folder) ? folder : undefined;
}
