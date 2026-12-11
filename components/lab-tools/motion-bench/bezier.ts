/**
 * Cubic-bezier timing curves in the CSS sense: control point x stays inside
 * [0, 1], y may leave the box for overshoot and anticipation. The solver is a
 * Newton pass with a bisection fallback, so it stays correct for flat segments.
 */
import { LIMITS, clamp, round, type Bezier } from "./model.ts";

export type BezierSolution = {
  y: (x: number) => number;
  /** dy/dx at a given x. */
  slope: (x: number) => number;
};

export function clampBezier(b: Bezier): Bezier {
  return {
    x1: round(clamp(b.x1, LIMITS.x.min, LIMITS.x.max), 3),
    y1: round(clamp(b.y1, LIMITS.y.min, LIMITS.y.max), 3),
    x2: round(clamp(b.x2, LIMITS.x.min, LIMITS.x.max), 3),
    y2: round(clamp(b.y2, LIMITS.y.min, LIMITS.y.max), 3),
  };
}

function coefficients(a1: number, a2: number) {
  const c = 3 * a1;
  const b = 3 * (a2 - a1) - c;
  const a = 1 - c - b;
  return { a, b, c };
}

function curveAt(a: number, b: number, c: number, t: number) {
  return ((a * t + b) * t + c) * t;
}

function slopeAt(a: number, b: number, c: number, t: number) {
  return (3 * a * t + 2 * b) * t + c;
}

export function cubicBezier(input: Bezier): BezierSolution {
  const b = clampBezier(input);
  const cx = coefficients(b.x1, b.x2);
  const cy = coefficients(b.y1, b.y2);

  const xAt = (t: number) => curveAt(cx.a, cx.b, cx.c, t);
  const yAt = (t: number) => curveAt(cy.a, cy.b, cy.c, t);
  const dxAt = (t: number) => slopeAt(cx.a, cx.b, cx.c, t);
  const dyAt = (t: number) => slopeAt(cy.a, cy.b, cy.c, t);

  const solveT = (x: number) => {
    const target = clamp(x, 0, 1);
    if (target <= 0) return 0;
    if (target >= 1) return 1;
    let t = target;
    for (let i = 0; i < 8; i++) {
      const error = xAt(t) - target;
      if (Math.abs(error) < 1e-7) return t;
      const dx = dxAt(t);
      if (Math.abs(dx) < 1e-7) break;
      const next = t - error / dx;
      if (!(next > 0 && next < 1)) break;
      t = next;
    }
    // Bisection fallback: xAt is monotonic for x1, x2 in [0, 1].
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 32; i++) {
      const mid = (lo + hi) / 2;
      if (xAt(mid) < target) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };

  return {
    y: (x: number) => {
      const target = clamp(x, 0, 1);
      if (target <= 0) return 0;
      if (target >= 1) return 1;
      return yAt(solveT(target));
    },
    slope: (x: number) => {
      const target = clamp(x, 0, 1);
      if (target <= 0 || target >= 1) return 0;
      const t = solveT(target);
      const dx = dxAt(t);
      return Math.abs(dx) < 1e-7 ? 0 : dyAt(t) / dx;
    },
  };
}

export function bezierCss(b: Bezier, digits = 3): string {
  const n = (v: number) => {
    const s = v.toFixed(digits).replace(/\.?0+$/, "");
    return s === "-0" ? "0" : s;
  };
  return `cubic-bezier(${n(b.x1)}, ${n(b.y1)}, ${n(b.x2)}, ${n(b.y2)})`;
}

export type BezierFit = { bezier: Bezier; rms: number };

/**
 * Least-squares-ish fit of an arbitrary progress function to a CSS cubic
 * bezier, used as the non-`linear()` fallback for spring curves. Coordinate
 * descent over four parameters; deterministic and closed over no globals.
 */
export function fitCubicBezier(
  progress: (x: number) => number,
  samples = 48,
): BezierFit {
  const xs = Array.from({ length: samples }, (_, i) => (i + 0.5) / samples);
  const target = xs.map(progress);
  let best: Bezier = {
    x1: 1 / 3,
    y1: clamp(progress(1 / 3), LIMITS.y.min, LIMITS.y.max),
    x2: 2 / 3,
    y2: clamp(progress(2 / 3), LIMITS.y.min, LIMITS.y.max),
  };
  const errorOf = (b: Bezier) => {
    const sol = cubicBezier(b);
    let sum = 0;
    for (let i = 0; i < xs.length; i++) {
      const d = sol.y(xs[i]) - target[i];
      sum += d * d;
    }
    return sum;
  };
  let bestErr = errorOf(best);
  const step = [0.3, 0.15, 0.08, 0.04, 0.02, 0.01, 0.005, 0.0025];
  const keys: (keyof Bezier)[] = ["x1", "y1", "x2", "y2"];
  for (const s of step) {
    let improved = true;
    let guard = 0;
    while (improved && guard++ < 12) {
      improved = false;
      for (const key of keys) {
        for (const dir of [-1, 1]) {
          const next = { ...best, [key]: best[key] + s * dir } as Bezier;
          const clamped = clampBezier(next);
          const err = errorOf(clamped);
          if (err < bestErr - 1e-12) {
            best = clamped;
            bestErr = err;
            improved = true;
          }
        }
      }
    }
  }
  return { bezier: best, rms: Math.sqrt(bestErr / xs.length) };
}
