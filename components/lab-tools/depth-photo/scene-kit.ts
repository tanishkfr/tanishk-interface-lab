/**
 * Pixel-level building blocks for the procedural sample photograph. Everything here is a pure
 * function on typed arrays (no DOM), so it is deterministic and covered by node tests.
 *
 * Buffers are display-referred: 0..1 is the visible range and values above 1 are highlights that
 * the grade later rolls off and blooms.
 */
import { mulberry32 } from "./rng.ts";

export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

export type RGB = readonly [number, number, number];

/** Piecewise-linear colour ramp. `stops` are [position, rgb], sorted by position. */
export function ramp(stops: readonly (readonly [number, RGB])[], t: number, out: number[] = [0, 0, 0]): number[] {
  if (t <= stops[0][0]) {
    out[0] = stops[0][1][0];
    out[1] = stops[0][1][1];
    out[2] = stops[0][1][2];
    return out;
  }
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [p0, c0] = stops[i - 1];
      const [p1, c1] = stops[i];
      const k = (t - p0) / (p1 - p0 || 1);
      out[0] = c0[0] + (c1[0] - c0[0]) * k;
      out[1] = c0[1] + (c1[1] - c0[1]) * k;
      out[2] = c0[2] + (c1[2] - c0[2]) * k;
      return out;
    }
  }
  const last = stops[stops.length - 1][1];
  out[0] = last[0];
  out[1] = last[1];
  out[2] = last[2];
  return out;
}

/** Seeded 2D gradient noise (Perlin, quintic fade). `n2` is in about [-0.7, 0.7]. */
export class Noise {
  private readonly perm = new Uint8Array(512);
  private readonly gx = new Float32Array(256);
  private readonly gy = new Float32Array(256);

  constructor(seed: number) {
    const r = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    for (let i = 0; i < 256; i++) {
      const a = r() * Math.PI * 2;
      this.gx[i] = Math.cos(a);
      this.gy[i] = Math.sin(a);
    }
  }

  n2(x: number, y: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const X = xi & 255;
    const Y = yi & 255;
    const p = this.perm;
    const a = p[p[X] + Y];
    const b = p[p[X + 1] + Y];
    const c = p[p[X] + Y + 1];
    const d = p[p[X + 1] + Y + 1];
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const gx = this.gx;
    const gy = this.gy;
    const n00 = gx[a] * xf + gy[a] * yf;
    const n10 = gx[b] * (xf - 1) + gy[b] * yf;
    const n01 = gx[c] * xf + gy[c] * (yf - 1);
    const n11 = gx[d] * (xf - 1) + gy[d] * (yf - 1);
    const nx0 = n00 + (n10 - n00) * u;
    const nx1 = n01 + (n11 - n01) * u;
    return nx0 + (nx1 - nx0) * v;
  }

  /** Fractal sum, normalised to roughly [-1, 1]. */
  fbm(x: number, y: number, octaves = 5, gain = 0.5, lac = 2.03): number {
    let amp = 1;
    let sum = 0;
    let norm = 0;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += this.n2(x * f + o * 17.3, y * f - o * 9.1) * amp;
      norm += amp;
      amp *= gain;
      f *= lac;
    }
    return (sum / norm) * 1.45;
  }

  /** Ridged fractal in [0, 1]: sharp crests, soft valleys. */
  ridged(x: number, y: number, octaves = 5, gain = 0.5): number {
    let amp = 0.5;
    let sum = 0;
    let norm = 0;
    let f = 1;
    let prev = 1;
    for (let o = 0; o < octaves; o++) {
      let n = 1 - Math.abs(this.n2(x * f + o * 5.7, y * f + o * 3.3) * 1.6);
      n = n * n;
      sum += n * amp * prev;
      norm += amp;
      prev = clamp(n * 1.6);
      amp *= gain;
      f *= 2.1;
    }
    return sum / norm;
  }
}

