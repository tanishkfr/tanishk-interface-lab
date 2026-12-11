import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

import {
  averageHex,
  clamp01,
  gamutMapOklch,
  hexToOklab,
  hexToOklch,
  hexToRgb,
  hexToRgba,
  hexWithAlpha,
  inGamut,
  linearToSrgb,
  normalizeHex,
  oklabToHex,
  oklabToOklch,
  oklabToRgb,
  oklchToHex,
  oklchToOklab,
  rgbToHex,
  srgbToLinear,
} from "../components/lab-tools/gradient-studio/color.ts";
import {
  ASPECT_OPTIONS,
  DEFAULT_PARAMS,
  LIMITS,
  MAX_POINTS,
  MIN_POINTS,
  PRESETS,
  clampParams,
  frameSize,
  mulberry32,
  paramsFromPreset,
  presetById,
  presetName,
  randomizeParams,
  type GradientParams,
} from "../components/lab-tools/gradient-studio/presets.ts";
import {
  decodeHash,
  encodeHash,
  roundPositions,
} from "../components/lab-tools/gradient-studio/share.ts";
import {
  GRAIN_DATA_URI,
  canvasExport,
  cssBase,
  cssExport,
  cssLayers,
  glslExport,
  meshBase,
  pngSize,
  thumbStyle,
} from "../components/lab-tools/gradient-studio/exporters.ts";
import {
  FRAGMENT_SHADER,
  UNIFORM_NAMES,
  VERTEX_SHADER,
} from "../components/lab-tools/gradient-studio/shader.ts";

const close = (a: number, b: number, epsilon = 1e-5) =>
  Math.abs(a - b) <= epsilon;

const colors = [
  "#ff795b",
  "#5834d7",
  "#e5e94b",
  "#000000",
  "#ffffff",
  "#f4b9a6",
  "#3b82f6",
  "#0a5c6b",
  "#f8f7f1",
  "#23241f",
];

test("hex parsing normalises the three useful shapes and rejects the rest", () => {
  assert.equal(normalizeHex("#ABC"), "#aabbcc");
  assert.equal(normalizeHex("AABBCC"), "#aabbcc");
  assert.equal(normalizeHex("  #0f0  "), "#00ff00");
  assert.equal(normalizeHex("#abcd"), null);
  assert.equal(normalizeHex("12345"), null);
  assert.equal(normalizeHex("not a colour"), null);

  const red = hexToRgb("#ff0000");
  assert.deepEqual(red, { r: 1, g: 0, b: 0 });
  assert.equal(hexToRgb("nope"), null);
  assert.equal(rgbToHex({ r: 1, g: 0, b: 0 }), "#ff0000");
  assert.equal(rgbToHex({ r: -2, g: 0.5, b: 4 }), "#0080ff");
});

test("sRGB and linear light invert cleanly", () => {
  for (const value of [0, 0.001, 0.02, 0.18, 0.5, 0.73, 1]) {
    assert.ok(close(linearToSrgb(srgbToLinear(value)), value, 1e-9));
  }
});

test("every colour survives OKLab and OKLCH roundtrips", () => {
  for (const hex of colors) {
    const lab = hexToOklab(hex);
    assert.ok(lab);
    assert.equal(oklabToHex(lab), hex);

    const oklch = hexToOklch(hex);
    assert.ok(oklch);
    const oklchLab = oklabToOklch(lab);
    assert.ok(close(oklchLab.l, oklch.l, 1e-9));
    assert.ok(close(oklchLab.c, oklch.c, 1e-9));
    assert.ok(close(oklchLab.h, oklch.h, 1e-9));

    const back = oklchToOklab(oklch);
    assert.ok(close(back.l, lab.l, 1e-9));
    assert.ok(close(back.a, lab.a, 1e-9));
    assert.ok(close(back.b, lab.b, 1e-9));
  }
});

