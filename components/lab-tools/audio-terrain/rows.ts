/**
 * Audio Terrain: the scrolling height buffer and the rule that turns one spectrum into one
 * terrain row. Pure, so the ring buffer and the symmetry guarantees are testable.
 */
import { clamp, hash1, smoothstep } from "./spectrum.ts";

/**
 * Ring buffer of terrain rows. Row 0 (logical) is the one nearest the camera; new rows enter at the
 * far end. `data` is the raw ring, uploaded to the GPU as-is, and `head` says which physical row is
 * logical row 0, so pushing a row never copies the others.
 */
export class RowBuffer {
  readonly data: Float32Array;
  head = 0;
  /** How many rows have ever been pushed, used to keep the noise field continuous. */
  pushed = 0;
  readonly cols: number;
  readonly rows: number;
  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.data = new Float32Array(cols * rows);
  }

  /** Physical row index of logical row k (0 = nearest). */
  physical(k: number): number {
    return (this.head + (((k % this.rows) + this.rows) % this.rows)) % this.rows;
  }

  /** Drops the nearest row and writes `row` as the new farthest row. */
  push(row: ArrayLike<number>) {
    const phys = this.head; // the nearest row's slot becomes the farthest
    const base = phys * this.cols;
    for (let i = 0; i < this.cols; i++) this.data[base + i] = row[i] ?? 0;
    this.head = (this.head + 1) % this.rows;
    this.pushed++;
  }

  /** Copy of logical row k. */
  rowAt(k: number, out = new Float32Array(this.cols)): Float32Array {
    const base = this.physical(k) * this.cols;
    for (let i = 0; i < this.cols; i++) out[i] = this.data[base + i];
    return out;
  }

  /** Height at logical row k, column c. */
  at(k: number, c: number): number {
    return this.data[this.physical(k) * this.cols + c];
  }

  clear() {
    this.data.fill(0);
    this.head = 0;
    this.pushed = 0;
  }
}

/** Tileable-free value noise in 2D, smooth and deterministic. Range 0..1. */
export function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const h = (i: number, j: number) => hash1(i * 57.31 + j * 113.77);
  const a = h(xi, yi);
  const b = h(xi + 1, yi);
  const c = h(xi, yi + 1);
  const d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Fractal noise, 3 octaves, range ~0..1. */
export function fbm(x: number, y: number): number {
  return valueNoise(x, y) * 0.58 + valueNoise(x * 2.07 + 5.2, y * 2.07 + 1.3) * 0.28 + valueNoise(x * 4.3 + 9.1, y * 4.3 + 3.7) * 0.14;
}

/** Number of columns for `half` columns on each side of the centre column. */
export function colsForHalf(half: number): number {
  return half * 2 + 1;
}

/**
 * Mirrors `half + 1` bins (index 0 = centre, index half = the outer edge) into a full row of
 * 2 * half + 1 columns. The result is exactly symmetric about the middle column.
 */
export function mirrorRow(halfBins: ArrayLike<number>, out: Float32Array): Float32Array {
  const half = halfBins.length - 1;
  for (let i = 0; i <= half; i++) {
    out[half + i] = halfBins[i];
    out[half - i] = halfBins[i];
  }
  return out;
}

/**
 * Samples a bin array (low to high frequency) at fractional position p in 0..1 with
 * linear interpolation.
 */
export function sampleBins(bins: ArrayLike<number>, p: number): number {
  const n = bins.length;
  const x = clamp(p, 0, 1) * (n - 1);
  const i = Math.floor(x);
  const f = x - i;
  return (bins[i] ?? 0) * (1 - f) + (bins[Math.min(i + 1, n - 1)] ?? 0) * f;
}

export interface TerrainRowOptions {
  /** Overall height multiplier in world units. */
  scale: number;
  /** Beat pulse 0..1, adds a swell on the flanks. */
  pulse: number;
  /** Absolute row counter, anchors the rolling-hill noise so it scrolls with the rows. */
  rowIndex: number;
  /** Strength of the spectrum-independent hills, so silence is never flat. */
  hills: number;
}

/**
 * One terrain row from smoothed spectrum bins. The spectrum drives a symmetric profile with the
 * bass on the flanks (so the middle stays a flyable valley and the horizon stays open) and the
 * treble along the valley floor. Quiet hills, asymmetric but gentle, ride underneath.
 * Fills `out` (cols = 2 * half + 1) with heights in world units.
 */
export function terrainRow(
  bins: ArrayLike<number>,
  half: number,
  opts: TerrainRowOptions,
  out: Float32Array,
): Float32Array {
  const { scale, pulse, rowIndex, hills } = opts;
  const cols = colsForHalf(half);
  for (let c = 0; c < cols; c++) {
    const x = (c - half) / half; // -1..1
    const u = Math.abs(x);
    // Bass at the edges (u = 1), treble at the centre (u = 0).
    const spec = sampleBins(bins, 1 - u);
    // Valley envelope: a narrow, flat road down the middle that opens into the flanks.
    const env = 0.1 + 0.9 * smoothstep(0.1, 0.72, u);
    const profile = spec * (0.3 + 0.95 * env) * scale;
    const swell = pulse * 0.45 * smoothstep(0.35, 1, u) * scale * 0.5;
    // Slow hills in world space; the row index keeps them attached to the ground.
    const n = fbm(x * 2.6 + 13.7, rowIndex * 0.045) - 0.5;
    const hill = n * hills * scale * 0.9 * (0.32 + 0.68 * smoothstep(0.1, 0.8, u));
    // Far-flank rise gives the canyon walls a silhouette even when the music is quiet.
    const wall = Math.pow(u, 3) * hills * scale * 0.42;
    out[c] = Math.max(0, profile + swell + hill + wall);
  }
  return out;
}

/** Fills a RowBuffer with `count` rows of the same bins, ageing the noise so the first frame is full. */
export function prewarm(
  buf: RowBuffer,
  half: number,
  bins: ArrayLike<number>,
  opts: Omit<TerrainRowOptions, "rowIndex">,
) {
  const row = new Float32Array(buf.cols);
  for (let k = 0; k < buf.rows; k++) {
    terrainRow(bins, half, { ...opts, rowIndex: buf.pushed }, row);
    buf.push(row);
  }
}
