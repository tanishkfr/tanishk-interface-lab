/** Shared constants, view settings and layout maths. Pure, no DOM. */

/** Longest side, in pixels, that a picture is scaled down to. */
export const MAX_IMAGE = 1600;
/** Longest side of the depth grid the brush paints on. */
export const DEPTH_MAX = 800;
/** Largest file we try to decode, in bytes. */
export const MAX_FILE_BYTES = 40 * 1024 * 1024;
/** Decoded images beyond this many pixels are refused rather than risking the tab. */
export const MAX_PIXELS = 120_000_000;

export interface Size {
  w: number;
  h: number;
}

/** Scales (w, h) down so the longest side is at most `max`. Never scales up. */
export function fitSize(w: number, h: number, max: number): Size {
  if (!(w > 0) || !(h > 0)) return { w: 1, h: 1 };
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export interface ViewParams {
  /** 0..1, how far the camera travels. */
  parallax: number;
  /** 0.3..2, how deep the world is (relief contrast). */
  depthScale: number;
  /** 0..1, the depth that stays sharp and still. */
  focus: number;
  /** 0..1 */
  fog: number;
  /** 0..1 */
  dof: number;
  fogColor: string;
  autoOrbit: boolean;
  lightSweep: boolean;
}

export const DEFAULT_VIEW: ViewParams = {
  parallax: 0.6,
  depthScale: 1,
  focus: 0.52,
  fog: 0.5,
  dof: 0.32,
  fogColor: "#f0b8a0",
  autoOrbit: true,
  lightSweep: true,
};

export const LIMITS = {
  parallax: { min: 0, max: 1, step: 0.01 },
  depthScale: { min: 0.3, max: 2, step: 0.01 },
  focus: { min: 0, max: 1, step: 0.005 },
  fog: { min: 0, max: 1, step: 0.01 },
  dof: { min: 0, max: 1, step: 0.01 },
} as const;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function isHexColor(s: unknown): s is string {
  return typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s);
}

export function clampView(v: Partial<ViewParams>): ViewParams {
  const d = DEFAULT_VIEW;
  const num = (x: unknown, fallback: number) =>
    typeof x === "number" && Number.isFinite(x) ? x : fallback;
  return {
    parallax: clamp(num(v.parallax, d.parallax), LIMITS.parallax.min, LIMITS.parallax.max),
    depthScale: clamp(num(v.depthScale, d.depthScale), LIMITS.depthScale.min, LIMITS.depthScale.max),
    focus: clamp(num(v.focus, d.focus), 0, 1),
    fog: clamp(num(v.fog, d.fog), 0, 1),
    dof: clamp(num(v.dof, d.dof), 0, 1),
    fogColor: isHexColor(v.fogColor) ? v.fogColor : d.fogColor,
    autoOrbit: typeof v.autoOrbit === "boolean" ? v.autoOrbit : d.autoOrbit,
    lightSweep: typeof v.lightSweep === "boolean" ? v.lightSweep : d.lightSweep,
  };
}

/** Fraction of the image width the nearest layer travels at full look and parallax 1. */
export const MAX_SHIFT = 0.05;

/** Camera travel in image-uv units for a given parallax setting. */
export function shiftUnits(parallax: number): number {
  return clamp(parallax, 0, 1) * MAX_SHIFT;
}

/**
 * Image-space offset for a look vector in -1..1 (screen y down). The y component is
 * scaled by the aspect ratio so the camera moves the same pixel distance both ways.
 */
export function lookOffset(
  lookX: number,
  lookY: number,
  parallax: number,
  imgAspect: number,
): [number, number] {
  const s = shiftUnits(parallax);
  return [lookX * s, lookY * s * imgAspect];
}

/**
 * Cover-fit of an image into a canvas, with a little zoom so parallax never shows an edge.
 * Returns [scaleX, scaleY, offsetX, offsetY]: imageUv = (screenUv - 0.5) * scale + 0.5 + offset,
 * where screenUv has y pointing down.
 */
export function coverFit(
  canvasW: number,
  canvasH: number,
  imgW: number,
  imgH: number,
  zoom: number,
): [number, number, number, number] {
  const sa = canvasW / Math.max(canvasH, 1);
  const ia = imgW / Math.max(imgH, 1);
  let sx = 1;
  let sy = 1;
  if (sa > ia) sy = ia / sa;
  else sx = sa / ia;
  const z = Math.max(zoom, 1);
  return [sx / z, sy / z, 0, 0];
}

/** Zoom that hides the image edge for the largest camera travel. */
export function edgeZoom(parallax: number, depthScale: number): number {
  return 1 + shiftUnits(parallax) * 1.55 * clamp(depthScale, 0.3, 2) * 0.6 + 0.02;
}

/** Aspect ratio for the stage: follows the picture, kept inside a friendly range. */
export function stageRatioFor(w: number, h: number): string {
  const a = clamp(w / Math.max(h, 1), 0.8, 2);
  return `${Math.round(a * 1000)} / 1000`;
}

/** Parses "#rrggbb" to 0..1 floats. */
export function hexToRgb01(hex: string): [number, number, number] {
  const h = isHexColor(hex) ? hex : DEFAULT_VIEW.fogColor;
  return [
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) =>
    Math.round(clamp(n, 0, 255)).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}
