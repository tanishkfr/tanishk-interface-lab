/**
 * The built-in picture: an alpine lake at first light, built entirely in code, with an exact depth
 * map that comes from the same geometry as the colour.
 *
 * Nothing is loaded. The picture is assembled pixel by pixel at 1600 x 1000:
 *   sky with perspective-projected clouds  ->  five hazy mountain ranges  ->  sun, glow and rays
 *   ->  a lake that mirrors everything above it  ->  a wooded cape with its own reflection
 *   ->  soft-focus foreground (rocks, grass, a pine branch)  ->  bloom, grade, vignette, grain.
 *
 * Depth is written beside the colour and never guessed: every mountain range has its own depth and
 * a slope toward the viewer, the lake is a true ground plane (disparity falls off linearly with
 * height on screen), and foreground pieces carry the depth of the thing they are drawn from.
 * Depth: 1 is nearest, 0 is the far sky.
 */
import { hash01, mulberry32 } from "./rng.ts";
import {
  Noise,
  addUpsampled,
  blurLayer,
  bloomField,
  clamp,
  compositeLayer,
  depthGrid,
  layerFromBytes,
  mix,
  newLayer,
  over,
  ramp,
  rimLight,
  rolloff,
  sampleLayer,
  smooth,
  type Layer,
  type RGB,
} from "./scene-kit.ts";

export const SCENE_W = 1600;
export const SCENE_H = 1000;
export const SCENE_NAME = "First light over the lake";

/** Where the far shore meets the water, in pixels from the top. */
export const SHORE_Y = 640;
/** Depth of the water at the far shore and at the bottom edge of the frame. */
export const WATER_NEAR = 0.8;
export const WATER_FAR = 0.3;

/**
 * Depth of the lake surface at screen row `y`. A ground plane seen from a fixed height has
 * disparity proportional to the distance below its horizon line, so this is exactly linear.
 */
export function waterDepth(y: number): number {
  return WATER_FAR + ((y - SHORE_Y) / (SCENE_H - SHORE_Y)) * (WATER_NEAR - WATER_FAR);
}

/** Row of the lake surface that has a given depth (inverse of `waterDepth`). */
export function waterRowForDepth(d: number): number {
  return SHORE_Y + ((d - WATER_FAR) / (WATER_NEAR - WATER_FAR)) * (SCENE_H - SHORE_Y);
}

interface RangeDef {
  /** Depth of the skyline, and the extra depth reached at the foot of the range. */
  d: number;
  lean: number;
  base: number;
  peaks: readonly (readonly [number, number, number])[];
  detail: number;
  freq: number;
  jag: number;
  haze: number;
  snow: number;
  forest: number;
  seed: number;
}

/** Far to near. Each range sits in front of the last, so its depth is higher. */
export const RANGES: readonly RangeDef[] = [
  {
    d: 0.03, lean: 0.045, base: 482, detail: 44, freq: 0.0085, jag: 0, haze: 0.62, snow: 1, forest: 0, seed: 3,
    peaks: [[440, 250, 330], [850, 150, 210], [1250, 178, 270], [1570, 120, 170], [60, 120, 190]],
  },
  {
    d: 0.09, lean: 0.045, base: 528, detail: 30, freq: 0.013, jag: 0, haze: 0.5, snow: 0.5, forest: 0, seed: 7,
    peaks: [[720, 76, 310], [270, 62, 250], [1110, 100, 250], [1460, 84, 220]],
  },
  {
    d: 0.15, lean: 0.045, base: 572, detail: 22, freq: 0.019, jag: 3, haze: 0.38, snow: 0, forest: 0.6, seed: 12,
    peaks: [[190, 62, 300], [770, 46, 250], [1310, 72, 320]],
  },
  {
    d: 0.205, lean: 0.045, base: 606, detail: 15, freq: 0.03, jag: 7, haze: 0.27, snow: 0, forest: 1, seed: 19,
    peaks: [[110, 30, 300], [640, 36, 280], [1240, 42, 300], [1570, 26, 200]],
  },
  {
    d: 0.255, lean: 0.045, base: 630, detail: 8, freq: 0.05, jag: 11, haze: 0.16, snow: 0, forest: 1, seed: 26,
    peaks: [[420, 18, 300], [1100, 24, 420], [1500, 16, 250]],
  },
];

/** Depth of range `i` at a given fraction (0 at the skyline, 1 at the foot). */
export function rangeDepth(i: number, t: number): number {
  const r = RANGES[i];
  return r.d + r.lean * clamp(t);
}

const SUN_X = 1010;
const SUN_Y = 418;
const SUN_R = 22;
/** The geometric horizon the sky gradient is anchored to. */
const HORIZON = 575;

