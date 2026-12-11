import test from "node:test";
import assert from "node:assert/strict";
import {
  colorCss,
  mixColor,
  normalizeHex,
  parseHex,
  rgbToOklab,
  toHex,
} from "../components/lab-tools/surface-lab/color.ts";
import {
  scaledShadow,
  shadowCss,
  shadowStackCss,
  smoothShadow,
} from "../components/lab-tools/surface-lab/smooth-shadow.ts";
import {
  squircleHandleFactor,
  squirclePath,
} from "../components/lab-tools/surface-lab/squircle.ts";
import {
  PRESETS,
  SIZE_BOUNDS,
  createDefaultSpec,
  lerpSpec,
  mergePreset,
  normalizeSpec,
  presetById,
  specForKind,
  type SurfaceSpec,
} from "../components/lab-tools/surface-lab/model.ts";
import {
  borderRingUri,
  clipPath,
  squircleSvg,
  surfaceCss,
  tailwindCss,
} from "../components/lab-tools/surface-lab/serialize.ts";
import { NOISE_URI } from "../components/lab-tools/surface-lab/noise.ts";

/* ───────────────────────── squircle ───────────────────────── */

function pathPoints(d: string) {
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    points.push({ x: nums[i], y: nums[i + 1] });
  }
  return points;
}

function pathSegments(d: string) {
  return d.match(/[MLCZ][^MLCZ]*/g) ?? [];
}

test("squircle path is closed, well formed and inside its box", () => {
  for (const n of [2, 2.5, 3.4, 4.2, 5]) {
    const d = squirclePath({ width: 420, height: 268, radius: 34, n });
    assert.match(d, /^M/);
    assert.match(d, /Z$/);
    assert.match(d, /^[MLCZ0-9. -]+$/);
    assert.equal((d.match(/C/g) ?? []).length, 4);
    for (const point of pathPoints(d)) {
      assert.ok(point.x >= -0.01 && point.x <= 420.01, `x ${point.x} in bounds`);
      assert.ok(point.y >= -0.01 && point.y <= 268.01, `y ${point.y} in bounds`);
    }
  }
});

test("squircle with radius 0 is a plain rectangle", () => {
  assert.equal(
    squirclePath({ width: 100, height: 50, radius: 0, n: 4 }),
    "M0 0 L100 0 L100 50 L0 50 Z",
  );
});

test("squircle handle matches the circle constant at n=2 and grows with n", () => {
  assert.ok(Math.abs(squircleHandleFactor(2) - 0.5523) < 0.001);
  let previous = 0;
  for (const n of [2, 2.5, 3, 3.5, 4, 4.5, 5]) {
    const k = squircleHandleFactor(n);
    assert.ok(k > previous);
    assert.ok(k > 0 && k < 1);
    previous = k;
  }
  assert.equal(squircleHandleFactor(6), squircleHandleFactor(5));
});

test("a higher exponent pulls the corner closer to a true square", () => {
  const width = 200;
  const height = 120;
  const radius = 30;
  const centre = (n: number) => {
    const d = squirclePath({ width, height, radius, n });
    const segments = pathSegments(d).filter((s) => s.startsWith("C"));
    const last = segments[segments.length - 1];
    const [x1, y1, x2, y2, x, y] = last
      .slice(1)
      .trim()
      .split(/\s+/)
      .map(Number);
    const start = { x: 0, y: height - radius };
    const mx =
      (start.x + 3 * x1 + 3 * x2 + x) / 8;
    const my =
      (start.y + 3 * y1 + 3 * y2 + y) / 8;
    return Math.hypot(mx, my);
  };
  assert.ok(centre(5) < centre(2));
});

/* ───────────────────────── shadows ───────────────────────── */

test("smooth shadow is empty at zero and six layers above it", () => {
  assert.deepEqual(smoothShadow(0), []);
  for (const elevation of [1, 6, 12, 24]) {
    assert.equal(smoothShadow(elevation).length, 6);
  }
});

