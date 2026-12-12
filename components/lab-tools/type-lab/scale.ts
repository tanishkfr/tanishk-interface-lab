/**
 * Fluid modular scale maths. Every clamp() is constructed so it resolves to the
 * requested minimum at the small viewport and the requested maximum at the large
 * viewport, even after the CSS numbers are rounded for output.
 */

export const DEFAULT_RATIO = 1.25;

export const SCALE_STEPS = [-2, -1, 0, 1, 2, 3, 4, 5, 6] as const;

export type ScaleStepNumber = (typeof SCALE_STEPS)[number];

export const RATIO_PRESETS = [
  { id: "major-second", name: "Major second", value: 1.125 },
  { id: "minor-third", name: "Minor third", value: 1.2 },
  { id: "major-third", name: "Major third", value: 1.25 },
  { id: "perfect-fourth", name: "Perfect fourth", value: 1.3333 },
  { id: "augmented-fourth", name: "Augmented fourth", value: 1.4142 },
  { id: "perfect-fifth", name: "Perfect fifth", value: 1.5 },
  { id: "golden", name: "Golden ratio", value: 1.618 },
] as const;

export const SCALE_BOUNDS = {
  baseMin: { min: 10, max: 32 },
  baseMax: { min: 10, max: 48 },
  ratio: { min: 1.05, max: 2 },
  viewportMin: { min: 240, max: 1200 },
  viewportMax: { min: 640, max: 2400 },
  bodyLeading: { min: 1.25, max: 1.9 },
} as const;

export type ScaleConfig = {
  baseMin: number;
  baseMax: number;
  ratio: number;
  viewportMin: number;
  viewportMax: number;
  bodyLeading: number;
};

export type ScaleStep = {
  step: number;
  /** Resolved px at the small viewport. */
  minPx: number;
  /** Resolved px at the large viewport. */
  maxPx: number;
  minRem: number;
  maxRem: number;
  /** Exact slope in rem per vw. */
  slope: number;
  /** Exact intercept in rem. */
  intercept: number;
  cssSlope: number;
  cssIntercept: number;
  css: string;
};

export type FluidScale = {
  config: ScaleConfig;
  steps: ScaleStep[];
  byStep: Record<number, ScaleStep>;
  rhythmMin: number;
  rhythmMax: number;
};

