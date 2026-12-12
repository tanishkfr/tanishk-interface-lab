"use client";
/**
 * Canvas renderer for ASCII Maker. Everything visual lives here: one frame in,
 * one painted target out, plus a capture of the grid for vector/text exports.
 */

import {
  autoLevels,
  brailleRows,
  cellAspectFor,
  cellColor,
  clamp,
  ditherBinary,
  glyphRows,
  halftoneDots,
  layoutFor,
  sampleCells,
  toneGrid,
  type ArtSettings,
  type Capture,
  type HalftoneField,
  type Layout,
  type RGB,
} from "./core.ts";

export interface FrameSource {
  /** null fills the whole available box (used by the procedural sample). */
  aspect: number | null;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, time: number) => void;
}

export interface RenderOptions {
  /** Device pixel scale for the target (dpr for live, 2 for PNG, 1 for GIF). */
  scale?: number;
  /** Lens ring; off for file exports. */
  overlay?: boolean;
  /** Temporal smoothing of luminance, for moving sources. */
  temporal?: boolean;
}

const BRAILLE_FONT =
  '"Segoe UI Symbol", "Apple Symbols", "Noto Sans Symbols 2", "DejaVu Sans Mono", monospace';

function css(rgb: RGB): string {
  return `rgb(${Math.round(rgb[0])} ${Math.round(rgb[1])} ${Math.round(rgb[2])})`;
}

function makeImage(cols: number, rows: number): ImageData {
  return new ImageData(new Uint8ClampedArray(cols * rows * 4), cols, rows);
}

export class AsciiEngine {
  private src = document.createElement("canvas");
  private mask = document.createElement("canvas");
  private color = document.createElement("canvas");
  private prevTone: Float32Array | null = null;

