/**
 * Audio Terrain: settings, limits, the four themes and the renderer-quality tiers.
 * Pure, so clamping and the quality rules are covered by node:test.
 */
import { clamp } from "./spectrum.ts";

export type ThemeId = "synthwave" | "mono" | "aurora" | "topo";
export type SourceId = "synth" | "mic" | "file";

export interface TerrainParams {
  theme: ThemeId;
  /** Height multiplier. */
  height: number;
  /** Smoothing 0..1 (0 snappy, 1 liquid). */
  smoothing: number;
  /** Flight speed multiplier. */
  speed: number;
  /** Fog density 0..1. */
  fog: number;
  /** Wireframe (0) to solid (1) mix. */
  solid: number;
  /** Line width in CSS pixels. */
  lineWidth: number;
  /** Input gain on the spectrum. */
  reactivity: number;
  /** Output volume for the synth and files, 0..1. */
  volume: number;
}

export const LIMITS = {
  height: { min: 0.3, max: 2.4, step: 0.05 },
  smoothing: { min: 0, max: 1, step: 0.01 },
  speed: { min: 0.2, max: 2.5, step: 0.05 },
  fog: { min: 0, max: 1, step: 0.01 },
  solid: { min: 0, max: 1, step: 0.01 },
  lineWidth: { min: 0.5, max: 4, step: 0.1 },
  reactivity: { min: 0.3, max: 2.5, step: 0.05 },
  volume: { min: 0, max: 1, step: 0.01 },
} as const;

export const DEFAULT_PARAMS: TerrainParams = {
  theme: "synthwave",
  height: 1,
  smoothing: 0.42,
  speed: 1,
  fog: 0.5,
  solid: 0.4,
  lineWidth: 1.3,
  reactivity: 1,
  volume: 0.7,
};

export const THEME_IDS: readonly ThemeId[] = ["synthwave", "mono", "aurora", "topo"];

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === "string" && (THEME_IDS as readonly string[]).includes(v);
}

export function clampParams(p: Partial<TerrainParams>, base: TerrainParams = DEFAULT_PARAMS): TerrainParams {
  const num = (k: keyof typeof LIMITS) => {
    const raw = p[k];
    const v = typeof raw === "number" && Number.isFinite(raw) ? raw : base[k];
    return clamp(v, LIMITS[k].min, LIMITS[k].max);
  };
  return {
    theme: isThemeId(p.theme) ? p.theme : base.theme,
    height: num("height"),
    smoothing: num("smoothing"),
    speed: num("speed"),
    fog: num("fog"),
    solid: num("solid"),
    lineWidth: num("lineWidth"),
    reactivity: num("reactivity"),
    volume: num("volume"),
  };
}

export interface Theme {
  id: ThemeId;
  label: string;
  /** Sky from zenith to horizon, linear in the shader. */
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  /** Ground fill at the valley floor and on the peaks. */
  groundLow: string;
  groundHigh: string;
  /** Line colours: valley, peak, and the flash colour on a beat. */
  lineLow: string;
  lineHigh: string;
  lineHot: string;
  /** Sun colours (top, bottom) or the moon for themes without one. */
  sunTop: string;
  sunBottom: string;
  sun: "bands" | "disc" | "moon" | "none";
  sunSize: number;
  starColor: string;
  starAmount: number;
  aurora: boolean;
  /** Contour lines of height instead of the wire grid. */
  contour: boolean;
  /** Bloom strength on hardware renderers. */
  bloom: number;
  /** Accent for the HUD and spectrum strip on the stage. */
  accent: string;
}

