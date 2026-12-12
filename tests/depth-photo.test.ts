import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_VIEW,
  MAX_IMAGE,
  clampView,
  coverFit,
  edgeZoom,
  fitSize,
  hexToRgb01,
  lookOffset,
  rgbToHex,
  stageRatioFor,
} from "../components/lab-tools/depth-photo/params.ts";
import {
  MARCH_SUPPORT,
  boxBlur,
  buildMarchDepth,
  clampEstimate,
  estimateDepth,
  farColor,
  guidedFilter,
  luminance,
  minFilter,
  percentileStretch,
  rectClamp,
  rectUnion,
  resampleBytes,
  updateMarchDepth,
} from "../components/lab-tools/depth-photo/depth.ts";
import {
  FLOW,
  History,
  beginStroke,
  brushRadius,
  createField,
  cropDelta,
  falloff,
  recompose,
  setBase,
  stamp,
  strokeTo,
} from "../components/lab-tools/depth-photo/brush.ts";
import { marchPick, relief, sampleBytes, screenToImageUv } from "../components/lab-tools/depth-photo/march.ts";
import {
  easeOutExpo,
  figureEight,
  lookFromPointer,
  makeSpring,
  springSettled,
  stepSpring,
} from "../components/lab-tools/depth-photo/motion.ts";
import {
  FRAGMENT_SHADER,
  UNIFORM_NAMES,
  VERTEX_SHADER,
  stepsFor,
} from "../components/lab-tools/depth-photo/shader.ts";
import {
  abbreviateDataUrls,
  buildEmbedHtml,
  embedSettings,
  escapeHtml,
  isDataUrl,
  safeJson,
  viewerScript,
} from "../components/lab-tools/depth-photo/embed.ts";
import { fbm1, hash01, mulberry32 } from "../components/lab-tools/depth-photo/rng.ts";

/** A solid RGBA picture. */
function solid(w: number, h: number, r: number, g: number, b: number) {
  const a = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    a[i * 4] = r;
    a[i * 4 + 1] = g;
    a[i * 4 + 2] = b;
    a[i * 4 + 3] = 255;
  }
  return a;
}

/** Left half `l`, right half `r` (grey levels). */
function halves(w: number, h: number, l: number, r: number) {
  const a = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = x < w / 2 ? l : r;
      const i = (y * w + x) * 4;
      a[i] = a[i + 1] = a[i + 2] = v;
      a[i + 3] = 255;
    }
  }
  return a;
}

const mean = (a: ArrayLike<number>, from: number, to: number) => {
  let s = 0;
  for (let i = from; i < to; i++) s += a[i];
  return s / (to - from);
};

/* ───────────── params ───────────── */

test("fitSize scales the long side to 1600 and never upscales", () => {
  assert.deepEqual(fitSize(4000, 3000, MAX_IMAGE), { w: 1600, h: 1200 });
  assert.deepEqual(fitSize(3000, 6000, MAX_IMAGE), { w: 800, h: 1600 });
  assert.deepEqual(fitSize(800, 600, MAX_IMAGE), { w: 800, h: 600 });
  assert.deepEqual(fitSize(1600, 1600, MAX_IMAGE), { w: 1600, h: 1600 });
  assert.deepEqual(fitSize(0, 10, MAX_IMAGE), { w: 1, h: 1 });
  const huge = fitSize(20000, 100, MAX_IMAGE);
  assert.equal(huge.w, 1600);
  assert.ok(huge.h >= 1);
});

test("clampView repairs bad input and keeps good input", () => {
  const v = clampView({ parallax: 9, fog: -2, dof: NaN, fogColor: "red", depthScale: 0 });
  assert.equal(v.parallax, 1);
  assert.equal(v.fog, 0);
  assert.equal(v.dof, DEFAULT_VIEW.dof);
  assert.equal(v.fogColor, DEFAULT_VIEW.fogColor);
  assert.equal(v.depthScale, 0.3);
  assert.deepEqual(clampView(DEFAULT_VIEW), DEFAULT_VIEW);
});

test("coverFit crops the long axis and zoom shrinks the visible area", () => {
  const wide = coverFit(1600, 800, 1000, 1000, 1);
  assert.equal(wide[0], 1);
  assert.ok(Math.abs(wide[1] - 0.5) < 1e-9);
  const tall = coverFit(500, 1000, 1000, 1000, 1);
  assert.ok(Math.abs(tall[0] - 0.5) < 1e-9);
  assert.equal(tall[1], 1);
  const zoomed = coverFit(1000, 1000, 1000, 1000, 1.25);
  assert.ok(Math.abs(zoomed[0] - 0.8) < 1e-9);
  assert.equal(coverFit(1000, 1000, 1000, 1000, 0.5)[0], 1);
});

test("edgeZoom grows with parallax and covers the camera travel", () => {
  assert.ok(edgeZoom(0, 1) >= 1);
  assert.ok(edgeZoom(1, 1) > edgeZoom(0.5, 1));
  assert.ok(edgeZoom(0.5, 2) > edgeZoom(0.5, 1));
});

test("lookOffset scales y by the picture aspect so motion is isotropic", () => {
  const [x, y] = lookOffset(1, 1, 1, 1.6);
  assert.ok(Math.abs(y / x - 1.6) < 1e-9);
  assert.deepEqual(lookOffset(0, 0, 1, 1.6), [0, 0]);
  assert.deepEqual(lookOffset(1, 1, 0, 1.6), [0, 0]);
});

test("colour helpers round-trip", () => {
  assert.deepEqual(hexToRgb01("#ff0000"), [1, 0, 0]);
  assert.equal(rgbToHex(255, 128, 0), "#ff8000");
  assert.equal(rgbToHex(-5, 300, 12.4), "#00ff0c");
  assert.deepEqual(hexToRgb01("nope"), hexToRgb01(DEFAULT_VIEW.fogColor));
});

