import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PARAMS,
  LIMITS,
  NUMERIC_KEYS,
  MIN_HALF,
  PRESETS,
  bevelWidth,
  clampParams,
  clampRect,
  easeParams,
  hexToRgb01,
  initialRect,
  jellyScale,
  lightVector,
  matchPreset,
  mixHex,
  presetParams,
  reshape,
  resizeFromCorner,
  stepSpring,
  superellipseExponent,
} from "../components/lab-tools/liquid-glass/params.ts";
import {
  FRAGMENT_SHADER,
  UNIFORMS,
  UNIFORM_NAMES,
  VERTEX_SHADER,
  buildGlslExport,
  lintGlsl,
  tapTable,
  uniformValues,
} from "../components/lab-tools/liquid-glass/shader.ts";
import {
  buildCssFallback,
  cssModel,
  displacementMapSvg,
  filterMarkup,
} from "../components/lab-tools/liquid-glass/css-fallback.ts";

const geo = {
  stageW: 1000,
  stageH: 640,
  scale: 2,
  rect: { cx: 500, cy: 200, hx: 200, hy: 120 },
};

test("clampParams keeps every field in range and survives junk", () => {
  const wild = clampParams({
    thickness: 9999,
    ior: -4,
    dispersion: NaN,
    blur: Infinity,
    tint: "not a colour",
    tintOpacity: 7,
    saturation: -1,
    lightAngle: 1e9,
    rim: 99,
    roundness: -3,
    shape: "blob" as never,
  });
  for (const k of NUMERIC_KEYS) {
    assert.ok(Number.isFinite(wild[k]), `${k} must be finite`);
    assert.ok(wild[k] >= LIMITS[k].min && wild[k] <= LIMITS[k].max, `${k} in range`);
  }
  assert.equal(wild.tint, DEFAULT_PARAMS.tint);
  assert.equal(wild.shape, "squircle");
  assert.equal(wild.dispersion, DEFAULT_PARAMS.dispersion);
  assert.deepEqual(clampParams(), DEFAULT_PARAMS);
  assert.equal(clampParams({ tint: "#ABCDEF" }).tint, "#abcdef");
});

test("hexToRgb01 parses colours and falls back safely", () => {
  assert.deepEqual(hexToRgb01("#ff0000"), [1, 0, 0]);
  const [r, g, b] = hexToRgb01("#336699");
  assert.ok(Math.abs(r - 0.2) < 1e-9 && Math.abs(g - 0.4) < 1e-9 && Math.abs(b - 0.6) < 1e-9);
  assert.deepEqual(hexToRgb01("nope"), hexToRgb01(DEFAULT_PARAMS.tint));
  assert.equal(mixHex("#000000", "#ffffff", 0.5), "#808080");
});

test("superellipse exponent runs from ellipse to near rectangle", () => {
  assert.equal(superellipseExponent(1), 2);
  assert.ok(Math.abs(superellipseExponent(0) - 12) < 1e-9);
  const squircle = superellipseExponent(DEFAULT_PARAMS.roundness);
  assert.ok(squircle > 4 && squircle < 6, `default should be squircle-like, got ${squircle}`);
  assert.ok(superellipseExponent(0.3) > superellipseExponent(0.6), "less round means a higher exponent");
});

test("light vector is a unit vector and 90 degrees points up", () => {
  for (const a of [0, 33, 128, 270, 359]) {
    const [x, y] = lightVector(a);
    assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9);
  }
  const [x, y] = lightVector(90);
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y - 1) < 1e-9);
});

test("bevel width stays inside the pane and lens uses the whole radius", () => {
  assert.ok(bevelWidth(120, 50, "squircle") <= 50 * 0.92 + 1e-9);
  assert.ok(bevelWidth(6, 200, "squircle") >= 6);
  assert.equal(bevelWidth(50, 90, "lens"), 90);
});

test("presets are valid, distinct, and recognised", () => {
  assert.ok(PRESETS.length >= 4);
  const seen = new Set<string>();
  for (const p of PRESETS) {
    const q = presetParams(p.id)!;
    assert.deepEqual(q, clampParams(q), `${p.id} already clamped`);
    assert.equal(matchPreset(q), p.id);
    seen.add(JSON.stringify(q));
  }
  assert.equal(seen.size, PRESETS.length, "presets differ from each other");
  assert.equal(matchPreset({ ...DEFAULT_PARAMS, blur: 12.5 }), null);
  assert.equal(presetParams("missing"), null);
  assert.equal(presetParams("lens")!.shape, "lens");
});