const lin = (a: RGB, b: RGB, t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

type Ctx = CanvasRenderingContext2D;

/** Skyline height of every range, one value per pixel column (plus one). Pure and deterministic. */
export function buildRidges(noise: Noise, width = SCENE_W): Float32Array[] {
  return RANGES.map((r, i) => {
    const top = new Float32Array(width + 1);
    for (let x = 0; x <= width; x++) {
      let pk = 0;
      for (const [cx, h, hw] of r.peaks) {
        const k = 1 - Math.abs(x - cx) / hw;
        if (k > 0) pk = Math.max(pk, h * Math.pow(k, 1.22));
      }
      const crag = noise.ridged(x * r.freq, r.seed * 1.7, 5) - 0.45;
      const fine = noise.fbm(x * r.freq * 5.3, r.seed + 4.2, 3) * 0.28;
      let y = r.base - pk - r.detail * (crag * (0.35 + pk / 220)) - r.detail * fine * 0.4;
      if (r.jag) {
        // conifers along the skyline: a sawtooth of random-height spires
        const s = x * 0.21;
        const cell = Math.floor(s);
        const f = s - cell;
        const tri = 1 - Math.abs(2 * f - 1);
        y -= r.jag * Math.pow(tri, 1.3) * (0.35 + 0.65 * hash01(cell, r.seed + i));
      }
      top[x] = y;
    }
    return top;
  });
}

/* ───────────────────────── sky ───────────────────────── */

const COOL_SKY: [number, RGB][] = [
  [0, [0.6, 0.6, 0.76]],
  [0.12, [0.48, 0.52, 0.72]],
  [0.3, [0.28, 0.38, 0.65]],
  [0.62, [0.12, 0.22, 0.46]],
  [1, [0.05, 0.11, 0.3]],
];
const WARM_SKY: [number, RGB][] = [
  [0, [1.0, 0.8, 0.56]],
  [0.1, [0.98, 0.66, 0.46]],
  [0.22, [0.86, 0.52, 0.52]],
  [0.4, [0.52, 0.42, 0.62]],
  [0.66, [0.2, 0.29, 0.55]],
  [1, [0.06, 0.12, 0.32]],
];

const sunDir = (x: number, y: number): [number, number] => {
  const dx = SUN_X - x;
  const dy = SUN_Y - y;
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
};

/** Additive glow of the low sun, in scene colour. */
function sunGlow(x: number, y: number, out: number[]) {
  const r = Math.hypot(x - SUN_X, (y - SUN_Y) * 1.18);
  const g1 = Math.exp(-r / 60) * 1.7;
  const g2 = Math.exp(-r / 240) * 0.6;
  const g3 = Math.exp(-r / 700) * 0.3;
  out[0] = 1.0 * (g1 + g2 + g3 * 0.95);
  out[1] = 0.82 * g1 + 0.6 * g2 + 0.48 * g3;
  out[2] = 0.58 * g1 + 0.34 * g2 + 0.2 * g3;
}

/* ───────────────────────── painting helpers ───────────────────────── */

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

const g255 = (d: number) => {
  const g = Math.round(clamp(d) * 255);
  return `rgb(${g},${g},${g})`;
};
const css = (c: ArrayLike<number>, a = 1) =>
  `rgba(${Math.round(clamp(c[0]) * 255)},${Math.round(clamp(c[1]) * 255)},${Math.round(clamp(c[2]) * 255)},${a})`;

/** Two canvases kept in step over one rectangle of the frame: colour, and grey depth. */
class Dual {
  readonly cc: Ctx;
  readonly dc: Ctx;
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  constructor(x0: number, y0: number, w: number, h: number) {
    this.x0 = x0;
    this.y0 = y0;
    this.w = w;
    this.h = h;
    this.cc = makeCanvas(w, h).getContext("2d", { willReadFrequently: true })!;
    this.dc = makeCanvas(w, h).getContext("2d", { willReadFrequently: true })!;
    this.cc.translate(-x0, -y0);
    this.dc.translate(-x0, -y0);
  }
  both(draw: (c: Ctx, depth: boolean) => void) {
    draw(this.cc, false);
    draw(this.dc, true);
  }
  layer(): Layer {
    const a = this.cc.getImageData(0, 0, this.w, this.h).data;
    const b = this.dc.getImageData(0, 0, this.w, this.h).data;
    return layerFromBytes(a, b, this.w, this.h, this.x0, this.y0);
  }
}

/* ───────────────────────── the scene ───────────────────────── */

export interface SampleScene {
  color: HTMLCanvasElement;
  /** Depth grid, one byte per pixel, 255 = near. */
  depth: Uint8Array;
  depthW: number;
  depthH: number;
  name: string;
  /** Haze colour that suits this picture. */
  fog: string;
}

let cached: SampleScene | null = null;

/** Builds the sample picture once per page and keeps it; later calls are free. */
export function drawSampleScene(depthGridMax = 800): SampleScene {
  const k = Math.min(1, depthGridMax / Math.max(SCENE_W, SCENE_H));
  if (cached && cached.depthW === Math.max(1, Math.round(SCENE_W * k))) return cached;
  cached = buildScene(depthGridMax);
  return cached;
}

function buildScene(depthGridMax: number): SampleScene {
  const prof = (globalThis as { __sceneProf?: (n: string) => void }).__sceneProf;
  const lap = (n: string) => prof?.(n);
  const W = SCENE_W;
  const H = SCENE_H;
  const N = W * H;
  const col = new Float32Array(N * 3);
  const dep = new Float32Array(N);
  const noise = new Noise(2718);
  const tops = buildRidges(noise);
  const glow = [0, 0, 0];

  /* ───── clouds, evaluated on a half-resolution grid and sampled bilinearly ───── */
  const GW = W / 2 + 2;
  const GH = SHORE_Y / 2 + 2;
  const cloudGrid = new Float32Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) {
    const y = gy * 2;
    const s = Math.max(0.07, (HORIZON - y) / H + 0.02);
    const v = 1 / s;
    const band = smooth(0.0, 0.34, s) * (1 - smooth(0.42, 0.62, s) * 0.8);
    for (let gx = 0; gx < GW; gx++) {
      const x = gx * 2;
      // project onto a cloud plane overhead: features squash toward the horizon
      const u = (x - W * 0.5) / (H * s);
      const wx = noise.fbm(u * 0.35 + 3.1, v * 0.5, 2) * 0.9;
      const wy = noise.fbm(u * 0.35 + 9.4, v * 0.5 + 4.7, 2) * 0.6;
      const base = noise.fbm(u * 0.62 + wx, v * 1.5 + wy, 5, 0.52);
      const streak = noise.fbm(u * 0.22 + wx * 0.5, v * 3.2 + wy, 3, 0.55);
      const f = base * 0.85 + streak * 0.35 + band * 0.5 - 0.28;
      cloudGrid[gy * GW + gx] = smooth(0.04, 0.5, f);
    }
  }
  const cloudAt = (x: number, y: number) => {
    const fx = clamp(x / 2, 0, GW - 1.001);
    const fy = clamp(y / 2, 0, GH - 1.001);
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const i = y0 * GW + x0;
    const a = cloudGrid[i] * (1 - tx) + cloudGrid[i + 1] * tx;
    const b = cloudGrid[i + GW] * (1 - tx) + cloudGrid[i + GW + 1] * tx;
    return a * (1 - ty) + b * ty;
  };

  /* ───── sky and mountains ───── */
  const cool = [0, 0, 0];
  const warm = [0, 0, 0];
  const skyAt = (x: number, y: number, out: number[], withClouds: boolean) => {
    const t = clamp((HORIZON - y) / HORIZON);
    ramp(COOL_SKY, t, cool);
    ramp(WARM_SKY, t, warm);
    const w = Math.exp(-Math.pow((x - SUN_X) / 600, 2));
    for (let k = 0; k < 3; k++) out[k] = cool[k] + (warm[k] - cool[k]) * w;
    sunGlow(x, y, glow);
    out[0] += glow[0] * 0.5;
    out[1] += glow[1] * 0.5;
    out[2] += glow[2] * 0.5;
    if (withClouds) {
      const dens = cloudAt(x, y);
      if (dens > 0.004) {
        // light from the sun reaches each cloud through its own thickness
        const [dx, dy] = sunDir(x, y);
        const toward = cloudAt(x + dx * 22, y + dy * 16);
        const edge = clamp(0.5 + (dens - toward) * 2.6);
        const prox = Math.exp(-Math.hypot(x - SUN_X, y - SUN_Y) / 620);
        const lit = clamp(0.2 + 0.62 * (1 - toward) + 0.5 * edge * (1 - dens * 0.6));
        // shadow side: dusty violet; sunlit side: gold to rose depending on sun proximity
        const sh0 = 0.32 + 0.1 * (1 - t);
        const shade: RGB = [sh0 + 0.1, sh0 * 0.86 + 0.04, sh0 * 1.1 + 0.12];
        const lc: RGB = [1.02, 0.74 + 0.16 * prox, 0.56 + 0.2 * prox];
        const rose: RGB = [0.94, 0.58, 0.62];
        const litCol = lin(rose, lc, clamp(prox * 1.6));
        const cc = lin(shade, litCol, lit);
        const a = clamp(dens * 0.95);
        const m = 0.7 + 0.5 * prox;
        out[0] += (cc[0] * m - out[0]) * a;
        out[1] += (cc[1] * m - out[1]) * a;
        out[2] += (cc[2] * m - out[2]) * a;
      }
    }
    // the sun itself, far brighter than anything else in the frame
    const r = Math.hypot(x - SUN_X, y - SUN_Y);
    if (r < SUN_R + 4) {
      const disc = smooth(SUN_R + 3, SUN_R - 3, r);
      out[0] += disc * 6;
      out[1] += disc * 5.4;
      out[2] += disc * 4.4;
    }
  };

  // haze in front of a mountain: cool lilac away from the sun, gold toward it
  const hazeAt = (x: number, y: number, out: number[]) => {
    const w = Math.exp(-Math.pow((x - SUN_X) / 540, 2));
    const up = smooth(300, 600, y);
    const bright = 0.86 + 0.14 * up;
    out[0] = mix(0.6, 1.0, w) * bright;
    out[1] = mix(0.6, 0.76, w) * bright;
    out[2] = mix(0.78, 0.56, w) * bright;
    sunGlow(x, y, glow);
    const k = 0.45 * Math.exp(-Math.hypot(x - SUN_X, (y - SUN_Y) * 0.6) / 300);
    out[0] += glow[0] * k;
    out[1] += glow[1] * k;
    out[2] += glow[2] * k;
  };

  const LX = 0.74;
  const LY = -0.34;
  const LZ = 0.58;
  const ll = Math.hypot(LX, LY, LZ);
  const lxn = LX / ll;
  const lyn = LY / ll;
  const lzn = LZ / ll;
  const AMB: RGB = [0.26, 0.34, 0.58];
  const KEY: RGB = [1.0, 0.64, 0.4];
  const col3 = [0, 0, 0];
  const haze = [0, 0, 0];

  for (let y = 0; y < SHORE_Y; y++) {
    for (let x = 0; x < W; x++) {
      let ri = -1;
      for (let i = RANGES.length - 1; i >= 0; i--) {
        if (y >= tops[i][x]) {
          ri = i;
          break;
        }
      }
      const px = y * W + x;
      if (ri < 0) {
        skyAt(x, y, col3, true);
        col[px * 3] = col3[0];
        col[px * 3 + 1] = col3[1];
        col[px * 3 + 2] = col3[2];
        dep[px] = 0;
        continue;
      }
      const R = RANGES[ri];
      const top = tops[ri][x];
      const u = y - top;
      const foot = SHORE_Y + 8 - top;
      const t = clamp(u / Math.max(40, foot));
      hazeAt(x, y, haze);

      // a lit surface: the gradient of a ridged height field gives the facets their normals
      const f = 0.0075 + ri * 0.0024;
      const ox = ri * 41.3;
      const oy = ri * 17.9;
      const h0 = noise.ridged(x * f + ox, y * f * 0.8 + oy, 4);
      const hx = noise.ridged((x + 1.7) * f + ox, y * f * 0.8 + oy, 4);
      const hy = noise.ridged(x * f + ox, (y + 1.7) * f * 0.8 + oy, 4);
      const S = 1.5 / f;
      const gx = ((hx - h0) / 1.7) * S;
      const gy = ((hy - h0) / 1.7) * S;
      const nl = 1 / Math.hypot(gx, gy, 1);
      const ndl = clamp((-gx * lxn - gy * lyn + lzn) * nl);
      // the broad shape of the ridge decides which side of a peak faces the sun
      const slope = (tops[ri][Math.min(W, x + 30)] - tops[ri][Math.max(0, x - 30)]) / 60;
      const macro = clamp(slope * 0.9, -1, 1);
      const sunSide = Math.exp(-Math.pow((x - SUN_X) / 700, 2));
      const key = clamp(ndl * 1.25 - 0.25 + macro * 0.38) * (0.55 + 0.45 * sunSide);
      const amb = 0.5 + 0.5 * clamp(nl);

      // albedo: stone, snow high up, forest low down
      const fine = 0.8 + 0.2 * noise.fbm(x * 0.05 + ri * 3, y * 0.04, 3);
      let ar = 0.36 * fine;
      let ag = 0.31 * fine;
      let ab = 0.3 * fine;
      if (R.snow > 0) {
        const line = 332 + ri * 95 + noise.fbm(x * 0.012, ri * 5, 4) * 60 + (h0 - 0.4) * 110;
        const sn = smooth(line + 36, line - 26, y) * R.snow * (0.5 + 0.5 * smooth(0.15, 0.6, h0));
        ar = mix(ar, 0.9, sn);
        ag = mix(ag, 0.92, sn);
        ab = mix(ab, 0.98, sn);
      }
      if (R.forest > 0) {
        const fn = 0.55 + 0.45 * noise.fbm(x * 0.22, y * 0.3, 3);
        const k = R.forest * smooth(0.0, 0.16, t) * (ri === 2 ? 0.7 : 0.95);
        ar = mix(ar, 0.07 * fn + 0.03, k);
        ag = mix(ag, 0.11 * fn + 0.04, k);
        ab = mix(ab, 0.1 * fn + 0.045, k);
      }
      const ka = amb * 0.55;
      const kk = key * 1.7;
      let r0 = ar * (AMB[0] * ka + KEY[0] * kk);
      let g0 = ag * (AMB[1] * ka + KEY[1] * kk);
      let b0 = ab * (AMB[2] * ka + KEY[2] * kk);

      // sunlit rim along the skyline
      const rim = Math.exp(-u / 5) * (0.1 + 0.9 * sunSide) * (0.5 + 0.5 * R.haze);
      r0 += rim * 0.9;
      g0 += rim * 0.55;
      b0 += rim * 0.28;

      // aerial perspective: farther ranges sink into the haze
      let fogK = R.haze * (0.8 + 0.2 * (1 - t));
      // valley mist pools where this range meets the one in front of it
      const front = ri > 0 ? tops[ri - 1][x] : SHORE_Y;
      const gap = front - y;
      if (gap >= 0) {
        const m = Math.exp(-gap / (30 + 20 * (4 - ri))) * (0.5 + 0.5 * noise.fbm(x * 0.0035 + ri * 7, 1.3, 2));
        fogK = mix(fogK, 1, clamp(m * 0.8));
      }
      fogK = clamp(fogK);
      col[px * 3] = mix(r0, haze[0], fogK);
      col[px * 3 + 1] = mix(g0, haze[1], fogK);
      col[px * 3 + 2] = mix(b0, haze[2], fogK);
      dep[px] = rangeDepth(ri, t);
    }
  }
  lap("sky+mountains");

  /* ───── crepuscular rays: broad beams from behind the peaks, on a half-resolution grid ───── */
  {
    const rayN = new Noise(99);
    const rw = W / 2;
    const rh = H / 2;
    const small = new Float32Array(rw * rh * 3);
    for (let y = 0; y < SHORE_Y / 2; y++) {
      for (let x = 0; x < rw; x++) {
        const fx = x * 2;
        const fy = y * 2;
        const dx = fx - SUN_X;
        const dy = fy - SUN_Y;
        const r = Math.hypot(dx, dy);
        if (r < SUN_R) continue;
        const th = Math.atan2(dy, dx);
        const a = rayN.n2(th * 8.5, 2.3) * 1.0 + rayN.n2(th * 21, 7.7) * 0.65 + rayN.n2(th * 55, 1.1) * 0.22;
        const ray = Math.pow(smooth(0.05, 0.95, 0.5 + a * 0.85), 2.1);
        const fall = Math.exp(-r / 620) * 0.8 + 0.2 / (1 + r / 300);
        // light is stronger low in the sky where the air is thick
        const air = 0.35 + 0.65 * smooth(100, SHORE_Y, fy);
        const dd = dep[fy * W + fx];
        const through = 1 - smooth(0.0, 0.3, dd) * 0.65;
        const k = ray * fall * air * through * 0.3;
        const o = (y * rw + x) * 3;
        small[o] = k;
        small[o + 1] = k * 0.72;
        small[o + 2] = k * 0.42;
      }
    }
    addUpsampled(col, W, H, 3, small, rw, rh, 1);
  }
  lap("rays");

  /* ───── low mist along the far shore ───── */
  for (let y = SHORE_Y - 70; y < SHORE_Y + 50; y++) {
    for (let x = 0; x < W; x++) {
      const nz = 0.55 + 0.45 * noise.fbm(x * 0.004, y * 0.02 + 40, 2);
      const m = Math.exp(-Math.pow((y - SHORE_Y + 6) / 24, 2)) * 0.55 * nz;
      hazeAt(x, SHORE_Y - 10, haze);
      const px = y * W + x;
      col[px * 3] = mix(col[px * 3], haze[0] * 1.02, m);
      col[px * 3 + 1] = mix(col[px * 3 + 1], haze[1], m);
      col[px * 3 + 2] = mix(col[px * 3 + 2], haze[2], m);
    }
  }
  lap("mist");

  /* ───── wooded points, drawn as layers so the lake can mirror them ───── */
  const capes: CapeDef[] = [
    { x0: -40, x1: 720, foot: 736, peak: 1, seed: 5, tall: 250, small: 60, haze: 0.08, bank: true },
    { x0: 1090, x1: 1470, foot: 692, peak: 0.6, seed: 9, tall: 70, small: 24, haze: 0.14, bank: false },
  ];
  const capeLayers = capes.map((cp) => ({ layer: drawCape(cp, noise), foot: cp.foot }));
  lap("capes");

  /* ───── the lake ───── */
  paintWater(col, dep, noise, capeLayers);
  lap("water");

  for (const c of capeLayers) compositeLayer(col, dep, W, c.layer, 0.6);
  lap("cape composite");

  /* ───── foreground ───── */
  {
    const rocks = paintRocks(noise);
    // the rocks cast a soft dark pool onto the water around them
    const shadow = blurLayer(rocks, 9, W, H, 2);
    for (let y = 0; y < shadow.h; y++) {
      const fy = y + shadow.y0;
      if (fy < SHORE_Y + 40) continue;
      for (let x = 0; x < shadow.w; x++) {
        const a = shadow.a[y * shadow.w + x];
        if (a <= 0.01) continue;
        const i = fy * W + x + shadow.x0;
        const k = 1 - 0.55 * Math.min(1, a * 1.6);
        col[i * 3] *= k;
        col[i * 3 + 1] *= k;
        col[i * 3 + 2] *= k;
      }
    }
    compositeLayer(col, dep, W, blurLayer(rocks, 2, W, H, 3), 0.7);
    compositeLayer(col, dep, W, blurLayer(paintGrass(0), 1, W, H, 2), 0.6);
    compositeLayer(col, dep, W, blurLayer(paintMotes(), 1, W, H, 2), 0.3);
    compositeLayer(col, dep, W, blurLayer(paintGrass(1), 6, W, H, 3), 0.55);
    compositeLayer(col, dep, W, blurLayer(paintBranch(), 7, W, H, 3), 0.55);
  }
  lap("foreground");

  /* ───── photographic finish ───── */
  const bloom = bloomField(col, W, H, 0.78);
  const out = makeCanvas(W, H);
  const octx = out.getContext("2d")!;
  const img = octx.createImageData(W, H);
  const px8 = img.data;
  const grain = mulberry32(4242);
  const vigX = W * 0.5;
  const vigY = H * 0.5;
  for (let y = 0; y < H; y++) {
    const ny = (y - vigY) / vigY;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const nx = (x - vigX) / vigX;
      let r = col[i * 3] + bloom[i * 3] * 0.55;
      let g = col[i * 3 + 1] + bloom[i * 3 + 1] * 0.55;
      let b = col[i * 3 + 2] + bloom[i * 3 + 2] * 0.55;
      // soft highlight roll-off on luminance, with hot values bleaching toward white
      const m = Math.max(r, g, b);
      if (m > 0.72) {
        const k = rolloff(m) / m;
        const hot = clamp((m - 1) * 0.5);
        r = r * k + (1 - r * k) * hot * 0.55;
        g = g * k + (1 - g * k) * hot * 0.55;
        b = b * k + (1 - b * k) * hot * 0.55;
      }
      // gentle S-curve and a teal-and-orange split: cool shadows, warm highlights
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const s = (l - 0.5) * 0.16 * (1 - Math.abs(2 * l - 1));
      const sh = 1 - smooth(0.0, 0.45, l);
      const hi = smooth(0.5, 1, l);
      r = r + s + sh * -0.006 + hi * 0.012;
      g = g + s + sh * 0.006;
      b = b + s + sh * 0.02 - hi * 0.012;
      // vignette
      const v = 1 - 0.34 * smooth(0.45, 1.35, nx * nx * 0.85 + ny * ny * 1.1);
      r *= v;
      g *= v;
      b *= v;
      // film grain, strongest in the mid-tones
      const gr = (grain() + grain() + grain() - 1.5) * 0.026 * (0.5 + 1.2 * l * (1 - l) * 2);
      const o = i * 4;
      px8[o] = Math.round(clamp(r + gr) * 255);
      px8[o + 1] = Math.round(clamp(g + gr) * 255);
      px8[o + 2] = Math.round(clamp(b + gr) * 255);
      px8[o + 3] = 255;
    }
  }
  lap("finish");
  octx.putImageData(img, 0, 0);

  const k = Math.min(1, depthGridMax / Math.max(W, H));
  const gw = Math.max(1, Math.round(W * k));
  const gh = Math.max(1, Math.round(H * k));
  const depth = depthGrid(dep, W, H, gw, gh);
  return { color: out, depth, depthW: gw, depthH: gh, name: SCENE_NAME, fog: "#d6a493" };
}

