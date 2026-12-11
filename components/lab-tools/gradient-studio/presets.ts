/**
 * Gradient Studio: presets and parameter handling.
 *
 * Twelve curated moods, hard limits for every control, a palette-aware randomizer in
 * OKLCH, and the frame maths for the stage. Nothing here touches the DOM.
 */

import { clamp, normalizeHex, oklchToHex, type OKLCH } from "./color.ts";

export const MAX_POINTS = 9;
export const MIN_POINTS = 6;

export type AspectId = "free" | "16x9" | "4x3" | "1x1" | "9x16";

export const ASPECT_IDS: readonly AspectId[] = ["free", "16x9", "4x3", "1x1", "9x16"];

export const ASPECT_OPTIONS: readonly { value: AspectId; label: string }[] = [
  { value: "free", label: "Free" },
  { value: "16x9", label: "16:9" },
  { value: "4x3", label: "4:3" },
  { value: "1x1", label: "1:1" },
  { value: "9x16", label: "9:16" },
];

export const ASPECT_RATIOS: Record<Exclude<AspectId, "free">, number> = {
  "16x9": 16 / 9,
  "4x3": 4 / 3,
  "1x1": 1,
  "9x16": 9 / 16,
};

export function isAspectId(value: unknown): value is AspectId {
  return typeof value === "string" && (ASPECT_IDS as readonly string[]).includes(value);
}

export function aspectRatio(id: AspectId): number | null {
  return id === "free" ? null : ASPECT_RATIOS[id];
}

export interface Point {
  /** 0 (left) to 1 (right). */
  x: number;
  /** 0 (top) to 1 (bottom). */
  y: number;
  color: string;
}

export interface GradientParams {
  presetId: PresetId | "custom";
  /** Active control points, 6 to 9. The full point array always holds nine colours. */
  count: number;
  points: Point[];
  /** Domain warp, 0 to 1. */
  warp: number;
  /** Drift speed, 0 to 1. */
  drift: number;
  /** Blob softness, 0 to 1. */
  softness: number;
  /** Film grain amount, 0 to 1. */
  grain: number;
  /** Grain cell size in pixels, 0.6 to 3. */
  grainSize: number;
  /** Vignette strength, 0 to 1. */
  vignette: number;
  /** Light bloom around the brightest point, 0 to 1. */
  bloom: number;
  animate: boolean;
  aspect: AspectId;
}

export const PRESET_IDS = [
  "peach-fuzz",
  "deep-sea",
  "citrus",
  "dusk",
  "mono",
  "neon",
  "aurora",
  "meadow",
  "ember",
  "cobalt",
  "blush",
  "sundown",
] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export function isPresetId(value: unknown): value is PresetId {
  return typeof value === "string" && (PRESET_IDS as readonly string[]).includes(value);
}

export interface Preset {
  id: PresetId;
  name: string;
  count: number;
  points: Point[];
  warp: number;
  drift: number;
  softness: number;
  grain: number;
  grainSize: number;
  vignette: number;
  bloom: number;
}

const p = (x: number, y: number, color: string): Point => ({ x, y, color });

/**
 * Nine points per preset, in the order they are revealed as the point count rises.
 * The first six always cover the frame, so every count looks composed.
 */
