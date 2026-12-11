/**
 * Audio Terrain: spectrum maths. Pure functions and small classes only, no DOM and no
 * Web Audio, so every rule here is covered by node:test.
 */

export const FMIN = 32;
export const FMAX = 16000;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Frequencies (Hz) at the n+1 boundaries of n logarithmically spaced bins. */
export function logBinEdges(n: number, fmin = FMIN, fmax = FMAX): Float64Array {
  const edges = new Float64Array(n + 1);
  const r = Math.log(fmax / fmin);
  for (let i = 0; i <= n; i++) edges[i] = fmin * Math.exp((r * i) / n);
  return edges;
}

/**
 * Collapses linear FFT magnitudes (bytes 0..255 or floats 0..1) into n log-spaced bins in 0..1.
 * Bins narrower than one FFT bin interpolate between neighbours, so the low end never steps.
 * Wider bins blend the mean with the peak, which keeps the highs lively without going noisy.
 * `tilt` lifts the highs (in 0..1 of a +dB slope per octave) because music falls off with frequency.
 */
export function logBin(
  fft: ArrayLike<number>,
  sampleRate: number,
  n: number,
  out: Float32Array,
  opts: { fmin?: number; fmax?: number; tilt?: number; scale?: number } = {},
): Float32Array {
  const { fmin = FMIN, fmax = FMAX, tilt = 0.55, scale = 1 / 255 } = opts;
  const bins = fft.length;
  if (bins < 2 || !(sampleRate > 0)) {
    out.fill(0, 0, n);
    return out;
  }
  const hzPerBin = sampleRate / 2 / bins;
  const edges = logBinEdges(n, fmin, Math.min(fmax, sampleRate / 2 - hzPerBin));
  const at = (pos: number) => {
    // Linear interpolation on the fractional FFT index.
    const p = clamp(pos, 0, bins - 1);
    const i = Math.floor(p);
    const f = p - i;
    const a = fft[i] ?? 0;
    const b = fft[Math.min(i + 1, bins - 1)] ?? 0;
    return (a + (b - a) * f) * scale;
  };
  for (let i = 0; i < n; i++) {
    const lo = edges[i] / hzPerBin;
    const hi = edges[i + 1] / hzPerBin;
    let v: number;
    if (hi - lo <= 1) {
      v = at((lo + hi) / 2);
    } else {
      let sum = 0;
      let peak = 0;
      let count = 0;
      const start = Math.max(0, Math.floor(lo));
      const end = Math.min(bins - 1, Math.ceil(hi));
      for (let k = start; k <= end; k++) {
        const x = (fft[k] ?? 0) * scale;
        sum += x;
        if (x > peak) peak = x;
        count++;
      }
      v = count ? lerp(sum / count, peak, 0.45) : 0;
    }
    const octaves = Math.log2(((edges[i] + edges[i + 1]) / 2) / fmin);
    const gain = 1 + tilt * octaves * 0.22;
    out[i] = clamp(v * gain, 0, 1);
  }
  return out;
}

/** Attack/release smoothing per bin. Attack is fast so beats land; release is slow so peaks fall like terrain. */
export class Smoother {
  readonly values: Float32Array;
  readonly size: number;
  constructor(size: number) {
    this.size = size;
    this.values = new Float32Array(size);
  }
  /** `amount` 0..1: 0 follows the input, 1 is heavy smoothing. */
  step(input: ArrayLike<number>, dt: number, amount: number): Float32Array {
    const a = clamp(amount, 0, 1);
    // Time constants in seconds. Attack stays short whatever the setting.
    const attackTau = 0.012 + a * 0.06;
    const releaseTau = 0.05 + a * 0.55;
    const ka = 1 - Math.exp(-dt / attackTau);
    const kr = 1 - Math.exp(-dt / releaseTau);
    for (let i = 0; i < this.size; i++) {
      const x = input[i] ?? 0;
      const v = this.values[i];
      this.values[i] = v + (x - v) * (x > v ? ka : kr);
    }
    return this.values;
  }
  reset() {
    this.values.fill(0);
  }
}

/** 1-2-1 blur across bins, in place via a scratch copy. Removes the comb look between neighbours. */
export function blur121(a: Float32Array, scratch?: Float32Array): Float32Array {
  const n = a.length;
  const s = scratch && scratch.length >= n ? scratch : new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = a[i];
  for (let i = 0; i < n; i++) {
    const l = s[Math.max(0, i - 1)];
    const r = s[Math.min(n - 1, i + 1)];
    a[i] = l * 0.25 + s[i] * 0.5 + r * 0.25;
  }
  return a;
}

/** Mean of bins `from..to` as fractions of the array, used for band levels. */
export function bandLevel(a: ArrayLike<number>, from: number, to: number): number {
  const n = a.length;
  const i0 = clamp(Math.floor(from * n), 0, n - 1);
  const i1 = clamp(Math.ceil(to * n), i0 + 1, n);
  let s = 0;
  for (let i = i0; i < i1; i++) s += a[i];
  return s / (i1 - i0);
}

/** Cheap deterministic hash in 0..1. */
export function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * A believable spectrum with no audio at all: a slow breathing bass pulse on a four-beat bar,
 * mids that drift, shimmering highs. Fills `out` (n bins, 0..1). Deterministic in t.
 */
