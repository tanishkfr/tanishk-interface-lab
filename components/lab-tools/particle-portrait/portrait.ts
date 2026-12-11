/**
 * Particle Portrait: the two built-in pictures, drawn in code.
 * "Dawn" is a warm, sun-lit bust with long violet hair; "Dusk" is its cool counterpart
 * under a crescent moon, hair swept up like a flame. They differ in silhouette and tone
 * on purpose, so the morph between them has something to carry.
 * Canvas2D only, seeded, nothing fetched. Transparent where nothing is drawn.
 */
import { mulberry32 } from "./sampling.ts";

export const SAMPLE_W = 640;
export const SAMPLE_H = 800;

export type SampleId = "dawn" | "dusk";

interface Theme {
  mirror: boolean;
  skin: [string, string, string, string];
  shade: string;
  blush: string;
  lipsTop: string;
  lipsLow: string;
  brow: string;
  rim: string;
  hair: string[];
  hairMass: [string, string];
  hairStyle: "long" | "plume";
  shoulders: [string, string, string];
  drape: string;
  halo: "sun" | "moon";
  haloColor: [number, number, number];
  seed: number;
}

const THEMES: Record<SampleId, Theme> = {
  dawn: {
    mirror: false,
    skin: ["#fff2e6", "#ffc8a8", "#ef8678", "#7e3278"],
    shade: "rgba(52,14,96,0.58)",
    blush: "rgba(255,110,100,0.38)",
    lipsTop: "#c23c6a",
    lipsLow: "#ff7f8e",
    brow: "rgba(66,24,92,0.62)",
    rim: "rgba(229,233,75,0.85)",
    hair: ["#2a0f6b", "#4a22b8", "#5834d7", "#7f45e8", "#c0407f", "#ff795b", "#ffb89a", "#e5e94b"],
    hairMass: ["#160a38", "#43168a"],
    hairStyle: "long",
    shoulders: ["#ffd9c0", "#e8746f", "#3a1670"],
    drape: "rgba(70,20,100,",
    halo: "sun",
    haloColor: [229, 233, 75],
    seed: 11,
  },
  dusk: {
    mirror: true,
    skin: ["#f6fbff", "#c4e8ff", "#6f93e6", "#262a78"],
    shade: "rgba(8,10,70,0.62)",
    blush: "rgba(150,160,255,0.34)",
    lipsTop: "#6e52d4",
    lipsLow: "#b4a0ff",
    brow: "rgba(14,22,90,0.66)",
    rim: "rgba(160,240,255,0.9)",
    hair: ["#0b1d5c", "#1d3bb0", "#2a58e6", "#35c9ff", "#8be8ff", "#d8f8ff", "#ffffff", "#ff795b"],
    hairMass: ["#050b30", "#14297e"],
    hairStyle: "plume",
    shoulders: ["#e8f6ff", "#7aa2ee", "#1a1f68"],
    drape: "rgba(10,14,80,",
    halo: "moon",
    haloColor: [190, 235, 255],
    seed: 29,
  },
};

type Ctx = CanvasRenderingContext2D;

