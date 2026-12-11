/**
 * Particle Portrait: settings, limits, physics mapping and the recipe format.
 * Pure functions only, so every rule here is covered by node:test.
 */

export type Mode = "scatter" | "morph" | "swirl" | "wind";
export type ColorMode = "original" | "mono" | "duotone";

export interface PortraitParams {
  count: number;
  size: number;
  stiffness: number;
  damping: number;
  radius: number;
  strength: number;
  mode: Mode;
  colorMode: ColorMode;
  background: string;
  duoShadow: string;
  duoLight: string;
}

export const MODES: readonly { value: Mode; label: string }[] = [
  { value: "scatter", label: "Scatter" },
  { value: "morph", label: "Morph" },
  { value: "swirl", label: "Swirl" },
  { value: "wind", label: "Wind" },
];

export const COLOR_MODES: readonly { value: ColorMode; label: string }[] = [
  { value: "original", label: "Original" },
  { value: "mono", label: "Mono" },
  { value: "duotone", label: "Duotone" },
];

export const MODE_NOTES: Record<Mode, string> = {
  scatter: "The pointer pushes particles away. Press for a shockwave.",
  morph: "Press anywhere and the other picture spreads out from that point.",
  swirl: "The pointer spins particles into a vortex around it.",
  wind: "Drag to blow. Between touches a slow breeze keeps lifting the surface.",
};

type NumKey = "count" | "size" | "stiffness" | "damping" | "radius" | "strength";

export const LIMITS: Record<NumKey, { min: number; max: number; step: number }> = {
  count: { min: 10_000, max: 200_000, step: 5_000 },
  size: { min: 0.8, max: 6, step: 0.1 },
  stiffness: { min: 0.05, max: 1, step: 0.01 },
  damping: { min: 0.05, max: 1, step: 0.01 },
  radius: { min: 0.08, max: 0.7, step: 0.01 },
  strength: { min: 0, max: 1, step: 0.01 },
};

export const BG_DEFAULT = "#0d0c13";

export const DEFAULT_PARAMS: PortraitParams = {
  count: 80_000,
  size: 2.4,
  stiffness: 0.32,
  damping: 0.5,
  radius: 0.3,
  strength: 0.62,
  mode: "scatter",
  colorMode: "original",
  background: BG_DEFAULT,
  duoShadow: "#2a0f6b",
  duoLight: "#ffb89a",
};

/** Software GL (SwiftShader, llvmpipe) cannot push 80k points at speed. */
export const SOFTWARE_COUNT = 40_000;

export function isSoftwareRenderer(name: string | null | undefined): boolean {
  if (!name) return false;
  return /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render|microsoft basic/i.test(name);
}

export function softwareDefaults(p: PortraitParams): PortraitParams {
  return clampParams({ ...p, count: Math.min(p.count, SOFTWARE_COUNT) }, p);
}

/* ───────── clamping ───────── */

function snap(n: number, min: number, max: number, step: number): number {
  const c = Math.min(max, Math.max(min, n));
  const s = Math.round((c - min) / step) * step + min;
  // Trim float noise (0.30000000000000004) without losing the step grid.
  const out = Math.min(max, Math.max(min, Number(s.toFixed(6))));
  return out;
}

