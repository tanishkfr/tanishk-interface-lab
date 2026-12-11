/**
 * Superellipse ("squircle") corner paths.
 *
 * Each corner is one cubic Bézier whose handles sit on the corner's tangent
 * lines. The handle factor is solved so the curve passes exactly through the
 * superellipse point on the 45° diagonal, which is also where a circular
 * rounded corner passes — so n = 2 reproduces border-radius precisely.
 *
 *   |x/r|^n + |y/r|^n = 1,   n = 2 is a circle, larger n is squarer.
 */

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

/** Rounds to two decimals, drops trailing zeros and negative zero. */
function num(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
}

/**
 * Fraction of the corner radius that the two control points reach along their
 * tangent lines. Solved from the diagonal midpoint; ≈0.5523 at n = 2.
 */
export function squircleHandleFactor(n: number): number {
  // Above n ≈ 5 the single-cubic corner cannot reach the true corner without
  // leaving the element box, so the exponent (and handle) are capped there.
  const exponent = clamp(n, 2, 5);
  const k = (8 * Math.pow(2, -1 / exponent) - 4) / 3;
  return clamp(k, 0.35, 0.99);
}

export type PathSize = {
  width: number;
  height: number;
  radius: number;
  n: number;
  offsetX?: number;
  offsetY?: number;
};

/**
 * Closed path data for a superellipse rectangle. Pass an offset to draw an
 * inner ring (used for the 1px gradient border) in the same coordinate space.
 */
export function squirclePath({
  width,
  height,
  radius,
  n,
  offsetX = 0,
  offsetY = 0,
}: PathSize): string {
  const w = Math.max(0, width);
  const h = Math.max(0, height);
  if (w <= 0 || h <= 0) return "";
  const r = clamp(radius, 0, Math.min(w, h) / 2);
  const ox = offsetX;
  const oy = offsetY;

  if (r < 0.05) {
    return [
      `M${num(ox)} ${num(oy)}`,
      `L${num(ox + w)} ${num(oy)}`,
      `L${num(ox + w)} ${num(oy + h)}`,
      `L${num(ox)} ${num(oy + h)}`,
      "Z",
    ].join(" ");
  }

  const handle = squircleHandleFactor(n);
  const inset = r * (1 - handle);

  const x0 = ox;
  const y0 = oy;
  const x1 = ox + w;
  const y1 = oy + h;

  return [
    `M${num(x0 + r)} ${num(y0)}`,
    `L${num(x1 - r)} ${num(y0)}`,
    `C${num(x1 - inset)} ${num(y0)} ${num(x1)} ${num(y0 + inset)} ${num(x1)} ${num(y0 + r)}`,
    `L${num(x1)} ${num(y1 - r)}`,
    `C${num(x1)} ${num(y1 - inset)} ${num(x1 - inset)} ${num(y1)} ${num(x1 - r)} ${num(y1)}`,
    `L${num(x0 + r)} ${num(y1)}`,
    `C${num(x0 + inset)} ${num(y1)} ${num(x0)} ${num(y1 - inset)} ${num(x0)} ${num(y1 - r)}`,
    `L${num(x0)} ${num(y0 + r)}`,
    `C${num(x0)} ${num(y0 + inset)} ${num(x0 + inset)} ${num(y0)} ${num(x0 + r)} ${num(y0)}`,
    "Z",
  ].join(" ");
}

/** The same path, wrapped for `clip-path: path("…")`. */
export function squircleClip(path: string): string {
  return `path("${path}")`;
}
