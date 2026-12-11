/**
 * CPU twin of the shader's parallax ray march. The renderer uses the GPU version; this one
 * answers "which point of the picture is under the pointer right now", so brush strokes and
 * focus picks land exactly on what the viewer sees.
 */

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

/** Bilinear byte-map sample at image uv (0..1, y down), texel centres at half pixels, edge clamped. */
export function sampleBytes(data: Uint8Array, w: number, h: number, u: number, v: number): number {
  const x = u * w - 0.5;
  const y = v * h - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const cx0 = Math.min(w - 1, Math.max(0, x0));
  const cx1 = Math.min(w - 1, Math.max(0, x0 + 1));
  const cy0 = Math.min(h - 1, Math.max(0, y0));
  const cy1 = Math.min(h - 1, Math.max(0, y0 + 1));
  const a = data[cy0 * w + cx0] * (1 - fx) + data[cy0 * w + cx1] * fx;
  const b = data[cy1 * w + cx0] * (1 - fx) + data[cy1 * w + cx1] * fx;
  return ((a * (1 - fy) + b * fy) / 255) || 0;
}

/** Depth relief: stretches or squeezes depth around the middle. Matches the shader. */
export function relief(d: number, depthScale: number): number {
  return clamp01((d - 0.5) * depthScale + 0.5);
}

export interface PickResult {
  /** Image uv the ray lands on. */
  u: number;
  v: number;
  /** Layer height of the hit, 0..1. */
  layer: number;
}

/**
 * Finds where the viewing ray through image uv (u0, v0) meets the depth surface.
 * `offX/offY` is the camera offset in image uv, `pivot` the layer that stays still.
 * `march` is the byte map the shader marches against.
 */
export function marchPick(
  march: Uint8Array,
  w: number,
  h: number,
  u0: number,
  v0: number,
  offX: number,
  offY: number,
  pivot: number,
  depthScale: number,
  steps = 64,
): PickResult {
  const at = (L: number) => [u0 + offX * (L - pivot), v0 + offY * (L - pivot)] as const;
  const height = (u: number, v: number) => relief(sampleBytes(march, w, h, u, v), depthScale);

  if (Math.abs(offX) < 1e-9 && Math.abs(offY) < 1e-9) {
    return { u: u0, v: v0, layer: height(u0, v0) };
  }
  let prevL = 1;
  {
    const [u, v] = at(1);
    if (height(u, v) >= 1) return { u, v, layer: 1 };
  }
  for (let i = 1; i <= steps; i++) {
    const L = 1 - i / steps;
    const [u, v] = at(L);
    if (height(u, v) >= L) {
      let a = prevL;
      let b = L;
      for (let j = 0; j < 8; j++) {
        const m = 0.5 * (a + b);
        const [mu, mv] = at(m);
        if (height(mu, mv) >= m) b = m;
        else a = m;
      }
      const [hu, hv] = at(b);
      return { u: hu, v: hv, layer: b };
    }
    prevL = L;
  }
  const [u, v] = at(0);
  return { u, v, layer: 0 };
}

/** Maps a point in the canvas (0..1 each, y down) to image uv, given the cover fit. */
export function screenToImageUv(
  sx: number,
  sy: number,
  fit: readonly [number, number, number, number],
): [number, number] {
  return [(sx - 0.5) * fit[0] + 0.5 + fit[2], (sy - 0.5) * fit[1] + 0.5 + fit[3]];
}
