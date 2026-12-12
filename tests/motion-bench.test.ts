import test from "node:test";
import assert from "node:assert/strict";

import {
  BENCHES,
  DEFAULT_SETTINGS,
  LIMITS,
  makeSettings,
} from "../components/lab-tools/motion-bench/model.ts";
import {
  springFromPerceptual,
  springToPerceptual,
  solveSpring,
} from "../components/lab-tools/motion-bench/spring.ts";
import {
  bezierCss,
  clampBezier,
  cubicBezier,
  fitCubicBezier,
} from "../components/lab-tools/motion-bench/bezier.ts";
import {
  formatDecimal,
  linearEasingAt,
  parseLinearEasing,
} from "../components/lab-tools/motion-bench/linear.ts";
import {
  buildCurve,
  fmtMs,
  overshootLabel,
  springResponseOf,
} from "../components/lab-tools/motion-bench/curve.ts";
import { PRESETS, matchingPreset } from "../components/lab-tools/motion-bench/presets.ts";
import {
  decodeShare,
  encodeShare,
  type ShareState,
} from "../components/lab-tools/motion-bench/share.ts";
import {
  exportTabs,
  fallbackBezier,
  matchGsapEase,
} from "../components/lab-tools/motion-bench/codegen.ts";

function near(actual: number, expected: number, epsilon = 1e-3, label = "") {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label || "value"}: ${actual} vs ${expected} (±${epsilon})`,
  );
}

/** Extract every `linear(...)` call, including nested-in-@supports ones. */
function linearCalls(text: string): string[] {
  const out: string[] = [];
  let cursor = 0;
  while (true) {
    const start = text.indexOf("linear(", cursor);
    if (start === -1) break;
    let depth = 0;
    let i = start + "linear".length;
    for (; i < text.length; i++) {
      if (text[i] === "(") depth++;
      else if (text[i] === ")") {
        depth--;
        if (depth === 0) {
          i++;
          break;
        }
      }
    }
    out.push(text.slice(start, i));
    cursor = i;
  }
  return out;
}

function assertValidLinear(text: string, label: string) {
  const calls = linearCalls(text);
  assert.ok(calls.length > 0, `${label}: expected a linear() easing`);
  for (const call of calls) {
    const stops = parseLinearEasing(call);
    assert.equal(stops[0].value, 0, `${label}: starts at 0`);
    assert.equal(stops.at(-1)!.value, 1, `${label}: ends at 1`);
    assert.equal(stops[0].percent, 0, `${label}: first stop at 0%`);
    near(stops.at(-1)!.percent, 100, 1e-9, `${label}: last stop at 100%`);
    for (let i = 1; i < stops.length; i++) {
      assert.ok(
        stops[i].percent >= stops[i - 1].percent,
        `${label}: stop percentages increase`,
      );
    }
    for (const stop of stops) assert.ok(Number.isFinite(stop.value));
  }
}

test("spring solver: analytic overshoot, settle time and damping regimes", () => {
  const under = solveSpring({ stiffness: 100, damping: 10, mass: 1, velocity: 0 });
  assert.equal(under.regime, "under");
  near(under.zeta, 0.5, 1e-9, "zeta");
  near(under.valueAt(0), 0, 1e-9, "start");
  const analyticOvershoot = Math.exp(
    (-under.zeta * Math.PI) / Math.sqrt(1 - under.zeta ** 2),
  );
  near(under.overshoot, analyticOvershoot, 0.006, "overshoot");
  assert.ok(under.durationMs > 1200 && under.durationMs < 1700, `settle ${under.durationMs}`);
  near(under.valueAt(under.durationMs + 400), 1, 0.002, "settled");

  const critical = solveSpring({ stiffness: 100, damping: 20, mass: 1, velocity: 0 });
  assert.equal(critical.regime, "critical");
  assert.ok(critical.overshoot < 0.001, "critical spring does not overshoot");
  const over = solveSpring({ stiffness: 100, damping: 40, mass: 1, velocity: 0 });
  assert.equal(over.regime, "over");
  assert.ok(over.overshoot < 0.001, "overdamped spring does not overshoot");
  assert.ok(over.durationMs > critical.durationMs, "overdamping is slower");
});

test("spring solver: release velocity changes the response", () => {
  const rest = solveSpring({ stiffness: 180, damping: 12, mass: 1, velocity: 0 });
  const thrown = solveSpring({ stiffness: 180, damping: 12, mass: 1, velocity: 6 });
  assert.ok(thrown.valueAt(16) > rest.valueAt(16), "initial velocity moves early");
  assert.ok(thrown.overshoot > rest.overshoot, "velocity adds overshoot");
  assert.ok(thrown.max > 1.2);
  near(thrown.valueAt(0), 0, 1e-9);
});

test("perceptual response/bounce maps to a damped spring", () => {
  const critical = springFromPerceptual(0.5, 0);
  const model = solveSpring(critical);
  near(model.zeta, 1, 0.002, "bounce 0 is critical");
  const bouncy = springFromPerceptual(0.5, 0.5);
  near(solveSpring(bouncy).zeta, 0.5, 0.002, "bounce .5 is zeta .5");
  assert.ok(bouncy.damping < critical.damping);
  const round = springToPerceptual(critical);
  near(round.response, 0.5, 0.01, "response roundtrip");
  near(round.dampingFraction, 1, 0.002, "damping fraction roundtrip");
});

test("cubic bezier solver: endpoints, symmetry and monotonic x", () => {
  const linear = cubicBezier({ x1: 0.25, y1: 0.25, x2: 0.75, y2: 0.75 });
  near(linear.y(0), 0, 1e-9);
  near(linear.y(1), 1, 1e-9);
  near(linear.y(0.25), 0.25, 1e-4);
  near(linear.y(0.75), 0.75, 1e-4);
  near(linear.slope(0.5), 1, 1e-3);

  const easeInOut = cubicBezier({ x1: 0.42, y1: 0, x2: 0.58, y2: 1 });
  near(easeInOut.y(0.5), 0.5, 1e-4);
  assert.ok(easeInOut.y(0.25) < 0.25, "ease-in-out starts slow");
  assert.ok(easeInOut.y(0.75) > 0.75, "ease-in-out ends fast");

  const overshoot = cubicBezier({ x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 });
  assert.ok(overshoot.y(0.6) > 1, "control points can pass the target");
  let previous = -1;
  for (let i = 0; i <= 100; i++) {
    const value = easeInOut.y(i / 100);
    assert.ok(value >= previous - 1e-9, "monotonic progress");
    previous = value;
  }
});

test("cubic bezier constraints are clamped and round-trip to CSS", () => {
  const clamped = clampBezier({ x1: -2, y1: 4, x2: 3, y2: -4 });
  assert.ok(clamped.x1 >= 0 && clamped.x1 <= 1);
  assert.ok(clamped.x2 >= 0 && clamped.x2 <= 1);
  assert.ok(clamped.y1 <= LIMITS.y.max && clamped.y2 >= LIMITS.y.min);
  const css = bezierCss(clamped);
  assert.match(css, /^cubic-bezier\(/);
  const nums = css.slice(13, -1).split(",").map(Number);
  assert.equal(nums.length, 4);
  assert.ok(nums[0] >= 0 && nums[0] <= 1);
  assert.ok(nums[2] >= 0 && nums[2] <= 1);
  assert.ok(nums.every(Number.isFinite));
});

test("bezier fit reproduces a curve closely", () => {
  const fit = fitCubicBezier((x) => x * x, 40);
  assert.ok(fit.rms < 0.01, `linear fit RMS ${fit.rms}`);
  assert.ok(fit.bezier.x1 >= 0 && fit.bezier.x1 <= 1);
  assert.ok(fit.bezier.x2 >= 0 && fit.bezier.x2 <= 1);
  const smooth = fitCubicBezier((x) => cubicBezier({ x1: 0.22, y1: 1, x2: 0.36, y2: 1 }).y(x));
  assert.ok(smooth.rms < 0.02, `smooth fit RMS ${smooth.rms}`);
});

test("linear() generator: exact endpoints, monotonic inputs, parsed back", () => {
  const ease = linearEasingAt((x) => x * x, 32);
  const stops = parseLinearEasing(ease);
  assert.equal(stops.length, 32);
  assert.equal(stops[0].value, 0);
  assert.equal(stops[0].percent, 0);
  assert.equal(stops.at(-1)!.value, 1);
  near(stops.at(-1)!.percent, 100, 1e-9);
  for (let i = 1; i < stops.length; i++) {
    assert.ok(stops[i].percent > stops[i - 1].percent);
    assert.ok(stops[i].value >= stops[i - 1].value);
  }
  assert.equal(formatDecimal(-0, 4), "0");
  assert.throws(() => parseLinearEasing("ease-out"));
  assert.throws(() => parseLinearEasing("linear(0, 1"));
  assert.throws(() => parseLinearEasing("linear(0 10%, 1 5%)"));
});

test("spring linear() sampling can overshoot but starts at 0 and ends at 1", () => {
  const curve = buildCurve(makeSettings({ mode: "spring", spring: { stiffness: 170, damping: 9, mass: 1, velocity: 0 } }));
  const ease = linearEasingAt(curve.normalized, 64);
  const stops = parseLinearEasing(ease);
  assert.equal(stops[0].value, 0);
  assert.equal(stops.at(-1)!.value, 1);
  assert.ok(stops.some((s) => s.value > 1), "keeps the overshoot");
  for (let i = 1; i < stops.length; i++) {
    assert.ok(stops[i].percent > stops[i - 1].percent);
  }
});

test("curve model times the move and reports real metrics", () => {
  const bezier = buildCurve(DEFAULT_SETTINGS);
  assert.equal(bezier.mode, "bezier");
  assert.equal(bezier.durationMs, 600);
  assert.equal(bezier.valueAt(0), 0);
  assert.equal(bezier.valueAt(600), 1);
  assert.ok(bezier.valueAt(300) > 0.5, "smooth curve is ahead at the midpoint");
  near(bezier.overshoot, 0, 0.004);
  assert.equal(bezier.peakMs, 600);

  const bouncy = buildCurve(makeSettings({ mode: "spring", spring: { stiffness: 260, damping: 17, mass: 1, velocity: 0 } }));
  assert.ok(bouncy.spring, "spring model is exposed");
  assert.ok(bouncy.overshoot > 0.1);
  assert.ok(bouncy.overshoot < 0.2);
  assert.ok(bouncy.durationMs > 200);
  assert.ok(bouncy.peakMs > 0 && bouncy.peakMs < bouncy.durationMs);

  const perceptual = buildCurve(makeSettings({ mode: "perceptual", perceptual: { response: 0.5, bounce: 0.2 } }));
  assert.equal(perceptual.mode, "perceptual");
  assert.ok(perceptual.durationMs > 200 && perceptual.durationMs < 1200);
  assert.ok(Math.abs(springResponseOf(perceptual).dampingFraction - 0.8) < 0.02);

  assert.equal(fmtMs(600), "600ms");
  assert.equal(fmtMs(1500), "1.50s");
  assert.equal(overshootLabel(0), "none");
  assert.equal(overshootLabel(0.134), "+13.4%");
});

test("presets are legal, unique and buildable", () => {
  const ids = new Set<string>();
  for (const preset of PRESETS) {
    assert.ok(!ids.has(preset.id), `duplicate preset ${preset.id}`);
    ids.add(preset.id);
    const curve = buildCurve(preset.settings);
    assert.ok(Number.isFinite(curve.durationMs) && curve.durationMs > 0);
    assert.ok(Number.isFinite(curve.overshoot));
    assert.ok(preset.settings.bezier.x1 >= 0 && preset.settings.bezier.x1 <= 1);
    assert.ok(preset.settings.bezier.x2 >= 0 && preset.settings.bezier.x2 <= 1);
    assert.ok(preset.settings.spring.stiffness >= LIMITS.stiffness.min);
    assert.ok(preset.settings.spring.damping >= LIMITS.damping.min);
  }
  assert.equal(matchingPreset(DEFAULT_SETTINGS)?.id, "smooth");
});

test("share hash round-trips every mode and clamps hostile input", () => {
  const cases: ShareState[] = [
    {
      settings: DEFAULT_SETTINGS,
      bench: BENCHES[0].id,
    },
    {
      settings: makeSettings({ mode: "spring", spring: { stiffness: 340, damping: 21, mass: 2.4, velocity: -3 } }),
      bench: "modal",
    },
    {
      settings: makeSettings({ mode: "perceptual", perceptual: { response: 0.84, bounce: 0.42 } }),
      bench: "reorder",
    },
  ];
  for (const state of cases) {
    const hash = encodeShare(state);
    assert.match(hash, /^#mb=1&/);
    const back = decodeShare(hash);
    assert.ok(back, "hash decodes");
    assert.deepEqual(back.settings, state.settings);
    assert.equal(back.bench, state.bench);
    assert.deepEqual(decodeShare(hash.slice(1)), back);
  }

  assert.equal(decodeShare(""), null);
  assert.equal(decodeShare("#mb=2&m=bezier"), null);
  assert.equal(decodeShare("#mb=1&m=unknown"), null);
  assert.equal(decodeShare("#mb=1&m=spring&k=oops"), null);
  assert.equal(decodeShare("#mb=1&m=bezier&x1="), null);

  const clamped = decodeShare("#mb=1&m=bezier&x1=99&y1=-99&d=99999&b=nope");
  assert.ok(clamped);
  assert.equal(clamped.settings.bezier.x1, 1);
  assert.equal(clamped.settings.bezier.y1, LIMITS.y.min);
  assert.equal(clamped.settings.durationMs, LIMITS.duration.max);
  assert.equal(clamped.bench, BENCHES[0].id);
  assert.equal(BENCHES[0].id, "moves", "the overview of real moves is the default bench");
  assert.equal(decodeShare("#mb=1&m=bezier&b=sheet")?.bench, "sheet");
});

test("every export is populated, finite and structurally valid", () => {
  const curves = [
    buildCurve(DEFAULT_SETTINGS),
    buildCurve(makeSettings({ mode: "spring", spring: { stiffness: 260, damping: 17, mass: 1, velocity: 0 } })),
    buildCurve(makeSettings({ mode: "perceptual", perceptual: { response: 0.6, bounce: 0.35 } })),
  ];
  for (const curve of curves) {
    const tabs = exportTabs(curve, 48);
    assert.deepEqual(
      tabs.map((t) => t.id),
      ["css", "keyframes", "motion", "gsap", "swift", "waapi"],
    );
    for (const tab of tabs) {
      assert.ok(tab.code.length > 20, `${curve.mode}/${tab.id}: empty`);
      assert.ok(!/NaN|undefined|Infinity/.test(tab.code), `${curve.mode}/${tab.id}: bad number`);
      for (const call of linearCalls(tab.code)) {
        const stops = parseLinearEasing(call);
        assert.equal(stops[0].value, 0);
        assert.equal(stops.at(-1)!.value, 1);
      }
      for (const match of tab.code.matchAll(/cubic-bezier\(([^)]+)\)/g)) {
        const nums = match[1].split(",").map(Number);
        assert.equal(nums.length, 4);
        assert.ok(nums[0] >= 0 && nums[0] <= 1, `${tab.id}: x1 inside [0,1]`);
        assert.ok(nums[2] >= 0 && nums[2] <= 1, `${tab.id}: x2 inside [0,1]`);
        assert.ok(nums.every(Number.isFinite));
      }
    }
  }
});

test("individual export tabs carry the right shape", () => {
  const bezier = buildCurve(DEFAULT_SETTINGS);
  const spring = buildCurve(makeSettings({ mode: "spring", spring: { stiffness: 260, damping: 17, mass: 1, velocity: 0 } }));
  const [css] = exportTabs(bezier, 48);
  assert.match(css.code, /@supports \(transition-timing-function: linear\(0, 1\)\)/);
  assert.match(css.code, /--mb-duration: 600ms/);
  assertValidLinear(css.code, "css");

  const tabs = Object.fromEntries(exportTabs(spring, 48).map((t) => [t.id, t.code]));
  assert.match(tabs.keyframes, /@keyframes mb-enter/);
  assert.match(tabs.keyframes, /prefers-reduced-motion/);
  assertValidLinear(tabs.keyframes, "keyframes");
  assert.match(tabs.motion, /type: "spring"/);
  assert.match(tabs.motion, /stiffness: 260/);
  assert.match(tabs.gsap, /ease: "/);
  assert.match(tabs.gsap, /duration: 0\./);
  assert.match(tabs.swift, /\.spring\(response:/);
  assert.match(tabs.waapi, /\.animate\(/);
  assert.match(tabs.waapi, /easing: EASE/);
  assertValidLinear(tabs.waapi, "waapi");

  const swiftBezier = exportTabs(bezier, 48).find((t) => t.id === "swift")!.code;
  assert.match(swiftBezier, /\.timingCurve\(/);
  const motionBezier = exportTabs(bezier, 48).find((t) => t.id === "motion")!.code;
  assert.match(motionBezier, /ease: \[/);
});

test("GSAP matching and fitted fallbacks stay in range", () => {
  const linear = buildCurve(
    makeSettings({ mode: "bezier", durationMs: 500, bezier: { x1: 0, y1: 0, x2: 1, y2: 1 } }),
  );
  assert.equal(matchGsapEase(linear).name, "none");
  for (const preset of PRESETS) {
    const curve = buildCurve(preset.settings);
    const fit = fallbackBezier(curve);
    assert.ok(fit.bezier.x1 >= 0 && fit.bezier.x1 <= 1, `${preset.id}: fit x1`);
    assert.ok(fit.bezier.x2 >= 0 && fit.bezier.x2 <= 1, `${preset.id}: fit x2`);
    assert.ok(fit.rms < 0.12, `${preset.id}: fit RMS ${fit.rms}`);
    assert.ok(Number.isFinite(fit.rms));
  }
});

test("exports stay valid for every preset", () => {
  for (const preset of PRESETS) {
    const curve = buildCurve(preset.settings);
    for (const tab of exportTabs(curve, 48)) {
      assert.ok(
        !/NaN|undefined|Infinity/.test(tab.code),
        `${preset.id}/${tab.id}: bad number`,
      );
      for (const call of linearCalls(tab.code)) {
        const stops = parseLinearEasing(call);
        assert.equal(stops[0].value, 0, `${preset.id}/${tab.id}: start`);
        assert.equal(stops.at(-1)!.value, 1, `${preset.id}/${tab.id}: end`);
      }
      for (const match of tab.code.matchAll(/cubic-bezier\(([^)]+)\)/g)) {
        const nums = match[1].split(",").map(Number);
        assert.ok(nums[0] >= 0 && nums[0] <= 1, `${preset.id}/${tab.id}: x1`);
        assert.ok(nums[2] >= 0 && nums[2] <= 1, `${preset.id}/${tab.id}: x2`);
      }
    }
  }
});

test("normalization rejects bad numbers and keeps defaults", () => {
  const bad = makeSettings({
    durationMs: Number.NaN,
    bezier: { x1: Number.POSITIVE_INFINITY, y1: 99 },
    spring: { stiffness: -4, velocity: Number.NaN },
    perceptual: { response: 99, bounce: -1 },
  });
  assert.equal(bad.durationMs, DEFAULT_SETTINGS.durationMs);
  assert.equal(bad.bezier.x1, DEFAULT_SETTINGS.bezier.x1);
  assert.equal(bad.bezier.y1, LIMITS.y.max);
  assert.equal(bad.spring.stiffness, LIMITS.stiffness.min);
  assert.equal(bad.spring.velocity, DEFAULT_SETTINGS.spring.velocity);
  assert.equal(bad.perceptual.response, LIMITS.response.max);
  assert.equal(bad.perceptual.bounce, 0);
});
