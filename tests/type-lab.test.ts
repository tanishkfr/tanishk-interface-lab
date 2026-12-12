import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  parseFontFile,
  parseOpenTypeFeatures,
  type ParsedFont,
} from "../components/lab-tools/type-lab/font-file.ts";
import {
  buildScale,
  evaluateClamp,
  formatNumber,
  normalizeScale,
  RATIO_PRESETS,
  resolveStep,
  SCALE_STEPS,
} from "../components/lab-tools/type-lab/scale.ts";
import {
  buildCss,
  buildFontSnippet,
  buildTailwind,
  buildTokens,
  type ExportConfig,
  type ExportFont,
} from "../components/lab-tools/type-lab/exporters.ts";
import { DEFAULT_SCALE } from "../components/lab-tools/type-lab/model.ts";

function fontBytes(name: string): Uint8Array {
  const path = fileURLToPath(
    new URL(`../public/fonts/${name}`, import.meta.url),
  );
  return new Uint8Array(readFileSync(path));
}

function axisMap(parsed: ParsedFont) {
  return Object.fromEntries(parsed.axes.map((axis) => [axis.tag, axis]));
}

function fakeFont(parsed: ParsedFont, overrides: Partial<ExportFont> = {}): ExportFont {
  return {
    name: parsed.family ?? "Test Font",
    family: parsed.family ?? "Test Font",
    sourceUrl: "/fonts/bricolage.ttf",
    sources: [
      {
        url: "/fonts/bricolage.ttf",
        weight: "200 800",
        stretch: "75% 100%",
      },
    ],
    format: "truetype",
    variable: parsed.axes.length > 0,
    mono: false,
    axes: parsed.axes,
    weights: [],
    weight: 560,
    weightClass: parsed.weightClass,
    isUser: false,
    ...overrides,
  };
}

function configFor(parsed: ParsedFont, overrides: Partial<ExportConfig> = {}): ExportConfig {
  return {
    font: fakeFont(parsed),
    axes: { wght: 560, wdth: 92, opsz: 64 },
    features: ["kern", "tnum"],
    tracking: -0.02,
    leading: 0.95,
    textCase: "none",
    scale: DEFAULT_SCALE,
    ...overrides,
  };
}

/* ───────────────────────── font tables ───────────────────────── */

test("fvar parser reads Bricolage's three axes from the real file", () => {
  const parsed = parseFontFile(fontBytes("bricolage.ttf"));
  assert.equal(parsed.format, "truetype");
  assert.equal(parsed.family, "Bricolage Grotesque");
  assert.equal(parsed.weightClass, 800);

  const axes = axisMap(parsed);
  assert.deepEqual(Object.keys(axes).sort(), ["opsz", "wdth", "wght"]);

  assert.equal(axes.wght.min, 200);
  assert.equal(axes.wght.default, 800);
  assert.equal(axes.wght.max, 800);
  assert.equal(axes.wght.name, "Weight");

  assert.equal(axes.wdth.min, 75);
  assert.equal(axes.wdth.default, 100);
  assert.equal(axes.wdth.max, 100);
  assert.equal(axes.wdth.name, "Width");

  assert.equal(axes.opsz.min, 12);
  assert.equal(axes.opsz.default, 96);
  assert.equal(axes.opsz.max, 96);
  assert.equal(axes.opsz.name, "Optical size");
});