test("stageRatioFor follows the picture inside a friendly range", () => {
  assert.equal(stageRatioFor(1600, 1000), "1600 / 1000");
  assert.equal(stageRatioFor(100, 1000), "800 / 1000");
  assert.equal(stageRatioFor(5000, 1000), "2000 / 1000");
});

/* ───────────── filters ───────────── */

test("boxBlur keeps constants and does not touch its input", () => {
  const src = new Float32Array(20 * 10).fill(0.4);
  const copy = src.slice();
  const out = boxBlur(src, 20, 10, 3, 2);
  for (const v of out) assert.ok(Math.abs(v - 0.4) < 1e-5);
  assert.deepEqual(src, copy);
  assert.deepEqual(boxBlur(src, 20, 10, 0), src);
});

test("boxBlur spreads an impulse and conserves its mass away from the border", () => {
  const w = 41;
  const h = 41;
  const src = new Float32Array(w * h);
  src[20 * w + 20] = 1;
  const out = boxBlur(src, w, h, 2, 1);
  let sum = 0;
  for (const v of out) sum += v;
  assert.ok(Math.abs(sum - 1) < 1e-4);
  assert.ok(out[20 * w + 20] < 1 && out[20 * w + 20] > 0);
  assert.ok(out[20 * w + 22] > 0);
  assert.equal(out[20 * w + 24], 0);
});

test("percentileStretch maps to 0..1 and survives flat input", () => {
  const a = Float32Array.from({ length: 1000 }, (_, i) => 10 + i / 10);
  const out = percentileStretch(a);
  assert.ok(Math.min(...out) >= 0 && Math.max(...out) <= 1);
  assert.equal(out[0], 0);
  assert.equal(out[999], 1);
  const flat = percentileStretch(new Float32Array(50).fill(3));
  for (const v of flat) assert.equal(v, 0.5);
  assert.equal(percentileStretch(new Float32Array(0)).length, 0);
});

test("guidedFilter keeps an edge that the guide has and a plain blur loses", () => {
  const w = 40;
  const h = 8;
  const guide = new Float32Array(w * h);
  const p = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      guide[y * w + x] = x < 20 ? 0.1 : 0.9;
      p[y * w + x] = x < 20 ? 0 : 1;
    }
  }
  const soft = boxBlur(p, w, h, 4, 2);
  const guided = guidedFilter(soft, guide, w, h, 4, 0.0016);
  const row = 4 * w;
  const stepSoft = soft[row + 21] - soft[row + 18];
  const stepGuided = guided[row + 21] - guided[row + 18];
  assert.ok(stepGuided > stepSoft + 0.15, `guided ${stepGuided} vs soft ${stepSoft}`);
});

test("minFilter spreads the far value into near neighbours", () => {
  const w = 9;
  const h = 1;
  const src = Uint8Array.from([200, 200, 200, 200, 0, 200, 200, 200, 200]);
  const out = minFilter(src, w, h, 1);
  assert.deepEqual([...out], [200, 200, 200, 0, 0, 0, 200, 200, 200]);
  assert.deepEqual([...minFilter(src, w, h, 0)], [...src]);
});

test("luminance weights green most", () => {
  const rgba = Uint8ClampedArray.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
  const l = luminance(rgba, 3, 1);
  assert.ok(l[1] > l[0] && l[0] > l[2]);
});

test("rect helpers", () => {
  assert.deepEqual(rectUnion({ x0: 1, y0: 1, x1: 3, y1: 3 }, { x0: 0, y0: 2, x1: 2, y1: 5 }), {
    x0: 0,
    y0: 1,
    x1: 3,
    y1: 5,
  });
  assert.equal(rectUnion(null, null), null);
  assert.deepEqual(rectClamp({ x0: -4.2, y0: -1, x1: 5.1, y1: 99 }, 10, 10), { x0: 0, y0: 0, x1: 6, y1: 10 });
  assert.equal(rectClamp({ x0: 20, y0: 0, x1: 30, y1: 5 }, 10, 10), null);
});

/* ───────────── the depth heuristic ───────────── */

test("estimateDepth: lower in the frame is nearer on a flat picture", () => {
  const w = 40;
  const h = 40;
  const d = estimateDepth(solid(w, h, 120, 120, 120), w, h, { vertical: 1, luma: 0, detail: 0, smooth: 0.5 });
  assert.equal(d.length, w * h);
  assert.ok(mean(d, 38 * w, 40 * w) > mean(d, 0, 2 * w) + 150);
  for (let y = 1; y < h; y++) assert.ok(d[y * w + 5] >= d[(y - 1) * w + 5] - 1);
});

test("estimateDepth: is deterministic and stays in range", () => {
  const w = 32;
  const h = 24;
  const rnd = mulberry32(4);
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < rgba.length; i++) rgba[i] = i % 4 === 3 ? 255 : Math.floor(rnd() * 256);
  const a = estimateDepth(rgba, w, h);
  const b = estimateDepth(rgba, w, h);
  assert.deepEqual(a, b);
  assert.ok(a.every((v) => v >= 0 && v <= 255));
  assert.ok(Math.max(...a) - Math.min(...a) > 100, "uses most of the range");
});

test("estimateDepth: invert flips near and far", () => {
  const w = 30;
  const h = 30;
  const rgba = halves(w, h, 40, 210);
  const o = { vertical: 0.8, luma: 0.4, detail: 0.2, smooth: 0.3 };
  const a = estimateDepth(rgba, w, h, { ...o, invert: false });
  const b = estimateDepth(rgba, w, h, { ...o, invert: true });
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] + b[i] - 255) <= 1);
});

