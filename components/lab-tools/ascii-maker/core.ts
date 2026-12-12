/**
 * Pure maths for ASCII Maker: sampling, tone mapping, dithering, braille packing
 * and layout. No DOM, no canvas — everything here is testable under node:test.
 */

export type Mode = "ascii" | "dot" | "halftone" | "dither" | "braille";
export type DitherKind = "floyd" | "bayer" | "atkinson";
export type ColorMode = "mono" | "color" | "duotone";
export type RampId = "classic" | "fine" | "blocks" | "binary" | "dense" | "custom";
export type RGB = readonly [number, number, number];

export const MODES: readonly { value: Mode; label: string }[] = [
  { value: "ascii", label: "ASCII" },
  { value: "dot", label: "Dots" },
  { value: "halftone", label: "Halftone" },
  { value: "dither", label: "Dither" },
  { value: "braille", label: "Braille" },
];

export const RAMPS: readonly { value: RampId; label: string; ramp: string }[] = [
  { value: "classic", label: "Classic", ramp: " .:-=+*#%@" },
  // 15 steps with an even visual weight, so fine cells read as shading, not noise.
  { value: "fine", label: "Fine", ramp: " .,:;i1tfLCG08@" },
  { value: "blocks", label: "Blocks", ramp: " ░▒▓█" },
  { value: "binary", label: "Binary", ramp: " █" },
  {
    value: "dense",
    label: "Dense",
    // 70 levels, ordered by ink coverage (from the ascii-dither-art skill).
    ramp: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  },
];

export const FONT_STACKS = [
  { value: "site", label: "Site mono", stack: '"IBM Plex Mono", ui-monospace, monospace' },
  {
    value: "system",
    label: "System mono",
    stack: 'ui-monospace, "Cascadia Code", "SF Mono", Consolas, monospace',
  },
  { value: "sans", label: "Sans", stack: '"Apfel Grotezk", ui-sans-serif, system-ui, sans-serif' },
] as const;

export type FontId = (typeof FONT_STACKS)[number]["value"];

/** Character cells are taller than they are wide. */
export const TEXT_CELL_ASPECT = 1.62;

export function cellAspectFor(mode: Mode): number {
  return mode === "ascii" || mode === "braille" ? TEXT_CELL_ASPECT : 1;
}

export function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