/* ───────────────────────── trees and the cape ───────────────────────── */

interface CapeDef {
  x0: number;
  x1: number;
  foot: number;
  peak: number;
  seed: number;
  tall: number;
  small: number;
  haze: number;
  /** true: the land rises at its left edge, as a bank running out of frame */
  bank: boolean;
}

/** One conifer, painted into a layer with a ragged, drooping-skirt silhouette. */
function plantFir(
  layer: Layer,
  noise: Noise,
  cx: number,
  base: number,
  h: number,
  seed: number,
  tone: number,
  depthV: number,
  hazeK: number,
) {
  const rnd = mulberry32(seed);
  const hw = h * (0.15 + rnd() * 0.06);
  const levels = Math.max(5, Math.round(h / 12));
  const tierW = new Float32Array(levels + 2);
  for (let i = 0; i < tierW.length; i++) tierW[i] = 0.84 + rnd() * 0.32;
  const sway = (rnd() - 0.5) * h * 0.06;
  const top = base - h;
  const x0 = Math.max(layer.x0, Math.floor(cx - hw * 1.3 - 6));
  const x1 = Math.min(layer.x0 + layer.w, Math.ceil(cx + hw * 1.3 + 6));
  const y0 = Math.max(layer.y0, Math.floor(top - 4));
  const y1 = Math.min(layer.y0 + layer.h, Math.ceil(base + 3));
  const sd = seed * 0.37;
  const dark: RGB = [0.03 + 0.018 * tone, 0.058 + 0.022 * tone, 0.07 + 0.026 * tone];
  const hz: RGB = [0.74, 0.55, 0.55];
  const fuzzK = 0.5 + h / 120;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const dx = x - cx - sway * (1 - (y - top) / h);
      const adx = Math.abs(dx);
      // skirts hang: the tier boundaries slope down as they leave the trunk
      const yy = y - adx * 0.2;
      const t = (yy - top) / h;
      if (t < -0.02 || t > 1.02) continue;
      const tc = clamp(t);
      const ts = tc * levels;
      const tier = Math.floor(ts);
      const f = ts - tier;
      const skirt = 0.56 + 0.44 * Math.pow(f, 0.55);
      const env = Math.pow(tc, 0.8);
      const fuzz = noise.n2(x * 0.3 + sd, y * 0.3) * fuzzK + noise.n2(x * 0.9, y * 0.9 + sd) * 0.9;
      const half = hw * env * skirt * tierW[tier] + 0.9;
      const e = adx - half - fuzz;
      if (e > 1.2) continue;
      let a = smooth(1.2, -1.0, e);
      // needle gaps, more open at the edges
      const edgeK = smooth(0.4, 1, adx / half);
      a *= 1 - 0.3 * edgeK * smooth(0.0, 0.7, noise.n2(x * 0.55 + sd, y * 0.5));
      if (a <= 0.01) continue;
      const clump = 0.82 + 0.5 * noise.n2(x * 0.12 + sd, y * 0.14);
      const shade = (0.7 + 0.3 * (1 - tc)) * clump;
      const r = (dark[0] * shade) * (1 - hazeK) + hz[0] * hazeK;
      const g = (dark[1] * shade) * (1 - hazeK) + hz[1] * hazeK;
      const b = (dark[2] * shade) * (1 - hazeK) + hz[2] * hazeK;
      over(layer, (y - layer.y0) * layer.w + (x - layer.x0), r, g, b, a, depthV);
    }
  }
}

