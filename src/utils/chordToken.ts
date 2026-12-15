/**
 * Shared chord-token grammar for pesni.ru / AmDm / ChordPro.
 * H = German/Russian B. Keep tools/lib/chordNormalize.mjs in sync.
 */
export const CHORD_ROOT = '(?:[A-H]|С(?=[#b♯♭]?[5⁵]))(?:#|b|♯|♭)?';
/** Repeatable pieces: A7sus4, Dmadd9, Em11, D6sus2 — not a single suffix. */
export const CHORD_PIECE =
  '(?:maj7|maj9|maj|min|dim7|dim|aug|sus4|sus2|sus|add\\d+|m7b5|m7-5|m11|m13|m7|m9|m6|m(?!aj)|6\\/9|7\\+|7-|9\\+|11|13|7|9|6|2|4|5|⁵|°|Ø|\\+)';
/** pesni.ru: Hm7/5- (= m7b5), 7/5+, +5, b5 */
export const CHORD_ALTER = '(?:\\/(?:5[-+−]|9|11)|[-+−]5|b5|#5)?';
export const CHORD_BASS = `(?:\\/${CHORD_ROOT})?`;
/** AmDm fret: Dm(V), C(VII) */
export const CHORD_FRET = '(?:\\(\\s*(?:[IVXivx]+|\\d{1,2})\\s*\\))?';
export const CHORD_TOKEN = `${CHORD_ROOT}${CHORD_PIECE}*${CHORD_ALTER}${CHORD_BASS}${CHORD_FRET}`;

export const CHORD_TOKEN_RE = new RegExp(`^${CHORD_TOKEN}$`, 'i');
export const CHORD_MARKER_RE = new RegExp(`\\[${CHORD_TOKEN}\\]`, 'i');
export const CHORD_BRACKET_GLOBAL_RE = new RegExp(`\\[(${CHORD_TOKEN})\\]`, 'gi');

export function normalizePowerChord(token: string): string {
  return token.replace(/^([A-HС])([#b♯♭]?)[5⁵](?=$|[(/])/i, (_, root: string, accidental: string) =>
    (root.toUpperCase() === 'С' ? 'C' : root.toUpperCase()) + accidental + '5');
}

const KEEP_IN_CORE = /[A-Za-zСс⁵0-9[\]#♯♭/+−-]/;

export function splitChordPunctuation(token: string): {
  lead: string;
  core: string;
  trail: string;
} {
  let start = 0;
  while (start < token.length && !KEEP_IN_CORE.test(token[start])) start += 1;
  let end = token.length;
  while (end > start && !KEEP_IN_CORE.test(token[end - 1])) end -= 1;
  return {
    lead: token.slice(0, start),
    core: token.slice(start, end),
    trail: token.slice(end),
  };
}

export function isAlterationBass(bass: string): boolean {
  return /^(?:5[-+−]|9|11)$/.test(bass.trim());
}

export function normalizeChordSymbol(raw: string): string {
  let s = normalizePowerChord(raw.trim())
    .replace(/\(\s*(?:[ivx]+|\d{1,2})\s*\)$/i, '')
    .replace(/^[a-h]/, root => root.toUpperCase())
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/\u2212/g, '-')
    .replace(/°/g, 'dim')
    .replace(/ø/gi, 'm7b5')
    .replace(/m7\/5-/gi, 'm7b5')
    .replace(/7\/5-/gi, '7b5')
    .replace(/m7\/5\+/gi, 'm7#5')
    .replace(/7\/5\+/gi, '7#5')
    .replace(/\s+/g, '');
  if (/^H/i.test(s)) s = `B${s.slice(1)}`;
  return s;
}
