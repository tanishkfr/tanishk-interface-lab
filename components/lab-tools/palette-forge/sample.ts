/**
 * Procedural sample imagery for Palette Forge. Three scenes painted per pixel
 * into a plain RGBA buffer, with real tonal range, depth and light rather than
 * flat shapes: dusk ridges over still water, an aerial lagoon, and lit satin.
 * No files, no network, identical on every machine — the same buffer feeds the
 * canvas and the extractor.
 */
import { hexToRgb } from "./color.ts";

export type RasterImage = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

export type SampleId = "alpenglow" | "lagoon" | "satin";

export const SAMPLE_IMAGES: {
  id: SampleId;
  label: string;
  caption: string;
}[] = [
  { id: "alpenglow", label: "Alpenglow", caption: "Violet ridges and coral light on still water" },
  { id: "lagoon", label: "Lagoon", caption: "Turquoise shallows, pale sand and coral heads" },
  { id: "satin", label: "Satin", caption: "Plum satin with coral highlights and teal shadow" },
];

type V3 = [number, number, number];

const hex = (value: string): V3 => {
  const rgb = hexToRgb(value);
  return rgb ? [rgb.r, rgb.g, rgb.b] : [0, 0, 0];
};
const mix = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const add = (a: V3, b: V3, t: number): V3 => [
  a[0] + b[0] * t,
  a[1] + b[1] * t,
  a[2] + b[2] * t,
];
const scale = (a: V3, t: number): V3 => [a[0] * t, a[1] * t, a[2] * t];
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hash(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(y, 668265263) ^
    Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * vnoise(x * freq, y * freq, seed + i * 17);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function ramp(stops: readonly (readonly [number, V3])[], t: number): V3 {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      return mix(c0, c1, smoothstep(t0, t1, t));
    }
  }
  return stops[stops.length - 1][1];
}

type Painter = (u: number, v: number, px: number, py: number) => V3;
type Scene = { prepare?: (w: number, h: number) => void; paint: Painter; grain: number; vignette: number };

/* ─────────────── Alpenglow: dusk ridges over still water ─────────────── */

const SKY = [
  [0, hex("#100d3a")],
  [0.3, hex("#35227c")],
  [0.52, hex("#8a3a9c")],
  [0.7, hex("#e2507b")],
  [0.86, hex("#ff8c5c")],
  [1, hex("#ffd08a")],
] as const;
const SUN: [number, number] = [0.64, 0.585];
const WATERLINE = 0.8;
const RIDGE_BASE = [0.655, 0.7, 0.74, 0.772, 0.797];
const RIDGE_AMP = [0.2, 0.15, 0.1, 0.062, 0.03];
const RIDGE_FREQ = [1.05, 1.7, 2.7, 4.2, 6.5];
const RIDGE_TOP = ["#5d2f8f", "#432677", "#2b1f66", "#191650", "#0a0d38"].map(hex);
const HAZE_STRENGTH = [0.5, 0.38, 0.26, 0.14, 0.04];
const HAZE_TINT = ["#ee6b88", "#e75f84", "#d95a86", "#c24f86", "#9d4486"].map(hex);

