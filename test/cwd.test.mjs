import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";

const { outputFiles } = await build({ entryPoints: ["src/cwd.ts"], bundle: true, platform: "node", format: "esm", write: false });
const { folderOf } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));

test("starts in the folder itself, or in the parent of a file or missing path", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "پوشه-"));
  try {
    const file = path.join(dir, "a.txt");
    writeFileSync(file, "");
    assert.equal(folderOf(dir), dir);
    assert.equal(folderOf(file), dir);
    assert.equal(folderOf(path.join(dir, "gone")), dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
