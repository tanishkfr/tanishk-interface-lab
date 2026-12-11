/**
 * Colour math for Palette Forge. Pure functions only so the same code runs in the
 * browser, in SSR and in node:test. Conventions:
 *   Rgb   — 8-bit sRGB channels, 0..255.
 *   Oklch — L in 0..1, C absolute (0..~0.37 in sRGB), H in degrees 0..360.
 * All conversions follow Björn Ottosson's OKLab reference implementation and use
 * D65 sRGB. Contrast is WCAG 2.2 (relative luminance) and APCA 0.1.9 (Lc).
 */

export type Rgb = { r: number; g: number; b: number };
export type Oklab = { l: number; a: number; b: number };
export type Oklch = { l: number; c: number; h: number };
export type LinearRgb = { r: number; g: number; b: number };

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Parses #rgb / #rrggbb (hash optional). Returns null for anything else. */
export function hexToRgb(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const raw = match[1];
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

export function rgbToHex(rgb: Rgb): string {
  const to = (v: number) =>
    Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0");
  return `#${to(rgb.r)}${to(rgb.g)}${to(rgb.b)}`;
}

/** Normalises any accepted hex spelling to #rrggbb, or null. */
export function normalizeHex(hex: string): string | null {
  const rgb = hexToRgb(hex);
  return rgb ? rgbToHex(rgb) : null;
}

const LINEAR_CUTOFF = 0.04045;

export function srgbToLinear(v: number): number {
  const x = clamp(v, 0, 1);
  return x <= LINEAR_CUTOFF ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(v: number): number {
  const x = clamp(v, 0, 1);
  return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
}

export function rgbToLinear(rgb: Rgb): LinearRgb {
  return {
    r: srgbToLinear(rgb.r / 255),
    g: srgbToLinear(rgb.g / 255),
    b: srgbToLinear(rgb.b / 255),
  };
}

/** Unclamped linear sRGB for a linear value tuple; may fall outside [0,1]. */
export function linearToRgb(linear: LinearRgb): Rgb {
  return {
    r: linearToSrgb(linear.r) * 255,
    g: linearToSrgb(linear.g) * 255,
    b: linearToSrgb(linear.b) * 255,
  };
}

export function linearToOklab({ r, g, b }: LinearRgb): Oklab {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  return {
    l: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function oklabToLinear({ l, a, b }: Oklab): LinearRgb {
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;
  return {
    r: 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    g: -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    b: -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  };
}

export function oklabToOklch({ l, a, b }: Oklab): Oklch {
  const c = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l, c, h: c < 1e-7 ? 0 : h };
}

export function oklchToOklab({ l, c, h }: Oklch): Oklab {
  const rad = (h * Math.PI) / 180;
  return { l, a: c * Math.cos(rad), b: c * Math.sin(rad) };
}

export function rgbToOklch(rgb: Rgb): Oklch {
  return oklabToOklch(linearToOklab(rgbToLinear(rgb)));
}

export function oklchToRgbRaw(lch: Oklch): Rgb {
  return linearToRgb(oklabToLinear(oklchToOklab(lch)));
}

export function hexToOklch(hex: string): Oklch {
  const rgb = hexToRgb(hex);
  if (!rgb) return { l: 0, c: 0, h: 0 };
  return rgbToOklch(rgb);
}

export function oklchToHex(lch: Oklch): string {
  return rgbToHex(oklchToRgbRaw(gamutMapOklch(lch)));
}

/** True when every linear sRGB channel sits inside [0, 1] (with tolerance). */
export function isInGamut(lch: Oklch, eps = 1e-5): boolean {
  const lin = oklabToLinear(oklchToOklab(lch));
  return (
    lin.r >= -eps &&
    lin.r <= 1 + eps &&
    lin.g >= -eps &&
    lin.g <= 1 + eps &&
    lin.b >= -eps &&
    lin.b <= 1 + eps
  );
}

/**
 * Largest chroma at this L/H that stays inside sRGB, found by binary search.
 * Keeps L and H exactly and only reduces chroma, which is the perceptually
 * correct way to bring a colour into gamut.
 */
export function maxChromaInGamut(l: number, h: number, eps = 1e-6): number {
  const lightness = clamp(l, 0, 1);
  if (lightness <= 0 || lightness >= 1) return 0;
  const probe = (c: number) => isInGamut({ l: lightness, c, h }, eps);
  let low = 0;
  let high = 0.5;
  if (probe(high)) return high;
  for (let i = 0; i < 28; i++) {
    const mid = (low + high) / 2;
    if (probe(mid)) low = mid;
    else high = mid;
  }
  return low;
}

/** Clamps L into range and chroma into sRGB. Hue is preserved. */
export function gamutMapOklch(lch: Oklch): Oklch {
  const l = clamp(lch.l, 0, 1);
  const h = ((lch.h % 360) + 360) % 360;
  const c = Math.max(0, lch.c);
  if (isInGamut({ l, c, h })) return { l, c, h };
  return { l, c: maxChromaInGamut(l, h), h };
}

/** `oklch(62.3% 0.142 31.5)` — L as a percentage, CSS Color 4 syntax. */
export function formatOklch(lch: Oklch, digits = 1): string {
  const l = (lch.l * 100).toFixed(digits);
  const c = lch.c.toFixed(3);
  const h = lch.h.toFixed(1);
  return `oklch(${l}% ${c} ${h})`;
}

/** Short label for dense UI: `62 · 0.142 · 31.5`. */
export function formatLchParts(lch: Oklch): string {
  return `${(lch.l * 100).toFixed(0)} · ${lch.c.toFixed(3)} · ${lch.h.toFixed(1)}`;
}

export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  return (
    0.2126 * srgbToLinear(rgb.r / 255) +
    0.7152 * srgbToLinear(rgb.g / 255) +
    0.0722 * srgbToLinear(rgb.b / 255)
  );
}

/** WCAG 2.2 contrast ratio, 1..21. Order independent. */
export function contrastRatio(aHex: string, bHex: string): number {
  const a = relativeLuminance(aHex);
  const b = relativeLuminance(bHex);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

export type WcagLevels = { aa: boolean; aaa: boolean; aaLarge: boolean };

export function wcagLevels(ratio: number): WcagLevels {
  return { aa: ratio >= 4.5, aaa: ratio >= 7, aaLarge: ratio >= 3 };
}

const APCA = {
  mainTRC: 2.4,
  rCo: 0.2126729,
  gCo: 0.7151522,
  bCo: 0.072175,
  normBG: 0.56,
  normTXT: 0.57,
  revTXT: 0.62,
  revBG: 0.65,
  blkThrs: 0.022,
  blkClmp: 1.414,
  scaleBoW: 1.14,
  scaleWoB: 1.14,
  loBoWoffset: 0.027,
  loWoBoffset: 0.027,
  deltaYmin: 0.0005,
  loClip: 0.1,
};

/** APCA 0.1.9 lightness contrast for text on background. Positive for dark text on light. */
export function apcaLc(textHex: string, bgHex: string): number {
  const y = (hex: string) => {
    const rgb = hexToRgb(hex) ?? { r: 0, g: 0, b: 0 };
    const lin = (v: number) => Math.pow(v / 255, APCA.mainTRC);
    let Y =
      APCA.rCo * lin(rgb.r) + APCA.gCo * lin(rgb.g) + APCA.bCo * lin(rgb.b);
    if (Y <= APCA.blkThrs) Y += Math.pow(APCA.blkThrs - Y, APCA.blkClmp);
    return Y;
  };
  const yText = y(textHex);
  const yBg = y(bgHex);
  if (Math.abs(yBg - yText) < APCA.deltaYmin) return 0;
  let out: number;
  if (yBg > yText) {
    const sapc =
      (Math.pow(yBg, APCA.normBG) - Math.pow(yText, APCA.normTXT)) *
      APCA.scaleBoW;
    out = sapc < APCA.loClip ? 0 : sapc - APCA.loBoWoffset;
  } else {
    const sapc =
      (Math.pow(yBg, APCA.revBG) - Math.pow(yText, APCA.revTXT)) *
      APCA.scaleWoB;
    out = sapc > -APCA.loClip ? 0 : sapc + APCA.loWoBoffset;
  }
  return out * 100;
}

/** Body-text APCA guideline used for badges (Lc 75 ≈ WCAG AA at 14px). */
export function apcaPass(lc: number, target = 75): boolean {
  return Math.abs(lc) >= target;
}

/** Black or white, whichever reads better on this fill. Always at least 4.58:1. */
export function pickTextOn(hex: string): "#000000" | "#ffffff" {
  return contrastRatio(hex, "#000000") >= contrastRatio(hex, "#ffffff")
    ? "#000000"
    : "#ffffff";
}

const HUE_NAMES: { h: number; name: string }[] = [
  { h: 8, name: "Crimson" },
  { h: 24, name: "Scarlet" },
  { h: 40, name: "Coral" },
  { h: 55, name: "Amber" },
  { h: 72, name: "Gold" },
  { h: 92, name: "Lime" },
  { h: 116, name: "Fern" },
  { h: 142, name: "Emerald" },
  { h: 168, name: "Jade" },
  { h: 190, name: "Teal" },
  { h: 210, name: "Cyan" },
  { h: 230, name: "Sky" },
  { h: 250, name: "Azure" },
  { h: 270, name: "Indigo" },
  { h: 292, name: "Violet" },
  { h: 314, name: "Orchid" },
  { h: 334, name: "Fuchsia" },
  { h: 352, name: "Rose" },
];

const NEUTRAL_NAMES: { min: number; name: string }[] = [
  { min: 0.9, name: "Paper" },
  { min: 0.72, name: "Mist" },
  { min: 0.5, name: "Stone" },
  { min: 0.28, name: "Slate" },
  { min: 0, name: "Ink" },
];

/** A readable colour name from hue (or lightness when the colour is near-grey). */
export function hueName(lch: Oklch): string {
  if (lch.c < 0.025) {
    return NEUTRAL_NAMES.find((n) => lch.l >= n.min)?.name ?? "Ink";
  }
  let best = HUE_NAMES[0];
  let bestDist = 360;
  for (const entry of HUE_NAMES) {
    const d = Math.abs(((lch.h - entry.h + 540) % 360) - 180);
    if (d < bestDist) {
      best = entry;
      bestDist = d;
    }
  }
  return best.name;
}

/** Names for a palette, keeping every name unique (Coral, Coral 2, …). */
export function nameColors(lchs: Oklch[]): string[] {
  const seen = new Map<string, number>();
  return lchs.map((lch) => {
    const base = hueName(lch);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} ${n}`;
  });
}

/** CSS custom-property safe slug (`Coral 2` → `coral-2`). */
export function colorSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

