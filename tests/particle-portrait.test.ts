import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PARAMS,
  LIMITS,
  SOFTWARE_COUNT,
  buildRecipe,
  clampParams,
  dampingRatio,
  easeToward,
  fitScale,
  frictionC,
  hexLuma,
  hexToRgb,
  isSoftwareRenderer,
  normalizeHex,
  parseRecipe,
  pointerPush,
  rgbToHex,
  serializeRecipe,
  softwareDefaults,
  springK,
  stepToward,
  unitDims,
} from "../components/lab-tools/particle-portrait/params.ts";
import {
  luma,
  mulberry32,
  permuteSet,
  pixelWeights,
  rasterSize,
  sampleRaster,
  type Raster,
} from "../components/lab-tools/particle-portrait/sampling.ts";
import {
  MAX_PARTICLES,
  buildParticleData,
  hilbertIndex,
  isPermutation,
  matchSets,
  meanLumGap,
  meanTravel,
} from "../components/lab-tools/particle-portrait/morph.ts";

/* ───────── helpers ───────── */

function raster(w: number, h: number, fn: (x: number, y: number) => [number, number, number, number]): Raster {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = fn(x, y);
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return { width: w, height: h, data };
}

/** Left half bright, right half dark. */
const halves = (w = 64, h = 64) => raster(w, h, (x) => (x < w / 2 ? [240, 220, 200, 255] : [20, 18, 30, 255]));
/** A vertical gradient, dark at the top and bright at the bottom. */
const ramp = (w = 64, h = 64) =>
  raster(w, h, (_x, y) => {
    const v = Math.round((y / (h - 1)) * 255);
    return [v, v, v, 255];
  });

/* ───────── params ───────── */

test("clampParams pins every number to its limit and survives hostile input", () => {
  const wild = clampParams({
    count: 9e9,
    size: -4,
    stiffness: Infinity,
    damping: NaN,
    radius: "wide",
    strength: 0.123456,
    mode: "bogus",
    colorMode: 7,
    background: "not a colour",
  });
  for (const k of ["count", "size", "stiffness", "damping", "radius", "strength"] as const) {
    assert.ok(Number.isFinite(wild[k]), `${k} is finite`);
    assert.ok(wild[k] >= LIMITS[k].min && wild[k] <= LIMITS[k].max, `${k} inside ${LIMITS[k].min}..${LIMITS[k].max}`);
  }
  assert.equal(wild.count, LIMITS.count.max);
  assert.equal(wild.size, LIMITS.size.min);
  assert.equal(wild.stiffness, DEFAULT_PARAMS.stiffness, "non-finite falls back to the base value");
  assert.equal(wild.mode, DEFAULT_PARAMS.mode);
  assert.equal(wild.colorMode, DEFAULT_PARAMS.colorMode);
  assert.equal(wild.background, DEFAULT_PARAMS.background);
});

test("clampParams snaps to the slider grid without float noise", () => {
  const p = clampParams({ count: 53_217, strength: 0.30000000000000004, size: 2.449 });
  assert.equal(p.count, 55_000);
  assert.equal(p.strength, 0.3);
  assert.equal(p.size, 2.4);
  assert.equal(clampParams(p).count, p.count, "idempotent");
});

test("clampParams tolerates null, arrays and primitives", () => {
  assert.deepEqual(clampParams(null), DEFAULT_PARAMS);
  assert.deepEqual(clampParams(undefined), DEFAULT_PARAMS);
  assert.deepEqual(clampParams("x"), DEFAULT_PARAMS);
  assert.deepEqual(clampParams([1, 2, 3]), DEFAULT_PARAMS);
});

test("hex helpers normalise, convert and reject", () => {
  assert.equal(normalizeHex("#ABC"), "#aabbcc");
  assert.equal(normalizeHex(" #F2D6CC "), "#f2d6cc");
  assert.equal(normalizeHex("f2d6cc"), null);
  assert.equal(normalizeHex(12), null);
  assert.deepEqual(hexToRgb("#ff8000"), [255, 128, 0]);
  assert.equal(rgbToHex(255, 128, 0), "#ff8000");
  assert.equal(rgbToHex(-5, 999, NaN), "#00ff00");
  assert.ok(hexLuma("#ffffff") > 0.99 && hexLuma("#000000") === 0);
});