test("estimateDepth: the brightness cue can point either way", () => {
  const w = 40;
  const h = 20;
  const rgba = halves(w, h, 30, 220);
  const base = { vertical: 0, detail: 0, smooth: 0 };
  const lightNear = estimateDepth(rgba, w, h, { ...base, luma: 1 });
  const darkNear = estimateDepth(rgba, w, h, { ...base, luma: -1 });
  const right = (d: Uint8Array) => mean(d, 10 * w + 30, 10 * w + 38);
  const left = (d: Uint8Array) => mean(d, 10 * w + 2, 10 * w + 10);
  assert.ok(right(lightNear) > left(lightNear) + 100);
  assert.ok(left(darkNear) > right(darkNear) + 100);
});

test("estimateDepth: with every cue off the map is a flat middle grey", () => {
  const d = estimateDepth(solid(12, 12, 9, 9, 9), 12, 12, { vertical: 0, luma: 0, detail: 0, smooth: 0.2 });
  assert.ok(d.every((v) => v === 128));
});

test("estimateDepth: more smoothing means a smoother map", () => {
  const w = 48;
  const h = 48;
  const rnd = mulberry32(9);
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = Math.floor(rnd() * 256);
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v;
    rgba[i * 4 + 3] = 255;
  }
  const rough = (d: Uint8Array) => {
    let s = 0;
    for (let y = 0; y < h; y++) for (let x = 1; x < w; x++) s += Math.abs(d[y * w + x] - d[y * w + x - 1]);
    return s;
  };
  const o = { vertical: 0.2, luma: 1, detail: 0 };
  assert.ok(rough(estimateDepth(rgba, w, h, { ...o, smooth: 1 })) < rough(estimateDepth(rgba, w, h, { ...o, smooth: 0 })));
});

test("clampEstimate keeps options in range", () => {
  const e = clampEstimate({ vertical: 4, luma: -9, detail: NaN, smooth: -1, invert: "yes" as unknown as boolean });
  assert.equal(e.vertical, 1);
  assert.equal(e.luma, -1);
  assert.equal(e.smooth, 0);
  assert.equal(e.invert, false);
});

test("farColor averages the farthest pixels", () => {
  const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 10, 10, 10, 255]);
  const depth = Uint8Array.from([0, 50, 200, 250]);
  const [r, g, b] = farColor(rgba, depth, 0.25);
  assert.deepEqual([r, g, b], [255, 0, 0]);
  const [r2] = farColor(rgba, depth, 0.5);
  assert.equal(Math.round(r2), 128);
});

test("resampleBytes keeps corners", () => {
  const src = Uint8Array.from([1, 2, 3, 4]);
  const up = resampleBytes(src, 2, 2, 4, 4);
  assert.equal(up[0], 1);
  assert.equal(up[3], 2);
  assert.equal(up[12], 3);
  assert.equal(up[15], 4);
});

/* ───────────── march depth ───────────── */

test("buildMarchDepth spreads far over near edges and keeps flat areas flat", () => {
  const w = 30;
  const h = 10;
  const raw = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * w + x] = x < 15 ? 220 : 20;
  const m = buildMarchDepth(raw, w, h);
  assert.equal(m[5 * w + 2], 220);
  assert.equal(m[5 * w + 27], 20);
  // the step now starts inside the near side
  assert.ok(m[5 * w + 14] < 220);
  // never darker than the far value or brighter than the near value
  assert.ok(m.every((v) => v >= 20 && v <= 220));
});

test("updateMarchDepth matches a full rebuild for every pixel it writes", () => {
  const w = 60;
  const h = 40;
  const rnd = mulberry32(2);
  const raw = new Uint8Array(w * h);
  for (let i = 0; i < raw.length; i++) raw[i] = Math.floor(rnd() * 256);
  const march = buildMarchDepth(raw, w, h);
  const before = march.slice();
  // change a block
  const rect = { x0: 20, y0: 12, x1: 34, y1: 26 };
  for (let y = rect.y0; y < rect.y1; y++) for (let x = rect.x0; x < rect.x1; x++) raw[y * w + x] = (x * 13 + y * 7) & 255;
  const wrote = updateMarchDepth(raw, march, w, h, rect);
  assert.ok(wrote);
  const full = buildMarchDepth(raw, w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside = x >= wrote.x0 && x < wrote.x1 && y >= wrote.y0 && y < wrote.y1;
      if (inside) assert.equal(march[y * w + x], full[y * w + x], `pixel ${x},${y}`);
      else assert.equal(march[y * w + x], before[y * w + x]);
    }
  }
  // and the whole map agrees, since the support covers every changed pixel
  assert.deepEqual(march, full);
  assert.ok(wrote.x0 === rect.x0 - MARCH_SUPPORT);
});

test("updateMarchDepth handles a rect on the border", () => {
  const w = 24;
  const h = 18;
  const raw = new Uint8Array(w * h).fill(100);
  const march = buildMarchDepth(raw, w, h);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) raw[y * w + x] = 250;
  updateMarchDepth(raw, march, w, h, { x0: 0, y0: 0, x1: 6, y1: 5 });
  assert.deepEqual(march, buildMarchDepth(raw, w, h));
});

/* ───────────── brush ───────────── */

function flatField(w = 60, h = 40, v = 100) {
  return createField(new Uint8Array(w * h).fill(v), w, h);
}

test("falloff is 1 in the middle and 0 at the rim", () => {
  assert.equal(falloff(0), 1);
  assert.equal(falloff(1), 0);
  assert.equal(falloff(2), 0);
  assert.ok(falloff(0.3) > falloff(0.6));
});

