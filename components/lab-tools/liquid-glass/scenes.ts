/**
 * The three pictures the glass sits on. Each one is drawn with Canvas 2D into a texture that
 * the shader samples. Heavy parts (type, cards, grids) are rendered once into a cached layer;
 * only the moving parts are redrawn per frame, so a frame costs a few draws and one upload.
 */
import type { SceneKind } from "./params";

export interface Fonts {
  sans: string;
  mono: string;
}

export interface Scene {
  kind: SceneKind;
  /** True when something moves with time. A static scene is uploaded once. */
  animated: boolean;
  /** Paints one frame. The context transform is set by the caller to scale CSS px to canvas px. */
  draw(ctx: CanvasRenderingContext2D, t: number): void;
}

const INK = "#23241f";
const PAPER = "#f1efe5";
const PAPER_HI = "#f8f7f1";
const ACID = "#e5e94b";
const VIOLET = "#5834d7";
const CORAL = "#ff795b";

const resolved = new Map<string, string>();
/** Reads the real family stack behind a CSS variable so canvas text matches the page. */
export function resolveFonts(): Fonts {
  const one = (variable: string, fallback: string) => {
    const hit = resolved.get(variable);
    if (hit) return hit;
    if (typeof document === "undefined") return fallback;
    const probe = document.createElement("span");
    probe.style.cssText = `position:absolute;visibility:hidden;font-family:var(${variable})`;
    document.body.appendChild(probe);
    const family = getComputedStyle(probe).fontFamily || fallback;
    probe.remove();
    resolved.set(variable, family);
    return family;
  };
  return {
    sans: one("--lab-font-sans", "system-ui, sans-serif"),
    mono: one("--lab-font-mono", "ui-monospace, monospace"),
  };
}

type Ctx = CanvasRenderingContext2D;