test("gamut mapping keeps lightness and hue, reducing chroma only", () => {
  const wanted = { l: 0.62, c: 0.42, h: 145 };
  const mapped = gamutMapOklch(wanted);
  assert.ok(mapped.c <= wanted.c);
  assert.ok(close(mapped.l, wanted.l, 1e-9));
  assert.ok(close(mapped.h, wanted.h, 1e-9));
  assert.ok(inGamut(oklabToRgb(oklchToOklab(mapped))));

  const hex = oklchToHex(wanted);
  assert.match(hex, /^#[0-9a-f]{6}$/);
  const lab = hexToOklab(hex);
  assert.ok(lab);
  assert.ok(close(lab.l, wanted.l, 0.02));
  assert.ok(close(oklabToOklch(lab).h, wanted.h, 1));
  assert.equal(clamp01(mapped.c), mapped.c);
});

test("averageHex blends in OKLab and ignores bad input", () => {
  assert.equal(averageHex(["#ff795b"]), "#ff795b");
  assert.equal(averageHex([]), "#636363");
  const grey = averageHex(["#000000", "#ffffff"]);
  const rgb = hexToRgb(grey);
  assert.ok(rgb);
  assert.equal(rgb.r, rgb.g);
  assert.equal(rgb.g, rgb.b);
  assert.equal(averageHex(["#ff795b", "nope"]), "#ff795b");
});

test("alpha helpers produce valid CSS and eight-digit hex", () => {
  assert.equal(hexToRgba("#ff795b", 0.4), "rgba(255, 121, 91, 0.40)");
  assert.equal(hexWithAlpha("#ff795b", 0.8), "#ff795bcc");
  assert.equal(hexWithAlpha("#ff795b", 1), "#ff795bff");
  assert.equal(hexWithAlpha("#ff795b", 0), "#ff795b00");
});

test("the preset table is complete, distinct and inside the limits", () => {
  assert.equal(PRESETS.length, 12);
  assert.equal(new Set(PRESETS.map((preset) => preset.id)).size, PRESETS.length);
  assert.equal(new Set(PRESETS.map((preset) => preset.name)).size, PRESETS.length);

  for (const preset of PRESETS) {
    assert.ok(preset.count >= MIN_POINTS && preset.count <= MAX_POINTS);
    assert.equal(preset.points.length, MAX_POINTS);
    for (const point of preset.points) {
      assert.equal(normalizeHex(point.color), point.color);
      assert.ok(point.x >= 0.03 && point.x <= 0.97);
      assert.ok(point.y >= 0.03 && point.y <= 0.97);
    }
    assert.ok(preset.warp >= LIMITS.warp.min && preset.warp <= LIMITS.warp.max);
    assert.ok(preset.drift >= LIMITS.drift.min && preset.drift <= LIMITS.drift.max);
    assert.ok(preset.softness >= LIMITS.softness.min && preset.softness <= LIMITS.softness.max);
    assert.ok(preset.grain >= LIMITS.grain.min && preset.grain <= LIMITS.grain.max);
    assert.ok(
      preset.grainSize >= LIMITS.grainSize.min && preset.grainSize <= LIMITS.grainSize.max,
    );
    assert.ok(preset.vignette >= LIMITS.vignette.min && preset.vignette <= LIMITS.vignette.max);
    assert.ok(preset.bloom >= LIMITS.bloom.min && preset.bloom <= LIMITS.bloom.max);
    assert.equal(presetById(preset.id).name, preset.name);
  }

  assert.equal(presetName("custom"), "Custom mix");
  assert.equal(presetName("dusk"), "Dusk");
  assert.equal(ASPECT_OPTIONS.length, 5);
});

test("clampParams survives hostile input and is idempotent", () => {
  const wild = clampParams({
    presetId: "nope" as never,
    count: 99,
    points: [
      { x: Infinity, y: NaN, color: "red" },
      { x: -4, y: 9, color: "#ABCDEF" },
    ],
    warp: Infinity,
    drift: -3,
    softness: NaN,
    grain: 4,
    grainSize: 0,
    vignette: -1,
    bloom: 1e9,
    animate: "yes" as never,
    aspect: "7:3" as never,
  });

  assert.equal(wild.presetId, "custom");
  assert.equal(wild.count, MAX_POINTS);
  assert.equal(wild.points.length, MAX_POINTS);
  for (const point of wild.points) {
    assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
    assert.equal(normalizeHex(point.color), point.color);
  }
  assert.equal(wild.points[0].color, DEFAULT_PARAMS.points[0].color);
  assert.equal(wild.points[1].color, "#abcdef");
  assert.equal(wild.warp, DEFAULT_PARAMS.warp);
  assert.equal(wild.drift, LIMITS.drift.min);
  assert.equal(wild.softness, DEFAULT_PARAMS.softness);
  assert.equal(wild.grain, LIMITS.grain.max);
  assert.equal(wild.grainSize, LIMITS.grainSize.min);
  assert.equal(wild.vignette, LIMITS.vignette.min);
  assert.equal(wild.bloom, LIMITS.bloom.max);
  assert.equal(wild.animate, DEFAULT_PARAMS.animate);
  assert.equal(wild.aspect, "free");

  const once = clampParams(wild);
  assert.deepEqual(once, wild);
  assert.deepEqual(clampParams(DEFAULT_PARAMS), DEFAULT_PARAMS);
});

test("applying a preset keeps the frame choices and never mutates the table", () => {
  const base: GradientParams = {
    ...DEFAULT_PARAMS,
    animate: false,
    aspect: "9x16",
    points: DEFAULT_PARAMS.points.map((point) => ({ ...point })),
  };
  const next = paramsFromPreset("peach-fuzz", base);
  assert.equal(next.presetId, "peach-fuzz");
  assert.equal(next.count, 7);
  assert.equal(next.animate, false);
  assert.equal(next.aspect, "9x16");
  assert.equal(next.points.length, MAX_POINTS);
  assert.notEqual(next.points[0].color, base.points[0].color);

  const peachFirst = presetById("peach-fuzz").points[0].color;
  next.points[0].color = "#123456";
  assert.equal(presetById("peach-fuzz").points[0].color, peachFirst);
});

test("the randomizer is deterministic, harmonious and leaves film settings alone", () => {
  const first = randomizeParams(DEFAULT_PARAMS, mulberry32(20261212));
  const second = randomizeParams(DEFAULT_PARAMS, mulberry32(20261212));
  assert.deepEqual(first, second);

  assert.equal(first.presetId, "custom");
  assert.equal(first.count, DEFAULT_PARAMS.count);
  assert.equal(first.animate, DEFAULT_PARAMS.animate);
  assert.equal(first.aspect, DEFAULT_PARAMS.aspect);
  assert.equal(first.grain, DEFAULT_PARAMS.grain);
  assert.equal(first.grainSize, DEFAULT_PARAMS.grainSize);
  assert.equal(first.vignette, DEFAULT_PARAMS.vignette);
  assert.equal(first.bloom, DEFAULT_PARAMS.bloom);
  assert.equal(first.points.length, MAX_POINTS);
  assert.ok(new Set(first.points.map((point) => point.color)).size >= 6);

  for (let seed = 1; seed <= 12; seed++) {
    const params = randomizeParams(DEFAULT_PARAMS, mulberry32(seed));
    assert.equal(params.points.length, MAX_POINTS);
    assert.ok(params.warp >= LIMITS.warp.min && params.warp <= LIMITS.warp.max);
    assert.ok(params.drift >= LIMITS.drift.min && params.drift <= LIMITS.drift.max);
    assert.ok(params.softness >= LIMITS.softness.min && params.softness <= LIMITS.softness.max);
    for (const point of params.points) {
      assert.match(point.color, /^#[0-9a-f]{6}$/);
      assert.ok(point.x >= 0.03 && point.x <= 0.97);
      assert.ok(point.y >= 0.03 && point.y <= 0.97);
    }
    assert.deepEqual(clampParams(params), params);
  }
});

test("the share hash roundtrips every preset and every frame", () => {
  for (const preset of PRESETS) {
    for (const animate of [true, false]) {
      for (const aspect of ["free", "16x9", "4x3", "1x1", "9x16"] as const) {
        const params = {
          ...paramsFromPreset(preset.id, DEFAULT_PARAMS),
          animate,
          aspect,
        };
        const hash = encodeHash(params);
        assert.ok(hash.startsWith("ver=1&"));
        assert.ok(!hash.includes("#"));
        assert.ok(!hash.includes("%"));
        assert.equal(decodeHash(hash)?.presetId, preset.id);
        assert.deepEqual(decodeHash(hash), params);
        assert.equal(encodeHash(decodeHash(hash)!), hash);
      }
    }
  }

  const random = roundPositions(randomizeParams(DEFAULT_PARAMS, mulberry32(7)));
  const hash = encodeHash(random);
  assert.deepEqual(decodeHash(`#${hash}`), random);
  assert.deepEqual(roundPositions(decodeHash(hash)!), random);
});

test("the hash decoder rejects foreign or broken strings and clamps the rest", () => {
  assert.equal(decodeHash(""), null);
  assert.equal(decodeHash("#"), null);
  assert.equal(decodeHash("#ver=2&p=1"), null);
  assert.equal(decodeHash("#ver=1&n=7"), null);
  assert.equal(decodeHash("#ver=1&p=1,2,abcdef"), null);
  assert.equal(
    decodeHash("#ver=1&p=" + "1,2,abcdef;".repeat(MAX_POINTS)),
    null,
  );

  const valid = encodeHash(paramsFromPreset("peach-fuzz", DEFAULT_PARAMS));
  const badColors =
    "#ver=1&n=7&p=" +
    Array.from({ length: MAX_POINTS }, () => "200,200,zzzzzz").join(";");
  const fallback = decodeHash(badColors);
  assert.ok(fallback);
  assert.equal(fallback.points[0].color, DEFAULT_PARAMS.points[0].color);
  assert.equal(fallback.points[0].x, 0.2);

  const hostile = valid
    .replace("n=7", "n=99")
    .replace("w=360", "w=9999")
    .replace("d=380", "d=-400")
    .replace("b=280", "b=NaN")
    .replace("a=free", "a=giant");
  const clamped = decodeHash(hostile);
  assert.ok(clamped);
  assert.equal(clamped.count, MAX_POINTS);
  assert.equal(clamped.warp, 1);
  assert.equal(clamped.drift, 0);
  assert.equal(clamped.bloom, DEFAULT_PARAMS.bloom);
  assert.equal(clamped.aspect, "free");
});

test("frameSize fits every ratio inside the stage, free fills it", () => {
  assert.deepEqual(frameSize(1000, 600, "free"), { width: 1000, height: 600 });
  assert.deepEqual(frameSize(0, 600, "16x9"), { width: 0, height: 0 });

  const wide = frameSize(1000, 600, "16x9");
  assert.ok(wide.width <= 1000 && wide.height <= 600);
  assert.ok(close(wide.width / wide.height, 16 / 9, 0.01));

  const portrait = frameSize(1000, 600, "9x16");
  assert.equal(portrait.height, 540);
  assert.ok(close(portrait.width / portrait.height, 9 / 16, 0.01));

  const square = frameSize(1000, 600, "1x1");
  assert.equal(square.width, square.height);
  assert.ok(square.width <= 600);
});

test("CSS export approximates every active point and carries the grain tile", () => {
  const css = cssExport(DEFAULT_PARAMS, { width: 1600, height: 900 });
  assert.match(css, /\.mesh-gradient \{/);
  assert.match(css, /aspect-ratio: 1\.7778;/);
  assert.equal(css.split("radial-gradient(72% 72% at ").length - 1, DEFAULT_PARAMS.count);
  assert.equal(css.split("{").length, css.split("}").length);
  assert.ok(css.includes("mix-blend-mode: overlay"));
  assert.ok(css.includes(GRAIN_DATA_URI));
  assert.ok(GRAIN_DATA_URI.startsWith("data:image/svg+xml,"));
  assert.ok(css.includes("::before"));
  assert.ok(!css.includes("NaN"));
  assert.ok(!css.includes("undefined"));

  const first = DEFAULT_PARAMS.points[0];
  const rgb = hexToRgb(first.color);
  assert.ok(rgb);
  assert.ok(
    css.includes(
      `rgba(${Math.round(rgb.r * 255)}, ${Math.round(rgb.g * 255)}, ${Math.round(rgb.b * 255)}, 0.80)`,
    ),
  );

  const bare = cssExport(
    { ...DEFAULT_PARAMS, grain: 0, vignette: 0 },
    { width: 900, height: 900 },
  );
  assert.ok(!bare.includes("data:image/svg+xml"));
  assert.ok(!bare.includes("::after"));
  assert.ok(!bare.includes("::before"));
  assert.match(bare, /aspect-ratio: 1\.0000;/);
});

test("thumbnails reuse the same layers as the CSS export", () => {
  const style = thumbStyle(DEFAULT_PARAMS);
  assert.equal(style.backgroundColor, cssBase(DEFAULT_PARAMS));
  assert.equal(style.backgroundImage.split(", ").length >= DEFAULT_PARAMS.count, true);
  assert.equal(cssLayers(DEFAULT_PARAMS).length, DEFAULT_PARAMS.count);
  assert.ok(style.backgroundImage.includes("radial-gradient("));
});

test("canvas export parses, is self-contained and uses the active points", () => {
  const code = canvasExport(DEFAULT_PARAMS, { width: 1600, height: 900 });
  assert.doesNotThrow(() => new vm.Script(code));
  assert.ok(code.includes('getContext("2d")'));
  assert.ok(code.includes("createRadialGradient"));
  assert.ok(code.includes("getImageData"));
  assert.ok(code.includes("putImageData"));
  assert.equal(code.split("color: \"").length - 1, DEFAULT_PARAMS.count);
  assert.ok(code.includes(`const base = "${meshBase(DEFAULT_PARAMS)}"`));
  assert.ok(code.includes("canvas.width = 1600;"));
  assert.ok(code.includes("canvas.height = 900;"));
  assert.ok(!code.includes("undefined"));
  assert.ok(!code.includes("NaN"));

  const portrait = canvasExport(DEFAULT_PARAMS, { width: 600, height: 1000 });
  assert.ok(portrait.includes("canvas.width = 960;"));
  assert.ok(portrait.includes("canvas.height = 1600;"));
});

test("GLSL export is the exact shader, with values in a trailing comment", () => {
  const exported = glslExport(DEFAULT_PARAMS);
  assert.ok(
    exported.startsWith(
      `#version 300 es\n// Gradient Studio — ${presetName(DEFAULT_PARAMS.presetId)}`,
    ),
  );
  assert.ok(exported.includes("uniform vec4 uPoints[9];"));
  assert.ok(exported.includes(FRAGMENT_SHADER.replace("#version 300 es\n", "")));
  assert.ok(exported.trimEnd().endsWith("*/"));
  assert.equal(exported.indexOf("#version 300 es"), 0, "the version line comes first");

  for (const name of UNIFORM_NAMES) {
    assert.ok(FRAGMENT_SHADER.includes(name), `missing uniform ${name}`);
  }
  assert.equal(FRAGMENT_SHADER.split("{").length, FRAGMENT_SHADER.split("}").length);
  assert.ok(VERTEX_SHADER.includes("gl_VertexID"));
  assert.ok(FRAGMENT_SHADER.includes("uCount"));
  assert.ok(FRAGMENT_SHADER.includes("oklabToLinear"));
  assert.ok(exported.includes("uPoints[0] = vec4("));
  assert.ok(exported.includes("uGlowAt = vec2("));
  assert.ok(!exported.includes("NaN"));
});

test("PNG sizes honour 1x, 2x and 4K, with sane caps", () => {
  assert.deepEqual(pngSize({ width: 1600, height: 900 }, "1x"), {
    width: 1600,
    height: 900,
  });
  assert.deepEqual(pngSize({ width: 1600, height: 900 }, "2x"), {
    width: 3200,
    height: 1800,
  });
  assert.deepEqual(pngSize({ width: 1600, height: 900 }, "4k"), {
    width: 3840,
    height: 2160,
  });
  assert.deepEqual(pngSize({ width: 600, height: 1000 }, "4k"), {
    width: 2304,
    height: 3840,
  });
  assert.deepEqual(pngSize({ width: 0, height: 0 }, "1x"), {
    width: 1440,
    height: 810,
  });
  const huge = pngSize({ width: 4000, height: 4000 }, "4k");
  assert.equal(huge.width, 3840);
  assert.equal(huge.height, 3840);
});