export function clamp(n: number, lo: number, hi: number): number {
  return n < lo ? lo : n > hi ? hi : n;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/* ───────────────────────────── colour ───────────────────────────── */

export function hexToRgb(hex: string): RGB {
  let h = hex.trim().replace("#", "");
  if (h.length === 3) h = h
    .split("")
    .map((c) => c + c)
    .join("");
  const n = Number.parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(rgb: RGB): string {
  const to = (n: number) =>
    Math.round(clamp(n, 0, 255))
      .toString(16)
      .padStart(2, "0");
  return `#${to(rgb[0])}${to(rgb[1])}${to(rgb[2])}`;
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp01(t);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

export function luminance(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Ink colour for one cell. `tone` is ink density, 0 = paper, 1 = full ink. */
export function cellColor(
  src: RGB,
  tone: number,
  colorMode: ColorMode,
  ink: RGB,
  accent: RGB,
): RGB {
  if (colorMode === "mono") return ink;
  if (colorMode === "duotone") return mixRgb(accent, ink, smoothstep(0, 1, tone));
  const l = Math.max(0.045, luminance(src[0], src[1], src[2]));
  const k = clamp(tone / l, 0, 3.2);
  return [clamp(src[0] * k, 0, 255), clamp(src[1] * k, 0, 255), clamp(src[2] * k, 0, 255)];
}

/* ───────────────────────────── layout ───────────────────────────── */

export interface Layout {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  /** Art rectangle in CSS pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Full canvas size in CSS pixels. */
  width: number;
  height: number;
}

/**
 * Fits a `cols × rows` cell grid inside the stage, leaving room for the HUD.
 * `aspect` null means "fill the available box" (the procedural sample does this).
 */
export function layoutFor(
  width: number,
  height: number,
  aspect: number | null,
  cellSize: number,
  cellAspect: number,
): Layout {
  const side = clamp(width * 0.045, 14, 46);
  const top = clamp(height * 0.11, 54, 92);
  const bottom = clamp(height * 0.075, 38, 64);
  const availW = Math.max(24, width - side * 2);
  const availH = Math.max(24, height - top - bottom);
  const a = aspect && aspect > 0 ? aspect : availW / availH;
  let w = availW;
  let h = w / a;
  if (h > availH) {
    h = availH;
    w = h * a;
  }
  const cw = Math.max(2, cellSize);
  const ch = Math.max(2, cellSize * cellAspect);
  const cols = Math.max(2, Math.floor(w / cw));
  const rows = Math.max(1, Math.floor(h / ch));
  const usedW = cols * cw;
  const usedH = rows * ch;
  return {
    cols,
    rows,
    cellW: cw,
    cellH: ch,
    x: side + (availW - usedW) / 2,
    y: top + (availH - usedH) / 2,
    w: usedW,
    h: usedH,
    width,
    height,
  };
}

/* ───────────────────────────── sampling ───────────────────────────── */

export interface SourcePixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface CellSample {
  cols: number;
  rows: number;
  lum: Float32Array;
  /** 3 values per cell, 0..1. */
  rgb: Float32Array;
}

export interface Lens {
  /** Normalised centre inside the art rectangle. */
  x: number;
  y: number;
  /** Radius in fractions of the art width. */
  radius: number;
  strength: number;
  /** Art height / art width, so the falloff is round on screen. */
  aspect: number;
}

export interface ArtSettings {
  mode: Mode;
  ramp: string;
  dither: DitherKind;
  colorMode: ColorMode;
  invert: boolean;
  contrast: number;
  gamma: number;
  edge: number;
  threshold: number;
  ink: RGB;
  paper: RGB;
  accent: RGB;
  accentHighlights: boolean;
  cellSize: number;
  /** CSS font-family list used by the text modes. */
  fontStack: string;
  lens: Lens | null;
}

/** One analysed frame, shared by the canvas, SVG and text exporters. */
export interface Capture {
  mode: Mode;
  cols: number;
  rows: number;
  /** Tone-mapped ink density, 0..1, one per cell. */
  tone: Float32Array;
  /** Source colour, 3 values per cell, 0..1. */
  rgb: Float32Array;
  /** Braille only: tone at dot resolution. */
  dotTone?: Float32Array;
  dotCols?: number;
  dotRows?: number;
  /** Art aspect ratio actually rendered. */
  aspect: number;
  /** Art rectangle in CSS pixels, for the magnifier hit test. */
  rect?: { x: number; y: number; w: number; h: number };
}

/**
 * Area-average the source into one sample per cell. `lens` warps the sample
 * centre (a magnifier) while keeping the cell footprint, so no detail is lost.
 */
export function sampleCells(
  src: SourcePixels,
  cols: number,
  rows: number,
  lens?: Lens | null,
): CellSample {
  const lum = new Float32Array(cols * rows);
  const rgb = new Float32Array(cols * rows * 3);
  const { data, width, height } = src;
  const hw = 0.5 / cols;
  const hh = 0.5 / rows;
  const r2 = lens ? lens.radius * lens.radius * 2 : 0;
  for (let y = 0; y < rows; y++) {
    const vc = (y + 0.5) / rows;
    for (let x = 0; x < cols; x++) {
      const uc = (x + 0.5) / cols;
      let su = uc;
      let sv = vc;
      if (lens) {
        const dx = uc - lens.x;
        const dy = (vc - lens.y) * lens.aspect;
        const fall = Math.exp(-(dx * dx + dy * dy) / r2);
        su = clamp01(uc - dx * lens.strength * fall);
        sv = clamp01(vc - dy * lens.strength * fall);
      }
      const x0 = clamp(Math.floor((su - hw) * width), 0, width - 1);
      const x1 = clamp(Math.ceil((su + hw) * width), x0 + 1, width);
      const y0 = clamp(Math.floor((sv - hh) * height), 0, height - 1);
      const y1 = clamp(Math.ceil((sv + hh) * height), y0 + 1, height);
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let sy = y0; sy < y1; sy++) {
        let o = (sy * width + x0) * 4;
        for (let sx = x0; sx < x1; sx++) {
          r += data[o];
          g += data[o + 1];
          b += data[o + 2];
          n++;
          o += 4;
        }
      }
      if (n === 0) n = 1;
      const i = y * cols + x;
      r /= n;
      g /= n;
      b /= n;
      lum[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      rgb[i * 3] = r / 255;
      rgb[i * 3 + 1] = g / 255;
      rgb[i * 3 + 2] = b / 255;
    }
  }
  return { cols, rows, lum, rgb };
}

/** Bilinear sample of a scalar grid at (x, y) in cell units. */
export function bilinear(grid: Float32Array, cols: number, rows: number, x: number, y: number): number {
  if (x < 0 || y < 0 || x > cols || y > rows) return 0;
  const gx = clamp(x - 0.5, 0, cols - 1);
  const gy = clamp(y - 0.5, 0, rows - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(cols - 1, x0 + 1);
  const y1 = Math.min(rows - 1, y0 + 1);
  const fx = gx - x0;
  const fy = gy - y0;
  const a = grid[y0 * cols + x0];
  const b = grid[y0 * cols + x1];
  const c = grid[y1 * cols + x0];
  const d = grid[y1 * cols + x1];
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}

/* ───────────────────────────── tone ───────────────────────────── */

export interface Levels {
  lo: number;
  hi: number;
}

/** 1st / 99th percentile of a luminance grid, so one hot pixel cannot flatten it. */
export function autoLevels(lum: Float32Array, low = 0.01, high = 0.99): Levels {
  const hist = new Uint32Array(256);
  for (let i = 0; i < lum.length; i++) {
    hist[clamp(Math.round(lum[i] * 255), 0, 255)]++;
  }
  const total = lum.length;
  let acc = 0;
  let lo = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= total * low) {
      lo = i / 255;
      break;
    }
  }
  acc = 0;
  let hi = 1;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= total * high) {
      hi = i / 255;
      break;
    }
  }
  if (hi - lo < 0.04) {
    lo = 0;
    hi = 1;
  }
  return { lo, hi };
}

export interface ToneOptions {
  contrast: number;
  gamma: number;
  edge: number;
  invert: boolean;
  levels: Levels;
}

export function sobel(grid: Float32Array, cols: number, rows: number): Float32Array {
  const out = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const xm = x > 0 ? x - 1 : x;
      const xp = x < cols - 1 ? x + 1 : x;
      const ym = y > 0 ? y - 1 : y;
      const yp = y < rows - 1 ? y + 1 : y;
      const at = (xx: number, yy: number) => grid[yy * cols + xx];
      const gx =
        at(xp, ym) + 2 * at(xp, y) + at(xp, yp) - at(xm, ym) - 2 * at(xm, y) - at(xm, yp);
      const gy =
        at(xm, yp) + 2 * at(x, yp) + at(xp, yp) - at(xm, ym) - 2 * at(x, ym) - at(xp, ym);
      out[y * cols + x] = Math.min(1, Math.hypot(gx, gy) * 1.35);
    }
  }
  return out;
}