function drawCape(cp: CapeDef, noise: Noise): Layer {
  const W = SCENE_W;
  const H = SCENE_H;
  const y0 = 380;
  const layer = newLayer(0, y0, W, H - y0);
  const rnd = mulberry32(cp.seed * 101 + 7);
  const base = cp.foot;
  const depthFoot = waterDepth(base);
  const span = cp.x1 - cp.x0;
  const mound = (x: number) => {
    const t = (x - cp.x0) / span;
    const env = cp.bank ? 1 : smooth(0, 0.22, t) * smooth(1, 0.7, t);
    const body = 46 * Math.exp(-Math.pow((t - 0.2) / 0.34, 2)) + 22 * Math.exp(-Math.pow((t - 0.5) / 0.3, 2));
    const bank = cp.bank ? 150 * smooth(0.28, 0, t) : 0;
    const taper = cp.bank ? smooth(1, 0.82, t) : 1;
    return ((body + bank) * cp.peak * env + 3 + noise.fbm(x * 0.012, cp.seed, 3) * 9 * cp.peak * env) * taper * env;
  };
  // ground: a dark, damp bank with a few mossy highlights
  for (let x = Math.max(0, cp.x0); x < Math.min(W, cp.x1); x++) {
    const top = base - mound(x);
    for (let y = Math.floor(top) - 1; y < base + 4; y++) {
      const a = smooth(top + 1.2, top - 1.2, y) * smooth(base + 4, base + 1, y);
      if (a <= 0) continue;
      const tx = 0.7 + 0.5 * noise.fbm(x * 0.05, y * 0.08, 3);
      const k = 0.032 * tx;
      over(layer, (y - layer.y0) * layer.w + x, k * 0.9, k * 1.5, k * 1.6, a, depthFoot - 0.015 + 0.03 * smooth(top, base, y));
    }
  }
  // trees: a back row (hazier, smaller) then a front row
  const rows = [
    { n: Math.round(span / 14), hk: 0.2, tone: 1.2, lift: 14, scale: 0.78 },
    { n: Math.round(span / 20), hk: 0.0, tone: 0.5, lift: 0, scale: 1 },
  ];
  for (const row of rows) {
    const items: { x: number; h: number; by: number; s: number }[] = [];
    for (let i = 0; i < row.n; i++) {
      const x = cp.x0 + 10 + rnd() * (span - 20);
      const t = (x - cp.x0) / span;
      const hh =
        (cp.small + (cp.tall - cp.small) * Math.pow(smooth(0.95, 0.0, t), 1.25)) * (0.55 + rnd() * 0.6) * row.scale;
      const by = base - mound(x) + 8 - row.lift * (cp.peak > 0.7 ? 1 : 0.4) + rnd() * 6;
      items.push({ x, h: hh, by, s: Math.floor(rnd() * 1e6) });
    }
    items.sort((a, b) => a.by - b.by);
    for (const it of items) {
      // trees stand at their own row of the lake plane
      const dv = waterDepth(base - row.lift * 0.3 + (it.by - (base - mound(it.x))) * 0.4);
      plantFir(layer, noise, it.x, it.by, it.h, it.s, row.tone + rnd() * 0.5, dv, clamp(cp.haze + row.hk));
    }
  }
  // sun-side rim light, then ground mist hugging the foot
  rimLight(layer, 3, -2, [1.0, 0.64, 0.34], 0.85 * (1 - cp.haze));
  const n = layer.w * layer.h;
  for (let i = 0; i < n; i++) {
    const a = layer.a[i];
    if (a <= 0) continue;
    const y = Math.floor(i / layer.w) + layer.y0;
    const m = smooth(base - 90, base + 6, y) * 0.5 * (0.6 + 0.4 * noise.fbm((i % layer.w) * 0.006, y * 0.03, 2));
    if (m > 0) {
      layer.rgb[i * 3] += a * m * 0.8;
      layer.rgb[i * 3 + 1] += a * m * 0.58;
      layer.rgb[i * 3 + 2] += a * m * 0.5;
    }
  }
  return layer;
}

