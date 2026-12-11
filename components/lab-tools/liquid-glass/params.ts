/**
 * Liquid Glass: parameters, limits, presets and the small bits of geometry that do not
 * need a browser. Everything here is pure so it can be tested with node:test.
 */

export type ShapeKind = "squircle" | "lens";
export type SceneKind = "poster" | "field" | "type";

export interface GlassParams {
  /** Glass depth in CSS px. Drives how far the rim can throw the image. */
  thickness: number;
  /** Index of refraction. 1 = invisible glass. */
  ior: number;
  /** Chromatic dispersion, 0..1 (maps to a +-18% spread of the offset between R and B). */
  dispersion: number;
  /** Frost radius in CSS px. */
  blur: number;
  /** Tint colour as #rrggbb. */
  tint: string;
  /** Tint strength 0..1. */
  tintOpacity: number;
  /** Saturation multiplier of the refracted image. */
  saturation: number;
  /** Direction the light comes from, degrees, 0 = right, 90 = up (screen up). */
  lightAngle: number;
  /** Rim light strength 0..1.5. */
  rim: number;
  /** Corner roundness 0..1. 1 is an ellipse, 0 is almost a rectangle. */
  roundness: number;
  shape: ShapeKind;
}

export interface Limit {
  min: number;
  max: number;
  step: number;
}

export const LIMITS = {
  thickness: { min: 6, max: 120, step: 1 },
  ior: { min: 1, max: 2.4, step: 0.01 },
  dispersion: { min: 0, max: 1, step: 0.01 },
  blur: { min: 0, max: 40, step: 0.5 },
  tintOpacity: { min: 0, max: 1, step: 0.01 },
  saturation: { min: 0.6, max: 2, step: 0.01 },
  lightAngle: { min: 0, max: 360, step: 1 },
  rim: { min: 0, max: 1.5, step: 0.01 },
  roundness: { min: 0, max: 1, step: 0.01 },
} as const satisfies Record<string, Limit>;

export type NumericKey = keyof typeof LIMITS;
export const NUMERIC_KEYS = Object.keys(LIMITS) as NumericKey[];

export const DEFAULT_PARAMS: GlassParams = {
  thickness: 50,
  ior: 1.52,
  dispersion: 0.3,
  blur: 1.2,
  tint: "#dfeaff",
  tintOpacity: 0.07,
  saturation: 1.3,
  lightAngle: 128,
  rim: 0.85,
  roundness: 0.58,
  shape: "squircle",
};

export const SHAPES: readonly { value: ShapeKind; label: string }[] = [
  { value: "squircle", label: "Squircle" },
  { value: "lens", label: "Lens" },
];

export const SCENES: readonly { value: SceneKind; label: string }[] = [
  { value: "poster", label: "Poster" },
  { value: "field", label: "Field" },
  { value: "type", label: "Dense type" },
];

export function isSceneKind(v: unknown): v is SceneKind {
  return v === "poster" || v === "field" || v === "type";
}

export function isShapeKind(v: unknown): v is ShapeKind {
  return v === "squircle" || v === "lens";
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function finiteOr(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

export function isHexColor(v: unknown): v is string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
}

/** Clamps every field into its legal range. Never throws, never returns NaN. */
export function clampParams(input: Partial<GlassParams> = {}): GlassParams {
  const base = DEFAULT_PARAMS;
  const out: GlassParams = {
    ...base,
    tint: isHexColor(input.tint) ? input.tint.toLowerCase() : base.tint,
    shape: isShapeKind(input.shape) ? input.shape : base.shape,
  };
  for (const key of NUMERIC_KEYS) {
    const lim = LIMITS[key];
    out[key] = clamp(finiteOr(input[key], base[key]), lim.min, lim.max);
  }
  return out;
}

/** "#rrggbb" to linear-in-sRGB-space floats 0..1 (the shader mixes in sRGB, like the page does). */
export function hexToRgb01(hex: string): [number, number, number] {
  const h = isHexColor(hex) ? hex : DEFAULT_PARAMS.tint;
  return [
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  ];
}

/**
 * Superellipse exponent from the roundness slider.
 * 1 -> 2 (ellipse), about 0.58 -> 5 (the squircle default), 0 -> 12 (nearly a rectangle).
 */
export function superellipseExponent(roundness: number): number {
  const r = clamp(finiteOr(roundness, DEFAULT_PARAMS.roundness), 0, 1);
  return 2 + 10 * Math.pow(1 - r, 1.6);
}

/** Light direction as a unit vector in y-up screen space (what the shader wants). */
export function lightVector(angleDeg: number): [number, number] {
  const a = (finiteOr(angleDeg, 0) * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)];
}

