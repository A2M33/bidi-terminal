import { existsSync } from "node:fs";
import * as path from "node:path";

/**
 * Environment for the shell. Apps started from the Dock or a desktop menu may get
 * no locale; programs then assume ASCII and print Persian file names as "????".
 */
export function shellEnv(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): NodeJS.ProcessEnv {
  const result: NodeJS.ProcessEnv = { ...env, TERM_PROGRAM: "bidi-terminal", COLORTERM: "truecolor" };
  if (platform !== "win32" && !env.LC_ALL && !env.LC_CTYPE && !env.LANG) {
    result.LANG = platform === "darwin" ? "en_US.UTF-8" : "C.UTF-8";
  }
  return result;
}

/** Terminals on macOS start login shells, which read ~/.zprofile and ~/.bash_profile. */
export function shellArgs(shell: string, platform: NodeJS.Platform): string[] {
  return platform === "darwin" && ["zsh", "bash", "fish"].includes(path.posix.basename(shell)) ? ["-l"] : [];
}

export function isPowerShell(shell: string): boolean {
  return /(^|[\\/])(powershell|pwsh)(\.exe)?$/i.test(shell);
}

/** node-pty reports a missing shell on Windows only; elsewhere the terminal would just exit. */
export function checkShell(shell: string): void {
  if (path.isAbsolute(shell) && !existsSync(shell)) throw new Error(`File not found: ${shell}`);
}