export const PRESETS: readonly Preset[] = [
  {
    id: "peach-fuzz",
    name: "Peach fuzz",
    count: 7,
    points: [
      p(0.2, 0.18, "#ffe9d6"),
      p(0.52, 0.12, "#ffd8c2"),
      p(0.82, 0.24, "#ffc09c"),
      p(0.12, 0.52, "#f7b79c"),
      p(0.46, 0.46, "#ff8f73"),
      p(0.84, 0.55, "#d96a7a"),
      p(0.24, 0.84, "#6e415c"),
      p(0.58, 0.82, "#b06a86"),
      p(0.9, 0.86, "#e88a86"),
    ],
    warp: 0.36,
    drift: 0.38,
    softness: 0.52,
    grain: 0.34,
    grainSize: 1.5,
    vignette: 0.34,
    bloom: 0.28,
  },
  {
    id: "deep-sea",
    name: "Deep sea",
    count: 8,
    points: [
      p(0.18, 0.16, "#063a49"),
      p(0.52, 0.1, "#0a6a78"),
      p(0.84, 0.2, "#17a0a4"),
      p(0.08, 0.55, "#0a4d63"),
      p(0.42, 0.44, "#6fe3d2"),
      p(0.78, 0.5, "#1d7fa8"),
      p(0.22, 0.82, "#082f4c"),
      p(0.55, 0.8, "#125073"),
      p(0.86, 0.84, "#4fd0c4"),
    ],
    warp: 0.42,
    drift: 0.3,
    softness: 0.45,
    grain: 0.28,
    grainSize: 1.3,
    vignette: 0.5,
    bloom: 0.35,
  },
  {
    id: "citrus",
    name: "Citrus",
    count: 7,
    points: [
      p(0.16, 0.2, "#f6f2c8"),
      p(0.5, 0.14, "#e5e94b"),
      p(0.82, 0.26, "#d6e34a"),
      p(0.1, 0.58, "#ffd166"),
      p(0.42, 0.48, "#ffb01f"),
      p(0.8, 0.56, "#f08a1c"),
      p(0.24, 0.84, "#ff6f3c"),
      p(0.58, 0.82, "#c9e265"),
      p(0.88, 0.88, "#ff9f1c"),
    ],
    warp: 0.4,
    drift: 0.45,
    softness: 0.42,
    grain: 0.3,
    grainSize: 1.2,
    vignette: 0.25,
    bloom: 0.2,
  },
  {
    id: "dusk",
    name: "Dusk",
    count: 8,
    points: [
      p(0.2, 0.16, "#2a1a52"),
      p(0.55, 0.12, "#4b2a8e"),
      p(0.84, 0.22, "#7a4bc4"),
      p(0.1, 0.5, "#5834d7"),
      p(0.44, 0.42, "#b06bd6"),
      p(0.78, 0.52, "#ff8fa3"),
      p(0.2, 0.8, "#1b1233"),
      p(0.52, 0.84, "#8f3f8f"),
      p(0.86, 0.84, "#f3b7d4"),
    ],
    warp: 0.38,
    drift: 0.32,
    softness: 0.5,
    grain: 0.3,
    grainSize: 1.5,
    vignette: 0.45,
    bloom: 0.4,
  },
  {
    id: "mono",
    name: "Mono",
    count: 7,
    points: [
      p(0.18, 0.16, "#f8f7f1"),
      p(0.5, 0.12, "#d8d6cb"),
      p(0.84, 0.2, "#8a8a92"),
      p(0.1, 0.52, "#b9b7ad"),
      p(0.44, 0.46, "#5c5c62"),
      p(0.8, 0.56, "#2a2a2e"),
      p(0.24, 0.82, "#e4e2d8"),
      p(0.56, 0.84, "#74747a"),
      p(0.88, 0.88, "#121214"),
    ],
    warp: 0.3,
    drift: 0.22,
    softness: 0.55,
    grain: 0.4,
    grainSize: 1.6,
    vignette: 0.3,
    bloom: 0.12,
  },
  {
    id: "neon",
    name: "Neon",
    count: 8,
    points: [
      p(0.18, 0.18, "#0a0a1a"),
      p(0.5, 0.1, "#5a2bff"),
      p(0.84, 0.22, "#ff2bd6"),
      p(0.08, 0.52, "#00b8ff"),
      p(0.44, 0.44, "#8a4dff"),
      p(0.8, 0.54, "#ff5e8a"),
      p(0.22, 0.84, "#00f0ff"),
      p(0.54, 0.84, "#0a0a2a"),
      p(0.86, 0.86, "#ff2bd6"),
    ],
    warp: 0.5,
    drift: 0.5,
    softness: 0.38,
    grain: 0.22,
    grainSize: 1.1,
    vignette: 0.55,
    bloom: 0.55,
  },
  {
    id: "aurora",
    name: "Aurora",
    count: 8,
    points: [
      p(0.16, 0.18, "#062b3a"),
      p(0.5, 0.1, "#0b6a63"),
      p(0.84, 0.2, "#0bd1a3"),
      p(0.08, 0.5, "#0c4a72"),
      p(0.4, 0.4, "#7ef0c0"),
      p(0.78, 0.48, "#5d4bff"),
      p(0.22, 0.8, "#12123f"),
      p(0.56, 0.84, "#0e7f8c"),
      p(0.88, 0.86, "#b9ffe3"),
    ],
    warp: 0.55,
    drift: 0.42,
    softness: 0.5,
    grain: 0.28,
    grainSize: 1.4,
    vignette: 0.5,
    bloom: 0.45,
  },
  {
    id: "meadow",
    name: "Meadow",
    count: 7,
    points: [
      p(0.16, 0.2, "#f6f2e2"),
      p(0.5, 0.12, "#dfe8c0"),
      p(0.84, 0.22, "#b7cf8a"),
      p(0.08, 0.54, "#9fb46f"),
      p(0.42, 0.48, "#7d9a5b"),
      p(0.78, 0.56, "#5f7f4a"),
      p(0.22, 0.84, "#3f5c38"),
      p(0.56, 0.84, "#cfe0a8"),
      p(0.88, 0.88, "#2f4a2c"),
    ],
    warp: 0.35,
    drift: 0.3,
    softness: 0.55,
    grain: 0.32,
    grainSize: 1.6,
    vignette: 0.3,
    bloom: 0.18,
  },
  {
    id: "ember",
    name: "Ember",
    count: 8,
    points: [
      p(0.18, 0.16, "#3a140c"),
      p(0.52, 0.1, "#8c2f1c"),
      p(0.84, 0.22, "#e04e2a"),
      p(0.08, 0.52, "#57210f"),
      p(0.42, 0.46, "#ff7a3d"),
      p(0.78, 0.54, "#ffb347"),
      p(0.22, 0.82, "#2a0f0a"),
      p(0.56, 0.84, "#a8361f"),
      p(0.88, 0.88, "#f5d6a8"),
    ],
    warp: 0.45,
    drift: 0.36,
    softness: 0.45,
    grain: 0.35,
    grainSize: 1.5,
    vignette: 0.5,
    bloom: 0.4,
  },
  {
    id: "cobalt",
    name: "Cobalt",
    count: 7,
    points: [
      p(0.16, 0.18, "#e8f1ff"),
      p(0.5, 0.12, "#a9c9ff"),
      p(0.84, 0.22, "#5b8dff"),
      p(0.08, 0.52, "#1e4fd8"),
      p(0.42, 0.46, "#3a6bff"),
      p(0.8, 0.56, "#0b2a6b"),
      p(0.22, 0.84, "#071335"),
      p(0.56, 0.84, "#8fb4ff"),
      p(0.88, 0.88, "#0a1b3f"),
    ],
    warp: 0.38,
    drift: 0.34,
    softness: 0.5,
    grain: 0.28,
    grainSize: 1.4,
    vignette: 0.42,
    bloom: 0.3,
  },
  {
    id: "blush",
    name: "Blush",
    count: 7,
    points: [
      p(0.18, 0.18, "#fff5f7"),
      p(0.52, 0.1, "#fbe3e8"),
      p(0.84, 0.22, "#f7b2c4"),
      p(0.08, 0.52, "#f7c9d4"),
      p(0.42, 0.46, "#e8779a"),
      p(0.8, 0.56, "#d94f7a"),
      p(0.22, 0.84, "#b05a7a"),
      p(0.56, 0.84, "#fbe3e8"),
      p(0.88, 0.88, "#7d3f5c"),
    ],
    warp: 0.34,
    drift: 0.3,
    softness: 0.56,
    grain: 0.3,
    grainSize: 1.4,
    vignette: 0.3,
    bloom: 0.22,
  },
  {
    id: "sundown",
    name: "Sundown",
    count: 8,
    points: [
      p(0.18, 0.16, "#40204a"),
      p(0.52, 0.1, "#7a2a5e"),
      p(0.84, 0.22, "#d94f70"),
      p(0.08, 0.52, "#a03060"),
      p(0.42, 0.44, "#ff9e6d"),
      p(0.8, 0.54, "#ffd9a8"),
      p(0.22, 0.84, "#2a1030"),
      p(0.56, 0.84, "#7a2a5e"),
      p(0.88, 0.88, "#ffb28a"),
    ],
    warp: 0.42,
    drift: 0.35,
    softness: 0.5,
    grain: 0.32,
    grainSize: 1.5,
    vignette: 0.45,
    bloom: 0.38,
  },
];

