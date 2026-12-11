/**
 * Tonal ramp generation in OKLCH. A ramp is 11 steps (50…950) sharing one hue;
 * lightness follows a quadratic curve the user can bend, chroma follows a
 * triangular profile that peaks where the source colour sits. Every step is
 * gamut-mapped by reducing chroma only, so the hue and the intended lightness
 * survive the sRGB boundary.
 */
import {
  apcaLc,
  apcaPass,
  clamp,
  contrastRatio,
  gamutMapOklch,
  hexToOklch,
  oklchToHex,
  wcagLevels,
  type Oklch,
  type WcagLevels,
} from "./color.ts";

export const RAMP_STEPS = [
  50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
] as const;

export type LightnessCurve = { light: number; mid: number; dark: number };
export type ChromaCurve = { peak: number; shift: number; floor: number };

export const DEFAULT_LIGHTNESS: LightnessCurve = {
  light: 0.985,
  mid: 0.56,
  dark: 0.17,
};

export const DEFAULT_CHROMA: ChromaCurve = {
  peak: 1,
  shift: 0,
  floor: 0.12,
};

/** Quadratic through (0, light), (0.5, mid), (1, dark). */
export function curveLightness(curve: LightnessCurve, t: number): number {
  const x = clamp(t, 0, 1);
  const { light, mid, dark } = curve;
  const a = 2 * light - 4 * mid + 2 * dark;
  const b = -3 * light + 4 * mid - dark;
  return clamp(a * x * x + b * x + light, 0, 1);
}

/** The 11 profile lightnesses, light end first, before any inversion. */
export function profileLightness(curve: LightnessCurve): number[] {
  return Array.from({ length: 11 }, (_, i) => curveLightness(curve, i / 10));
}

/** Where on the light→dark profile a given OKLCH lightness sits. */
export function profilePositionForLightness(
  curve: LightnessCurve,
  lightness: number,
): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    const d = Math.abs(curveLightness(curve, t) - lightness);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

/** Triangular chroma profile, 0 at the light end, 1 at the apex, floor at the dark end. */
export function chromaShape(t: number, apex: number, floor: number): number {
  const span = Math.max(apex, 1 - apex, 0.001);
  const tri = Math.max(0, 1 - Math.abs(clamp(t, 0, 1) - apex) / span);
  return clamp(floor, 0, 0.95) +
    (1 - clamp(floor, 0, 0.95)) * Math.pow(tri, 1.35);
}

export type RampStep = {
  step: number;
  hex: string;
  oklch: Oklch;
  requestedChroma: number;
  clipped: boolean;
};

export type Ramp = {
  baseHex: string;
  baseOklch: Oklch;
  baseIndex: number;
  inverted: boolean;
  steps: RampStep[];
};

export type RampOptions = {
  curve: LightnessCurve;
  chroma: ChromaCurve;
  invert: boolean;
};

export function generateRamp(hex: string, options: RampOptions): Ramp {
  const base = hexToOklch(hex);
  const { curve, chroma, invert } = options;
  const baseT = profilePositionForLightness(curve, base.l);
  const apex = clamp(baseT + chroma.shift, 0.04, 0.96);
  const peak = clamp(base.c * chroma.peak, 0, 0.4);
  const neutral = base.c < 0.006;
  const profile = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const l = curveLightness(curve, t);
    const requested = neutral ? 0 : peak * chromaShape(t, apex, chroma.floor);
    const mapped = gamutMapOklch({ l, c: requested, h: base.h });
    return {
      oklch: mapped,
      requestedChroma: requested,
      clipped: requested - mapped.c > 1e-4,
    };
  });

  const ordered = invert ? [...profile].reverse() : profile;
  const steps: RampStep[] = ordered.map((p, i) => ({
    step: RAMP_STEPS[i],
    hex: oklchToHex(p.oklch),
    oklch: p.oklch,
    requestedChroma: p.requestedChroma,
    clipped: p.clipped,
  }));

  let baseIndex = 0;
  let closest = Infinity;
  steps.forEach((s, i) => {
    const d = Math.abs(s.oklch.l - base.l);
    if (d < closest) {
      closest = d;
      baseIndex = i;
    }
  });

  return { baseHex: hex, baseOklch: base, baseIndex, inverted: invert, steps };
}