test("smooth shadow metrics never shrink as elevation grows", () => {
  let previous = smoothShadow(1);
  for (let elevation = 2; elevation <= 24; elevation += 1) {
    const current = smoothShadow(elevation);
    current.forEach((layer, i) => {
      assert.ok(layer.y >= previous[i].y, "y monotonic");
      assert.ok(layer.blur >= previous[i].blur, "blur monotonic");
      assert.ok(layer.spread <= previous[i].spread, "spread grows negative");
      assert.ok(layer.opacity >= previous[i].opacity, "opacity monotonic");
      assert.ok(layer.opacity <= 1 && layer.opacity > 0);
      assert.ok(Number.isInteger(layer.y) && Number.isInteger(layer.blur));
    });
    previous = current;
  }
});

test("shadow serialisation is valid CSS, including inset layers", () => {
  assert.equal(shadowStackCss([]), "none");
  const layer = {
    x: 0,
    y: 8,
    blur: 20,
    spread: -4,
    color: "#1b1d19",
    opacity: 0.125,
    inset: false,
  };
  assert.equal(shadowCss(layer), "0 8px 20px -4px rgba(27, 29, 25, 0.125)");
  assert.equal(
    shadowCss({ ...layer, inset: true }),
    "inset 0 8px 20px -4px rgba(27, 29, 25, 0.125)",
  );
  assert.equal(shadowCss({ ...layer, opacity: 1 }), "0 8px 20px -4px #1b1d19");
  assert.match(shadowStackCss([layer, layer]), /, 0 8px 20px/);
  assert.equal(scaledShadow(layer, 0.5).blur, 10);
  assert.equal(scaledShadow(layer, 0.5).spread, -2);
});

/* ───────────────────────── colour ───────────────────────── */

test("hex parsing and serialisation round-trip", () => {
  assert.deepEqual(parseHex("#abc"), { r: 170, g: 187, b: 204 });
  assert.deepEqual(parseHex("12AB34"), { r: 18, g: 171, b: 52 });
  assert.equal(parseHex("#12ab3"), null);
  assert.equal(parseHex("red"), null);
  assert.equal(toHex(parseHex("#12ab34")!), "#12ab34");
  assert.equal(normalizeHex(" #ABC "), "#aabbcc");
  assert.equal(normalizeHex("nope"), null);
});

test("colour CSS keeps hex when opaque and rounds alpha sensibly", () => {
  assert.equal(colorCss("#000000"), "#000000");
  assert.equal(colorCss("#000000", 1), "#000000");
  assert.equal(colorCss("#000000", 0.5), "rgba(0, 0, 0, 0.5)");
  assert.equal(colorCss("#ffffff", 0.12345), "rgba(255, 255, 255, 0.123)");
  assert.equal(colorCss("not-a-colour", 0.5), "not-a-colour");
});

test("OKLab mix is perceptually even and hits both ends", () => {
  assert.equal(mixColor("#000000", "#ffffff", 0), "#000000");
  assert.equal(mixColor("#000000", "#ffffff", 1), "#ffffff");
  const middle = parseHex(mixColor("#000000", "#ffffff", 0.5))!;
  assert.ok(middle.r > 90 && middle.r < 110, "OKLab midpoint near sRGB 99");
  assert.ok(Math.abs(rgbToOklab({ r: 255, g: 255, b: 255 }).L - 1) < 0.001);
  assert.ok(Math.abs(rgbToOklab({ r: 0, g: 0, b: 0 }).L) < 0.001);
  assert.equal(mixColor("not-a-colour", "#123456", 0.5), "#123456");
});

/* ───────────────────────── model ───────────────────────── */

test("default spec survives normalisation unchanged", () => {
  const spec = createDefaultSpec();
  assert.deepEqual(normalizeSpec(spec), spec);
  assert.equal(spec.kind, "card");
  assert.equal(spec.width, SIZE_BOUNDS.card.width);
});

