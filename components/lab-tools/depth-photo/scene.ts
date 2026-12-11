/**
 * The built-in picture: a twilight lake drawn entirely in code, with its depth map painted
 * alongside it layer by layer. Nothing is loaded, so it is alive the moment the page opens.
 *
 * Every shape is painted twice from the same geometry: once in colour, once as a grey value
 * (white = near). Geometry is precomputed from deterministic noise so both passes match.
 */
import { fbm1, hash01, mulberry32 } from "./rng.ts";

export const SCENE_W = 1600;
export const SCENE_H = 1000;
export const SCENE_NAME = "Dusk over the lake";

type Ctx = CanvasRenderingContext2D;
type Fill = string | ((c: Ctx) => CanvasGradient | CanvasPattern | string);
type Pt = readonly [number, number];

const gray = (d: number) => {
  const g = Math.round(Math.min(1, Math.max(0, d)) * 255);
  return `rgb(${g},${g},${g})`;
};
const grayA = (d: number, a: number) => {
  const g = Math.round(Math.min(1, Math.max(0, d)) * 255);
  return `rgba(${g},${g},${g},${a})`;
};

class Painter {
  constructor(
    readonly c: Ctx,
    readonly d: Ctx,
  ) {}

  private run(ctx: Ctx, path: (c: Ctx) => void, fill: Fill, alpha: number, comp?: GlobalCompositeOperation) {
    ctx.save();
    if (comp) ctx.globalCompositeOperation = comp;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = typeof fill === "function" ? fill(ctx) : fill;
    ctx.beginPath();
    path(ctx);
    ctx.fill();
    ctx.restore();
  }

  /** Fills one shape in both buffers. Pass `null` for depth to leave the depth map alone. */
  fill(path: (c: Ctx) => void, color: Fill | null, depth: Fill | null, alpha = 1, comp?: GlobalCompositeOperation) {
    if (color !== null) this.run(this.c, path, color, alpha, comp);
    if (depth !== null) this.run(this.d, path, depth, alpha);
  }
}

const vgrad = (y0: number, y1: number, stops: [number, string][]) => (c: Ctx): CanvasGradient => {
  const g = c.createLinearGradient(0, y0, 0, y1);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
};

const polyPath = (pts: readonly Pt[]) => (c: Ctx) => {
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
};

const gauss = (x: number) => Math.exp(-x * x);

/** Sampled skyline of a ridge. */
function ridgeLine(opts: {
  seed: number;
  base: number;
  amp: number;
  freq: number;
  notch: number;
  jag?: number;
}): Pt[] {
  const { seed, base, amp, freq, notch, jag = 0 } = opts;
  const pts: Pt[] = [];
  for (let x = -8; x <= SCENE_W + 8; x += 4) {
    const n = fbm1((x / SCENE_W) * freq + seed * 3.7, seed, 5, 0.52);
    const ridged = 1 - Math.abs(2 * n - 1);
    const shape = 0.55 * ridged + 0.45 * n;
    let y = (base - amp * (0.25 + 0.75 * shape)) * SCENE_H;
    y += notch * SCENE_H * gauss(((x / SCENE_W) - 0.64) / 0.13);
    if (jag) y -= jag * (hash01(Math.floor(x / 8), seed) * 0.8 + 0.2 * hash01(Math.floor(x / 4), seed + 9));
    pts.push([x, y]);
  }
  return pts;
}

function pinePoints(x: number, baseY: number, h: number, w: number, seed: number): Pt[] {
  const rnd = mulberry32(seed);
  const tiers = Math.max(8, Math.round(h / 46)) + Math.floor(rnd() * 3);
  const right: Pt[] = [];
  const left: Pt[] = [];
  right.push([x, baseY - h]);
  for (let t = 0; t < tiers; t++) {
    const k0 = t / tiers;
    const k1 = (t + 1) / tiers;
    const y0 = baseY - h + h * k0 * 0.97;
    const y1 = baseY - h + h * k1 * 0.97;
    const half = w * (0.18 + 0.82 * k1) * (0.88 + rnd() * 0.24);
    right.push([x + half * 0.55, y0 + (y1 - y0) * 0.55]);
    right.push([x + half, y1]);
    right.push([x + half * 0.34, y1 - (y1 - y0) * 0.1]);
    left.push([x - half * 0.34, y1 - (y1 - y0) * 0.1]);
    left.push([x - half, y1]);
    left.push([x - half * 0.55, y0 + (y1 - y0) * 0.55]);
  }
  right.push([x + w * 0.08, baseY + 4]);
  left.push([x - w * 0.08, baseY + 4]);
  return [...right, ...left.reverse()];
}

