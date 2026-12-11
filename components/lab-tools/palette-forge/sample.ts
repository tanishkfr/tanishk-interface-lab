/**
 * Procedural sample imagery for Palette Forge: three small abstract posters
 * painted into a plain RGBA buffer. No files, no network, identical on every
 * machine — the same buffer feeds the canvas and the extractor.
 */
import { hexToRgb, type Rgb } from "./color.ts";

export type RasterImage = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

export type SampleId = "bloom" | "dusk" | "citrus";

export const SAMPLE_IMAGES: {
  id: SampleId;
  label: string;
  caption: string;
}[] = [
  { id: "bloom", label: "Bloom", caption: "Coral and teal on deep navy" },
  { id: "dusk", label: "Dusk", caption: "Moonlight over violet ridges" },
  { id: "citrus", label: "Citrus", caption: "Acid and coral on warm paper" },
];

type Color = Rgb;

type Shape =
  | {
      kind: "blob";
      x: number;
      y: number;
      rx: number;
      ry: number;
      color: Color;
      alpha: number;
      soft: number;
    }
  | {
      kind: "wave";
      base: number;
      amp: number;
      freq: number;
      phase: number;
      color: Color;
      alpha: number;
      soft: number;
    }
  | {
      kind: "panel";
      x: number;
      y: number;
      w: number;
      h: number;
      radius: number;
      color: Color;
      alpha: number;
      soft: number;
      shadow: number;
    }
  | {
      kind: "bar";
      x: number;
      y: number;
      w: number;
      h: number;
      radius: number;
      color: Color;
      alpha: number;
    }
  | {
      kind: "ring";
      x: number;
      y: number;
      radius: number;
      width: number;
      color: Color;
      alpha: number;
    };

type Scene = {
  top: Color;
  bottom: Color;
  glow: Color;
  glowAt: [number, number];
  glowAlpha: number;
  vignette: number;
  grain: number;
  shapes: Shape[];
};

const c = (hex: string): Color => hexToRgb(hex) ?? { r: 0, g: 0, b: 0 };