test("normalisation clamps every dangerous value", () => {
  const spec = normalizeSpec({
    kind: "card",
    width: 9999,
    height: -20,
    radius: 999,
    squircleN: 12,
    grain: 4,
    glassTintOpacity: 3,
    borderWidth: 40,
    layers: Array.from({ length: 9 }, () => ({
      x: 900,
      y: -900,
      blur: -10,
      spread: 500,
      color: "bogus",
      opacity: 4,
      inset: false,
    })),
  });
  assert.equal(spec.width, SIZE_BOUNDS.card.maxW);
  assert.equal(spec.height, SIZE_BOUNDS.card.minH);
  assert.ok(spec.radius <= Math.min(spec.width, spec.height) / 2);
  assert.equal(spec.squircleN, 5);
  assert.equal(spec.grain, 0.2);
  assert.equal(spec.glassTintOpacity, 0.9);
  assert.equal(spec.borderWidth, 4);
  assert.equal(spec.layers.length, 6);
  assert.deepEqual(spec.layers[0], {
    x: 120,
    y: -120,
    blur: 0,
    spread: 80,
    color: "#1b1d19",
    opacity: 1,
    inset: false,
  });
});

test("normalisation falls back for unknown kinds and allows a flat stack", () => {
  const spec = normalizeSpec({
    kind: "nope" as SurfaceSpec["kind"],
    backdrop: "nope" as SurfaceSpec["backdrop"],
    layers: [],
  });
  assert.equal(spec.kind, "card");
  assert.equal(spec.backdrop, "mesh");
  assert.deepEqual(spec.layers, []);
});

test("kind changes adopt the natural size for that element", () => {
  const avatar = specForKind(createDefaultSpec(), "avatar");
  assert.equal(avatar.width, SIZE_BOUNDS.avatar.width);
  assert.equal(avatar.height, SIZE_BOUNDS.avatar.height);
  assert.equal(avatar.radius, SIZE_BOUNDS.avatar.radius);
  const button = specForKind(avatar, "button");
  assert.equal(button.kind, "button");
  assert.equal(button.width, SIZE_BOUNDS.button.width);
});

test("preset merge keeps subject and size but replaces the finish", () => {
  const base = specForKind(createDefaultSpec(), "button");
  const glass = mergePreset(base, "glass");
  assert.equal(glass.kind, "button");
  assert.equal(glass.width, base.width);
  assert.equal(glass.glass, true);
  assert.equal(glass.background, "#f4f1e7");
  assert.equal(mergePreset(base, "missing"), base);
});

test("every preset yields a valid surface", () => {
  for (const preset of PRESETS) {
    const spec = mergePreset(createDefaultSpec(), preset.id);
    assert.ok(presetById(preset.id));
    assert.ok(spec.layers.length >= 1 && spec.layers.length <= 6, preset.id);
    assert.ok(spec.radius <= Math.min(spec.width, spec.height) / 2);
    assert.equal(normalizeHex(spec.background), spec.background);
    assert.ok(spec.borderWidth >= 0.5 && spec.borderWidth <= 4);
  }
});

test("spec interpolation is exact at both ends and mixes in between", () => {
  const a = normalizeSpec({ width: 300, height: 200, radius: 20, background: "#000000" });
  const b = normalizeSpec({ width: 400, height: 300, radius: 40, background: "#ffffff" });
  assert.equal(lerpSpec(a, b, 0), a);
  assert.equal(lerpSpec(a, b, 1), b);
  const half = lerpSpec(a, b, 0.5);
  assert.equal(half.width, 350);
  assert.equal(half.height, 250);
  assert.equal(half.radius, 30);
  const middle = parseHex(half.background)!;
  assert.ok(middle.r > 90 && middle.r < 110);
});