export function presetById(id: PresetId): Preset {
  return PRESETS.find((preset) => preset.id === id) ?? PRESETS[0];
}

export function presetName(id: GradientParams["presetId"]): string {
  return id === "custom" ? "Custom mix" : presetById(id).name;
}

export const LIMITS = {
  warp: { min: 0, max: 1, step: 0.01 },
  drift: { min: 0, max: 1, step: 0.01 },
  softness: { min: 0, max: 1, step: 0.01 },
  grain: { min: 0, max: 1, step: 0.01 },
  grainSize: { min: 0.6, max: 3, step: 0.1 },
  vignette: { min: 0, max: 1, step: 0.01 },
  bloom: { min: 0, max: 1, step: 0.01 },
} as const;

/** The opening frame: deep, saturated, and complete with no input. */
const OPENING = PRESETS.find((preset) => preset.id === "dusk") ?? PRESETS[0];

export const DEFAULT_PARAMS: GradientParams = {
  presetId: OPENING.id,
  count: OPENING.count,
  points: OPENING.points.map((point) => ({ ...point })),
  warp: OPENING.warp,
  drift: OPENING.drift,
  softness: OPENING.softness,
  grain: OPENING.grain,
  grainSize: OPENING.grainSize,
  vignette: OPENING.vignette,
  bloom: OPENING.bloom,
  animate: true,
  aspect: "free",
};

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function bounded(value: unknown, fallback: number, min: number, max: number): number {
  return clamp(finiteOr(value, fallback), min, max);
}