test("software renderers are detected and get a sane particle count", () => {
  assert.ok(isSoftwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)"));
  assert.ok(isSoftwareRenderer("llvmpipe (LLVM 15.0.7, 256 bits)"));
  assert.ok(!isSoftwareRenderer("ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)"));
  assert.ok(!isSoftwareRenderer(null));
  const soft = softwareDefaults(DEFAULT_PARAMS);
  assert.ok(soft.count <= SOFTWARE_COUNT + LIMITS.count.step);
  assert.ok(soft.count >= LIMITS.count.min);
  assert.equal(softwareDefaults({ ...DEFAULT_PARAMS, count: 10_000 }).count, 10_000, "never raises a low count");
});

test("physics mapping is monotonic and the defaults ring a little", () => {
  let prevK = 0;
  let prevC = 0;
  let prevP = -1;
  for (let i = 0; i <= 20; i++) {
    const v = i / 20;
    assert.ok(springK(v) >= prevK);
    assert.ok(frictionC(v) >= prevC);
    assert.ok(pointerPush(v) >= prevP);
    prevK = springK(v);
    prevC = frictionC(v);
    prevP = pointerPush(v);
  }
  const z = dampingRatio(DEFAULT_PARAMS);
  assert.ok(z > 0.25 && z < 1, `default damping ratio ${z} should overshoot a little but settle`);
  assert.ok(dampingRatio({ stiffness: 0.05, damping: 1 }) > 1, "loose and heavy is overdamped");
});

test("stepToward and easeToward are bounded and frame-rate independent", () => {
  assert.equal(stepToward(0, 1, 1 / 60, 2), 1 / 120);
  assert.equal(stepToward(0.99, 1, 1, 2), 1, "never overshoots");
  assert.equal(stepToward(1, 0, 0.5, 2), 0.75);
  assert.equal(stepToward(0.3, 1, 1, 0), 1, "zero duration jumps");
  const a = easeToward(0, 1, 1 / 30, 3);
  const b = easeToward(easeToward(0, 1, 1 / 60, 3), 1, 1 / 60, 3);
  assert.ok(Math.abs(a - b) < 1e-9, "two half steps equal one whole step");
  assert.equal(easeToward(0.4, 1, 0, 5), 0.4);
});

test("fitScale keeps the picture on stage for any aspect", () => {
  for (const aspect of [0.4, 0.6, 1, 1.54, 2.4, 3]) {
    for (const [w, h] of [
      [0.8, 1],
      [1, 0.66],
      [1, 1],
    ]) {
      const s = fitScale(w, h, aspect);
      assert.ok(s * h <= 2 + 1e-9, `height fits (aspect ${aspect})`);
      assert.ok(s * w <= 2 * aspect + 1e-9, `width fits (aspect ${aspect})`);
      assert.ok(s > 0);
    }
  }
  assert.ok(Number.isFinite(fitScale(1, 1, NaN)));
  assert.deepEqual(unitDims(400, 800), { w: 0.5, h: 1 });
});

/* ───────── recipe ───────── */

test("recipe round-trips every setting", () => {
  const params = clampParams({
    count: 120_000,
    size: 3.1,
    stiffness: 0.6,
    damping: 0.2,
    radius: 0.45,
    strength: 0.9,
    mode: "swirl",
    colorMode: "duotone",
    background: "#102030",
    duoShadow: "#001122",
    duoLight: "#ffeedd",
  });
  const text = serializeRecipe(params, { imageA: "custom", imageB: "sample", side: "B" });
  const parsed = JSON.parse(text);
  assert.equal(parsed.lab, "particle-portrait");
  assert.equal(parsed.version, 1);
  assert.deepEqual(parsed.images, { a: "custom", b: "sample", showing: "B" });
  const back = parseRecipe(text);
  assert.ok(back.ok);
  if (back.ok) {
    assert.deepEqual(back.params, params);
    assert.equal(back.side, "B");
  }
});