test("clampRect keeps the pane reachable and no smaller than the minimum", () => {
  const r = clampRect({ cx: -9999, cy: 99999, hx: 2, hy: 5000 }, 800, 500);
  assert.ok(r.hx >= MIN_HALF && r.hy <= 250);
  assert.ok(r.cx + r.hx > 0 && r.cx - r.hx < 800, "still overlaps the stage horizontally");
  assert.ok(r.cy + r.hy > 0 && r.cy - r.hy < 500, "still overlaps the stage vertically");
  const tiny = clampRect({ cx: 0, cy: 0, hx: 100, hy: 100 }, 0, 0);
  assert.ok(Number.isFinite(tiny.cx) && Number.isFinite(tiny.hx));
  const nan = clampRect({ cx: NaN, cy: NaN, hx: NaN, hy: NaN }, 400, 300);
  assert.ok([nan.cx, nan.cy, nan.hx, nan.hy].every(Number.isFinite));
});

test("initialRect is inside the stage for phone and desktop sizes", () => {
  for (const [w, h] of [[358, 524], [998, 648], [1300, 700]] as const) {
    for (const shape of ["squircle", "lens"] as const) {
      const r = initialRect(w, h, shape);
      assert.ok(r.cx - r.hx >= -r.hx * 0.35 && r.cx + r.hx <= w + r.hx * 0.35);
      assert.ok(r.hx >= MIN_HALF && r.hy >= MIN_HALF);
      if (shape === "lens") assert.equal(r.hx, r.hy);
    }
  }
});

test("reshape makes a lens round and a round pane wide again", () => {
  const lens = reshape({ cx: 10, cy: 10, hx: 200, hy: 120 }, "lens");
  assert.equal(lens.hx, lens.hy);
  const wide = reshape(lens, "squircle");
  assert.ok(wide.hx > wide.hy);
});

test("resizeFromCorner keeps the opposite corner fixed", () => {
  const rect = { cx: 300, cy: 200, hx: 100, hy: 60 };
  const next = resizeFromCorner(rect, [1, 1], { x: 450, y: 320 }, "squircle");
  assert.ok(Math.abs(next.cx - next.hx - 200) < 1e-9, "left edge stays at 200");
  assert.ok(Math.abs(next.cy - next.hy - 140) < 1e-9, "top edge stays at 140");
  assert.ok(Math.abs(next.cx + next.hx - 450) < 1e-9);
  // Dragging the top-left corner onto the fixed bottom-right corner collapses to the minimum.
  const dragged = resizeFromCorner(rect, [-1, -1], { x: 400, y: 260 }, "squircle");
  assert.equal(dragged.hx, MIN_HALF, "cannot collapse below the minimum");
  assert.equal(dragged.hy, MIN_HALF);
  const lens = resizeFromCorner(rect, [1, 1], { x: 500, y: 260 }, "lens");
  assert.equal(lens.hx, lens.hy, "lens stays circular");
});

test("spring converges and stays finite for large steps", () => {
  let s = { x: 0, v: 0 };
  for (let i = 0; i < 180; i++) s = stepSpring(s, 100, 1 / 60);
  assert.ok(Math.abs(s.x - 100) < 0.01 && Math.abs(s.v) < 0.1, `settled, got ${s.x}`);
  const big = stepSpring({ x: 0, v: 0 }, 50, 0.05);
  assert.ok(Number.isFinite(big.x) && Math.abs(big.x) < 200);
  let peak = 0;
  s = { x: 0, v: 0 };
  for (let i = 0; i < 120; i++) {
    s = stepSpring(s, 1, 1 / 60, 360, 0.78);
    peak = Math.max(peak, s.x);
  }
  assert.ok(peak > 1 && peak < 1.12, `slight liquid overshoot expected, got ${peak}`);
  s = { x: 0, v: 0 };
  for (let i = 0; i < 120; i++) {
    s = stepSpring(s, 1, 1 / 60, 900, 1);
    assert.ok(s.x <= 1.0001, "critically damped never overshoots");
  }
});