  render(
    target: HTMLCanvasElement,
    width: number,
    height: number,
    frame: FrameSource,
    s: ArtSettings,
    time: number,
    opts: RenderOptions = {},
  ): Capture | null {
    const scale = Math.max(0.5, opts.scale ?? 1);
    const cellAspect = cellAspectFor(s.mode);
    const layout = layoutFor(width, height, frame.aspect, s.cellSize, cellAspect);
    if (layout.cols < 4 || layout.rows < 2) return null;

    const devW = Math.max(1, Math.round(width * scale));
    const devH = Math.max(1, Math.round(height * scale));
    if (target.width !== devW) target.width = devW;
    if (target.height !== devH) target.height = devH;
    const ctx = target.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = css(s.paper);
    ctx.fillRect(0, 0, width, height);

    // 1. Source → a small offscreen at roughly the dot resolution.
    const ratio = layout.h / layout.w;
    const sampleCols = s.mode === "braille" ? layout.cols * 2 : layout.cols;
    const sw = Math.round(clamp(sampleCols * 2.6, 220, 620));
    const sh = Math.max(1, Math.round(sw * ratio));
    if (this.src.width !== sw) this.src.width = sw;
    if (this.src.height !== sh) this.src.height = sh;
    const sctx = this.src.getContext("2d", { willReadFrequently: true });
    if (!sctx) return null;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.fillStyle = "#000";
    sctx.fillRect(0, 0, sw, sh);
    sctx.imageSmoothingEnabled = true;
    frame.draw(sctx, sw, sh, time);
    let pixels: ImageData;
    try {
      pixels = sctx.getImageData(0, 0, sw, sh);
    } catch {
      return null;
    }

    // 2. Sample the grid. Braille packs 2×4 dots per character.
    const cols = layout.cols;
    const rows = layout.rows;
    const braille = s.mode === "braille";
    const dotCols = braille ? cols * 2 : cols;
    const dotRows = braille ? rows * 4 : rows;
    const cells = sampleCells(pixels, dotCols, dotRows, s.lens);

    let dotTone: Float32Array | undefined;
    let tone: Float32Array;
    if (braille) {
      dotTone = toneGrid(cells.lum, dotCols, dotRows, {
        contrast: s.contrast,
        gamma: s.gamma,
        edge: s.edge,
        invert: s.invert,
        levels: autoLevels(cells.lum),
      });
      tone = new Float32Array(cols * rows);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          let sum = 0;
          for (let dy = 0; dy < 4; dy++) {
            for (let dx = 0; dx < 2; dx++) {
              sum += dotTone[(y * 4 + dy) * dotCols + x * 2 + dx] ?? 0;
            }
          }
          tone[y * cols + x] = sum / 8;
        }
      }
    } else {
      tone = toneGrid(cells.lum, cols, rows, {
        contrast: s.contrast,
        gamma: s.gamma,
        edge: s.edge,
        invert: s.invert,
        levels: autoLevels(cells.lum),
      });
      if (opts.temporal) {
        if (this.prevTone && this.prevTone.length === tone.length) {
          for (let i = 0; i < tone.length; i++) tone[i] = tone[i] * 0.62 + this.prevTone[i] * 0.38;
        }
        this.prevTone = Float32Array.from(tone);
      } else {
        this.prevTone = null;
      }
    }

    // 3. One colour per character cell.
    const charRgb = new Float32Array(cols * rows * 3);
    if (braille) {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          let r = 0;
          let g = 0;
          let b = 0;
          for (let dy = 0; dy < 4; dy++) {
            for (let dx = 0; dx < 2; dx++) {
              const o = ((y * 4 + dy) * dotCols + x * 2 + dx) * 3;
              r += cells.rgb[o];
              g += cells.rgb[o + 1];
              b += cells.rgb[o + 2];
            }
          }
          const o = (y * cols + x) * 3;
          charRgb[o] = r / 8;
          charRgb[o + 1] = g / 8;
          charRgb[o + 2] = b / 8;
        }
      }
    } else {
      charRgb.set(cells.rgb);
    }

    const colorCtx = this.color.getContext("2d");
    if (!colorCtx) return null;
    if (this.color.width !== cols) this.color.width = cols;
    if (this.color.height !== rows) this.color.height = rows;
    const colorImg = makeImage(cols, rows);
    const cd = colorImg.data;
    for (let i = 0; i < cols * rows; i++) {
      const c = cellColor(
        [charRgb[i * 3] * 255, charRgb[i * 3 + 1] * 255, charRgb[i * 3 + 2] * 255],
        tone[i],
        s.colorMode,
        s.ink,
        s.accent,
      );
      cd[i * 4] = c[0];
      cd[i * 4 + 1] = c[1];
      cd[i * 4 + 2] = c[2];
      cd[i * 4 + 3] = 255;
    }
    colorCtx.putImageData(colorImg, 0, 0);

    const accentOn =
      s.accentHighlights &&
      s.colorMode === "mono" &&
      (s.mode === "dot" || s.mode === "halftone");

    if (s.mode === "dither") {
      const bits = ditherBinary(tone, cols, rows, s.dither, s.threshold);
      const img = makeImage(cols, rows);
      const d = img.data;
      for (let i = 0; i < bits.length; i++) {
        if (bits[i]) {
          d[i * 4] = cd[i * 4];
          d[i * 4 + 1] = cd[i * 4 + 1];
          d[i * 4 + 2] = cd[i * 4 + 2];
        } else {
          d[i * 4] = s.paper[0];
          d[i * 4 + 1] = s.paper[1];
          d[i * 4 + 2] = s.paper[2];
        }
        d[i * 4 + 3] = 255;
      }
      colorCtx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.color, 0, 0, cols, rows, layout.x, layout.y, layout.w, layout.h);
      ctx.imageSmoothingEnabled = true;
      if (opts.overlay) drawLens(ctx, layout, s);
      return {
        mode: s.mode,
        cols,
        rows,
        tone,
        rgb: charRgb,
        aspect: layout.w / layout.h,
        rect: { x: layout.x, y: layout.y, w: layout.w, h: layout.h },
      };
    }

    // 4. Draw the art as a white mask, then tint it with the colour grid.
    if (this.mask.width !== devW) this.mask.width = devW;
    if (this.mask.height !== devH) this.mask.height = devH;
    const mctx = this.mask.getContext("2d");
    if (!mctx) return null;
    mctx.setTransform(scale, 0, 0, scale, 0, 0);
    mctx.clearRect(0, 0, width, height);
    mctx.fillStyle = "#fff";

    const accent: { x: number; y: number; r: number }[] = [];
    let field: HalftoneField | null = null;
    if (braille) {
      mctx.font = `500 100px ${BRAILLE_FONT}`;
      const advance = Math.max(20, mctx.measureText("⠿".repeat(10)).width / 10);
      mctx.font = `500 ${(layout.cellW * 100) / advance}px ${BRAILLE_FONT}`;
      mctx.textBaseline = "middle";
      const lines = brailleRows(dotTone ?? tone, dotCols, dotRows, s.threshold);
      for (let y = 0; y < rows && y < lines.length; y++) {
        drawRow(mctx, lines[y], layout.x, layout.y + (y + 0.5) * layout.cellH, cols * layout.cellW);
      }
    } else if (s.mode === "ascii") {
      mctx.font = `500 100px ${s.fontStack}`;
      const advance = Math.max(20, mctx.measureText("MMMMMMMMMM").width / 10);
      mctx.font = `500 ${(layout.cellW * 100) / advance}px ${s.fontStack}`;
      mctx.textBaseline = "middle";
      const lines = glyphRows(tone, cols, rows, s.ramp);
      for (let y = 0; y < rows; y++) {
        drawRow(mctx, lines[y], layout.x, layout.y + (y + 0.5) * layout.cellH, cols * layout.cellW);
      }
    } else if (s.mode === "dot") {
      mctx.beginPath();
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          const t = tone[i];
          if (t < 0.06) continue;
          const r = 0.46 * layout.cellW * Math.sqrt(t);
          const cx = layout.x + (x + 0.5) * layout.cellW;
          const cy = layout.y + (y + 0.5) * layout.cellH;
          if (accentOn && t > 0.94) {
            accent.push({ x: cx, y: cy, r });
            continue;
          }
          mctx.moveTo(cx + r, cy);
          mctx.arc(cx, cy, r, 0, Math.PI * 2);
        }
      }
      mctx.fill();
    } else {
      field = halftoneDots(tone, cols, rows);
      mctx.beginPath();
      for (let i = 0; i < field.count; i++) {
        const r = field.rs[i] * layout.cellW;
        const cx = layout.x + field.xs[i] * layout.cellW;
        const cy = layout.y + field.ys[i] * layout.cellH;
        if (accentOn && field.ts[i] > 0.94) {
          accent.push({ x: cx, y: cy, r });
          continue;
        }
        mctx.moveTo(cx + r, cy);
        mctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
      mctx.fill();
    }

    mctx.globalCompositeOperation = "source-in";
    mctx.imageSmoothingEnabled = true;
    mctx.drawImage(this.color, 0, 0, cols, rows, layout.x, layout.y, layout.w, layout.h);
    mctx.globalCompositeOperation = "source-over";

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.mask, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    if (accent.length) {
      ctx.fillStyle = css(s.accent);
      ctx.beginPath();
      for (const d of accent) {
        ctx.moveTo(d.x + d.r, d.y);
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    if (opts.overlay) drawLens(ctx, layout, s);

    return {
      mode: s.mode,
      cols,
      rows,
      tone,
      rgb: charRgb,
      dotTone,
      dotCols: braille ? dotCols : undefined,
      dotRows: braille ? dotRows : undefined,
      aspect: layout.w / layout.h,
      rect: { x: layout.x, y: layout.y, w: layout.w, h: layout.h },
    };
  }
}

/** Draws one monospace row stretched to exactly `width` px, so fallback fonts
 * (block shades, braille) can never drift out of the cell grid. */
function drawRow(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  width: number,
) {
  const measured = ctx.measureText(line).width;
  if (measured <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width / measured, 1);
  ctx.fillText(line, 0, 0);
  ctx.restore();
}

function drawLens(ctx: CanvasRenderingContext2D, layout: Layout, s: ArtSettings) {
  if (!s.lens) return;
  const cx = layout.x + s.lens.x * layout.w;
  const cy = layout.y + s.lens.y * layout.h;
  const r = Math.max(8, s.lens.radius * layout.w);
  ctx.save();
  ctx.globalAlpha = 0.38;
  ctx.strokeStyle = css(s.ink);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = css(s.ink);
  ctx.beginPath();
  ctx.arc(cx, cy, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