test("recipe parsing rejects what is not a recipe and repairs what is almost one", () => {
  assert.equal(parseRecipe("{not json").ok, false);
  assert.equal(parseRecipe("[]").ok, false);
  assert.equal(parseRecipe(JSON.stringify({ lab: "something-else", params: {} })).ok, false);
  assert.equal(parseRecipe(JSON.stringify({ lab: "particle-portrait" })).ok, false);
  assert.equal(parseRecipe(JSON.stringify({ lab: "particle-portrait", version: 99, params: {} })).ok, false);
  const repaired = parseRecipe(
    JSON.stringify({ lab: "particle-portrait", params: { count: 1, mode: "wind", size: "big" } }),
  );
  assert.ok(repaired.ok);
  if (repaired.ok) {
    assert.equal(repaired.params.count, LIMITS.count.min);
    assert.equal(repaired.params.mode, "wind");
    assert.equal(repaired.params.size, DEFAULT_PARAMS.size);
    assert.equal(repaired.side, "A");
  }
  const built = buildRecipe(DEFAULT_PARAMS, { imageA: "sample", imageB: "sample", side: "A" });
  assert.deepEqual(built.params, DEFAULT_PARAMS);
});

/* ───────── sampling ───────── */

test("mulberry32 is deterministic and uniform enough", () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 50; i++) assert.equal(a(), b());
  const r = mulberry32(7);
  let sum = 0;
  for (let i = 0; i < 4000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1);
    sum += v;
  }
  assert.ok(Math.abs(sum / 4000 - 0.5) < 0.03);
});

test("sampleRaster returns exactly N particles, all inside the picture, deterministically", () => {
  const img = halves(48, 64);
  const a = sampleRaster(img, 5000, 3);
  const b = sampleRaster(img, 5000, 3);
  assert.equal(a.count, 5000);
  assert.deepEqual(Array.from(a.pos.slice(0, 40)), Array.from(b.pos.slice(0, 40)));
  const long = 64;
  for (let i = 0; i < a.count; i++) {
    const x = a.pos[i * 2];
    const y = a.pos[i * 2 + 1];
    assert.ok(Math.abs(x) <= 24 / long + 1e-6, `x ${x} within half the width`);
    assert.ok(Math.abs(y) <= 0.5 + 1e-6, `y ${y} within half the height`);
    assert.equal(a.rgb[i * 4 + 3], 255);
    assert.ok(Math.abs(a.lum[i] - luma(a.rgb[i * 4], a.rgb[i * 4 + 1], a.rgb[i * 4 + 2])) < 1e-6);
  }
  const c = sampleRaster(img, 5000, 4);
  assert.notDeepEqual(Array.from(a.pos.slice(0, 40)), Array.from(c.pos.slice(0, 40)), "a different seed moves them");
});

test("sampling follows brightness: the lit half carries most of the particles", () => {
  const set = sampleRaster(halves(64, 64), 20000, 1);
  let left = 0;
  for (let i = 0; i < set.count; i++) if (set.pos[i * 2] < 0) left++;
  const share = left / set.count;
  assert.ok(share > 0.7, `bright half holds ${(share * 100).toFixed(0)}% of particles`);
  assert.ok(share < 0.97, "the dark half is not empty");
});

test("a particle carries the colour of the pixel it landed on", () => {
  const set = sampleRaster(halves(64, 64), 3000, 9);
  for (let i = 0; i < set.count; i++) {
    const onLeft = set.pos[i * 2] < 0;
    assert.equal(set.rgb[i * 4], onLeft ? 240 : 20);
  }
});

test("transparent pixels never receive particles", () => {
  const img = raster(40, 40, (x) => (x >= 10 && x < 20 ? [255, 255, 255, 255] : [255, 255, 255, 0]));
  const set = sampleRaster(img, 4000, 5);
  for (let i = 0; i < set.count; i++) {
    const px = Math.floor(set.pos[i * 2] * 40 + 20);
    assert.ok(px >= 10 && px < 20, `particle at pixel column ${px}`);
  }
  const w = pixelWeights(img);
  assert.equal(w[0], 0);
});