export interface SampleScene {
  color: HTMLCanvasElement;
  /** Depth grid, one byte per pixel, 255 = near. */
  depth: Uint8Array;
  depthW: number;
  depthH: number;
  name: string;
  /** Haze colour that suits this picture. */
  fog: string;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function drawSampleScene(depthGridMax = 800): SampleScene {
  const W = SCENE_W;
  const H = SCENE_H;
  const colorCanvas = makeCanvas(W, H);
  const depthCanvas = makeCanvas(W, H);
  const cx = colorCanvas.getContext("2d")!;
  const dx = depthCanvas.getContext("2d")!;
  const P = new Painter(cx, dx);
  const waterY = Math.round(H * 0.665);
  const sunX = W * 0.64;
  const sunY = H * 0.475;

  dx.fillStyle = "#000";
  dx.fillRect(0, 0, W, H);

  /* ───── sky ───── */
  P.fill(
    (c) => c.rect(0, 0, W, waterY + 2),
    vgrad(0, waterY, [
      [0, "#0e0a32"],
      [0.18, "#231368"],
      [0.37, "#4b2a9c"],
      [0.55, "#a6469c"],
      [0.7, "#e8627f"],
      [0.82, "#ff8f66"],
      [0.92, "#ffc276"],
      [1, "#ffe4a4"],
    ]),
    gray(0),
  );

  // stars, thinning toward the glow
  {
    const rnd = mulberry32(11);
    for (let i = 0; i < 190; i++) {
      const x = rnd() * W;
      const y = Math.pow(rnd(), 1.7) * H * 0.4;
      const r = 0.5 + rnd() * 1.1;
      cx.fillStyle = `rgba(255,244,230,${(0.25 + rnd() * 0.55) * (1 - y / (H * 0.46))})`;
      cx.beginPath();
      cx.arc(x, y, r, 0, Math.PI * 2);
      cx.fill();
    }
  }

  // sun glow and disc
  {
    const g = cx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 560);
    g.addColorStop(0, "rgba(255,236,170,0.95)");
    g.addColorStop(0.12, "rgba(255,196,120,0.62)");
    g.addColorStop(0.4, "rgba(255,120,110,0.24)");
    g.addColorStop(1, "rgba(255,120,110,0)");
    cx.save();
    cx.globalCompositeOperation = "lighter";
    cx.fillStyle = g;
    cx.fillRect(0, 0, W, waterY + 2);
    cx.restore();
    // god rays
    cx.save();
    cx.globalCompositeOperation = "lighter";
    const rnd = mulberry32(5);
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI * 0.99 + (i / 15) * Math.PI * 0.98 + (rnd() - 0.5) * 0.1;
      const spread = 0.02 + rnd() * 0.05;
      const len = 1500;
      const grd = cx.createRadialGradient(sunX, sunY, 40, sunX, sunY, len);
      grd.addColorStop(0, `rgba(255,214,150,${0.045 + rnd() * 0.05})`);
      grd.addColorStop(0.55, "rgba(255,190,150,0.02)");
      grd.addColorStop(1, "rgba(255,214,150,0)");
      cx.fillStyle = grd;
      cx.beginPath();
      cx.moveTo(sunX, sunY);
      cx.lineTo(sunX + Math.cos(a - spread) * len, sunY + Math.sin(a - spread) * len);
      cx.lineTo(sunX + Math.cos(a + spread) * len, sunY + Math.sin(a + spread) * len);
      cx.closePath();
      cx.fill();
    }
    cx.restore();
    const disc = cx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 74);
    disc.addColorStop(0, "#fffdf0");
    disc.addColorStop(0.82, "#fff0bf");
    disc.addColorStop(1, "#ffe39a");
    cx.fillStyle = disc;
    cx.beginPath();
    cx.arc(sunX, sunY, 74, 0, Math.PI * 2);
    cx.fill();
  }

  // cloud bands, lit from below
  {
    const rnd = mulberry32(21);
    const bands: [number, number, number, number, number][] = [
      [0.1, 0.2, 520, 22, 0.8],
      [0.34, 0.27, 640, 26, 0.7],
      [0.82, 0.24, 560, 20, 0.75],
      [0.5, 0.34, 420, 16, 0.55],
      [0.2, 0.37, 480, 14, 0.55],
      [0.92, 0.35, 360, 14, 0.5],
    ];
    for (const [fx, fy, rw, rh, a] of bands) {
      for (let k = 0; k < 9; k++) {
        const x = fx * W + (rnd() - 0.5) * rw * 0.7;
        const y = fy * H + (rnd() - 0.5) * rh * 1.2;
        const w = rw * (0.35 + rnd() * 0.45);
        const h = rh * (0.6 + rnd() * 0.7);
        cx.save();
        cx.translate(x, y);
        cx.scale(1, h / w);
        const g = cx.createRadialGradient(0, 0, 0, 0, 0, w);
        g.addColorStop(0, `rgba(255,170,150,${0.34 * a})`);
        g.addColorStop(0.5, `rgba(214,96,140,${0.2 * a})`);
        g.addColorStop(1, "rgba(120,50,150,0)");
        cx.fillStyle = g;
        cx.beginPath();
        cx.arc(0, 0, w, 0, Math.PI * 2);
        cx.fill();
        cx.restore();
        dx.save();
        dx.translate(x, y);
        dx.scale(1, h / w);
        const gd = dx.createRadialGradient(0, 0, 0, 0, 0, w);
        gd.addColorStop(0, grayA(0.045, 0.7 * a));
        gd.addColorStop(1, grayA(0.045, 0));
        dx.fillStyle = gd;
        dx.beginPath();
        dx.arc(0, 0, w, 0, Math.PI * 2);
        dx.fill();
        dx.restore();
      }
    }
  }

  // birds, far away
  {
    const rnd = mulberry32(8);
    for (let i = 0; i < 7; i++) {
      const x = W * (0.3 + rnd() * 0.3);
      const y = H * (0.3 + rnd() * 0.08);
      const s = 7 + rnd() * 8;
      for (const [ctx, style] of [
        [cx, "rgba(34,16,60,0.8)"],
        [dx, gray(0.13)],
      ] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x - s, y - s * 0.35);
        ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.55, x, y);
        ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.55, x + s, y - s * 0.35);
        ctx.stroke();
      }
    }
  }

  /* ───── ridges, far to near ───── */
  const ridges = [
    { seed: 3, base: 0.585, amp: 0.2, freq: 2.2, notch: 0.075, d: 0.1, top: "#9b5fae", mid: "#d98aa6", bot: "#f5b79a" },
    { seed: 7, base: 0.605, amp: 0.185, freq: 2.8, notch: 0.06, d: 0.18, top: "#7a4297", mid: "#bf6f9d", bot: "#ee9aa0" },
    { seed: 12, base: 0.63, amp: 0.17, freq: 3.4, notch: 0.04, d: 0.27, top: "#4f2682", mid: "#8a4a8f", bot: "#c9768f" },
    { seed: 19, base: 0.655, amp: 0.15, freq: 4.2, notch: 0.02, d: 0.37, top: "#321a63", mid: "#5f3577", bot: "#9d5f86" },
    { seed: 26, base: 0.682, amp: 0.125, freq: 5.4, notch: 0, d: 0.47, top: "#1d0f45", mid: "#3a2058", bot: "#6e4270", jag: 10 },
  ];
  const mistBand = (y: number, strength: number, d: number) => {
    P.fill(
      (c) => c.rect(0, y - 150, W, 300),
      vgrad(y - 150, y + 150, [
        [0, "rgba(255,176,150,0)"],
        [0.55, `rgba(255,186,158,${strength})`],
        [1, "rgba(255,176,150,0)"],
      ]),
      vgrad(y - 150, y + 150, [
        [0, grayA(d, 0)],
        [0.55, grayA(d, strength * 0.9)],
        [1, grayA(d, 0)],
      ]),
    );
  };
  for (const r of ridges) {
    const line = ridgeLine({ ...r, jag: r.jag ?? 0 });
    const minY = Math.min(...line.map((p) => p[1]));
    const maxY = waterY + 6;
    const pts: Pt[] = [...line, [W + 8, maxY], [-8, maxY]];
    P.fill(
      polyPath(pts),
      vgrad(minY, maxY, [
        [0, r.top],
        [0.45, r.mid],
        [1, r.bot],
      ]),
      vgrad(minY, maxY, [
        [0, gray(r.d)],
        [1, gray(r.d + 0.07)],
      ]),
    );
    // rim light on the skyline
    cx.save();
    cx.strokeStyle = "rgba(255,190,150,0.3)";
    cx.lineWidth = 1.4;
    cx.beginPath();
    line.forEach(([x, y], i) => (i ? cx.lineTo(x, y + 1) : cx.moveTo(x, y + 1)));
    cx.stroke();
    cx.restore();
    mistBand(maxY - 38 - (r.d < 0.4 ? 10 : 0), 0.22 + r.d * 0.16, r.d + 0.03);
  }

  /* ───── water with a reflection of everything above ───── */
  {
    const wH = H - waterY;
    // reflection source: the strip of sky and ridges just above the shore, flipped
    const src = makeCanvas(W, wH);
    const sc = src.getContext("2d")!;
    sc.save();
    sc.translate(0, wH);
    sc.scale(1, -1);
    sc.drawImage(colorCanvas, 0, waterY - wH, W, wH, 0, 0, W, wH);
    sc.restore();
    // paint it in thin strips, each nudged sideways, so the surface shimmers
    cx.save();
    cx.beginPath();
    cx.rect(0, waterY, W, wH);
    cx.clip();
    for (let y = 0; y < wH; y += 2) {
      const t = y / wH;
      const wob = (Math.sin(y * 0.19) * 3.5 + Math.sin(y * 0.071 + 1.3) * 7) * (0.25 + t * 1.1);
      cx.globalAlpha = 0.86 - t * 0.3;
      cx.drawImage(src, 0, y, W, 2, wob, waterY + y, W, 2);
    }
    cx.restore();
    // sink the water into deep violet toward the viewer
    cx.save();
    cx.fillStyle = vgrad(waterY, H, [
      [0, "rgba(40,18,84,0.12)"],
      [0.5, "rgba(24,12,66,0.5)"],
      [1, "rgba(10,6,36,0.84)"],
    ])(cx);
    cx.fillRect(0, waterY, W, wH);
    cx.restore();
    // water is a plane that comes toward you
    dx.save();
    dx.fillStyle = vgrad(waterY, H, [
      [0, gray(0.5)],
      [0.55, gray(0.66)],
      [1, gray(0.84)],
    ])(dx);
    dx.fillRect(0, waterY, W, wH);
    dx.restore();

    // a path of sunlight
    cx.save();
    cx.globalCompositeOperation = "lighter";
    const rnd = mulberry32(31);
    for (let i = 0; i < 360; i++) {
      const t = Math.pow(rnd(), 1.15);
      const y = waterY + 3 + t * wH * 0.92;
      const spread = 24 + t * 150;
      const x = sunX + (rnd() - 0.5) * spread * 2 + Math.sin(y * 0.2) * 5;
      const len = (8 + rnd() * 34) * (0.55 + t * 1.3);
      const a = (1 - t * 0.85) * (0.12 + rnd() * 0.5);
      cx.fillStyle = `rgba(255,${200 + Math.floor(rnd() * 40)},${130 + Math.floor(rnd() * 50)},${a})`;
      cx.fillRect(x - len / 2, y, len, 1.4 + t * 2);
    }
    cx.restore();
    // ripples
    cx.save();
    const rr = mulberry32(44);
    for (let i = 0; i < 260; i++) {
      const t = Math.pow(rr(), 1.3);
      const y = waterY + 6 + t * wH * 0.94;
      const len = (20 + rr() * 90) * (0.4 + t * 1.5);
      const x = rr() * W;
      cx.fillStyle = rr() > 0.5 ? `rgba(255,150,170,${0.04 + rr() * 0.07})` : `rgba(10,6,40,${0.12 + rr() * 0.2})`;
      cx.fillRect(x, y, len, 1 + t * 2.4);
    }
    cx.restore();
    mistBand(waterY + 18, 0.3, 0.52);
    mistBand(waterY + 92, 0.14, 0.58);
  }

  /* ───── a small boat with a lantern ───── */
  {
    const bx = W * 0.5;
    const by = H * 0.775;
    const hull: Pt[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const x = bx - 78 + t * 156;
      const sag = Math.sin(t * Math.PI);
      hull.push([x, by - 7 + 3 * Math.pow(1 - sag, 2) * 5 - (t < 0.1 || t > 0.9 ? 8 : 0) * 0.6]);
    }
    for (let i = 24; i >= 0; i--) {
      const t = i / 24;
      const x = bx - 62 + t * 124;
      hull.push([x, by + 12 * Math.sin(t * Math.PI) + 2]);
    }
    // lantern light on the water first
    const lg = cx.createRadialGradient(bx + 34, by - 52, 0, bx + 34, by - 52, 150);
    lg.addColorStop(0, "rgba(255,214,130,0.85)");
    lg.addColorStop(0.2, "rgba(255,170,90,0.4)");
    lg.addColorStop(1, "rgba(255,150,80,0)");
    cx.save();
    cx.globalCompositeOperation = "lighter";
    cx.fillStyle = lg;
    cx.fillRect(bx - 130, by - 190, 330, 330);
    cx.fillStyle = vgrad(by + 8, by + 150, [
      [0, "rgba(255,200,120,0.5)"],
      [1, "rgba(255,160,90,0)"],
    ])(cx);
    cx.fillRect(bx + 24, by + 8, 20, 142);
    cx.restore();
    P.fill(polyPath(hull), "#0c0724", gray(0.6));
    // pole and lantern
    P.fill((c) => c.rect(bx + 32, by - 56, 3, 52), "#0c0724", gray(0.6));
    P.fill((c) => c.roundRect(bx + 26, by - 76, 15, 22, 3), "#ffd98a", gray(0.6));
    // rower
    P.fill((c) => c.ellipse(bx - 18, by - 28, 8, 9, 0, 0, Math.PI * 2), "#0c0724", gray(0.6));
    P.fill(
      (c) => {
        c.moveTo(bx - 32, by - 6);
        c.quadraticCurveTo(bx - 28, by - 24, bx - 18, by - 22);
        c.quadraticCurveTo(bx - 4, by - 22, bx, by - 6);
      },
      "#0c0724",
      gray(0.6),
    );
  }

  /* ───── left promontory with a cabin ───── */
  {
    const edge: Pt[] = [];
    for (let x = -10; x <= W * 0.46; x += 5) {
      const t = x / (W * 0.46);
      const rise = Math.pow(1 - t, 1.5);
      const y =
        H * 0.935 -
        rise * H * 0.215 -
        (fbm1(x / 120, 61, 4, 0.55) - 0.5) * 34 * (0.4 + rise) +
        (t > 0.78 ? (t - 0.78) * 520 : 0);
      edge.push([x, y]);
    }
    const pts: Pt[] = [...edge, [W * 0.46, H + 10], [-10, H + 10]];
    // cabin sits on the rock first so the rock's rim line crosses behind it
    const cabX = W * 0.215;
    const cabY = H * 0.745;
    // warm window light spill
    const wg = cx.createRadialGradient(cabX + 6, cabY - 20, 0, cabX + 6, cabY - 20, 130);
    wg.addColorStop(0, "rgba(255,200,110,0.65)");
    wg.addColorStop(1, "rgba(255,160,80,0)");
    cx.save();
    cx.globalCompositeOperation = "lighter";
    cx.fillStyle = wg;
    cx.fillRect(cabX - 140, cabY - 160, 300, 300);
    cx.restore();
    P.fill(
      polyPath([
        [cabX - 52, cabY],
        [cabX - 52, cabY - 40],
        [cabX, cabY - 76],
        [cabX + 52, cabY - 40],
        [cabX + 52, cabY],
      ]),
      "#150b30",
      gray(0.8),
    );
    P.fill((c) => c.rect(cabX - 10, cabY - 38, 24, 22), "#ffcf72", gray(0.8));
    P.fill((c) => c.rect(cabX - 10, cabY - 28, 24, 2), "#7a3d22", gray(0.8));
    P.fill((c) => c.rect(cabX + 2, cabY - 38, 2, 22), "#7a3d22", gray(0.8));
    P.fill((c) => c.rect(cabX + 30, cabY - 90, 9, 26), "#150b30", gray(0.8));

    P.fill(
      polyPath(pts),
      vgrad(H * 0.7, H, [
        [0, "#1d0f40"],
        [0.5, "#100828"],
        [1, "#070416"],
      ]),
      vgrad(H * 0.7, H, [
        [0, gray(0.86)],
        [1, gray(0.97)],
      ]),
    );
    cx.save();
    cx.strokeStyle = "rgba(255,170,120,0.5)";
    cx.lineWidth = 2;
    cx.beginPath();
    edge.forEach(([x, y], i) => (i ? cx.lineTo(x, y + 1) : cx.moveTo(x, y + 1)));
    cx.stroke();
    cx.restore();

    const pines: [number, number, number, number, number, number][] = [
      [W * 0.31, H * 0.86, H * 0.4, 118, 3, 0.84],
      [W * 0.355, H * 0.9, H * 0.28, 92, 4, 0.88],
      [W * 0.095, H * 0.97, H * 0.58, 168, 5, 0.97],
      [W * 0.02, H * 1.01, H * 0.82, 230, 6, 1],
      [W * 0.165, H * 0.9, H * 0.3, 98, 7, 0.9],
    ];
    for (const [px, py, ph, pw, seed, d] of pines) {
      const pts2 = pinePoints(px, py, ph, pw, seed);
      P.fill(
        polyPath(pts2),
        vgrad(py - ph, py, [
          [0, "#1c1040"],
          [0.5, "#0f0828"],
          [1, "#070416"],
        ]),
        vgrad(py - ph, py, [
          [0, gray(d - 0.03)],
          [1, gray(d)],
        ]),
      );
    }
  }

  /* ───── right side: a pine and an overhanging branch ───── */
  {
    const pts = pinePoints(W * 0.93, H * 1.02, H * 0.78, 250, 9);
    P.fill(
      polyPath(pts),
      vgrad(H * 0.2, H, [
        [0, "#1b0f3d"],
        [0.5, "#0e0728"],
        [1, "#060313"],
      ]),
      vgrad(H * 0.2, H, [
        [0, gray(0.96)],
        [1, gray(1)],
      ]),
    );
    const pts2 = pinePoints(W * 1.0, H * 1.0, H * 0.55, 190, 10);
    P.fill(polyPath(pts2), "#080415", gray(0.99));

    // branch curling in from the top-right
    const rnd = mulberry32(77);
    const limb = (x0: number, y0: number, x1: number, y1: number, qx: number, qy: number, wd: number) => {
      for (const [ctx, style] of [
        [cx, "#0a0520"],
        [dx, gray(0.99)],
      ] as const) {
        ctx.strokeStyle = style;
        ctx.lineCap = "round";
        ctx.lineWidth = wd;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(qx, qy, x1, y1);
        ctx.stroke();
      }
    };
    limb(W + 20, -10, W * 0.7, H * 0.165, W * 0.9, H * 0.18, 13);
    limb(W * 0.84, H * 0.1, W * 0.78, H * 0.3, W * 0.78, H * 0.17, 6);
    const needleFill: [string, string] = ["#0a0520", gray(0.99)];
    const needles = (x0: number, y0: number, count: number, reach: number, droop: number) => {
      for (let i = 0; i < count; i++) {
        const a = Math.PI * (0.05 + rnd() * 0.9) + droop;
        const len = reach * (0.35 + rnd() * 0.65);
        const x = x0 + (rnd() - 0.5) * reach * 1.4;
        const y = y0 + (rnd() - 0.2) * reach * 0.4;
        for (const [ctx, style] of [
          [cx, needleFill[0]],
          [dx, needleFill[1]],
        ] as const) {
          ctx.strokeStyle = style;
          ctx.lineWidth = 2.1;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
          ctx.stroke();
        }
      }
    };
    needles(W * 0.82, H * 0.13, 150, 120, 0);
    needles(W * 0.74, H * 0.17, 120, 90, 0);
    needles(W * 0.92, H * 0.07, 130, 100, 0);
    needles(W * 0.79, H * 0.29, 60, 60, 0);
  }

  /* ───── reeds along the bottom edge ───── */
  {
    const rnd = mulberry32(90);
    for (let i = 0; i < 150; i++) {
      const x = rnd() * W;
      const hgt = 60 + Math.pow(rnd(), 2.2) * 280;
      const lean = (rnd() - 0.42) * 110;
      const tipX = x + lean;
      const tipY = H - hgt;
      const left = x < W * 0.3;
      const onRock = left && rnd() < 0.5;
      if (onRock) continue;
      for (const [ctx, style] of [
        [cx, rnd() > 0.6 ? "#12093a" : "#07041a"],
        [dx, gray(1)],
      ] as const) {
        ctx.strokeStyle = style;
        ctx.lineCap = "round";
        ctx.lineWidth = 2 + rnd() * 3.4;
        ctx.beginPath();
        ctx.moveTo(x, H + 8);
        ctx.quadraticCurveTo(x + lean * 0.15, H - hgt * 0.6, tipX, tipY);
        ctx.stroke();
      }
      if (rnd() > 0.74) {
        P.fill((c) => c.ellipse(tipX, tipY - 9, 3.4, 14, lean * 0.004, 0, Math.PI * 2), "#0b0623", gray(1));
      }
    }
    // dark ground under the reeds
    P.fill(
      (c) => c.rect(0, H - 22, W, 26),
      vgrad(H - 22, H, [
        [0, "rgba(6,3,20,0)"],
        [1, "rgba(6,3,20,0.95)"],
      ]),
      gray(1),
      0.9,
    );
  }

  /* ───── fireflies drifting through every depth ───── */
  {
    const rnd = mulberry32(123);
    const flies: { x: number; y: number; d: number }[] = [];
    for (let i = 0; i < 74; i++) {
      const d = 0.28 + Math.pow(rnd(), 0.8) * 0.72;
      flies.push({
        x: W * (0.03 + rnd() * 0.94),
        y: H * (0.42 + rnd() * 0.5),
        d,
      });
    }
    flies.sort((a, b) => a.d - b.d);
    for (const f of flies) {
      const r = 4 + f.d * 14;
      cx.save();
      cx.globalCompositeOperation = "lighter";
      const g = cx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 2.6);
      g.addColorStop(0, "rgba(255,246,190,0.95)");
      g.addColorStop(0.16, "rgba(255,222,130,0.55)");
      g.addColorStop(0.5, "rgba(255,170,90,0.14)");
      g.addColorStop(1, "rgba(255,150,80,0)");
      cx.fillStyle = g;
      cx.beginPath();
      cx.arc(f.x, f.y, r * 2.6, 0, Math.PI * 2);
      cx.fill();
      cx.restore();
      const gd = dx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 2.3);
      gd.addColorStop(0, gray(f.d));
      gd.addColorStop(0.5, grayA(f.d, 0.92));
      gd.addColorStop(1, grayA(f.d, 0));
      dx.fillStyle = gd;
      dx.beginPath();
      dx.arc(f.x, f.y, r * 2.3, 0, Math.PI * 2);
      dx.fill();
    }
  }

  /* ───── depth grid ───── */
  const k = Math.min(1, depthGridMax / Math.max(W, H));
  const gw = Math.max(1, Math.round(W * k));
  const gh = Math.max(1, Math.round(H * k));
  const small = makeCanvas(gw, gh);
  const sg = small.getContext("2d")!;
  sg.imageSmoothingEnabled = true;
  sg.imageSmoothingQuality = "high";
  sg.drawImage(depthCanvas, 0, 0, gw, gh);
  const px = sg.getImageData(0, 0, gw, gh).data;
  const depth = new Uint8Array(gw * gh);
  for (let i = 0; i < depth.length; i++) depth[i] = px[i * 4];

  return { color: colorCanvas, depth, depthW: gw, depthH: gh, name: SCENE_NAME, fog: "#f0a894" };
}
