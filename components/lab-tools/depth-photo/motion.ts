/** Camera motion: a damped spring, the figure-8 orbit and pointer mapping. Pure. */

export interface Spring2 {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export function makeSpring(x = 0, y = 0): Spring2 {
  return { x, y, vx: 0, vy: 0 };
}

/**
 * Steps a damped spring toward (tx, ty). `freq` is the natural frequency in Hz and `zeta` the
 * damping ratio (1 is critical; a little under 1 settles with a soft overshoot).
 * Sub-steps keep it stable for any dt.
 */
export function stepSpring(
  s: Spring2,
  tx: number,
  ty: number,
  dt: number,
  freq = 2.6,
  zeta = 0.78,
) {
  const w = 2 * Math.PI * freq;
  const k = w * w;
  const c = 2 * zeta * w;
  const n = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.vx += (k * (tx - s.x) - c * s.vx) * h;
    s.vy += (k * (ty - s.y) - c * s.vy) * h;
    s.x += s.vx * h;
    s.y += s.vy * h;
  }
}

export function springSettled(s: Spring2, tx: number, ty: number, eps = 0.0008): boolean {
  return (
    Math.abs(s.x - tx) < eps &&
    Math.abs(s.y - ty) < eps &&
    Math.abs(s.vx) < eps &&
    Math.abs(s.vy) < eps
  );
}

/**
 * Figure-8 (lemniscate-like) path. One full loop every `period` seconds, so an orbit recorded
 * for exactly `period` seconds loops cleanly. Output stays within ±ax, ±ay.
 */
export function figureEight(t: number, period: number, ax = 1, ay = 0.5): [number, number] {
  const th = (2 * Math.PI * t) / period;
  return [ax * Math.sin(th), ay * Math.sin(2 * th)];
}

/** Maps a pointer position inside a box to a look vector in -1..1 with a soft end stop. */
export function lookFromPointer(
  px: number,
  py: number,
  left: number,
  top: number,
  width: number,
  height: number,
): [number, number] {
  const nx = ((px - left) / Math.max(width, 1)) * 2 - 1;
  const ny = ((py - top) / Math.max(height, 1)) * 2 - 1;
  const soft = (n: number) => Math.tanh(n * 1.15) / Math.tanh(1.15);
  return [soft(Math.max(-1.4, Math.min(1.4, nx))), soft(Math.max(-1.4, Math.min(1.4, ny)))];
}

/** Ease-out with a long tail, used for the opening reveal. */
export function easeOutExpo(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

export function easeInOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}