test("near raises, far lowers, both toward the extremes and never past them", () => {
  const f = flatField();
  stamp(f, 30, 20, 10, 1, "near");
  assert.ok(f.final[20 * 60 + 30] > 100);
  for (let i = 0; i < 80; i++) stamp(f, 30, 20, 10, 1, "near");
  assert.equal(f.final[20 * 60 + 30], 255);
  const g = flatField();
  for (let i = 0; i < 80; i++) stamp(g, 30, 20, 10, 1, "far");
  assert.equal(g.final[20 * 60 + 30], 0);
  assert.equal(g.final[0], 100, "far from the brush is untouched");
});

test("a stamp is soft: weaker toward the rim, nothing outside it", () => {
  const f = flatField();
  stamp(f, 30, 20, 10, 1, "near", 4);
  const centre = f.final[20 * 60 + 30] - 100;
  const edge = f.final[20 * 60 + 38] - 100;
  assert.ok(centre > edge && edge >= 0);
  assert.equal(f.final[20 * 60 + 41], 100);
});

test("strength scales the change", () => {
  const a = flatField();
  const b = flatField();
  stamp(a, 30, 20, 10, 0.2, "near");
  stamp(b, 30, 20, 10, 1, "near");
  assert.ok(b.final[20 * 60 + 30] - 100 > a.final[20 * 60 + 30] - 100);
  const none = flatField();
  stamp(none, 30, 20, 10, 0, "near");
  assert.equal(none.final[20 * 60 + 30], 100);
});

test("erase brings the estimate back and removes the edit", () => {
  const f = flatField();
  for (let i = 0; i < 30; i++) stamp(f, 30, 20, 10, 1, "near");
  assert.ok(f.final[20 * 60 + 30] > 200);
  for (let i = 0; i < 80; i++) stamp(f, 30, 20, 10, 1, "erase");
  assert.equal(f.final[20 * 60 + 30], 100);
  assert.equal(f.delta[20 * 60 + 30], 0);
});

test("smooth pulls a spike toward its neighbours", () => {
  const w = 60;
  const h = 40;
  const base = new Uint8Array(w * h).fill(50);
  for (let y = 18; y < 22; y++) for (let x = 28; x < 32; x++) base[y * w + x] = 250;
  const f = createField(base, w, h);
  const peak0 = f.final[20 * w + 30];
  for (let i = 0; i < 20; i++) stamp(f, 30, 20, 12, 1, "smooth");
  assert.ok(f.final[20 * w + 30] < peak0 - 40);
  assert.ok(f.final[20 * w + 26] > 50, "the surroundings rise a little");
});

test("stamps outside the grid do nothing and edge stamps stay in bounds", () => {
  const f = flatField();
  assert.equal(stamp(f, -50, -50, 5, 1, "near"), null);
  const r = stamp(f, 0, 0, 8, 1, "near");
  assert.ok(r && r.x0 === 0 && r.y0 === 0);
  assert.ok(f.final.length === 60 * 40);
});

test("a stroke stamps at an even spacing and reports what it touched", () => {
  const f = flatField(200, 40);
  const st = beginStroke();
  const first = strokeTo(f, st, 20, 20, 8, 0.5, "near");
  assert.ok(first);
  const touched = strokeTo(f, st, 120, 20, 8, 0.5, "near");
  assert.ok(touched && touched.x1 > 100);
  // continuous along the path: no gaps
  for (let x = 20; x <= 120; x += 2) assert.ok(f.final[20 * 200 + x] > 100, `gap at x=${x}`);
  assert.ok(st.dirty && st.dirty.x0 <= 12 && st.dirty.x1 >= 128);
  // a second call with no movement is a no-op
  assert.equal(strokeTo(f, st, 120, 20, 8, 0.5, "near"), null);
});

test("a single click is visible thanks to the first-stamp boost", () => {
  const f = flatField();
  const st = beginStroke();
  strokeTo(f, st, 30, 20, 10, 0.6, "near");
  assert.ok(f.final[20 * 60 + 30] >= 100 + Math.floor(155 * 0.6 * FLOW * 3) - 2);
});

test("delta keeps the estimate recoverable: setBase recomposes", () => {
  const f = flatField();
  for (let i = 0; i < 10; i++) stamp(f, 30, 20, 10, 1, "near");
  const edited = f.final[20 * 60 + 30];
  setBase(f, new Uint8Array(60 * 40).fill(10));
  assert.ok(f.final[20 * 60 + 30] > 10);
  assert.ok(f.final[0] === 10);
  assert.ok(edited > 100);
  f.delta.fill(0);
  recompose(f);
  assert.ok(f.final.every((v) => v === 10));
});

test("history undoes and redoes a stroke exactly", () => {
  const f = flatField();
  const h = new History();
  const snap = f.delta.slice();
  const st = beginStroke();
  strokeTo(f, st, 20, 20, 8, 1, "near");
  strokeTo(f, st, 40, 22, 8, 1, "near");
  const rect = rectClampLocal(st.dirty!, 60, 40);
  const after = f.final.slice();
  h.push({ rect, before: cropDelta(snap, 60, rect), after: cropDelta(f.delta, 60, rect) });
  assert.ok(h.canUndo && !h.canRedo);
  h.undo(f);
  assert.ok(f.final.every((v) => v === 100));
  assert.ok(h.canRedo);
  h.redo(f);
  assert.deepEqual(f.final, after);
  assert.equal(h.undo(flatField()) === null, false);
});

