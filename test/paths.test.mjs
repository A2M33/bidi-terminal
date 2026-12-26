import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const load = async (name) => {
  const { outputFiles } = await build({ entryPoints: [`src/${name}.ts`], bundle: true, platform: "node", format: "esm", write: false });
  return import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));
};
const { findPaths } = await load("paths");
const { resolveFile, reportedFolder } = await load("files");

/** Line and column of the candidate with this path; its range must cover `shown`. */
const find = (text, wanted, shown = wanted) => {
  const c = findPaths(text).find((x) => x.path === wanted && text.slice(x.start, x.end) === shown);
  assert.ok(c, `${wanted} not found in ${text}`);
  return [c.line, c.column];
};

test("finds paths with their line and column", () => {
  assert.deepEqual(find("  at src/a.ts:12:3", "src/a.ts", "src/a.ts:12:3"), [12, 3]);
  assert.deepEqual(find("src/a.ts(4,7): error TS1005", "src/a.ts", "src/a.ts(4,7)"), [4, 7]);
  assert.deepEqual(find("src/a.ts:9:const x = 1", "src/a.ts", "src/a.ts:9"), [9, undefined]);
  assert.deepEqual(find("C:\\w\\a.ts:9:const", "C:\\w\\a.ts", "C:\\w\\a.ts:9"), [9, undefined]);
  assert.deepEqual(find("(see C:\\w\\a.ts:5).", "C:\\w\\a.ts", "C:\\w\\a.ts:5"), [5, undefined]);
  assert.deepEqual(find('  File "my app/a.py", line 31, in <module>', "my app/a.py"), [31, undefined]);
});

test("finds Persian names, with spaces when they fill the line or are quoted", () => {
  find("گزارش ماهانه.pdf   ", "گزارش ماهانه.pdf");
  find("فایل «گزارش‌ها/یادداشت.txt»، ذخیره شد", "گزارش‌ها/یادداشت.txt");
  find("خطا در 'گزارش ماهانه.pdf' بود", "گزارش ماهانه.pdf");
  assert.deepEqual(find("خطا در یادداشت.md:7 است", "یادداشت.md", "یادداشت.md:7"), [7, undefined]);
});

test("skips web links, rulers and very long lines", () => {
  assert.deepEqual(findPaths("https://example.com/a.ts"), []);
  assert.deepEqual(findPaths("-------- ==="), []);
  assert.deepEqual(findPaths("   "), []);
  assert.deepEqual(findPaths("a ".repeat(3000)), []);
});

test("resolves names of existing files only", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "پوشه-"));
  try {
    mkdirSync(path.join(dir, "src"));
    const file = path.join(dir, "src", "یادداشت.txt");
    writeFileSync(file, "");
    assert.equal(resolveFile("src/یادداشت.txt", [tmpdir(), dir]), file);
    assert.equal(resolveFile("b/src/یادداشت.txt", [dir]), file);
    assert.equal(resolveFile(file, []), file);
    assert.equal(resolveFile("src", [dir]), undefined);
    assert.equal(resolveFile("gone.txt", [dir]), undefined);
    assert.equal(resolveFile("//server/share/a.txt", [dir]), undefined);
    assert.equal(resolveFile("\\\\server\\share\\a.txt", [dir]), undefined);
    if (process.platform === "win32") {
      assert.equal(resolveFile(file.replace(/^(\w):/, "/$1").replaceAll("\\", "/"), []), file);
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("reads the folder the shell reports", () => {
  const dir = path.join(tmpdir(), "پوشه");
  const url = pathToFileURL(dir).href;
  assert.equal(reportedFolder(url), dir);
  assert.equal(reportedFolder(url.replace("file://", `file://${hostname()}`)), dir);
  assert.equal(reportedFolder(url.replace("file://", "file://other-host")), undefined);
  assert.equal(reportedFolder(`"${dir}"`), dir);
  assert.equal(reportedFolder("\\\\server\\share"), undefined);
  assert.equal(reportedFolder("relative"), undefined);
});
