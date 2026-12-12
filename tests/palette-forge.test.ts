import test from "node:test";
import assert from "node:assert/strict";
import {
  apcaLc,
  colorSlug,
  contrastRatio,
  formatOklch,
  gamutMapOklch,
  hexToOklch,
  hexToRgb,
  hueName,
  isInGamut,
  maxChromaInGamut,
  nameColors,
  normalizeHex,
  oklchToHex,
  rgbToHex,
  wcagLevels,
} from "../components/lab-tools/palette-forge/color.ts";
import {
  contrastRows,
  curveLightness,
  DEFAULT_CHROMA,
  DEFAULT_LIGHTNESS,
  generateRamp,
  nearestAccessibleStep,
  RAMP_STEPS,
  rampDeltaRange,
  readableStep,
  chromaShape,
} from "../components/lab-tools/palette-forge/ramp.ts";
import {
  extractPalette,
  harmonyPalette,
  sampleImagePoint,
  seedColor,
  singleColor,
} from "../components/lab-tools/palette-forge/palette.ts";
import { SAMPLE_IMAGES, createSampleImage, tileImage } from "../components/lab-tools/palette-forge/sample.ts";
import {
  PLANE_CMAX,
  clippedCount,
  formatLc,
  formatRatio,
  gamutEdge,
  hueDelta,
  hueOfHex,
  lchText,
  lerpHue,
  levelOf,
  planePoint,
} from "../components/lab-tools/palette-forge/view.ts";
import {
  cssVariables,
  swatchesSvg,
  tailwindTheme,
  tokensJson,
} from "../components/lab-tools/palette-forge/exporters.ts";