function radial(ctx: Ctx, x: number, y: number, r: number, stops: [number, string][], sx = 1, sy = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const FACE =
  "M 322 168 C 405 168, 434 250, 426 330 C 420 402, 380 470, 322 484 C 262 472, 222 402, 218 330 C 210 250, 240 168, 322 168 Z";

function drawHalo(ctx: Ctx, t: Theme, rand: () => number) {
  const [r, g, b] = t.haloColor;
  const rgba = (a: number) => `rgba(${r},${g},${b},${a})`;
  if (t.halo === "sun") {
    const cx = 322;
    const cy = 318;
    const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 262);
    grad.addColorStop(0, rgba(0.1));
    grad.addColorStop(0.7, rgba(0.32));
    grad.addColorStop(0.93, "rgba(255,248,190,0.78)");
    grad.addColorStop(1, rgba(0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 262, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(0.7);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 286, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(0.42);
    ctx.beginPath();
    ctx.arc(cx, cy, 306, 0.2, Math.PI * 1.55);
    ctx.stroke();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2 + rand() * 0.04;
      const r0 = 296 + rand() * 6;
      const r1 = r0 + 12 + rand() * (i % 3 === 0 ? 44 : 20);
      ctx.strokeStyle = rgba(0.25 + rand() * 0.45);
      ctx.lineWidth = i % 3 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
  } else {
    // crescent: a disc with a bite taken out, built on its own layer
    const layer = document.createElement("canvas");
    layer.width = SAMPLE_W;
    layer.height = SAMPLE_H;
    const l = layer.getContext("2d");
    if (l) {
      const mg = l.createRadialGradient(300, 300, 20, 322, 320, 260);
      mg.addColorStop(0, "rgba(255,255,255,0.95)");
      mg.addColorStop(0.7, "rgba(190,235,255,0.9)");
      mg.addColorStop(1, "rgba(90,150,255,0.6)");
      l.fillStyle = mg;
      l.beginPath();
      l.arc(322, 320, 262, 0, Math.PI * 2);
      l.fill();
      l.globalCompositeOperation = "destination-out";
      l.beginPath();
      l.arc(392, 282, 236, 0, Math.PI * 2);
      l.fill();
      ctx.drawImage(layer, 0, 0);
    }
    ctx.strokeStyle = rgba(0.45);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(322, 320, 292, 2.2, 5.2);
    ctx.stroke();
    ctx.strokeStyle = rgba(0.22);
    ctx.beginPath();
    ctx.arc(322, 320, 314, 2.5, 4.9);
    ctx.stroke();
  }
  // stars
  for (let i = 0; i < 90; i++) {
    const x = rand() * SAMPLE_W;
    const y = rand() * (SAMPLE_H * 0.78);
    const dx = x - 322;
    const dy = y - 330;
    if (Math.hypot(dx, dy) < 250 && t.halo === "sun") continue;
    const s = 0.7 + rand() * 1.9;
    ctx.fillStyle = rgba(0.35 + rand() * 0.6);
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.fill();
    if (i % 11 === 0) {
      ctx.strokeStyle = rgba(0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - s * 4.5, y);
      ctx.lineTo(x + s * 4.5, y);
      ctx.moveTo(x, y - s * 4.5);
      ctx.lineTo(x, y + s * 4.5);
      ctx.stroke();
    }
  }
}

function drawShoulders(ctx: Ctx, t: Theme, rand: () => number) {
  ctx.beginPath();
  ctx.moveTo(20, 800);
  ctx.bezierCurveTo(40, 668, 150, 606, 244, 586);
  ctx.lineTo(404, 586);
  ctx.bezierCurveTo(500, 606, 600, 668, 624, 800);
  ctx.closePath();
  const g = ctx.createLinearGradient(80, 600, 560, 800);
  g.addColorStop(0, t.shoulders[0]);
  g.addColorStop(0.5, t.shoulders[1]);
  g.addColorStop(1, t.shoulders[2]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // folds of cloth
  for (let i = 0; i < 26; i++) {
    const x0 = 230 + rand() * 180;
    const sway = (rand() - 0.5) * 160;
    const dark = i % 2 === 0;
    ctx.strokeStyle = dark ? `${t.drape}${0.1 + rand() * 0.22})` : `rgba(255,255,255,${0.06 + rand() * 0.14})`;
    ctx.lineWidth = 2 + rand() * 7;
    ctx.beginPath();
    ctx.moveTo(x0, 592);
    ctx.bezierCurveTo(x0 + sway, 650, x0 + sway * 2.1, 720, x0 + sway * 2.6 + (x0 - 320) * 0.6, 810);
    ctx.stroke();
  }
  // neckline shadow
  radial(ctx, 324, 596, 120, [[0, `${t.drape}0.65)`], [1, `${t.drape}0)`]], 1.2, 0.7);
  ctx.restore();
  // collar rim
  ctx.strokeStyle = t.rim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(26, 790);
  ctx.bezierCurveTo(48, 668, 150, 608, 244, 588);
  ctx.stroke();
}

function drawNeck(ctx: Ctx, t: Theme) {
  ctx.beginPath();
  ctx.moveTo(262, 462);
  ctx.bezierCurveTo(268, 536, 260, 578, 236, 606);
  ctx.lineTo(412, 606);
  ctx.bezierCurveTo(386, 578, 380, 536, 384, 462);
  ctx.closePath();
  const g = ctx.createLinearGradient(250, 0, 394, 0);
  g.addColorStop(0, t.skin[1]);
  g.addColorStop(0.45, t.skin[2]);
  g.addColorStop(1, t.skin[3]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  radial(ctx, 324, 486, 110, [[0, "rgba(20,6,50,0.78)"], [1, "rgba(20,6,50,0)"]], 1.15, 0.8);
  radial(ctx, 300, 560, 50, [[0, "rgba(255,255,255,0.22)"], [1, "rgba(255,255,255,0)"]], 0.7, 1.6);
  ctx.restore();
}

function hairStroke(
  ctx: Ctx,
  t: Theme,
  rand: () => number,
  p: [number, number, number, number, number, number, number, number],
  wMin: number,
  wMax: number,
  aMin: number,
  aMax: number,
) {
  const col = t.hair[Math.floor(Math.pow(rand(), 1.35) * t.hair.length)];
  ctx.globalAlpha = aMin + rand() * (aMax - aMin);
  ctx.strokeStyle = col;
  ctx.lineWidth = wMin + rand() * (wMax - wMin);
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  ctx.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawHairBack(ctx: Ctx, t: Theme, rand: () => number) {
  ctx.lineCap = "round";
  const mass = ctx.createLinearGradient(0, 100, 0, 760);
  mass.addColorStop(0, t.hairMass[0]);
  mass.addColorStop(1, t.hairMass[1]);
  ctx.fillStyle = mass;
  ctx.beginPath();
  if (t.hairStyle === "long") {
    ctx.moveTo(322, 120);
    ctx.bezierCurveTo(130, 110, 100, 360, 70, 560);
    ctx.bezierCurveTo(60, 660, 120, 720, 190, 740);
    ctx.lineTo(470, 740);
    ctx.bezierCurveTo(540, 710, 590, 640, 572, 520);
    ctx.bezierCurveTo(540, 300, 500, 110, 322, 120);
  } else {
    ctx.moveTo(322, 150);
    ctx.bezierCurveTo(170, 120, 150, 40, 270, 16);
    ctx.bezierCurveTo(340, 0, 420, 40, 440, 150);
    ctx.bezierCurveTo(470, 260, 440, 330, 420, 380);
    ctx.lineTo(230, 380);
    ctx.bezierCurveTo(200, 320, 180, 220, 322, 150);
  }
  ctx.closePath();
  ctx.globalAlpha = 0.92;
  ctx.fill();
  ctx.globalAlpha = 1;

  const count = t.hairStyle === "long" ? 520 : 460;
  for (let i = 0; i < count; i++) {
    const a = Math.PI * (1.06 + rand() * 0.88); // along the top of the head
    const rx = 120 + rand() * 18;
    const ry = 136 + rand() * 16;
    const rx0 = 322 + Math.cos(a) * rx;
    const ry0 = 300 + Math.sin(a) * ry;
    const side = Math.cos(a) < 0 ? -1 : 1;
    if (t.hairStyle === "long") {
      const spread = 40 + rand() * 150;
      const endX = 322 + side * (110 + spread) + (rand() - 0.5) * 70;
      const endY = 520 + rand() * 250;
      hairStroke(
        ctx,
        t,
        rand,
        [
          rx0,
          ry0,
          322 + side * (rx + 70 + rand() * 90),
          ry0 - 10 + rand() * 40,
          endX + side * (rand() * 60),
          endY - 160 - rand() * 80,
          endX,
          endY,
        ],
        0.8,
        4.2,
        0.2,
        0.85,
      );
    } else {
      // flame: sweep up and back, tips curling away
      const lean = (rand() - 0.35) * 160;
      const tipX = 322 + lean + side * rand() * 90;
      const tipY = 10 + rand() * 120;
      hairStroke(
        ctx,
        t,
        rand,
        [
          rx0,
          ry0,
          rx0 + side * (20 + rand() * 50),
          ry0 - 100 - rand() * 60,
          tipX - side * 60,
          tipY + 90 + rand() * 40,
          tipX,
          tipY,
        ],
        0.8,
        3.8,
        0.25,
        0.9,
      );
    }
  }
}

function drawFace(ctx: Ctx, t: Theme) {
  const face = new Path2D(FACE);
  const base = ctx.createRadialGradient(280, 286, 10, 322, 330, 236);
  base.addColorStop(0, t.skin[0]);
  base.addColorStop(0.36, t.skin[1]);
  base.addColorStop(0.72, t.skin[2]);
  base.addColorStop(1, t.skin[3]);
  ctx.fillStyle = base;
  ctx.fill(face);

  ctx.save();
  ctx.clip(face);
  // the far side of the face falls into shadow
  const sh = ctx.createLinearGradient(318, 0, 436, 0);
  sh.addColorStop(0, "rgba(0,0,0,0)");
  sh.addColorStop(1, t.shade);
  ctx.fillStyle = sh;
  ctx.fillRect(300, 150, 160, 360);
  radial(ctx, 322, 540, 150, [[0, t.shade], [1, "rgba(0,0,0,0)"]], 1.1, 0.8);
  // blush and forehead light
  radial(ctx, 258, 372, 48, [[0, t.blush], [1, "rgba(0,0,0,0)"]]);
  radial(ctx, 386, 374, 40, [[0, t.blush], [1, "rgba(0,0,0,0)"]]);
  radial(ctx, 292, 214, 74, [[0, "rgba(255,255,255,0.42)"], [1, "rgba(255,255,255,0)"]], 1.1, 0.8);
  radial(ctx, 324, 470, 34, [[0, "rgba(255,255,255,0.26)"], [1, "rgba(255,255,255,0)"]], 1.3, 0.7);

  // eye sockets and lids
  const eye = (cx: number, cy: number, w: number, lift: number) => {
    radial(ctx, cx, cy - 2, w * 0.62, [[0, "rgba(40,14,80,0.62)"], [1, "rgba(40,14,80,0)"]], 1, 0.62);
    radial(ctx, cx, cy - 22, w * 0.5, [[0, "rgba(255,240,230,0.12)"], [1, "rgba(255,240,230,0)"]], 1, 0.4);
    ctx.strokeStyle = "rgba(40,12,64,0.9)";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy - lift);
    ctx.quadraticCurveTo(cx, cy + 20 - lift * 0.6, cx + w / 2, cy - lift);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 7; i++) {
      const u = i / 6;
      const x = cx - w / 2 + u * w;
      const y = cy - lift + 20 * 2 * u * (1 - u) * 0.5 * 1.0;
      ctx.beginPath();
      ctx.moveTo(x, y + 2);
      ctx.lineTo(x + (u - 0.5) * 6, y + 9 + Math.sin(u * Math.PI) * 4);
      ctx.stroke();
    }
  };
  eye(274, 304, 66, 0);
  eye(372, 306, 56, 0);

  // brows
  ctx.strokeStyle = t.brow;
  ctx.lineCap = "round";
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(236, 270);
  ctx.quadraticCurveTo(274, 246, 312, 268);
  ctx.stroke();
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(342, 268);
  ctx.quadraticCurveTo(378, 250, 410, 272);
  ctx.stroke();

  // nose
  ctx.save();
  ctx.shadowColor = "rgba(255,246,236,0.55)";
  ctx.shadowBlur = 14;
  ctx.strokeStyle = "rgba(255,246,236,0.5)";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(318, 304);
  ctx.quadraticCurveTo(316, 360, 312, 392);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.shadowColor = t.shade;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = t.shade;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(342, 306);
  ctx.quadraticCurveTo(348, 360, 348, 396);
  ctx.stroke();
  ctx.restore();
  radial(ctx, 328, 410, 26, [[0, t.shade], [1, "rgba(0,0,0,0)"]], 1.2, 0.45);
  radial(ctx, 312, 404, 9, [[0, "rgba(30,6,50,0.7)"], [1, "rgba(30,6,50,0)"]], 1, 0.6);
  radial(ctx, 344, 404, 9, [[0, "rgba(30,6,50,0.7)"], [1, "rgba(30,6,50,0)"]], 1, 0.6);
  radial(ctx, 326, 392, 18, [[0, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]]);

  // lips
  ctx.beginPath();
  ctx.moveTo(284, 438);
  ctx.quadraticCurveTo(306, 422, 326, 432);
  ctx.quadraticCurveTo(346, 422, 370, 438);
  ctx.quadraticCurveTo(326, 450, 284, 438);
  ctx.closePath();
  ctx.fillStyle = t.lipsTop;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(286, 439);
  ctx.quadraticCurveTo(326, 452, 368, 439);
  ctx.quadraticCurveTo(354, 472, 326, 474);
  ctx.quadraticCurveTo(298, 472, 286, 439);
  ctx.closePath();
  const lg = ctx.createLinearGradient(0, 440, 0, 474);
  lg.addColorStop(0, t.lipsTop);
  lg.addColorStop(1, t.lipsLow);
  ctx.fillStyle = lg;
  ctx.fill();
  radial(ctx, 326, 460, 20, [[0, "rgba(255,255,255,0.45)"], [1, "rgba(255,255,255,0)"]], 1, 0.28);
  ctx.strokeStyle = "rgba(50,12,56,0.75)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(284, 438);
  ctx.quadraticCurveTo(326, 450, 370, 438);
  ctx.stroke();
  ctx.restore();

  // rim light down the lit edge
  ctx.save();
  ctx.clip(face);
  ctx.strokeStyle = t.rim;
  ctx.lineWidth = 5;
  ctx.shadowColor = t.rim;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(240, 196);
  ctx.bezierCurveTo(212, 260, 214, 330, 232, 396);
  ctx.bezierCurveTo(246, 440, 276, 470, 318, 482);
  ctx.stroke();
  ctx.restore();
}

function drawHairFront(ctx: Ctx, t: Theme, rand: () => number) {
  ctx.lineCap = "round";
  const n = t.hairStyle === "long" ? 150 : 120;
  for (let i = 0; i < n; i++) {
    const u = rand();
    if (t.hairStyle === "long") {
      // a side part sweeping across the forehead and down past the ear
      const sx = 300 + (rand() - 0.5) * 24;
      const sy = 166 + rand() * 6;
      const ex = 206 + rand() * 40 - u * 10;
      const ey = 330 + rand() * 150;
      hairStroke(
        ctx,
        t,
        rand,
        [sx, sy, 250 - rand() * 50, 150 + rand() * 30, ex - 36, ey - 130, ex, ey],
        0.8,
        3.2,
        0.35,
        0.95,
      );
      if (i % 3 === 0) {
        const sx2 = 330 + (rand() - 0.5) * 20;
        const ex2 = 432 + rand() * 24;
        const ey2 = 300 + rand() * 170;
        hairStroke(
          ctx,
          t,
          rand,
          [sx2, 164, 392, 150 + rand() * 20, ex2 + 10, ey2 - 120, ex2, ey2],
          0.8,
          2.8,
          0.3,
          0.9,
        );
      }
    } else {
      // short swept fringe with a few loose strands
      const sx = 244 + rand() * 160;
      const sy = 162 + rand() * 14;
      hairStroke(
        ctx,
        t,
        rand,
        [sx, sy, sx + 20 + rand() * 40, sy - 40, sx + 40 + rand() * 80, sy - 90 - rand() * 40, sx + 60 + rand() * 90, sy - 120 - rand() * 80],
        0.8,
        3,
        0.4,
        0.95,
      );
    }
  }
  // a single bright strand of light
  ctx.strokeStyle = t.rim;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(300, 168);
  ctx.bezierCurveTo(250, 160, 214, 250, 204, 360);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Draws one of the built-in pictures onto a fresh 640x800 canvas. Browser only. */
export function drawSample(id: SampleId): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_W;
  canvas.height = SAMPLE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const t = THEMES[id];
  const rand = mulberry32(t.seed);
  drawHalo(ctx, t, rand);
  ctx.save();
  if (t.mirror) {
    ctx.translate(SAMPLE_W, 0);
    ctx.scale(-1, 1);
  }
  drawHairBack(ctx, t, rand);
  drawShoulders(ctx, t, rand);
  drawNeck(ctx, t);
  drawFace(ctx, t);
  drawHairFront(ctx, t, rand);
  ctx.restore();
  return canvas;
}