/** Normalise, contrast, gamma, blend Sobel outlines, optionally invert. */
export function toneGrid(
  lum: Float32Array,
  cols: number,
  rows: number,
  opts: ToneOptions,
): Float32Array {
  const span = Math.max(0.02, opts.levels.hi - opts.levels.lo);
  const base = new Float32Array(lum.length);
  for (let i = 0; i < lum.length; i++) {
    let v = clamp01((lum[i] - opts.levels.lo) / span);
    v = clamp01((v - 0.5) * opts.contrast + 0.5);
    v = Math.pow(v, opts.gamma);
    base[i] = v;
  }
  if (opts.edge <= 0.0005) {
    if (!opts.invert) return base;
    for (let i = 0; i < base.length; i++) base[i] = 1 - base[i];
    return base;
  }
  const edges = sobel(base, cols, rows);
  for (let i = 0; i < base.length; i++) {
    let v = clamp01(base[i] + edges[i] * opts.edge * 1.15);
    if (opts.invert) v = 1 - v;
    base[i] = v;
  }
  return base;
}

/* ───────────────────────────── quantise ───────────────────────────── */

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Bayer 4×4 threshold in 0..1 for a cell. */
export function bayer4(x: number, y: number): number {
  return (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/**
 * Two-level quantisation of a tone grid. Returns strictly 0 or 1 per cell.
 * Error diffusion is crisp but shimmers on video; ordered Bayer is stable.
 */
export function ditherBinary(
  lum: Float32Array,
  cols: number,
  rows: number,
  kind: DitherKind,
  threshold = 0.5,
): Uint8Array {
  const n = cols * rows;
  const out = new Uint8Array(n);
  const t = clamp01(threshold);
  if (kind === "bayer") {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        out[i] = lum[i] > bayer4(x, y) + (t - 0.5) ? 1 : 0;
      }
    }
    return out;
  }
  const buf = Float32Array.from(lum);
  const atkinson = kind === "atkinson";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const old = buf[i];
      const on = old > t ? 1 : 0;
      out[i] = on;
      const err = old - on;
      if (x + 1 < cols) buf[i + 1] += atkinson ? err * 0.125 : (err * 7) / 16;
      if (y + 1 < rows) {
        const d = (y + 1) * cols;
        if (x > 0) buf[d + x - 1] += atkinson ? err * 0.125 : (err * 3) / 16;
        buf[d + x] += atkinson ? err * 0.125 : (err * 5) / 16;
        if (x + 1 < cols) buf[d + x + 1] += atkinson ? err * 0.125 : err / 16;
      }
      if (atkinson && y + 2 < rows) {
        buf[(y + 2) * cols + x] += err * 0.125;
        if (x + 1 < cols) buf[(y + 2) * cols + x + 1] += err * 0.125;
      }
    }
  }
  return out;
}

