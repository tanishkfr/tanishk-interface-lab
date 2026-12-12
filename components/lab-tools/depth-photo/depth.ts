/**
 * Monocular depth heuristic and the filters around it. Pure functions on typed arrays.
 *
 * Depth is stored as bytes: 255 is nearest, 0 is farthest. The estimate is a guess built from
 * three priors (height in the frame, brightness and local detail), softened and snapped to the
 * picture's edges with a guided filter. It is an approximation and the UI says so.
 */

import { blurChannels } from "./scene-kit.ts";

export interface EstimateOptions {
  /** 0..1, how strongly "lower in the frame is nearer" counts. */
  vertical: number;
  /** -1..1, positive: brighter is nearer. Negative: brighter is farther. */
  luma: number;
  /** 0..1, how strongly sharp, busy areas count as near. */
  detail: number;
  /** 0..1, how soft the result is. */
  smooth: number;
  invert: boolean;
}

export const DEFAULT_ESTIMATE: EstimateOptions = {
  vertical: 0.7,
  luma: -0.2,
  detail: 0.4,
  smooth: 0.5,
  invert: false,
};

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

export function clampEstimate(o: Partial<EstimateOptions>): EstimateOptions {
  const d = DEFAULT_ESTIMATE;
  const n = (x: unknown, f: number) => (typeof x === "number" && Number.isFinite(x) ? x : f);
  return {
    vertical: clamp01(n(o.vertical, d.vertical)),
    luma: Math.max(-1, Math.min(1, n(o.luma, d.luma))),
    detail: clamp01(n(o.detail, d.detail)),
    smooth: clamp01(n(o.smooth, d.smooth)),
    invert: typeof o.invert === "boolean" ? o.invert : d.invert,
  };
}

/** Rec. 709 luminance in 0..1 for every pixel of an RGBA buffer. */
export function luminance(rgba: ArrayLike<number>, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    out[i] = (0.2126 * rgba[j] + 0.7152 * rgba[j + 1] + 0.0722 * rgba[j + 2]) / 255;
  }
  return out;
}

/** Separable box blur with clamped edges. Runs `passes` times (3 approximates a Gaussian). */
export function boxBlur(src: Float32Array, w: number, h: number, r: number, passes = 1): Float32Array {
  return blurChannels(src, w, h, 1, r, passes);
}

/**
 * Guided filter (He et al.) with a grey guide. Smooths `p` but keeps its edges where the
 * guide has edges, which pulls a soft depth estimate back onto the picture's outlines.
 */
export function guidedFilter(
  p: Float32Array,
  guide: Float32Array,
  w: number,
  h: number,
  r: number,
  eps: number,
): Float32Array {
  const n = w * h;
  const mI = boxBlur(guide, w, h, r);
  const mP = boxBlur(p, w, h, r);
  const ii = new Float32Array(n);
  const ip = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    ii[i] = guide[i] * guide[i];
    ip[i] = guide[i] * p[i];
  }
  const cII = boxBlur(ii, w, h, r);
  const cIP = boxBlur(ip, w, h, r);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const varI = cII[i] - mI[i] * mI[i];
    const cov = cIP[i] - mI[i] * mP[i];
    a[i] = cov / (varI + eps);
    b[i] = mP[i] - a[i] * mI[i];
  }
  const mA = boxBlur(a, w, h, r);
  const mB = boxBlur(b, w, h, r);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = mA[i] * guide[i] + mB[i];
  return out;
}

/** Rescales so the 2nd and 98th percentiles land on 0 and 1 (values are clamped). */
export function percentileStretch(a: Float32Array, lo = 0.02, hi = 0.98): Float32Array {
  const out = new Float32Array(a.length);
  if (a.length === 0) return out;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < a.length; i++) {
    if (a[i] < min) min = a[i];
    if (a[i] > max) max = a[i];
  }
  if (!(max - min > 1e-6)) {
    out.fill(0.5);
    return out;
  }
  const BINS = 1024;
  const hist = new Uint32Array(BINS);
  const k = (BINS - 1) / (max - min);
  for (let i = 0; i < a.length; i++) hist[Math.floor((a[i] - min) * k)]++;
  const pick = (q: number) => {
    const target = q * a.length;
    let acc = 0;
    for (let b = 0; b < BINS; b++) {
      acc += hist[b];
      if (acc >= target) return min + b / k;
    }
    return max;
  };
  const vLo = pick(lo);
  const vHi = pick(hi);
  const span = vHi - vLo;
  if (!(span > 1e-6)) {
    out.fill(0.5);
    return out;
  }
  for (let i = 0; i < a.length; i++) out[i] = clamp01((a[i] - vLo) / span);
  return out;
}

