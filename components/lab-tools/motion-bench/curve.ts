/**
 * One curve object for all three modes, so the editor, graph, benches and code
 * exports share exactly the same timing.
 */
import { cubicBezier } from "./bezier.ts";
import { springFromPerceptual, solveSpring, type SpringModel } from "./spring.ts";
import {
  LIMITS,
  clamp,
  normalizeSettings,
  round,
  type CurveMode,
  type CurveSettings,
  type SpringParams,
} from "./model.ts";

export type MotionCurve = {
  settings: CurveSettings;
  mode: CurveMode;
  /** Wall-clock length of the move in ms. For springs this is the settle time. */
  durationMs: number;
  /** Peak above 1 as a fraction. */
  overshoot: number;
  max: number;
  min: number;
  peakMs: number;
  spring?: SpringModel;
  /** True when the curve was generated from response + bounce. */
  perceptual: boolean;
  /** 0..1 progress at a wall-clock time in ms. */
  valueAt: (ms: number) => number;
  /** Value units per second, used for the velocity trace. */
  velocityAt: (ms: number) => number;
  /** 0..1 progress at normalized time. */
  normalized: (x: number) => number;
};

function metricsOf(progress: (x: number) => number) {
  let max = 0;
  let min = 0;
  let peakX = 0;
  const n = 360;
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    const v = progress(x);
    if (v > max) {
      max = v;
      peakX = x;
    }
    if (v < min) min = v;
  }
  return { max, min, peakX };
}

export function buildCurve(input: CurveSettings): MotionCurve {
  const settings = normalizeSettings(input);

  if (settings.mode === "bezier") {
    const durationMs = clamp(
      Math.round(settings.durationMs),
      LIMITS.duration.min,
      LIMITS.duration.max,
    );
    const sol = cubicBezier(settings.bezier);
    const { max, min, peakX } = metricsOf(sol.y);
    return {
      settings,
      mode: settings.mode,
      durationMs,
      overshoot: Math.max(0, max - 1),
      max,
      min,
      peakMs: round(peakX * durationMs, 0),
      perceptual: false,
      valueAt: (ms) => sol.y(clamp(ms / durationMs, 0, 1)),
      velocityAt: (ms) =>
        ms < 0 || ms > durationMs ? 0 : sol.slope(clamp(ms / durationMs, 0, 1)) / (durationMs / 1000),
      normalized: sol.y,
    };
  }

  const perceptual = settings.mode === "perceptual";
  const springParams: SpringParams = perceptual
    ? springFromPerceptual(settings.perceptual.response, settings.perceptual.bounce)
    : settings.spring;
  const model = solveSpring(springParams);
  return {
    settings,
    mode: settings.mode,
    durationMs: model.durationMs,
    overshoot: model.overshoot,
    max: model.max,
    min: model.min,
    peakMs: round(model.peakMs, 0),
    spring: model,
    perceptual,
    valueAt: (ms) => model.valueAt(ms),
    velocityAt: (ms) => model.velocityAt(ms),
    normalized: (x) => model.valueAt(clamp(x, 0, 1) * model.durationMs),
  };
}

export function fmtMs(ms: number): string {
  if (!Number.isFinite(ms)) return "0ms";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function fmtSeconds(ms: number, digits = 2): string {
  return (ms / 1000).toFixed(digits);
}

export function overshootLabel(overshoot: number): string {
  if (overshoot < 0.0005) return "none";
  return `+${(overshoot * 100).toFixed(1)}%`;
}

export function frameCount(durationMs: number): number {
  return Math.max(1, Math.round(durationMs / (1000 / 60)));
}

export function curveTitle(mode: CurveMode): string {
  return mode === "bezier" ? "Cubic-bezier" : mode === "spring" ? "Spring" : "Perceptual";
}

export function springResponseOf(curve: MotionCurve): {
  response: number;
  dampingFraction: number;
} {
  if (curve.mode === "perceptual") {
    return {
      response: curve.settings.perceptual.response,
      dampingFraction: round(1 - curve.settings.perceptual.bounce, 3),
    };
  }
  if (curve.spring) {
    return {
      response: round((2 * Math.PI) / curve.spring.omega, 3),
      dampingFraction: round(curve.spring.zeta, 3),
    };
  }
  return { response: 0.5, dampingFraction: 1 };
}