function sanitizePoint(raw: unknown, fallback: Point): Point {
  if (!raw || typeof raw !== "object") return { ...fallback };
  const point = raw as Partial<Point>;
  const color = typeof point.color === "string" ? normalizeHex(point.color) : null;
  return {
    x: bounded(point.x, fallback.x, 0.03, 0.97),
    y: bounded(point.y, fallback.y, 0.03, 0.97),
    color: color ?? fallback.color,
  };
}

function sanitizePoints(raw: unknown, base: Point[]): Point[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: Point[] = [];
  for (let i = 0; i < MAX_POINTS; i++) {
    out.push(sanitizePoint(list[i], base[i] ?? base[0]));
  }
  return out;
}

/** Takes anything (a hash, storage, a hostile object) and returns valid parameters. */
export function clampParams(
  input: Partial<GradientParams> | null | undefined,
  base: GradientParams = DEFAULT_PARAMS,
): GradientParams {
  const raw = (input ?? {}) as Partial<GradientParams>;
  const count = Math.round(bounded(raw.count, base.count, MIN_POINTS, MAX_POINTS));
  return {
    presetId: isPresetId(raw.presetId) ? raw.presetId : "custom",
    count,
    points: sanitizePoints(raw.points, base.points),
    warp: bounded(raw.warp, base.warp, LIMITS.warp.min, LIMITS.warp.max),
    drift: bounded(raw.drift, base.drift, LIMITS.drift.min, LIMITS.drift.max),
    softness: bounded(raw.softness, base.softness, LIMITS.softness.min, LIMITS.softness.max),
    grain: bounded(raw.grain, base.grain, LIMITS.grain.min, LIMITS.grain.max),
    grainSize: bounded(raw.grainSize, base.grainSize, LIMITS.grainSize.min, LIMITS.grainSize.max),
    vignette: bounded(raw.vignette, base.vignette, LIMITS.vignette.min, LIMITS.vignette.max),
    bloom: bounded(raw.bloom, base.bloom, LIMITS.bloom.min, LIMITS.bloom.max),
    animate: typeof raw.animate === "boolean" ? raw.animate : base.animate,
    aspect: isAspectId(raw.aspect) ? raw.aspect : base.aspect,
  };
}

/** Apply a curated mood, keeping the frame and motion choices the visitor made. */
export function paramsFromPreset(id: PresetId, current: GradientParams): GradientParams {
  const preset = presetById(id);
  return {
    presetId: preset.id,
    count: preset.count,
    points: preset.points.map((point) => ({ ...point })),
    warp: preset.warp,
    drift: preset.drift,
    softness: preset.softness,
    grain: preset.grain,
    grainSize: preset.grainSize,
    vignette: preset.vignette,
    bloom: preset.bloom,
    animate: current.animate,
    aspect: current.aspect,
  };
}