function alpenglow(): Scene {
  let ridges: Float32Array[] = [];
  let aspect = 4 / 3;
  let height = 384;
  const sky = (u: number, v: number): V3 => {
    const t = clamp01(v / 0.76);
    let col = ramp(SKY, t);
    const dx = (u - SUN[0]) * aspect;
    const dy = v - SUN[1];
    const d = Math.hypot(dx, dy);
    // Cloud bands stretched along the horizon, lit warm near the sun.
    const n = fbm(u * aspect * 1.5 + 4, v * 8.5, 4, 11);
    const n2 = fbm(u * aspect * 3.2 + 9, v * 17 + 3, 3, 23);
    const band = smoothstep(0.08, 0.3, v) * (1 - smoothstep(0.6, 0.74, v));
    const cloud = smoothstep(0.5, 0.74, n * 0.82 + n2 * 0.3) * band;
    const lit = clamp01(Math.exp(-d * 2.6) * 1.35 - 0.12);
    const under = mix(hex("#5b2f8c"), hex("#e0527c"), clamp01(v * 1.3));
    const top = mix(under, hex("#ffc08a"), lit);
    col = mix(col, top, cloud * 0.88);
    // Sun: tight core, soft halo and a wide warm wash.
    col = add(col, hex("#ff9a5e"), Math.exp(-d * 4.8) * 0.5);
    col = add(col, hex("#ffd9a0"), Math.exp(-d * 17) * 0.62);
    col = mix(col, hex("#fff6dc"), 1 - smoothstep(0.016, 0.027, d));
    return col;
  };
  const ridgeColor = (k: number, u: number, v: number, y: number): V3 => {
    const depth = v - y;
    const haze = HAZE_TINT[k];
    const rock = 0.88 + 0.24 * fbm(u * aspect * 40, v * 52, 2, 31 + k);
    let ridge = scale(RIDGE_TOP[k], rock);
    ridge = mix(ridge, haze, HAZE_STRENGTH[k]);
    ridge = mix(ridge, haze, smoothstep(0.0, 0.1, depth) * (0.7 - k * 0.1));
    // Sun-side rim on the crest.
    const rim = Math.exp(-depth * 240) * Math.exp(-Math.abs(u - SUN[0]) * aspect * 2.2);
    return add(ridge, hex("#ffb374"), rim * 0.6);
  };
  const above = (u: number, v: number, px: number): V3 => {
    const column = Math.max(0, Math.min(ridges[0].length - 1, px));
    const aa = 1.3 / height;
    // Nearest ridge that reaches this pixel; everything behind it is hidden.
    let top = -1;
    for (let k = ridges.length - 1; k >= 0; k--) {
      if (v >= ridges[k][column] - aa) {
        top = k;
        break;
      }
    }
    // Walk down until a ridge fully covers the pixel, then composite upward.
    let start = top;
    while (start > 0 && v < ridges[start][column] + aa) start--;
    let col: V3 =
      start < 0
        ? sky(u, v)
        : ridgeColor(start, u, v, ridges[start][column]);
    for (let k = start + 1; k <= top; k++) {
      const y = ridges[k][column];
      const cover = smoothstep(y - aa, y + aa, v);
      if (cover > 0) col = mix(col, ridgeColor(k, u, v, y), cover);
    }
    return col;
  };
  return {
    grain: 2.4,
    vignette: 0.32,
    prepare(w, h) {
      aspect = w / h;
      height = h;
      ridges = RIDGE_BASE.map((base, k) => {
        const line = new Float32Array(w);
        for (let x = 0; x < w; x++) {
          const u = (x + 0.5) / w;
          const nn = fbm(u * aspect * RIDGE_FREQ[k] + k * 5.3, k * 7.9, 5, 41 + k);
          const ridged = 1 - Math.abs(2 * fbm(u * aspect * RIDGE_FREQ[k] * 1.6 + 2, k * 3.1, 4, 53 + k) - 1);
          const shape = 0.55 * Math.pow(nn, 1.35) * 1.6 + 0.45 * ridged * ridged;
          line[x] = base - RIDGE_AMP[k] * clamp01(shape);
        }
        return line;
      });
    },
    paint(u, v, px) {
      if (v < WATERLINE) return above(u, v, px);
      // Still water: mirrored scene, ripple-distorted, darker toward the viewer.
      const d = v - WATERLINE;
      const ripple =
        Math.sin(v * 260 + u * 41) * 0.0016 * (1 + d * 30) +
        (vnoise(u * aspect * 55, v * 190, 61) - 0.5) * 0.012 * (0.25 + d * 6);
      const vm = Math.max(0.02, 2 * WATERLINE - v);
      const column = Math.round((u + ripple) * ridges[0].length - 0.5);
      let col = above(u + ripple, vm, column);
      col = mix(col, hex("#241a58"), 0.22 + d * 1.1);
      col = scale(col, 0.92 - d * 0.55);
      // Glitter path under the sun.
      const streak = Math.exp(-Math.abs(u - SUN[0]) * aspect * 7);
      const sparkle = smoothstep(0.7, 0.95, vnoise(u * aspect * 170, v * 460, 71));
      col = add(col, hex("#ffd9a8"), streak * sparkle * (0.95 - d * 2.2));
      // Soft shore shadow where water meets the last ridge.
      col = scale(col, 1 - 0.28 * Math.exp(-d * 55));
      return col;
    },
  };
}

/* ─────────────── Lagoon: aerial shallows, sand and coral ─────────────── */