test("degenerate images do not crash or produce NaN", () => {
  const empty = raster(8, 8, () => [0, 0, 0, 0]);
  const s = sampleRaster(empty, 100, 1);
  assert.equal(s.count, 100);
  for (const v of s.pos) assert.ok(Number.isFinite(v));
  const one = raster(1, 1, () => [200, 100, 50, 255]);
  const t = sampleRaster(one, 64, 1);
  for (const v of t.pos) assert.ok(Number.isFinite(v) && Math.abs(v) <= 0.5 + 1e-6);
  const none = sampleRaster({ width: 0, height: 0, data: [] }, 10, 1);
  assert.equal(none.count, 10);
  assert.equal(sampleRaster(one, 0, 1).count, 1, "count is floored at one");
});

test("rasterSize shrinks big images, keeps small ones and never hits zero", () => {
  assert.deepEqual(rasterSize(4000, 2000, 720), { w: 720, h: 360 });
  assert.deepEqual(rasterSize(300, 200, 720), { w: 300, h: 200 });
  assert.deepEqual(rasterSize(100000, 1, 720), { w: 720, h: 1 });
  assert.deepEqual(rasterSize(0, 10, 720), { w: 0, h: 0 });
});

test("permuteSet reorders without losing or duplicating a particle", () => {
  const set = sampleRaster(halves(), 500, 2);
  const perm = Array.from({ length: 500 }, (_, i) => (i * 7 + 3) % 500);
  const out = permuteSet(set, perm);
  assert.equal(out.pos[0], set.pos[3 * 2]);
  assert.equal(out.rgb[4], set.rgb[(7 + 3) * 4]);
  const sum = (a: Float32Array) => a.reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(sum(out.pos) - sum(set.pos)) < 1e-2);
});

/* ───────── morph assignment ───────── */

test("hilbertIndex is a bijection on a small grid and keeps neighbours close", () => {
  const side = 16;
  const seen = new Set<number>();
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) seen.add(hilbertIndex(x, y, side));
  assert.equal(seen.size, side * side);
  assert.equal(Math.min(...seen), 0);
  assert.equal(Math.max(...seen), side * side - 1);
  // consecutive curve positions are adjacent cells
  const at = new Map<number, [number, number]>();
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) at.set(hilbertIndex(x, y, side), [x, y]);
  for (let d = 0; d < side * side - 1; d++) {
    const [x0, y0] = at.get(d)!;
    const [x1, y1] = at.get(d + 1)!;
    assert.equal(Math.abs(x0 - x1) + Math.abs(y0 - y1), 1, `step ${d} is one cell`);
  }
});

test("matchSets pairs every particle with a unique destination", () => {
  const a = sampleRaster(halves(), 8000, 1);
  const b = sampleRaster(ramp(), 8000, 2);
  const perm = matchSets(a, b);
  assert.ok(isPermutation(perm, 8000));
  assert.ok(!isPermutation(new Uint32Array([0, 0, 1]), 3));
  assert.throws(() => matchSets(a, sampleRaster(ramp(), 100, 2)), /equal particle counts/);
  assert.throws(
    () => matchSets({ ...a, count: MAX_PARTICLES + 1 }, { ...b, count: MAX_PARTICLES + 1 }),
    /too many/,
  );
});

test("matching is far tidier than a random shuffle, in both distance and tone", () => {
  const a = sampleRaster(halves(), 12000, 1);
  const b = sampleRaster(ramp(), 12000, 2);
  const perm = matchSets(a, b);
  const rand = mulberry32(5);
  const shuffled = Uint32Array.from({ length: 12000 }, (_, i) => i);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const tidy = meanTravel(a, b, perm);
  const wild = meanTravel(a, b, shuffled);
  assert.ok(tidy < wild * 0.8, `travel ${tidy.toFixed(3)} vs random ${wild.toFixed(3)}`);
  const toneTidy = meanLumGap(a, b, perm);
  const toneWild = meanLumGap(a, b, shuffled);
  // The best any pairing can do on tone alone: sort both sides by luminance and pair by rank.
  const la = Array.from(a.lum).sort((x, y) => x - y);
  const lb = Array.from(b.lum).sort((x, y) => x - y);
  let floor = 0;
  for (let i = 0; i < la.length; i++) floor += Math.abs(la[i] - lb[i]);
  floor /= la.length;
  assert.ok(toneTidy < toneWild * 0.65, `tone gap ${toneTidy.toFixed(3)} vs random ${toneWild.toFixed(3)}`);
  assert.ok(toneTidy < floor + 0.1, `tone gap ${toneTidy.toFixed(3)} stays near the ${floor.toFixed(3)} floor`);
});

