import { Animated } from 'react-native';

/**
 * Live loudness + spectrum from the player's real audio samples.
 * Fed by expo-audio's audio sampling (an MTAudioProcessingTap on iOS).
 * If sampling isn't available, `live` stays false and visuals fall back to idle motion.
 */

export const BANDS = 16;

type Listener = () => void;

const listeners = new Set<Listener>();
const bands = new Array<number>(BANDS).fill(0);
let level = 0;
let live = false;
let lastSampleAt = 0;

/** 0..1, smoothed. Drive transforms with this (no React re-render needed). */
export const levelAnim = new Animated.Value(0);

export const levels = {
  get level() {
    return level;
  },
  get bands(): readonly number[] {
    return bands;
  },
  /** True while real samples are arriving */
  get live() {
    return live && Date.now() - lastSampleAt < 1500;
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  reset() {
    level = 0;
    bands.fill(0);
    levelAnim.setValue(0);
    listeners.forEach((l) => l());
  },
  push(channels: { frames: number[] }[]) {
    const a = channels[0]?.frames;
    if (!a || a.length < 64) return;
    const b = channels[1]?.frames;
    const n = Math.min(1024, 1 << Math.floor(Math.log2(a.length)));

    // Mono mix + RMS
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const v = b ? (a[i] + b[i]) / 2 : a[i];
      sum += v * v;
      re[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))); // Hann window
    }
    const rms = Math.sqrt(sum / n);
    const target = Math.min(1, Math.sqrt(rms) * 1.5);
    level = target > level ? level + (target - level) * 0.6 : level + (target - level) * 0.18;

    fft(re, im);

    // Log-spaced bands from ~40 Hz to ~16 kHz (assuming 44.1/48 kHz)
    const half = n / 2;
    for (let k = 0; k < BANDS; k++) {
      const lo = Math.max(1, Math.floor(Math.pow(half, k / BANDS) * 0.9));
      const hi = Math.max(lo + 1, Math.floor(Math.pow(half, (k + 1) / BANDS)));
      let peak = 0;
      for (let i = lo; i < Math.min(hi, half); i++) {
        const m = Math.hypot(re[i], im[i]);
        if (m > peak) peak = m;
      }
      const db = 20 * Math.log10((peak * 2) / n + 1e-9);
      const v = Math.min(1, Math.max(0, (db + 72) / 60));
      bands[k] = v > bands[k] ? bands[k] + (v - bands[k]) * 0.65 : bands[k] + (v - bands[k]) * 0.2;
    }

    live = true;
    lastSampleAt = Date.now();
    levelAnim.setValue(level);
    listeners.forEach((l) => l());
  },
};

// In-place iterative radix-2 FFT
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ar = re[i + j];
        const ai = im[i + j];
        const br = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci;
        const bi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j] = ar + br;
        im[i + j] = ai + bi;
        re[i + j + len / 2] = ar - br;
        im[i + j + len / 2] = ai - bi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}