function lagoon(): Scene {
  let aspect = 4 / 3;
  const DEEP = [
    [0, hex("#05123a")],
    [0.45, hex("#0a3a82")],
    [0.78, hex("#0f84b4")],
    [1, hex("#28d3d0")],
  ] as const;
  const SAND = [
    [0, hex("#d8c59c")],
    [0.6, hex("#efe2c2")],
    [1, hex("#fff6dd")],
  ] as const;
  return {
    grain: 1.8,
    vignette: 0.2,
    prepare(w, h) {
      aspect = w / h;
    },
    paint(u, v) {
      const x = u * aspect * 2.6;
      const y = v * 2.6;
      // A diagonal beach with a wobbling coastline; water deepens toward the far corner.
      const wobble =
        (0.65 * fbm(x + 1.7, y + 0.4, 5, 7) + 0.35 * fbm(x * 2.3 + 9, y * 2.3 + 3, 3, 19) - 0.5) * 0.5;
      const D = (u * 0.95 + (1 - v) * 0.75) / 1.7 + wobble;
      const shore = 0.66;
      const wet = smoothstep(shore - 0.01, shore + 0.05, D);
      let col: V3;
      if (D > shore) {
        const grain = vnoise(u * aspect * 260, v * 260, 5);
        const dune = fbm(u * aspect * 14, v * 14, 3, 33);
        col = ramp(SAND, clamp01(0.25 + (D - shore) * 3.2 + (dune - 0.5) * 0.55));
        col = scale(col, 0.97 + grain * 0.06);
        col = mix(col, hex("#b9a37c"), (1 - smoothstep(0, 0.045, D - shore)) * 0.55);
      } else {
        const rel = clamp01((shore - D) / 0.6);
        col = ramp(DEEP, 1 - rel);
        // Caustic web: thin bright ridges of a slow noise field.
        const web = 1 - Math.abs(2 * fbm(u * aspect * 22 + 3, v * 22, 3, 3) - 1);
        const web2 = 1 - Math.abs(2 * fbm(u * aspect * 31 + 8, v * 31 + 5, 3, 13) - 1);
        col = add(col, hex("#d6fff3"), Math.pow(web * web2, 9) * 1.4 * (1 - rel) * (1 - rel));
        // Seagrass and reef shadows on the mid-depth shelf.
        const patches = fbm(u * aspect * 7 + 5, v * 7 + 1, 4, 91);
        const shelf = smoothstep(0.18, 0.34, rel) * (1 - smoothstep(0.55, 0.78, rel));
        col = mix(col, hex("#0d6f6a"), smoothstep(0.52, 0.66, patches) * shelf * 0.7);
        // A few coral heads: small, soft and rare.
        const heads = fbm(u * aspect * 16 + 2, v * 16 + 7, 3, 29);
        const coral = mix(hex("#ff7a6a"), hex("#e0457f"), vnoise(u * aspect * 30, v * 30, 5));
        col = mix(col, coral, smoothstep(0.64, 0.7, heads) * shelf * 0.5);
        // Lace of foam along the waterline.
        const foamEdge = 1 - smoothstep(0, 0.028, shore - D);
        const lace = smoothstep(0.35, 0.72, vnoise(u * aspect * 90, v * 90, 17));
        col = mix(col, hex("#f7fffb"), foamEdge * (0.35 + 0.65 * lace) * 0.9);
      }
      // A broad bar of sun across the frame.
      const sunShade = 0.9 + 0.2 * Math.exp(-Math.pow((u * 0.8 + v * 0.55 - 0.7) * 2.2, 2));
      return scale(col, sunShade * (0.96 + 0.06 * wet));
    },
  };
}

/* ─────────────── Satin: folded cloth under two lights ─────────────── */

