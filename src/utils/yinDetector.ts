import { PITCH_FRAME_RING } from './pitchFrame';

export const MELODY_PROFILE = {
  minHz: PITCH_FRAME_RING.freqMin, maxHz: PITCH_FRAME_RING.freqMax,
  rmsGate: 0.005, maxYin: 0.26, frameMs: 22, fftSize: 2048,
} as const;

// Shared Web Audio implementation for live input and recorded clips.
export const YIN_DETECTOR_JS = `
  /** YIN CMNDF with octave-error guard: take the *smallest* lag whose CMNDF dips below a
   *  threshold anchored to the global minimum, then a local-minimum refine + parabolic interp.
   *  Global-min-only locked onto sub-harmonics (octave-down) → note flicker; first-dip-only
   *  chased noise. This combines both: noise-robust AND octave-stable. */
  var yin;
  function detectPitch(buf, sr) {
    var minP = Math.floor(sr / ENGINE.maxHz);
    var maxP = Math.floor(sr / ENGINE.minHz);
    var len  = Math.min(buf.length, 4096);
    if (minP < 2) minP = 2;
    if (len < maxP + 16) return null;

    var win = len - maxP;
    if (!yin || yin.length !== maxP) yin = new Float32Array(maxP);
    // Keep fine lag resolution but sample the difference at ~16 kHz.
    var stride = Math.max(1, Math.floor(sr / 16000));
    yin[0] = 1;
    var rs = 0;
    for (var tau = 1; tau < maxP; tau++) {
      var s = 0;
      for (var i = 0; i < win; i += stride) {
        var d = buf[i] - buf[i + tau];
        s += d * d;
      }
      rs += s;
      yin[tau] = s * tau / (rs || 1e-10);
    }

    var bestTau = minP;
    var bestY = yin[minP];
    for (var j = minP + 1; j < maxP; j++) {
      if (yin[j] < bestY) { bestY = yin[j]; bestTau = j; }
    }
    if (bestY > ENGINE.maxYin) return null;

    // Prefer the earliest (highest-freq) local minimum within tolerance of the deepest dip —
    // this is the true fundamental, not its octave-down sub-harmonic.
    var thresh = Math.min(ENGINE.maxYin, bestY + 0.08);
    var chosen = bestTau;
    for (var k = minP + 1; k < maxP - 1; k++) {
      if (yin[k] < thresh && yin[k] <= yin[k - 1] && yin[k] <= yin[k + 1]) {
        chosen = k;
        break;
      }
    }

    var bt = chosen;
    if (chosen > 0 && chosen < maxP - 1) {
      var s0 = yin[chosen - 1], s1 = yin[chosen], s2 = yin[chosen + 1];
      var dv = s0 - 2 * s1 + s2;
      if (Math.abs(dv) > 1e-10) bt = chosen + (s0 - s2) / (2 * dv);
    }
    var f = sr / bt;
    // A pure tone also has a minimum at twice its period. Only prefer
    // the lower octave when it actually explains more of the waveform.
    var twice = Math.round(bt * 2);
    if (twice < maxP - 1 && yin[twice] + 0.035 < yin[chosen] * 0.55) {
      chosen = twice;
      var left = yin[twice - 1], right = yin[twice + 1];
      var curve = left + right - 2 * yin[twice];
      f = sr / (twice + (curve > 0 ? Math.max(-0.5, Math.min(0.5, (left - right) / (2 * curve))) : 0));
    }
    if (f < ENGINE.minHz || f > ENGINE.maxHz) return null;
    return { freq: f, yin: yin[chosen] };
  }
`;
