/**
 * Surface Lab's data model: the surface spec, its guards, preset library and
 * the interpolation used when a preset morphs the current surface.
 *
 * Pure: no React, no DOM. Everything here is covered by node:test.
 */

import { mixColor, normalizeHex } from "./color.ts";
import type { ShadowLayer } from "./smooth-shadow.ts";

export type ElementKind = "card" | "button" | "input" | "avatar";
export type BackdropKind = "paper" | "ink" | "mesh" | "photo";

export const ELEMENT_KINDS: readonly ElementKind[] = [
  "card",
  "button",
  "input",
  "avatar",
];

export const BACKDROPS: readonly BackdropKind[] = [
  "paper",
  "ink",
  "mesh",
  "photo",
];

export const KIND_LABEL: Record<ElementKind, string> = {
  card: "Card",
  button: "Button",
  input: "Input",
  avatar: "Avatar",
};

export const BACKDROP_LABEL: Record<BackdropKind, string> = {
  paper: "Paper",
  ink: "Ink",
  mesh: "Mesh",
  photo: "Photo",
};

export type SurfaceSpec = {
  kind: ElementKind;
  backdrop: BackdropKind;
  width: number;
  height: number;
  radius: number;
  squircle: boolean;
  /** Superellipse exponent, 2 (circle corner) … 5 (iOS-squircle-ish). */
  squircleN: number;
  compare: boolean;
  background: string;
  ink: string;
  layers: ShadowLayer[];
  elevation: number;
  /** True while the layer stack is still the generator's output. */
  smooth: boolean;
  glass: boolean;
  glassBlur: number;
  glassSat: number;
  glassTint: string;
  glassTintOpacity: number;
  borderOn: boolean;
  borderWidth: number;
  borderAngle: number;
  borderFrom: string;
  borderTo: string;
  borderOpacity: number;
  /** 0 keeps both gradient stops opaque, 1 makes the second stop vanish. */
  borderFade: number;
  highlight: number;
  grain: number;
};

export type SizeBounds = {
  minW: number;
  maxW: number;
  minH: number;
  maxH: number;
  width: number;
  height: number;
  radius: number;
};

export const SIZE_BOUNDS: Record<ElementKind, SizeBounds> = {
  card: { minW: 280, maxW: 560, minH: 190, maxH: 400, width: 420, height: 268, radius: 34 },
  button: { minW: 140, maxW: 420, minH: 48, maxH: 140, width: 240, height: 68, radius: 22 },
  input: { minW: 220, maxW: 560, minH: 44, maxH: 120, width: 420, height: 64, radius: 18 },
  avatar: { minW: 72, maxW: 320, minH: 72, maxH: 320, width: 148, height: 148, radius: 38 },
};

export const MAX_LAYERS = 6;

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

const num = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const bool = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : fallback;

const hex = (value: unknown, fallback: string) =>
  (typeof value === "string" ? normalizeHex(value) : null) ?? fallback;

const layer = (
  x: number,
  y: number,
  blur: number,
  spread: number,
  color: string,
  opacity: number,
  inset = false,
): ShadowLayer => ({ x, y, blur, spread, color, opacity, inset });

function baseSpec(): SurfaceSpec {
  return {
    kind: "card",
    backdrop: "mesh",
    width: 420,
    height: 268,
    radius: 34,
    squircle: true,
    squircleN: 4.2,
    compare: false,
    background: "#f8f6ef",
    ink: "#23241f",
    layers: [
      layer(0, 2, 4, 0, "#1b1d19", 0.05),
      layer(0, 16, 32, -6, "#1b1d19", 0.1),
      layer(0, 40, 80, -24, "#1b1d19", 0.16),
    ],
    elevation: 12,
    smooth: false,
    glass: false,
    glassBlur: 24,
    glassSat: 160,
    glassTint: "#ffffff",
    glassTintOpacity: 0.22,
    borderOn: true,
    borderWidth: 1,
    borderAngle: 135,
    borderFrom: "#ffffff",
    borderTo: "#e8e2d2",
    borderOpacity: 0.9,
    borderFade: 0.5,
    highlight: 0.5,
    grain: 0.05,
  };
}

export function createDefaultSpec(): SurfaceSpec {
  return baseSpec();
}

