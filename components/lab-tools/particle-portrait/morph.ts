/**
 * Particle Portrait: which particle of image A becomes which particle of image B.
 *
 * A crossfade pairs pixel with pixel. Matter flowing pairs *like with like*: the
 * brightest particles of A travel to the brightest of B, mid-tones to mid-tones,
 * and inside each tonal band neighbours stay neighbours (ordered along a Hilbert
 * curve), so the picture streams across as one body instead of scrambling.
 */
import { mulberry32, permuteSet, sampleRaster, type Raster, type SampleSet } from "./sampling.ts";

const IDX_BITS = 18;
const IDX_RANGE = 2 ** IDX_BITS;
const HILBERT_ORDER = 10;
const HILBERT_SIDE = 2 ** HILBERT_ORDER;
const HILBERT_RANGE = HILBERT_SIDE * HILBERT_SIDE;

export const MAX_PARTICLES = IDX_RANGE - 1;

/** Distance along a Hilbert curve for integer cell (x, y), both in 0..side-1. */
export function hilbertIndex(x: number, y: number, side = HILBERT_SIDE): number {
  let d = 0;
  for (let s = side >> 1; s > 0; s >>= 1) {
    const rx = (x & s) > 0 ? 1 : 0;
    const ry = (y & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        x = side - 1 - x;
        y = side - 1 - y;
      }
      const t = x;
      x = y;
      y = t;
    }
  }
  return d;
}

function cell(v: number): number {
  const c = Math.round((v + 0.5) * (HILBERT_SIDE - 1));
  return c < 0 ? 0 : c > HILBERT_SIDE - 1 ? HILBERT_SIDE - 1 : c;
}

/** Indices of the set sorted by (band, curve position), as a native numeric sort. */
function orderWithinBands(set: SampleSet, bands: number): Uint32Array {
  const n = set.count;
  const lumKeys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const q = Math.min(65535, Math.max(0, Math.round(set.lum[i] * 65535)));
    lumKeys[i] = q * IDX_RANGE + i;
  }
  lumKeys.sort();
  const band = new Uint8Array(n);
  for (let rank = 0; rank < n; rank++) {
    const idx = lumKeys[rank] % IDX_RANGE;
    band[idx] = Math.min(bands - 1, Math.floor((rank * bands) / n));
  }
  const keys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const h = hilbertIndex(cell(set.pos[i * 2]), cell(set.pos[i * 2 + 1]));
    keys[i] = (band[i] * HILBERT_RANGE + h) * IDX_RANGE + i;
  }
  keys.sort();
  const order = new Uint32Array(n);
  for (let k = 0; k < n; k++) order[k] = keys[k] % IDX_RANGE;
  return order;
}

/**
 * perm[i] = index in `to` that particle i of `from` travels to. A true permutation:
 * every target is used exactly once, so no hole opens in the destination image.
 */
export function matchSets(from: SampleSet, to: SampleSet, bands = 6): Uint32Array {
  const n = from.count;
  if (to.count !== n) throw new Error("matchSets needs equal particle counts");
  if (n > MAX_PARTICLES) throw new Error("too many particles for the matcher");
  const a = orderWithinBands(from, Math.max(1, bands));
  const b = orderWithinBands(to, Math.max(1, bands));
  const perm = new Uint32Array(n);
  for (let k = 0; k < n; k++) perm[a[k]] = b[k];
  return perm;
}

export function isPermutation(perm: ArrayLike<number>, n: number): boolean {
  if (perm.length !== n) return false;
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const v = perm[i];
    if (!Number.isInteger(v) || v < 0 || v >= n || seen[v]) return false;
    seen[v] = 1;
  }
  return true;
}

/** Mean travel distance (image units) for an assignment. Lower means a tidier flow. */
export function meanTravel(from: SampleSet, to: SampleSet, perm: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < from.count; i++) {
    const j = perm[i];
    sum += Math.hypot(from.pos[i * 2] - to.pos[j * 2], from.pos[i * 2 + 1] - to.pos[j * 2 + 1]);
  }
  return sum / Math.max(1, from.count);
}

/** Mean absolute luminance gap between paired particles. */
export function meanLumGap(from: SampleSet, to: SampleSet, perm: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < from.count; i++) sum += Math.abs(from.lum[i] - to.lum[perm[i]]);
  return sum / Math.max(1, from.count);
}

/* ───────── the particle table the GPU reads ───────── */

export interface ParticleData {
  count: number;
  homeA: Float32Array;
  homeB: Float32Array;
  colA: Uint8Array;
  colB: Uint8Array;
  /** two random numbers per particle: delay jitter, path arc. */
  seed: Float32Array;
  /** image shapes, long side = 1. */
  unitA: { w: number; h: number };
  unitB: { w: number; h: number };
}

export interface PrevHomes {
  count: number;
  pos: Float32Array;
  lum: Float32Array;
}

function unit(set: SampleSet): { w: number; h: number } {
  const m = Math.max(set.width, set.height, 1);
  return { w: set.width / m, h: set.height / m };
}

/**
 * Sample both images, line image A up with the previous layout (so a new picture
 * pours out of the old one instead of restarting), and pair every particle with
 * its destination in B.
 */
export function buildParticleData(
  rasterA: Raster,
  rasterB: Raster,
  count: number,
  seed = 1,
  prev?: PrevHomes | null,
): ParticleData & { lumA: Float32Array } {
  const n = Math.max(1, Math.floor(count));
  let a = sampleRaster(rasterA, n, seed);
  const b0 = sampleRaster(rasterB, n, seed + 7919);
  if (prev && prev.count === n) {
    const prevSet: SampleSet = {
      count: n,
      pos: prev.pos,
      lum: prev.lum,
      rgb: new Uint8Array(0),
      width: 1,
      height: 1,
    };
    a = permuteSet(a, matchSets(prevSet, a));
  }
  const b = permuteSet(b0, matchSets(a, b0));
  const rand = mulberry32(seed * 31 + 5);
  const sd = new Float32Array(n * 2);
  for (let i = 0; i < n * 2; i++) sd[i] = rand();
  return {
    count: n,
    homeA: a.pos,
    homeB: b.pos,
    colA: a.rgb,
    colB: b.rgb,
    seed: sd,
    unitA: unit(a),
    unitB: unit(b),
    lumA: a.lum,
  };
}