function rectClampLocal(r: { x0: number; y0: number; x1: number; y1: number }, w: number, h: number) {
  return {
    x0: Math.max(0, Math.floor(r.x0)),
    y0: Math.max(0, Math.floor(r.y0)),
    x1: Math.min(w, Math.ceil(r.x1)),
    y1: Math.min(h, Math.ceil(r.y1)),
  };
}

test("history drops the redo stack on a new edit and bounds its memory", () => {
  const f = flatField();
  const h = new History(5000);
  const rect = { x0: 0, y0: 0, x1: 30, y1: 30 };
  const entry = () => ({ rect, before: new Float32Array(900), after: new Float32Array(900) });
  h.push(entry());
  h.undo(f);
  assert.ok(h.canRedo);
  h.push(entry());
  assert.ok(!h.canRedo);
  for (let i = 0; i < 20; i++) h.push(entry());
  let n = 0;
  while (h.undo(f)) n++;
  assert.ok(n < 21 && n >= 1, `kept ${n}`);
  h.clear();
  assert.ok(!h.canUndo);
});

test("brushRadius grows with the slider and stays sane", () => {
  assert.ok(brushRadius(0, 800) >= 2);
  assert.ok(brushRadius(1, 800) > brushRadius(0.5, 800));
  assert.ok(brushRadius(5, 800) === brushRadius(1, 800));
});

/* ───────────── ray march picking ───────────── */

test("sampleBytes is bilinear between texel centres and clamps at the edge", () => {
  const data = Uint8Array.from([0, 255, 0, 255]); // 2x2
  assert.ok(Math.abs(sampleBytes(data, 2, 2, 0.25, 0.25) - 0) < 1e-9);
  assert.ok(Math.abs(sampleBytes(data, 2, 2, 0.75, 0.25) - 1) < 1e-9);
  assert.ok(Math.abs(sampleBytes(data, 2, 2, 0.5, 0.5) - 0.5) < 1e-9);
  assert.equal(sampleBytes(data, 2, 2, -3, -3), 0);
  assert.equal(sampleBytes(data, 2, 2, 9, 0.2), 1);
});

test("relief stretches around the middle", () => {
  assert.equal(relief(0.5, 2), 0.5);
  assert.equal(relief(0.75, 2), 1);
  assert.equal(relief(0.25, 2), 0);
  assert.equal(relief(0.75, 1), 0.75);
  assert.ok(Math.abs(relief(0.75, 0.5) - 0.625) < 1e-9);
});

test("marchPick with no camera offset returns the pixel itself", () => {
  const m = new Uint8Array(16).fill(200);
  const r = marchPick(m, 4, 4, 0.3, 0.6, 0, 0, 0.5, 1);
  assert.deepEqual([r.u, r.v], [0.3, 0.6]);
});

test("marchPick on a flat plane lands where the shader maths says", () => {
  const plane = 0.4; // layer height of the flat surface
  const m = new Uint8Array(64).fill(Math.round(plane * 255));
  const off = [0.03, -0.01] as const;
  const pivot = 0.5;
  const r = marchPick(m, 8, 8, 0.5, 0.5, off[0], off[1], pivot, 1, 128);
  assert.ok(Math.abs(r.layer - plane) < 0.01, `layer ${r.layer}`);
  assert.ok(Math.abs(r.u - (0.5 + off[0] * (r.layer - pivot))) < 1e-6);
  assert.ok(Math.abs(r.v - (0.5 + off[1] * (r.layer - pivot))) < 1e-6);
});

test("marchPick: the pivot layer does not move, nearer layers move opposite to farther ones", () => {
  const near = new Uint8Array(64).fill(255);
  const far = new Uint8Array(64).fill(0);
  const a = marchPick(near, 8, 8, 0.5, 0.5, 0.04, 0, 0.5, 1);
  const b = marchPick(far, 8, 8, 0.5, 0.5, 0.04, 0, 0.5, 1);
  assert.ok(a.u > 0.5 && b.u < 0.5);
  const still = marchPick(new Uint8Array(64).fill(128), 8, 8, 0.5, 0.5, 0.04, 0, 128 / 255, 1, 256);
  assert.ok(Math.abs(still.u - 0.5) < 0.002);
});

test("marchPick sees a near object in front of a far one", () => {
  const w = 40;
  const h = 4;
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = x >= 18 && x < 28 ? 255 : 0;
  // a pixel to the right of the object, camera shifted so the object's top would cover it
  const hit = marchPick(m, w, h, 29.5 / w, 0.5, -0.2, 0, 0.5, 1, 96);
  assert.ok(hit.layer > 0.9, `layer ${hit.layer}`);
  const clear = marchPick(m, w, h, 38.5 / w, 0.5, -0.02, 0, 0.5, 1, 96);
  assert.ok(clear.layer < 0.1);
});

test("screenToImageUv inverts the cover fit", () => {
  const fit = coverFit(1000, 500, 1000, 1000, 1.1);
  const [u, v] = screenToImageUv(0.5, 0.5, fit);
  assert.ok(Math.abs(u - 0.5) < 1e-9 && Math.abs(v - 0.5) < 1e-9);
  const [u0] = screenToImageUv(0, 0.5, fit);
  assert.ok(u0 > 0 && u0 < 0.1);
});

/* ───────────── motion ───────────── */

test("the camera spring settles on its target without overshooting wildly", () => {
  const s = makeSpring(-1, 0.5);
  let peak = 0;
  for (let i = 0; i < 600; i++) {
    stepSpring(s, 0.4, -0.2, 1 / 60);
    peak = Math.max(peak, Math.abs(s.x - 0.4));
  }
  assert.ok(springSettled(s, 0.4, -0.2));
  assert.ok(peak <= 1.4 + 1e-9);
});

