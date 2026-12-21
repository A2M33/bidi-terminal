import * as path from "node:path";

/** The part of node-pty's API this extension uses. */
export interface Pty {
  onData(listener: (data: string) => void): { dispose(): void };
  onExit(listener: (e: { exitCode: number }) => void): { dispose(): void };
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
}

interface NodePty {
  spawn(file: string, args: string[], options: { name: string; cols: number; rows: number; cwd?: string; env: NodeJS.ProcessEnv; useConpty?: boolean }): Pty;
}

/**
 * VS Code ships node-pty for its own terminal. Loading that copy means this
 * extension needs no native build per platform and Electron version.
 */
export function loadNodePty(appRoot: string): NodePty {
  const candidates = [
    path.join(appRoot, "node_modules.asar", "node-pty"),
    path.join(appRoot, "node_modules", "node-pty"),
    path.join(appRoot, "node_modules.asar.unpacked", "node-pty"),
  ];
  const errors: string[] = [];
  for (const candidate of candidates) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require(candidate) as NodePty;
    } catch (error) {
      errors.push(`${candidate}: ${(error as Error).message}`);
    }
  }
  throw new Error(`Could not load VS Code's node-pty.\n${errors.join("\n")}`);
}