/** Gaussian-ish blur of a multi-channel float image: `passes` box blurs of radius `r` (edges clamp). */
export function blurChannels(src: Float32Array, w: number, h: number, ch: number, r: number, passes = 3): Float32Array {
  r = Math.max(0, Math.floor(r));
  const a: Float32Array = src.slice();
  if (r === 0 || passes <= 0) return a;
  const b: Float32Array = new Float32Array(src.length);
  const inv = 1 / (2 * r + 1);
  const rowLen = w * ch;
  const line = new Float32Array((w + 2 * r) * ch);
  const acc = new Float32Array(rowLen);
  for (let p = 0; p < passes; p++) {
    // horizontal: pad each row by edge replication, then slide a running sum
    for (let y = 0; y < h; y++) {
      const row = y * rowLen;
      for (let k = 0; k < r; k++) for (let c = 0; c < ch; c++) line[k * ch + c] = a[row + c];
      for (let i = 0; i < rowLen; i++) line[r * ch + i] = a[row + i];
      for (let k = 0; k < r; k++) for (let c = 0; c < ch; c++) line[(r + w + k) * ch + c] = a[row + (w - 1) * ch + c];
      for (let c = 0; c < ch; c++) {
        let sum = 0;
        for (let k = 0; k <= 2 * r; k++) sum += line[k * ch + c];
        for (let x = 0; x < w; x++) {
          b[row + x * ch + c] = sum * inv;
          sum += line[(x + 2 * r + 1) * ch + c] - line[x * ch + c];
        }
      }
    }
    // vertical: keep one running sum per column and move it down a row at a time
    acc.fill(0);
    for (let k = -r; k <= r; k++) {
      const row = Math.min(h - 1, Math.max(0, k)) * rowLen;
      for (let i = 0; i < rowLen; i++) acc[i] += b[row + i];
    }
    for (let y = 0; y < h; y++) {
      const row = y * rowLen;
      for (let i = 0; i < rowLen; i++) a[row + i] = acc[i] * inv;
      const add = Math.min(h - 1, y + r + 1) * rowLen;
      const sub = Math.max(0, y - r) * rowLen;
      for (let i = 0; i < rowLen; i++) acc[i] += b[add + i] - b[sub + i];
    }
  }
  return a;
}

/** Box-filter downsample by an integer factor (interleaved channels). */
export function downsample(src: Float32Array, w: number, h: number, ch: number, k: number) {
  const dw = Math.floor(w / k);
  const dh = Math.floor(h / k);
  const out = new Float32Array(dw * dh * ch);
  const inv = 1 / (k * k);
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      for (let c = 0; c < ch; c++) {
        let s = 0;
        for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += src[((y * k + j) * w + x * k + i) * ch + c];
        out[(y * dw + x) * ch + c] = s * inv;
      }
    }
  }
  return { data: out, w: dw, h: dh };
}

/** Adds a small image (bilinearly upsampled) onto a full-size one, scaled by `gain`. */
export function addUpsampled(
  dst: Float32Array,
  w: number,
  h: number,
  ch: number,
  small: Float32Array,
  sw: number,
  sh: number,
  gain: number,
) {
  for (let y = 0; y < h; y++) {
    const fy = clamp((y + 0.5) * (sh / h) - 0.5, 0, sh - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = clamp((x + 0.5) * (sw / w) - 0.5, 0, sw - 1);
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const tx = fx - x0;
      for (let c = 0; c < ch; c++) {
        const a = small[(y0 * sw + x0) * ch + c] * (1 - tx) + small[(y0 * sw + x1) * ch + c] * tx;
        const b = small[(y1 * sw + x0) * ch + c] * (1 - tx) + small[(y1 * sw + x1) * ch + c] * tx;
        dst[(y * w + x) * ch + c] += (a * (1 - ty) + b * ty) * gain;
      }
    }
  }
}

/**
 * One painted layer: premultiplied colour, coverage and (premultiplied) depth over a rectangle
 * of the frame that starts at (x0, y0). Anything outside the rectangle is empty.
 */
export interface Layer {
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** premultiplied rgb, interleaved */
  rgb: Float32Array;
  a: Float32Array;
  /** depth * alpha */
  d: Float32Array;
}