test("GSUB and GPOS feature tags are detected on real fonts", () => {
  const bricolage = parseFontFile(fontBytes("bricolage.ttf"));
  for (const tag of ["kern", "tnum", "pnum", "onum", "lnum", "frac", "sups", "subs", "ordn", "case", "ccmp"]) {
    assert.ok(bricolage.features.includes(tag), `Bricolage has ${tag}`);
  }
  assert.ok(!bricolage.features.includes("liga"), "Bricolage has no liga");
  assert.equal(
    new Set(bricolage.features).size,
    bricolage.features.length,
    "feature tags are deduped",
  );
  assert.deepEqual(
    parseOpenTypeFeatures(fontBytes("bricolage.ttf")),
    bricolage.features,
  );

  const instrument = parseFontFile(fontBytes("instrument.ttf"));
  assert.equal(instrument.format, "truetype");
  assert.equal(instrument.family, "Instrument Sans");
  assert.deepEqual(Object.keys(axisMap(instrument)).sort(), ["wdth", "wght"]);
  assert.equal(axisMap(instrument).wght.min, 400);
  assert.equal(axisMap(instrument).wght.max, 700);
  assert.ok(instrument.features.includes("liga"));
  assert.ok(instrument.features.includes("ss01"));
  assert.ok(instrument.features.includes("tnum"));
});

test("compressed WOFF2 files are recognised without pretending to parse them", () => {
  const parsed = parseFontFile(fontBytes("apfel-regular.woff2"));
  assert.equal(parsed.format, "woff2");
  assert.deepEqual(parsed.axes, []);
  assert.deepEqual(parsed.features, []);
  assert.equal(parsed.family, null);
});

test("damaged and truncated fonts fail safely", () => {
  assert.equal(parseFontFile(new Uint8Array()).format, "unknown");
  assert.equal(parseFontFile(new Uint8Array([1, 2, 3, 4])).format, "unknown");
  assert.equal(parseFontFile(new Uint8Array(12)).format, "unknown");

  const bricolage = fontBytes("bricolage.ttf");
  const truncated = bricolage.slice(0, 80);
  assert.doesNotThrow(() => parseFontFile(truncated));
  assert.equal(parseFontFile(truncated).format, "truetype");
  assert.deepEqual(parseFontFile(truncated).axes, []);

  const corrupted = bricolage.slice();
  corrupted[4] = 0xff;
  corrupted[5] = 0xff;
  assert.doesNotThrow(() => parseFontFile(corrupted));
});

/* ───────────────────────── scale maths ───────────────────────── */

