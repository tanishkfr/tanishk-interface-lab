/**
 * Ink: pure logic. Palettes, presets, parameter clamping, colour maths and the
 * choreography for the opening gesture. Nothing here touches the DOM or WebGL,
 * so all of it is covered by tests/ink.test.ts.
 */

export type RGB = [number, number, number];
export type XY = [number, number];

export type ColorMode = "rainbow" | "palette" | "ink";
export type PaletteId = "smoke" | "aurora" | "lava" | "signal";
export type PresetId = "smoke" | "ink" | "aurora" | "lava";

export const SIM_RES = [128, 256, 512] as const;
export const DYE_RES = [256, 512, 1024] as const;
export type SimRes = (typeof SIM_RES)[number];
export type DyeRes = (typeof DYE_RES)[number];

export interface InkParams {
  preset: PresetId;
  mode: ColorMode;
  palette: PaletteId;
  inkColor: string;
  /** Drag on the velocity field, per second. */
  viscosity: number;
  /** How fast dye fades, per second. */
  dyeFade: number;
  /** Vorticity confinement strength. */
  vorticity: number;
  /** Splat radius as a fraction of the stage height. */
  splatRadius: number;
  /** Jacobi iterations for the pressure solve. */
  iterations: number;
  simRes: SimRes;
  dyeRes: DyeRes;
  /** Bloom amount, 0 to 1. */
  glow: number;
  paused: boolean;
  ambient: boolean;
}

export const LIMITS = {
  viscosity: { min: 0, max: 3, step: 0.05 },
  dyeFade: { min: 0.02, max: 3, step: 0.02 },
  vorticity: { min: 0, max: 80, step: 1 },
  splatRadius: { min: 0.01, max: 0.12, step: 0.005 },
  iterations: { min: 4, max: 40, step: 1 },
  glow: { min: 0, max: 1, step: 0.05 },
} as const;

export interface Palette {
  id: PaletteId;
  name: string;
  stops: readonly string[];
}

export const PALETTES: readonly Palette[] = [
  { id: "smoke", name: "Smoke", stops: ["#e9eef8", "#a9b9d9", "#7889b3", "#cfd7ee"] },
  { id: "aurora", name: "Aurora", stops: ["#18f2a5", "#1fb6ff", "#6a5cff", "#d84dff"] },
  { id: "lava", name: "Lava", stops: ["#ff3b1f", "#ff8a1c", "#ffcf3d", "#ff2e63"] },
  { id: "signal", name: "Signal", stops: ["#7b52ff", "#ff795b", "#e5e94b", "#46e0d0"] },
];

export const COLOR_MODES: readonly { value: ColorMode; label: string }[] = [
  { value: "rainbow", label: "Rainbow" },
  { value: "palette", label: "Palette" },
  { value: "ink", label: "Ink" },
];

export const PRESET_OPTIONS: readonly { value: PresetId; label: string }[] = [
  { value: "smoke", label: "Smoke" },
  { value: "ink", label: "Ink" },
  { value: "aurora", label: "Aurora" },
  { value: "lava", label: "Lava" },
];

export const BG_DARK = "#14131c";
export const BG_PAPER = "#f1efe5";

export const DEFAULT_PARAMS: InkParams = {
  preset: "aurora",
  mode: "palette",
  palette: "aurora",
  inkColor: "#1b1a2e",
  viscosity: 0.15,
  dyeFade: 0.45,
  vorticity: 48,
  splatRadius: 0.06,
  iterations: 20,
  simRes: 256,
  dyeRes: 1024,
  glow: 0.7,
  paused: false,
  ambient: true,
};

/** What a preset sets. Quality (resolutions, iterations) and playback are left alone. */
export const PRESETS: Record<
  PresetId,
  Pick<
    InkParams,
    "mode" | "palette" | "inkColor" | "viscosity" | "dyeFade" | "vorticity" | "splatRadius" | "glow"
  >
> = {
  smoke: {
    mode: "palette",
    palette: "smoke",
    inkColor: "#1b1a2e",
    viscosity: 0.35,
    dyeFade: 0.4,
    vorticity: 34,
    splatRadius: 0.075,
    glow: 0.35,
  },
  ink: {
    mode: "ink",
    palette: "smoke",
    inkColor: "#1b1a2e",
    viscosity: 0.6,
    dyeFade: 0.12,
    vorticity: 18,
    splatRadius: 0.045,
    glow: 0,
  },
  aurora: {
    mode: "palette",
    palette: "aurora",
    inkColor: "#1b1a2e",
    viscosity: 0.15,
    dyeFade: 0.45,
    vorticity: 48,
    splatRadius: 0.06,
    glow: 0.7,
  },
  lava: {
    mode: "palette",
    palette: "lava",
    inkColor: "#1b1a2e",
    viscosity: 1.4,
    dyeFade: 0.4,
    vorticity: 8,
    splatRadius: 0.07,
    glow: 0.55,
  },
};

