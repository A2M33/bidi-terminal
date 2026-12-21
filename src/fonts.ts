/**
 * Fonts with Persian/Arabic/Hebrew glyphs that fit a monospace cell. Without
 * one, the browser falls back along the user's font list; on Windows the
 * default terminal list ends in Courier New, whose Arabic letters are wider
 * than a Consolas cell, and the WebGL renderer then clips the start of each word.
 */
export const RTL_FONTS: Record<string, string[]> = {
  win32: ["Tahoma"],
  darwin: ["Geeza Pro", "Arial Hebrew"],
  linux: ["Noto Sans Arabic", "Noto Sans Hebrew", "DejaVu Sans"],
};

/** Name of the CSS font alias that draws RTL letters. */
export const RTL_ALIAS = "BiDi RTL";

/**
 * A font face that maps RTL scripts to the first installed font of the list,
 * scaled so its letters fit the terminal's cells (Tahoma's Persian letters are
 * a little wider than a Consolas cell at 100%).
 */
export function rtlFontFace(fonts: string[], scalePercent: number): string {
  const src = fonts.map((f) => `local("${f.replace(/["\\]/g, "")}")`).join(", ");
  return `@font-face { font-family: "${RTL_ALIAS}"; src: ${src}; size-adjust: ${scalePercent}%; unicode-range: U+0590-08FF, U+FB1D-FEFF; }`;
}

/** Splits a CSS font-family list on top-level commas. */
export function splitFamilies(list: string): string[] {
  const out: string[] = [];
  let current = "";
  let quote = "";
  for (const ch of list) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = "";
    } else if (ch === "'" || ch === '"') {
      current += ch;
      quote = ch;
    } else if (ch === ",") {
      out.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) out.push(current.trim());
  return out.filter(Boolean);
}

const unquote = (name: string) => name.replace(/^['"]|['"]$/g, "").toLowerCase();
const quote = (name: string) => (/^[\w-]+$/.test(name) ? name : `'${name}'`);

/** Puts the RTL fonts right after the first font of the list, unless the list already names them. */
export function withRtlFallback(family: string, rtlFonts: string[]): string {
  const families = splitFamilies(family);
  const present = new Set(families.map(unquote));
  const missing = rtlFonts.filter((f) => !present.has(f.toLowerCase())).map(quote);
  if (missing.length === 0) return families.join(", ");
  return [...families.slice(0, 1), ...missing, ...families.slice(1)].join(", ");
}