/* ───────────────────────── water ───────────────────────── */

function paintWater(
  col: Float32Array,
  dep: Float32Array,
  noise: Noise,
  capes: { layer: Layer; foot: number }[],
) {
  const W = SCENE_W;
  const H = SCENE_H;
  const body: RGB = [0.04, 0.1, 0.14];
  const glitterN = new Noise(555);
  const rows = H - SHORE_Y;
  const dxMap = new Float32Array(W * rows);
  const smp = [0, 0, 0, 0];
  for (let y = SHORE_Y; y < H; y++) {
    const t = (y - SHORE_Y) / rows;
    const dy = y - SHORE_Y;
    const dd = waterDepth(y);
    // ripple strength grows toward the viewer
    const amp = 0.7 + 7 * t * t + 2 * t;
    const blurY = 0.6 + 6 * t;
    const fres = mix(0.97, 0.52, Math.pow(t, 0.8));
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const rip = noise.fbm(x * 0.006 + 20, y * 0.35, 2);
      const rip2 = noise.n2(x * 0.03, y * 0.8 + 5);
      const dx = (rip * 6 + rip2 * 2.5) * amp;
      dxMap[(y - SHORE_Y) * W + x] = dx;
      // sunlight on the water: a column of glitter under the sun
      const wdt = 24 + 320 * t * t + 90 * t;
      const gx = (x - (SUN_X + noise.n2(y * 0.01, 4) * 34)) / wdt;
      const path = Math.exp(-gx * gx);
      let sr = 0;
      let sg = 0;
      let sb = 0;
      const spacing = blurY * (1 + 2.5 * path);
      for (let k = -2; k <= 2; k++) {
        let sy = SHORE_Y - 1 - dy + k * spacing + rip2 * 0.5 * amp;
        sy = clamp(sy, 0, SHORE_Y - 1);
        const sx = clamp(x + dx, 0, W - 1);
        const x0 = Math.floor(sx);
        const x1 = Math.min(W - 1, x0 + 1);
        const fx = sx - x0;
        const y0 = Math.floor(sy);
        const o0 = (y0 * W + x0) * 3;
        const o1 = (y0 * W + x1) * 3;
        const wgt = k === 0 ? 0.3 : 0.175;
        // the mirrored sun is tamed; the glitter below carries the highlight
        sr += Math.min(2.4, col[o0] * (1 - fx) + col[o1] * fx) * wgt;
        sg += Math.min(2.4, col[o0 + 1] * (1 - fx) + col[o1 + 1] * fx) * wgt;
        sb += Math.min(2.4, col[o0 + 2] * (1 - fx) + col[o1 + 2] * fx) * wgt;
      }
      // wavelets: thin horizontal streaks that catch and lose light
      const streak = noise.fbm(x * 0.012 + 3, y * 0.9, 2) * 0.5 + noise.n2(x * 0.05, y * 1.7) * 0.5;
      const lum = 1 + streak * (0.22 + 0.6 * t);
      let r = (body[0] + (sr * lum - body[0]) * fres) * 0.94;
      let g = (body[1] + (sg * lum - body[1]) * fres) * 0.94;
      let b = (body[2] + (sb * lum - body[2]) * fres) * 0.96;
      if (path > 0.004) {
        const sp = glitterN.n2(x * 0.045 + 100, y * 0.75) * 0.8 + glitterN.n2(x * 0.13, y * 2.1 + 7) * 0.5;
        const s = Math.pow(clamp(sp * 1.5 + 0.18), 2.8) * path * (0.6 + 1.5 * (1 - t * 0.55));
        r += s * 2.3;
        g += s * 1.6;
        b += s * 0.85;
      }
      col[i * 3] = r;
      col[i * 3 + 1] = g;
      col[i * 3 + 2] = b;
      dep[i] = dd;
    }
  }
  // reflection of each point of land, mirrored about its own foot
  for (const { layer, foot } of capes) {
    for (let y = foot; y < H; y++) {
      const dy = y - foot;
      const t = (y - SHORE_Y) / rows;
      const blurY = 0.8 + 5 * t;
      for (let x = 0; x < W; x++) {
        const dx = dxMap[(y - SHORE_Y) * W + x];
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sa = 0;
        for (let k = -2; k <= 2; k++) {
          const sy = Math.round(foot - 1 - dy + k * blurY);
          sampleLayer(layer, Math.round(x + dx), sy, smp);
          const wgt = k === 0 ? 0.3 : 0.175;
          sr += smp[0] * wgt;
          sg += smp[1] * wgt;
          sb += smp[2] * wgt;
          sa += smp[3] * wgt;
        }
        if (sa <= 0.002) continue;
        const k = 0.8 * (1 - 0.35 * t);
        const i = y * W + x;
        col[i * 3] = col[i * 3] * (1 - sa * k) + sr * k;
        col[i * 3 + 1] = col[i * 3 + 1] * (1 - sa * k) + sg * k;
        col[i * 3 + 2] = col[i * 3 + 2] * (1 - sa * k) + sb * k;
      }
    }
  }
}

