/**
 * Smoke: tuner display — 1€ smoothing (stable hold + fast track, no run-ahead),
 * note hysteresis, confidence gate, octave-glitch rejection.
 * Run: node tools/verify-tuner-display.mjs
 */

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

import { source } from './test-source.mjs';
const { OneEuroFilter, TunerPitchDisplay, NOTE_CONFIRM_FRAMES } = source('../src/utils/tunerDisplay.ts');

// 1€ low-pass never overshoots a monotonic ramp (no run-ahead).
{
  const euro = new OneEuroFilter();
  let prev = euro.filter(0, 0.055);
  let maxLead = 0;
  for (let i = 1; i <= 20; i++) {
    const x = i * 0.05; // rising target in semitones
    const y = euro.filter(x, 0.055);
    if (y - x > maxLead) maxLead = y - x;
    assert(y >= prev - 1e-9, 'monotonic input → monotonic output');
    prev = y;
  }
  assert(maxLead < 1e-6, `1€ never runs ahead of ramp (maxLead=${maxLead})`);
}

const d = new TunerPitchDisplay();
let t = 0;
const a4 = 440;
let r = d.process(a4, (t += 55));
assert(r.lockedMidi === 69, 'locks A4');

// Steady tone → needle settles near 0 and stays stable (low jitter).
for (let i = 0; i < 30; i++) d.process(a4, (t += 55));
assert(Math.abs(d.displayCents) < 2, `steady A4 sits at center (${d.displayCents})`);
let jitter = 0;
let last = d.displayCents;
for (let i = 0; i < 20; i++) {
  d.process(a4 * (1 + (i % 2 ? 0.0008 : -0.0008)), (t += 55)); // tiny mic noise ±1.4¢
  jitter = Math.max(jitter, Math.abs(d.displayCents - last));
  last = d.displayCents;
}
assert(jitter < 3, `held note has low needle jitter under mic noise (${jitter.toFixed(2)}¢)`);

// Brief sharp bend keeps the note until sustained.
d.reset();
t = 0;
d.process(a4, (t += 55));
for (let i = 0; i < 3; i++) d.process(a4 * 1.02, (t += 55));
assert(d.lockedMidi === 69, 'brief sharp bend keeps A until confirmed');

// Sustained new pitch switches the note.
const b4 = 493.88;
for (let i = 0; i < NOTE_CONFIRM_FRAMES + 6; i++) d.process(b4, (t += 55));
assert(d.lockedMidi === 71, 'switches to B after sustained new pitch');

// Real pitch change is tracked within a few hundred ms (responsive).
d.reset();
t = 0;
for (let i = 0; i < 5; i++) d.process(a4, (t += 55)); // settle on A4
const sharpTarget = a4 * 2 ** (0.25 / 12); // +25¢
for (let i = 0; i < 6; i++) d.process(sharpTarget, (t += 55)); // ~330 ms
assert(d.displayCents > 18, `needle reaches a real +25¢ change within ~330ms (${d.displayCents.toFixed(1)})`);

// Octave glitch barely moves the needle.
d.reset();
t = 0;
d.process(a4, (t += 55));
for (let i = 0; i < 4; i++) d.process(a4, (t += 55));
const before = d.displayCents;
d.process(880, (t += 55));
assert(Math.abs(d.displayCents - before) < 6, 'octave glitch frame held, needle barely moves');

// Low-confidence frames are ignored (held), not chased.
d.reset();
t = 0;
for (let i = 0; i < 5; i++) d.process(a4, (t += 55));
const heldCents = d.displayCents;
const out = d.process(a4 * 1.05, (t += 55), 0.5); // junk frame, low confidence
assert(out && Math.abs(out.displayCents - heldCents) < 0.001, 'low-confidence frame holds reading');

// A real octave must not remain folded forever.
d.reset();
d.process(440, 0);
for (let i = 1; i < 5; i++) assert(d.process(880, i*24).lockedMidi === 69, 'brief octave held');
assert(d.process(880, 120).lockedMidi === 81, 'persistent octave accepted');
assert(d.hasSignal(168) && !d.hasSignal(240), 'short gap held, silence clears');
d.process(440, 264);
assert(d.process(523.25, 288).lockedMidi === 69, 'first jump held');
const changed = d.process(523.25, 312);
assert(changed.lockedMidi === 72 && Math.abs(changed.cents) <= 1, 'clean change in two frames');
assert(Math.abs(changed.frequency - 523.25) < 0.1, 'Hz tracks the same note');

// A real neighbour change (not an octave) is NOT folded — it still tracks.
d.reset();
t = 0;
for (let i = 0; i < 6; i++) d.process(a4, (t += 55));
for (let i = 0; i < NOTE_CONFIRM_FRAMES + 8; i++) d.process(a4 * 2 ** (5 / 12), (t += 55)); // up a fourth (D5)
assert(d.lockedMidi === 74, `non-octave change still tracked (got ${d.lockedMidi})`);

// Pointer moves independently of detector cadence, with no overshoot or catch-up jumps.
const { stepNeedle } = source('../src/utils/needleMotion.ts');
for (const fps of [30, 60, 90, 120]) {
  const ms = 1000 / fps;
  let p = 0;
  for (let i = 0; i < fps; i++) p = stepNeedle(p, i % 2 ? 0.5 : -0.5, ms);
  assert(p === 0, 'sub-cent tremor is suppressed');
  for (let i = 0; i < Math.ceil(0.35 * fps); i++) {
    const next = stepNeedle(p, 25, ms);
    assert(next >= p && next <= 25 && next - p <= 0.20 * ms + 1e-6, 'bounded smooth movement');
    p = next;
  }
  assert(p > 23, 'settles within 2 cents at ' + fps + ' fps');
  for (let i = 0; i < fps; i++) p = stepNeedle(p, 0, ms);
  assert(p === 0, 'centre aligns exactly');
}
assert(stepNeedle(0, -50, 500) >= -6.4, 'stale frame never jumps across the dial');

console.log('verify-tuner-display: OK');