test("the spring is stable for a huge time step", () => {
  const s = makeSpring(0, 0);
  stepSpring(s, 1, 1, 0.25);
  assert.ok(Number.isFinite(s.x) && Number.isFinite(s.vx));
  assert.ok(Math.abs(s.x) < 3);
});

test("the figure-8 loops exactly and stays inside its box", () => {
  const [x0, y0] = figureEight(0, 6, 0.9, 0.45);
  const [x1, y1] = figureEight(6, 6, 0.9, 0.45);
  assert.ok(Math.abs(x0 - x1) < 1e-9 && Math.abs(y0 - y1) < 1e-9);
  assert.deepEqual([x0, y0], [0, 0]);
  let maxX = 0;
  let maxY = 0;
  let crossings = 0;
  let prev = 0;
  for (let t = 0; t <= 6; t += 0.01) {
    const [x, y] = figureEight(t, 6, 0.9, 0.45);
    maxX = Math.max(maxX, Math.abs(x));
    maxY = Math.max(maxY, Math.abs(y));
    if (prev !== 0 && Math.sign(x) !== Math.sign(prev) && Math.abs(x) > 1e-6) crossings++;
    if (Math.abs(x) > 1e-6) prev = x;
  }
  assert.ok(maxX <= 0.9 + 1e-9 && maxY <= 0.45 + 1e-9);
  assert.ok(maxX > 0.89 && maxY > 0.44);
  assert.ok(crossings >= 1);
});

test("lookFromPointer is centred in the middle and bounded at the ends", () => {
  assert.deepEqual(lookFromPointer(150, 100, 100, 50, 100, 100), [0, 0]);
  const [lx] = lookFromPointer(200, 100, 100, 50, 100, 100);
  assert.ok(Math.abs(lx - 1) < 1e-9);
  const [far] = lookFromPointer(9999, 100, 100, 50, 100, 100);
  assert.ok(far <= 1.15 && far >= 1, `far ${far}`);
  const a = lookFromPointer(130, 100, 100, 50, 100, 100)[0];
  const b = lookFromPointer(170, 100, 100, 50, 100, 100)[0];
  assert.ok(a < 0 && b > 0 && b > a);
});

test("easeOutExpo runs 0 to 1", () => {
  assert.equal(easeOutExpo(0) < 0.01, true);
  assert.equal(easeOutExpo(1), 1);
  assert.equal(easeOutExpo(2), 1);
  assert.ok(easeOutExpo(0.5) > 0.9);
});

/* ───────────── shader and embed ───────────── */

