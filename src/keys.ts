/**
 * Whether a key event is for the given Latin letter. Persian, Arabic and Hebrew
 * layouts type another letter there, so for those the key's position decides.
 * Latin layouts such as Dvorak keep their own letter positions.
 */
export function isLetter(e: { key: string; code: string }, letter: string): boolean {
  if (/^[\x20-\x7e]$/.test(e.key)) return e.key.toLowerCase() === letter;
  return e.code === `Key${letter.toUpperCase()}`;
}
