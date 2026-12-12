import test from "node:test";
import assert from "node:assert/strict";
import {
  RAMPS,
  autoLevels,
  bayer4,
  brailleChar,
  brailleMask,
  brailleRows,
  cellColor,
  ditherBinary,
  glyphFor,
  glyphRows,
  halftoneDots,
  hexToRgb,
  layoutFor,
  rampIndex,
  rgbToHex,
  sampleCells,
  toneGrid,
  type ArtSettings,
  type Capture,
  type Lens,
} from "../components/lab-tools/ascii-maker/core.ts";
import {
  buildPalette,
  encodeGif,
  lzwDecode,
  lzwEncode,
  paletteLookup,
  parseGif,
  quantizeFrame,
} from "../components/lab-tools/ascii-maker/gif.ts";
import { svgFromCapture, textFromCapture } from "../components/lab-tools/ascii-maker/svg.ts";

const INK = hexToRgb("#f2f2ef");
const PAPER = hexToRgb("#0d0d10");
const ACCENT = hexToRgb("#ff795b");

function settings(over: Partial<ArtSettings> = {}): ArtSettings {
  return {
    mode: "ascii",
    ramp: RAMPS[0].ramp,
    dither: "bayer",
    colorMode: "mono",
    invert: false,
    contrast: 1,
    gamma: 1,
    edge: 0,
    threshold: 0.5,
    ink: INK,
    paper: PAPER,
    accent: ACCENT,
    accentHighlights: true,
    cellSize: 7,
    fontStack: "monospace",
    lens: null,
    ...over,
  };
}

function capture(cols: number, rows: number, toneFn: (x: number, y: number) => number, over: Partial<Capture> = {}): Capture {
  const tone = new Float32Array(cols * rows);
  const rgb = new Float32Array(cols * rows * 3);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      tone[i] = toneFn(x, y);
      rgb[i * 3] = 0.5;
      rgb[i * 3 + 1] = 0.5;
      rgb[i * 3 + 2] = 0.5;
    }
  }
  return { mode: "ascii", cols, rows, tone, rgb, aspect: cols / rows, ...over };
}

/* ── tone mapping ── */

test("tone grid normalises, clamps and inverts", () => {
  const lum = Float32Array.from([0, 0.25, 0.5, 0.75, 1]);
  const flat = toneGrid(lum, 5, 1, {
    contrast: 1,
    gamma: 1,
    edge: 0,
    invert: false,
    levels: { lo: 0, hi: 1 },
  });
  assert.deepEqual(Array.from(flat), [0, 0.25, 0.5, 0.75, 1]);
  const inverted = toneGrid(lum, 5, 1, {
    contrast: 1,
    gamma: 1,
    edge: 0,
    invert: true,
    levels: { lo: 0, hi: 1 },
  });
  assert.deepEqual(Array.from(inverted), [1, 0.75, 0.5, 0.25, 0]);
  const crushed = toneGrid(Float32Array.from([0.1, 0.5, 0.9]), 3, 1, {
    contrast: 2,
    gamma: 1,
    edge: 0,
    invert: false,
    levels: { lo: 0.1, hi: 0.9 },
  });
  assert.ok(crushed[0] === 0 && crushed[2] === 1);
  for (const v of crushed) assert.ok(v >= 0 && v <= 1);
});

test("auto levels keeps percentile bounds and falls back on flat images", () => {
  const ramp = new Float32Array(1000);
  for (let i = 0; i < 1000; i++) ramp[i] = i / 999;
  const levels = autoLevels(ramp);
  assert.ok(levels.lo > 0 && levels.lo < 0.05);
  assert.ok(levels.hi > 0.95 && levels.hi < 1);
  const flat = autoLevels(new Float32Array(100).fill(0.4));
  assert.deepEqual(flat, { lo: 0, hi: 1 });
});

/* ── ramps ── */

