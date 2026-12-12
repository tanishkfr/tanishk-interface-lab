/**
 * Shared model for the Motion Bench. Pure data and clamping only, so the same
 * rules run in the browser, in the URL hash and in node:test.
 */

export const CURVE_MODES = ["bezier", "spring", "perceptual"] as const;
export type CurveMode = (typeof CURVE_MODES)[number];

export const BENCHES = [
  { id: "moves", label: "Moves" },
  { id: "sheet", label: "Sheet" },
  { id: "press", label: "Press" },
  { id: "toggle", label: "Toggle" },
  { id: "reorder", label: "Reorder" },
  { id: "modal", label: "Modal" },
  { id: "toast", label: "Toast" },
  { id: "counter", label: "Counter" },
  { id: "drag", label: "Drag" },
] as const;
export type BenchId = (typeof BENCHES)[number]["id"];

export type Bezier = { x1: number; y1: number; x2: number; y2: number };
export type SpringParams = {
  stiffness: number;
  damping: number;
  mass: number;
  velocity: number;
};
export type PerceptualParams = { response: number; bounce: number };

export type CurveSettings = {
  mode: CurveMode;
  /** Duration of the move for cubic-bezier mode, in milliseconds. */
  durationMs: number;
  bezier: Bezier;
  spring: SpringParams;
  perceptual: PerceptualParams;
};

/** One painted frame shared by every bench and the graph. */
export type Frame = {
  wall: number;
  a: { t: number; p: number };
  b: { t: number; p: number };
};

export const LIMITS = {
  duration: { min: 100, max: 2000 },
  stiffness: { min: 20, max: 800 },
  damping: { min: 2, max: 100 },
  mass: { min: 0.2, max: 5 },
  velocity: { min: -12, max: 12 },
  response: { min: 0.1, max: 1.5 },
  bounce: { min: 0, max: 0.85 },
  x: { min: 0, max: 1 },
  y: { min: -0.6, max: 1.6 },
} as const;

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function round(n: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function numberOr(value: unknown, fallback: number, min: number, max: number) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? clamp(n, min, max) : fallback;
}

export const DEFAULT_SETTINGS: CurveSettings = {
  mode: "bezier",
  durationMs: 600,
  bezier: { x1: 0.22, y1: 1, x2: 0.36, y2: 1 },
  spring: { stiffness: 260, damping: 26, mass: 1, velocity: 0 },
  perceptual: { response: 0.5, bounce: 0.2 },
};

export function isCurveMode(value: unknown): value is CurveMode {
  return (
    typeof value === "string" &&
    (CURVE_MODES as readonly string[]).includes(value)
  );
}

export function isBenchId(value: unknown): value is BenchId {
  return (
    typeof value === "string" &&
    BENCHES.some((b) => b.id === value)
  );
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? Partial<T[K]> : T[K] };

/** Merge any partial (or decoded) settings with defaults, then clamp to the legal range. */
export function normalizeSettings(input?: DeepPartial<CurveSettings> | null): CurveSettings {
  const d = DEFAULT_SETTINGS;
  const src = input ?? {};
  const bez = src.bezier ?? {};
  const spr = src.spring ?? {};
  const per = src.perceptual ?? {};
  return {
    mode: isCurveMode(src.mode) ? src.mode : d.mode,
    durationMs: Math.round(
      numberOr(src.durationMs, d.durationMs, LIMITS.duration.min, LIMITS.duration.max),
    ),
    bezier: {
      x1: round(numberOr(bez.x1, d.bezier.x1, LIMITS.x.min, LIMITS.x.max), 3),
      y1: round(numberOr(bez.y1, d.bezier.y1, LIMITS.y.min, LIMITS.y.max), 3),
      x2: round(numberOr(bez.x2, d.bezier.x2, LIMITS.x.min, LIMITS.x.max), 3),
      y2: round(numberOr(bez.y2, d.bezier.y2, LIMITS.y.min, LIMITS.y.max), 3),
    },
    spring: {
      stiffness: round(
        numberOr(spr.stiffness, d.spring.stiffness, LIMITS.stiffness.min, LIMITS.stiffness.max),
        1,
      ),
      damping: round(
        numberOr(spr.damping, d.spring.damping, LIMITS.damping.min, LIMITS.damping.max),
        1,
      ),
      mass: round(numberOr(spr.mass, d.spring.mass, LIMITS.mass.min, LIMITS.mass.max), 2),
      velocity: round(
        numberOr(spr.velocity, d.spring.velocity, LIMITS.velocity.min, LIMITS.velocity.max),
        2,
      ),
    },
    perceptual: {
      response: round(
        numberOr(per.response, d.perceptual.response, LIMITS.response.min, LIMITS.response.max),
        2,
      ),
      bounce: round(
        numberOr(per.bounce, d.perceptual.bounce, LIMITS.bounce.min, LIMITS.bounce.max),
        2,
      ),
    },
  };
}

export function makeSettings(input?: DeepPartial<CurveSettings>): CurveSettings {
  return normalizeSettings(input);
}
