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

/* ═══════════════════════════ Poster (a calm product page) ═══════════════════════════ */

function buildPoster(W: number, H: number, scale: number, fonts: Fonts): Scene {
  const portrait = W < H * 0.92;
  const pad = Math.round(clampN(W * 0.05, 20, 56));
  const layer = makeLayer(W, H, scale);
  const c = layer.ctx;
  const ink = "#1d1d1b";
  const muted = "#6f6e66";

  // Static layer: paper, nav, copy, buttons, feature row. Fine type and hairlines give the
  // glass real edges to bend without shouting over it.
  c.fillStyle = "#f5f2ea";
  c.fillRect(0, 0, W, H);

  // Nav.
  const navY = pad + 8;
  c.textBaseline = "middle";
  c.fillStyle = ink;
  c.font = `650 ${portrait ? 15 : 17}px ${fonts.sans}`;
  spacing(c, -0.3);
  c.fillText("Fieldnotes", pad, navY);
  spacing(c, 0);
  if (!portrait) {
    c.font = `450 13.5px ${fonts.sans}`;
    c.fillStyle = muted;
    let nx = W - pad - 112;
    for (const l of ["Pricing", "Studio", "Journal"]) {
      const w = c.measureText(l).width;
      nx -= w;
      c.fillText(l, nx, navY);
      nx -= 28;
    }
    c.fillStyle = ink;
    roundRect(c, W - pad - 96, navY - 16, 96, 32, 16);
    c.fill();
    c.fillStyle = "#f5f2ea";
    c.font = `550 13px ${fonts.sans}`;
    c.textAlign = "center";
    c.fillText("Get access", W - pad - 48, navY + 0.5);
    c.textAlign = "left";
  }
  c.strokeStyle = "rgba(29,29,27,0.1)";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(pad, navY + 28.5);
  c.lineTo(W - pad, navY + 28.5);
  c.stroke();

  // Copy block.
  const colW = portrait ? W - pad * 2 : Math.min(W * 0.44, 520);
  let y = navY + (portrait ? 60 : 84);
  c.textBaseline = "alphabetic";
  c.font = `550 12px ${fonts.mono}`;
  spacing(c, 0.9);
  c.fillStyle = muted;
  c.fillText("SPRING EDITION  ·  NOW OPEN", pad, y);
  spacing(c, 0);
  y += portrait ? 34 : 46;
  const hs = clampN(colW / 8.4, 30, portrait ? 44 : 62);
  c.font = `600 ${hs}px ${fonts.sans}`;
  spacing(c, -hs * 0.035);
  c.fillStyle = ink;
  const head = ["Quiet tools", "for careful work."];
  for (const line of head) {
    c.fillText(line, pad, y);
    y += hs * 1.06;
  }
  spacing(c, 0);
  y += portrait ? 10 : 16;
  c.font = `400 ${portrait ? 15 : 16.5}px ${fonts.sans}`;
  c.fillStyle = muted;
  wrapText(
    c,
    "Notebooks, planners and pens made slowly, in small batches, for people who write things down.",
    pad,
    y,
    colW,
    portrait ? 22 : 25,
    3,
  );
  y += (portrait ? 22 : 25) * 3 + 14;
  // Buttons.
  c.fillStyle = ink;
  roundRect(c, pad, y, 132, 42, 21);
  c.fill();
  c.fillStyle = "#f5f2ea";
  c.font = `550 14px ${fonts.sans}`;
  c.fillText("Shop the edition", pad + 20, y + 26);
  c.strokeStyle = "rgba(29,29,27,0.22)";
  roundRect(c, pad + 144, y + 0.5, 112, 41, 20.5);
  c.stroke();
  c.fillStyle = ink;
  c.fillText("Our story", pad + 144 + 24, y + 26);

  // Feature row (landscape only).
  if (!portrait) {
    const fy = H - pad - 74;
    const cols = 3;
    const gap = 28;
    const cw = (W - pad * 2 - gap * (cols - 1)) / cols;
    const feats = [
      ["01", "Paper that takes ink", "120 gsm, acid-free, no ghosting."],
      ["02", "Lays flat", "Thread-sewn spines open to any page."],
      ["03", "Made to order", "Ships in five days, never boxed twice."],
    ];
    feats.forEach(([n, t, d], i) => {
      const x = pad + i * (cw + gap);
      c.strokeStyle = "rgba(29,29,27,0.14)";
      c.beginPath();
      c.moveTo(x, fy - 12.5);
      c.lineTo(x + cw, fy - 12.5);
      c.stroke();
      c.font = `500 11px ${fonts.mono}`;
      c.fillStyle = muted;
      c.fillText(n, x, fy + 6);
      c.font = `600 15px ${fonts.sans}`;
      c.fillStyle = ink;
      c.fillText(t, x + 30, fy + 6);
      c.font = `400 13.5px ${fonts.sans}`;
      c.fillStyle = muted;
      c.fillText(d, x + 30, fy + 28);
    });
  }

  // Picture card geometry.
  const pw = portrait ? W - pad * 2 : W - pad * 2 - colW - 40;
  const px = portrait ? pad : W - pad - pw;
  const py = portrait ? Math.min(H - pad - 150, y + 70) : navY + 52;
  const ph = portrait ? Math.max(120, H - pad - py) : H - pad - 112 - py;
  let grain: CanvasPattern | null = null;

  return {
    kind: "poster",
    animated: true,
    draw(ctx, t) {
      ctx.drawImage(layer.canvas, 0, 0, W, H);

      // The picture: a soft, slow-moving colour field, like a printed photograph.
      ctx.save();
      roundRect(ctx, px, py, pw, ph, 22);
      ctx.clip();
      const g = ctx.createLinearGradient(px, py, px, py + ph);
      g.addColorStop(0, "#e9d8c4");
      g.addColorStop(1, "#cfae92");
      ctx.fillStyle = g;
      ctx.fillRect(px, py, pw, ph);
      const R = Math.max(pw, ph);
      blob(ctx, px + pw * (0.3 + 0.04 * Math.sin(t * 0.3)), py + ph * (0.35 + 0.04 * Math.cos(t * 0.27)), R * 0.5, "#e9a98a", 0.9);
      blob(ctx, px + pw * (0.75 + 0.04 * Math.cos(t * 0.25)), py + ph * (0.7 + 0.05 * Math.sin(t * 0.31)), R * 0.46, "#8fa58b", 0.85);
      blob(ctx, px + pw * (0.62 + 0.05 * Math.sin(t * 0.2)), py + ph * 0.18, R * 0.34, "#f6efe2", 0.8);
      // A notebook, drawn plainly.
      const nw = Math.min(pw * 0.34, 190);
      const nh = nw * 1.3;
      const nx = px + pw * 0.5 - nw / 2;
      const ny = py + ph * 0.5 - nh / 2 + Math.sin(t * 0.5) * 2;
      ctx.shadowColor = "rgba(40,28,18,0.32)";
      ctx.shadowBlur = 36;
      ctx.shadowOffsetY = 18;
      ctx.fillStyle = "#2c3a33";
      roundRect(ctx, nx, ny, nw, nh, 8);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(nx + nw * 0.1, ny, 3, nh);
      ctx.fillStyle = "#e9dcc6";
      roundRect(ctx, nx + nw * 0.24, ny + nh * 0.18, nw * 0.52, nh * 0.22, 3);
      ctx.fill();
      ctx.fillStyle = "#2c3a33";
      ctx.font = `600 ${nw * 0.075}px ${fonts.mono}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillText("FIELD NOTES", nx + nw * 0.5, ny + nh * 0.29);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.restore();

      // Film grain, very light.
      grain ??= grainPattern(ctx);
      if (grain) {
        ctx.globalAlpha = 0.03;
        ctx.globalCompositeOperation = "multiply";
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