export const THEMES: Record<ThemeId, Theme> = {
  synthwave: {
    id: "synthwave",
    label: "Synthwave",
    skyTop: "#0a0420",
    skyMid: "#3a0f63",
    skyHorizon: "#ff3e9a",
    groundLow: "#0b0420",
    groundHigh: "#2a0a4a",
    lineLow: "#ff2fa6",
    lineHigh: "#35e6ff",
    lineHot: "#fff1fb",
    sunTop: "#ffe94a",
    sunBottom: "#ff2f8f",
    sun: "bands",
    sunSize: 0.13,
    starColor: "#f6e9ff",
    starAmount: 1,
    aurora: false,
    contour: false,
    bloom: 0.95,
    accent: "#35e6ff",
  },
  mono: {
    id: "mono",
    label: "Mono",
    skyTop: "#000000",
    skyMid: "#0b0b0c",
    skyHorizon: "#2a2a2c",
    groundLow: "#030303",
    groundHigh: "#101011",
    lineLow: "#8d8d90",
    lineHigh: "#ffffff",
    lineHot: "#ffffff",
    sunTop: "#ffffff",
    sunBottom: "#c9c9cc",
    sun: "disc",
    sunSize: 0.1,
    starColor: "#ffffff",
    starAmount: 0.8,
    aurora: false,
    contour: false,
    bloom: 0.55,
    accent: "#ffffff",
  },
  aurora: {
    id: "aurora",
    label: "Aurora",
    skyTop: "#020a14",
    skyMid: "#05202b",
    skyHorizon: "#0c4a52",
    groundLow: "#02070d",
    groundHigh: "#07252e",
    lineLow: "#1fd6a2",
    lineHigh: "#8f7bff",
    lineHot: "#e8fff6",
    sunTop: "#d9fff3",
    sunBottom: "#7ae8cf",
    sun: "moon",
    sunSize: 0.045,
    starColor: "#d7f4ff",
    starAmount: 1.25,
    aurora: true,
    contour: false,
    bloom: 0.85,
    accent: "#7ae8cf",
  },
  topo: {
    id: "topo",
    label: "Topo",
    skyTop: "#14201d",
    skyMid: "#3a4a3a",
    skyHorizon: "#d8c690",
    groundLow: "#1a2a24",
    groundHigh: "#5a5634",
    lineLow: "#d7c58a",
    lineHigh: "#f6f0d8",
    lineHot: "#ffffff",
    sunTop: "#fff4c8",
    sunBottom: "#f1c36a",
    sun: "disc",
    sunSize: 0.075,
    starColor: "#fff4d6",
    starAmount: 0.25,
    aurora: false,
    contour: true,
    bloom: 0.35,
    accent: "#f1c36a",
  },
};

export const THEME_OPTIONS = THEME_IDS.map((id) => ({ value: id, label: THEMES[id].label }));

/** True for CPU-rendered GL, which cannot afford the full-resolution scene. */
export function isSoftwareRenderer(name: string | null | undefined): boolean {
  if (!name) return false;
  return /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render|microsoft basic/i.test(name);
}

export interface Quality {
  /** Half-width in columns; the mesh has 2 * half + 1 columns. */
  half: number;
  rows: number;
  /** Max device pixel ratio for the canvas. */
  dpr: number;
  /** Extra render scale (1 = native). */
  scale: number;
  bloom: boolean;
  stars: number;
}

/** Geometry and render settings. Software GL gets a light mesh and a reduced render size. */
export function qualityFor(software: boolean, devicePixelRatio: number): Quality {
  if (software) return { half: 44, rows: 80, dpr: 1, scale: 0.62, bloom: false, stars: 160 };
  return {
    half: 96,
    rows: 150,
    dpr: clamp(devicePixelRatio || 1, 1, 2),
    scale: 1,
    bloom: true,
    stars: 520,
  };
}

/** World units flown per second at speed 1, and how far ahead the terrain reaches. */
export const WORLD_SPEED = 15;
export const TERRAIN_DEPTH = 132;
export const TERRAIN_WIDTH = 64;
/** Spectrum bins the terrain samples. Independent of mesh width. */
export const SPECTRUM_BINS = 96;

export const MAX_FILE_BYTES = 120 * 1024 * 1024;

/** Friendly message for a getUserMedia failure; `name` is the DOMException name. */
export function micErrorMessage(name: string | undefined, secure: boolean): { title: string; body: string } {
  if (!secure) {
    return {
      title: "The microphone needs a secure page.",
      body: "Browsers only allow microphone access on https or localhost. Open this page over https, or use the built-in synth or an audio file.",
    };
  }
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
    case "PermissionDeniedError":
      return {
        title: "Microphone access was blocked.",
        body: "Allow the microphone for this site in the address bar, then press Open the mic again. Nothing is recorded or sent anywhere.",
      };
    case "NotFoundError":
    case "OverconstrainedError":
    case "DevicesNotFoundError":
      return {
        title: "No microphone was found.",
        body: "Plug one in or pick an input in your system settings, then try again. The synth and audio files still work.",
      };
    case "NotReadableError":
    case "AbortError":
    case "TrackStartError":
      return {
        title: "The microphone is busy.",
        body: "Another app may be using it. Close it and press Open mic again.",
      };
    default:
      return {
        title: "The microphone could not be opened.",
        body: "Try again, or use the built-in synth or an audio file instead.",
      };
  }
}

/** Validates a dropped file before decoding. Returns an error message or null. */
export function fileProblem(file: { name: string; size: number; type: string }): string | null {
  if (file.size <= 0) return "That file is empty.";
  if (file.size > MAX_FILE_BYTES) {
    return `That file is ${Math.round(file.size / 1048576)} MB. Choose one under ${Math.round(MAX_FILE_BYTES / 1048576)} MB.`;
  }
  const okType = /^audio\//.test(file.type) || /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|webm|weba)$/i.test(file.name);
  if (!okType) return "That does not look like an audio file. Try an mp3, wav, ogg, m4a or flac.";
  return null;
}