export type SurfacePreset = {
  id: string;
  name: string;
  /** Only the fields the preset owns; kind, backdrop and size stay put. */
  values: Partial<SurfaceSpec>;
};

export const PRESETS: readonly SurfacePreset[] = [
  {
    id: "floating",
    name: "Floating",
    values: {
      background: "#f8f6ef",
      ink: "#23241f",
      radius: 34,
      squircle: true,
      squircleN: 4.2,
      layers: [
        layer(0, 2, 4, 0, "#1b1d19", 0.05),
        layer(0, 16, 32, -6, "#1b1d19", 0.1),
        layer(0, 40, 80, -24, "#1b1d19", 0.16),
      ],
      elevation: 12,
      smooth: false,
      glass: false,
      borderOn: true,
      borderWidth: 1,
      borderAngle: 135,
      borderFrom: "#ffffff",
      borderTo: "#e8e2d2",
      borderOpacity: 0.9,
      borderFade: 0.5,
      highlight: 0.5,
      grain: 0.05,
    },
  },
  {
    id: "soft",
    name: "Soft UI",
    values: {
      background: "#f7f5ee",
      ink: "#2b2c26",
      radius: 32,
      squircle: true,
      squircleN: 3.4,
      layers: [
        layer(0, 1, 2, 0, "#1b1d19", 0.04),
        layer(0, 6, 14, -2, "#1b1d19", 0.07),
        layer(0, 18, 38, -10, "#1b1d19", 0.07),
      ],
      elevation: 8,
      smooth: false,
      glass: false,
      borderOn: true,
      borderWidth: 1,
      borderAngle: 135,
      borderFrom: "#ffffff",
      borderTo: "#dedacb",
      borderOpacity: 0.9,
      borderFade: 0.35,
      highlight: 0.65,
      grain: 0.035,
    },
  },
  {
    id: "neumorph",
    name: "Neumorph",
    values: {
      background: "#e7e9e2",
      ink: "#33362e",
      radius: 36,
      squircle: true,
      squircleN: 4,
      layers: [
        layer(-8, -8, 20, 0, "#ffffff", 0.9),
        layer(10, 12, 26, -4, "#2a2e24", 0.22),
        layer(0, 1, 0, 0, "#ffffff", 0.55),
      ],
      elevation: 10,
      smooth: false,
      glass: false,
      borderOn: false,
      borderWidth: 1,
      borderAngle: 135,
      borderFrom: "#ffffff",
      borderTo: "#ffffff",
      borderOpacity: 0.6,
      borderFade: 0.5,
      highlight: 0.85,
      grain: 0.03,
    },
  },
  {
    id: "glass",
    name: "Glass",
    values: {
      background: "#f4f1e7",
      ink: "#1d1f1a",
      radius: 30,
      squircle: true,
      squircleN: 3.6,
      layers: [
        layer(0, 12, 32, -6, "#141711", 0.12),
        layer(0, 30, 64, -16, "#141711", 0.1),
      ],
      elevation: 14,
      smooth: false,
      glass: true,
      glassBlur: 28,
      glassSat: 185,
      glassTint: "#ffffff",
      glassTintOpacity: 0.2,
      borderOn: true,
      borderWidth: 1,
      borderAngle: 135,
      borderFrom: "#ffffff",
      borderTo: "#ffffff",
      borderOpacity: 0.9,
      borderFade: 0.55,
      highlight: 0.7,
      grain: 0.04,
    },
  },
  {
    id: "crisp",
    name: "Crisp",
    values: {
      background: "#fbfaf5",
      ink: "#20211c",
      radius: 14,
      squircle: false,
      squircleN: 2.6,
      layers: [
        layer(0, 1, 2, 0, "#141711", 0.07),
        layer(0, 2, 6, -1, "#141711", 0.05),
      ],
      elevation: 3,
      smooth: false,
      glass: false,
      borderOn: true,
      borderWidth: 1,
      borderAngle: 135,
      borderFrom: "#1f201c",
      borderTo: "#1f201c",
      borderOpacity: 0.14,
      borderFade: 0,
      highlight: 0.3,
      grain: 0,
    },
  },
  {
    id: "pressed",
    name: "Pressed",
    values: {
      background: "#f1efe6",
      ink: "#2c2d27",
      radius: 24,
      squircle: true,
      squircleN: 3.2,
      layers: [
        layer(0, 2, 4, 0, "#1b1d19", 0.1, true),
        layer(0, 12, 20, -8, "#1b1d19", 0.1, true),
        layer(0, 1, 0, 0, "#ffffff", 0.85),
      ],
      elevation: 0,
      smooth: false,
      glass: false,
      borderOn: true,
      borderWidth: 1,
      borderAngle: 135,
      borderFrom: "#cfcabc",
      borderTo: "#b7b19f",
      borderOpacity: 0.55,
      borderFade: 0.2,
      highlight: 0.1,
      grain: 0.03,
    },
  },
];