/* ───────────────────────── foreground ───────────────────────── */

interface RockDef {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
  d: number;
  seed: number;
  moss: number;
}

const ROCKS: RockDef[] = [
  { cx: 70, cy: 860, rx: 190, ry: 120, rot: -0.2, d: 0.83, seed: 1, moss: 0.4 },
  { cx: 1190, cy: 1020, rx: 120, ry: 50, rot: -0.05, d: 0.88, seed: 5, moss: 0.4 },
  { cx: 300, cy: 975, rx: 330, ry: 175, rot: 0.06, d: 0.9, seed: 2, moss: 0.6 },
  { cx: 640, cy: 1010, rx: 170, ry: 78, rot: -0.08, d: 0.91, seed: 3, moss: 0.3 },
  { cx: 1520, cy: 1000, rx: 250, ry: 100, rot: 0.1, d: 0.93, seed: 4, moss: 0.5 },
];

function paintRocks(noise: Noise): Layer {
  const W = SCENE_W;
  const H = SCENE_H;
  const layer = newLayer(0, 700, W, H - 700);
  const LXr = 0.62;
  const LYr = -0.38;
  const LZr = 0.68;
  const ll = Math.hypot(LXr, LYr, LZr);
  const Lx = LXr / ll;
  const Ly = LYr / ll;
  const Lz = LZr / ll;
  for (const rk of ROCKS) {
    const cs = Math.cos(rk.rot);
    const sn = Math.sin(rk.rot);
    const x0 = Math.max(0, Math.floor(rk.cx - rk.rx * 1.3));
    const x1 = Math.min(W, Math.ceil(rk.cx + rk.rx * 1.3));
    const y0 = Math.max(layer.y0, Math.floor(rk.cy - rk.ry * 1.3));
    const y1 = Math.min(H, Math.ceil(rk.cy + rk.ry * 1.3));
    const bw = x1 - x0;
    const bh = y1 - y0;
    const sd = rk.seed * 13.7;
    // height of the rock on a pixel grid, so normals come from neighbours instead of re-evaluating
    const hgt = new Float32Array(bw * bh).fill(-1);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const dx = x - rk.cx;
        const dy = y - rk.cy;
        const u = (dx * cs + dy * sn) / rk.rx;
        const v = (-dx * sn + dy * cs) / rk.ry;
        // a squared-off dome, broken by large fractures
        const q = Math.pow(Math.abs(u), 2.5) + Math.pow(Math.abs(v), 2.5);
        const warp = 1 + 0.34 * noise.fbm(x * 0.0075 + sd, y * 0.0075, 3) + 0.1 * noise.ridged(x * 0.02 + sd, y * 0.02, 3);
        const e = q * warp;
        if (e >= 1.3) continue;
        if (e >= 1) {
          hgt[(y - y0) * bw + (x - x0)] = -(e - 1) * 0.4;
          continue;
        }
        const dome = Math.sqrt(1 - e);
        const crack = noise.ridged(x * 0.016 + sd * 2, y * 0.021 + sd, 4);
        const strata = noise.ridged(x * 0.004 + sd, y * 0.05 + sd * 3, 2);
        hgt[(y - y0) * bw + (x - x0)] = dome * 0.74 + crack * 0.17 + strata * 0.06 + 0.04;
      }
    }
    const at = (x: number, y: number) => {
      const cx = Math.min(bw - 1, Math.max(0, x));
      const cy = Math.min(bh - 1, Math.max(0, y));
      const v = hgt[cy * bw + cx];
      return v < 0 ? 0 : v;
    };
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const lx = x - x0;
        const ly = y - y0;
        const h0 = hgt[ly * bw + lx];
        if (h0 < -0.12) continue;
        const cov = h0 >= 0 ? 1 : clamp((h0 + 0.12) / 0.12);
        if (cov <= 0) continue;
        // normal from the height field, with fine grit added on top
        const grit = noise.n2(x * 0.18 + sd, y * 0.18) * 0.012 + noise.n2(x * 0.5, y * 0.5 + sd) * 0.005;
        const gx = (at(lx + 1, ly) - at(lx - 1, ly)) * 0.5 + grit;
        const gy = (at(lx, ly + 1) - at(lx, ly - 1)) * 0.5 - grit * 0.7;
        const K = 5.5;
        const nz = 1 / Math.hypot(gx * K, gy * K, 1);
        const nx = -gx * K * nz;
        const ny = -gy * K * nz;
        const ndl = nx * Lx + ny * Ly + nz * Lz;
        const wrap = clamp((ndl + 0.35) / 1.35);
        // albedo: warm grey stone, lichen, damp and dark near the water
        const tex = 0.55 + 0.45 * noise.fbm(x * 0.03 + sd, y * 0.03, 3);
        const lichen = smooth(0.12, 0.45, noise.fbm(x * 0.07 + sd * 3, y * 0.07, 3));
        const damp = smooth(rk.cy - rk.ry * 0.1, rk.cy + rk.ry * 0.9, y);
        const moss = smooth(0.3, 0.8, noise.fbm(x * 0.02 + sd * 5, y * 0.03, 3) + (0.62 - nz * 0.5) * rk.moss);
        let ar = 0.27 * tex - damp * 0.05;
        let ag = 0.235 * tex - damp * 0.05;
        let ab = 0.21 * tex - damp * 0.04;
        ar = mix(ar, 0.4, lichen * 0.25);
        ag = mix(ag, 0.38, lichen * 0.25);
        ab = mix(ab, 0.18, lichen * 0.25);
        ar = mix(ar, 0.12, moss * 0.55);
        ag = mix(ag, 0.2, moss * 0.55);
        ab = mix(ab, 0.05, moss * 0.55);
        // cool sky fill from above, strong warm key from the low sun, and a hard rim on lit edges
        const up = 0.5 + 0.5 * -ny;
        const rim = Math.pow(1 - nz, 2.0) * clamp(0.3 + nx * 1.2 - ny * 0.5);
        const key = Math.pow(wrap, 1.4) * 1.4;
        const r = ar * (0.16 + 0.55 * up * 0.6 + key) + rim * 1.15 + (1 - wrap) * 0.012;
        const g = ag * (0.2 + 0.6 * up * 0.65 + key * 0.8) + rim * 0.66 + (1 - wrap) * 0.03;
        const b = ab * (0.3 + 0.7 * up * 0.9 + key * 0.55) + rim * 0.3 + (1 - wrap) * 0.06;
        const dv = rk.d + 0.06 * clamp(h0);
        over(layer, (y - layer.y0) * layer.w + x, r, g, b, cov, dv);
      }
    }
  }
  return layer;
}