const SCENES: Record<SampleId, Scene> = {
  bloom: {
    top: c("#111a30"),
    bottom: c("#3d1d36"),
    glow: c("#5834d7"),
    glowAt: [0.82, 0.16],
    glowAlpha: 0.6,
    vignette: 0.2,
    grain: 3,
    shapes: [
      {
        kind: "blob",
        x: 0.73,
        y: 0.32,
        rx: 0.27,
        ry: 0.34,
        color: c("#ff795b"),
        alpha: 1,
        soft: 0.06,
      },
      {
        kind: "ring",
        x: 0.73,
        y: 0.32,
        radius: 0.325,
        width: 0.006,
        color: c("#f1efe5"),
        alpha: 0.32,
      },
      {
        kind: "blob",
        x: 0.29,
        y: 0.26,
        rx: 0.1,
        ry: 0.1,
        color: c("#f1efe5"),
        alpha: 1,
        soft: 0.02,
      },
      {
        kind: "ring",
        x: 0.29,
        y: 0.26,
        radius: 0.155,
        width: 0.005,
        color: c("#f1efe5"),
        alpha: 0.45,
      },
      {
        kind: "wave",
        base: 0.78,
        amp: 0.055,
        freq: 1.1,
        phase: 1.4,
        color: c("#3fbfae"),
        alpha: 1,
        soft: 0.008,
      },
      {
        kind: "wave",
        base: 0.9,
        amp: 0.045,
        freq: 1.8,
        phase: 0.4,
        color: c("#2b7f8f"),
        alpha: 1,
        soft: 0.008,
      },
      {
        kind: "blob",
        x: 0.55,
        y: 0.64,
        rx: 0.018,
        ry: 0.018,
        color: c("#e5e94b"),
        alpha: 1,
        soft: 0.035,
      },
      {
        kind: "panel",
        x: 0.735,
        y: 0.72,
        w: 0.3,
        h: 0.28,
        radius: 0.045,
        color: c("#f1efe5"),
        alpha: 1,
        soft: 0.006,
        shadow: 0.22,
      },
      {
        kind: "bar",
        x: 0.66,
        y: 0.663,
        w: 0.15,
        h: 0.012,
        radius: 0.006,
        color: c("#23241f"),
        alpha: 0.9,
      },
      {
        kind: "bar",
        x: 0.66,
        y: 0.7,
        w: 0.1,
        h: 0.009,
        radius: 0.0045,
        color: c("#23241f"),
        alpha: 0.6,
      },
      {
        kind: "bar",
        x: 0.66,
        y: 0.735,
        w: 0.062,
        h: 0.026,
        radius: 0.013,
        color: c("#ff795b"),
        alpha: 1,
      },
    ],
  },
  dusk: {
    top: c("#0b1330"),
    bottom: c("#221a45"),
    glow: c("#5834d7"),
    glowAt: [0.5, 0.72],
    glowAlpha: 0.5,
    vignette: 0.24,
    grain: 2.5,
    shapes: [
      {
        kind: "blob",
        x: 0.27,
        y: 0.28,
        rx: 0.1,
        ry: 0.1,
        color: c("#f1efe5"),
        alpha: 1,
        soft: 0.015,
      },
      {
        kind: "ring",
        x: 0.27,
        y: 0.28,
        radius: 0.15,
        width: 0.004,
        color: c("#f1efe5"),
        alpha: 0.3,
      },
      {
        kind: "blob",
        x: 0.71,
        y: 0.2,
        rx: 0.14,
        ry: 0.026,
        color: c("#ff795b"),
        alpha: 0.95,
        soft: 0.3,
      },
      {
        kind: "blob",
        x: 0.84,
        y: 0.12,
        rx: 0.012,
        ry: 0.012,
        color: c("#e5e94b"),
        alpha: 1,
        soft: 0.05,
      },
      {
        kind: "blob",
        x: 0.62,
        y: 0.4,
        rx: 0.009,
        ry: 0.009,
        color: c("#f1efe5"),
        alpha: 0.8,
        soft: 0.08,
      },
      {
        kind: "wave",
        base: 0.66,
        amp: 0.075,
        freq: 1.05,
        phase: 0.5,
        color: c("#5834d7"),
        alpha: 1,
        soft: 0.008,
      },
      {
        kind: "wave",
        base: 0.8,
        amp: 0.05,
        freq: 1.7,
        phase: 2.6,
        color: c("#2d7c8a"),
        alpha: 1,
        soft: 0.008,
      },
      {
        kind: "wave",
        base: 0.92,
        amp: 0.03,
        freq: 2.4,
        phase: 1.2,
        color: c("#12172c"),
        alpha: 1,
        soft: 0.01,
      },
      {
        kind: "bar",
        x: 0.5,
        y: 0.055,
        w: 0.24,
        h: 0.004,
        radius: 0.002,
        color: c("#f1efe5"),
        alpha: 0.5,
      },
    ],
  },
  citrus: {
    top: c("#f4ead6"),
    bottom: c("#f7d6b4"),
    glow: c("#e5e94b"),
    glowAt: [0.74, 0.46],
    glowAlpha: 0.75,
    vignette: 0.12,
    grain: 2,
    shapes: [
      {
        kind: "blob",
        x: 0.7,
        y: 0.44,
        rx: 0.3,
        ry: 0.3,
        color: c("#e5e94b"),
        alpha: 1,
        soft: 0.05,
      },
      {
        kind: "blob",
        x: 0.31,
        y: 0.63,
        rx: 0.26,
        ry: 0.24,
        color: c("#ff795b"),
        alpha: 1,
        soft: 0.05,
      },
      {
        kind: "ring",
        x: 0.52,
        y: 0.52,
        radius: 0.3,
        width: 0.005,
        color: c("#23241f"),
        alpha: 0.5,
      },
      {
        kind: "blob",
        x: 0.79,
        y: 0.74,
        rx: 0.062,
        ry: 0.062,
        color: c("#3fbfae"),
        alpha: 1,
        soft: 0.04,
      },
      {
        kind: "panel",
        x: 0.3,
        y: 0.255,
        w: 0.36,
        h: 0.26,
        radius: 0.04,
        color: c("#f1efe5"),
        alpha: 1,
        soft: 0.006,
        shadow: 0.18,
      },
      {
        kind: "bar",
        x: 0.165,
        y: 0.175,
        w: 0.2,
        h: 0.013,
        radius: 0.0065,
        color: c("#23241f"),
        alpha: 0.9,
      },
      {
        kind: "bar",
        x: 0.165,
        y: 0.215,
        w: 0.12,
        h: 0.009,
        radius: 0.0045,
        color: c("#23241f"),
        alpha: 0.55,
      },
      {
        kind: "bar",
        x: 0.165,
        y: 0.25,
        w: 0.07,
        h: 0.03,
        radius: 0.015,
        color: c("#5834d7"),
        alpha: 1,
      },
      {
        kind: "blob",
        x: 0.58,
        y: 0.82,
        rx: 0.015,
        ry: 0.015,
        color: c("#23241f"),
        alpha: 0.85,
        soft: 0.06,
      },
    ],
  },
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(y, 668265263) ^
    Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const TAU = Math.PI * 2;

/** Deterministic poster as RGBA bytes. Width/height are capped at 2048 for sanity. */
export function createSampleImage(
  width: number,
  height: number,
  id: SampleId = "bloom",
): RasterImage {
  const w = Math.max(1, Math.min(2048, Math.round(width)));
  const h = Math.max(1, Math.min(2048, Math.round(height)));
  const scene = SCENES[id] ?? SCENES.bloom;
  const data = new Uint8ClampedArray(w * h * 4);

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const bgT = smoothstep(0, 1, v);
    const bgR = scene.top.r + (scene.bottom.r - scene.top.r) * bgT;
    const bgG = scene.top.g + (scene.bottom.g - scene.top.g) * bgT;
    const bgB = scene.top.b + (scene.bottom.b - scene.top.b) * bgT;

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      let r = bgR;
      let g = bgG;
      let b = bgB;

      // Wide coloured glow behind everything.
      const gdx = u - scene.glowAt[0];
      const gdy = v - scene.glowAt[1];
      const glowA =
        scene.glowAlpha *
        (1 - smoothstep(0, 0.72, Math.sqrt(gdx * gdx + gdy * gdy)));
      if (glowA > 0) {
        r += (scene.glow.r - r) * glowA;
        g += (scene.glow.g - g) * glowA;
        b += (scene.glow.b - b) * glowA;
      }

      for (const shape of scene.shapes) {
        let a = 0;
        if (shape.kind === "blob") {
          const dx = (u - shape.x) / shape.rx;
          const dy = (v - shape.y) / shape.ry;
          a =
            1 -
            smoothstep(
              1 - shape.soft,
              1 + shape.soft,
              Math.sqrt(dx * dx + dy * dy),
            );
          a *= shape.alpha;
        } else if (shape.kind === "wave") {
          const top =
            shape.base +
            Math.sin(u * shape.freq * TAU + shape.phase) * shape.amp;
          a = smoothstep(top - shape.soft, top + shape.soft, v) * shape.alpha;
        } else if (shape.kind === "ring") {
          const dx = u - shape.x;
          const dy = v - shape.y;
          const d = Math.abs(Math.sqrt(dx * dx + dy * dy) - shape.radius);
          a =
            (1 - smoothstep(shape.width, shape.width * 2.4, d)) * shape.alpha;
        } else if (shape.kind === "panel") {
          const dx = Math.max(Math.abs(u - shape.x) - shape.w / 2 + shape.radius, 0);
          const dy = Math.max(Math.abs(v - shape.y) - shape.h / 2 + shape.radius, 0);
          const sd = Math.sqrt(dx * dx + dy * dy) - shape.radius;
          if (shape.shadow > 0) {
            const sa = 1 - smoothstep(-0.006, 0.05, sd);
            if (sa > 0) {
              const sh = sa * shape.shadow;
              r += (10 - r) * sh;
              g += (8 - g) * sh;
              b += (14 - b) * sh;
            }
          }
          a =
            (1 - smoothstep(-shape.soft, shape.soft, sd)) * shape.alpha;
        } else if (shape.kind === "bar") {
          const dx = Math.max(Math.abs(u - shape.x) - shape.w / 2 + shape.radius, 0);
          const dy = Math.max(Math.abs(v - shape.y) - shape.h / 2 + shape.radius, 0);
          const sd = Math.sqrt(dx * dx + dy * dy) - shape.radius;
          a =
            (1 - smoothstep(-0.0015, 0.0015, sd)) * shape.alpha;
        }
        if (a > 0) {
          r += (shape.color.r - r) * a;
          g += (shape.color.g - g) * a;
          b += (shape.color.b - b) * a;
        }
      }

      if (scene.vignette > 0) {
        const vx = u - 0.5;
        const vy = v - 0.5;
        const shade =
          1 -
          scene.vignette *
            smoothstep(0.32, 0.85, Math.sqrt(vx * vx + vy * vy));
        r *= shade;
        g *= shade;
        b *= shade;
      }
      if (scene.grain > 0) {
        const n = (hash(px, py, 1337) - 0.5) * 2 * scene.grain;
        r += n;
        g += n;
        b += n;
      }

      const i = (py * w + px) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

/** Repeats a raster into a larger buffer (used for multi-megapixel tests). */
export function tileImage(image: RasterImage, factor: number): RasterImage {
  const n = Math.max(1, Math.round(factor));
  const width = image.width * n;
  const height = image.height * n;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let ty = 0; ty < n; ty++) {
    for (let oy = 0; oy < image.height; oy++) {
      const srcRow = oy * image.width * 4;
      const dstRow = ((ty * image.height + oy) * width) * 4;
      for (let tx = 0; tx < n; tx++) {
        const dst = dstRow + tx * image.width * 4;
        data.set(image.data.subarray(srcRow, srcRow + image.width * 4), dst);
      }
    }
  }
  return { width, height, data };
}
