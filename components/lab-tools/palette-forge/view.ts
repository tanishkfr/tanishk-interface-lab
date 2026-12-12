/**
 * Pure helpers for the stage: contrast level labels, number formatting and the
 * geometry of the lightness × chroma plane. Kept free of React so node:test
 * can cover them.
 */
import {
  hexToOklch,
  maxChromaInGamut,
  type Oklch,
  type WcagLevels,
} from "./color.ts";

export type Level = "aaa" | "aa" | "large" | "fail";

export function levelOf(levels: WcagLevels): Level {
  if (levels.aaa) return "aaa";
  if (levels.aa) return "aa";
  if (levels.aaLarge) return "large";
  return "fail";
}

export const LEVEL_LABEL: Record<Level, string> = {
  aaa: "AAA",
  aa: "AA",
  large: "AA Large",
  fail: "Fail",
};

/** Compact pill text for a swatch column, where space is tight. */
export const LEVEL_SHORT: Record<Level, string> = {
  aaa: "AAA",
  aa: "AA",
  large: "Large",
  fail: "Fail",
};

export function formatRatio(ratio: number): string {
  return ratio >= 10 ? ratio.toFixed(1) : ratio.toFixed(2);
}

export function formatLc(lc: number): string {
  const rounded = Math.round(lc);
  return `${rounded > 0 ? "+" : ""}${rounded}`;
}

export type LchText = { l: string; c: string; h: string };

/** L as a 0–100 figure, C to three places, H in degrees. */
export function lchText(lch: Oklch): LchText {
  return {
    l: (lch.l * 100).toFixed(1),
    c: lch.c.toFixed(3),
    h: lch.c < 0.004 ? "—" : lch.h.toFixed(0),
  };
}

/** Largest chroma the plane draws; sRGB tops out near 0.32. */
export const PLANE_CMAX = 0.37;

export type PlaneBox = { width: number; height: number; padL: number; padR: number; padT: number; padB: number };

export function planePoint(
  l: number,
  c: number,
  box: PlaneBox,
): { x: number; y: number } {
  const innerW = box.width - box.padL - box.padR;
  const innerH = box.height - box.padT - box.padB;
  const cx = Math.min(1, Math.max(0, c / PLANE_CMAX));
  const ly = Math.min(1, Math.max(0, l));
  // Rounded so server and client markup agree despite float differences in Math.
  return {
    x: Math.round((box.padL + cx * innerW) * 100) / 100,
    y: Math.round((box.padT + (1 - ly) * innerH) * 100) / 100,
  };
}

/** The sRGB gamut boundary at a hue as `samples + 1` (l, c) pairs, dark to light. */
export function gamutEdge(
  hue: number,
  samples = 48,
): { l: number; c: number }[] {
  return Array.from({ length: samples + 1 }, (_, i) => {
    const l = i / samples;
    return { l, c: Math.min(PLANE_CMAX, maxChromaInGamut(l, hue)) };
  });
}

/** Signed shortest rotation from one hue to another, in (-180, 180]. */
export function hueDelta(from: number, to: number): number {
  let d = (((to - from) % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

export function lerpHue(from: number, to: number, t: number): number {
  return (((from + hueDelta(from, to) * t) % 360) + 360) % 360;
}

/** Hue of a hex colour; neutrals fall back to the supplied hue so the plane holds still. */
export function hueOfHex(hex: string, fallback: number): number {
  const lch = hexToOklch(hex);
  return lch.c < 0.006 ? fallback : lch.h;
}

/** Fractions of the ramp's steps that were pulled back into sRGB. */
export function clippedCount(steps: { clipped: boolean }[]): number {
  return steps.reduce((n, s) => n + (s.clipped ? 1 : 0), 0);
}