function paintGrass(pass: 0 | 1): Layer {
  const W = SCENE_W;
  const H = SCENE_H;
  const y0 = pass ? 380 : 520;
  const d = new Dual(0, y0, W, H - y0);
  const rnd = mulberry32(pass ? 71 : 31);
  const clusters: [number, number, number, number, number, number][] =
    pass === 0
      ? [
          // x, base y, spread, count, tallest, depth
          [1480, 1030, 190, 170, 330, 0.9],
          [1230, 1030, 120, 80, 230, 0.88],
          [610, 960, 80, 40, 150, 0.9],
          [90, 790, 100, 36, 130, 0.86],
          [980, 1030, 90, 44, 160, 0.86],
        ]
      : [
          [1560, 1040, 130, 24, 560, 0.97],
          [20, 1040, 90, 14, 420, 0.97],
        ];
  for (const [cx, by, spread, count, tallest, dv] of clusters) {
    for (let i = 0; i < count; i++) {
      const x = cx + (rnd() + rnd() - 1) * spread;
      const hgt = tallest * (0.25 + 0.75 * Math.pow(rnd(), 1.6));
      const lean = (rnd() - 0.46) * hgt * 0.45 + (cx - 800) * 0.01;
      const w = pass ? 9 + rnd() * 9 : 1.8 + rnd() * 2.8;
      const curl = (rnd() - 0.5) * hgt * 0.25;
      const tx = x + lean;
      const ty = by - hgt;
      const mx = x + lean * 0.35 + curl;
      const my = by - hgt * 0.62;
      const sun = clamp(0.35 + (x - 700) / 1200 + rnd() * 0.3);
      const baseC: RGB = [0.03, 0.045, 0.02];
      const tipC: RGB = [0.5 + 0.5 * sun, 0.42 + 0.35 * sun, 0.12 + 0.1 * sun];
      const depthJit = 0.02 * rnd();
      d.both((c, isD) => {
        c.beginPath();
        c.moveTo(x - w / 2, by + 6);
        c.quadraticCurveTo(mx - w * 0.38, my, tx, ty);
        c.quadraticCurveTo(mx + w * 0.38, my, x + w / 2, by + 6);
        c.closePath();
        if (isD) {
          c.fillStyle = g255(dv + depthJit);
        } else {
          const g = c.createLinearGradient(x, by, tx, ty);
          g.addColorStop(0, css(baseC));
          g.addColorStop(0.45, css(baseC));
          g.addColorStop(1, css(tipC, 0.95));
          c.fillStyle = g;
        }
        c.fill();
      });
    }
  }
  return d.layer();
}

