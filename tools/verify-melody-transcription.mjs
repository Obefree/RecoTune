import assert from 'node:assert/strict';
import { source } from './test-source.mjs';
const { transcribeFromPitchFrames, isVoicedFrame: isVoiced } = source('../src/utils/melodyTranscription.ts');
const { freqToMidi } = source('../src/utils/noteUtils.ts');
const { createPitchFrame } = source('../src/utils/pitchFrame.ts');
function frame(t, frequency, signal, yinConfidence = 0.05) {
  return createPitchFrame({ t, frequency, signal, yinConfidence });
}
const transcribe = frames => transcribeFromPitchFrames(frames).segments.map(s => s.midi);

/** Build N frames of a held pitch at constant loudness from t0. */
function held(t0, freq, n, rms = 0.5, step = 55) {
  return Array.from({ length: n }, (_, i) => frame(t0 + i * step, freq, rms));
}

// 1) Range — engine emits 70–1200 Hz; the gate must accept what the detector returns.
assert(isVoiced(frame(0, 1100, 0.4)), 'high note 1100 Hz must be voiced (range matches engine)');
assert(isVoiced(frame(0, 75, 0.4)), 'low note 75 Hz must be voiced (range matches engine)');
assert(!isVoiced(frame(0, 1300, 0.4)), '1300 Hz is above the engine range');
assert(!isVoiced(frame(0, 60, 0.4)), '60 Hz is below the engine range');

// 2) Repeated same-pitch note (A4) with an amplitude dip + re-attack → two notes.
const repeat = [
  ...held(0, 440, 3, 0.5),
  frame(165, 440, 0.22),          // release (dip)
  ...held(220, 440, 3, 0.55),     // re-attack
];
const repeatNotes = transcribe(repeat);
assert(repeatNotes.length === 2, `repeated A4 should split into 2 notes, got ${repeatNotes.length}`);
assert(repeatNotes.every(m => m === 69), 'both repeated notes should be A4 (midi 69)');

// 3) Held note (no dip) stays a single note — no phantom repeats.
const heldNotes = transcribe(held(0, 440, 7, 0.5));
assert(heldNotes.length === 1, `held A4 should be a single note, got ${heldNotes.length}`);

// 4) Fast melodic run C4 → E4 (short) → G4 — the middle short note survives.
const run = [
  ...held(0, 262, 3, 0.5),
  ...held(165, 330, 2, 0.5),
  ...held(275, 392, 3, 0.5),
];
const runNotes = transcribe(run);
assert(runNotes.length === 3, `C-E-G run should keep all 3 notes, got ${runNotes.length}`);

// 5) A 1-frame outlier is a glitch, not a note.
const glitch = [
  ...held(0, 262, 4, 0.5),
  frame(220, 740, 0.5),           // single wild F#5 frame
  ...held(275, 262, 4, 0.5),
];
const glitchNotes = transcribe(glitch);
assert(!glitchNotes.includes(Math.round(freqToMidi(740))), '1-frame outlier must not become a note');

// 6) Distinct short note between two same-pitch notes (A4 · C5 · A4) must survive —
//    a real different note must not be absorbed/merged into one.
const sandwich = [
  ...held(0, 440, 3, 0.5),        // A4
  ...held(165, 523, 2, 0.5),      // C5 (short, distinct)
  ...held(275, 440, 3, 0.5),      // A4
];
const sandwichNotes = transcribe(sandwich);
assert(
  sandwichNotes.includes(Math.round(freqToMidi(523))),
  `distinct short C5 between two A4 must survive, got ${JSON.stringify(sandwichNotes)}`,
);
assert(sandwichNotes.length === 3, `A4-C5-A4 should be 3 notes, got ${sandwichNotes.length}`);

// 7) Fast 8th-note scale C4 D4 E4 F4 (2 frames each) — all four survive.
const scale = [
  ...held(0, 262, 2, 0.5),
  ...held(110, 294, 2, 0.5),
  ...held(220, 330, 2, 0.5),
  ...held(330, 349, 2, 0.5),
];
const scaleNotes = transcribe(scale);
assert(scaleNotes.length === 4, `C-D-E-F 8ths should be 4 notes, got ${scaleNotes.length}`);

// 8) 2-frame passing note must survive 3-frame median (leap-preserving smooth).
const passing = [
  ...held(0, 262, 4, 0.5),
  ...held(220, 330, 2, 0.5),
  ...held(330, 392, 4, 0.5),
];
const passingNotes = transcribe(passing);
assert(passingNotes.length === 3, `C-E-G with 2-frame E must stay 3 notes, got ${passingNotes.length}`);
assert(
  passingNotes.includes(Math.round(freqToMidi(330))),
  `passing E4 must survive smoothing, got ${JSON.stringify(passingNotes)}`,
);

assert.deepEqual(glitchNotes, [60]);
const shortRest = [...held(0,440,4,0.5,22), ...held(88,null,3,0,22), ...held(154,440,4,0.5,22)];
assert.deepEqual(transcribeFromPitchFrames(shortRest).segments.map(n => [n.startMs,n.endMs]), [[0,88],[154,242]]);
assert.deepEqual(transcribe([...held(0,440,4,0.5,22),frame(88,null,0),...held(110,440,4,0.5,22)]),[69]);
const fast = [60,61,60,64,67,72,84].flatMap((m,i) => held(i*66,440*2**((m-69)/12),3,0.35,22));
assert.deepEqual(transcribe(fast),[60,61,60,64,67,72,84]);
assert.deepEqual(transcribeFromPitchFrames(fast).segments.map(n=>n.durationMs),Array(7).fill(66));
const long = [...held(0,220,2600,0.4,22), ...held(57200,330,4,0.4,22)];
assert.deepEqual(transcribe(long), [57,64]);
console.log('verify-melody-transcription: OK');
