#!/usr/bin/env node
import assert from 'node:assert/strict';

import { source } from './test-source.mjs';
const { transposeChordSymbol, transposeChordProText } = source('../src/utils/chordTranspose.ts');
const { chordSymbolToMidiNotes, matchesPracticeChord } = source('../src/utils/melodyChords.ts');
assert.deepEqual(chordSymbolToMidiNotes('B♭m'), [58,61,65]);
assert.deepEqual(chordSymbolToMidiNotes('Hm7'), [59,62,66,69]);
assert.equal(matchesPracticeChord('A', 'Am'), false);
assert.equal(matchesPracticeChord('A', 'A#'), false);
assert.equal(matchesPracticeChord('Am7', 'Am/E'), true);
assert.equal(matchesPracticeChord('A#m', 'Bbm'), true);

assert.equal(transposeChordSymbol('Am', 2), 'Bm');
assert.equal(transposeChordSymbol('F/A', 1), 'F#/A#');
assert.equal(transposeChordProText('[Am]Hello [F]world', 2), '[Bm]Hello [G]world');
// German/Russian H = B natural → transposes into English names.
assert.equal(transposeChordSymbol('H', 1), 'C');
assert.equal(transposeChordSymbol('Hm', -2), 'Am');
assert.equal(transposeChordProText('[Hm]Много [D]дней', 2), '[C#m]Много [E]дней');
const { extractChordSequence, findNextBracketChord } = source('../src/utils/chordProgression.ts');
const { resolveChordShape } = source('../src/data/chordShapeResolve.ts');
assert.deepEqual(extractChordSequence('A em D5 A'), ['A', 'Em', 'D5', 'A']);
assert.deepEqual(extractChordSequence('[A]I am a [em]singer'), ['A', 'Em']);
assert.deepEqual(extractChordSequence('I am a singer'), []);
assert.equal(findNextBracketChord('[em]text').chord, 'Em');
assert.equal(transposeChordProText('[Chorus] [em] [A]', 2), '[Chorus] [F#m] [B]');
for (const [i, root] of 'C C# D Eb E F F# G Ab A Bb B'.split(' ').entries()) {
  const shape = resolveChordShape('guitar6', root + '5').shape;
  const pitches = shape.frets.map((f, j) => f < 0 ? null : ([40,45,50,55,59,64][j] + f) % 12).filter(n => n !== null);
  assert.deepEqual(pitches, [i, (i + 7) % 12, i]);
}
console.log('verify-chord-transpose: ok');