/** Deterministic PRNG so a randomize can be replayed in tests. */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const SLOTS: readonly (readonly [number, number])[] = [
  [0.18, 0.2],
  [0.82, 0.24],
  [0.22, 0.82],
  [0.82, 0.8],
  [0.5, 0.5],
  [0.5, 0.12],
  [0.1, 0.5],
  [0.88, 0.54],
  [0.5, 0.86],
];

const HUE_SCHEMES: readonly (readonly number[])[] = [
  [0, 16, -12, 30, -26, 8, 40, -36, 20],
  [0, 118, 240, 62, 180, 300, 130, 240, 14],
  [0, 150, 210, 30, 178, 332, 88, 240, 120],
  [0, 14, 186, 200, 8, 192, 22, 178, 204],
  [0, 8, -6, 16, -14, 24, 6, -20, 18],
];

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * A harmonious nine-colour palette around a random base hue. Lightness follows a
 * soft light source, chroma peaks in the midtones, and every colour is gamut-mapped.
 */
export function randomizeParams(
  current: GradientParams,
  rng: () => number = Math.random,
): GradientParams {
  const hueBase = rng() * 360;
  const scheme = HUE_SCHEMES[Math.floor(rng() * HUE_SCHEMES.length)] ?? HUE_SCHEMES[0];
  const vibrancy = 0.1 + rng() * 0.15;
  const lightX = 0.18 + rng() * 0.64;
  const lightY = 0.1 + rng() * 0.34;
  const seen = new Set<string>();

  const points = SLOTS.map(([slotX, slotY], index) => {
    const x = clamp(slotX + (rng() - 0.5) * 0.12, 0.07, 0.93);
    const y = clamp(slotY + (rng() - 0.5) * 0.12, 0.07, 0.93);
    const distance = Math.hypot(x - lightX, (y - lightY) * 0.9) / 1.25;
    let l = clamp(0.9 - 0.54 * Math.min(1, distance) + (rng() - 0.5) * 0.1, 0.24, 0.95);
    const bump = 4 * l * (1 - l);
    let c = vibrancy * (0.45 + 0.8 * bump) * (0.8 + rng() * 0.4);
    const h = (hueBase + (scheme[index] ?? 0) + (rng() - 0.5) * 10 + 720) % 360;
    const lch: OKLCH = { l, c, h };
    let hex = oklchToHex(lch);
    for (let attempt = 0; seen.has(hex) && attempt < 4; attempt++) {
      l = clamp(l - 0.05, 0.2, 0.95);
      c *= 0.9;
      hex = oklchToHex({ l, c, h });
    }
    seen.add(hex);
    return { x: round3(x), y: round3(y), color: hex };
  });

  return {
    ...current,
    presetId: "custom",
    points,
    warp: round3(0.26 + rng() * 0.32),
    drift: round3(0.24 + rng() * 0.42),
    softness: round3(0.28 + rng() * 0.42),
  };
}

/**
 * The largest box with the requested aspect ratio that fits the stage, with a small
 * mat around fixed ratios. Free fills the stage exactly.
 */
export function frameSize(
  stageWidth: number,
  stageHeight: number,
  aspect: AspectId,
): { width: number; height: number } {
  const w = Math.max(0, Math.floor(finiteOr(stageWidth, 0)));
  const h = Math.max(0, Math.floor(finiteOr(stageHeight, 0)));
  if (w <= 0 || h <= 0) return { width: 0, height: 0 };
  if (aspect === "free") return { width: w, height: h };

  const pad = clamp(Math.round(Math.min(w, h) * 0.055), 10, 30);
  const availableW = Math.max(0, w - pad * 2);
  const availableH = Math.max(0, h - pad * 2);
  const ratio = ASPECT_RATIOS[aspect];
  let width = availableW;
  let height = width / ratio;
  if (height > availableH) {
    height = availableH;
    width = height * ratio;
  }
  return { width: Math.max(0, Math.floor(width)), height: Math.max(0, Math.floor(height)) };
}