test("easeParams glides toward the target and then lands exactly", () => {
  const target = presetParams("prism")!;
  let cur = DEFAULT_PARAMS;
  for (let i = 0; i < 400; i++) cur = easeParams(cur, target, 0.2);
  assert.deepEqual(cur, target);
  const half = easeParams(DEFAULT_PARAMS, target, 0.5);
  assert.ok(half.thickness > DEFAULT_PARAMS.thickness && half.thickness < target.thickness);
});

test("jelly stretch is bounded and still at rest", () => {
  assert.deepEqual(jellyScale(0, 0), { sx: 1, sy: 1 });
  const fast = jellyScale(90000, 0);
  assert.ok(fast.sx > 1 && fast.sx <= 1.08 && fast.sy < 1 && fast.sy >= 0.93);
});

test("shader declares exactly the uniforms the page sets", () => {
  for (const u of UNIFORMS) {
    assert.match(FRAGMENT_SHADER, new RegExp(`uniform ${u.type} ${u.name};`), u.name);
  }
  const declared = [...FRAGMENT_SHADER.matchAll(/^uniform \w+ (\w+);/gm)].map((m) => m[1]);
  assert.deepEqual(declared.sort(), [...UNIFORM_NAMES].sort());
  const values = uniformValues(DEFAULT_PARAMS, geo);
  for (const name of UNIFORM_NAMES) {
    if (name === "uScene") continue;
    assert.ok(name in values, `${name} has a value`);
  }
  for (const name of Object.keys(values)) assert.ok(UNIFORM_NAMES.includes(name), `${name} is declared`);
});

