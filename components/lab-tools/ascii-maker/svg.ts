/**
 * Vector and text exports for ASCII Maker. Pure string building — no DOM.
 */

import {
  brailleRows,
  cellColor,
  ditherBinary,
  escapeXml,
  glyphRows,
  halftoneDots,
  rgbToHex,
  type ArtSettings,
  type Capture,
  type RGB,
} from "./core.ts";

const BRAILLE_FONT =
  '"Segoe UI Symbol", "Apple Symbols", "Noto Sans Symbols 2", "DejaVu Sans Mono", monospace';

const TEXT_ASPECT = 1.62;

function n(v: number): string {
  return (Math.round(v * 100) / 100).toString();
}

function colorAt(cap: Capture, s: ArtSettings, i: number): RGB {
  return cellColor(
    [cap.rgb[i * 3] * 255, cap.rgb[i * 3 + 1] * 255, cap.rgb[i * 3 + 2] * 255],
    cap.tone[i],
    s.colorMode,
    s.ink,
    s.accent,
  );
}

export interface SvgOptions {
  /** Pixels per character cell. */
  cell?: number;
}

/** Vector export: real `<text>`, `<circle>` and `<rect>` elements. */
export function svgFromCapture(cap: Capture, s: ArtSettings, opts: SvgOptions = {}): string {
  const cell = Math.max(6, opts.cell ?? 12);
  const textMode = cap.mode === "ascii" || cap.mode === "braille";
  const cellW = cell;
  const cellH = textMode ? cell * TEXT_ASPECT : cell;
  const cols = cap.cols;
  const rows = cap.rows;
  const w = cols * cellW;
  const h = rows * cellH;
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}">`,
  );
  out.push(`<rect width="${n(w)}" height="${n(h)}" fill="${rgbToHex(s.paper)}"/>`);

  if (textMode) {
    const font = cap.mode === "braille" ? BRAILLE_FONT : s.fontStack;
    const fontSize = cellW * 1.55;
    const lines =
      cap.mode === "braille"
        ? brailleRows(cap.dotTone ?? cap.tone, cap.dotCols ?? cols * 2, cap.dotRows ?? rows * 4, s.threshold)
        : glyphRows(cap.tone, cols, rows, s.ramp);
    const mono = s.colorMode === "mono";
    lines.forEach((line, y) => {
      const ty = (y + 0.79) * cellH;
      if (mono) {
        out.push(
          `<text x="0" y="${n(ty)}" font-family="${escapeXml(font)}" font-size="${n(fontSize)}" fill="${rgbToHex(s.ink)}" textLength="${n(w)}" lengthAdjust="spacingAndGlyphs" xml:space="preserve">${escapeXml(line)}</text>`,
        );
        return;
      }
      let run = "";
      let runStart = 0;
      let runColor = "";
      const flush = () => {
        if (!run) return;
        out.push(
          `<text x="${n(runStart * cellW)}" y="${n(ty)}" font-family="${escapeXml(font)}" font-size="${n(fontSize)}" fill="${runColor}" textLength="${n(run.length * cellW)}" lengthAdjust="spacingAndGlyphs" xml:space="preserve">${escapeXml(run)}</text>`,
        );
      };
      for (let x = 0; x < line.length; x++) {
        const c = rgbToHex(colorAt(cap, s, y * cols + x));
        if (run && c !== runColor) {
          flush();
          run = "";
        }
        if (!run) {
          runStart = x;
          runColor = c;
        }
        run += line[x];
      }
      flush();
    });
  } else if (cap.mode === "dot") {
    const accentOn = s.accentHighlights && s.colorMode === "mono";
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const t = cap.tone[i];
        if (t < 0.06) continue;
        const r = 0.46 * cellW * Math.sqrt(t);
        const c = accentOn && t > 0.94 ? s.accent : colorAt(cap, s, i);
        out.push(
          `<circle cx="${n((x + 0.5) * cellW)}" cy="${n((y + 0.5) * cellH)}" r="${n(r)}" fill="${rgbToHex(c)}"/>`,
        );
      }
    }
  } else if (cap.mode === "halftone") {
    const field = halftoneDots(cap.tone, cols, rows);
    const accentOn = s.accentHighlights && s.colorMode === "mono";
    for (let i = 0; i < field.count; i++) {
      const x = field.xs[i];
      const y = field.ys[i];
      const cellIdx = Math.min(rows - 1, Math.max(0, Math.round(y - 0.5))) * cols + Math.min(cols - 1, Math.max(0, Math.round(x - 0.5)));
      const c = accentOn && field.ts[i] > 0.94 ? s.accent : colorAt(cap, s, cellIdx);
      out.push(
        `<circle cx="${n(x * cellW)}" cy="${n(y * cellH)}" r="${n(field.rs[i] * cellW)}" fill="${rgbToHex(c)}"/>`,
      );
    }
  } else {
    const bits = ditherBinary(cap.tone, cols, rows, s.dither, s.threshold);
    let runStart = -1;
    let runColor = "";
    const flush = (end: number) => {
      if (runStart < 0) return;
      out.push(
        `<rect x="${n(runStart * cellW)}" y="${n((Math.floor(runStart / cols) * cellH))}" width="${n((end - runStart) * cellW)}" height="${n(cellH)}" fill="${runColor}"/>`,
      );
      runStart = -1;
    };
    for (let i = 0; i < bits.length; i++) {
      const on = bits[i] === 1;
      const c = on ? rgbToHex(colorAt(cap, s, i)) : "";
      if (runStart >= 0 && (!on || c !== runColor || i % cols === 0)) flush(i);
      if (on) {
        runStart = i;
        runColor = c;
      }
    }
    flush(bits.length);
  }

  out.push("</svg>");
  return out.join("\n");
}

/** Plain text: braille rows when in braille mode, ramp rows otherwise. */
export function textFromCapture(cap: Capture, s: ArtSettings): string {
  const lines =
    cap.mode === "braille"
      ? brailleRows(cap.dotTone ?? cap.tone, cap.dotCols ?? cap.cols * 2, cap.dotRows ?? cap.rows * 4, s.threshold)
      : glyphRows(cap.tone, cap.cols, cap.rows, s.ramp);
  return `${lines.join("\n")}\n`;
}