test("every named uniform is declared in the fragment shader", () => {
  for (const n of UNIFORM_NAMES) {
    assert.match(FRAGMENT_SHADER, new RegExp(`uniform\\s+\\w+\\s+${n}\\s*;`), n);
  }
  assert.match(FRAGMENT_SHADER, /^#version 300 es/);
  assert.match(VERTEX_SHADER, /^#version 300 es/);
  const declared = [...FRAGMENT_SHADER.matchAll(/uniform\s+\w+\s+(\w+)\s*;/g)].map((m) => m[1]);
  assert.deepEqual(declared.sort(), [...UNIFORM_NAMES].sort());
});

test("stepsFor stays within the shader's loop bound", () => {
  assert.equal(stepsFor(0, 1600), 6);
  assert.ok(stepsFor(10, 1600) <= 44);
  assert.ok(stepsFor(0.02, 1600) > stepsFor(0.005, 1600));
  assert.match(FRAGMENT_SHADER, /const int MAXS = 48;/);
});

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

function baseOptions() {
  return {
    imageUrl: JPG,
    depthUrl: PNG,
    imgW: 1600,
    imgH: 1000,
    depthW: 800,
    depthH: 500,
    view: { parallax: 0.5, fog: 0.3, fogColor: "#112233" },
    title: "Dusk over the lake",
  };
}

test("buildEmbedHtml makes one self-contained document", () => {
  const html = buildEmbedHtml(baseOptions());
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<canvas id="v"/);
  assert.equal((html.match(/<script>/g) ?? []).length, 2);
  assert.ok(html.includes(PNG) && html.includes(JPG));
  // nothing is fetched: no src/href/url() pointing at the network
  assert.doesNotMatch(html, /(?:src|href)\s*=\s*["']?https?:/i);
  assert.doesNotMatch(html, /\bimport\s+|fetch\(|XMLHttpRequest/);
});

test("the embed config round-trips and carries the same shader as the page", () => {
  const html = buildEmbedHtml(baseOptions());
  const m = html.match(/window\.__DEPTH_PHOTO__ = (\{[\s\S]*?\});<\/script>/);
  assert.ok(m);
  const cfg = JSON.parse(m[1]);
  assert.equal(cfg.fs, FRAGMENT_SHADER);
  assert.equal(cfg.vs, VERTEX_SHADER);
  assert.deepEqual(cfg.uniforms, [...UNIFORM_NAMES]);
  assert.equal(cfg.w, 1600);
  assert.equal(cfg.dw, 800);
  assert.equal(cfg.settings.parallax, 0.5);
  assert.equal(cfg.settings.fogColor, "#112233");
  assert.equal(cfg.img, JPG);
  assert.equal(cfg.depth, PNG);
  assert.ok(cfg.zoom >= 1);
  assert.deepEqual(cfg.fogRgb.map((n: number) => Math.round(n * 255)), [17, 34, 51]);
});

test("the viewer script is valid JavaScript", () => {
  assert.doesNotThrow(() => new Function(viewerScript()));
  const html = buildEmbedHtml(baseOptions());
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 2);
  for (const s of scripts) assert.doesNotThrow(() => new Function(s));
});

test("embed output escapes the title and cannot be broken out of", () => {
  const html = buildEmbedHtml({ ...baseOptions(), title: `</title><script>alert(1)</script>"` });
  assert.doesNotMatch(html, /<script>alert\(1\)/);
  assert.match(html, /&lt;\/title&gt;/);
  assert.equal((html.match(/<\/script>/g) ?? []).length, 2);
  assert.equal(escapeHtml(`<a href="x">&`), "&lt;a href=&quot;x&quot;&gt;&amp;");
  assert.equal(safeJson({ a: "</script>" }).includes("</script>"), false);
  assert.equal(JSON.parse(safeJson({ a: "</script> " })).a, "</script> ");
});

test("buildEmbedHtml refuses anything that is not an image data URL", () => {
  assert.throws(() => buildEmbedHtml({ ...baseOptions(), imageUrl: "https://example.com/a.jpg" }));
  assert.throws(() => buildEmbedHtml({ ...baseOptions(), depthUrl: "data:text/html;base64,PHNjcmlwdD4=" }));
  assert.ok(isDataUrl(PNG) && isDataUrl(JPG));
  assert.ok(!isDataUrl("data:image/svg+xml;base64,AAAA"));
  assert.ok(!isDataUrl(PNG + '"'));
});

test("embedSettings clamps and rounds what it bakes in", () => {
  const s = embedSettings({ parallax: 7, dof: 0.123456, fogColor: "bad", autoOrbit: false });
  assert.equal(s.parallax, 1);
  assert.equal(s.dof, 0.123);
  assert.equal(s.fogColor, DEFAULT_VIEW.fogColor);
  assert.equal(s.autoOrbit, false);
  assert.equal(s.lightSweep, DEFAULT_VIEW.lightSweep);
});

test("abbreviateDataUrls shortens long payloads and leaves short ones", () => {
  const long = "data:image/png;base64," + "A".repeat(4096);
  const out = abbreviateDataUrls(`x ${long} y ${PNG}`);
  assert.match(out, /data:image\/png;base64,\[3 KB\]/);
  assert.ok(out.length < 200);
});

/* ───────────── rng ───────────── */

test("the seeded generators are deterministic", () => {
  const a = mulberry32(1);
  const b = mulberry32(1);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
  assert.notEqual(mulberry32(1)(), mulberry32(2)());
  assert.equal(hash01(5, 2), hash01(5, 2));
  for (let x = 0; x < 50; x += 0.37) {
    const v = fbm1(x, 3);
    assert.ok(v >= 0 && v <= 1);
  }
  const u = Array.from({ length: 200 }, (_, i) => hash01(i));
  assert.ok(u.every((v) => v >= 0 && v < 1));
});

/* ───────────── background plate, sample photo and sample scene geometry ───────────── */
import {
  backgroundRadius,
  backgroundSupport,
  buildBackground,
  updateBackground,
} from "../components/lab-tools/depth-photo/depth.ts";
import { depthBytesFromRgba } from "../components/lab-tools/depth-photo/forest.ts";
import { Noise, blurChannels, depthGrid, rolloff } from "../components/lab-tools/depth-photo/scene-kit.ts";
import {
  RANGES,
  SCENE_H,
  SHORE_Y,
  WATER_FAR,
  WATER_NEAR,
  buildRidges,
  rangeDepth,
  waterDepth,
  waterRowForDepth,
} from "../components/lab-tools/depth-photo/scene.ts";
import fs from "node:fs";

function naiveMin(src: Uint8Array, w: number, h: number, r: number) {
  const out = new Uint8Array(src.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 255;
      for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++)
        for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) m = Math.min(m, src[j * w + i]);
      out[y * w + x] = m;
    }
  return out;
}

test("minFilter (monotonic queue) equals the brute-force window minimum", () => {
  const w = 37;
  const h = 29;
  const src = new Uint8Array(w * h);
  let a = 12345;
  for (let i = 0; i < src.length; i++) {
    a = (a * 1103515245 + 12345) & 0x7fffffff;
    src[i] = a % 256;
  }
  for (const r of [1, 3, 8, 40]) assert.deepEqual(minFilter(src, w, h, r), naiveMin(src, w, h, r));
});

test("boxBlur keeps a constant image constant and conserves the mean", () => {
  const w = 20;
  const h = 13;
  const flat = new Float32Array(w * h).fill(0.4);
  for (const v of boxBlur(flat, w, h, 4, 3)) assert.ok(Math.abs(v - 0.4) < 1e-5);
  const ch = new Float32Array(w * h * 4);
  for (let i = 0; i < ch.length; i++) ch[i] = (i % 4) + 1;
  const b = blurChannels(ch, w, h, 4, 2, 2);
  for (let i = 0; i < b.length; i++) assert.ok(Math.abs(b[i] - ((i % 4) + 1)) < 1e-4);
});

function plateFixture(w: number, h: number) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const raw = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const near = x > w * 0.45 && x < w * 0.6 && y > h * 0.2; // a near post in front of a far wall
      raw[i] = near ? 220 : 40;
      // the post is dark, the wall is light with a gentle texture
      const v = near ? 20 : 200 + ((x * 7 + y * 13) % 30);
      rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v;
      rgba[i * 4 + 3] = 255;
    }
  return { rgba, raw };
}

