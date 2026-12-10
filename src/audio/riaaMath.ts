/**
 * Exact 1954 RIAA Standard Transfer Function Calculations
 * Time constants:
 *   tau1 = 3180 us (pole at ~50.05 Hz)
 *   tau2 = 318 us  (zero at ~500.5 Hz)
 *   tau3 = 75 us   (pole at ~2122.1 Hz)
 */
export const TAU1 = 3180e-6;
export const TAU2 = 318e-6;
export const TAU3 = 75e-6;

export const F1_HZ = 1 / (2 * Math.PI * TAU1); // ~50.05 Hz
export const F2_HZ = 1 / (2 * Math.PI * TAU2); // ~500.5 Hz
export const F3_HZ = 1 / (2 * Math.PI * TAU3); // ~2122.1 Hz

function rawDeEmphasisGain(freqHz: number): number {
  const w = 2 * Math.PI * freqHz;
  const num = Math.hypot(1, w * TAU2);
  const den = Math.hypot(1, w * TAU1) * Math.hypot(1, w * TAU3);
  return num / den;
}

const REF_1KHZ_GAIN = rawDeEmphasisGain(1000);

/**
 * Playback de-emphasis magnitude in dB, normalized to 0 dB at 1 kHz.
 */
export function getRiaaDeEmphasisDb(freqHz: number): number {
  const linear = rawDeEmphasisGain(freqHz) / REF_1KHZ_GAIN;
  return 20 * Math.log10(linear);
}

/**
 * Recording pre-emphasis magnitude in dB, normalized to 0 dB at 1 kHz.
 */
export function getRiaaPreEmphasisDb(freqHz: number): number {
  return -getRiaaDeEmphasisDb(freqHz);
}

/**
 * Relative stylus displacement (in dB, normalized at 1 kHz) for a flat constant-velocity signal
 * WITHOUT RIAA vs WITH RIAA pre-emphasis.
 */
export function getGrooveDisplacementDb(freqHz: number, withRiaa: boolean): number {
  // For constant velocity V, displacement x = V / (2*pi*f) => 1/f (-6 dB/octave)
  const rawDisplacementDb = 20 * Math.log10(1000 / Math.max(freqHz, 15));
  if (!withRiaa) {
    return rawDisplacementDb;
  }
  return rawDisplacementDb + getRiaaPreEmphasisDb(freqHz);
}

/**
 * Compute exact bilinear-transformed IIR filter coefficients (normalized at 1 kHz)
 * for Web Audio API createIIRFilter(feedforward, feedback).
 *
 * Returns { feedforward: number[], feedback: number[] } of 2nd-order IIR.
 */
export function computeRiaaIirCoefficients(
  sampleRate: number,
  mode: 'de-emphasis' | 'pre-emphasis',
): { feedforward: number[]; feedback: number[] } {
  // Pre-warp around 1 kHz so 1 kHz alignment and corner frequencies stay accurate
  const fRef = 1000;
  const wRef = 2 * Math.PI * fRef;
  const K = wRef / Math.tan((Math.PI * fRef) / sampleRate);

  // High-frequency pole for causal pre-emphasis (35 kHz, bilinear-stable at 44.1/48 kHz)
  const tau4 = 1 / (2 * Math.PI * 35000);

  let n0: number, n1: number, n2: number;
  let d0: number, d1: number, d2: number;

  if (mode === 'de-emphasis') {
    // H(s) = (1 + tau2*s) / (1 + (tau1 + tau3)*s + tau1*tau3*s^2)
    n0 = 1;
    n1 = TAU2;
    n2 = 0;

    d0 = 1;
    d1 = TAU1 + TAU3;
    d2 = TAU1 * TAU3;
  } else {
    // H(s) = (1 + (tau1 + tau3)*s + tau1*tau3*s^2) / (1 + (tau2 + tau4)*s + tau2*tau4*s^2)
    n0 = 1;
    n1 = TAU1 + TAU3;
    n2 = TAU1 * TAU3;

    d0 = 1;
    d1 = TAU2 + tau4;
    d2 = TAU2 * tau4;
  }

  // Substitute s = K * (1 - z^-1) / (1 + z^-1)
  // Multiply numerator and denominator by (1 + z^-1)^2
  // (1 + z^-1)^2 = 1 + 2 z^-1 + z^-2
  // (1 - z^-1)(1 + z^-1) = 1 - z^-2
  // (1 - z^-1)^2 = 1 - 2 z^-1 + z^-2
  const b0 = n0 + n1 * K + n2 * K * K;
  const b1 = 2 * n0 - 2 * n2 * K * K;
  const b2 = n0 - n1 * K + n2 * K * K;

  const a0 = d0 + d1 * K + d2 * K * K;
  const a1 = 2 * d0 - 2 * d2 * K * K;
  const a2 = d0 - d1 * K + d2 * K * K;

  // Normalize feedback so a0 = 1
  let ff = [b0 / a0, b1 / a0, b2 / a0];
  const fb = [1, a1 / a0, a2 / a0];

  // Normalize magnitude to exact 0 dB at 1 kHz
  const omega = (2 * Math.PI * 1000) / sampleRate;
  const cos1 = Math.cos(omega);
  const sin1 = Math.sin(omega);
  const cos2 = Math.cos(2 * omega);
  const sin2 = Math.sin(2 * omega);

  const numRe = ff[0] + ff[1] * cos1 + ff[2] * cos2;
  const numIm = -(ff[1] * sin1 + ff[2] * sin2);
  const denRe = fb[0] + fb[1] * cos1 + fb[2] * cos2;
  const denIm = -(fb[1] * sin1 + fb[2] * sin2);

  const magAt1k = Math.hypot(numRe, numIm) / Math.hypot(denRe, denIm);
  if (magAt1k > 0) {
    ff = ff.map((v) => v / magAt1k);
  }

  return { feedforward: ff, feedback: fb };
}
