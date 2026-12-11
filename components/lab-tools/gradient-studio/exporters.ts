/**
 * Gradient Studio: exporters. Every string here is copy-paste ready: the CSS
 * approximates the mesh with layered radial gradients and SVG grain, the canvas
 * snippet runs on its own, and the GLSL is the shader the stage compiles.
 */

import { averageHex, hexToOklab, hexToRgb, hexToRgba, hexWithAlpha, srgbToLinear, type RGB } from "./color.ts";
import { presetName, type GradientParams, type Point } from "./presets.ts";
import { FRAGMENT_SHADER } from "./shader.ts";

/** A tiny, tiled, cool-grey film grain as a data URI. Safe inside CSS quotes. */
const GRAIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" color-interpolation-filters="sRGB"><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="0.94"/><feFuncB type="linear" slope="1.08"/></feComponentTransfer></filter><rect width="160" height="160" filter="url(#grain)" opacity="0.58"/></svg>`;

export const GRAIN_DATA_URI = `data:image/svg+xml,${encodeURIComponent(GRAIN_SVG)}`;

export function activePoints(params: GradientParams): Point[] {
  return params.points.slice(0, params.count);
}

/** The point the shader puts its bloom around. */
export function brightestPoint(params: GradientParams): Point {
  const points = activePoints(params);
  let best = points[0] ?? { x: 0.5, y: 0.42, color: "#f3b7d4" };
  let bestL = -1;
  for (const point of points) {
    const lab = hexToOklab(point.color);
    if (lab && lab.l > bestL) {
      bestL = lab.l;
      best = point;
    }
  }
  return best;
}

export function meshBase(params: GradientParams): string {
  return averageHex(activePoints(params).map((point) => point.color));
}

/** A deeper base for CSS: the mean pulled toward the darkest point, so corners keep depth. */
export function cssBase(params: GradientParams): string {
  const points = activePoints(params);
  if (!points.length) return "#636363";
  let darkest = points[0];
  let lowest = Infinity;
  for (const point of points) {
    const lab = hexToOklab(point.color);
    if (lab && lab.l < lowest) {
      lowest = lab.l;
      darkest = point;
    }
  }
  return averageHex([averageHex(points.map((point) => point.color)), darkest.color]);
}

/**
 * One radial layer per point, matching the shader's blob positions. Colours fade to
 * their own transparent RGBA, never to `transparent`, so no grey fringe appears.
 */
export function cssLayers(params: GradientParams): string[] {
  return activePoints(params).map((point) => {
    const x = (point.x * 100).toFixed(1);
    const y = (point.y * 100).toFixed(1);
    return `radial-gradient(72% 72% at ${x}% ${y}%, ${hexToRgba(point.color, 0.8)} 0%, ${hexToRgba(point.color, 0.5)} 34%, ${hexToRgba(point.color, 0)} 100%)`;
  });
}

/** The glow the shader adds around the lightest point, approximated in CSS. */
export function cssBloomLayer(params: GradientParams): string | null {
  if (params.bloom <= 0.02) return null;
  const point = brightestPoint(params);
  const x = (point.x * 100).toFixed(1);
  const y = (point.y * 100).toFixed(1);
  return `radial-gradient(42% 42% at ${x}% ${y}%, ${hexToRgba(point.color, params.bloom * 0.42)} 0%, ${hexToRgba(point.color, 0)} 100%)`;
}

/** Bloom, then the point blobs; first entry paints on top. */
export function cssBackground(params: GradientParams): string[] {
  const bloom = cssBloomLayer(params);
  return bloom ? [bloom, ...cssLayers(params)] : cssLayers(params);
}

/** Style object for the CSS thumbnails and the pre-WebGL fallback. */
export function thumbStyle(params: GradientParams): {
  backgroundColor: string;
  backgroundImage: string;
} {
  return {
    backgroundColor: cssBase(params),
    backgroundImage: cssBackground(params).join(",\n"),
  };
}

function ratioLabel(width: number, height: number): string {
  if (width > 0 && height > 0) return (width / height).toFixed(4);
  return "1.7778";
}

export function cssExport(params: GradientParams, frame: { width: number; height: number }): string {
  const name = presetName(params.presetId);
  const layers = cssBackground(params)
    .map((layer) => `    ${layer}`)
    .join(",\n");
  const vignette = params.vignette > 0.02;
  const grain = params.grain > 0.02;

  return `/* Gradient Studio — ${name}
   ${params.count} control points, blended in OKLab and rebuilt with CSS radial
   gradients. Grain is an inline SVG turbulence tile; nothing is loaded remotely. */
.mesh-gradient {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  aspect-ratio: ${ratioLabel(frame.width, frame.height)};
  background-color: ${cssBase(params)};
  background-image:
${layers};
}
${
  vignette
    ? `
.mesh-gradient::before {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(120% 120% at 50% 50%, rgba(0, 0, 0, 0) 52%, rgba(10, 6, 14, ${(params.vignette * 0.6).toFixed(2)}) 100%);
  pointer-events: none;
}
`
    : ""
}${
    grain
      ? `
.mesh-gradient::after {
  content: "";
  position: absolute;
  inset: 0;
  background-image: url("${GRAIN_DATA_URI}");
  background-size: 160px 160px;
  mix-blend-mode: overlay;
  opacity: ${(params.grain * 0.9).toFixed(2)};
  pointer-events: none;
}
`
      : ""
  }
/* Use it:
<div class="mesh-gradient" role="img" aria-label="Mesh gradient"></div> */`;
}

/** A 1600px wide canvas at the current ratio. */
function canvasSize(frame: { width: number; height: number }) {
  const ratio = frame.width > 0 && frame.height > 0 ? frame.width / frame.height : 16 / 9;
  const width = ratio >= 1 ? 1600 : Math.round(1600 * ratio);
  const height = ratio >= 1 ? Math.round(1600 / ratio) : 1600;
  return { width, height };
}

export function canvasExport(params: GradientParams, frame: { width: number; height: number }): string {
  const name = presetName(params.presetId);
  const size = canvasSize(frame);
  const glow = brightestPoint(params);
  const points = activePoints(params)
    .map(
      (point) =>
        `    { x: ${point.x.toFixed(3)}, y: ${point.y.toFixed(3)}, color: "${point.color}" }`,
    )
    .join(",\n");

  return `// Gradient Studio — ${name}
// ${params.count}-point mesh gradient, ${size.width} × ${size.height}. Self-contained:
// paste into a page or the console and it draws (and returns) a canvas.
(() => {
  const canvas = document.querySelector("#mesh-gradient") || (() => {
    const node = document.createElement("canvas");
    node.id = "mesh-gradient";
    Object.assign(node.style, { width: "100%", height: "auto", display: "block" });
    document.body.appendChild(node);
    return node;
  })();
  canvas.width = ${size.width};
  canvas.height = ${size.height};
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  const base = "${meshBase(params)}";
  const points = [
${points}
  ];

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Back to front, so the last accents stay visible.
  for (let i = points.length - 1; i >= 0; i--) {
    const point = points[i];
    const cx = point.x * W;
    const cy = point.y * H;
    const radius = Math.max(W, H) * 0.72;
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, point.color + "cc");
    gradient.addColorStop(0.34, point.color + "80");
    gradient.addColorStop(1, point.color + "00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
  }

  // Bloom around the lightest point.
  const bloom = ${params.bloom.toFixed(3)};
  if (bloom > 0.02) {
    const cx = ${glow.x.toFixed(3)} * W;
    const cy = ${glow.y.toFixed(3)} * H;
    const radius = Math.max(W, H) * 0.55;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    glow.addColorStop(0, "${hexWithAlpha(glow.color, params.bloom * 0.42)}");
    glow.addColorStop(1, "${hexWithAlpha(glow.color, 0)}");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  // Film grain. A fixed seed keeps the output reproducible.
  let seed = 20261212;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const grain = ${params.grain.toFixed(3)};
  const image = ctx.getImageData(0, 0, W, H);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (random() - 0.5) * grain * 46;
    data[i] = Math.min(255, Math.max(0, data[i] + n * 0.84));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n * 0.95));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n * 1.12));
  }
  ctx.putImageData(image, 0, 0);

  // Vignette.
  const shade = ctx.createRadialGradient(
    W / 2, H / 2, Math.min(W, H) * 0.3,
    W / 2, H / 2, Math.max(W, H) * 0.75
  );
  shade.addColorStop(0, "rgba(10, 6, 14, 0)");
  shade.addColorStop(1, "rgba(10, 6, 14, ${(params.vignette * 0.45).toFixed(2)})");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  return canvas;
})();`;
}

function fixed(value: number, digits = 6): string {
  return value.toFixed(digits);
}

/** The exact fragment shader, with the preset's uniform values as a comment. */
export function glslExport(params: GradientParams): string {
  const name = presetName(params.presetId);
  const count = params.count;
  const lines: string[] = [];
  lines.push(`// Gradient Studio — ${name}`);
  lines.push(
    `// ${count} control points, OKLab blend, domain-warped drift, film grain, vignette, bloom.`,
  );
  lines.push(
    "// WebGL2 / GLSL ES 3.00. Draw a full-screen triangle; the vertex stage is:",
  );
  lines.push("//   #version 300 es");
  lines.push("//   void main() {");
  lines.push("//     vec2 c = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));");
  lines.push("//     gl_Position = vec4(c * 2.0 - 1.0, 0.0, 1.0);");
  lines.push("//   }");
  lines.push("");
  let glow = { x: params.points[0].x, y: params.points[0].y, l: -1, color: params.points[0].color };
  for (let i = 0; i < count; i++) {
    const point = params.points[i];
    const lab = hexToOklab(point.color);
    if (lab && lab.l > glow.l) glow = { x: point.x, y: point.y, l: lab.l, color: point.color };
  }
  const glowRgb = hexToRgb(glow.color) ?? { r: 1, g: 1, b: 1 };
  const toLinear = (rgb: RGB) => [
    srgbToLinear(rgb.r),
    srgbToLinear(rgb.g),
    srgbToLinear(rgb.b),
  ];

  const values: string[] = [];
  values.push(`uCount = ${count}`);
  params.points.forEach((point, index) => {
    values.push(
      `uPoints[${index}] = vec4(${fixed(point.x)}, ${fixed(point.y)}, 0.000000, 0.000000)`,
    );
  });
  params.points.forEach((point, index) => {
    const lab = hexToOklab(point.color);
    if (!lab) return;
    values.push(`uLab[${index}] = vec3(${fixed(lab.l)}, ${fixed(lab.a)}, ${fixed(lab.b)})`);
  });
  values.push(`uWarp = ${fixed(params.warp)}`);
  values.push(`uSoftness = ${fixed(params.softness)}`);
  values.push(`uGrain = ${fixed(params.grain)}`);
  values.push(`uGrainSize = ${fixed(params.grainSize)}`);
  values.push(`uVignette = ${fixed(params.vignette)}`);
  values.push(`uBloom = ${fixed(params.bloom)}`);
  values.push(`uGlowAt = vec2(${fixed(glow.x)}, ${fixed(glow.y)})`);
  const linear = toLinear(glowRgb);
  values.push(`uGlowTint = vec3(${fixed(linear[0])}, ${fixed(linear[1])}, ${fixed(linear[2])})`);
  values.push("uTime, uRes, uAspect and uGrainSeed are per-frame.");

  return `#version 300 es
${lines.join("\n")}

${FRAGMENT_SHADER.replace("#version 300 es\n", "")}
/*
  Uniform values for "${name}":
${values.map((line) => `    ${line}`).join("\n")}
*/`;
}

export type PngMode = "1x" | "2x" | "4k";

export const PNG_MODES: readonly { value: PngMode; label: string }[] = [
  { value: "1x", label: "1x" },
  { value: "2x", label: "2x" },
  { value: "4k", label: "4K" },
];

/** Pixel dimensions for the PNG export, capped for sanity. */
export function pngSize(frame: { width: number; height: number }, mode: PngMode): {
  width: number;
  height: number;
} {
  let width = frame.width > 0 ? frame.width : 1440;
  let height = frame.height > 0 ? frame.height : Math.round(width * (9 / 16));
  if (mode === "2x") {
    width *= 2;
    height *= 2;
  } else if (mode === "4k") {
    const scale = 3840 / Math.max(width, height);
    width *= scale;
    height *= scale;
  }
  return {
    width: Math.max(64, Math.min(4096, Math.round(width))),
    height: Math.max(64, Math.min(4096, Math.round(height))),
  };
}