test("ramp mapping is monotonic across every preset", () => {
  for (const preset of RAMPS) {
    let prev = 0;
    for (let i = 0; i <= 200; i++) {
      const idx = rampIndex(i / 200, preset.ramp);
      assert.ok(idx >= prev, `${preset.value} is not monotonic at ${i}`);
      prev = idx;
    }
    assert.equal(rampIndex(0, preset.ramp), 0);
    assert.equal(rampIndex(1, preset.ramp), preset.ramp.length - 1);
  }
  assert.equal(glyphFor(0, " .#"), " ");
  assert.equal(glyphFor(1, " .#"), "#");
  assert.equal(glyphFor(0.5, " .#"), ".");
  assert.equal(glyphFor(0.5, ""), " ");
  const rows = glyphRows(Float32Array.from([0, 1, 1, 0]), 2, 2, " .#");
  assert.deepEqual(rows, [" #", "# "]);
});

/* ── dithering ── */

test("every dither kernel emits only two levels", () => {
  const cols = 24;
  const rows = 16;
  const lum = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      lum[y * cols + x] = (x / (cols - 1)) * 0.65 + (y / (rows - 1)) * 0.3;
    }
  }
  for (const kind of ["floyd", "bayer", "atkinson"] as const) {
    const out = ditherBinary(lum, cols, rows, kind, 0.5);
    assert.equal(out.length, lum.length);
    for (const v of out) assert.ok(v === 0 || v === 1, `${kind} emitted ${v}`);
    const on = Array.from(out).filter(Boolean).length;
    assert.ok(on > 10 && on < out.length - 10, `${kind} lost the image`);
  }
  assert.ok(bayer4(0, 0) >= 0 && bayer4(3, 3) <= 1);
  const high = ditherBinary(lum, cols, rows, "bayer", 0.85);
  const low = ditherBinary(lum, cols, rows, "bayer", 0.15);
  const highOn = Array.from(high).filter(Boolean).length;
  const lowOn = Array.from(low).filter(Boolean).length;
  assert.ok(highOn < lowOn, "raising the threshold must not add pixels");
  assert.ok(highOn > 0 && lowOn < lum.length);
});

test("Floyd-Steinberg preserves average tone better than a hard threshold", () => {
  const cols = 64;
  const rows = 64;
  const lum = new Float32Array(cols * rows).fill(0.5);
  const out = ditherBinary(lum, cols, rows, "floyd", 0.5);
  const on = Array.from(out).filter(Boolean).length;
  assert.ok(on > out.length * 0.42 && on < out.length * 0.58);
});

/* ── braille ── */

test("braille packs the canonical dot order and always lands in U+2800..U+28FF", () => {
  const dots = new Array<number>(8).fill(0);
  assert.equal(brailleChar(brailleMask(dots)), "\u2800");
  dots[0] = 1;
  assert.equal(brailleChar(brailleMask(dots)), "\u2801");
  dots[0] = 0;
  dots[1] = 1;
  assert.equal(brailleChar(brailleMask(dots)), "\u2808");
  dots[1] = 0;
  dots[6] = 1;
  assert.equal(brailleChar(brailleMask(dots)), "\u2840");
  dots[6] = 0;
  dots[7] = 1;
  assert.equal(brailleChar(brailleMask(dots)), "\u2880");
  for (let mask = 0; mask < 256; mask++) {
    const n = brailleChar(mask).codePointAt(0) ?? 0;
    assert.ok(n >= 0x2800 && n <= 0x28ff);
  }
  const grid = new Float32Array(8 * 8);
  for (let i = 0; i < grid.length; i++) grid[i] = i % 3 === 0 ? 1 : 0;
  const rows = brailleRows(grid, 8, 8, 0.5);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].length, 4);
  for (const row of rows) {
    for (const ch of row) {
      const n = ch.codePointAt(0) ?? 0;
      assert.ok(n >= 0x2800 && n <= 0x28ff);
    }
  }
  const blank = brailleRows(new Float32Array(8 * 8), 8, 8, 0.5);
  assert.deepEqual(blank, ["\u2800\u2800\u2800\u2800", "\u2800\u2800\u2800\u2800"]);
});

/* ── halftone ── */