/** Local detail: gradient magnitude of the luminance, blurred wide, scaled to 0..1. */
export function detailPrior(lum: Float32Array, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const gx = lum[y * w + Math.min(w - 1, x + 1)] - lum[y * w + Math.max(0, x - 1)];
      const gy = lum[Math.min(h - 1, y + 1) * w + x] - lum[Math.max(0, y - 1) * w + x];
      g[i] = Math.sqrt(gx * gx + gy * gy);
    }
  }
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.035));
  return percentileStretch(boxBlur(g, w, h, r, 2), 0.02, 0.98);
}

/**
 * Estimates a depth map for an RGBA picture. Returns one byte per pixel, 255 = near.
 * Deterministic: the same picture and options always give the same map.
 */
export function estimateDepth(
  rgba: ArrayLike<number>,
  w: number,
  h: number,
  options: Partial<EstimateOptions> = {},
): Uint8Array {
  const o = clampEstimate(options);
  const n = w * h;
  const lum = luminance(rgba, w, h);
  const detail = o.detail > 0 ? detailPrior(lum, w, h) : new Float32Array(n);

  const wl = Math.abs(o.luma);
  const total = o.vertical + wl + o.detail;
  const raw = new Float32Array(n);
  if (total < 1e-6) {
    raw.fill(0.5);
  } else {
    const lumaNear = o.luma >= 0;
    for (let y = 0; y < h; y++) {
      const v = h > 1 ? y / (h - 1) : 0.5;
      // A slow S-curve keeps the horizon from being the only strong cue.
      const vs = v * v * (3 - 2 * v) * 0.6 + v * 0.4;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const l = lumaNear ? lum[i] : 1 - lum[i];
        raw[i] = (o.vertical * vs + wl * l + o.detail * detail[i]) / total;
      }
    }
  }

  const maxDim = Math.max(w, h);
  const coarse = Math.max(1, Math.round(maxDim * (0.004 + o.smooth * 0.03)));
  let d = boxBlur(raw, w, h, coarse, 2);
  if (o.smooth > 0) {
    const r = Math.max(2, Math.round(maxDim * (0.008 + o.smooth * 0.02)));
    d = guidedFilter(d, lum, w, h, r, 0.0016);
  }
  d = percentileStretch(d, 0.02, 0.98);

  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const v = o.invert ? 1 - d[i] : d[i];
    out[i] = Math.round(clamp01(v) * 255);
  }
  return out;
}

/** Mean colour (0..255 per channel) of the farthest `fraction` of pixels. Used to tint the fog. */
export function farColor(
  rgba: ArrayLike<number>,
  depth: Uint8Array,
  fraction = 0.2,
): [number, number, number] {
  const hist = new Uint32Array(256);
  for (let i = 0; i < depth.length; i++) hist[depth[i]]++;
  const want = Math.max(1, Math.floor(depth.length * fraction));
  let acc = 0;
  let cut = 255;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (acc >= want) {
      cut = b;
      break;
    }
  }
  let r = 0;
  let g = 0;
  let bl = 0;
  let c = 0;
  for (let i = 0; i < depth.length; i++) {
    if (depth[i] <= cut) {
      r += rgba[i * 4];
      g += rgba[i * 4 + 1];
      bl += rgba[i * 4 + 2];
      c++;
    }
  }
  if (!c) return [200, 200, 200];
  return [r / c, g / c, bl / c];
}

/** Sliding-window minimum of one line (window 2r+1, clamped at the ends) using a monotonic queue. */
function slideMin(src: Uint8Array, off: number, stride: number, n: number, r: number, out: Uint8Array, outOff: number, outStride: number, q: Int32Array) {
  let head = 0;
  let tail = 0;
  let next = 0;
  for (let i = 0; i < n; i++) {
    const hi = Math.min(n - 1, i + r);
    while (next <= hi) {
      const v = src[off + next * stride];
      while (tail > head && src[off + q[tail - 1] * stride] >= v) tail--;
      q[tail++] = next++;
    }
    while (q[head] < i - r) head++;
    out[outOff + i * outStride] = src[off + q[head] * stride];
  }
}

