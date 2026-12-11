/**
 * CSS, Tailwind and SVG serialisers.
 *
 * The live stage renders the *same* rule string that the CSS tab exports — only
 * the selector differs — so what you see cannot drift from what you copy.
 */

import { colorCss } from "./color.ts";
import { NOISE_TILE, NOISE_URI } from "./noise.ts";
import type { SurfaceSpec } from "./model.ts";
import { shadowStackLines, shadowStackCss, type ShadowLayer } from "./smooth-shadow.ts";
import { squircleClip, squirclePath } from "./squircle.ts";
import { svgDataUri } from "./data-uri.ts";

const px = (n: number) => `${Math.round(n * 100) / 100}px`;

const fmt = (n: number) => String(Math.round(n * 100) / 100);

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

export function surfaceRadius(spec: SurfaceSpec): number {
  return clamp(spec.radius, 0, Math.min(spec.width, spec.height) / 2);
}

/** The superellipse path at the element's current size. */
export function clipPath(spec: SurfaceSpec): string {
  return squirclePath({
    width: spec.width,
    height: spec.height,
    radius: surfaceRadius(spec),
    n: spec.squircle ? spec.squircleN : 2,
  });
}

/** CSS gradient line endpoints for a CSS-style angle (0deg = up). */
function gradientLine(width: number, height: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const length = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
  return {
    x1: width / 2 - dx * length,
    y1: height / 2 - dy * length,
    x2: width / 2 + dx * length,
    y2: height / 2 + dy * length,
  };
}

/**
 * A 1px (or wider) gradient ring drawn as an SVG background. Stroking an inner
 * superellipse path gives a constant-weight edge that follows the squircle —
 * a plain CSS border would fall back to a rounded rectangle at the corners.
 */
export function borderRingUri(spec: SurfaceSpec): string {
  const bw = clamp(spec.borderWidth, 0.5, 4);
  const w = spec.width;
  const h = spec.height;
  const r = surfaceRadius(spec);
  const path = squirclePath({
    width: w - bw,
    height: h - bw,
    radius: Math.max(0, r - bw / 2),
    n: spec.squircle ? spec.squircleN : 2,
    offsetX: bw / 2,
    offsetY: bw / 2,
  });
  const line = gradientLine(w, h, spec.borderAngle);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${fmt(line.x1)}" y1="${fmt(line.y1)}" x2="${fmt(line.x2)}" y2="${fmt(line.y2)}">` +
    `<stop offset="0" stop-color="${spec.borderFrom}"/>` +
    `<stop offset="1" stop-color="${spec.borderTo}" stop-opacity="${fmt(1 - spec.borderFade)}"/>` +
    `</linearGradient></defs>` +
    `<path d="${path}" fill="none" stroke="url(#g)" stroke-width="${fmt(bw)}" opacity="${fmt(spec.borderOpacity)}"/>` +
    `</svg>`;
  return svgDataUri(svg);
}

function elementDeclarations(spec: SurfaceSpec): string[] {
  const outer = spec.layers.filter((l) => !l.inset);
  const lines = [
    "position: relative",
    "isolation: isolate",
    `width: ${px(spec.width)}`,
    `height: ${px(spec.height)}`,
    `border-radius: ${px(surfaceRadius(spec))}`,
  ];
  if (outer.length) {
    lines.push(`box-shadow:\n    ${shadowStackLines(outer)}`);
  }
  lines.push(`color: ${spec.ink}`);
  return lines;
}

function beforeDeclarations(spec: SurfaceSpec): string[] {
  const lines = [
    'content: ""',
    "position: absolute",
    "inset: 0",
    "z-index: 0",
    `border-radius: ${px(surfaceRadius(spec))}`,
  ];
  if (spec.squircle) {
    lines.push(`clip-path: ${squircleClip(clipPath(spec))}`);
  }
  lines.push("pointer-events: none");
  lines.push(
    spec.glass
      ? `background-color: ${colorCss(spec.glassTint, spec.glassTintOpacity)}`
      : `background-color: ${spec.background}`,
  );
  if (spec.borderOn && spec.borderWidth > 0) {
    lines.push(`background-image: url("${borderRingUri(spec)}")`);
    lines.push("background-size: 100% 100%");
    lines.push("background-repeat: no-repeat");
  }
  const insetLayers: ShadowLayer[] = spec.layers.filter((l) => l.inset);
  if (spec.highlight > 0) {
    insetLayers.unshift({
      x: 0,
      y: 1,
      blur: 0,
      spread: 0,
      color: "#ffffff",
      opacity: spec.highlight,
      inset: true,
    });
  }
  if (insetLayers.length) {
    lines.push(`box-shadow:\n    ${shadowStackLines(insetLayers)}`);
  }
  if (spec.glass) {
    const filter = `blur(${px(spec.glassBlur)}) saturate(${Math.round(spec.glassSat)}%)`;
    lines.push(`-webkit-backdrop-filter: ${filter}`);
    lines.push(`backdrop-filter: ${filter}`);
  }
  return lines;
}