/* ───────────────────────────── ramps ───────────────────────────── */

/** Ramp index for an ink density. Monotonic: denser tone never picks a lighter glyph. */
export function rampIndex(density: number, ramp: string): number {
  if (ramp.length === 0) return 0;
  return clamp(Math.round(clamp01(density) * (ramp.length - 1)), 0, ramp.length - 1);
}

export function glyphFor(density: number, ramp: string): string {
  if (ramp.length === 0) return " ";
  return ramp[rampIndex(density, ramp)] ?? " ";
}

export function glyphRows(lum: Float32Array, cols: number, rows: number, ramp: string): string[] {
  const out: string[] = [];
  for (let y = 0; y < rows; y++) {
    let line = "";
    for (let x = 0; x < cols; x++) line += glyphFor(lum[y * cols + x], ramp);
    out.push(line);
  }
  return out;
}

/* ───────────────────────────── braille ───────────────────────────── */

const BRAILLE_LEFT = [0x01, 0x02, 0x04, 0x40];
const BRAILLE_RIGHT = [0x08, 0x10, 0x20, 0x80];

/** Pack a 2×4 dot block (row-major, x + y*2) into the braille bit mask. */
export function brailleMask(dots: ArrayLike<number>): number {
  let mask = 0;
  for (let y = 0; y < 4; y++) {
    if (dots[y * 2]) mask |= BRAILLE_LEFT[y];
    if (dots[y * 2 + 1]) mask |= BRAILLE_RIGHT[y];
  }
  return mask;
}

export function brailleChar(mask: number): string {
  return String.fromCharCode(0x2800 | (mask & 0xff));
}

export const BRAILLE_BLANK = "\u2800";

/** Threshold a dot grid into rows of braille characters. Every cell is U+2800..U+28FF. */
export function brailleRows(
  dotLum: Float32Array,
  dotCols: number,
  dotRows: number,
  threshold = 0.5,
): string[] {
  const cols = Math.ceil(dotCols / 2);
  const rows = Math.ceil(dotRows / 4);
  const t = clamp01(threshold);
  const dots = new Array<number>(8);
  const out: string[] = [];
  for (let cy = 0; cy < rows; cy++) {
    let line = "";
    for (let cx = 0; cx < cols; cx++) {
      for (let dy = 0; dy < 4; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const x = cx * 2 + dx;
          const y = cy * 4 + dy;
          const inside = x < dotCols && y < dotRows;
          dots[dy * 2 + dx] = inside && dotLum[y * dotCols + x] > t ? 1 : 0;
        }
      }
      line += brailleChar(brailleMask(dots));
    }
    out.push(line);
  }
  return out;
}

/* ───────────────────────────── halftone ───────────────────────────── */

export interface HalftoneField {
  count: number;
  /** Cell units. */
  xs: Float32Array;
  ys: Float32Array;
  /** Radius in cell units. */
  rs: Float32Array;
  /** Local tone at each dot, 0..1. */
  ts: Float32Array;
}

/**
 * A 45° rotated square dot lattice, one dot per cell², with radius from local tone.
 * Ordered so it is stable while the source animates.
 */
export function halftoneDots(lum: Float32Array, cols: number, rows: number): HalftoneField {
  const stepY = Math.SQRT1_2;
  const stepX = Math.SQRT2;
  const xs: number[] = [];
  const ys: number[] = [];
  const rs: number[] = [];
  const ts: number[] = [];
  let row = 0;
  for (let y = stepY * 0.5; y < rows + stepY; y += stepY, row++) {
    const start = row % 2 === 0 ? stepX * 0.5 : stepX;
    for (let x = start; x < cols + stepX; x += stepX) {
      const t = bilinear(lum, cols, rows, x, y);
      if (t < 0.06) continue;
      xs.push(x);
      ys.push(y);
      rs.push(0.58 * Math.sqrt(t));
      ts.push(t);
    }
  }
  return {
    count: xs.length,
    xs: Float32Array.from(xs),
    ys: Float32Array.from(ys),
    rs: Float32Array.from(rs),
    ts: Float32Array.from(ts),
  };
}

/* ───────────────────────────── text export ───────────────────────────── */

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