export function syntheticSpectrum(t: number, n: number, out: Float32Array, bpm = 92): Float32Array {
  const beat = (t * bpm) / 60;
  const phase = beat - Math.floor(beat);
  const kick = Math.exp(-phase * 5.5);
  const bar = Math.floor(beat / 4);
  const down = beat % 4 < 1 ? 1 : 0.62;
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1 || 1);
    // Bass body with a kick bump, centred low in the spectrum.
    const bass = Math.exp(-Math.pow((x - 0.1) / 0.14, 2)) * (0.34 + 0.6 * kick * down);
    // Mids wander along two slow waves.
    const mid =
      Math.exp(-Math.pow((x - (0.46 + 0.1 * Math.sin(t * 0.21 + bar))) / 0.2, 2)) *
      (0.3 + 0.18 * Math.sin(t * 0.7 + x * 9));
    // Highs shimmer on off-beats.
    const off = Math.exp(-(((beat + 0.5) % 1) * 7));
    const high =
      smoothstep(0.55, 0.9, x) * (0.12 + 0.2 * off) * (0.6 + 0.4 * hash1(Math.floor(t * 14) + i * 3.1));
    const floor = 0.08 + 0.05 * Math.sin(t * 0.33 + x * 6);
    out[i] = clamp(bass + mid + high + floor, 0, 1);
  }
  return out;
}

/**
 * Onset detector on the bass band. Keeps a short history of band energy, fires when the energy
 * rises well above its running mean, and holds off for a refractory period so one kick is one beat.
 * `pulse` is a 0..1 envelope that jumps on a beat and decays, for driving glow and camera shake.
 */
export class BeatDetector {
  pulse = 0;
  /** Seconds between the last two beats, smoothed; 0 until two beats have been seen. */
  interval = 0;
  private hist: number[] = [];
  private since = 10;
  private lastEnergy = 0;
  readonly historySize: number;
  readonly sensitivity: number;
  readonly refractory: number;
  readonly decay: number;
  constructor(historySize = 43, sensitivity = 1.35, refractory = 0.2, decay = 5.2) {
    this.historySize = historySize;
    this.sensitivity = sensitivity;
    this.refractory = refractory;
    this.decay = decay;
  }

  /** Returns true on the frame a beat is detected. `energy` is the bass-band level in 0..1. */
  update(energy: number, dt: number): boolean {
    this.since += dt;
    this.pulse *= Math.exp(-dt * this.decay);
    const h = this.hist;
    let mean = 0;
    for (const v of h) mean += v;
    mean = h.length ? mean / h.length : energy;
    let variance = 0;
    for (const v of h) variance += (v - mean) * (v - mean);
    variance = h.length ? variance / h.length : 0;
    // Quieter, steadier material needs a lower multiple to register; busy material a higher one.
    const threshold = Math.max(mean * (this.sensitivity - 0.6 * Math.min(1, variance * 40)), mean + 0.04);
    const rising = energy > this.lastEnergy;
    const fire = rising && energy > threshold && energy > 0.12 && this.since >= this.refractory;
    h.push(energy);
    if (h.length > this.historySize) h.shift();
    this.lastEnergy = energy;
    if (fire) {
      if (this.since < 2) this.interval = this.interval ? lerp(this.interval, this.since, 0.35) : this.since;
      this.since = 0;
      this.pulse = Math.min(1, Math.max(this.pulse, 0.55 + 0.45 * clamp((energy - mean) * 4, 0, 1)));
    }
    return fire;
  }

  /** Estimated tempo, or 0 when it is not yet known. Folded into 70..160. */
  get bpm(): number {
    if (!this.interval) return 0;
    let b = 60 / this.interval;
    while (b < 70) b *= 2;
    while (b > 160) b /= 2;
    return Math.round(b);
  }

  reset() {
    this.hist.length = 0;
    this.pulse = 0;
    this.interval = 0;
    this.since = 10;
    this.lastEnergy = 0;
  }
}

/**
 * Runs the whole chain for one frame: raw FFT (or the synthetic fallback) -> log bins ->
 * smoothing -> neighbour blur -> beat detection. Owns every buffer so frames allocate nothing.
 */
export class SpectrumPipeline {
  readonly raw: Float32Array;
  readonly smooth: Smoother;
  /** The blurred, display-ready bins returned by frame(). */
  readonly view: Float32Array;
  readonly beat = new BeatDetector();
  private scratch: Float32Array;
  /** Overall level 0..1 of the smoothed spectrum. */
  level = 0;
  /** Bass energy 0..1 (what the beat detector sees). */
  bass = 0;
  readonly bins: number;
  constructor(bins: number) {
    this.bins = bins;
    this.raw = new Float32Array(bins);
    this.smooth = new Smoother(bins);
    this.view = new Float32Array(bins);
    this.scratch = new Float32Array(bins);
  }

  /**
   * `fft` is the analyser's byte data, or null to use the synthetic spectrum.
   * Returns the smoothed bins (owned by the pipeline, do not keep a reference across frames).
   */
  frame(
    dt: number,
    time: number,
    fft: ArrayLike<number> | null,
    sampleRate: number,
    smoothing: number,
    reactivity: number,
  ): Float32Array {
    if (fft) logBin(fft, sampleRate, this.bins, this.raw);
    else syntheticSpectrum(time, this.bins, this.raw);
    const gain = clamp(reactivity, 0, 3);
    for (let i = 0; i < this.bins; i++) this.raw[i] = clamp(this.raw[i] * gain, 0, 1);
    const sm = this.smooth.step(this.raw, dt, smoothing);
    this.view.set(sm);
    blur121(this.view, this.scratch);
    this.bass = bandLevel(this.raw, 0.02, 0.2);
    this.level = bandLevel(this.view, 0, 1);
    this.beat.update(this.bass, dt);
    return this.view;
  }
}