function afterDeclarations(spec: SurfaceSpec): string[] | null {
  if (spec.grain <= 0) return null;
  const lines = [
    'content: ""',
    "position: absolute",
    "inset: 0",
    "z-index: 1",
    `border-radius: ${px(surfaceRadius(spec))}`,
  ];
  if (spec.squircle) {
    lines.push(`clip-path: ${squircleClip(clipPath(spec))}`);
  }
  lines.push(`background-image: url("${NOISE_URI}")`);
  lines.push(`background-size: ${NOISE_TILE}px ${NOISE_TILE}px`);
  lines.push(`opacity: ${fmt(spec.grain)}`);
  lines.push("mix-blend-mode: overlay");
  lines.push("pointer-events: none");
  return lines;
}

function rule(selector: string, declarations: string[]): string {
  return `${selector} {\n${declarations.map((d) => `  ${d};`).join("\n")}\n}`;
}

/**
 * Full stylesheet for the surface. `selector` lets the stage scope the same
 * rules (`.sl-stage .sl-live`) while the export uses `.surface`.
 */
export function surfaceCss(
  spec: SurfaceSpec,
  selector = ".surface",
  includeContentRule = true,
): string {
  const before = beforeDeclarations(spec);
  const after = afterDeclarations(spec);
  const header = [
    `/* Surface Lab — ${Math.round(spec.width)} × ${Math.round(spec.height)}${
      spec.squircle ? `, squircle n ${fmt(spec.squircleN)}` : ", rounded corners"
    }.`,
    `   Markup: <div class="surface">…your content…</div>`,
    "   The shadow stays on the box; the fill, glass, border and grain are pseudo-element",
    "   layers so clip-path never swallows the shadow. border-radius is the path() fallback.",
  ];
  if (spec.glass) {
    header.push(
      "   Glass samples the page behind it: give .surface a backdrop worth blurring.",
    );
  }
  header.push(" */");
  const parts = [header.join("\n"), rule(selector, elementDeclarations(spec))];
  if (includeContentRule) {
    parts.push(rule(`${selector} > *`, ["position: relative", "z-index: 2"]));
  }
  parts.push(rule(`${selector}::before`, before));
  if (after) parts.push(rule(`${selector}::after`, after));
  return parts.join("\n\n");
}

/** Tailwind arbitrary-value utilities for the box and its ::before layer. */
export function tailwindCss(spec: SurfaceSpec): string {
  const outer = spec.layers.filter((l) => !l.inset);
  const inset: ShadowLayer[] = spec.layers.filter((l) => l.inset);
  if (spec.highlight > 0) {
    inset.unshift({
      x: 0,
      y: 1,
      blur: 0,
      spread: 0,
      color: "#ffffff",
      opacity: spec.highlight,
      inset: true,
    });
  }
  const tw = (value: string) => value.replace(/\s+/g, "_");
  const classes = [
    "relative",
    "isolate",
    `w-[${px(spec.width)}]`,
    `h-[${px(spec.height)}]`,
    `rounded-[${px(surfaceRadius(spec))}]`,
    `text-[${spec.ink}]`,
  ];
  if (outer.length) classes.push(`shadow-[${tw(shadowStackCss(outer))}]`);
  classes.push(
    "before:absolute",
    "before:inset-0",
    "before:z-0",
    `before:rounded-[${px(surfaceRadius(spec))}]`,
    `before:bg-[${
      spec.glass ? tw(colorCss(spec.glassTint, spec.glassTintOpacity)) : spec.background
    }]`,
  );
  if (inset.length) classes.push(`before:shadow-[${tw(shadowStackCss(inset))}]`);
  if (spec.glass) {
    classes.push(
      `before:backdrop-blur-[${px(spec.glassBlur)}]`,
      `before:backdrop-saturate-[${fmt(spec.glassSat / 100)}]`,
    );
  }
  classes.push("before:content-['']");
  if (spec.squircle) {
    classes.push(`[&::before]:[clip-path:path('${tw(clipPath(spec))}')]`);
  }
  const notes: string[] = [];
  if (spec.borderOn) {
    notes.push(
      "Gradient ring: an SVG-stroked superellipse, kept in the ::before rule from the",
      "CSS tab (Tailwind cannot inline the ring as a utility without losing the path).",
    );
  }
  if (spec.grain > 0) {
    notes.push(
      "Grain: the ::after rule from the CSS tab carries the feTurbulence data URI.",
    );
  }
  return [
    `<div className="${classes.join(" ")}">`,
    "  …your content…",
    "</div>",
    "",
    ...(notes.length ? ["/*", ...notes.map((n) => `   ${n}`), "*/"] : []),
  ].join("\n");
}

/** Standalone SVG containing the current squircle as a filled path. */
export function squircleSvg(spec: SurfaceSpec): string {
  const w = Math.round(spec.width);
  const h = Math.round(spec.height);
  const label = `Squircle ${w} × ${h}, n ${fmt(spec.squircleN)}`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">`,
    `  <path d="${clipPath(spec)}" fill="currentColor"/>`,
    "</svg>",
  ].join("\n");
}
