import { build } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
await mkdir("dist", { recursive: true });

await build({
  entryPoints: ["src/extension.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  outfile: "dist/extension.js",
  minify: true,
  external: ["vscode"],
});

await build({
  entryPoints: ["src/webview.ts"],
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2022",
  outfile: "dist/webview.js",
  minify: true,
});

await copyFile(require.resolve("@xterm/xterm/css/xterm.css"), "dist/xterm.css");