test("fluid clamps resolve to the target size at both viewports for every step", () => {
  const scale = buildScale(DEFAULT_SCALE);
  assert.equal(scale.steps.length, SCALE_STEPS.length);
  assert.deepEqual(
    scale.steps.map((step) => step.step),
    [...SCALE_STEPS],
  );
  for (const step of scale.steps) {
    const atMin = evaluateClamp(step.css, DEFAULT_SCALE.viewportMin);
    const atMax = evaluateClamp(step.css, DEFAULT_SCALE.viewportMax);
    assert.ok(
      Math.abs(atMin - step.minPx) < 1e-9,
      `step ${step.step} min ${atMin} !== ${step.minPx}`,
    );
    assert.ok(
      Math.abs(atMax - step.maxPx) < 1e-9,
      `step ${step.step} max ${atMax} !== ${step.maxPx}`,
    );
    assert.ok(Math.abs(evaluateClamp(step.css, 200) - step.minPx) < 1e-9);
    assert.ok(Math.abs(evaluateClamp(step.css, 2400) - step.maxPx) < 1e-9);
    assert.ok(!/NaN|undefined|Infinity/.test(step.css));
    assert.match(step.css, /^clamp\(/);
  }
});

test("every ratio preset keeps both clamp endpoints exact", () => {
  for (const preset of RATIO_PRESETS) {
    const scale = buildScale({ ...DEFAULT_SCALE, ratio: preset.value });
    assert.equal(scale.config.ratio, preset.value, preset.name);
    for (const step of scale.steps) {
      assert.ok(
        Math.abs(
          evaluateClamp(step.css, scale.config.viewportMin) - step.minPx,
        ) < 1e-9,
        `${preset.name} / ${step.step} min`,
      );
      assert.ok(
        Math.abs(
          evaluateClamp(step.css, scale.config.viewportMax) - step.maxPx,
        ) < 1e-9,
        `${preset.name} / ${step.step} max`,
      );
    }
  }
});

test("steps follow base × ratio^n and slope/intercept match the formula", () => {
  const config = {
    ...DEFAULT_SCALE,
    baseMin: 15,
    baseMax: 21,
    ratio: 1.5,
    viewportMin: 375,
    viewportMax: 1600,
  };
  const scale = buildScale(config);
  for (const step of scale.steps) {
    const factor = config.ratio ** step.step;
    assert.ok(Math.abs(step.minPx - config.baseMin * factor) < 1e-3);
    assert.ok(Math.abs(step.maxPx - config.baseMax * factor) < 1e-3);

    // Slope is px per px; the exported vw coefficient is slope × 100.
    const expectedSlope =
      (step.maxPx - step.minPx) /
      (config.viewportMax - config.viewportMin);
    const expectedIntercept =
      (step.minPx - expectedSlope * config.viewportMin) / 16;
    assert.ok(Math.abs(step.slope - expectedSlope) < 1e-12);
    assert.ok(Math.abs(step.intercept - expectedIntercept) < 1e-12);
    assert.ok(Math.abs(step.cssSlope - expectedSlope * 100) < 1e-4);
    assert.ok(Math.abs(step.cssIntercept - expectedIntercept) < 1e-4);
  }
});

test("sizes never shrink as the viewport grows", () => {
  const scale = buildScale(DEFAULT_SCALE);
  for (const step of scale.steps) {
    let previous = 0;
    for (const width of [320, 360, 480, 640, 768, 1024, 1280, 1440, 1920]) {
      const size = evaluateClamp(step.css, width);
      assert.ok(size >= previous - 1e-9, `step ${step.step} at ${width}`);
      assert.ok(size >= step.minPx - 1e-9);
      assert.ok(size <= step.maxPx + 1e-9);
      previous = size;
    }
  }
});

test("extreme but valid viewport pairs still hit both bounds", () => {
  const configs = [
    { viewportMin: 240, viewportMax: 320, baseMin: 10, baseMax: 48, ratio: 2 },
    { viewportMin: 1200, viewportMax: 1280, baseMin: 10, baseMax: 48, ratio: 2 },
    { viewportMin: 1000, viewportMax: 2400, baseMin: 10, baseMax: 10.5, ratio: 2 },
  ];
  for (const config of configs) {
    const scale = buildScale({ ...DEFAULT_SCALE, ...config });
    for (const step of scale.steps) {
      assert.ok(
        Math.abs(
          evaluateClamp(step.css, scale.config.viewportMin) - step.minPx,
        ) < 1e-9,
        `${config.viewportMin}/${config.viewportMax} step ${step.step} min`,
      );
      assert.ok(
        Math.abs(
          evaluateClamp(step.css, scale.config.viewportMax) - step.maxPx,
        ) < 1e-9,
        `${config.viewportMin}/${config.viewportMax} step ${step.step} max`,
      );
    }
  }
});

test("normalisation tames hostile scale values", () => {
  const normalized = normalizeScale({
    baseMin: 999,
    baseMax: -12,
    ratio: 99,
    viewportMin: 1,
    viewportMax: 2,
    bodyLeading: 80,
  });
  assert.equal(normalized.baseMin, 32);
  assert.equal(normalized.baseMax, 32);
  assert.equal(normalized.ratio, 2);
  assert.equal(normalized.viewportMin, 240);
  assert.equal(normalized.viewportMax, 320);
  assert.equal(normalized.bodyLeading, 1.9);
});

test("rhythm is body size × leading and resolveStep matches the clamp", () => {
  const scale = buildScale(DEFAULT_SCALE);
  const body = scale.byStep[0];
  assert.ok(
    Math.abs(scale.rhythmMin - body.minPx * DEFAULT_SCALE.bodyLeading) < 1e-9,
  );
  assert.ok(
    Math.abs(scale.rhythmMax - body.maxPx * DEFAULT_SCALE.bodyLeading) < 1e-9,
  );
  assert.ok(
    Math.abs(resolveStep(scale, 0, 1440) - body.maxPx) < 1e-9,
  );
  assert.equal(formatNumber(1.2300004, 4), "1.23");
  assert.equal(formatNumber(-0.0000001, 5), "0");
});

/* ───────────────────────── exporters ───────────────────────── */

function cssSteps(css: string) {
  const values: Record<number, string> = {};
  const re = /--step-(-?\d+): (clamp\([^;]+\));/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(css))) {
    values[Number(match[1])] = match[2];
  }
  return values;
}

