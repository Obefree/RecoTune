/**
 * Smoke: contour PLAY uses sung start/end, does not stretch every note to 200 ms,
 * and BPM from 8th-note IOI folds to a beat tempo.
 * Run: node tools/verify-melody-playback.mjs
 */

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

import { source } from './test-source.mjs';
const { buildMelodyPlaybackNotesFromSegments } = source('../src/utils/melodyPlayback.ts');
const { foldIoIToBpm } = source('../src/utils/melodyAnalysis.ts');
const notesFromSegments = segments => buildMelodyPlaybackNotesFromSegments(segments).notes;

const eighths = [
  { startMs: 0, endMs: 90, midi: 60 },
  { startMs: 250, endMs: 340, midi: 62 },
  { startMs: 500, endMs: 590, midi: 64 },
  { startMs: 750, endMs: 970, midi: 65 },
];
const played = notesFromSegments(eighths);
assert(played.length === 4, '4 sung notes → 4 playback notes');
assert(played[0].durationMs <= 90, `short note must keep sung duration, got ${played[0].durationMs}`);
assert(played[1].startMs === 250, `onset 2 must stay at 250ms, got ${played[1].startMs}`);
assert(played[3].startMs === 750, `last onset must stay at 750ms, got ${played[3].startMs}`);
assert(
  played.every((n, i) => i === 0 || n.startMs >= played[i - 1].startMs + played[i - 1].durationMs - 1),
  'notes must not overlap the next onset',
);

assert(foldIoIToBpm(240) === 120, '8th-note IOI 250ms → 120 BPM not 240');
assert(foldIoIToBpm(120) === 120, 'quarter IOI 500ms stays 120');
assert(foldIoIToBpm(480) === 120, '16th IOI folds to beat BPM');

const fast = [0,50,100].map(startMs=>({midi:60,startMs,endMs:startMs+45}));
const snapped = buildMelodyPlaybackNotesFromSegments(fast, {quantizeRhythm:true,bpmApprox:120});
assert(snapped.notes.every((n,i)=>n.startMs===fast[i].startMs), 'no grid collisions');
console.log('verify-melody-playback: OK');