export type ContrastCell = {
  ratio: number;
  lc: number;
  levels: WcagLevels;
  apcaBody: boolean;
};

export function contrastCell(foreground: string, background: string): ContrastCell {
  const ratio = contrastRatio(foreground, background);
  const lc = apcaLc(foreground, background);
  return { ratio, lc, levels: wcagLevels(ratio), apcaBody: apcaPass(lc) };
}

export type MatrixRow = {
  step: number;
  hex: string;
  onWhite: ContrastCell;
  onBlack: ContrastCell;
  onBg: ContrastCell;
};

export function contrastRows(ramp: Ramp, background: string): MatrixRow[] {
  return ramp.steps.map((s) => ({
    step: s.step,
    hex: s.hex,
    onWhite: contrastCell(s.hex, "#ffffff"),
    onBlack: contrastCell(s.hex, "#000000"),
    onBg: contrastCell(s.hex, background),
  }));
}

export type AccessibleSuggestion = {
  index: number;
  step: number;
  hex: string;
  ratio: number;
};

/**
 * Nearest step to `fromIndex` that reaches `target` contrast against the
 * background. Ties go to the darker step, which is the safer choice on a light
 * surface (and vice versa is irrelevant because only one can be nearest).
 */
export function nearestAccessibleStep(
  ramp: Ramp,
  background: string,
  fromIndex: number,
  target = 4.5,
): AccessibleSuggestion | null {
  const n = ramp.steps.length;
  for (let distance = 0; distance < n; distance++) {
    const candidates = [fromIndex - distance, fromIndex + distance];
    for (const index of candidates) {
      if (index < 0 || index >= n) continue;
      if (distance === 0 && index !== fromIndex) continue;
      const step = ramp.steps[index];
      const ratio = contrastRatio(step.hex, background);
      if (ratio >= target) {
        return { index, step: step.step, hex: step.hex, ratio };
      }
    }
  }
  return null;
}

/** Step whose contrast sits closest to `target` without dropping below AA. */
export function readableStep(
  ramp: Ramp,
  background: string,
  target = 9,
): { step: RampStep; ratio: number } {
  let best: { step: RampStep; ratio: number } | null = null;
  let bestScore = Infinity;
  let fallback = ramp.steps[0];
  let fallbackRatio = 0;
  for (const step of ramp.steps) {
    const ratio = contrastRatio(step.hex, background);
    if (ratio > fallbackRatio) {
      fallback = step;
      fallbackRatio = ratio;
    }
    if (ratio < 4.5) continue;
    const score = Math.abs(ratio - target);
    if (!best || score < bestScore) {
      best = { step, ratio };
      bestScore = score;
    }
  }
  return best ?? { step: fallback, ratio: fallbackRatio };
}

/** Lightness samples for drawing the curve graph. */
export function lightnessSamples(
  curve: LightnessCurve,
  count = 33,
): { t: number; l: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return { t, l: curveLightness(curve, t) };
  });
}

/** Chroma samples (0..peak) for drawing the chroma curve graph. */
export function chromaSamples(
  base: Oklch,
  chroma: ChromaCurve,
  apex: number,
  count = 33,
): { t: number; c: number }[] {
  const peak = clamp(base.c * chroma.peak, 0, 0.4);
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return {
      t,
      c: base.c < 0.006 ? 0 : peak * chromaShape(t, apex, chroma.floor),
    };
  });
}

/** Range check used by the tests and the "even ramp" hint in the UI. */
export function rampDeltaRange(ramp: Ramp): { min: number; max: number } {
  let min = Infinity;
  let max = 0;
  for (let i = 1; i < ramp.steps.length; i++) {
    const d = Math.abs(ramp.steps[i].oklch.l - ramp.steps[i - 1].oklch.l);
    min = Math.min(min, d);
    max = Math.max(max, d);
  }
  return { min, max };
}