test("interpolating between different layer counts fades the extras", () => {
  const a = normalizeSpec({
    layers: [
      { x: 0, y: 4, blur: 8, spread: 0, color: "#000000", opacity: 0.2, inset: false },
    ],
  });
  const b = normalizeSpec({
    layers: [
      { x: 0, y: 8, blur: 16, spread: -4, color: "#000000", opacity: 0.4, inset: false },
      { x: 0, y: 16, blur: 32, spread: -8, color: "#000000", opacity: 0.2, inset: false },
      { x: 0, y: 0, blur: 2, spread: 0, color: "#ffffff", opacity: 0.5, inset: true },
    ],
  });
  const half = lerpSpec(a, b, 0.5);
  assert.equal(half.layers.length, 3);
  assert.ok(half.layers[1].opacity > 0 && half.layers[1].opacity < 0.2);
  assert.ok(half.layers[2].opacity > 0 && half.layers[2].opacity < 0.5);
});

/* ───────────────────────── serialisers ───────────────────────── */

function declarationKeys(css: string): string[] {
  return css
    .split("\n")
    .filter((line) => /^ {2}[a-z-]+:/.test(line))
    .map((line) => line.trim().split(":")[0]);
}

function rules(css: string): { selector: string; body: string }[] {
  const out: { selector: string; body: string }[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const re = /([^{}]+)\{([\s\S]*?)\}/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(clean))) {
    out.push({ selector: match[1].trim(), body: match[2] });
  }
  return out;
}