const close = (actual: number, expected: number, epsilon: number) =>
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${actual} is not within ${epsilon} of ${expected}`,
  );

test("hex parsing accepts short and long forms and rejects junk", () => {
  assert.deepEqual(hexToRgb("#ff795b"), { r: 255, g: 121, b: 91 });
  assert.deepEqual(hexToRgb("f79"), { r: 255, g: 119, b: 153 });
  assert.equal(normalizeHex("  #FFF "), "#ffffff");
  assert.equal(normalizeHex("not a colour"), null);
  assert.equal(normalizeHex("#12345"), null);
  assert.equal(rgbToHex({ r: -4, g: 127.6, b: 300 }), "#0080ff");
});

test("OKLCH and sRGB round-trip", () => {
  for (const hex of [
    "#000000",
    "#ffffff",
    "#ff795b",
    "#5834d7",
    "#e5e94b",
    "#3fbfae",
    "#23241f",
    "#7f7f7f",
    "#c9a227",
  ]) {
    assert.equal(oklchToHex(hexToOklch(hex)), hex);
  }
  const lch = hexToOklch("#ff795b");
  assert.ok(lch.l > 0.6 && lch.c > 0.1);
  close(lch.h, 33, 4);
});

test("gamut mapping reduces chroma only, keeping L and H", () => {
  const requested = { l: 0.62, c: 0.4, h: 25 };
  assert.equal(isInGamut(requested), false);
  const mapped = gamutMapOklch(requested);
  assert.ok(mapped.c < requested.c);
  assert.ok(isInGamut(mapped));
  close(mapped.l, requested.l, 1e-9);
  close(mapped.h, requested.h, 1e-9);
  const achieved = hexToOklch(oklchToHex(requested));
  close(achieved.l, requested.l, 0.01);
  close(achieved.h, requested.h, 0.15);
  // An in-gamut colour is returned untouched.
  const safe = { l: 0.5, c: 0.08, h: 200 };
  assert.deepEqual(gamutMapOklch(safe), safe);
  close(maxChromaInGamut(0.62, 25), mapped.c, 1e-3);
});

test("WCAG 2.2 contrast matches the reference pairs", () => {
  close(contrastRatio("#000000", "#ffffff"), 21, 1e-9);
  close(contrastRatio("#ffffff", "#000000"), 21, 1e-9);
  close(contrastRatio("#777777", "#ffffff"), 4.478, 0.002);
  close(contrastRatio("#0000ff", "#ffffff"), 8.592, 0.01);
  close(contrastRatio("#ff0000", "#ffffff"), 3.998, 0.01);
  assert.deepEqual(wcagLevels(21), { aa: true, aaa: true, aaLarge: true });
  assert.deepEqual(wcagLevels(4.4), { aa: false, aaa: false, aaLarge: true });
});

test("APCA Lc matches the reference extremes", () => {
  close(apcaLc("#000000", "#ffffff"), 106.04, 0.2);
  close(apcaLc("#ffffff", "#000000"), -107.88, 0.2);
  assert.equal(apcaLc("#5834d7", "#5834d7"), 0);
  assert.ok(apcaLc("#767676", "#ffffff") > 45);
  assert.ok(apcaLc("#767676", "#ffffff") < 75);
});

test("lightness curve passes through its three handles", () => {
  close(curveLightness(DEFAULT_LIGHTNESS, 0), DEFAULT_LIGHTNESS.light, 1e-9);
  close(curveLightness(DEFAULT_LIGHTNESS, 0.5), DEFAULT_LIGHTNESS.mid, 1e-9);
  close(curveLightness(DEFAULT_LIGHTNESS, 1), DEFAULT_LIGHTNESS.dark, 1e-9);
  assert.equal(chromaShape(0.5, 0.5, 0.12), 1);
  close(chromaShape(0, 0.5, 0.12), 0.12, 1e-9);
});

test("ramps are eleven in-gamut steps with even, monotonic lightness", () => {
  const ramp = generateRamp("#ff795b", {
    curve: DEFAULT_LIGHTNESS,
    chroma: DEFAULT_CHROMA,
    invert: false,
  });
  assert.equal(ramp.steps.length, 11);
  assert.deepEqual(
    ramp.steps.map((step) => step.step),
    [...RAMP_STEPS],
  );
  let previous = Infinity;
  for (const step of ramp.steps) {
    assert.ok(step.oklch.l < previous);
    previous = step.oklch.l;
    assert.ok(isInGamut(step.oklch));
    assert.equal(oklchToHex(step.oklch), step.hex);
  }
  assert.ok(ramp.steps[0].oklch.l > 0.93);
  assert.ok(ramp.steps[10].oklch.l < 0.25);
  const delta = rampDeltaRange(ramp);
  assert.ok(delta.min > 0.04);
  assert.ok(delta.max < 0.14);
  // The source hue survives, and chroma peaks near the source lightness.
  const peak = ramp.steps.reduce((best, step) =>
    step.oklch.c > best.oklch.c ? step : best,
  );
  close(peak.oklch.h, hexToOklch("#ff795b").h, 0.5);
  assert.ok(peak.oklch.c > 0.08);
});

test("inverted ramps reverse the lightness order", () => {
  const options = {
    curve: DEFAULT_LIGHTNESS,
    chroma: DEFAULT_CHROMA,
    invert: true,
  };
  const ramp = generateRamp("#3fbfae", options);
  assert.ok(ramp.steps[0].oklch.l < 0.25);
  assert.ok(ramp.steps[10].oklch.l > 0.93);
  assert.ok(ramp.inverted);
  const normal = generateRamp("#3fbfae", { ...options, invert: false });
  assert.equal(ramp.steps[0].hex, normal.steps[10].hex);
});

test("contrast rows report both metrics and pass levels", () => {
  const ramp = generateRamp("#5834d7", {
    curve: DEFAULT_LIGHTNESS,
    chroma: DEFAULT_CHROMA,
    invert: false,
  });
  const rows = contrastRows(ramp, "#ffffff");
  assert.equal(rows.length, 11);
  assert.ok(rows[0].onWhite.ratio < 1.5);
  assert.ok(rows[10].onWhite.ratio > 10);
  assert.ok(rows[0].onBlack.lc < 0);
  assert.equal(rows[10].onWhite.levels.aaa, true);
});

test("nearest accessible step finds a passing neighbour", () => {
  const ramp = generateRamp("#ff795b", {
    curve: DEFAULT_LIGHTNESS,
    chroma: DEFAULT_CHROMA,
    invert: false,
  });
  const white = nearestAccessibleStep(ramp, "#ffffff", 1);
  assert.ok(white, "a dark step should pass on white");
  assert.ok(white.ratio >= 4.5);
  assert.ok(white.index > 1);
  const black = nearestAccessibleStep(ramp, "#000000", 9);
  assert.ok(black);
  assert.ok(black.ratio >= 4.5);
  assert.ok(black.index < 9);
  const readable = readableStep(ramp, "#ffffff");
  assert.ok(readable.ratio >= 4.5);
});

test("extraction is deterministic, distinct and sized 5–8", () => {
  const image = createSampleImage(360, 280, "alpenglow");
  const a = extractPalette(image, 7);
  const b = extractPalette(image, 7);
  assert.equal(a.colors.length, 7);
  assert.deepEqual(
    a.colors.map((c) => c.hex),
    b.colors.map((c) => c.hex),
  );
  const unique = new Set(a.colors.map((c) => c.hex));
  assert.equal(unique.size, 7);
  const share = a.colors.reduce((sum, entry) => sum + entry.share, 0);
  close(share, 1, 1e-6);
  for (const entry of a.colors) {
    assert.ok(isInGamut(entry.oklch));
    assert.ok(entry.x >= 0 && entry.x <= 1);
    assert.ok(entry.y >= 0 && entry.y <= 1);
  }
  assert.equal(extractPalette(image, 5).colors.length, 5);
  assert.equal(extractPalette(image, 8).colors.length, 8);
  assert.ok(a.ms < 300);
});

test("extraction keeps 4MP images under 300 ms", () => {
  const image = tileImage(createSampleImage(1000, 1000, "lagoon"), 2);
  assert.equal(image.width * image.height, 4_000_000);
  const started = performance.now();
  const result = extractPalette(image, 7);
  const total = performance.now() - started;
  assert.equal(result.colors.length, 7);
  assert.ok(total < 300, `extraction took ${total.toFixed(1)} ms`);
});

test("samples read the actual colours of the generated scenes", () => {
  const image = createSampleImage(400, 300, "alpenglow");
  const sun = sampleImagePoint(image, 0.64, 0.52);
  assert.ok(sun.oklch.l > 0.88, `sun lightness ${sun.oklch.l}`);
  const sky = sampleImagePoint(image, 0.5, 0.05);
  assert.ok(sky.oklch.l < 0.35, `zenith lightness ${sky.oklch.l}`);
  const corner = sampleImagePoint(image, 0.02, 0.98);
  assert.ok(corner.oklch.l < 0.6);
  const names = nameColors([sun.oklch]);
  assert.equal(names.length, 1);
  assert.ok(names[0].length > 2);
});

test("every sample is deterministic, opaque and has real tonal range", () => {
  for (const sample of SAMPLE_IMAGES) {
    const a = createSampleImage(160, 120, sample.id);
    const b = createSampleImage(160, 120, sample.id);
    assert.deepEqual(a.data, b.data, `${sample.id} differs between runs`);
    let min = 1;
    let max = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      assert.equal(a.data[i + 3], 255);
      const l = (a.data[i] * 0.3 + a.data[i + 1] * 0.59 + a.data[i + 2] * 0.11) / 255;
      if (l < min) min = l;
      if (l > max) max = l;
    }
    assert.ok(max - min > 0.5, `${sample.id} tonal range ${(max - min).toFixed(2)}`);
    assert.equal(extractPalette(a, 6).colors.length, 6);
  }
});

test("harmony rules rotate hue in OKLCH", () => {
  const base = "#ff795b";
  const baseHue = hexToOklch(base).h;
  const triad = harmonyPalette(base, "triad", 7);
  assert.equal(triad.length, 7);
  const offsets = [0, 120, 240];
  triad.forEach((entry, i) => {
    const delta = ((entry.oklch.h - baseHue) % 360 + 360) % 360;
    const expected = offsets[i % 3];
    const diff = Math.min(
      Math.abs(delta - expected),
      Math.abs(delta - expected + 360),
      Math.abs(delta - expected - 360),
    );
    close(diff, 0, 1.5);
  });
  const mono = harmonyPalette(base, "monochrome", 7);
  assert.ok(new Set(mono.map((entry) => entry.hex)).size >= 6);
  for (const entry of mono) close(entry.oklch.h, baseHue, 0.5);
  const analogous = harmonyPalette(base, "analogous", 7);
  for (const entry of analogous) {
    const delta = ((entry.oklch.h - baseHue + 540) % 360) - 180;
    assert.ok(Math.abs(delta) <= 42.5);
  }
  assert.equal(new Set(analogous.map((entry) => entry.name)).size, 7);
});

test("seed colours are deterministic and distinct", () => {
  const a = seedColor(3);
  assert.equal(a, seedColor(3));
  assert.equal(normalizeHex(a), a);
  assert.notEqual(a, seedColor(4));
});

test("single colour input becomes one named seed", () => {
  const [entry, extra] = singleColor("#fe795b");
  assert.equal(entry.hex, "#fe795b");
  assert.equal(entry.name, "Coral");
  assert.equal(entry.share, 1);
  assert.equal(extra, undefined);
});

test("exports are valid and complete", () => {
  const ramps = ["#ff795b", "#5834d7", "#3fbfae"].map((hex, i) => ({
    name: ["Coral", "Violet", "Teal"][i],
    ramp: generateRamp(hex, {
      curve: DEFAULT_LIGHTNESS,
      chroma: DEFAULT_CHROMA,
      invert: false,
    }),
  }));

  const css = cssVariables(ramps);
  assert.equal((css.match(/--color-/g) ?? []).length, 66);
  assert.match(css, /@supports \(color: oklch/);
  assert.match(css, /:root \{/);
  assert.equal((css.match(/oklch\(/g) ?? []).length, 34);
  assert.equal((css.match(/#[0-9a-f]{6}/g) ?? []).length, 36);

  const tailwind = tailwindTheme(ramps);
  assert.match(tailwind, /^\/\*[\s\S]*@theme \{/);
  assert.equal((tailwind.match(/--color-/g) ?? []).length, 33);

  const json = tokensJson(ramps);
  const parsed = JSON.parse(json) as {
    color: Record<string, Record<string, unknown>>;
  };
  assert.equal(parsed.color.coral.$type, "color");
  const steps = Object.keys(parsed.color.coral).filter((key) => key !== "$type");
  assert.equal(steps.length, 11);
  const leaf = parsed.color.coral["50"] as {
    $value: string;
    $extensions: { oklch: string };
  };
  assert.match(leaf.$value, /^#[0-9a-f]{6}$/);
  assert.match(leaf.$extensions.oklch, /^oklch\(/);

  const svg = swatchesSvg(ramps);
  assert.ok(svg.startsWith("<svg"));
  assert.ok(svg.endsWith("</svg>"));
  assert.equal((svg.match(/<rect /g) ?? []).length, 34);
  assert.equal((svg.match(/#[0-9a-f]{6}/g) ?? []).length > 40, true);
});

test("naming and formatting stay readable", () => {
  assert.equal(hueName({ l: 0.7, c: 0.15, h: 35 }), "Coral");
  assert.equal(hueName({ l: 0.4, c: 0.004, h: 200 }), "Slate");
  assert.equal(hueName({ l: 0.2, c: 0.004, h: 200 }), "Ink");
  assert.equal(colorSlug("Coral 2"), "coral-2");
  assert.equal(formatOklch({ l: 0.6234, c: 0.1421, h: 31.54 }), "oklch(62.3% 0.142 31.5)");
  assert.deepEqual(nameColors([
    { l: 0.5, c: 0.1, h: 35 },
    { l: 0.6, c: 0.1, h: 38 },
  ]), ["Coral", "Coral 2"]);
});

test("contrast levels map to the strongest passing tier", () => {
  assert.equal(levelOf(wcagLevels(21)), "aaa");
  assert.equal(levelOf(wcagLevels(5)), "aa");
  assert.equal(levelOf(wcagLevels(3.4)), "large");
  assert.equal(levelOf(wcagLevels(1.2)), "fail");
  assert.equal(formatRatio(4.5), "4.50");
  assert.equal(formatRatio(19.2345), "19.2");
  assert.equal(formatLc(75.4), "+75");
  assert.equal(formatLc(-62.2), "-62");
});

test("L/C/H text hides the hue of neutrals", () => {
  const vivid = lchText(hexToOklch("#ff795b"));
  assert.ok(Number(vivid.h) > 20 && Number(vivid.h) < 45);
  assert.equal(lchText(hexToOklch("#808080")).h, "—");
  assert.equal(hueOfHex("#808080", 123), 123);
  close(hueOfHex("#ff795b", 0), hexToOklch("#ff795b").h, 1e-9);
});

test("plane geometry maps L and C into the plot box and rounds for hydration", () => {
  const box = { width: 320, height: 260, padL: 30, padR: 10, padT: 10, padB: 30 };
  assert.deepEqual(planePoint(1, 0, box), { x: 30, y: 10 });
  assert.deepEqual(planePoint(0, PLANE_CMAX, box), { x: 310, y: 230 });
  const mid = planePoint(0.5, 0.1234567, box);
  assert.equal(mid.x, Math.round(mid.x * 100) / 100);
  assert.equal(mid.y, 120);
});

test("gamut edge is closed at the ends and widest in the middle", () => {
  const edge = gamutEdge(30, 40);
  assert.equal(edge.length, 41);
  assert.equal(edge[0].c, 0);
  assert.equal(edge[40].c, 0);
  const peak = Math.max(...edge.map((p) => p.c));
  assert.ok(peak > 0.2 && peak <= PLANE_CMAX);
  for (const p of edge) assert.ok(isInGamut({ l: p.l, c: p.c, h: 30 }, 1e-4));
});

test("hue interpolation takes the short way round", () => {
  assert.equal(hueDelta(350, 10), 20);
  assert.equal(hueDelta(10, 350), -20);
  close(lerpHue(350, 10, 0.5), 0, 1e-9);
  close(lerpHue(90, 180, 0.5), 135, 1e-9);
  assert.equal(clippedCount([{ clipped: true }, { clipped: false }, { clipped: true }]), 2);
});