function paintBranch(): Layer {
  const d = new Dual(900, 0, 700, 420);
  const rnd = mulberry32(17);
  const dv = 0.985;
  const stroke = (
    c: Ctx,
    isD: boolean,
    seg: readonly [number, number, number, number, number, number],
    wd: number,
    ox: number,
    oy: number,
    style: string,
  ) => {
    c.strokeStyle = isD ? g255(dv) : style;
    c.lineCap = "round";
    c.lineWidth = wd;
    c.beginPath();
    c.moveTo(seg[0] + ox, seg[1] + oy);
    c.quadraticCurveTo(seg[2] + ox, seg[3] + oy, seg[4] + ox, seg[5] + oy);
    c.stroke();
  };
  const dark = css([0.03, 0.05, 0.045]);
  const gold = css([1.0, 0.7, 0.36], 0.6);
  const limbs: readonly [number, number, number, number, number, number, number][] = [
    [1680, -30, 1380, 110, 1180, 120, 22],
    [1480, 60, 1440, 190, 1360, 250, 9],
    [1300, 115, 1260, 200, 1190, 260, 7],
    [1560, 20, 1500, 40, 1330, 36, 8],
  ];
  const needles: [number, number, number][] = [];
  for (const [x0, y0, qx, qy, x1, y1] of limbs) {
    for (let i = 0; i < 110; i++) {
      const t = 0.1 + rnd() * 0.9;
      const px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * qx + t * t * x1;
      const py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * qy + t * t * y1;
      needles.push([px, py, t]);
    }
  }
  const needleSpec = needles.map(([px, py, t]) => {
    const a = Math.PI * (0.16 + rnd() * 0.68);
    const len = 22 + rnd() * 36 * (1.1 - t * 0.4);
    return { px, py, a, len };
  });
  d.both((c, isD) => {
    const passes: readonly (readonly [number, number, string])[] = isD
      ? [[0, 0, ""]]
      : [
          [2.4, -1.8, gold],
          [0, 0, dark],
        ];
    for (const [ox, oy, style] of passes) {
      for (const l of limbs) stroke(c, isD, [l[0], l[1], l[2], l[3], l[4], l[5]], l[6], ox, oy, style);
      for (const { px, py, a, len } of needleSpec) {
        for (const m of [-1, 1]) {
          const ang = a * m;
          const ex = px + Math.sin(ang) * len * 0.7;
          const ey = py + Math.abs(Math.cos(ang)) * len * 0.95;
          stroke(c, isD, [px, py, (px + ex) / 2, py + len * 0.3, ex, ey], 2.4, ox, oy, style);
        }
      }
    }
  });
  return d.layer();
}

function paintMotes(): Layer {
  const W = SCENE_W;
  const H = SCENE_H;
  const d = new Dual(300, 200, W - 300, H - 200);
  const rnd = mulberry32(606);
  const list: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < 34; i++) {
    const z = 0.34 + Math.pow(rnd(), 0.9) * 0.6;
    list.push({ x: W * (0.28 + 0.68 * Math.pow(rnd(), 0.8)), y: H * (0.32 + rnd() * 0.58), z });
  }
  list.sort((a, b) => a.z - b.z);
  for (const m of list) {
    const r = 2 + Math.pow(m.z, 2.4) * 14;
    const a = (0.16 + 0.4 * rnd()) * (0.5 + m.z * 0.5);
    d.both((c, isD) => {
      if (isD) {
        c.fillStyle = g255(m.z);
        c.globalAlpha = Math.min(1, a * 2);
        c.beginPath();
        c.arc(m.x, m.y, r, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = 1;
        return;
      }
      const g = c.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
      g.addColorStop(0, `rgba(255,236,190,${a})`);
      g.addColorStop(0.7, `rgba(255,208,140,${a * 0.9})`);
      g.addColorStop(0.92, `rgba(255,200,130,${a * 1.2})`);
      g.addColorStop(1, "rgba(255,190,120,0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(m.x, m.y, r, 0, Math.PI * 2);
      c.fill();
    });
  }
  return d.layer();
}
