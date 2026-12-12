"use client";
/**
 * The procedural sample: a length of satin lit from one side. A sum of long,
 * drifting waves over a warped plane gives the folds; the shading is analytic
 * (diffuse + a tight anisotropic-looking highlight + a silk sheen on the steep
 * slopes), so the frame has deep blacks, smooth midtones and hard highlights,
 * which is exactly what text, dot, halftone and dither rendering need.
 *
 * Cost control: the wave terms are static per pixel, so each frame is only
 * multiply-adds (the time dependence is a rotation of sin/cos pairs, precomputed
 * once per pixel). No assets, no WebGL.
 */

interface Sample {
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, time: number) => void;
}

/** One wave: direction (deg), wavelength, slope amplitude, drift speed (rad/s). */
const WAVES: readonly (readonly [number, number, number, number])[] = [
  [58, 0.62, 0.95, 0.1],
  [70, 0.4, 0.8, -0.13],
  [50, 0.3, 0.7, 0.15],
  [78, 0.26, 0.55, -0.17],
  [62, 0.5, 0.7, -0.08],
  [44, 0.2, 0.4, 0.2],
  [86, 0.9, 0.45, 0.07],
  [66, 0.15, 0.2, -0.22],
];

const N = WAVES.length;
const MAX_W = 300;
const MAX_PIXELS = 66_000;
/** Render this often at most; the drift is slow, the canvas still repaints at display rate. */
const STEP = 1 / 24;

interface Field {
  w: number;
  h: number;
  /** sin, cos of each wave's spatial phase, interleaved: [(i*2)*n + p], [(i*2+1)*n + p]. */
  trig: Float32Array;
  /** Jacobian of the static warp: dxdx, dxdy, dydx, dydy per pixel. */
  jac: Float32Array;
  /** Composition: the pool of light and the vignette, 0..1. */
  pool: Float32Array;
  image: ImageData;
}

export function createSample(): Sample {
  let field: Field | null = null;
  let scratch: HTMLCanvasElement | null = null;
  let lastTime = -1;

  return {
    draw(ctx, w, h, time) {
      // Cap both the width and the pixel count, so tall phone stages stay cheap.
      const k = Math.min(1, MAX_W / w, Math.sqrt(MAX_PIXELS / (w * h)));
      const iw = Math.max(2, Math.round(w * k));
      const ih = Math.max(2, Math.round(h * k));
      if (!scratch) scratch = document.createElement("canvas");
      const resized = !field || field.w !== iw || field.h !== ih;
      if (resized) {
        field = buildField(iw, ih);
        scratch.width = iw;
        scratch.height = ih;
      }
      if (!field) return;
      if (resized || Math.abs(time - lastTime) >= STEP) {
        shade(field, time);
        const sctx = scratch.getContext("2d");
        if (!sctx) return;
        sctx.putImageData(field.image, 0, 0);
        lastTime = time;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(scratch, 0, 0, iw, ih, 0, 0, w, h);
    },
  };
}

function buildField(w: number, h: number): Field {
  const n = w * h;
  const trig = new Float32Array(n * N * 2);
  const jac = new Float32Array(n * 4);
  const pool = new Float32Array(n);
  // One scene unit is the shorter of the stage height and a 3:2 frame's width.
  const unit = Math.min(h, w / 1.5);
  const dirs = WAVES.map(([deg, lambda]) => {
    const a = (deg * Math.PI) / 180;
    const k = (Math.PI * 2) / lambda;
    return { kx: Math.cos(a) * k, ky: Math.sin(a) * k };
  });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const u = (x + 0.5 - w / 2) / unit;
      const v = (y + 0.5 - h / 2) / unit;
      // Static domain warp bends the straight waves into drapery.
      const s1 = Math.sin(2.3 * v + 1.3);
      const c1 = Math.cos(2.3 * v + 1.3);
      const s2 = Math.sin(1.9 * u + 0.4);
      const c2 = Math.cos(1.9 * u + 0.4);
      const s3 = Math.sin(5.1 * u + 3.2 * v + 2.0);
      const c3 = Math.cos(5.1 * u + 3.2 * v + 2.0);
      const wx = u + 0.2 * s1 + 0.045 * s3;
      const wy = v + 0.17 * s2 + 0.04 * c3;
      jac[p * 4] = 1 + 0.045 * 5.1 * c3;
      jac[p * 4 + 1] = 0.2 * 2.3 * c1 + 0.045 * 3.2 * c3;
      jac[p * 4 + 2] = 0.17 * 1.9 * c2 - 0.04 * 5.1 * s3;
      jac[p * 4 + 3] = 1 - 0.04 * 3.2 * s3;
      for (let i = 0; i < N; i++) {
        const ph = dirs[i].kx * wx + dirs[i].ky * wy;
        trig[(i * 2) * n + p] = Math.sin(ph);
        trig[(i * 2 + 1) * n + p] = Math.cos(ph);
      }
      // A pool of light left of centre, falling to black at the edges. Measured in
      // frame fractions, so a tall phone stage gets a tall pool instead of an oval.
      const nx = ((x + 0.5) / w) * 2 - 1;
      const ny = ((y + 0.5) / h) * 2 - 1;
      const g = Math.exp(-((nx + 0.1) * (nx + 0.1) / 0.7 + (ny - 0.04) * (ny - 0.04) / 0.7));
      const ex = Math.abs(nx);
      const ey = Math.abs(ny);
      // Superellipse falloff: the folds run to the frame on the long sides instead of closing into an oval.
      const edge = 1 - smooth(0.8, 1.12, Math.pow(Math.pow(ex, 3.2) + Math.pow(ey, 3.2), 1 / 3.2));
      pool[p] = (0.38 + 0.62 * g) * (0.1 + 0.9 * edge);
    }
  }
  return { w, h, trig, jac, pool, image: new ImageData(w, h) };
}

