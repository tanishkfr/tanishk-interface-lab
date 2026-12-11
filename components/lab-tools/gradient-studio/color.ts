/**
 * Gradient Studio: colour science for the mesh.
 *
 * sRGB ⇄ linear ⇄ OKLab ⇄ OKLCH, plus a perceptual gamut map. Blending happens in
 * OKLab so equal steps look equal; all of it is pure and covered by the node tests.
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface OKLab {
  /** Perceptual lightness, 0 (black) to 1 (white). */
  l: number;
  /** Green–red axis. */
  a: number;
  /** Blue–yellow axis. */
  b: number;
}

export interface OKLCH {
  l: number;
  c: number;
  h: number;
}

export function clamp(n: number, lo: number, hi: number): number {
  return n < lo ? lo : n > hi ? hi : n;
}

export function clamp01(n: number): number {
  return clamp(n, 0, 1);
}

/** `#abc`, `abc`, `#aabbcc` or `AABBCC` → `#aabbcc`. Anything else → null. */
export function normalizeHex(input: string): string | null {
  let h = input.trim().toLowerCase();
  if (h.startsWith("#")) h = h.slice(1);
  if (/^[0-9a-f]{3}$/.test(h)) {
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  }
  return /^[0-9a-f]{6}$/.test(h) ? `#${h}` : null;
}

export function hexToRgb(hex: string): RGB | null {
  const h = normalizeHex(hex);
  if (!h) return null;
  const n = Number.parseInt(h.slice(1), 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}

export function rgbToHex(rgb: RGB): string {
  const channel = (v: number) =>
    Math.round(clamp01(v) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(rgb.r)}${channel(rgb.g)}${channel(rgb.b)}`;
}

export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

export function rgbToOklab(rgb: RGB): OKLab {
  const r = srgbToLinear(clamp01(rgb.r));
  const g = srgbToLinear(clamp01(rgb.g));
  const b = srgbToLinear(clamp01(rgb.b));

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

export function oklabToRgb(lab: OKLab): RGB {
  const l_ = lab.l + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const m_ = lab.l - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const s_ = lab.l - 0.0894841775 * lab.a - 1.291485548 * lab.b;

  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;

  return {
    r: linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

export function oklabToHex(lab: OKLab): string {
  return rgbToHex(oklabToRgb(lab));
}

export function hexToOklab(hex: string): OKLab | null {
  const rgb = hexToRgb(hex);
  return rgb ? rgbToOklab(rgb) : null;
}

export function oklabToOklch(lab: OKLab): OKLCH {
  const c = Math.hypot(lab.a, lab.b);
  let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: lab.l, c, h };
}

export function oklchToOklab(lch: OKLCH): OKLab {
  const rad = (lch.h * Math.PI) / 180;
  return { l: lch.l, a: lch.c * Math.cos(rad), b: lch.c * Math.sin(rad) };
}

export function hexToOklch(hex: string): OKLCH | null {
  const lab = hexToOklab(hex);
  return lab ? oklabToOklch(lab) : null;
}

/** True when every channel is inside the sRGB cube (small epsilon for float drift). */
export function inGamut(rgb: RGB, epsilon = 1e-6): boolean {
  const lo = -epsilon;
  const hi = 1 + epsilon;
  return (
    rgb.r >= lo && rgb.r <= hi && rgb.g >= lo && rgb.g <= hi && rgb.b >= lo && rgb.b <= hi
  );
}

/**
 * Reduce chroma by binary search until the colour fits sRGB. Clipping channels would
 * shift the hue, which is exactly what we are avoiding.
 */
export function gamutMapOklch(input: OKLCH): OKLCH {
  const l = clamp01(Number.isFinite(input.l) ? input.l : 0.5);
  const h = Number.isFinite(input.h) ? input.h : 0;
  const wanted = Math.max(0, Number.isFinite(input.c) ? input.c : 0);

  const fits = (c: number) => inGamut(oklabToRgb(oklchToOklab({ l, c, h })));
  if (fits(wanted)) return { l, c: wanted, h };

  let lo = 0;
  let hi = wanted;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return { l, c: lo, h };
}

/** OKLCH → an in-gamut hex. Use this for generated colour. */
export function oklchToHex(lch: OKLCH): string {
  return oklabToHex(oklchToOklab(gamutMapOklch(lch)));
}

/** Mean colour in OKLab. Invalid input is ignored; an empty list falls back to mid grey. */
export function averageLab(colors: readonly string[]): OKLab {
  let l = 0;
  let a = 0;
  let b = 0;
  let n = 0;
  for (const hex of colors) {
    const lab = hexToOklab(hex);
    if (!lab) continue;
    l += lab.l;
    a += lab.a;
    b += lab.b;
    n++;
  }
  if (n === 0) return { l: 0.5, a: 0, b: 0 };
  return { l: l / n, a: a / n, b: b / n };
}

export function averageHex(colors: readonly string[]): string {
  return oklabToHex(averageLab(colors));
}

/** `#ff795b` + 0.42 → `rgba(255, 121, 91, 0.42)`; used by the CSS exporter. */
export function hexToRgba(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex) ?? { r: 0, g: 0, b: 0 };
  return `rgba(${Math.round(rgb.r * 255)}, ${Math.round(rgb.g * 255)}, ${Math.round(rgb.b * 255)}, ${clamp01(alpha).toFixed(2)})`;
}

/** Six-digit hex for canvas code, e.g. `#ff795bcc` for 80% alpha. */
export function hexWithAlpha(hex: string, alpha: number): string {
  const base = normalizeHex(hex) ?? "#000000";
  const a = Math.round(clamp01(alpha) * 255)
    .toString(16)
    .padStart(2, "0");
  return `${base}${a}`;
}
