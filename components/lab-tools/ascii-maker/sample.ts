"use client";
/**
 * The procedural sample: a slowly orbiting field of chrome spheres, shaded
 * analytically and rendered into a small offscreen buffer. No assets, no WebGL.
 */

interface Sample {
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, time: number) => void;
}

interface Buffer {
  width: number;
  height: number;
  image: ImageData;
}

const COUNT = 5;
const CENTERS = new Float32Array(COUNT * 3);
const RADII = new Float32Array(COUNT);

export function createSample(): Sample {
  let buffer: Buffer | null = null;
  let scratch: HTMLCanvasElement | null = null;
  let lastTime = -1;
  let lastW = 0;
  let lastH = 0;

  const ensure = (w: number, h: number): Buffer => {
    if (buffer && buffer.width === w && buffer.height === h) return buffer;
    buffer = { width: w, height: h, image: new ImageData(w, h) };
    return buffer;
  };

  return {
    draw(ctx, w, h, time) {
      const iw = Math.min(w, 420);
      const ih = Math.max(1, Math.round((iw * h) / w));
      if (!scratch) scratch = document.createElement("canvas");
      const stale = Math.abs(time - lastTime) > 1 / 30 || iw !== lastW || ih !== lastH;
      if (stale) {
        const buf = ensure(iw, ih);
        render(buf.image.data, iw, ih, time);
        scratch.width = iw;
        scratch.height = ih;
        const sctx = scratch.getContext("2d");
        if (!sctx) return;
        sctx.putImageData(buf.image, 0, 0);
        lastTime = time;
        lastW = iw;
        lastH = ih;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(scratch, 0, 0, iw, ih, 0, 0, w, h);
    },
  };
}

function render(data: Uint8ClampedArray, w: number, h: number, t: number) {
  // Scene: one hero and four satellites spread evenly around it.
  setSphere(0, 0, 0.04, 0, 1.02);
  const baseAngle = t * 0.11;
  const sats = [
    { phase: 0.4, radius: 2.9, y: 0.95, z: 0.5, r: 0.32 },
    { phase: 2.1, radius: 3.35, y: -0.9, z: 0.3, r: 0.24 },
    { phase: 3.9, radius: 2.6, y: 0.1, z: 0.9, r: 0.2 },
    { phase: 5.4, radius: 3.45, y: 1.34, z: 0.1, r: 0.16 },
  ];
  for (let i = 0; i < sats.length; i++) {
    const s = sats[i];
    const a = baseAngle + s.phase;
    setSphere(
      i + 1,
      Math.cos(a) * s.radius,
      s.y + Math.sin(t * 0.24 + s.phase) * 0.1,
      Math.sin(a) * 0.7 + s.z,
      s.r,
    );
  }

  const aspect = w / h;
  const tanHalf = 0.55;
  const camY = 0.16;

  for (let y = 0; y < h; y++) {
    const py = (1 - (2 * (y + 0.5)) / h) * tanHalf;
    for (let x = 0; x < w; x++) {
      const px = ((2 * (x + 0.5)) / w - 1) * tanHalf * aspect;
      let dx = px;
      let dy = py;
      let dz = -1;
      const dl = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      dx *= dl;
      dy *= dl;
      dz *= dl;

      // Nearest sphere hit.
      let bestT = Infinity;
      let best = -1;
      for (let i = 0; i < COUNT; i++) {
        const ox = -CENTERS[i * 3];
        const oy = camY - CENTERS[i * 3 + 1];
        const oz = 4.7 - CENTERS[i * 3 + 2];
        const b = dx * ox + dy * oy + dz * oz;
        const c = ox * ox + oy * oy + oz * oz - RADII[i] * RADII[i];
        const disc = b * b - c;
        if (disc <= 0) continue;
        const sq = Math.sqrt(disc);
        const t0 = -b - sq;
        const hit = t0 > 0.02 ? t0 : -b + sq;
        if (hit > 0.02 && hit < bestT) {
          bestT = hit;
          best = i;
        }
      }

      let r = 0;
      let g = 0;
      let b = 0;
      if (best >= 0) {
        const pxh = dx * bestT;
        const pyh = camY + dy * bestT;
        const pzh = 4.7 + dz * bestT;
        let nx = (pxh - CENTERS[best * 3]) / RADII[best];
        let ny = (pyh - CENTERS[best * 3 + 1]) / RADII[best];
        let nz = (pzh - CENTERS[best * 3 + 2]) / RADII[best];
        const nl = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= nl;
        ny *= nl;
        nz *= nl;
        const ndv = Math.max(0, -(dx * nx + dy * ny + dz * nz));
        const ndl = dx * nx + dy * ny + dz * nz;
        let rx = dx - 2 * ndl * nx;
        let ry = dy - 2 * ndl * ny;
        let rz = dz - 2 * ndl * nz;
        const rl = 1 / Math.sqrt(rx * rx + ry * ry + rz * rz);
        rx *= rl;
        ry *= rl;
        rz *= rl;

        const up = ry;
        let base: number;
        if (up >= 0) {
          base = 0.1 + 0.3 * smooth(0, 0.95, up);
        } else {
          base = 0.018 + 0.055 * smooth(0, 0.8, -up);
        }
        r = base * 0.8;
        g = base * 0.88;
        b = base * 1.06;
        if (up < 0) {
          const floor = smooth(0, 0.7, -up);
          r += floor * 0.05;
          g += floor * 0.022;
          b += floor * 0.008;
        }

        const band = Math.exp(-Math.pow((up - 0.015) / 0.055, 2));
        r += band * 0.55;
        g += band * 0.3;
        b += band * 0.2;

        // A studio softbox: a plateau, not a Gaussian dot, so the reflection
        // reads as a shape on the chrome instead of a glow.
        const key = Math.max(0, rx * -0.48 + ry * 0.7 + rz * 0.52);
        const soft = smooth(0.78, 0.97, key);
        r += soft * 1.05;
        g += soft * 0.98;
        b += soft * 0.85;
        const hot = smooth(0.985, 0.999, key);
        r += hot * 0.55;
        g += hot * 0.52;
        b += hot * 0.46;

        const cool = smooth(0.8, 0.98, Math.max(0, rx * 0.75 + ry * 0.1 + rz * 0.65));
        r += cool * 0.1;
        g += cool * 0.16;
        b += cool * 0.3;

        const acid = smooth(0.75, 0.98, Math.max(0, rx * -0.7 + ry * -0.5 + rz * 0.5));
        r += acid * 0.1;
        g += acid * 0.13;
        b += acid * 0.02;

        const stripe = 0.5 + 0.5 * Math.sin(rz * 7.5 + rx * 2 + t * 0.22);
        const s3 = stripe * stripe * stripe;
        const stripeK = s3 * s3 * 0.06;
        r += stripeK * 0.9;
        g += stripeK * 0.85;
        b += stripeK;

        const f = 1 - ndv;
        const f2 = f * f;
        const fres = f2 * f2;
        r += fres * 0.16;
        g += fres * 0.19;
        b += fres * 0.24;
      } else {
        // Background: a quiet vertical wash with one soft glow behind the field.
        const sx = x / w;
        const sy = y / h;
        const glow = Math.exp(-(((sx - 0.58) ** 2 + (sy - 0.62) ** 2 * 1.6) / 0.28));
        const top = 1 - sy;
        r = 0.005 + 0.008 * top + glow * 0.012;
        g = 0.006 + 0.009 * top + glow * 0.011;
        b = 0.011 + 0.013 * top + glow * 0.02;
      }

      let rr = clamp01(r);
      let gg = clamp01(g);
      let bb = clamp01(b);
      // Filmic-ish lift, so the letter ramp gets clean separation.
      rr = Math.pow(rr, 0.92);
      gg = Math.pow(gg, 0.92);
      bb = Math.pow(bb, 0.92);
      const o = (y * w + x) * 4;
      data[o] = rr * 255;
      data[o + 1] = gg * 255;
      data[o + 2] = bb * 255;
      data[o + 3] = 255;
    }
  }
}

function setSphere(i: number, x: number, y: number, z: number, r: number) {
  CENTERS[i * 3] = x;
  CENTERS[i * 3 + 1] = y;
  CENTERS[i * 3 + 2] = z;
  RADII[i] = r;
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