// Key light and view-space half vector (screen space, y down, z toward the viewer).
const L0 = unit(-0.6, -0.5, 0.5);
const H0 = unit(L0[0], L0[1], L0[2] + 1);
// A cooler rim from the opposite side keeps the shadow side from going flat.
const R0 = unit(0.82, 0.2, 0.53);

function unit(x: number, y: number, z: number): readonly [number, number, number] {
  const l = 1 / Math.hypot(x, y, z);
  return [x * l, y * l, z * l];
}

function shade(f: Field, t: number) {
  const { w, h, trig, jac, pool, image } = f;
  const n = w * h;
  const data = image.data;
  const cs = new Float32Array(N);
  const sn = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const ph = t * WAVES[i][3] + i * 1.7;
    cs[i] = Math.cos(ph);
    sn[i] = Math.sin(ph);
  }
  // Direction cosines for each wave's slope, premultiplied by its amplitude.
  const ax = new Float32Array(N);
  const ay = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (WAVES[i][0] * Math.PI) / 180;
    ax[i] = Math.cos(a) * WAVES[i][2];
    ay[i] = Math.sin(a) * WAVES[i][2];
  }

  for (let p = 0; p < n; p++) {
    // d/dphase of sin(ph + φ) = cos(ph + φ) = c·cosφ − s·sinφ.
    let gx = 0;
    let gy = 0;
    let hh = 0;
    for (let i = 0; i < N; i++) {
      const s = trig[(i * 2) * n + p];
      const c = trig[(i * 2 + 1) * n + p];
      const d = c * cs[i] - s * sn[i];
      gx += ax[i] * d;
      gy += ay[i] * d;
      hh += (s * cs[i] + c * sn[i]) * WAVES[i][2];
    }
    // Chain rule through the warp: ∇p = Jᵀ ∇w.
    const j0 = jac[p * 4];
    const j1 = jac[p * 4 + 1];
    const j2 = jac[p * 4 + 2];
    const j3 = jac[p * 4 + 3];
    const px = gx * j0 + gy * j2;
    const py = gx * j1 + gy * j3;

    // Normal from the slope; 0.55 sets how deep the folds read.
    const nx0 = -px * 1.5;
    const ny0 = -py * 1.5;
    const il = 1 / Math.sqrt(nx0 * nx0 + ny0 * ny0 + 1);
    const nx = nx0 * il;
    const ny = ny0 * il;
    const nz = il;

    // Satin: a grazing key from the upper left (diffuse), a sheen lobe that
    // follows the crests, and a tight hot streak on the sharpest folds.
    const ndl = nx * L0[0] + ny * L0[1] + nz * L0[2];
    const diff = ndl > 0 ? ndl : 0;
    const ndh = nx * H0[0] + ny * H0[1] + nz * H0[2];
    const sh = ndh > 0 ? ndh : 0;
    const sh2 = sh * sh;
    const sh4 = sh2 * sh2;
    const sh8 = sh4 * sh4;
    const sh16 = sh8 * sh8;
    const sheen = sh8 * 0.2 + sh16 * sh16 * 0.8;
    const ndr = nx * R0[0] + ny * R0[1] + nz * R0[2];
    const rim = ndr > 0 ? Math.pow(ndr, 8) : 0;

    // Fold depth: troughs go dark (ambient occlusion), crests stay open.
    const ao = 0.42 + 0.58 * smooth(-1.5, 1.2, hh * 0.6);
    const light = pool[p];
    const spec = sheen * light;
    let lum = ((0.035 + 0.8 * Math.pow(diff, 1.25)) * ao + sheen * (0.35 + 0.65 * ao)) * light;
    lum += rim * 0.28 * (0.3 + 0.7 * light) * ao;

    // Filmic shoulder so highlights roll off instead of clipping flat.
    lum = 1 - Math.exp(-lum * 1.6);
    const hot = spec * light;
    const o = p * 4;
    // Warm cream in the lights, cool ink in the shadows.
    const warm = smooth(0.35, 1, lum);
    const r = lum * (0.84 + 0.16 * warm) + hot * 0.06;
    const g = lum * (0.89 + 0.07 * warm);
    const b = lum * (1.04 - 0.2 * warm);
    data[o] = clamp255(r * 255);
    data[o + 1] = clamp255(g * 255);
    data[o + 2] = clamp255(b * 255);
    data[o + 3] = 255;
  }
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function clamp255(x: number): number {
  return x < 0 ? 0 : x > 255 ? 255 : x;
}
