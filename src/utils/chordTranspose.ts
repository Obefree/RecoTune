import { normalizePowerChord, CHORD_BRACKET_GLOBAL_RE } from './chordToken';
import { NOTE_NAMES } from './noteUtils';
import { parseChordRoot } from './melodyChords';

/** Transpose one chord symbol by semitones (supports slash bass, e.g. F/A). */
export function transposeChordSymbol(symbol: string, semitones: number): string {
  if (!semitones) return symbol;
  const raw = symbol.trim();
  if (!raw) return symbol;

  const slash = raw.indexOf('/');
  if (slash >= 0 && !/^\d/.test(raw.slice(slash + 1).trim())) {
    const head = transposeChordSymbol(raw.slice(0, slash), semitones);
    const bass = transposeChordSymbol(raw.slice(slash + 1), semitones);
    return `${head}/${bass}`;
  }

  const parsed = parseChordRoot(raw);
  if (!parsed) return symbol;
  const nextRoot = NOTE_NAMES[((parsed.rootIdx + semitones) % 12 + 12) % 12];
  return `${nextRoot}${parsed.suffix}`;
}

/** Transpose inline [Chord] markers in ChordPro / practice text. */
export function transposeChordProText(text: string, semitones: number): string {
  if (!semitones || !text) return text;
  return text.replace(CHORD_BRACKET_GLOBAL_RE, (full, chord) => {
    const inner = normalizePowerChord(String(chord).trim()).replace(/^([a-h])|\/([a-h])$/, match => match.toUpperCase());
    if (!/^[A-H]/i.test(inner)) return full;
    return `[${transposeChordSymbol(inner, semitones)}]`;
  });
}

/** Space-separated progression line (header chips). */
export function transposeChordProgression(text: string, semitones: number): string {
  if (!semitones || !text?.trim()) return text;
  return text
    .trim()
    .split(/([\s,|/]+)/)
    .map(part => {
      if (!part.trim() || /^[\s,|/]+$/.test(part)) return part;
      if (/^[A-H]/i.test(normalizePowerChord(part.trim()))) return transposeChordSymbol(part.trim(), semitones);
      return part;
    })
    .join('');
}

export function formatTransposeLabel(semitones: number): string {
  if (!semitones) return '0';
  return semitones > 0 ? `+${semitones}` : String(semitones);
}