export function newLayer(x0: number, y0: number, w: number, h: number): Layer {
  return { x0, y0, w, h, rgb: new Float32Array(w * h * 3), a: new Float32Array(w * h), d: new Float32Array(w * h) };
}

/** Puts a source-over sample of colour (straight, not premultiplied) and depth onto pixel `i`. */
export function over(l: Layer, i: number, r: number, g: number, b: number, a: number, depth: number) {
  if (a <= 0) return;
  const k = 1 - a;
  const j = i * 3;
  l.rgb[j] = r * a + l.rgb[j] * k;
  l.rgb[j + 1] = g * a + l.rgb[j + 1] * k;
  l.rgb[j + 2] = b * a + l.rgb[j + 2] * k;
  l.d[i] = depth * a + l.d[i] * k;
  l.a[i] = a + l.a[i] * k;
}

/** Builds a layer from un-premultiplied RGBA bytes (colour) and the grey depth bytes' red channel. */
export function layerFromBytes(
  color: ArrayLike<number>,
  depth: ArrayLike<number>,
  w: number,
  h: number,
  x0 = 0,
  y0 = 0,
): Layer {
  const l = newLayer(x0, y0, w, h);
  const n = w * h;
  for (let i = 0; i < n; i++) {
    const al = color[i * 4 + 3] / 255;
    if (al === 0) continue;
    l.a[i] = al;
    l.rgb[i * 3] = (color[i * 4] / 255) * al;
    l.rgb[i * 3 + 1] = (color[i * 4 + 1] / 255) * al;
    l.rgb[i * 3 + 2] = (color[i * 4 + 2] / 255) * al;
    l.d[i] = (depth[i * 4] / 255) * al;
  }
  return l;
}

/** Defocus: blurs every plane of a layer, so edges go soft and the depth edge softens with them. */
export function blurLayer(l: Layer, r: number, frameW: number, frameH: number, passes = 3): Layer {
  if (r <= 0) return l;
  const pad = r * passes;
  const x0 = Math.max(0, l.x0 - pad);
  const y0 = Math.max(0, l.y0 - pad);
  const x1 = Math.min(frameW, l.x0 + l.w + pad);
  const y1 = Math.min(frameH, l.y0 + l.h + pad);
  const w = x1 - x0;
  const h = y1 - y0;
  const pack = new Float32Array(w * h * 5);
  for (let y = 0; y < l.h; y++) {
    for (let x = 0; x < l.w; x++) {
      const si = y * l.w + x;
      if (l.a[si] === 0) continue;
      const di = (y + l.y0 - y0) * w + (x + l.x0 - x0);
      pack[di * 5] = l.rgb[si * 3];
      pack[di * 5 + 1] = l.rgb[si * 3 + 1];
      pack[di * 5 + 2] = l.rgb[si * 3 + 2];
      pack[di * 5 + 3] = l.a[si];
      pack[di * 5 + 4] = l.d[si];
    }
  }
  const b = blurChannels(pack, w, h, 5, r, passes);
  const out = newLayer(x0, y0, w, h);
  for (let i = 0; i < w * h; i++) {
    out.rgb[i * 3] = b[i * 5];
    out.rgb[i * 3 + 1] = b[i * 5 + 1];
    out.rgb[i * 3 + 2] = b[i * 5 + 2];
    out.a[i] = b[i * 5 + 3];
    out.d[i] = b[i * 5 + 4];
  }
  return out;
}

/**
 * Composites a layer over the scene. Colour uses its true coverage. The depth map uses a firmer
 * coverage (`edge` pulls soft fringes toward either side) so a defocused object keeps a clean
 * parallax silhouette instead of a smeared one.
 */
