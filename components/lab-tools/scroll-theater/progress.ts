/**
 * Scroll Theater — progress maths. Pure functions only: the live stage and both
 * exports use the same curves, ranges and spring behaviour.
 */

import type { EasingId } from "./model.ts";

export type SceneRange = { start: number; end: number; duration: number };

export const EASE_CURVES: Record<EasingId, readonly [number, number, number, number] | null> = {
  smooth: [0.42, 0, 0.58, 1],
  snappy: [0.16, 1, 0.3, 1],
  gentle: [0.65, 0, 0.35, 1],
  linear: null,
};

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Ranges in viewport-height units, in story order. */
export function sceneRanges(durations: number[]): SceneRange[] {
  let cursor = 0;
  return durations.map((raw) => {
    const duration = Math.max(0.01, Number.isFinite(raw) ? raw : 1);
    const range = { start: cursor, end: cursor + duration, duration };
    cursor += duration;
    return range;
  });
}

export function totalDuration(durations: number[]): number {
  return durations.reduce(
    (sum, raw) => sum + Math.max(0.01, Number.isFinite(raw) ? raw : 1),
    0,
  );
}

/** Scroll position in viewport units. */
export function scrollUnits(scrollTop: number, viewportHeight: number): number {
  const height = viewportHeight > 0 ? viewportHeight : 1;
  return Math.max(0, scrollTop) / height;
}

/**
 * Progress for a scene, 0..1. The track carries one extra viewport at the end,
 * so even the final scene reaches 1 exactly at the bottom of the scroll.
 */
export function sceneProgress(
  range: SceneRange,
  scrollTop: number,
  viewportHeight: number,
): number {
  const units = scrollUnits(scrollTop, viewportHeight);
  return clamp01((units - range.start) / range.duration);
}

export function globalProgress(
  scrollTop: number,
  scrollHeight: number,
  viewportHeight: number,
): number {
  const max = Math.max(1, scrollHeight - viewportHeight);
  return clamp01(scrollTop / max);
}

/** Index of the scene whose range contains the current scroll position. */
export function activeSceneIndex(
  ranges: SceneRange[],
  scrollTop: number,
  viewportHeight: number,
): number {
  const units = scrollUnits(scrollTop, viewportHeight);
  let active = 0;
  ranges.forEach((range, index) => {
    if (units >= range.start) active = index;
  });
  return active;
}

function bezierAxis(a1: number, a2: number, x: number): number {
  const c = 3 * a1;
  const b = 3 * (a2 - a1) - c;
  const a = 1 - c - b;
  return ((a * x + b) * x + c) * x;
}

function bezierAxisSlope(a1: number, a2: number, x: number): number {
  const c = 3 * a1;
  const b = 3 * (a2 - a1) - c;
  const a = 1 - c - b;
  return (3 * a * x + 2 * b) * x + c;
}

/** CSS-owned cubic-bezier timing, solved here so it can drive a CSS variable. */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x: number,
): number {
  const target = clamp01(x);
  if (target === 0 || target === 1) return target;
  let t = target;
  for (let i = 0; i < 8; i += 1) {
    const offset = bezierAxis(x1, x2, t) - target;
    if (Math.abs(offset) < 1e-5) break;
    const slope = bezierAxisSlope(x1, x2, t);
    if (Math.abs(slope) < 1e-6) break;
    t -= offset / slope;
  }
  if (!Number.isFinite(t)) t = target;
  return clamp01(bezierAxis(y1, y2, Math.min(1, Math.max(0, t))));
}

export function easeProgress(easing: EasingId, progress: number): number {
  const curve = EASE_CURVES[easing];
  if (!curve) return clamp01(progress);
  return cubicBezier(curve[0], curve[1], curve[2], curve[3], progress);
}

export type SpringState = { value: number; velocity: number };

/**
 * Semi-implicit spring with exponential damping. Stable at the 20fps step the
 * stage clamps to, and settles to the target without ringing forever.
 */
export function springStep(
  state: SpringState,
  target: number,
  dt: number,
  stiffness = 140,
  damping = 18,
): SpringState {
  const step = Math.min(0.05, Math.max(0.001, Number.isFinite(dt) ? dt : 0.016));
  let velocity =
    state.velocity + (target - state.value) * stiffness * step;
  velocity *= Math.exp(-damping * step);
  let value = state.value + velocity * step;
  if (!Number.isFinite(value) || !Number.isFinite(velocity)) {
    return { value: target, velocity: 0 };
  }
  if (value < -0.05) {
    value = -0.05;
    velocity = 0;
  }
  if (value > 1.05) {
    value = 1.05;
    velocity = 0;
  }
  return { value, velocity };
}

/** Counting starts after the scene has arrived and finishes before it leaves. */
export function counterProgress(progress: number): number {
  return clamp01((progress - 0.08) / 0.72);
}

/** Fixed decimals, grouped thousands: 3.2, 1,200, 0.40. */
export function formatCount(value: number, decimals: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDuration(duration: number): string {
  return `${duration.toFixed(1)}×`;
}