/** Grey-scale erosion: spreads the farthest values `r` pixels into nearer neighbours. */
export function minFilter(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  r = Math.max(0, Math.floor(r));
  if (r === 0) return src.slice();
  const tmp = new Uint8Array(src.length);
  const out = new Uint8Array(src.length);
  const q = new Int32Array(Math.max(w, h) + 1);
  for (let y = 0; y < h; y++) slideMin(src, y * w, 1, w, r, tmp, y * w, 1, q);
  for (let x = 0; x < w; x++) slideMin(tmp, x, w, h, r, out, x, w, q);
  return out;
}

/** Radii used to prepare the depth that the parallax ray marches against. */
export const MARCH_ERODE = 3;
export const MARCH_BLUR = 1;
export const MARCH_PASSES = 2;
/** How far a change in the raw depth can reach in the march depth. */
export const MARCH_SUPPORT = MARCH_ERODE + MARCH_BLUR * MARCH_PASSES;

/**
 * Depth for ray marching: the far side is spread a couple of pixels over near edges and the
 * result is softened. Walls between layers become short ramps, so the stretch that follows a
 * disocclusion is smooth instead of streaky.
 */
export function buildMarchDepth(raw: Uint8Array, w: number, h: number): Uint8Array {
  const eroded = minFilter(raw, w, h, MARCH_ERODE);
  const f = new Float32Array(raw.length);
  for (let i = 0; i < f.length; i++) f[i] = eroded[i];
  const blurred = boxBlur(f, w, h, MARCH_BLUR, MARCH_PASSES);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(blurred[i]);
  return out;
}

export interface Rect {
  x0: number;
  y0: number;
  /** exclusive */
  x1: number;
  /** exclusive */
  y1: number;
}

export function rectUnion(a: Rect | null, b: Rect | null): Rect | null {
  if (!a) return b;
  if (!b) return a;
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

export function rectClamp(r: Rect, w: number, h: number): Rect | null {
  const x0 = Math.max(0, Math.floor(r.x0));
  const y0 = Math.max(0, Math.floor(r.y0));
  const x1 = Math.min(w, Math.ceil(r.x1));
  const y1 = Math.min(h, Math.ceil(r.y1));
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

/**
 * Recomputes the march depth around `rect` after the raw depth changed there. The result is
 * identical to a full `buildMarchDepth` for every pixel it writes. Returns the rect it wrote.
 */
export function updateMarchDepth(
  raw: Uint8Array,
  march: Uint8Array,
  w: number,
  h: number,
  rect: Rect,
): Rect | null {
  const S = MARCH_SUPPORT;
  const target = rectClamp(
    { x0: rect.x0 - S, y0: rect.y0 - S, x1: rect.x1 + S, y1: rect.y1 + S },
    w,
    h,
  );
  const grown = rectClamp(
    { x0: rect.x0 - 2 * S, y0: rect.y0 - 2 * S, x1: rect.x1 + 2 * S, y1: rect.y1 + 2 * S },
    w,
    h,
  );
  if (!target || !grown) return null;
  const cw = grown.x1 - grown.x0;
  const ch = grown.y1 - grown.y0;
  const crop = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    const s = (grown.y0 + y) * w + grown.x0;
    crop.set(raw.subarray(s, s + cw), y * cw);
  }
  const built = buildMarchDepth(crop, cw, ch);
  for (let y = target.y0; y < target.y1; y++) {
    for (let x = target.x0; x < target.x1; x++) {
      march[y * w + x] = built[(y - grown.y0) * cw + (x - grown.x0)];
    }
  }
  return target;
}

/** Nearest-neighbour resample of a byte map, used to bring a depth map to a new grid size. */
export function resampleBytes(src: Uint8Array, sw: number, sh: number, dw: number, dh: number): Uint8Array {
  const out = new Uint8Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(sh - 1, Math.floor(((y + 0.5) * sh) / dh));
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(sw - 1, Math.floor(((x + 0.5) * sw) / dw));
      out[y * dw + x] = src[sy * sw + sx];
    }
  }
  return out;
}

/* ───────────── background plate: what is behind a near edge ───────────── */

/** Radius, in depth-grid pixels, within which a near edge borrows colour from the far side. */
export function backgroundRadius(w: number, h: number): number {
  return Math.max(3, Math.round(Math.max(w, h) * 0.012));
}
const BG_BLUR_PASSES = 2;
const BG_TOLERANCE = 10;

/** How far a change in the raw depth or the picture can reach in the background plate. */
export function backgroundSupport(w: number, h: number): number {
  const r = backgroundRadius(w, h);
  return r + Math.max(2, Math.round(r / 5)) * BG_BLUR_PASSES;
}