export function presetById(id: string): SurfacePreset | undefined {
  return PRESETS.find((p) => p.id === id);
}

export function clampSize(kind: ElementKind, width: number, height: number) {
  const b = SIZE_BOUNDS[kind];
  return {
    width: Math.round(clamp(width, b.minW, b.maxW)),
    height: Math.round(clamp(height, b.minH, b.maxH)),
  };
}

function sanitizeLayer(raw: unknown, fallback: ShadowLayer): ShadowLayer {
  if (!raw || typeof raw !== "object") return { ...fallback };
  const l = raw as Partial<ShadowLayer>;
  return {
    x: Math.round(clamp(num(l.x, fallback.x), -120, 120)),
    y: Math.round(clamp(num(l.y, fallback.y), -120, 120)),
    blur: Math.round(clamp(num(l.blur, fallback.blur), 0, 160)),
    spread: Math.round(clamp(num(l.spread, fallback.spread), -80, 80)),
    color: hex(l.color, fallback.color),
    opacity: clamp(num(l.opacity, fallback.opacity), 0, 1),
    inset: bool(l.inset, fallback.inset),
  };
}

/**
 * Coerces anything (stored JSON, a preset merge, an interpolated frame) into a
 * spec the renderer and serialisers can trust.
 */
export function normalizeSpec(input: Partial<SurfaceSpec> = {}): SurfaceSpec {
  const d = baseSpec();
  const kind = ELEMENT_KINDS.includes(input.kind as ElementKind)
    ? (input.kind as ElementKind)
    : d.kind;
  const backdrop = BACKDROPS.includes(input.backdrop as BackdropKind)
    ? (input.backdrop as BackdropKind)
    : d.backdrop;
  const bounds = SIZE_BOUNDS[kind];
  const size = clampSize(
    kind,
    num(input.width, bounds.width),
    num(input.height, bounds.height),
  );
  const fallbackLayers = d.layers;

  let layers: ShadowLayer[];
  if (Array.isArray(input.layers)) {
    layers = input.layers
      .slice(0, MAX_LAYERS)
      .map((l, i) => sanitizeLayer(l, fallbackLayers[i] ?? fallbackLayers[0]));
  } else {
    layers = fallbackLayers.map((l) => ({ ...l }));
  }

  return {
    kind,
    backdrop,
    width: size.width,
    height: size.height,
    radius: Math.round(
      clamp(num(input.radius, bounds.radius), 0, Math.min(120, Math.min(size.width, size.height) / 2)),
    ),
    squircle: bool(input.squircle, d.squircle),
    squircleN: Math.round(clamp(num(input.squircleN, d.squircleN), 2, 5) * 10) / 10,
    compare: bool(input.compare, d.compare),
    background: hex(input.background, d.background),
    ink: hex(input.ink, d.ink),
    layers,
    elevation: Math.round(clamp(num(input.elevation, d.elevation), 0, 24)),
    smooth: bool(input.smooth, d.smooth),
    glass: bool(input.glass, d.glass),
    glassBlur: Math.round(clamp(num(input.glassBlur, d.glassBlur), 0, 48)),
    glassSat: Math.round(clamp(num(input.glassSat, d.glassSat), 100, 220)),
    glassTint: hex(input.glassTint, d.glassTint),
    glassTintOpacity: clamp(num(input.glassTintOpacity, d.glassTintOpacity), 0, 0.9),
    borderOn: bool(input.borderOn, d.borderOn),
    borderWidth: clamp(num(input.borderWidth, d.borderWidth), 0.5, 4),
    borderAngle: Math.round(clamp(num(input.borderAngle, d.borderAngle), 0, 360)),
    borderFrom: hex(input.borderFrom, d.borderFrom),
    borderTo: hex(input.borderTo, d.borderTo),
    borderOpacity: clamp(num(input.borderOpacity, d.borderOpacity), 0, 1),
    borderFade: clamp(num(input.borderFade, d.borderFade), 0, 1),
    highlight: clamp(num(input.highlight, d.highlight), 0, 1),
    grain: Math.round(clamp(num(input.grain, d.grain), 0, 0.2) * 1000) / 1000,
  };
}