test("CSS export carries the surface anatomy and is balanced", () => {
  const spec = createDefaultSpec();
  const css = surfaceCss(spec);
  assert.match(css, /^\/\* Surface Lab/);
  assert.match(css, /\.surface \{/);
  assert.match(css, /width: 420px;/);
  assert.match(css, /height: 268px;/);
  assert.match(css, /border-radius: 34px;/);
  assert.match(css, /box-shadow:/);
  assert.match(css, /\.surface::before/);
  assert.match(css, /clip-path: path\("M/);
  assert.equal((css.match(/\{/g) ?? []).length, (css.match(/\}/g) ?? []).length);
  assert.equal((css.match(/\(/g) ?? []).length, (css.match(/\)/g) ?? []).length);
  assert.ok(!/NaN|undefined|Infinity/.test(css));
  for (const rule of rules(css)) {
    const body = rule.body.trim();
    assert.ok(body.endsWith(";"), `rule ${rule.selector} ends with ;`);
    const keys = declarationKeys(rule.body);
    assert.ok(keys.length > 0, `rule ${rule.selector} has declarations`);
    for (const key of keys) assert.match(key, /^[a-z-]+$/);
  }
});

test("CSS export includes grain and glass only when they are on", () => {
  const base = createDefaultSpec();
  const quiet = surfaceCss(normalizeSpec({ ...base, grain: 0, glass: false }));
  assert.ok(!quiet.includes("::after"));
  assert.ok(!quiet.includes("backdrop-filter"));

  const rich = surfaceCss(normalizeSpec({ ...base, glass: true, grain: 0.08 }));
  assert.ok(rich.includes(".surface::after"));
  assert.ok(rich.includes(NOISE_URI));
  assert.match(rich, /backdrop-filter: blur\(24px\) saturate\(160%\);/);
  assert.match(rich, /-webkit-backdrop-filter: blur\(24px\)/);
});

test("inset shadows ride on the clipped layer, outer shadows on the box", () => {
  const spec = normalizeSpec({
    layers: [
      { x: 0, y: 12, blur: 30, spread: -6, color: "#000000", opacity: 0.2, inset: false },
      { x: 0, y: 2, blur: 4, spread: 0, color: "#000000", opacity: 0.3, inset: true },
    ],
  });
  const css = surfaceCss(spec);
  const host = rules(css).find((rule) => rule.selector === ".surface")!;
  const before = rules(css).find((rule) => rule.selector === ".surface::before")!;
  assert.match(host.body, /0 12px 30px -6px/);
  assert.ok(!host.body.includes("inset"));
  assert.match(before.body, /inset 0 2px 4px 0/);
});

test("rounded corners drop the clip-path but keep the radius", () => {
  const spec = normalizeSpec({ squircle: false });
  const css = surfaceCss(spec);
  assert.ok(!css.includes("clip-path: path("));
  assert.match(css, /border-radius: 34px;/);
  assert.match(clipPath(spec), /^M/);
});

test("the scoped live rule skips the content selector and renames the class", () => {
  const spec = createDefaultSpec();
  const live = surfaceCss(spec, ".sl-stage .sl-live", false);
  assert.ok(live.includes(".sl-stage .sl-live::before"));
  assert.ok(!live.includes("> *"));
  assert.ok(!live.includes(".surface"));
});

test("the exported path is closed and matches the current size", () => {
  const spec = createDefaultSpec();
  const d = clipPath(spec);
  assert.match(d, /^M/);
  assert.match(d, /Z$/);
  for (const point of pathPoints(d)) {
    assert.ok(point.x >= 0 && point.x <= spec.width);
    assert.ok(point.y >= 0 && point.y <= spec.height);
  }
  const css = surfaceCss(spec);
  const match = css.match(/clip-path: path\("([^"]+)"\)/);
  assert.ok(match);
  assert.equal(match[1], d);
});

test("the Tailwind string has balanced classes and mirrors the path", () => {
  const spec = createDefaultSpec();
  const tailwind = tailwindCss(spec);
  const classNameLine = tailwind.split("\n")[0];
  const className = classNameLine.match(/className="([^"]+)"/)![1];
  const classes = className.split(" ");
  assert.ok(classes.length > 10);
  for (const token of classes) {
    assert.equal(
      (token.match(/\[/g) ?? []).length,
      (token.match(/\]/g) ?? []).length,
      `balanced: ${token}`,
    );
    assert.ok(!/NaN|undefined/.test(token));
  }
  assert.match(className, /w-\[420px\]/);
  assert.match(className, /h-\[268px\]/);
  assert.match(className, /rounded-\[34px\]/);
  assert.match(className, /shadow-\[/);
  const path = className.match(/clip-path:path\('([^']+)'\)/);
  assert.ok(path);
  assert.equal(path[1].replace(/_/g, " "), clipPath(spec));
  assert.ok(!/NaN|undefined/.test(tailwind));
});

test("the SVG export contains a usable, closed path", () => {
  const spec = createDefaultSpec();
  const svg = squircleSvg(spec);
  assert.match(svg, /^<svg /);
  assert.match(svg, /<\/svg>$/);
  assert.match(svg, /viewBox="0 0 420 268"/);
  const match = svg.match(/<path d="([^"]+)"/);
  assert.ok(match);
  assert.match(match[1], /^M/);
  assert.match(match[1], /Z$/);
});

test("the border ring is a self-contained SVG with the ring weight baked in", () => {
  const spec = normalizeSpec({ borderWidth: 2, borderOpacity: 0.8 });
  const uri = borderRingUri(spec);
  assert.match(uri, /^data:image\/svg\+xml,/);
  const svg = decodeURIComponent(uri.slice("data:image/svg+xml,".length));
  assert.match(svg, /linearGradient/);
  assert.match(svg, /stroke-width="2"/);
  assert.match(svg, /opacity="0.8"/);
  assert.match(svg, /stroke="url\(#g\)"/);
  assert.ok(!uri.includes("<"), "encoded");
});

test("noise is a tileable feTurbulence data URI", () => {
  assert.match(NOISE_URI, /^data:image\/svg\+xml,/);
  assert.ok(NOISE_URI.includes("feTurbulence"));
  assert.ok(!NOISE_URI.includes("<"));
});