export function normalizeHex(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const t = input.trim().toLowerCase();
  const m6 = /^#([0-9a-f]{6})$/.exec(t);
  if (m6) return `#${m6[1]}`;
  const m3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(t);
  if (m3) return `#${m3[1]}${m3[1]}${m3[2]}${m3[2]}${m3[3]}${m3[3]}`;
  return null;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) ?? "#000000";
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.min(255, Math.max(0, Math.round(Number.isFinite(v) ? v : 0)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Relative luminance 0..1 of a hex colour (sRGB, Rec.709 weights). */
export function hexLuma(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

const MODE_IDS = MODES.map((m) => m.value);
const COLOR_IDS = COLOR_MODES.map((m) => m.value);

/** Accepts anything (a recipe, a half-typed slider) and returns safe, on-grid settings. */
export function clampParams(input: unknown, base: PortraitParams = DEFAULT_PARAMS): PortraitParams {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: PortraitParams = { ...base };
  (Object.keys(LIMITS) as NumKey[]).forEach((k) => {
    const v = src[k];
    const lim = LIMITS[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = snap(v, lim.min, lim.max, lim.step);
    else out[k] = snap(base[k], lim.min, lim.max, lim.step);
  });
  out.mode = MODE_IDS.includes(src.mode as Mode) ? (src.mode as Mode) : base.mode;
  out.colorMode = COLOR_IDS.includes(src.colorMode as ColorMode)
    ? (src.colorMode as ColorMode)
    : base.colorMode;
  out.background = normalizeHex(src.background) ?? normalizeHex(base.background) ?? BG_DEFAULT;
  out.duoShadow = normalizeHex(src.duoShadow) ?? normalizeHex(base.duoShadow) ?? DEFAULT_PARAMS.duoShadow;
  out.duoLight = normalizeHex(src.duoLight) ?? normalizeHex(base.duoLight) ?? DEFAULT_PARAMS.duoLight;
  return out;
}

/* ───────── physics mapping ───────── */

/** Spring constant (1/s²). Slider 0.05 is a loose drift, 1 is a snap. */
export function springK(stiffness: number): number {
  const s = Math.min(1, Math.max(0, stiffness));
  return 4 + 196 * s * s;
}

/** Linear friction (1/s). Low values leave the spring ringing, high values smother it. */
export function frictionC(damping: number): number {
  const d = Math.min(1, Math.max(0, damping));
  return 0.6 + 9.4 * d;
}

/** Damping ratio of the spring the sliders describe; below 1 it overshoots. */
export function dampingRatio(p: Pick<PortraitParams, "stiffness" | "damping">): number {
  return frictionC(p.damping) / (2 * Math.sqrt(springK(p.stiffness)));
}

/** Pointer acceleration scale (world units / s²) for the strength slider. */
export function pointerPush(strength: number): number {
  const s = Math.min(1, Math.max(0, strength));
  return 120 * s * s + 6 * s;
}

/** Move `cur` toward `target` at a constant rate that crosses 0..1 in `seconds`. */
export function stepToward(cur: number, target: number, dt: number, seconds: number): number {
  if (!(seconds > 0)) return target;
  const d = target - cur;
  const maxStep = Math.max(0, dt) / seconds;
  if (Math.abs(d) <= maxStep) return target;
  return cur + Math.sign(d) * maxStep;
}

/** Exponential approach, frame-rate independent. `rate` is 1/seconds-ish. */
export function easeToward(cur: number, target: number, dt: number, rate: number): number {
  const k = 1 - Math.exp(-Math.max(0, rate) * Math.max(0, dt));
  return cur + (target - cur) * k;
}

/* ───────── recipe ───────── */

export const RECIPE_LAB = "particle-portrait";
export const RECIPE_VERSION = 1;

export interface RecipeMeta {
  /** Which image fills each slot. Custom images are never embedded in the recipe. */
  imageA: "sample" | "custom";
  imageB: "sample" | "custom";
  side: "A" | "B";
}

export interface Recipe {
  lab: typeof RECIPE_LAB;
  version: number;
  params: PortraitParams;
  images: { a: RecipeMeta["imageA"]; b: RecipeMeta["imageB"]; showing: RecipeMeta["side"] };
}

export function buildRecipe(params: PortraitParams, meta: RecipeMeta): Recipe {
  return {
    lab: RECIPE_LAB,
    version: RECIPE_VERSION,
    params: clampParams(params),
    images: { a: meta.imageA, b: meta.imageB, showing: meta.side },
  };
}

export function serializeRecipe(params: PortraitParams, meta: RecipeMeta): string {
  return JSON.stringify(buildRecipe(params, meta), null, 2);
}

export type RecipeResult = { ok: true; params: PortraitParams; side: "A" | "B" } | { ok: false; error: string };

export function parseRecipe(text: string, base: PortraitParams = DEFAULT_PARAMS): RecipeResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "That text is not valid JSON." };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "A recipe is a JSON object." };
  }
  const r = raw as Record<string, unknown>;
  if (r.lab !== RECIPE_LAB) return { ok: false, error: "This is not a Particle Portrait recipe." };
  if (typeof r.version === "number" && r.version > RECIPE_VERSION) {
    return { ok: false, error: "This recipe comes from a newer version." };
  }
  if (!r.params || typeof r.params !== "object") {
    return { ok: false, error: "The recipe has no settings." };
  }
  const images = (r.images && typeof r.images === "object" ? r.images : {}) as Record<string, unknown>;
  return {
    ok: true,
    params: clampParams(r.params, base),
    side: images.showing === "B" ? "B" : "A",
  };
}

/* ───────── scene geometry ───────── */

/** Largest scale that fits an image (long side = 1, so w,h <= 1) into a stage of given aspect. World height is 2. */
export function fitScale(imgW: number, imgH: number, stageAspect: number, margin = 0.9): number {
  const a = Number.isFinite(stageAspect) && stageAspect > 0 ? stageAspect : 1;
  const w = Math.max(imgW, 1e-6);
  const h = Math.max(imgH, 1e-6);
  const maxH = 2 * margin;
  const maxW = 2 * a * margin;
  return Math.min(maxH / h, maxW / w);
}

/** Image dimensions normalised so the long side is 1. */
export function unitDims(width: number, height: number): { w: number; h: number } {
  const m = Math.max(width, height, 1);
  return { w: width / m, h: height / m };
}