test("buildBackground: a pixel on a near object takes the colour of the far side, not its own", () => {
  const w = 120;
  const h = 80;
  const { rgba, raw } = plateFixture(w, h);
  const plate = buildBackground(rgba, raw, w, h);
  // a dark post pixel just inside its edge now reads light (the wall behind it)
  const edge = (40 * w + Math.round(w * 0.46)) * 4;
  assert.ok(rgba[edge] < 40, "the source post is dark");
  assert.ok(plate[edge] > 150, `plate should be light behind the post edge, got ${plate[edge]}`);
  // far pixels stay (nearly) as they were, and alpha is opaque
  const farPx = (40 * w + 10) * 4;
  assert.ok(Math.abs(plate[farPx] - rgba[farPx]) < 40);
  assert.equal(plate[farPx + 3], 255);
  // far from any edge a near surface keeps its own colour
  const bigW = 400;
  const big = plateFixture(bigW, 60);
  const bp = buildBackground(big.rgba, big.raw, bigW, 60);
  const inside = (45 * bigW + Math.round(bigW * 0.525)) * 4;
  assert.ok(bp[inside] < 120, "deep inside a wide object the plate is still near its own colour");
  assert.ok(backgroundRadius(w, h) >= 3);
});

test("updateBackground matches a full rebuild for every pixel it writes", () => {
  const w = 160;
  const h = 100;
  const { rgba, raw } = plateFixture(w, h);
  const plate = buildBackground(rgba, raw, w, h);
  // move the post edge a little, as a brush stroke would
  const rect = { x0: 70, y0: 30, x1: 90, y1: 50 };
  for (let y = rect.y0; y < rect.y1; y++) for (let x = rect.x0; x < rect.x1; x++) raw[y * w + x] = 230;
  const wrote = updateBackground(rgba, raw, plate, w, h, rect);
  assert.ok(wrote);
  const full = buildBackground(rgba, raw, w, h);
  const r = wrote as { x0: number; y0: number; x1: number; y1: number };
  for (let py = r.y0; py < r.y1; py++) {
    for (let px = r.x0; px < r.x1; px++) {
      const k: number = (py * w + px) * 4;
      assert.deepEqual([plate[k], plate[k + 1], plate[k + 2]], [full[k], full[k + 1], full[k + 2]]);
    }
  }
  assert.ok(backgroundSupport(w, h) > backgroundRadius(w, h));
});

test("the shipped forest depth map is a grey PNG of the expected size and range", () => {
  const png = fs.readFileSync(new URL("../public/lab/depth-photo/forest-road-depth.png", import.meta.url));
  assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert.equal(width, 1200);
  assert.equal(height, 800);
  assert.equal(png[24], 8, "8-bit");
  assert.equal(png[25], 0, "greyscale");
  assert.ok(fs.statSync(new URL("../public/lab/depth-photo/forest-road.jpg", import.meta.url)).size > 100_000);
});

test("depthBytesFromRgba takes the red channel", () => {
  const out = depthBytesFromRgba([10, 1, 1, 255, 200, 2, 2, 255, 0, 0, 0, 255], 3, 1);
  assert.deepEqual(Array.from(out), [10, 200, 0]);
});

test("water depth is an exact ground plane: linear in screen row, invertible, monotonic", () => {
  assert.ok(Math.abs(waterDepth(SHORE_Y) - WATER_FAR) < 1e-9);
  assert.ok(Math.abs(waterDepth(SCENE_H) - WATER_NEAR) < 1e-9);
  const d1 = waterDepth(700) - waterDepth(650);
  const d2 = waterDepth(950) - waterDepth(900);
  assert.ok(Math.abs(d1 - d2) < 1e-9, "equal row steps give equal depth steps");
  for (const d of [0.31, 0.5, 0.79]) assert.ok(Math.abs(waterDepth(waterRowForDepth(d)) - d) < 1e-9);
});

test("each sample mountain range sits in front of the last and meets the water without a step", () => {
  assert.ok(RANGES.every((r, i) => i === 0 || r.d > RANGES[i - 1].d));
  const last = RANGES.length - 1;
  assert.ok(Math.abs(rangeDepth(last, 1) - WATER_FAR) < 0.01, "nearest range ends at the water's depth");
});

test("ridge lines are deterministic, finite and stay inside the frame above the shore", () => {
  const a = buildRidges(new Noise(2718));
  const b = buildRidges(new Noise(2718));
  assert.equal(a.length, RANGES.length);
  for (let i = 0; i < a.length; i++) {
    assert.deepEqual(a[i], b[i]);
    for (const y of a[i]) {
      assert.ok(Number.isFinite(y));
      assert.ok(y > 0 && y <= SHORE_Y + 4, `ridge ${i} y=${y}`);
    }
  }
});

test("depthGrid averages a float depth buffer into bytes", () => {
  const dep = new Float32Array(16).fill(0.5);
  dep[0] = 1;
  const g = depthGrid(dep, 4, 4, 2, 2);
  assert.equal(g.length, 4);
  assert.equal(g[3], 128);
  assert.ok(g[0] > 128);
});

test("rolloff is the identity below the knee and never exceeds 1", () => {
  assert.equal(rolloff(0.5), 0.5);
  assert.ok(rolloff(1) < 1 && rolloff(1) > 0.72);
  assert.ok(rolloff(50) <= 1);
  assert.ok(rolloff(2) > rolloff(1));
});

test("buildEmbedHtml carries an optional background plate and still refuses a bad one", () => {
  const withBack = buildEmbedHtml({ ...baseOptions(), backUrl: JPG });
  const cfg = JSON.parse(withBack.match(/window\.__DEPTH_PHOTO__ = (\{.*\});<\/script>/)![1]);
  assert.equal(cfg.back, JPG);
  const without = buildEmbedHtml(baseOptions());
  assert.equal(JSON.parse(without.match(/window\.__DEPTH_PHOTO__ = (\{.*\});<\/script>/)![1]).back, null);
  assert.throws(() => buildEmbedHtml({ ...baseOptions(), backUrl: "https://example.com/x.jpg" }));
});
