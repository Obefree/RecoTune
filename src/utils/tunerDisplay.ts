import { freqToMidi, frequencyToNote } from './noteUtils';

const A4 = 440;
const A4_MIDI = 69;

export const TUNER_DISPLAY_UI_MS = 32; // Piano screen
export const NOTE_CONFIRM_FRAMES = 2;
const NOTE_SWITCH_OFFSET_CENTS = 58;
const SIGNAL_HOLD_MS = 110;

/**
 * 1€ filter (Casiez, Roussel, Vogel 2012) parameters, tuned in the semitone domain.
 * Low `minCutoff` → rock-steady reading while a string is held; `beta` lets the
 * cutoff open up on a genuine pitch change so the needle still tracks fast.
 */
/** Guitar-like steady tones track in ~70 ms. Voice vibrato is centered separately. */
export const EURO_MIN_CUTOFF = 2.4;
export const EURO_BETA = 0.5;
export const EURO_D_CUTOFF = 1.0;

/**
 * YIN CMNDF minimum gate (lower = more confident). Frames above this are treated as
 * unreliable: we hold the last reading instead of letting the needle chase noise.
 * Quiet-but-clean plucks still pass — rms gating lives in the WebView, not here.
 */
export const CONFIDENCE_MAX_YIN = 0.18;

export interface TunerDisplayFrame {
  name: string;
  octave: number;
  /** Rounded for ¢ text */
  cents: number;
  /** Fractional — feed TunerNeedle */
  displayCents: number;
  frequency: number;
  lockedMidi: number;
  /** Chart Y only — same 1€-smoothed pitch as the needle (single smoothing path) */
  chartDisplayMidi: number;
}

function midiToNameOctave(midi: number): { name: string; octave: number } {
  const info = frequencyToNote(A4 * 2 ** ((midi - A4_MIDI) / 12));
  return { name: info.name, octave: info.octave };
}

function alpha(cutoff: number, dtSec: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dtSec);
}

/**
 * Adaptive low-pass: heavy smoothing when the value is steady, light smoothing when
 * it moves quickly. One filter replaces the old rate-limiter + EMA + spring stack,
 * which was the root cause of the "crawls then jerks" needle.
 */
export class OneEuroFilter {
  private xPrev: number | null = null;
  private dxPrev = 0;

  constructor(
    private minCutoff = EURO_MIN_CUTOFF,
    private beta = EURO_BETA,
    private dCutoff = EURO_D_CUTOFF,
  ) {}

  reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
  }

  filter(x: number, dtSec: number): number {
    if (this.xPrev == null) {
      this.xPrev = x;
      this.dxPrev = 0;
      return x;
    }
    const dt = dtSec > 0 ? dtSec : 0.055;
    const dx = (x - this.xPrev) / dt;
    const edx = this.dxPrev + alpha(this.dCutoff, dt) * (dx - this.dxPrev);
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const xHat = this.xPrev + alpha(cutoff, dt) * (x - this.xPrev);
    this.xPrev = xHat;
    this.dxPrev = edx;
    return xHat;
  }
}

/**
 * Tuner-only display path: note hysteresis (stable note name) plus an adaptive 1€
 * filter on pitch (smooth, responsive needle without run-ahead). Confidence gating
 * holds the reading on noisy/uncertain frames.
 */
export class TunerPitchDisplay {
  private lockedMidi: number | null = null;
  private smoothMidi: number | null = null;
  private displayCents = 0;
  private hzDisplay: number | null = null;
  private candidateMidi: number | null = null;
  private candidateFrames = 0;
  private lastTs: number | null = null;
  private readonly euro = new OneEuroFilter();

  reset(): void {
    this.lockedMidi = null;
    this.smoothMidi = null;
    this.displayCents = 0;
    this.hzDisplay = null;
    this.candidateMidi = null;
    this.candidateFrames = 0;
    this.lastTs = null;
    this.euro.reset();
  }

  /** Keep a single dropout from making the needle disappear. */
  hasSignal(ts: number): boolean {
    if (this.lastTs != null && ts >= this.lastTs && ts - this.lastTs <= SIGNAL_HOLD_MS) return true;
    if (this.lastTs != null) this.reset();
    return false;
  }

  /**
   * @param rawHz   detector frequency (Hz)
   * @param yinConfidence CMNDF minimum (lower = better); undefined = trust frame
   */
  process(rawHz: number, ts = Date.now(), yinConfidence?: number): TunerDisplayFrame | null {
    const held = this.hasSignal(ts);
    if (!Number.isFinite(rawHz) || rawHz < 28 ||
        (yinConfidence != null && yinConfidence > CONFIDENCE_MAX_YIN)) {
      return held ? this.snapshot() : null;
    }
    const dtSec = this.lastTs == null ? 0.024 : Math.max(0.008, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    const midi = freqToMidi(rawHz);
    const nearest = Math.round(midi);
    if (this.lockedMidi == null) this.lockedMidi = nearest;
    const delta = Math.abs(midi - this.lockedMidi);
    if (delta * 100 >= NOTE_SWITCH_OFFSET_CENTS) {
      this.candidateFrames = this.candidateMidi === nearest ? this.candidateFrames + 1 : 1;
      this.candidateMidi = nearest;
      // Suppress isolated jumps without permanently folding real octave changes.
      const octave = (nearest - this.lockedMidi) % 12 === 0;
      if (this.candidateFrames < (octave ? 5 : NOTE_CONFIRM_FRAMES)) return this.snapshot();
      this.lockedMidi = nearest;
      this.euro.reset();
    }
    this.candidateMidi = null;
    this.candidateFrames = 0;
    this.smoothMidi = this.euro.filter(midi, dtSec);
    this.displayCents = Math.max(-50, Math.min(50, (this.smoothMidi - this.lockedMidi) * 100));
    this.hzDisplay = A4 * 2 ** ((this.smoothMidi - A4_MIDI) / 12);
    return this.snapshot();
  }

  private snapshot(): TunerDisplayFrame {
    const locked = this.lockedMidi!;
    const { name, octave } = midiToNameOctave(locked);
    const hz = this.hzDisplay ?? A4 * 2 ** ((locked - A4_MIDI) / 12);
    return {
      name,
      octave,
      cents: Math.round(this.displayCents),
      displayCents: this.displayCents,
      frequency: Math.round(hz * 10) / 10,
      lockedMidi: locked,
      chartDisplayMidi: locked + this.displayCents / 100,
    };
  }
}
