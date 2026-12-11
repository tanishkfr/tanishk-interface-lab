/**
 * CSS approximation of the glass: backdrop-filter (blur + saturate) and an SVG
 * feDisplacementMap that stands in for refraction. Used as the no-WebGL2 demo and
 * as the "Copy CSS fallback" export. Pure string building.
 */
import {
  bevelWidth,
  clamp,
  dispersionSpread,
  effectiveHalf,
  hexToRgb01,
  lightVector,
  type GlassParams,
} from "./params.ts";

export interface PaneSize {
  /** Full width and height of the pane in CSS px. */
  w: number;
  h: number;
}

export interface CssModel {
  w: number;
  h: number;
  /** CSS border-radius value, e.g. "38px" or "50%". */
  radius: string;
  blurPx: number;
  saturate: number;
  /** feDisplacementMap scale; the largest shift is half of it. */
  scale: number;
  /** Channel spread for the chromatic split, 0 when off. */
  spread: number;
  tint: string;
  boxShadow: string;
  bevel: number;
  mapUri: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The displacement map: red encodes x shift, green y shift, 0x80 means no shift. */
export function displacementMapSvg(w: number, h: number, bevel: number): string {
  const W = Math.max(2, Math.round(w));
  const H = Math.max(2, Math.round(h));
  const bx = clamp(bevel / W, 0.02, 0.48);
  const by = clamp(bevel / H, 0.02, 0.48);
  const stops = (b: number, ch: "r" | "g") => {
    const hi = ch === "r" ? "#ff0000" : "#00ff00";
    const mid = ch === "r" ? "#a60000" : "#00a600";
    const neutral = ch === "r" ? "#800000" : "#008000";
    const lo = "#000000";
    const f = (v: number) => r2(v);
    return [
      `<stop offset="0" stop-color="${hi}"/>`,
      `<stop offset="${f(b * 0.4)}" stop-color="${mid}"/>`,
      `<stop offset="${f(b)}" stop-color="${neutral}"/>`,
      `<stop offset="${f(1 - b)}" stop-color="${neutral}"/>`,
      `<stop offset="${f(1 - b * 0.4)}" stop-color="${ch === "r" ? "#5a0000" : "#005a00"}"/>`,
      `<stop offset="1" stop-color="${lo}"/>`,
    ].join("");
  };
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs>` +
    `<linearGradient id="x" x1="0" y1="0" x2="1" y2="0">${stops(bx, "r")}</linearGradient>` +
    `<linearGradient id="y" x1="0" y1="0" x2="0" y2="1">${stops(by, "g")}</linearGradient>` +
    `</defs>` +
    `<rect width="${W}" height="${H}" fill="#000"/>` +
    `<rect width="${W}" height="${H}" fill="url(#x)" style="mix-blend-mode:screen"/>` +
    `<rect width="${W}" height="${H}" fill="url(#y)" style="mix-blend-mode:screen"/>` +
    `</svg>`
  );
}

export function displacementMapUri(w: number, h: number, bevel: number): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(displacementMapSvg(w, h, bevel))}`;
}

export function cssModel(params: GlassParams, size: PaneSize): CssModel {
  const w = Math.max(8, Math.round(size.w));
  const h = Math.max(8, Math.round(size.h));
  const half = effectiveHalf({ cx: 0, cy: 0, hx: w / 2, hy: h / 2 }, params.shape);
  const minHalf = Math.min(half.hx, half.hy);
  const lens = params.shape === "lens";
  const radius = lens
    ? "50%"
    : `${Math.round(minHalf * (0.22 + 0.78 * params.roundness))}px`;
  const bevel = bevelWidth(params.thickness, minHalf, params.shape);
  const [lx, ly] = lightVector(params.lightAngle);
  const rim = clamp(params.rim, 0, 1.5);
  const hi = `inset ${r2(-lx * 1.6)}px ${r2(ly * 1.6)}px 0 -0.5px rgba(255,255,255,${r2(0.55 * rim)})`;
  const lo = `inset ${r2(lx * 1.2)}px ${r2(-ly * 1.2)}px 0 -0.5px rgba(255,255,255,${r2(0.2 * rim)})`;
  const glow = `inset 0 0 ${Math.round(bevel * 0.7)}px rgba(255,255,255,${r2(0.1 * rim)})`;
  const drop = `${r2(-lx * 14)}px ${r2(-ly * 14 + 10)}px 34px -10px rgba(10,20,40,0.34)`;
  const [tr, tg, tb] = hexToRgb01(params.tint);
  return {
    w,
    h,
    radius,
    blurPx: r2(params.blur * 0.5 + 0.5),
    saturate: r2(params.saturation),
    scale: Math.round(params.thickness * (params.ior - 1) * 1.7),
    spread: dispersionSpread(params.dispersion) > 0.004 ? r2(dispersionSpread(params.dispersion)) : 0,
    tint: `rgba(${Math.round(tr * 255)}, ${Math.round(tg * 255)}, ${Math.round(tb * 255)}, ${r2(params.tintOpacity * 0.5)})`,
    boxShadow: [hi, lo, glow, drop].join(", "),
    bevel,
    mapUri: displacementMapUri(w, h, bevel),
  };
}

/** The SVG filter markup. With dispersion the three channels are displaced by different amounts and recombined. */
export function filterMarkup(model: CssModel, id = "lg-refract"): string {
  const { w, h, scale, spread, mapUri } = model;
  const head = `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">`;
  const img = `<feImage href="${mapUri}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>`;
  if (spread === 0) {
    return `${head}${img}<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  }
  const ch = (name: string, k: number, matrix: string) =>
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${r2(scale * k)}" xChannelSelector="R" yChannelSelector="G" result="d${name}"/>` +
    `<feColorMatrix in="d${name}" type="matrix" values="${matrix}" result="c${name}"/>`;
  return (
    head +
    img +
    ch("r", 1 - spread, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0") +
    ch("g", 1, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0") +
    ch("b", 1 + spread, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0") +
    `<feBlend in="cr" in2="cg" mode="screen" result="rg"/>` +
    `<feBlend in="rg" in2="cb" mode="screen"/>` +
    `</filter>`
  );
}

/** CSS for the pane. `refract` adds the Chromium-only SVG displacement on top of the blur. */
export function paneCss(model: CssModel, selector = ".lg-glass", id = "lg-refract"): string {
  const blur = `blur(${model.blurPx}px) saturate(${model.saturate})`;
  return [
    `${selector} {`,
    `  position: absolute;`,
    `  width: ${model.w}px;`,
    `  height: ${model.h}px;`,
    `  border-radius: ${model.radius};`,
    `  background: ${model.tint};`,
    `  -webkit-backdrop-filter: ${blur};`,
    `  backdrop-filter: ${blur};`,
    `  box-shadow: ${model.boxShadow};`,
    `}`,
    `/* Chromium: adds the refraction. Other browsers keep the blur above. */`,
    `${selector}.lg-glass--refract {`,
    `  backdrop-filter: url(#${id}) ${blur};`,
    `}`,
  ].join("\n");
}

/** The full snippet users copy: markup, filter and CSS, with honest notes. */
export function buildCssFallback(params: GlassParams, size: PaneSize): string {
  const model = cssModel(params, size);
  return [
    `<!-- Liquid Glass, CSS fallback. Approximates the shader with backdrop-filter and an SVG displacement map. -->`,
    `<!-- Refraction (the SVG filter) renders in Chromium. Safari and Firefox show the blur, saturation and rim. -->`,
    `<!-- The displacement map is built for a ${model.w} x ${model.h} px pane. Rebuild it if you resize. -->`,
    `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">`,
    `  ${filterMarkup(model)}`,
    `</svg>`,
    ``,
    `<div class="lg-glass lg-glass--refract" role="presentation"></div>`,
    ``,
    `<style>`,
    paneCss(model),
    `</style>`,
  ].join("\n");
}
