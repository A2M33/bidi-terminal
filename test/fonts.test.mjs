import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const { outputFiles } = await build({ entryPoints: ["src/fonts.ts", "src/protocol.ts", "src/keys.ts"], bundle: false, format: "esm", write: false, outdir: "out" });
const load = async (name) => import("data:text/javascript;base64," + Buffer.from(outputFiles.find((f) => f.path.includes(name)).text).toString("base64"));
const { splitFamilies, withRtlFallback } = await load("fonts");
const { clampSize, webLink } = await load("protocol");

test("splits font lists on top-level commas only", () => {
  assert.deepEqual(splitFamilies("Consolas, 'Courier New', monospace"), ["Consolas", "'Courier New'", "monospace"]);
  assert.deepEqual(splitFamilies('"A, B", C'), ['"A, B"', "C"]);
});

test("puts the RTL font right after the first font", () => {
  assert.equal(withRtlFallback("Consolas, 'Courier New', monospace", ["Tahoma"]), "Consolas, Tahoma, 'Courier New', monospace");
  assert.equal(withRtlFallback("monospace", ["Noto Sans Arabic"]), "monospace, 'Noto Sans Arabic'");
});

test("leaves the list alone when it already names the font", () => {
  assert.equal(withRtlFallback("Vazir Code, 'tahoma'", ["Tahoma"]), "Vazir Code, 'tahoma'");
  assert.equal(withRtlFallback("Consolas", []), "Consolas");
});

test("clamps terminal sizes", () => {
  assert.deepEqual(clampSize(120.7, 30), { cols: 120, rows: 30 });
  assert.deepEqual(clampSize(0, NaN), { cols: 80, rows: 24 });
  assert.deepEqual(clampSize(5000, 2), { cols: 1000, rows: 2 });
});

test("finds shortcut letters on other keyboard layouts", async () => {
  const { isLetter } = await load("keys");
  assert.ok(isLetter({ key: "F", code: "KeyF" }, "f"));
  assert.ok(isLetter({ key: "ب", code: "KeyF" }, "f")); // Persian
  assert.ok(isLetter({ key: "ز", code: "KeyC" }, "c"));
  assert.ok(!isLetter({ key: "j", code: "KeyC" }, "c")); // Dvorak: that key types j
  assert.ok(isLetter({ key: "c", code: "KeyI" }, "c")); // and c is here
});

test("pastes with Ctrl+V on Windows, except at a PowerShell prompt", async () => {
  const { isPaste } = await load("keys");
  const key = (more) => ({ key: "v", code: "KeyV", ctrlKey: true, shiftKey: false, altKey: false, metaKey: false, ...more });
  const on = (more) => ({ windows: true, mac: false, bracketedPaste: false, powerShell: false, ...more });
  assert.ok(isPaste(key(), on()));
  assert.ok(isPaste(key({ key: "ر" }), on())); // Persian layout
  assert.ok(!isPaste(key(), on({ powerShell: true })));
  assert.ok(isPaste(key(), on({ powerShell: true, bracketedPaste: true }))); // Claude Code inside PowerShell
  assert.ok(!isPaste(key(), on({ windows: false, bracketedPaste: true })));
  assert.ok(isPaste(key({ key: "V", shiftKey: true }), on({ windows: false })));
  assert.ok(!isPaste(key({ ctrlKey: false }), on()));
});

test("sends a line feed for Shift+Enter to programs with their own editor", async () => {
  const { shiftEnter } = await load("keys");
  const enter = { key: "Enter", code: "Enter", ctrlKey: false, shiftKey: true, altKey: false, metaKey: false };
  assert.equal(shiftEnter(enter, true), "\n");
  assert.equal(shiftEnter(enter, false), undefined);
  assert.equal(shiftEnter({ ...enter, shiftKey: false }, true), undefined);
});

test("opens web links only", () => {
  assert.equal(webLink("https://example.com/a?b=1"), "https://example.com/a?b=1");
  assert.equal(webLink("http://localhost:3000"), "http://localhost:3000/");
  for (const uri of ["file:///C:/Windows/System32/calc.exe", "command:workbench.action.quit", "vscode://x/y", "javascript:alert(1)", "not a link", ""]) assert.equal(webLink(uri), undefined);
});

test("builds a scaled alias font face", async () => {
  const { rtlFontFace } = await load("fonts");
  assert.equal(
    rtlFontFace(["Geeza Pro", 'Bad"Name'], 90),
    '@font-face { font-family: "BiDi RTL"; src: local("Geeza Pro"), local("BadName"); size-adjust: 90%; unicode-range: U+0590-08FF, U+FB1D-FEFF; }'
  );
});
