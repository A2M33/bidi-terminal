import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const { outputFiles } = await build({ entryPoints: ["src/terminal-options.ts"], bundle: false, format: "esm", write: false, outdir: "out" });
const { cursorStyle, inactiveCursorStyle, scrollbackLines } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));

test("translates VS Code's cursor names", () => {
  assert.deepEqual(["block", "line", "underline", undefined].map(cursorStyle), ["block", "bar", "underline", "block"]);
  assert.deepEqual(["outline", "line", "none", "block", undefined].map(inactiveCursorStyle), ["outline", "bar", "none", "block", "outline"]);
});

test("keeps 5000 lines unless the user set a valid number", () => {
  assert.deepEqual([undefined, 0, 200, 99.5, -1, "9"].map(scrollbackLines), [5000, 0, 200, 99, 5000, 5000]);
});