test("shader source is well formed GLSL ES 3.00", () => {
  assert.deepEqual(lintGlsl(FRAGMENT_SHADER), []);
  assert.ok(FRAGMENT_SHADER.startsWith("#version 300 es"));
  assert.match(FRAGMENT_SHADER, /out vec4 outColor;/);
  assert.match(FRAGMENT_SHADER, /refract\(/);
  assert.match(FRAGMENT_SHADER, /textureLod\(/);
  assert.match(VERTEX_SHADER, /gl_VertexID/);
  assert.deepEqual(lintGlsl(VERTEX_SHADER), []);
  assert.deepEqual(lintGlsl("void main() { "), ["missing #version 300 es", "unbalanced braces"]);
});

test("frost tap table is a unit-disc spiral of the declared size", () => {
  const t = tapTable(7);
  assert.match(t, /const int TAPS = 7;/);
  const pts = [...t.matchAll(/vec2\((-?[\d.]+), (-?[\d.]+)\)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.equal(pts.length, 7);
  for (const [x, y] of pts) assert.ok(Math.hypot(x, y) <= 1.0001);
});

test("uniform values are in canvas pixels with a bottom-left origin", () => {
  const v = uniformValues(DEFAULT_PARAMS, geo);
  assert.deepEqual(v.uRes, [2000, 1280]);
  assert.deepEqual(v.uCenter, [1000, (640 - 200) * 2]);
  assert.deepEqual(v.uHalf, [400, 240]);
  assert.equal(v.uThickness, DEFAULT_PARAMS.thickness * 2);
  assert.equal(v.uPxRatio, 2);
  const lens = uniformValues({ ...DEFAULT_PARAMS, shape: "lens" }, geo);
  assert.equal(lens.uExponent, 2);
  assert.deepEqual(lens.uHalf, [240, 240], "lens is a circle of the smaller half-size");
  const blend = uniformValues(DEFAULT_PARAMS, { ...geo, lensMix: 0.5 });
  assert.ok((blend.uHalf as number[])[0] < 400 && (blend.uHalf as number[])[0] > 240);
  for (const val of Object.values(v)) {
    for (const n of [val].flat()) assert.ok(Number.isFinite(n));
  }
});

test("GLSL export is the exact shader plus usage notes and current values", () => {
  const out = buildGlslExport(DEFAULT_PARAMS, geo);
  // #version must be the very first line or ANGLE refuses to compile it.
  assert.ok(out.startsWith("#version 300 es\n//"), "version first, notes right after");
  const m = /^(#version 300 es\n)((?:\/\/.*\n)+)/.exec(out);
  assert.ok(m, "a contiguous comment block follows the version line");
  const notes = m![2];
  assert.equal(out.replace(notes, ""), FRAGMENT_SHADER, "removing the notes leaves the exact shader");
  assert.match(notes, /How to use/);
  assert.match(notes, /gl_VertexID/, "includes the vertex shader");
  assert.match(notes, /UNPACK_FLIP_Y_WEBGL/);
  for (const name of UNIFORM_NAMES) assert.ok(notes.includes(name), `${name} documented`);
  assert.match(notes, /uThickness\s+= 100\.0/);
  assert.deepEqual(lintGlsl(out), []);
  // The vertex shader quoted in the notes is the one the page uses.
  const quoted = notes
    .split("\n")
    .filter((l) => l.startsWith("//   ") && !/^\/\/   (float|vec\d|sampler2D)\s/.test(l))
    .map((l) => l.slice(5))
    .join("\n");
  assert.ok(quoted.includes("gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);"));
});

test("displacement map is a valid SVG with neutral centre and strong edges", () => {
  const svg = displacementMapSvg(340, 210, 60);
  assert.match(svg, /^<svg [^>]*width="340" height="210"/);
  assert.equal((svg.match(/<linearGradient/g) ?? []).length, 2);
  assert.match(svg, /stop-color="#800000"/);
  assert.match(svg, /stop-color="#008000"/);
  assert.match(svg, /mix-blend-mode:screen/);
  assert.doesNotMatch(svg, /NaN|undefined/);
  assert.match(displacementMapSvg(0, 0, 9999), /width="2" height="2"/, "degenerate sizes are clamped");
});

test("css model follows the parameters", () => {
  const m = cssModel(DEFAULT_PARAMS, { w: 340, h: 210 });
  assert.equal(m.w, 340);
  assert.match(m.radius, /^\d+px$/);
  assert.ok(m.scale > 0);
  assert.ok(m.spread > 0, "default has dispersion");
  assert.equal(cssModel({ ...DEFAULT_PARAMS, dispersion: 0 }, { w: 340, h: 210 }).spread, 0);
  assert.equal(cssModel({ ...DEFAULT_PARAMS, shape: "lens" }, { w: 300, h: 200 }).radius, "50%");
  assert.ok(cssModel({ ...DEFAULT_PARAMS, thickness: 100 }, { w: 340, h: 210 }).scale > m.scale);
  assert.match(m.tint, /^rgba\(\d+, \d+, \d+, [\d.]+\)$/);
  assert.match(m.mapUri, /^data:image\/svg\+xml;utf8,/);
  assert.doesNotMatch(m.mapUri.slice("data:image/svg+xml;utf8,".length), /["<> ]/, "map is url-encoded");
});

test("css fallback export has markup, filter and styles", () => {
  const out = buildCssFallback(DEFAULT_PARAMS, { w: 340, h: 210 });
  assert.match(out, /<filter id="lg-refract"/);
  assert.match(out, /feDisplacementMap/);
  assert.match(out, /backdrop-filter: url\(#lg-refract\) blur\(/);
  assert.match(out, /-webkit-backdrop-filter: blur\(/);
  assert.match(out, /Chromium/);
  assert.match(out, /\.lg-glass \{/);
  assert.match(out, /340 x 210/);
  // Dispersion builds three displaced channels and recombines them.
  assert.equal((filterMarkup(cssModel(DEFAULT_PARAMS, { w: 340, h: 210 })).match(/<feDisplacementMap/g) ?? []).length, 3);
  const flat = buildCssFallback({ ...DEFAULT_PARAMS, dispersion: 0 }, { w: 340, h: 210 });
  assert.equal((flat.match(/<feDisplacementMap/g) ?? []).length, 1);
  assert.doesNotMatch(out, /NaN|undefined/);
  // Balanced tags: every opened filter primitive is closed or self-closed.
  assert.equal((out.match(/<filter /g) ?? []).length, (out.match(/<\/filter>/g) ?? []).length);
  assert.equal((out.match(/<svg/g) ?? []).length, (out.match(/<\/svg>/g) ?? []).length);
});
