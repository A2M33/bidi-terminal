import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const { outputFiles } = await build({ entryPoints: ["src/file-links.ts"], bundle: true, format: "esm", write: false });
const { FileLinkProvider } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));

/** A terminal buffer with one row per string; rows after the first of an array are wrapped. */
const terminal = (...lines) => {
  const rows = lines.flatMap((l) => [l].flat().map((text, i) => ({ text, isWrapped: i > 0 })));
  const getLine = (y) =>
    rows[y] && { isWrapped: rows[y].isWrapped, length: rows[y].text.length, getCell: (x) => ({ getWidth: () => 1, getChars: () => rows[y].text[x] }) };
  return { buffer: { active: { getLine } } };
};

test("answers at once when asked again about the same line", async () => {
  let asked = 0;
  const exists = async (paths) => (asked++, paths.map((p) => p === "a.ts"));
  const provider = new FileLinkProvider(terminal("see a.ts:3 now"), exists, () => {});
  const first = await new Promise((done) => provider.provideLinks(1, done));
  assert.deepEqual(first.map((l) => [l.text, l.range]), [["a.ts:3", { start: { x: 5, y: 1 }, end: { x: 10, y: 1 } }]]);
  let again;
  provider.provideLinks(1, (links) => (again = links));
  assert.equal(again?.length, 1); // no await in between
  assert.equal(asked, 1);
});

test("follows a name over wrapped rows and prefers the longest match", async () => {
  const exists = async (paths) => paths.map((p) => ["my file.ts", "file.ts"].includes(p));
  const provider = new FileLinkProvider(terminal("x", ["my fi", "le.ts"]), exists, () => {});
  const links = await new Promise((done) => provider.provideLinks(3, done));
  assert.deepEqual(links.map((l) => [l.text, l.range]), [["my file.ts", { start: { x: 1, y: 2 }, end: { x: 5, y: 3 } }]]);
});
