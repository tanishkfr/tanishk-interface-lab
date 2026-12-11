/**
 * Text measurement layout for Kinetic Type.
 *
 * Canvas fillText does not know about lines, tracking or fitting, so the engine
 * measures every grapheme once and this module turns those measurements into
 * centred glyph boxes, a ring of orbit targets and the four Type-on entrance
 * poses. Nothing here touches the DOM, which keeps it testable in node.
 */

export const MAX_BODIES = 60;
export const LINE_HEIGHT = 1.02;
export const GLYPH_HEIGHT = 0.74;

export interface MeasuredGlyph {
  text: string;
  advance: number;
  isSpace: boolean;
}

export interface LaidGlyph {
  text: string;
  /** Body order, spaces excluded. */
  index: number;
  line: number;
  /** Position in the line, spaces included. */
  slot: number;
  /** Centre of the glyph box. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutOptions {
  width: number;
  height: number;
  size: number;
  /** Percent of the em added between graphemes. */
  tracking: number;
  lineHeight?: number;
  marginX?: number;
  marginY?: number;
  maxBodies?: number;
}

export interface TextLayout {
  glyphs: LaidGlyph[];
  /** Shrink applied to fit the stage. 1 means the requested size fits. */
  scale: number;
  fontSize: number;
  lineCount: number;
  truncated: boolean;
  contentWidth: number;
  contentHeight: number;
}

/**
 * Split text into grapheme clusters per line. Intl.Segmenter keeps emoji and
 * Indic clusters together; Array.from is the fallback for older engines.
 */
export function segmentText(text: string): string[][] {
  const segmenter =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
      : null;
  return text.replace(/\r\n?/g, "\n").split("\n").map((line) => {
    if (!line) return [];
    if (segmenter) {
      return Array.from(segmenter.segment(line), (part) => part.segment);
    }
    return Array.from(line);
  });
}

export function isBlank(glyph: string): boolean {
  return glyph.trim().length === 0;
}

const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;

export function layoutText(
  measures: MeasuredGlyph[][],
  options: LayoutOptions,
): TextLayout {
  const {
    width,
    height,
    size,
    tracking,
    lineHeight = LINE_HEIGHT,
    marginX = Math.max(20, Math.min(64, width * 0.075)),
    marginY = Math.max(52, Math.min(110, height * 0.16)),
    maxBodies = MAX_BODIES,
  } = options;
  const safeSize = clamp(size, 8, 900);
  const trackingPx = (tracking / 100) * safeSize;
  const lines = measures.length ? measures : [[]];
  const lineWidths = lines.map((line) =>
    line.reduce(
      (total, glyph, index) =>
        total + Math.max(0, glyph.advance) + (index > 0 ? trackingPx : 0),
      0,
    ),
  );
  const maxLineWidth = Math.max(1, ...lineWidths);
  const availableWidth = Math.max(40, width - marginX * 2);
  const availableHeight = Math.max(40, height - marginY * 2);
  const contentHeightAtOne = (lines.length - 1) * lineHeight * safeSize + safeSize;
  const scale = clamp(
    Math.min(1, availableWidth / maxLineWidth, availableHeight / contentHeightAtOne),
    0.08,
    1,
  );
  const fontSize = safeSize * scale;
  const contentWidth = maxLineWidth * scale;
  const contentHeight = contentHeightAtOne * scale;
  const firstLineY = height / 2 - contentHeight / 2 + fontSize / 2;
  const glyphs: LaidGlyph[] = [];
  let index = 0;
  let truncated = false;

  lines.forEach((line, lineNumber) => {
    let cursor = width / 2 - (lineWidths[lineNumber] * scale) / 2;
    line.forEach((glyph, slot) => {
      const advance = Math.max(0, glyph.advance) * scale;
      const centerX = cursor + advance / 2;
      if (!glyph.isSpace) {
        if (index < maxBodies) {
          glyphs.push({
            text: glyph.text,
            index,
            line: lineNumber,
            slot,
            x: centerX,
            y: firstLineY + lineNumber * lineHeight * fontSize,
            w: Math.max(advance, fontSize * 0.06),
            h: fontSize * GLYPH_HEIGHT,
          });
          index += 1;
        } else {
          truncated = true;
        }
      }
      cursor += advance + trackingPx * scale;
    });
  });

  return {
    glyphs,
    scale,
    fontSize,
    lineCount: lines.length,
    truncated,
    contentWidth,
    contentHeight,
  };
}