const REM = 16;
const PRECISION = 5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, digits = PRECISION): number {
  const power = 10 ** digits;
  const rounded = Math.round((value + Number.EPSILON) * power) / power;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function floorTo(value: number, digits = PRECISION): number {
  const power = 10 ** digits;
  return Math.floor(value * power) / power;
}

function ceilTo(value: number, digits = PRECISION): number {
  const power = 10 ** digits;
  return Math.ceil(value * power) / power;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function normalizeScale(input: Partial<ScaleConfig> = {}): ScaleConfig {
  const viewportMin = roundTo(
    clamp(
      finiteOr(input.viewportMin, 360),
      SCALE_BOUNDS.viewportMin.min,
      SCALE_BOUNDS.viewportMin.max,
    ),
    0,
  );
  const viewportMax = roundTo(
    clamp(
      finiteOr(input.viewportMax, 1440),
      Math.min(SCALE_BOUNDS.viewportMax.max, viewportMin + 80),
      SCALE_BOUNDS.viewportMax.max,
    ),
    0,
  );
  const baseMin = roundTo(
    clamp(
      finiteOr(input.baseMin, 16),
      SCALE_BOUNDS.baseMin.min,
      SCALE_BOUNDS.baseMin.max,
    ),
    2,
  );
  const baseMax = roundTo(
    clamp(
      Math.max(finiteOr(input.baseMax, 18), baseMin),
      SCALE_BOUNDS.baseMax.min,
      SCALE_BOUNDS.baseMax.max,
    ),
    2,
  );
  const ratio = roundTo(
    clamp(
      finiteOr(input.ratio, 1.25),
      SCALE_BOUNDS.ratio.min,
      SCALE_BOUNDS.ratio.max,
    ),
    4,
  );
  const bodyLeading = roundTo(
    clamp(
      finiteOr(input.bodyLeading, 1.55),
      SCALE_BOUNDS.bodyLeading.min,
      SCALE_BOUNDS.bodyLeading.max,
    ),
    2,
  );
  return { baseMin, baseMax, ratio, viewportMin, viewportMax, bodyLeading };
}

/** Trims a number for CSS without exponent notation or trailing zeros. */
export function formatNumber(value: number, digits = PRECISION): string {
  if (!Number.isFinite(value)) return "0";
  const trimmed = value
    .toFixed(digits)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
  return /^-0(?:\.0*)?$/.test(trimmed) ? "0" : trimmed;
}

function buildClamp(
  minRemRaw: number,
  maxRemRaw: number,
  viewportMin: number,
  viewportMax: number,
): Pick<ScaleStep, "minRem" | "maxRem" | "slope" | "intercept" | "cssSlope" | "cssIntercept" | "css"> {
  const minRem = roundTo(minRemRaw);
  const maxRem = roundTo(maxRemRaw);
  const minPx = minRem * REM;
  const maxPx = maxRem * REM;
  const span = maxPx - minPx;
  const cx = viewportMax - viewportMin;

  if (Math.abs(span) < 1e-7 || cx <= 0) {
    const css = `clamp(${formatNumber(minRem)}rem, ${formatNumber(minRem)}rem, ${formatNumber(maxRem)}rem)`;
    return {
      minRem,
      maxRem,
      slope: 0,
      intercept: minRem,
      cssSlope: 0,
      cssIntercept: minRem,
      css,
    };
  }

  // Slope in px per px. The CSS coefficient is that × 100 in vw, because
  // 1vw is one hundredth of the viewport in px.
  const slope = span / cx;
  const intercept = (minPx - slope * viewportMin) / REM;

  // Round the slope up and place the intercept just below the line so the
  // browser's clamp() lands exactly on the bounds at both viewports.
  let cssSlope = ceilTo(slope * 100 + 1e-10);
  let cssIntercept = floorTo(
    minRem - (cssSlope * viewportMin) / (100 * REM),
  );
  let guard = 0;
  while (
    cssIntercept + (cssSlope * viewportMax) / (100 * REM) <
      maxRem - 1e-10 &&
    guard < 10
  ) {
    const needed =
      ((maxRem - cssIntercept) * 100 * REM) / viewportMax;
    cssSlope = ceilTo(needed + 1e-10);
    cssIntercept = floorTo(
      minRem - (cssSlope * viewportMin) / (100 * REM),
    );
    guard += 1;
  }

  const middle =
    Math.abs(cssSlope) < 1e-9
      ? `${formatNumber(cssIntercept)}rem`
      : `${formatNumber(cssIntercept)}rem ${cssSlope < 0 ? "-" : "+"} ${formatNumber(
          Math.abs(cssSlope),
        )}vw`;
  const css = `clamp(${formatNumber(minRem)}rem, ${middle}, ${formatNumber(maxRem)}rem)`;

  return {
    minRem,
    maxRem,
    slope,
    intercept,
    cssSlope,
    cssIntercept,
    css,
  };
}

export function buildScale(input: Partial<ScaleConfig> = {}): FluidScale {
  const config = normalizeScale(input);
  const steps: ScaleStep[] = SCALE_STEPS.map((step) => {
    const factor = config.ratio ** step;
    const clamp = buildClamp(
      (config.baseMin * factor) / REM,
      (config.baseMax * factor) / REM,
      config.viewportMin,
      config.viewportMax,
    );
    return {
      step,
      minPx: clamp.minRem * REM,
      maxPx: clamp.maxRem * REM,
      ...clamp,
    };
  });
  const byStep: Record<number, ScaleStep> = {};
  for (const step of steps) byStep[step.step] = step;
  const zero = byStep[0];
  return {
    config,
    steps,
    byStep,
    rhythmMin: zero.minPx * config.bodyLeading,
    rhythmMax: zero.maxPx * config.bodyLeading,
  };
}

const CLAMP_RE =
  /^clamp\(\s*(-?\d+(?:\.\d+)?)rem,\s*(-?\d+(?:\.\d+)?)rem(?:\s*([+-])\s*(\d+(?:\.\d+)?)vw)?,\s*(-?\d+(?:\.\d+)?)rem\s*\)$/;

/** Evaluates one of our clamp() strings at a viewport width, in px. */
export function evaluateClamp(
  css: string,
  viewportPx: number,
  rootPx = REM,
): number {
  const match = CLAMP_RE.exec(css.trim());
  if (!match) throw new Error(`Not a fluid clamp: ${css}`);
  const minRem = Number(match[1]);
  const interceptRem = Number(match[2]);
  const sign = match[3] === "-" ? -1 : 1;
  const slopeVw = match[4] === undefined ? 0 : Number(match[4]);
  const maxRem = Number(match[5]);
  const minPx = minRem * rootPx;
  const maxPx = maxRem * rootPx;
  // 1vw is viewportPx / 100 px, so a vw coefficient contributes
  // coefficient × viewport / 100 px.
  const middlePx =
    interceptRem * rootPx + sign * slopeVw * (viewportPx / 100);
  return Math.min(maxPx, Math.max(minPx, middlePx));
}

/** Resolves a step at any viewport, matching what the browser will compute. */
export function resolveStep(scale: FluidScale, step: number, viewportPx: number): number {
  const entry = scale.byStep[step];
  if (!entry) return 0;
  return evaluateClamp(entry.css, viewportPx);
}

/** Short px readout: at most two decimals, no trailing zeros. */
export function formatPx(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function formatRatio(value: number): string {
  return formatNumber(value, 4);
}

export function ratioPresetById(id: string) {
  return RATIO_PRESETS.find((preset) => preset.id === id) ?? null;
}

export function ratioPresetFor(value: number) {
  return (
    RATIO_PRESETS.find((preset) => Math.abs(preset.value - value) < 0.00005) ?? null
  );
}