function makeLayer(W: number, H: number, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(W * scale));
  canvas.height = Math.max(1, Math.round(H * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  return { canvas, ctx };
}

function spacing(ctx: Ctx, px: number) {
  if ("letterSpacing" in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small tiling film-grain pattern, built once. */
function grainPattern(ctx: Ctx): CanvasPattern | null {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  const r = rng(7);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r() * 255;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return ctx.createPattern(c, "repeat");
}

function rgbOf(color: string): string {
  if (color.startsWith("#") && color.length === 7) {
    return `${parseInt(color.slice(1, 3), 16)},${parseInt(color.slice(3, 5), 16)},${parseInt(color.slice(5, 7), 16)}`;
  }
  return "255,255,255";
}

/** A soft round colour. The fade stays in the same hue; fading to black would dirty the mix. */
function blob(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  const rgb = rgbOf(color);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(0.5, `rgba(${rgb},0.55)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

/* ═══════════════════════════ Poster ═══════════════════════════ */

function buildPoster(W: number, H: number, scale: number, fonts: Fonts): Scene {
  const portrait = W < H * 0.92;
  const pad = Math.round(clampN(W * 0.045, 18, 44));
  const layer = makeLayer(W, H, scale);
  const c = layer.ctx;

  // Headline, fitted to the space it has.
  const lines = ["Light bends", "toward the", "curious."];
  c.font = `800 100px ${fonts.sans}`;
  spacing(c, -4.5);
  const widest = Math.max(...lines.map((l) => c.measureText(l).width));
  const avail = portrait ? W - pad * 2 : W * 0.64 - pad;
  const hs = Math.min(avail / widest * 100, portrait ? W * 0.2 : H * 0.172);
  const lead = hs * 0.9;
  const headTop = pad + (portrait ? 34 : 44);

  // Meta row.
  c.font = `500 ${portrait ? 10 : 11}px ${fonts.mono}`;
  spacing(c, 1.1);
  c.fillStyle = INK;
  c.textBaseline = "alphabetic";
  c.globalAlpha = 0.78;
  c.fillText("LAB / EXPERIMENT 07", pad, pad + 8);
  c.textAlign = "right";
  c.fillText(portrait ? "REFRACTION" : "REFRACTION STUDY", W - pad, pad + 8);
  c.textAlign = "left";
  c.globalAlpha = 1;
  c.fillStyle = INK;
  c.fillRect(pad, pad + 20, W - pad * 2, 1);

  // Headline.
  c.font = `800 ${hs}px ${fonts.sans}`;
  spacing(c, -hs * 0.045);
  lines.forEach((line, i) => {
    const y = headTop + hs * 0.78 + i * lead;
    if (i === 2) {
      c.fillStyle = PAPER_HI;
      c.strokeStyle = INK;
      c.lineWidth = Math.max(1.5, hs * 0.018);
      c.lineJoin = "round";
      c.strokeText(line, pad, y);
      c.fillText(line, pad, y);
    } else {
      c.fillStyle = INK;
      c.fillText(line, pad, y);
    }
  });
  const headBottom = headTop + hs * 0.78 + 2 * lead + hs * 0.22;

  // Standfirst.
  const sfSize = portrait ? 13 : clampN(W * 0.0125, 12, 15.5);
  c.font = `450 ${sfSize}px ${fonts.sans}`;
  spacing(c, 0);
  c.fillStyle = INK;
  const sfX = portrait ? pad : W * 0.7;
  const sfW = portrait ? W - pad * 2 : W - pad - sfX;
  const sfY = portrait ? headBottom + 6 : headTop + hs * 0.78 + lead * 0.4;
  const standfirst =
    "A pane of glass is a lens with opinions. Everything behind it bends at the rim, splits into colour, and softens in the middle.";
  wrapText(c, standfirst, sfX, sfY, sfW, sfSize * 1.45, 5);

  // Ticker band.
  const bandH = portrait ? 30 : clampN(H * 0.07, 30, 46);
  const bandY = portrait ? headBottom + sfSize * 1.45 * 4 + 22 : Math.max(headBottom + 20, H * 0.635);
  c.fillStyle = INK;
  c.fillRect(0, bandY, W, bandH);

  // Cards.
  const cards = [
    { label: "LATENCY", value: "42", unit: "ms", color: VIOLET },
    { label: "FRAME RATE", value: "60", unit: "fps", color: CORAL },
    { label: "INDEX", value: "1.52", unit: "n", color: INK },
    { label: "SPREAD", value: "0.42", unit: "disp", color: VIOLET },
  ];
  const cardsTop = bandY + bandH + (portrait ? 14 : 16);
  const gap = portrait ? 10 : 14;
  const cols = portrait ? 2 : 4;
  const rows = Math.ceil(cards.length / cols);
  const cardH = Math.max(
    54,
    Math.min(portrait ? 92 : 132, (H - cardsTop - pad - gap * (rows - 1)) / rows),
  );
  const cardW = (W - pad * 2 - gap * (cols - 1)) / cols;
  const slots: { x: number; y: number; w: number; h: number; color: string }[] = [];
  cards.forEach((card, i) => {
    const x = pad + (i % cols) * (cardW + gap);
    const y = cardsTop + Math.floor(i / cols) * (cardH + gap);
    slots.push({ x, y, w: cardW, h: cardH, color: card.color });
    roundRect(c, x, y, cardW, cardH, 14);
    c.fillStyle = "rgba(248,247,241,0.94)";
    c.fill();
    c.fillStyle = INK;
    c.globalAlpha = 0.62;
    c.font = `500 10px ${fonts.mono}`;
    spacing(c, 1);
    c.fillText(card.label, x + 14, y + 22);
    c.globalAlpha = 1;
    c.font = `800 ${Math.min(34, cardH * 0.34)}px ${fonts.sans}`;
    spacing(c, -1);
    c.fillStyle = INK;
    c.fillText(card.value, x + 14, y + cardH * 0.64);
    const vw = c.measureText(card.value).width;
    c.font = `500 11px ${fonts.mono}`;
    spacing(c, 0.5);
    c.globalAlpha = 0.6;
    c.fillText(card.unit, x + 18 + vw, y + cardH * 0.64);
    c.globalAlpha = 1;
  });

  // Ring sticker position.
  const ringR = portrait ? Math.min(46, W * 0.115) : clampN(W * 0.082, 44, 96);
  const ringX = portrait ? W - pad - ringR - 2 : W * 0.82;
  const ringY = portrait
    ? headTop + hs * 0.78 + 2 * lead - ringR * 0.55
    : headTop + ringR + 6;

  let grain: CanvasPattern | null = null;

  return {
    kind: "poster",
    animated: true,
    draw(ctx, t) {
      // Ground and drifting colour.
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#c5dcf5");
      g.addColorStop(1, "#a9c9ee");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const R = Math.max(W, H);
      blob(ctx, W * (0.18 + 0.05 * Math.sin(t * 0.35)), H * (0.78 + 0.05 * Math.cos(t * 0.3)), R * 0.5, VIOLET, 0.9);
      blob(ctx, W * (0.82 + 0.05 * Math.cos(t * 0.28)), H * (0.28 + 0.06 * Math.sin(t * 0.33)), R * 0.46, CORAL, 0.92);
      blob(ctx, W * (0.55 + 0.07 * Math.sin(t * 0.22)), H * (0.92 + 0.03 * Math.cos(t * 0.4)), R * 0.4, ACID, 0.88);
      blob(ctx, W * (0.4 + 0.06 * Math.cos(t * 0.26)), H * (0.2 + 0.05 * Math.sin(t * 0.37)), R * 0.32, "#ffffff", 0.7);

      ctx.drawImage(layer.canvas, 0, 0, W, H);

      // Ticker text.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, bandY, W, bandH);
      ctx.clip();
      ctx.font = `700 ${portrait ? 11 : 13}px ${fonts.mono}`;
      spacing(ctx, 1.6);
      ctx.fillStyle = ACID;
      ctx.textBaseline = "middle";
      const unit = "REFRACTION   /   DISPERSION   /   FROST   /   RIM LIGHT   /   ";
      const uw = ctx.measureText(unit).width || 1;
      const off = (t * 58) % uw;
      for (let x = -off; x < W; x += uw) ctx.fillText(unit, x, bandY + bandH / 2 + 1);
      ctx.restore();
      ctx.textBaseline = "alphabetic";

      // Card sparklines.
      slots.forEach((s, i) => {
        const x0 = s.x + s.w * 0.52;
        const x1 = s.x + s.w - 14;
        const yb = s.y + s.h - 16;
        const hh = s.h * 0.42;
        ctx.beginPath();
        const n = 26;
        for (let k = 0; k <= n; k++) {
          const u = k / n;
          const v =
            0.5 +
            0.32 * Math.sin(u * 7 + t * (0.9 + i * 0.25) + i * 1.7) +
            0.14 * Math.sin(u * 17 - t * 1.3);
          const px = x0 + (x1 - x0) * u;
          const py = yb - hh * v;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2.2;
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.lineTo(x1, yb + 2);
        ctx.lineTo(x0, yb + 2);
        ctx.closePath();
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = s.color;
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      // Ring sticker.
      ctx.save();
      ctx.translate(ringX, ringY);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.fillStyle = ACID;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.rotate(t * 0.35);
      ctx.fillStyle = INK;
      ctx.font = `700 ${Math.max(9, ringR * 0.16)}px ${fonts.mono}`;
      spacing(ctx, 0);
      const ring = "BEND · SPLIT · SOFTEN · BEND · SPLIT · SOFTEN · ";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const step = (Math.PI * 2) / ring.length;
      for (let k = 0; k < ring.length; k++) {
        ctx.save();
        ctx.rotate(k * step);
        ctx.fillText(ring[k], 0, -ringR * 0.74);
        ctx.restore();
      }
      ctx.rotate(-t * 0.7);
      ctx.lineWidth = Math.max(2, ringR * 0.045);
      ctx.lineCap = "round";
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-ringR * 0.36, 0);
        ctx.lineTo(ringR * 0.36, 0);
        ctx.stroke();
      }
      ctx.restore();
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";

      // Film grain.
      grain ??= grainPattern(ctx);
      if (grain) {
        ctx.globalAlpha = 0.045;
        ctx.globalCompositeOperation = "overlay";
        ctx.fillStyle = grain;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
    },
  };
}

function wrapText(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxLines: number,
) {
  const words = text.split(" ");
  let line = "";
  let n = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (c.measureText(test).width > maxW && line) {
      c.fillText(line, x, y + n * lineH);
      line = word;
      n++;
      if (n >= maxLines) return;
    } else {
      line = test;
    }
  }
  if (line && n < maxLines) c.fillText(line, x, y + n * lineH);
}

function clampN(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}

/* ═══════════════════════════ Field ═══════════════════════════ */

function buildField(W: number, H: number, scale: number, fonts: Fonts): Scene {
  const layer = makeLayer(W, H, scale);
  const c = layer.ctx;
  const sunX = W * 0.68;
  const sunY = H * 0.46;
  const sunR = Math.min(W, H) * 0.2;

  // Contour rings around the sun and a fine grid: thin lines make the bend easy to read.
  c.strokeStyle = "#ffffff";
  c.lineWidth = 1;
  for (let i = 1; i <= 22; i++) {
    c.globalAlpha = Math.max(0.05, 0.34 - i * 0.012);
    c.beginPath();
    c.arc(sunX, sunY, sunR * (0.9 + i * 0.3), 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 0.14;
  const cell = clampN(Math.round(Math.min(W, H) / 12), 28, 64);
  c.beginPath();
  for (let x = 0; x <= W; x += cell) {
    c.moveTo(x + 0.5, 0);
    c.lineTo(x + 0.5, H);
  }
  for (let y = 0; y <= H; y += cell) {
    c.moveTo(0, y + 0.5);
    c.lineTo(W, y + 0.5);
  }
  c.stroke();
  c.globalAlpha = 1;

  // Labels.
  c.fillStyle = "#ffffff";
  c.font = `500 11px ${fonts.mono}`;
  spacing(c, 1.2);
  c.globalAlpha = 0.85;
  c.fillText("FIELD 07 / DUSK GRADIENT", 22, 34);
  c.textAlign = "right";
  c.fillText("N 41.2  E 12.6", W - 22, 34);
  c.textAlign = "left";
  c.globalAlpha = 1;
  // Outlined type across the middle gives the glass something precise to bend.
  const os = clampN(W * 0.15, 54, 230);
  c.font = `800 ${os}px ${fonts.sans}`;
  spacing(c, -os * 0.045);
  c.strokeStyle = "rgba(255,255,255,0.8)";
  c.lineWidth = 1.6;
  c.lineJoin = "round";
  c.strokeText("Dusk", 22, H * 0.3 + os * 0.3);
  c.strokeText("light", 22 + os * 0.9, H * 0.3 + os * 1.22);
  c.font = `800 ${clampN(W * 0.1, 44, 150)}px ${fonts.sans}`;
  spacing(c, -clampN(W * 0.1, 44, 150) * 0.05);
  c.fillStyle = "rgba(255,255,255,0.92)";
  c.fillText("Golden", 22, H - clampN(W * 0.1, 44, 150) * 0.95 - 26);
  c.fillText("hour", 22, H - 26);

  const bokeh = (() => {
    const r = rng(23);
    return Array.from({ length: 16 }, () => ({
      x: r(),
      y: r(),
      s: 0.025 + r() * 0.07,
      ph: r() * 6.28,
      sp: 0.05 + r() * 0.12,
      hue: r(),
    }));
  })();
  let grain: CanvasPattern | null = null;

  return {
    kind: "field",
    animated: true,
    draw(ctx, t) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#1b1a4a");
      g.addColorStop(0.38, "#5b2f9a");
      g.addColorStop(0.62, "#d8567e");
      g.addColorStop(0.82, "#ff9a6b");
      g.addColorStop(1, "#ffd08a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      ctx.globalCompositeOperation = "screen";
      const R = Math.max(W, H);
      blob(ctx, W * (0.2 + 0.06 * Math.sin(t * 0.3)), H * 0.3, R * 0.42, "#3b6bff", 0.55);
      blob(ctx, W * (0.82 + 0.05 * Math.cos(t * 0.27)), H * (0.78 + 0.04 * Math.sin(t * 0.4)), R * 0.4, "#ff4f9a", 0.5);
      // Sun with a slow breath.
      const breath = 1 + 0.025 * Math.sin(t * 0.8);
      const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR * 2.2 * breath);
      sg.addColorStop(0, "rgba(255,246,200,1)");
      sg.addColorStop(0.42, "rgba(255,200,120,0.95)");
      sg.addColorStop(0.5, "rgba(255,140,110,0.5)");
      sg.addColorStop(1, "rgba(255,120,110,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";

      ctx.drawImage(layer.canvas, 0, 0, W, H);

      // Drifting bokeh.
      ctx.globalCompositeOperation = "lighter";
      for (const b of bokeh) {
        const x = ((b.x + t * b.sp * 0.05 + Math.sin(t * 0.3 + b.ph) * 0.02) % 1.1) * W;
        const y = (b.y + Math.sin(t * 0.25 + b.ph) * 0.03) * H;
        const r = b.s * Math.min(W, H) * 1.4;
        const bg = ctx.createRadialGradient(x, y, 0, x, y, r);
        const col = b.hue < 0.5 ? "255,226,190" : "190,215,255";
        bg.addColorStop(0, `rgba(${col},0.0)`);
        bg.addColorStop(0.72, `rgba(${col},0.1)`);
        bg.addColorStop(0.9, `rgba(${col},0.3)`);
        bg.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = bg;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = "source-over";

      grain ??= grainPattern(ctx);
      if (grain) {
        ctx.globalAlpha = 0.05;
        ctx.globalCompositeOperation = "overlay";
        ctx.fillStyle = grain;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
    },
  };
}

/* ═══════════════════════════ Dense type ═══════════════════════════ */

const COPY = [
  "Glass bends light because light moves more slowly inside it. A ray that meets the surface at an angle changes direction, and by how much depends on one number, the index of refraction. For window glass that number is about 1.5.",
  "In the flat middle of a pane nothing seems to happen. Near a curved rim the surface tilts, rays are thrown sideways, and the picture behind folds in on itself. That fold is the whole look of liquid glass.",
  "Each colour travels at a slightly different speed, so each bends by a slightly different amount. Red leaves the rim first, blue last. The gap between them is dispersion, and it is why a prism draws a rainbow.",
  "Frosting is the opposite instinct. Instead of bending the picture cleanly it scatters it, trading detail for calm. A little frost behind small type keeps it readable; a lot turns the scene into colour.",
  "Light that grazes the edge of a bevel does not pass through at all. It skims along the surface and leaves as a bright line, strongest on the side that faces the lamp and faint on the side that does not.",
  "A good refraction shader needs only a few ingredients: a shape described by distance, a normal taken from that distance, Snell's law, and a texture to look through. Everything else is taste.",
  "Type is the hardest test. Straight stems curve, counters swell, and a headline can break into pieces that no longer line up. If the words still read through the glass, the glass is doing its job.",
  "Real lenses also magnify. A convex surface gathers rays toward a point, so what sits near the centre appears larger and what sits near the edge appears pulled inward. Drag the pane over this column and watch the lines.",
];

const HEADS = ["Refraction", "Dispersion", "Frost", "The rim", "Distance", "Type", "Lenses"];

function buildType(W: number, H: number, scale: number, fonts: Fonts): Scene {
  const portrait = W < 560;
  const cols = portrait ? 2 : W > 1200 ? 4 : 3;
  const pad = portrait ? 18 : 30;
  const gutter = portrait ? 14 : 28;
  const colW = (W - pad * 2 - gutter * (cols - 1)) / cols;
  const size = portrait ? 11.5 : 13.5;
  const lineH = size * 1.5;
  const period = Math.ceil((H + lineH * 6) / lineH) * lineH + lineH * 2;
  const strip = makeLayer(W, period, scale);
  const c = strip.ctx;

  const body = `450 ${size}px ${fonts.sans}`;
  let paragraphIndex = 0;
  for (let col = 0; col < cols; col++) {
    const x = pad + col * (colW + gutter);
    let y = lineH * 1.2;
    let p = col * 2 + paragraphIndex;
    let headN = col * 2;
    while (y < period - lineH) {
      // Heading.
      c.font = `800 ${size * 1.9}px ${fonts.sans}`;
      spacing(c, -size * 0.07);
      c.fillStyle = INK;
      c.fillText(HEADS[headN % HEADS.length], x, y + size * 0.6);
      y += size * 2.1;
      headN++;
      // A marker rule.
      c.fillStyle = col % 2 === 0 ? VIOLET : CORAL;
      c.fillRect(x, y - size * 0.9, 26, 3);
      y += size * 0.5;
      // Two paragraphs per heading.
      for (let k = 0; k < 2 && y < period - lineH; k++) {
        c.font = body;
        spacing(c, 0);
        y = justify(c, COPY[p % COPY.length], x, y, colW, lineH, period - lineH, k === 1 ? ACID : null);
        y += lineH * 0.8;
        p++;
      }
    }
  }
  paragraphIndex = 0;

  // Fixed furniture over the scrolling text: a masthead rule, a huge numeral and a pull quote.
  const furniture = makeLayer(W, H, scale);
  const f = furniture.ctx;
  f.fillStyle = INK;
  f.fillRect(0, 0, W, 3);
  f.font = `500 10px ${fonts.mono}`;
  spacing(f, 1);
  f.fillStyle = INK;
  f.globalAlpha = 0.7;
  f.fillText("THE LAB GAZETTE", pad, 15);
  f.textAlign = "right";
  f.fillText("ON GLASS AND LIGHT", W - pad, 15);
  f.textAlign = "left";
  f.globalAlpha = 1;
  const qs = clampN(W * (portrait ? 0.19 : 0.125), 56, 190);
  f.font = `800 ${qs}px ${fonts.sans}`;
  spacing(f, -qs * 0.05);
  f.fillStyle = VIOLET;
  f.globalAlpha = 0.92;
  f.fillText("Bend", pad + (portrait ? 0 : colW * 0.4), H * 0.52);
  f.fillStyle = CORAL;
  f.fillText("the light.", pad + (portrait ? 0 : colW * 0.4), H * 0.52 + qs * 0.9);
  f.globalAlpha = 1;

  return {
    kind: "type",
    animated: true,
    draw(ctx, t) {
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, W, H);
      const off = (t * 16) % period;
      ctx.drawImage(strip.canvas, 0, -off, W, period);
      ctx.drawImage(strip.canvas, 0, period - off, W, period);
      ctx.drawImage(furniture.canvas, 0, 0, W, H);
    },
  };
}

/** Greedy line breaking with justified spacing. Returns the y after the last line. */
function justify(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  w: number,
  lineH: number,
  limit: number,
  highlight: string | null,
): number {
  const words = text.split(" ");
  let line: string[] = [];
  let first = true;
  const flush = (last: boolean) => {
    if (!line.length) return;
    const natural = c.measureText(line.join(" ")).width;
    const gaps = line.length - 1;
    const extra = last || gaps === 0 ? 0 : (w - natural) / gaps;
    const space = c.measureText(" ").width;
    if (highlight && first) {
      c.fillStyle = highlight;
      c.fillRect(x - 3, y - lineH * 0.78, Math.min(w, natural + extra * gaps) + 6, lineH * 0.95);
    }
    c.fillStyle = INK;
    let cx = x;
    for (const word of line) {
      c.fillText(word, cx, y);
      cx += c.measureText(word).width + space + extra;
    }
    y += lineH;
    first = false;
    line = [];
  };
  for (const word of words) {
    const test = [...line, word].join(" ");
    if (c.measureText(test).width > w && line.length) {
      flush(false);
      if (y > limit) return y;
    }
    line.push(word);
  }
  flush(true);
  return y;
}

/* ═══════════════════════════ factory ═══════════════════════════ */

export function buildScene(
  kind: SceneKind,
  W: number,
  H: number,
  scale: number,
  fonts: Fonts,
): Scene {
  const w = Math.max(64, Math.round(W));
  const h = Math.max(64, Math.round(H));
  switch (kind) {
    case "field":
      return buildField(w, h, scale, fonts);
    case "type":
      return buildType(w, h, scale, fonts);
    default:
      return buildPoster(w, h, scale, fonts);
  }
}