export interface RingPoint {
  x: number;
  y: number;
  angle: number;
}

/** Targets for the Orbit behaviour: a slowly turning ring of glyph centres. */
export function ringTargets(
  count: number,
  width: number,
  height: number,
  phase: number,
  radiusScale = 0.33,
): RingPoint[] {
  if (count <= 0) return [];
  const cx = width / 2;
  const cy = height * 0.49;
  const radius = Math.max(52, Math.min(width, height) * radiusScale);
  const points: RingPoint[] = [];
  for (let i = 0; i < count; i++) {
    const angle = phase + (i / count) * Math.PI * 2 - Math.PI / 2;
    points.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      angle: angle + Math.PI / 2,
    });
  }
  return points;
}

export type EntranceVariant = "slide" | "scale" | "blur" | "rotate";

export const ENTRANCE_VARIANTS: readonly EntranceVariant[] = [
  "slide",
  "scale",
  "blur",
  "rotate",
];

export function entranceVariant(index: number): EntranceVariant {
  return ENTRANCE_VARIANTS[((index % ENTRANCE_VARIANTS.length) + ENTRANCE_VARIANTS.length) % ENTRANCE_VARIANTS.length];
}

export function easeOutCubic(t: number): number {
  const p = clamp(t, 0, 1);
  return 1 - Math.pow(1 - p, 3);
}

export function easeOutBack(t: number): number {
  const p = clamp(t, 0, 1);
  const c1 = 1.28;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
}

export interface EntrancePose {
  x: number;
  y: number;
  scale: number;
  angle: number;
  alpha: number;
  blur: number;
}

/**
 * Pose for a glyph during the Type-on entrance. `progress` 0 is offstage, 1 is
 * the resting layout. The four variants cycle per glyph so a phrase arrives as
 * a wave of different moves rather than one repeated fade.
 */
export function entrancePose(
  variant: EntranceVariant,
  progress: number,
  glyph: { x: number; y: number; w: number; h: number },
  size: number,
): EntrancePose {
  const t = easeOutBack(progress);
  const rest: EntrancePose = {
    x: glyph.x,
    y: glyph.y,
    scale: 1,
    angle: 0,
    alpha: 1,
    blur: 0,
  };
  if (progress >= 1) return rest;
  const remaining = 1 - t;
  switch (variant) {
    case "slide":
      return {
        x: glyph.x - (glyph.w + size * 0.9) * remaining,
        y: glyph.y,
        scale: 1,
        angle: -0.22 * remaining,
        alpha: clamp(t * 1.6, 0, 1),
        blur: 0,
      };
    case "scale":
      return {
        x: glyph.x,
        y: glyph.y,
        scale: 0.16 + t * 0.84,
        angle: 0.34 * remaining,
        alpha: clamp(t * 2.2, 0, 1),
        blur: 0,
      };
    case "blur":
      return {
        x: glyph.x,
        y: glyph.y + size * 0.34 * remaining,
        scale: 1,
        angle: 0,
        alpha: clamp(t * 1.3, 0, 1),
        blur: 14 * remaining,
      };
    case "rotate":
      return {
        x: glyph.x,
        y: glyph.y - size * 0.42 * remaining,
        scale: 0.86 + t * 0.14,
        angle: -1.1 * remaining,
        alpha: clamp(t * 1.4, 0, 1),
        blur: 0,
      };
  }
}

export interface ScatterPose {
  x: number;
  y: number;
  angle: number;
}

/** Deterministic pseudo-random in [0,1) so replays look designed, not noisy. */
export function hashUnit(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}