test("halftone lattice stays in bounds and grows with tone", () => {
  const cols = 32;
  const rows = 18;
  const lum = new Float32Array(cols * rows).fill(0.5);
  const field = halftoneDots(lum, cols, rows);
  assert.ok(field.count > 200);
  for (let i = 0; i < field.count; i++) {
    assert.ok(field.xs[i] >= 0 && field.xs[i] <= cols + 2);
    assert.ok(field.ys[i] >= 0 && field.ys[i] <= rows + 2);
    assert.ok(field.rs[i] > 0.2 && field.rs[i] < 0.6);
  }
  const brighter = halftoneDots(new Float32Array(cols * rows).fill(0.9), cols, rows);
  assert.ok(brighter.rs[0] > field.rs[0]);
  const dark = halftoneDots(new Float32Array(cols * rows).fill(0.01), cols, rows);
  assert.equal(dark.count, 0);
});

/* ── sampling ── */

test("area sampling averages the source and the lens warps it", () => {
  const data = new Uint8ClampedArray([
    255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255,
  ]);
  const one = sampleCells({ data, width: 2, height: 2 }, 1, 1);
  assert.ok(Math.abs(one.lum[0] - 0.25 * (255 / 255)) < 0.01);
  assert.ok(Math.abs(one.rgb[0] - 63.75 / 255) < 0.01);

  const strip = new Uint8ClampedArray(8 * 4 * 4);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 8; x++) {
      const o = (y * 8 + x) * 4;
      const v = x < 4 ? 0 : 255;
      strip[o] = v;
      strip[o + 1] = v;
      strip[o + 2] = v;
      strip[o + 3] = 255;
    }
  }
  const src = { data: strip, width: 8, height: 4 };
  const plain = sampleCells(src, 4, 1);
  assert.equal(plain.lum[1], 0);
  const lens: Lens = { x: 0.85, y: 0.5, radius: 0.3, strength: 1, aspect: 1 };
  const warped = sampleCells(src, 4, 1, lens);
  assert.ok(warped.lum[1] > 0.1);
  assert.ok(warped.lum[1] < 1);
  assert.ok(warped.lum[3] > 0.9);
});

/* ── layout ── */

test("layout fits the art inside the stage and preserves aspect", () => {
  const layout = layoutFor(1000, 600, 16 / 9, 7, 1.62);
  assert.ok(layout.cols > 40 && layout.rows > 20);
  assert.ok(layout.x >= 0 && layout.y >= 0);
  assert.ok(layout.x + layout.w <= layout.width);
  assert.ok(layout.y + layout.h <= layout.height);
  const aspect = layout.w / layout.h;
  assert.ok(Math.abs(aspect - 16 / 9) < 0.12);
  const portrait = layoutFor(320, 520, null, 6, 1);
  assert.equal(portrait.w, portrait.cols * portrait.cellW);
  assert.equal(portrait.h, portrait.rows * portrait.cellH);
  assert.ok(portrait.x + portrait.w <= 320);
});

/* ── colour ── */

test("colour modes map ink, duotone and source colour", () => {
  assert.deepEqual(cellColor([120, 50, 10], 0.5, "mono", INK, ACCENT), INK);
  assert.deepEqual(cellColor([120, 50, 10], 1, "duotone", INK, ACCENT), INK);
  assert.deepEqual(cellColor([120, 50, 10], 0, "duotone", INK, ACCENT), ACCENT);
  const lit = cellColor([120, 50, 10], 0.9, "color", INK, ACCENT);
  const dim = cellColor([120, 50, 10], 0.2, "color", INK, ACCENT);
  assert.ok(lit[0] > dim[0]);
  assert.equal(hexToRgb("#fff")[0], 255);
  assert.equal(rgbToHex([255, 0, 128]), "#ff0080");
});

/* ── LZW + GIF ── */

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s;
  };
}

test("LZW round-trips small and large frames, including dictionary resets", () => {
  const rand = lcg(7);
  for (const [minCode, colors, length] of [
    [2, 3, 1],
    [2, 4, 900],
    [4, 16, 5000],
    [8, 256, 20000],
  ] as const) {
    const indices = new Uint8Array(length);
    for (let i = 0; i < length; i++) indices[i] = rand() % colors;
    const encoded = lzwEncode(indices, minCode);
    const decoded = lzwDecode(encoded, minCode);
    assert.equal(decoded.length, indices.length, `length for ${length}`);
    assert.deepEqual(Array.from(decoded), Array.from(indices), `payload for ${length}`);
  }
  assert.equal(lzwDecode(lzwEncode(new Uint8Array(0), 2), 2).length, 0);
});