function tailwindSteps(css: string) {
  const values: Record<number, string> = {};
  const re = /--text-step-(n?\d+): (clamp\([^;]+\));/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(css))) {
    const raw = match[1];
    const step = raw.startsWith("n")
      ? -Number(raw.slice(1))
      : Number(raw);
    values[step] = match[2];
  }
  return values;
}

test("CSS export has balanced rules and exact clamps at both viewports", () => {
  const parsed = parseFontFile(fontBytes("bricolage.ttf"));
  const config = configFor(parsed);
  const css = buildCss(config);
  const scale = buildScale(config.scale);

  assert.ok(!/NaN|undefined|Infinity/.test(css));
  assert.equal((css.match(/\{/g) ?? []).length, (css.match(/\}/g) ?? []).length);
  assert.equal((css.match(/\(/g) ?? []).length, (css.match(/\)/g) ?? []).length);
  assert.match(css, /--font-display: "Bricolage Grotesque"/);
  assert.match(css, /\.type-display \{/);
  assert.match(css, /\.type-heading \{/);
  assert.match(css, /\.type-body \{/);
  assert.match(css, /\.type-caption \{/);
  assert.match(
    css,
    /--rhythm: calc\(var\(--step-0\) \* var\(--leading-body\)\);/,
  );
  assert.match(css, /--variation-display: "opsz" 64, "wght" 560, "wdth" 92;/);

  const exported = cssSteps(css);
  assert.equal(Object.keys(exported).length, SCALE_STEPS.length);
  for (const step of scale.steps) {
    const value = exported[step.step];
    assert.ok(value, `missing step ${step.step}`);
    assert.ok(
      Math.abs(
        evaluateClamp(value, config.scale.viewportMin) - step.minPx,
      ) < 1e-9,
      `exported step ${step.step} min`,
    );
    assert.ok(
      Math.abs(
        evaluateClamp(value, config.scale.viewportMax) - step.maxPx,
      ) < 1e-9,
      `exported step ${step.step} max`,
    );
  }
  assert.match(exported[-2], /^clamp\(/);
});

test("Tailwind v4 theme mirrors the CSS scale with valid theme keys", () => {
  const parsed = parseFontFile(fontBytes("bricolage.ttf"));
  const config = configFor(parsed);
  const theme = buildTailwind(config);
  const scale = buildScale(config.scale);
  assert.match(theme, /@theme \{/);
  assert.match(theme, /--font-display: "Bricolage Grotesque"/);
  assert.match(theme, /--text-step-n2: clamp\(/);
  assert.match(theme, /--text-step-6: clamp\(/);
  assert.match(theme, /--leading-body: 1\.55;/);
  assert.match(
    theme,
    /--spacing-rhythm: calc\(var\(--text-step-0\) \* 1\.55\);/,
  );
  assert.ok(!/NaN|undefined/.test(theme));
  const exported = tailwindSteps(theme);
  assert.equal(Object.keys(exported).length, SCALE_STEPS.length);
  for (const step of scale.steps) {
    assert.ok(
      Math.abs(
        evaluateClamp(exported[step.step], config.scale.viewportMin) -
          step.minPx,
      ) < 1e-9,
    );
    assert.ok(
      Math.abs(
        evaluateClamp(exported[step.step], config.scale.viewportMax) -
          step.maxPx,
      ) < 1e-9,
    );
  }
});

test("design tokens are valid JSON and carry the same dimensions", () => {
  const parsed = parseFontFile(fontBytes("bricolage.ttf"));
  const config = configFor(parsed);
  const tokens = JSON.parse(buildTokens(config)) as {
    font: { family: { $value: string[] } };
    type: {
      scale: Record<
        string,
        { $value: string; $extensions: Record<string, { minPx: number; maxPx: number }> }
      >;
    };
    rhythm: { unit: { $value: string } };
    $extensions: Record<string, { ratio: number }>;
  };
  const scale = buildScale(config.scale);
  assert.deepEqual(tokens.font.family.$value.slice(0, 1), [
    "Bricolage Grotesque",
  ]);
  assert.equal(Object.keys(tokens.type.scale).length, SCALE_STEPS.length);
  const stepThree = tokens.type.scale["step-3"];
  assert.ok(
    Math.abs(
      evaluateClamp(stepThree.$value, config.scale.viewportMin) -
        scale.byStep[3].minPx,
    ) < 1e-9,
  );
  assert.equal(
    tokens.type.scale["step-n2"].$extensions["lab.type-lab"].minPx,
    scale.byStep[-2].minPx,
  );
  assert.match(tokens.rhythm.unit.$value, /^calc\(var\(--step-0\)/);
  assert.equal(tokens.$extensions["lab.type-lab"].ratio, 1.25);
});

test("font snippet contains @font-face and live variation settings", () => {
  const parsed = parseFontFile(fontBytes("bricolage.ttf"));
  const config = configFor(parsed);
  const snippet = buildFontSnippet(config);
  assert.match(snippet, /@font-face \{/);
  assert.match(
    snippet,
    /src: url\("\/fonts\/bricolage\.ttf"\) format\("truetype"\);/,
  );
  assert.match(snippet, /font-weight: 200 800;/);
  assert.match(snippet, /font-stretch: 75% 100%;/);
  assert.match(
    snippet,
    /font-variation-settings: "opsz" 64, "wght" 560, "wdth" 92;/,
  );
  assert.match(snippet, /font-feature-settings: "kern" 1, "tnum" 1;/);
  assert.match(snippet, /font-stretch: 92%;/);
  assert.match(snippet, /text-transform: none;/);
  assert.equal((snippet.match(/\{/g) ?? []).length, (snippet.match(/\}/g) ?? []).length);
});

test("static and uploaded fonts export sensible font snippets", () => {
  const parsed = parseFontFile(fontBytes("bricolage.ttf"));
  const staticFont = fakeFont(parsed, {
    name: "Apfel Grotezk",
    family: "Apfel Grotezk",
    sourceUrl: "/fonts/apfel-regular.woff2",
    sources: [{ url: "/fonts/apfel-regular.woff2", weight: "400" }],
    format: "woff2",
    variable: false,
    axes: [],
    weights: [400, 500, 700, 900],
    weight: 700,
    weightClass: 400,
  });
  const staticSnippet = buildFontSnippet(
    configFor(parsed, { font: staticFont, axes: {}, features: [] }),
  );
  assert.match(staticSnippet, /font-weight: 400;/);
  assert.ok(!staticSnippet.includes("font-variation-settings"));
  assert.match(staticSnippet, /font-feature-settings: normal;/);

  const userFont = fakeFont(parsed, {
    name: "My Font",
    family: "My Font",
    sourceUrl: "my font.woff2",
    sources: [{ url: "my font.woff2", weight: "400" }],
    format: "woff2",
    isUser: true,
  });
  const userSnippet = buildFontSnippet(configFor(parsed, { font: userFont }));
  assert.match(userSnippet, /src: url\("\/fonts\/my%20font\.woff2"\) format\("woff2"\);/);
  assert.match(userSnippet, /Serve this file from \/public\/fonts/);
});