/** Merges a preset's values over a live spec and re-validates the result. */
export function mergePreset(spec: SurfaceSpec, presetId: string): SurfaceSpec {
  const preset = presetById(presetId);
  if (!preset) return spec;
  return normalizeSpec({ ...spec, ...preset.values });
}

/** Resizes a spec to a new element kind's natural size. */
export function specForKind(spec: SurfaceSpec, kind: ElementKind): SurfaceSpec {
  const b = SIZE_BOUNDS[kind];
  return normalizeSpec({
    ...spec,
    kind,
    width: b.width,
    height: b.height,
    radius: b.radius,
  });
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function lerpLayers(
  a: readonly ShadowLayer[],
  b: readonly ShadowLayer[],
  t: number,
): ShadowLayer[] {
  const count = Math.max(a.length, b.length);
  const out: ShadowLayer[] = [];
  for (let i = 0; i < count; i += 1) {
    const target = b[i] ?? (a[i] ? { ...a[i], opacity: 0 } : null);
    const source = a[i] ?? (b[i] ? { ...b[i], opacity: 0 } : null);
    if (!target || !source) continue;
    out.push({
      x: Math.round(lerp(source.x, target.x, t)),
      y: Math.round(lerp(source.y, target.y, t)),
      blur: Math.round(lerp(source.blur, target.blur, t)),
      spread: Math.round(lerp(source.spread, target.spread, t)),
      color: mixColor(source.color, target.color, t),
      opacity: lerp(source.opacity, target.opacity, t),
      inset: t < 0.5 ? source.inset : target.inset,
    });
  }
  return out;
}

/**
 * Interpolates two specs for a preset morph. Structural switches (kind,
 * backdrop, squircle/glass on-off) land at the halfway point; numbers and
 * colours interpolate continuously. t = 0 and t = 1 return the inputs exactly.
 */
export function lerpSpec(a: SurfaceSpec, b: SurfaceSpec, t: number): SurfaceSpec {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const structural = t >= 0.5;
  return {
    kind: structural ? b.kind : a.kind,
    backdrop: structural ? b.backdrop : a.backdrop,
    width: lerp(a.width, b.width, t),
    height: lerp(a.height, b.height, t),
    radius: lerp(a.radius, b.radius, t),
    squircle: structural ? b.squircle : a.squircle,
    squircleN: lerp(a.squircleN, b.squircleN, t),
    compare: structural ? b.compare : a.compare,
    background: mixColor(a.background, b.background, t),
    ink: mixColor(a.ink, b.ink, t),
    layers: lerpLayers(a.layers, b.layers, t),
    elevation: lerp(a.elevation, b.elevation, t),
    smooth: structural ? b.smooth : a.smooth,
    glass: structural ? b.glass : a.glass,
    glassBlur: lerp(a.glassBlur, b.glassBlur, t),
    glassSat: lerp(a.glassSat, b.glassSat, t),
    glassTint: mixColor(a.glassTint, b.glassTint, t),
    glassTintOpacity: lerp(a.glassTintOpacity, b.glassTintOpacity, t),
    borderOn: structural ? b.borderOn : a.borderOn,
    borderWidth: lerp(a.borderWidth, b.borderWidth, t),
    borderAngle: lerp(a.borderAngle, b.borderAngle, t),
    borderFrom: mixColor(a.borderFrom, b.borderFrom, t),
    borderTo: mixColor(a.borderTo, b.borderTo, t),
    borderOpacity: lerp(a.borderOpacity, b.borderOpacity, t),
    borderFade: lerp(a.borderFade, b.borderFade, t),
    highlight: lerp(a.highlight, b.highlight, t),
    grain: lerp(a.grain, b.grain, t),
  };
}