export function applyPreset(base: InkParams, id: PresetId): InkParams {
  return clampParams({ ...base, ...PRESETS[id], preset: id });
}

/* ───────── clamping ───────── */

function finite(n: unknown, fallback: number): number {
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}
function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}
function snap<T extends number>(n: number, allowed: readonly T[], fallback: T): T {
  if (!Number.isFinite(n)) return fallback;
  let best = allowed[0];
  for (const a of allowed) if (Math.abs(a - n) < Math.abs(best - n)) best = a;
  return best;
}

/** Normalises any partial or hostile input into a valid parameter set. */
export function clampParams(input: Partial<InkParams>, base: InkParams = DEFAULT_PARAMS): InkParams {
  const m = { ...base, ...input };
  const presetIds = PRESET_OPTIONS.map((o) => o.value);
  const modeIds = COLOR_MODES.map((o) => o.value);
  const paletteIds = PALETTES.map((p) => p.id);
  return {
    preset: presetIds.includes(m.preset) ? m.preset : base.preset,
    mode: modeIds.includes(m.mode) ? m.mode : base.mode,
    palette: paletteIds.includes(m.palette) ? m.palette : base.palette,
    inkColor: /^#[0-9a-f]{6}$/i.test(String(m.inkColor)) ? String(m.inkColor).toLowerCase() : base.inkColor,
    viscosity: clamp(finite(m.viscosity, base.viscosity), LIMITS.viscosity.min, LIMITS.viscosity.max),
    dyeFade: clamp(finite(m.dyeFade, base.dyeFade), LIMITS.dyeFade.min, LIMITS.dyeFade.max),
    vorticity: clamp(finite(m.vorticity, base.vorticity), LIMITS.vorticity.min, LIMITS.vorticity.max),
    splatRadius: clamp(finite(m.splatRadius, base.splatRadius), LIMITS.splatRadius.min, LIMITS.splatRadius.max),
    iterations: Math.round(clamp(finite(m.iterations, base.iterations), LIMITS.iterations.min, LIMITS.iterations.max)),
    simRes: snap(finite(m.simRes, base.simRes), SIM_RES, base.simRes),
    dyeRes: snap(finite(m.dyeRes, base.dyeRes), DYE_RES, base.dyeRes),
    glow: clamp(finite(m.glow, base.glow), LIMITS.glow.min, LIMITS.glow.max),
    paused: !!m.paused,
    ambient: !!m.ambient,
  };
}

/* ───────── environment ───────── */

export function isSoftwareRenderer(name: string | null | undefined): boolean {
  if (!name) return false;
  return /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render|microsoft basic/i.test(name);
}

/** Lower defaults for CPU-rendered GL so the simulation stays interactive. */
export function softwareDefaults(p: InkParams): InkParams {
  return clampParams({ ...p, simRes: 128, dyeRes: 256, iterations: Math.min(p.iterations, 14) }, p);
}

/** Simulation grid for a resolution that applies to the shorter side. */
export function simGrid(res: number, aspect: number): { w: number; h: number } {
  const a = Number.isFinite(aspect) && aspect > 0 ? clamp(aspect, 0.25, 4) : 1;
  const r = Math.max(8, Math.round(res));
  return a >= 1
    ? { w: Math.round(r * a), h: r }
    : { w: r, h: Math.round(r / a) };
}

export type TextureMode = "half" | "float";

/** Half-float first (fast and universally filterable), then 32-bit float, else null. */
export function pickTextureMode(probe: (m: TextureMode) => boolean): TextureMode | null {
  for (const m of ["half", "float"] as const) {
    let ok = false;
    try {
      ok = probe(m);
    } catch {
      ok = false;
    }
    if (ok) return m;
  }
  return null;
}

/* ───────── colour ───────── */