test("identical pictures match to themselves with almost no travel", () => {
  const a = sampleRaster(ramp(), 6000, 1);
  const perm = matchSets(a, a);
  assert.equal(meanTravel(a, a, perm), 0);
});

test("buildParticleData is deterministic and well-formed", () => {
  const a = halves(48, 60);
  const b = ramp(40, 40);
  const one = buildParticleData(a, b, 4000, 1);
  const two = buildParticleData(a, b, 4000, 1);
  assert.equal(one.count, 4000);
  assert.equal(one.homeA.length, 8000);
  assert.equal(one.homeB.length, 8000);
  assert.equal(one.colA.length, 16000);
  assert.equal(one.colB.length, 16000);
  assert.equal(one.seed.length, 8000);
  assert.deepEqual(Array.from(one.homeB.slice(0, 64)), Array.from(two.homeB.slice(0, 64)));
  assert.deepEqual(one.unitA, { w: 0.8, h: 1 });
  assert.deepEqual(one.unitB, { w: 1, h: 1 });
  for (const v of one.seed) assert.ok(v >= 0 && v < 1);
  for (const arr of [one.homeA, one.homeB]) for (const v of arr) assert.ok(Number.isFinite(v));
  // every B sample is used exactly once: the multiset of destination positions equals B's own sample
  const direct = sampleRaster(b, 4000, 1 + 7919);
  const key = (p: Float32Array) => Array.from({ length: 4000 }, (_, i) => `${p[i * 2]},${p[i * 2 + 1]}`).sort();
  assert.deepEqual(key(one.homeB), key(direct.pos));
});

test("a new picture lines up tone for tone with the old layout", () => {
  const a1 = halves(48, 60);
  const a2 = ramp(48, 60);
  const b = ramp(40, 40);
  const first = buildParticleData(a1, b, 5000, 1);
  const cold = buildParticleData(a2, b, 5000, 1);
  const warm = buildParticleData(a2, b, 5000, 1, { count: 5000, pos: first.homeA, lum: first.lumA });
  const gap = (x: Float32Array, y: Float32Array) => {
    let s = 0;
    for (let i = 0; i < 5000; i++) s += Math.abs(x[i] - y[i]);
    return s / 5000;
  };
  assert.ok(
    gap(warm.lumA, first.lumA) < gap(cold.lumA, first.lumA) * 0.7,
    "bright particles stay bright as the picture changes",
  );
  // same particles, different order
  const sorted = (p: Float32Array) => Array.from({ length: 5000 }, (_, i) => `${p[i * 2]},${p[i * 2 + 1]}`).sort();
  assert.deepEqual(sorted(warm.homeA), sorted(cold.homeA));
  // a mismatched previous layout (different count) is ignored rather than corrupting the table
  const ignored = buildParticleData(a2, b, 5000, 1, { count: 10, pos: new Float32Array(20), lum: new Float32Array(10) });
  assert.deepEqual(Array.from(ignored.homeA.slice(0, 20)), Array.from(cold.homeA.slice(0, 20)));
});

test("matching 100k particles stays fast enough to run on a slider release", () => {
  const a = sampleRaster(halves(256, 320), 100_000, 1);
  const b = sampleRaster(ramp(256, 320), 100_000, 2);
  const t0 = performance.now();
  const perm = matchSets(a, b);
  const ms = performance.now() - t0;
  assert.ok(isPermutation(perm, 100_000));
  assert.ok(ms < 1500, `matched 100k in ${ms.toFixed(0)} ms`);
});