export function compositeLayer(col: Float32Array, dep: Float32Array, frameW: number, l: Layer, edge = 0.5) {
  for (let y = 0; y < l.h; y++) {
    for (let x = 0; x < l.w; x++) {
      const li = y * l.w + x;
      const a = l.a[li];
      if (a <= 0.002) continue;
      const i = (y + l.y0) * frameW + (x + l.x0);
      const j = i * 3;
      const lj = li * 3;
      const k = 1 - a;
      col[j] = l.rgb[lj] + col[j] * k;
      col[j + 1] = l.rgb[lj + 1] + col[j + 1] * k;
      col[j + 2] = l.rgb[lj + 2] + col[j + 2] * k;
      const ld = l.d[li] / a;
      const ad = clamp((a - (1 - edge) * 0.5) / edge);
      dep[i] = ld * ad + dep[i] * (1 - ad);
    }
  }
}

/** Reads a layer at frame coordinates (zero outside its rectangle). Writes [r, g, b, a] premultiplied. */
export function sampleLayer(l: Layer, x: number, y: number, out: number[]) {
  const lx = x - l.x0;
  const ly = y - l.y0;
  if (lx < 0 || ly < 0 || lx >= l.w || ly >= l.h) {
    out[0] = out[1] = out[2] = out[3] = 0;
    return;
  }
  const i = ly * l.w + lx;
  out[0] = l.rgb[i * 3];
  out[1] = l.rgb[i * 3 + 1];
  out[2] = l.rgb[i * 3 + 2];
  out[3] = l.a[i];
}

/**
 * Adds a warm edge light to a layer: wherever coverage falls away toward (dx, dy) the pixel
 * picks up `color`. This is what makes silhouettes against a low sun glow.
 */
export function rimLight(l: Layer, dx: number, dy: number, color: RGB, strength: number) {
  for (let y = 0; y < l.h; y++) {
    for (let x = 0; x < l.w; x++) {
      const i = y * l.w + x;
      const a = l.a[i];
      if (a <= 0.01) continue;
      const nx = x + dx;
      const ny = y + dy;
      const na = nx < 0 || ny < 0 || nx >= l.w || ny >= l.h ? 0 : l.a[ny * l.w + nx];
      const m = clamp(a - na) * strength;
      if (m <= 0) continue;
      l.rgb[i * 3] += color[0] * m * a;
      l.rgb[i * 3 + 1] += color[1] * m * a;
      l.rgb[i * 3 + 2] += color[2] * m * a;
    }
  }
}

/** Smooth filmic highlight roll-off: linear below the knee, asymptotic to 1 above. */
export function rolloff(v: number, knee = 0.72): number {
  if (v <= knee) return v < 0 ? 0 : v;
  return knee + (1 - knee) * (1 - Math.exp(-(v - knee) / (1 - knee)));
}

/**
 * Bloom: bright parts of the picture are blurred at three scales and added back.
 * Returns the bloom field at full size (interleaved rgb).
 */
export function bloomField(col: Float32Array, w: number, h: number, threshold = 0.82): Float32Array {
  const k = 4;
  const bright = new Float32Array(col.length);
  for (let i = 0; i < col.length; i += 3) {
    const l = Math.max(col[i], col[i + 1], col[i + 2]);
    const g = l > threshold ? (l - threshold) / (l + 0.25) : 0;
    bright[i] = col[i] * g;
    bright[i + 1] = col[i + 1] * g;
    bright[i + 2] = col[i + 2] * g;
  }
  const small = downsample(bright, w, h, 3, k);
  const out = new Float32Array(col.length);
  const scales: [number, number][] = [
    [3, 0.5],
    [9, 0.35],
    [24, 0.3],
  ];
  for (const [r, gain] of scales) {
    const b = blurChannels(small.data, small.w, small.h, 3, r, 2);
    addUpsampled(out, w, h, 3, b, small.w, small.h, gain);
  }
  return out;
}

/** Nearest depth byte grid from a float depth buffer, box-averaged down to `gw x gh`. */
export function depthGrid(dep: Float32Array, w: number, h: number, gw: number, gh: number): Uint8Array {
  const out = new Uint8Array(gw * gh);
  const sx = w / gw;
  const sy = h / gh;
  for (let y = 0; y < gh; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < gw; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let s = 0;
      let c = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
        s += dep[j * w + i];
        c++;
      }
      out[y * gw + x] = Math.round(clamp(s / c) * 255);
    }
  }
  return out;
}