test("palette quantisation is exact for a two-colour frame", () => {
  const frame = new Uint8Array([
    13, 13, 16, 242, 242, 239, 242, 242, 239, 13, 13, 16,
  ]);
  const palette = buildPalette([frame]);
  const lut = paletteLookup(palette);
  const indices = quantizeFrame(frame, lut);
  assert.deepEqual(Array.from(indices), [0, 1, 1, 0]);
  const entries = Array.from({ length: 1 << palette.bits }, (_, i) => Array.from(palette.colors.subarray(i * 3, i * 3 + 3)));
  assert.ok(entries.some((c) => c[0] === 13 && c[1] === 13 && c[2] === 16));
  assert.ok(entries.some((c) => c[0] === 242 && c[1] === 242 && c[2] === 239));
});

test("a many-colour frame is reduced to at most 256 palette entries", () => {
  const frame = new Uint8Array(64 * 64 * 3);
  for (let i = 0; i < 64 * 64; i++) {
    frame[i * 3] = (i * 7) % 256;
    frame[i * 3 + 1] = (i * 13) % 256;
    frame[i * 3 + 2] = (i * 29) % 256;
  }
  const palette = buildPalette([frame]);
  assert.ok(palette.bits >= 2 && palette.bits <= 8);
  assert.ok(1 << palette.bits <= 256);
  const indices = quantizeFrame(frame, paletteLookup(palette));
  assert.equal(indices.length, 64 * 64);
  for (const i of indices) assert.ok(i < 1 << palette.bits);
});

test("encoded GIF has the right signature, trailer and decodable frames", () => {
  const w = 3;
  const h = 2;
  const frameA = new Uint8Array(w * h * 3);
  const frameB = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    frameA[i * 3] = i % 2 ? 242 : 13;
    frameA[i * 3 + 1] = i % 2 ? 242 : 13;
    frameA[i * 3 + 2] = i % 2 ? 239 : 16;
    frameB[i * 3] = 229;
    frameB[i * 3 + 1] = 233;
    frameB[i * 3 + 2] = 75;
  }
  const palette = buildPalette([frameA, frameB]);
  const gif = encodeGif({ width: w, height: h, frames: [frameA, frameB], palette, delayCs: 8 });
  assert.equal(String.fromCharCode(...gif.subarray(0, 6)), "GIF89a");
  assert.equal(gif[gif.length - 1], 0x3b);
  const parsed = parseGif(gif);
  assert.equal(parsed.width, w);
  assert.equal(parsed.height, h);
  assert.equal(parsed.frames.length, 2);
  assert.equal(parsed.frames[0].delayCs, 8);
  const lut = paletteLookup(palette);
  assert.deepEqual(Array.from(parsed.frames[0].indices), Array.from(quantizeFrame(frameA, lut)));
  assert.deepEqual(Array.from(parsed.frames[1].indices), Array.from(quantizeFrame(frameB, lut)));
});

/* ── SVG + text exports ── */