/**
 * A copy of the picture in which every pixel takes its colour from the far side of any nearby
 * depth edge (a far-weighted blur). The shader shows this plate wherever a ray lands on the
 * wall of an edge, so what is uncovered next to a foreground shape looks like the background
 * continuing, instead of the shape's own edge colour smeared across the gap.
 *
 * `rgba` is the picture at the depth grid's size. Returns RGBA bytes, alpha 255.
 */
export function buildBackground(rgba: ArrayLike<number>, raw: Uint8Array, w: number, h: number): Uint8Array {
  const n = w * h;
  const r = backgroundRadius(w, h);
  const rb = Math.max(2, Math.round(r / 5));
  const far = minFilter(raw, w, h, r);
  const wgt = new Float32Array(n);
  const cr = new Float32Array(n);
  const cg = new Float32Array(n);
  const cb = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = clamp01((raw[i] - far[i] - BG_TOLERANCE) / BG_TOLERANCE);
    const m = 1 - t * t * (3 - 2 * t);
    wgt[i] = m;
    cr[i] = rgba[i * 4] * m;
    cg[i] = rgba[i * 4 + 1] * m;
    cb[i] = rgba[i * 4 + 2] * m;
  }
  const pack = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    pack[i * 4] = wgt[i];
    pack[i * 4 + 1] = cr[i];
    pack[i * 4 + 2] = cg[i];
    pack[i * 4 + 3] = cb[i];
  }
  const bl = blurChannels(pack, w, h, 4, rb, BG_BLUR_PASSES);
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const m = bl[i * 4];
    const br = bl[i * 4 + 1];
    const bg = bl[i * 4 + 2];
    const bb = bl[i * 4 + 3];
    const k = m > 1e-4 ? 1 / m : 0;
    const have = clamp01((m - 0.02) / 0.2);
    out[i * 4] = Math.round(rgba[i * 4] + ((m > 1e-4 ? br * k : rgba[i * 4]) - rgba[i * 4]) * have);
    out[i * 4 + 1] = Math.round(rgba[i * 4 + 1] + ((m > 1e-4 ? bg * k : rgba[i * 4 + 1]) - rgba[i * 4 + 1]) * have);
    out[i * 4 + 2] = Math.round(rgba[i * 4 + 2] + ((m > 1e-4 ? bb * k : rgba[i * 4 + 2]) - rgba[i * 4 + 2]) * have);
    out[i * 4 + 3] = 255;
  }
  return out;
}

/**
 * Recomputes the background plate around `rect` after the raw depth changed there. Every pixel
 * it writes equals what a full `buildBackground` would give. Returns the rect it wrote.
 */
export function updateBackground(
  rgba: ArrayLike<number>,
  raw: Uint8Array,
  plate: Uint8Array,
  w: number,
  h: number,
  rect: Rect,
): Rect | null {
  const S = backgroundSupport(w, h);
  const target = rectClamp({ x0: rect.x0 - S, y0: rect.y0 - S, x1: rect.x1 + S, y1: rect.y1 + S }, w, h);
  const grown = rectClamp({ x0: rect.x0 - 2 * S, y0: rect.y0 - 2 * S, x1: rect.x1 + 2 * S, y1: rect.y1 + 2 * S }, w, h);
  if (!target || !grown) return null;
  const cw = grown.x1 - grown.x0;
  const ch = grown.y1 - grown.y0;
  const cropRaw = new Uint8Array(cw * ch);
  const cropRgba = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const s = (grown.y0 + y) * w + grown.x0;
    cropRaw.set(raw.subarray(s, s + cw), y * cw);
    for (let x = 0; x < cw; x++) {
      const si = (s + x) * 4;
      const di = (y * cw + x) * 4;
      cropRgba[di] = rgba[si];
      cropRgba[di + 1] = rgba[si + 1];
      cropRgba[di + 2] = rgba[si + 2];
      cropRgba[di + 3] = 255;
    }
  }
  const built = buildBackground(cropRgba, cropRaw, cw, ch);
  for (let y = target.y0; y < target.y1; y++) {
    for (let x = target.x0; x < target.x1; x++) {
      const si = ((y - grown.y0) * cw + (x - grown.x0)) * 4;
      const di = (y * w + x) * 4;
      plate[di] = built[si];
      plate[di + 1] = built[si + 1];
      plate[di + 2] = built[si + 2];
      plate[di + 3] = 255;
    }
  }
  return target;
}