/** Bevel width in px: how far from the edge the curvature extends. */
export function bevelWidth(
  thickness: number,
  minHalf: number,
  shape: ShapeKind,
): number {
  if (shape === "lens") return Math.max(4, minHalf);
  return clamp(thickness * 1.6 + 14, 6, Math.max(6, minHalf * 0.92));
}

/** Dispersion slider (0..1) to the +- spread applied to the offset of R and B. */
export function dispersionSpread(dispersion: number): number {
  return clamp(finiteOr(dispersion, 0), 0, 1) * 0.18;
}

/* ───────────────────────── presets ───────────────────────── */

export interface Preset {
  id: string;
  label: string;
  params: Partial<GlassParams>;
}

export const PRESETS: readonly Preset[] = [
  { id: "clear", label: "Clear", params: DEFAULT_PARAMS },
  {
    id: "frosted",
    label: "Frosted",
    params: {
      thickness: 30,
      ior: 1.38,
      dispersion: 0.12,
      blur: 17,
      tint: "#f4f7ff",
      tintOpacity: 0.26,
      saturation: 1.45,
      lightAngle: 128,
      rim: 0.7,
      roundness: 0.62,
      shape: "squircle",
    },
  },
  {
    id: "prism",
    label: "Prism",
    params: {
      thickness: 82,
      ior: 1.9,
      dispersion: 0.95,
      blur: 0,
      tint: "#ffffff",
      tintOpacity: 0,
      saturation: 1.18,
      lightAngle: 48,
      rim: 1.1,
      roundness: 0.34,
      shape: "squircle",
    },
  },
  {
    id: "lens",
    label: "Lens",
    params: {
      thickness: 96,
      ior: 1.62,
      dispersion: 0.3,
      blur: 0,
      tint: "#eef6ff",
      tintOpacity: 0.05,
      saturation: 1.2,
      lightAngle: 140,
      rim: 0.95,
      roundness: 1,
      shape: "lens",
    },
  },
] as const;

export function presetParams(id: string): GlassParams | null {
  const p = PRESETS.find((x) => x.id === id);
  return p ? clampParams(p.params) : null;
}

/** Which preset (if any) the params currently equal, so the UI can show it as active. */
export function matchPreset(params: GlassParams): string | null {
  for (const p of PRESETS) {
    const q = clampParams(p.params);
    const same =
      q.shape === params.shape &&
      q.tint === params.tint &&
      NUMERIC_KEYS.every((k) => Math.abs(q[k] - params[k]) < 1e-6);
    if (same) return p.id;
  }
  return null;
}

/* ───────────────────────── geometry ───────────────────────── */

/** The pane in stage CSS pixels: centre and half extents. */
export interface GlassRect {
  cx: number;
  cy: number;
  hx: number;
  hy: number;
}

export const MIN_HALF = 36;

/** The half extents actually drawn: a lens is always a circle. */
export function effectiveHalf(
  rect: GlassRect,
  shape: ShapeKind,
): { hx: number; hy: number } {
  if (shape === "lens") {
    const r = Math.min(rect.hx, rect.hy);
    return { hx: r, hy: r };
  }
  return { hx: rect.hx, hy: rect.hy };
}

/** Keeps the pane inside the stage and no smaller than MIN_HALF. Safe for tiny or zero stages. */
export function clampRect(
  rect: GlassRect,
  stageW: number,
  stageH: number,
): GlassRect {
  const w = Math.max(stageW, 0);
  const h = Math.max(stageH, 0);
  const maxHx = Math.max(MIN_HALF, w / 2);
  const maxHy = Math.max(MIN_HALF, h / 2);
  const hx = clamp(finiteOr(rect.hx, MIN_HALF), MIN_HALF, maxHx);
  const hy = clamp(finiteOr(rect.hy, MIN_HALF), MIN_HALF, maxHy);
  // Allow the pane to hang off the stage by a third of its size, never fully out of reach.
  const slackX = hx * 0.34;
  const slackY = hy * 0.34;
  return {
    hx,
    hy,
    cx: clamp(finiteOr(rect.cx, w / 2), -slackX + hx * 0.66, w + slackX - hx * 0.66),
    cy: clamp(finiteOr(rect.cy, h / 2), -slackY + hy * 0.66, h + slackY - hy * 0.66),
  };
}