test("SVG export is well formed and mode-specific", () => {
  const cap = capture(6, 4, (x) => x / 5);
  const ascii = svgFromCapture(cap, settings(), { cell: 6 });
  assert.ok(ascii.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(ascii.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(ascii.trimEnd().endsWith("</svg>"));
  assert.ok(ascii.includes("<text "));
  assert.equal((ascii.match(/<text /g) ?? []).length, 4);
  assert.ok(!ascii.includes("NaN") && !ascii.includes("undefined"));

  const dots = svgFromCapture({ ...cap, mode: "dot" }, settings({ mode: "dot" }), { cell: 6 });
  assert.ok((dots.match(/<circle /g) ?? []).length > 10);

  const dither = svgFromCapture({ ...cap, mode: "dither" }, settings({ mode: "dither" }), { cell: 6 });
  assert.ok((dither.match(/<rect /g) ?? []).length > 3);

  const braille = svgFromCapture(
    {
      ...capture(4, 2, (x, y) => (x + y) % 2),
      mode: "braille",
      dotCols: 8,
      dotRows: 8,
      dotTone: Float32Array.from({ length: 64 }, (_, i) => (i % 3 === 0 ? 1 : 0)),
    },
    settings({ mode: "braille" }),
    { cell: 6 },
  );
  assert.ok(braille.includes("<text "));
});

test("a custom ramp is escaped in SVG", () => {
  const cap: Capture = {
    ...capture(3, 1, () => 0),
    mode: "ascii",
    tone: Float32Array.from([0, 0.5, 1]),
  };
  const svg = svgFromCapture(cap, settings({ ramp: " .<&" }), { cell: 6 });
  assert.ok(!svg.includes("<&"));
  assert.ok(svg.includes("&lt;&amp;"));
});

test("text export keeps the grid and ends with a newline", () => {
  const cap = capture(5, 3, (x) => x / 4);
  const text = textFromCapture(cap, settings());
  assert.ok(text.endsWith("\n"));
  const lines = text.trimEnd().split("\n");
  assert.equal(lines.length, 3);
  for (const line of lines) assert.equal(line.length, 5);
});

/* ── procedural sample ── */

test("the sample frame has a full tonal range, is finite and moves slowly", async () => {
  // Minimal canvas stubs: the sample only needs ImageData, a scratch canvas and drawImage.
  let captured: { width: number; height: number; data: Uint8ClampedArray } | null = null;
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = { ImageData: g.ImageData, document: g.document };
  g.ImageData = class {
    width: number;
    height: number;
    data: Uint8ClampedArray;
    constructor(width: number, height: number) {
      this.width = width;
      this.height = height;
      this.data = new Uint8ClampedArray(width * height * 4);
    }
  };
  g.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        putImageData: (img: { width: number; height: number; data: Uint8ClampedArray }) => {
          captured = { width: img.width, height: img.height, data: Uint8ClampedArray.from(img.data) };
        },
      }),
    }),
  };
  try {
    const { createSample } = await import("../components/lab-tools/ascii-maker/sample.ts");
    const sample = createSample();
    const ctx = { drawImage() {}, imageSmoothingEnabled: true } as unknown as CanvasRenderingContext2D;
    const lumOf = (c: { data: Uint8ClampedArray }) => {
      const out: number[] = [];
      for (let i = 0; i < c.data.length; i += 4) {
        out.push((0.2126 * c.data[i] + 0.7152 * c.data[i + 1] + 0.0722 * c.data[i + 2]) / 255);
      }
      return out.sort((a, b) => a - b);
    };

    sample.draw(ctx, 900, 600, 0);
    const first = captured as unknown as { width: number; height: number; data: Uint8ClampedArray };
    assert.ok(first, "the sample paints into its scratch canvas");
    assert.ok(first.width <= 300, "wide stages are rendered small and upscaled");
    const lum = lumOf(first);
    const at = (q: number) => lum[Math.floor(q * (lum.length - 1))];
    assert.ok(at(0.1) < 0.08, "deep blacks");
    assert.ok(at(0.5) > 0.03 && at(0.5) < 0.5, "a dark but not empty midpoint");
    assert.ok(at(0.99) > 0.7, "bright highlights");
    assert.ok(lum.every((v) => Number.isFinite(v)));
    for (let i = 3; i < first.data.length; i += 4) assert.equal(first.data[i], 255);

    // A tall phone stage stays inside the pixel budget.
    sample.draw(ctx, 330, 540, 0);
    const tall = captured as unknown as { width: number; height: number };
    assert.ok(tall.width * tall.height <= 66_500);

    // Slow motion: half a second later the frame has changed, but not much.
    sample.draw(ctx, 900, 600, 0);
    const a = Uint8ClampedArray.from((captured as unknown as { data: Uint8ClampedArray }).data);
    sample.draw(ctx, 900, 600, 0.5);
    const b = (captured as unknown as { data: Uint8ClampedArray }).data;
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i + 1] - b[i + 1]);
    const mean = diff / (a.length / 4) / 255;
    assert.ok(mean > 0.0003, "the sample is alive");
    assert.ok(mean < 0.05, "the sample drifts, it does not flicker");
  } finally {
    g.ImageData = saved.ImageData;
    g.document = saved.document;
  }
});
