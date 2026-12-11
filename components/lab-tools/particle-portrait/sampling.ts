/**
 * Particle Portrait: turning pixels into particles.
 * A raster becomes N sample points. Density follows brightness and edges, so the
 * lit parts of a picture carry more particles than the dark, and outlines stay crisp.
 * All of it is deterministic for a given seed.
 */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Raster {
  width: number;
  height: number;
  /** RGBA, 4 bytes a pixel, row-major from the top. */
  data: ArrayLike<number>;
}

export interface SampleSet {
  count: number;
  /** x,y pairs, image centred on 0, long side spans -0.5..0.5, y up. */
  pos: Float32Array;
  /** rgba bytes a particle. */
  rgb: Uint8Array;
  /** luminance 0..1. */
  lum: Float32Array;
  /** source raster size. */
  width: number;
  height: number;
}

export function luma(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export interface WeightOptions {
  /** Floor so shadows still hold a few particles. */
  floor?: number;
  /** Exponent applied to luminance; above 1 favours highlights. */
  gamma?: number;
  /** How much local contrast adds to density. */
  edge?: number;
}

/** Per-pixel sampling weight. Transparent pixels weigh nothing. */
export function pixelWeights(raster: Raster, opts: WeightOptions = {}): Float32Array {
  const { floor = 0.14, gamma = 1.25, edge = 1.1 } = opts;
  const { width: w, height: h, data } = raster;
  const lum = new Float32Array(w * h);
  const alpha = new Float32Array(w * h);
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    lum[i] = luma(data[p], data[p + 1], data[p + 2]);
    alpha[i] = data[p + 3] / 255;
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const a = alpha[i];
      if (a < 0.02) continue;
      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(w - 1, x + 1);
      const gx = lum[y * w + x1] - lum[y * w + x0];
      const gy = lum[y1 * w + x] - lum[y0 * w + x];
      const g = Math.min(1, Math.hypot(gx, gy) * 2.2);
      const base = floor + (1 - floor) * Math.pow(lum[i], gamma);
      out[i] = (base + edge * g * (0.35 + lum[i])) * a;
    }
  }
  return out;
}

/**
 * Stratified inverse-CDF sampling of the weight map: every pixel receives
 * a share of particles proportional to its weight, with sub-pixel jitter.
 */
export function sampleRaster(
  raster: Raster,
  count: number,
  seed = 1,
  opts: WeightOptions = {},
): SampleSet {
  const n = Math.max(1, Math.floor(count));
  const { width: w, height: h, data } = raster;
  const set: SampleSet = {
    count: n,
    pos: new Float32Array(n * 2),
    rgb: new Uint8Array(n * 4),
    lum: new Float32Array(n),
    width: w,
    height: h,
  };
  if (w < 1 || h < 1) return set;
  const weights = pixelWeights(raster, opts);
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  const rand = mulberry32(seed);
  const long = Math.max(w, h);

  if (total <= 0) {
    // Nothing visible (fully transparent): park the particles at the centre, black.
    for (let i = 0; i < n; i++) {
      set.pos[i * 2] = (rand() - 0.5) * 0.02;
      set.pos[i * 2 + 1] = (rand() - 0.5) * 0.02;
    }
    return set;
  }

  let acc = 0;
  let pix = 0;
  for (let i = 0; i < n; i++) {
    const u = ((i + rand()) / n) * total;
    // u only grows, so the pixel pointer only moves forward.
    while (pix < weights.length - 1 && acc + weights[pix] <= u) {
      acc += weights[pix];
      pix++;
    }
    // Land on a drawable pixel even at the rounding edge (pix itself stays put).
    let sel = pix;
    while (weights[sel] <= 0 && sel > 0) sel--;
    const px = sel % w;
    const py = (sel - px) / w;
    const x = px + rand();
    const y = py + rand();
    set.pos[i * 2] = (x - w / 2) / long;
    set.pos[i * 2 + 1] = -(y - h / 2) / long;
    const p = sel * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    set.rgb[i * 4] = r;
    set.rgb[i * 4 + 1] = g;
    set.rgb[i * 4 + 2] = b;
    set.rgb[i * 4 + 3] = 255;
    set.lum[i] = luma(r, g, b);
  }
  return set;
}

/** Reorder a sample set: result[i] = set[perm[i]]. */
export function permuteSet(set: SampleSet, perm: ArrayLike<number>): SampleSet {
  const n = set.count;
  const out: SampleSet = {
    count: n,
    pos: new Float32Array(n * 2),
    rgb: new Uint8Array(n * 4),
    lum: new Float32Array(n),
    width: set.width,
    height: set.height,
  };
  for (let i = 0; i < n; i++) {
    const j = perm[i];
    out.pos[i * 2] = set.pos[j * 2];
    out.pos[i * 2 + 1] = set.pos[j * 2 + 1];
    out.rgb[i * 4] = set.rgb[j * 4];
    out.rgb[i * 4 + 1] = set.rgb[j * 4 + 1];
    out.rgb[i * 4 + 2] = set.rgb[j * 4 + 2];
    out.rgb[i * 4 + 3] = set.rgb[j * 4 + 3];
    out.lum[i] = set.lum[j];
  }
  return out;
}

/** Size a source so it fits within `maxSide` on its long side, never upscaling past `maxSide` and never to 0. */
export function rasterSize(srcW: number, srcH: number, maxSide: number): { w: number; h: number } {
  if (!(srcW > 0) || !(srcH > 0)) return { w: 0, h: 0 };
  const k = Math.min(1, maxSide / Math.max(srcW, srcH));
  return { w: Math.max(1, Math.round(srcW * k)), h: Math.max(1, Math.round(srcH * k)) };
}