/** Re-proportions the pane when the shape changes, so a lens becomes round and a squircle wide again. */
export function reshape(rect: GlassRect, shape: ShapeKind): GlassRect {
  if (shape === "lens") {
    const r = Math.min(rect.hx, rect.hy) * 1.12;
    return { ...rect, hx: r, hy: r };
  }
  if (Math.abs(rect.hx - rect.hy) < 2) {
    return { ...rect, hx: rect.hx * 1.45, hy: rect.hy * 0.9 };
  }
  return rect;
}

/** A sensible first placement: over the headline area, sized by the stage. */
export function initialRect(stageW: number, stageH: number, shape: ShapeKind): GlassRect {
  const w = Math.max(stageW, 1);
  const h = Math.max(stageH, 1);
  const hx = clamp(w * 0.2, 64, 230);
  const hy = clamp(Math.min(h * 0.19, hx * 0.72), 48, 170);
  const base: GlassRect = { cx: w * 0.5, cy: h * 0.4, hx, hy };
  if (shape === "lens") {
    const r = Math.min(hx, hy) * 1.18;
    base.hx = r;
    base.hy = r;
  }
  return clampRect(base, w, h);
}

/**
 * Resize by dragging a corner while the opposite corner stays fixed.
 * `corner` is the sign pair of the dragged corner relative to the centre, e.g. [1, -1] is top-right.
 */
export function resizeFromCorner(
  rect: GlassRect,
  corner: readonly [1 | -1, 1 | -1],
  pointer: { x: number; y: number },
  shape: ShapeKind,
): GlassRect {
  const ox = rect.cx - corner[0] * rect.hx;
  const oy = rect.cy - corner[1] * rect.hy;
  let dx = pointer.x - ox;
  let dy = pointer.y - oy;
  if (shape === "lens") {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx || corner[0]) * side;
    dy = Math.sign(dy || corner[1]) * side;
  }
  const hx = Math.max(MIN_HALF, Math.abs(dx) / 2);
  const hy = Math.max(MIN_HALF, Math.abs(dy) / 2);
  return {
    hx,
    hy,
    cx: ox + corner[0] * hx,
    cy: oy + corner[1] * hy,
  };
}

/* ───────────────────────── motion ───────────────────────── */

export interface Spring {
  x: number;
  v: number;
}

/**
 * Semi-implicit spring step. `zeta` below 1 gives a slight, liquid overshoot.
 * Sub-steps keep it stable for any dt up to 50 ms.
 */
export function stepSpring(
  s: Spring,
  target: number,
  dt: number,
  stiffness = 360,
  zeta = 0.78,
): Spring {
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  const c = 2 * zeta * Math.sqrt(stiffness);
  let { x, v } = s;
  for (let i = 0; i < steps; i++) {
    const a = stiffness * (target - x) - c * v;
    v += a * h;
    x += v * h;
  }
  return { x, v };
}

/** Exponential smoothing factor that is independent of frame rate. */
export function smoothing(dt: number, rate: number): number {
  return 1 - Math.exp(-Math.max(dt, 0) * rate);
}

/** Moves `current` toward `target`, one numeric key at a time. Colour and shape follow at once. */
export function easeParams(
  current: GlassParams,
  target: GlassParams,
  k: number,
): GlassParams {
  const out: GlassParams = { ...target };
  for (const key of NUMERIC_KEYS) {
    const d = target[key] - current[key];
    out[key] = Math.abs(d) < 1e-4 ? target[key] : current[key] + d * k;
  }
  return out;
}

/** Mixes two hex colours in sRGB. Used so a preset change fades the tint instead of snapping it. */
export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb01(a);
  const [br, bg, bb] = hexToRgb01(b);
  const k = clamp(t, 0, 1);
  const to = (x: number, y: number) =>
    Math.round((x + (y - x) * k) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${to(ar, br)}${to(ag, bg)}${to(ab, bb)}`;
}

/** How far a drag is stretching the pane, from velocity in px/s. Subtle, area preserving. */
export function jellyScale(
  vx: number,
  vy: number,
): { sx: number; sy: number } {
  const sp = Math.hypot(vx, vy);
  const s = Math.min(sp / 5200, 0.075);
  if (s < 1e-4) return { sx: 1, sy: 1 };
  const ax = Math.abs(vx) / (sp || 1);
  const ay = 1 - ax;
  const sx = 1 + s * (ax - ay * 0.35);
  const sy = 1 + s * (ay - ax * 0.35);
  return { sx: clamp(sx, 0.93, 1.08), sy: clamp(sy, 0.93, 1.08) };
}
