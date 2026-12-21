import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const { outputFiles } = await build({ entryPoints: ["src/fonts.ts", "src/protocol.ts"], bundle: false, format: "esm", write: false, outdir: "out" });
const load = async (name) => import("data:text/javascript;base64," + Buffer.from(outputFiles.find((f) => f.path.includes(name)).text).toString("base64"));
const { splitFamilies, withRtlFallback } = await load("fonts");
const { clampSize } = await load("protocol");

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

test("builds a scaled alias font face", async () => {
  const { rtlFontFace } = await load("fonts");
  assert.equal(
    rtlFontFace(["Geeza Pro", 'Bad"Name'], 90),
    '@font-face { font-family: "BiDi RTL"; src: local("Geeza Pro"), local("BadName"); size-adjust: 90%; unicode-range: U+0590-08FF, U+FB1D-FEFF; }'
  );
});
