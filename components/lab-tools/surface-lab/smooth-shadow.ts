/**
 * Smooth-shadow generator and shadow serialisation.
 *
 * One elevation number (0–24, the Material / Josh Comeau idiom) becomes a
 * six-layer stack: every layer grows monotonically with elevation, the near
 * layers carry more weight, and the far layers do the soft ambient work.
 */

import { colorCss } from "./color.ts";

export type ShadowLayer = {
  x: number;
  y: number;
  blur: number;
  spread: number;
  /** #rrggbb; the layer's opacity lives beside it so it can be animated. */
  color: string;
  opacity: number;
  inset: boolean;
};

const LAYER_GEOMETRY = [0.18, 0.34, 0.56, 0.82, 1.14, 1.5] as const;
const LAYER_WEIGHT = [0.1, 0.09, 0.074, 0.058, 0.044, 0.03] as const;

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

const round = (n: number, places: number) => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

/**
 * Elevation 0 returns no layers (a flat surface). Above that every metric
 * rises with elevation so the slider never feels like it reverses.
 */
export function smoothShadow(elevation: number, color = "#1b1d19"): ShadowLayer[] {
  const e = clamp(elevation, 0, 24);
  if (e < 0.5) return [];
  const ramp = 0.45 + 0.55 * (e / 24);
  return LAYER_GEOMETRY.map((g, i) => ({
    x: 0,
    y: Math.round(e * g * 0.85),
    blur: Math.round(e * g * 1.55),
    spread: -Math.round(e * g * 0.12),
    color,
    opacity: round(LAYER_WEIGHT[i] * ramp, 3),
    inset: false,
  }));
}

const px = (n: number) => (Math.round(n) === 0 ? "0" : `${Math.round(n)}px`);

export function shadowCss(layer: ShadowLayer): string {
  const color = colorCss(layer.color, layer.opacity);
  return `${layer.inset ? "inset " : ""}${px(layer.x)} ${px(layer.y)} ${px(
    layer.blur,
  )} ${px(layer.spread)} ${color}`;
}

/** One `box-shadow` value; `none` when the stack is empty. */
export function shadowStackCss(layers: readonly ShadowLayer[]): string {
  if (!layers.length) return "none";
  return layers.map(shadowCss).join(", ");
}

/** Multi-line friendly form used by the CSS export. */
export function shadowStackLines(
  layers: readonly ShadowLayer[],
  indent = "    ",
): string {
  if (!layers.length) return "none";
  return layers.map(shadowCss).join(`,\n${indent}`);
}

/** Shrinks a stack so it can preview on a tiny swatch without changing shape. */
export function scaledShadow(layer: ShadowLayer, factor: number): ShadowLayer {
  return {
    ...layer,
    x: layer.x * factor,
    y: layer.y * factor,
    blur: layer.blur * factor,
    spread: layer.spread * factor,
  };
}