export function hexToRgb(hex: string, fallback: RGB = [1, 1, 1]): RGB {
  let h = String(hex).trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) return fallback;
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex(c: RGB): string {
  return (
    "#" +
    c
      .map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

export function hsvToRgb(h: number, s: number, v: number): RGB {
  const hh = (((h % 1) + 1) % 1) * 6;
  const i = Math.floor(hh);
  const f = hh - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

export function paletteById(id: PaletteId): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}

/** Smooth, cyclic sample through a palette's stops. `t` wraps, so any real number works. */
export function paletteSample(palette: Palette, t: number): RGB {
  const stops = palette.stops.map((s) => hexToRgb(s));
  const n = stops.length;
  const x = (((t % 1) + 1) % 1) * n;
  const i = Math.floor(x);
  const f = x - i;
  const e = f * f * (3 - 2 * f);
  const a = stops[i % n];
  const b = stops[(i + 1) % n];
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
}

/** Beer-Lambert absorption per channel for an ink colour: transmittance = exp(-density * this). */
export function inkAbsorption(hex: string): RGB {
  const c = hexToRgb(hex, [0.1, 0.1, 0.18]);
  return [
    -Math.log(clamp(c[0], 0.03, 1)),
    -Math.log(clamp(c[1], 0.03, 1)),
    -Math.log(clamp(c[2], 0.03, 1)),
  ];
}

/** Per-distance and per-second phase advance, so colour travels along a stroke. */
export const PHASE_PER_DIST = 0.55;
export const PHASE_PER_SEC = 0.035;

/** The colour injected at a given phase, already in dye space for the active mode. */
export function dyeColor(p: Pick<InkParams, "mode" | "palette" | "inkColor">, phase: number): RGB {
  switch (p.mode) {
    case "rainbow":
      return hsvToRgb(phase, 0.85, 1);
    case "ink":
      return inkAbsorption(p.inkColor);
    default:
      return paletteSample(paletteById(p.palette), phase);
  }
}

export function displayConfig(p: Pick<InkParams, "mode" | "glow">) {
  const mono = p.mode === "ink";
  return { mono, glow: mono ? 0 : p.glow };
}

/* ───────── choreography ───────── */

export function bezier(p: readonly [XY, XY, XY, XY], t: number): XY {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [
    a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0],
    a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1],
  ];
}

export function easeInOut(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export interface GhostSpec {
  /** Seconds before the invisible hand starts. */
  delay: number;
  duration: number;
  /** Cubic Bezier control points in stage coordinates, y up, 0 to 1. */
  path: readonly [XY, XY, XY, XY];
  /** Starting colour phase. */
  phase: number;
}

/** Three invisible hands that paint the first two seconds, so the stage is alive on arrival. */
export function openingGhosts(): GhostSpec[] {
  return [
    { delay: 0.0, duration: 1.5, path: [[0.12, 0.3], [0.36, 0.9], [0.62, 0.08], [0.88, 0.62]], phase: 0.02 },
    { delay: 0.22, duration: 1.6, path: [[0.88, 0.78], [0.62, 0.22], [0.36, 0.95], [0.14, 0.52]], phase: 0.36 },
    { delay: 0.55, duration: 1.4, path: [[0.5, 0.1], [0.18, 0.42], [0.82, 0.58], [0.5, 0.92]], phase: 0.68 },
  ];
}

/** A slow wandering path for the idle hand. Always inside the stage. */
export function idlePath(t: number): XY {
  return [
    0.5 + 0.34 * Math.sin(t * 0.43 + 0.6) + 0.08 * Math.sin(t * 1.31),
    0.5 + 0.3 * Math.sin(t * 0.57 + 2.1) + 0.07 * Math.cos(t * 1.07),
  ];
}

/** A random sweeping stroke for the idle hand. `rand` returns [0, 1), so it can be seeded. */
export function sweepPath(rand: () => number): Pick<GhostSpec, "path" | "duration"> {
  const pt = (): XY => [0.1 + rand() * 0.8, 0.1 + rand() * 0.8];
  const a = pt();
  let b = pt();
  for (let i = 0; i < 8 && Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.45; i++) b = pt();
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.45) b = [a[0] < 0.5 ? 0.88 : 0.12, a[1] < 0.5 ? 0.88 : 0.12];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const lim = (v: number): number => Math.min(0.95, Math.max(0.05, v));
  const bend = (t: number): XY => {
    const o = (rand() - 0.5) * 0.7;
    return [lim(a[0] + dx * t + nx * o), lim(a[1] + dy * t + ny * o)];
  };
  return { path: [a, bend(0.33), bend(0.66), b], duration: 1.0 + len * 0.9 };
}