function satin(): Scene {
  let aspect = 4 / 3;
  const folds = [
    { kx: 7.4, ky: 2.4, a: 0.05, p: 0.4 },
    { kx: 12.5, ky: -3.6, a: 0.024, p: 2.1 },
    { kx: 3.8, ky: 5.1, a: 0.04, p: 4.4 },
    { kx: 21, ky: 6.5, a: 0.007, p: 1.2 },
  ];
  const height = (x: number, y: number): number => {
    const warp = (fbm(x * 0.8, y * 0.8, 3, 5) - 0.5) * 1.0;
    let sum = 0;
    for (const f of folds) {
      sum += f.a * Math.sin(f.kx * x + f.ky * y + f.p + warp * (1 + f.kx * 0.08));
    }
    return sum;
  };
  const SHADE = [
    [0, hex("#12061f")],
    [0.2, hex("#4a1450")],
    [0.42, hex("#a82a58")],
    [0.64, hex("#ee5a52")],
    [0.84, hex("#ff9a72")],
    [1, hex("#ffd2a6")],
  ] as const;
  const L1: V3 = (() => {
    const v: V3 = [-0.42, -0.5, 0.76];
    const n = Math.hypot(...v);
    return [v[0] / n, v[1] / n, v[2] / n];
  })();
  const L2: V3 = (() => {
    const v: V3 = [0.7, 0.35, 0.62];
    const n = Math.hypot(...v);
    return [v[0] / n, v[1] / n, v[2] / n];
  })();
  return {
    grain: 1.6,
    vignette: 0.34,
    prepare(w, h) {
      aspect = w / h;
    },
    paint(u, v) {
      const x = u * aspect;
      const y = v;
      const e = 0.0016;
      const hx = height(x + e, y) - height(x - e, y);
      const hy = height(x, y + e) - height(x, y - e);
      const g = 2.1 / (2 * e);
      let nx = -hx * g;
      let ny = -hy * g;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const d1 = Math.max(0, nx * L1[0] + ny * L1[1] + nz * L1[2]);
      const d2 = Math.max(0, nx * L2[0] + ny * L2[1] + nz * L2[2]);
      let col = ramp(SHADE, clamp01(Math.pow(d1, 1.15) * 1.08 - 0.06));
      // Cool rim light from the opposite side keeps the shadows teal, not grey.
      col = add(col, hex("#17828e"), Math.pow(d2, 2.2) * 0.42 * (1 - d1 * 0.55));
      // Satin has a tight sheen that follows the folds.
      const hv = [L1[0], L1[1], L1[2] + 1];
      const hl = Math.hypot(hv[0], hv[1], hv[2]);
      const spec = Math.pow(
        Math.max(0, (nx * hv[0] + ny * hv[1] + nz * hv[2]) / hl),
        46,
      );
      col = add(col, hex("#fff0dc"), spec * 0.85);
      // Weave: a barely-there fine line texture.
      const weave = 0.985 + 0.015 * Math.sin(u * aspect * 900) * Math.sin(v * 900);
      return scale(col, weave);
    },
  };
}

const SCENES: Record<SampleId, () => Scene> = {
  alpenglow,
  lagoon,
  satin,
};

/** Deterministic sample as RGBA bytes. Width/height are capped at 2048 for sanity. */
export function createSampleImage(
  width: number,
  height: number,
  id: SampleId = "alpenglow",
): RasterImage {
  const w = Math.max(1, Math.min(2048, Math.round(width)));
  const h = Math.max(1, Math.min(2048, Math.round(height)));
  const scene = (SCENES[id] ?? SCENES.alpenglow)();
  scene.prepare?.(w, h);
  const data = new Uint8ClampedArray(w * h * 4);

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      let [r, g, b] = scene.paint(u, v, px, py);
      if (scene.vignette > 0) {
        const vx = u - 0.5;
        const vy = v - 0.5;
        const shade =
          1 - scene.vignette * smoothstep(0.3, 0.82, Math.sqrt(vx * vx + vy * vy));
        r *= shade;
        g *= shade;
        b *= shade;
      }
      if (scene.grain > 0) {
        const n = (hash(px, py, 1337) - 0.5) * 2 * scene.grain;
        r += n;
        g += n;
        b += n;
      }
      const i = (py * w + px) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

/** Repeats a raster into a larger buffer (used for multi-megapixel tests). */
export function tileImage(image: RasterImage, factor: number): RasterImage {
  const n = Math.max(1, Math.round(factor));
  const width = image.width * n;
  const height = image.height * n;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let ty = 0; ty < n; ty++) {
    for (let oy = 0; oy < image.height; oy++) {
      const srcRow = oy * image.width * 4;
      const dstRow = ((ty * image.height + oy) * width) * 4;
      for (let tx = 0; tx < n; tx++) {
        const dst = dstRow + tx * image.width * 4;
        data.set(image.data.subarray(srcRow, srcRow + image.width * 4), dst);
      }
    }
  }
  return { width, height, data };
}
