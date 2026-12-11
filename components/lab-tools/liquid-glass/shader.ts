/**
 * Liquid Glass shader, assembled from named chunks so the same text is what the page
 * compiles and what "Copy GLSL" exports. Pure strings and numbers: testable in node.
 */
import {
  bevelWidth,
  clamp,
  dispersionSpread,
  hexToRgb01,
  lightVector,
  superellipseExponent,
  type GlassParams,
  type GlassRect,
} from "./params.ts";

export const FROST_TAPS = 7;

export interface UniformSpec {
  name: string;
  type: "sampler2D" | "float" | "vec2" | "vec3";
  doc: string;
}

/** Single source of truth: declarations in the shader and the notes in the export both come from this. */
export const UNIFORMS: readonly UniformSpec[] = [
  { name: "uScene", type: "sampler2D", doc: "the content behind the glass (mipmapped, y flipped on upload)" },
  { name: "uRes", type: "vec2", doc: "canvas size in pixels" },
  { name: "uCenter", type: "vec2", doc: "pane centre in pixels, origin bottom left (gl_FragCoord space)" },
  { name: "uHalf", type: "vec2", doc: "pane half size in pixels" },
  { name: "uExponent", type: "float", doc: "superellipse exponent: 2 ellipse, about 5 squircle, 12 near rectangle" },
  { name: "uBevel", type: "float", doc: "width in pixels of the curved band at the rim" },
  { name: "uThickness", type: "float", doc: "glass depth in pixels, how far the rim can throw the image" },
  { name: "uIor", type: "float", doc: "index of refraction, 1.0 is invisible glass" },
  { name: "uSpread", type: "float", doc: "dispersion: red is sampled at (1 - spread), blue at (1 + spread)" },
  { name: "uBlur", type: "float", doc: "frost radius in pixels, 0 turns the frost off" },
  { name: "uTint", type: "vec3", doc: "tint colour, 0..1" },
  { name: "uTintAmount", type: "float", doc: "tint strength, 0..1" },
  { name: "uSaturation", type: "float", doc: "saturation multiplier of what is seen through the glass" },
  { name: "uLight", type: "vec2", doc: "unit vector pointing toward the light, y up" },
  { name: "uRim", type: "float", doc: "rim light strength" },
  { name: "uPress", type: "float", doc: "0..1 lift while the pane is held (deepens the shadow)" },
  { name: "uPxRatio", type: "float", doc: "canvas pixels per CSS pixel" },
];

export const UNIFORM_NAMES: readonly string[] = UNIFORMS.map((u) => u.name);

/** Golden-angle spiral taps as a GLSL constant, so the kernel is data, not per-pixel trig. */
export function tapTable(n: number = FROST_TAPS): string {
  const f = (v: number) => v.toFixed(5);
  const rows: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996323;
    const r = Math.sqrt((i + 0.5) / n);
    rows.push(`vec2(${f(Math.cos(a) * r)}, ${f(Math.sin(a) * r)})`);
  }
  return `const int TAPS = ${n};\nconst vec2 TAP[${n}] = vec2[${n}](\n  ${rows.join(",\n  ")}\n);`;
}

export const VERTEX_SHADER = `#version 300 es
// Full-screen triangle. Draw it with gl.drawArrays(gl.TRIANGLES, 0, 3) and no buffers.
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const declarations = (): string =>
  UNIFORMS.map((u) => `uniform ${u.type} ${u.name};`).join("\n");

const CHUNK_HEAD = (): string => `#version 300 es
precision highp float;
precision highp sampler2D;

${declarations()}

out vec4 outColor;

${tapTable()}
`;

const CHUNK_SDF = `
// Signed distance to a superellipse (first order, accurate near the rim) and its outward normal.
// n = 2 gives an ellipse, n = 4..6 a squircle, n = 12 a near rectangle.
float sdSuper(vec2 p, vec2 h, float n, out vec2 nrm) {
  vec2 q = abs(p) / h;
  float m = max(q.x, q.y);
  if (m < 1.0e-3) {
    nrm = vec2(0.0);
    return -min(h.x, h.y);
  }
  // Work with ratios to the larger coordinate so nothing underflows near the centre.
  vec2 a = q / m;
  float s = 1.0 + pow(min(a.x, a.y), n);
  float f = m * pow(s, 1.0 / n);
  vec2 g = vec2(pow(a.x, n - 1.0) / h.x, pow(a.y, n - 1.0) / h.y);
  float gl = max(length(g), 1.0e-6);
  vec2 sg = vec2(p.x >= 0.0 ? 1.0 : -1.0, p.y >= 0.0 ? 1.0 : -1.0);
  nrm = sg * g / gl;
  return (f - 1.0) * pow(s, (n - 1.0) / n) / gl;
}
`;

const CHUNK_REFRACT = `
// Snell refraction through a convex bevel. The surface height follows a circular arc across
// the bevel, so the normal tilts hard at the rim and flattens toward the middle.
// Returns the offset in pixels to sample the scene at (pointing into the pane).
vec2 refractOffset(float d, vec2 nrm, vec2 p) {
  float t = clamp(-d / uBevel, 0.0, 1.0);
  float u = min(1.0 - t, 0.995);
  float slope = min((uThickness / uBevel) * u / sqrt(1.0 - u * u), 12.0);
  vec3 N = normalize(vec3(nrm * slope, 1.0));
  vec3 R = refract(vec3(0.0, 0.0, -1.0), N, 1.0 / uIor);
  vec2 bend = R.xy / max(-R.z, 1.0e-3) * uThickness;
  // A gentle overall dome: the middle of the pane magnifies a little, like a real lens does.
  vec2 dome = -p * 0.16 * (uIor - 1.0);
  return bend + dome;
}
`;

const CHUNK_FROST = `
// One refracted sample with per-channel dispersion. With frost on, 7 golden-angle taps are
// read from a mip level that matches the kernel size, so the blur stays smooth and cheap.
vec3 seen(vec2 uv, vec2 offUv, vec3 spread) {
  if (uBlur < 0.5) {
    return vec3(
      textureLod(uScene, uv + offUv * spread.r, 0.0).r,
      textureLod(uScene, uv + offUv * spread.g, 0.0).g,
      textureLod(uScene, uv + offUv * spread.b, 0.0).b
    );
  }
  float lod = max(log2(uBlur * 0.6 + 1.0) - 0.4, 0.0);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < TAPS; i++) {
    vec2 tap = TAP[i] * uBlur / uRes;
    acc.r += textureLod(uScene, uv + offUv * spread.r + tap, lod).r;
    acc.g += textureLod(uScene, uv + offUv * spread.g + tap, lod).g;
    acc.b += textureLod(uScene, uv + offUv * spread.b + tap, lod).b;
  }
  return acc / float(TAPS);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
`;

const CHUNK_MAIN = `
void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uRes;
  vec2 p = frag - uCenter;
  vec3 base = textureLod(uScene, uv, 0.0).rgb;

  // Cheap exit for everything well away from the pane and its shadow.
  vec2 away = abs(p) - uHalf;
  if (max(away.x, away.y) > 80.0 * uPxRatio) {
    outColor = vec4(base, 1.0);
    return;
  }

  vec2 nrm;
  float d = sdSuper(p, uHalf, uExponent, nrm);

  // Soft contact shadow, cast down and to the side away from the light.
  vec2 sh = -uLight * (10.0 + 12.0 * uPress) * uPxRatio;
  vec2 shn;
  float ds = sdSuper(p - sh, uHalf, uExponent, shn);
  float shadow = exp(-max(ds, 0.0) / ((18.0 + 10.0 * uPress) * uPxRatio)) * (0.24 + 0.1 * uPress);
  vec3 ground = base * (1.0 - shadow * smoothstep(-1.0, 3.0, d));

  if (d > 1.5) {
    outColor = vec4(ground, 1.0);
    return;
  }

  // Refraction, dispersion and frost.
  vec2 offUv = refractOffset(d, nrm, p) / uRes;
  vec3 spread = vec3(1.0 - uSpread, 1.0, 1.0 + uSpread);
  vec3 col = seen(uv, offUv, spread);

  // Tint, saturation, a milky veil that grows with the frost.
  col = mix(col, uTint, uTintAmount * 0.6);
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uSaturation);
  float veil = 0.012 + 0.12 * clamp(uBlur / (18.0 * uPxRatio), 0.0, 1.0);
  col = mix(col, vec3(1.0), veil);

  // Light: a rim that follows the light angle, a thin edge line, a weak inner shadow, a sheen.
  float tIn = clamp(-d / uBevel, 0.0, 1.0);
  float lit = dot(nrm, uLight);
  float band = exp(-(-d) / max(uBevel * 0.14, 2.5 * uPxRatio));
  float soft = exp(-(-d) / max(uBevel * 0.55, 4.0 * uPxRatio));
  float spec = band * (0.95 * pow(max(lit, 0.0), 1.5) + 0.3 * pow(max(-lit, 0.0), 2.0)) * uRim;
  float edge = exp(-pow((d + 1.0 * uPxRatio) / (1.1 * uPxRatio), 2.0));
  float edgeLight = edge * (0.22 + 0.78 * pow(clamp(lit * 0.5 + 0.5, 0.0, 1.0), 2.0)) * uRim;
  col += vec3(spec * 0.85 + edgeLight * 0.75 + soft * max(lit, 0.0) * 0.1 * uRim);
  col *= 1.0 - 0.22 * pow(1.0 - tIn, 2.0) * max(-lit, 0.0);
  float sheen = smoothstep(-1.0, 1.0, dot(p / max(uHalf.x, uHalf.y), uLight));
  col += vec3(0.028) * sheen;
  col += (hash21(frag) - 0.5) / 255.0;

  float cover = clamp(0.5 - d, 0.0, 1.0);
  outColor = vec4(mix(ground, clamp(col, 0.0, 1.0), cover), 1.0);
}
`;

/** The complete fragment shader (GLSL ES 3.00). */
export function assembleFragment(): string {
  return [CHUNK_HEAD(), CHUNK_SDF, CHUNK_REFRACT, CHUNK_FROST, CHUNK_MAIN].join("");
}

export const FRAGMENT_SHADER = assembleFragment();

/* ───────────────────── uniform values ───────────────────── */

export type UniformValue = number | number[];

export interface FrameGeometry {
  /** Stage size in CSS px. */
  stageW: number;
  stageH: number;
  /** Canvas pixels per CSS pixel. */
  scale: number;
  /** Pane in CSS px, y down from the top-left of the stage. */
  rect: GlassRect;
  press?: number;
  /** 0 squircle, 1 lens. Defaults to the shape in the params. */
  lensMix?: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Everything the shader needs, in the units it expects. y is flipped to the bottom-left origin. */
export function uniformValues(
  params: GlassParams,
  geo: FrameGeometry,
): Record<string, UniformValue> {
  const s = geo.scale;
  // lensMix lets the page animate between squircle (0) and lens (1) instead of snapping.
  const m = clamp(geo.lensMix ?? (params.shape === "lens" ? 1 : 0), 0, 1);
  const round = Math.min(geo.rect.hx, geo.rect.hy);
  const hx = lerp(geo.rect.hx, round, m);
  const hy = lerp(geo.rect.hy, round, m);
  const minHalf = Math.min(hx, hy);
  const light = lightVector(params.lightAngle);
  return {
    uRes: [geo.stageW * s, geo.stageH * s],
    uCenter: [geo.rect.cx * s, (geo.stageH - geo.rect.cy) * s],
    uHalf: [hx * s, hy * s],
    uExponent: lerp(superellipseExponent(params.roundness), 2, m),
    uBevel:
      lerp(
        bevelWidth(params.thickness, minHalf, "squircle"),
        bevelWidth(params.thickness, minHalf, "lens"),
        m,
      ) * s,
    uThickness: params.thickness * s,
    uIor: params.ior,
    uSpread: dispersionSpread(params.dispersion),
    uBlur: params.blur * s,
    uTint: hexToRgb01(params.tint),
    uTintAmount: params.tintOpacity,
    uSaturation: params.saturation,
    uLight: light,
    uRim: params.rim,
    uPress: geo.press ?? 0,
    uPxRatio: s,
  };
}

/* ───────────────────────── export ───────────────────────── */

const fmt = (v: UniformValue): string =>
  Array.isArray(v)
    ? `vec${v.length}(${v.map((n) => n.toFixed(3)).join(", ")})`
    : Number.isInteger(v)
      ? v.toFixed(1)
      : v.toFixed(3);

/**
 * The exact fragment shader plus usage notes as a comment block. `#version` has to stay on
 * the very first line (ANGLE rejects anything before it, comments included), so the notes
 * go straight after it and the shader body follows unchanged.
 */
export function buildGlslExport(
  params: GlassParams,
  geo: FrameGeometry,
): string {
  const values = uniformValues(params, geo);
  const notes = [
    "// Liquid Glass, fragment shader (WebGL2 / GLSL ES 3.00). From the Lab: Liquid Glass.",
    "//",
    "// How to use",
    "//  1. Render the content you want to bend into a texture the size of your canvas.",
    "//     Upload with UNPACK_FLIP_Y_WEBGL = true, call generateMipmap, then set",
    "//     MIN_FILTER = LINEAR_MIPMAP_LINEAR, MAG_FILTER = LINEAR, WRAP = CLAMP_TO_EDGE.",
    "//  2. Compile this fragment shader with the vertex shader below. Draw",
    "//     gl.drawArrays(gl.TRIANGLES, 0, 3) with no buffers bound.",
    "//  3. Set the uniforms each frame. All lengths are canvas pixels (CSS px times devicePixelRatio).",
    "//     Move the pane by changing uCenter; resize it with uHalf.",
    "//",
    "// Vertex shader:",
    ...VERTEX_SHADER.trim().split("\n").map((l) => `//   ${l}`),
    "//",
    "// Uniforms (values below are this frame):",
    ...UNIFORMS.map((u) =>
      u.name === "uScene"
        ? `//   ${u.type.padEnd(9)} ${u.name.padEnd(12)} texture unit 0: ${u.doc}`
        : `//   ${u.type.padEnd(9)} ${u.name.padEnd(12)} = ${fmt(values[u.name]).padEnd(24)} ${u.doc}`,
    ),
    "//",
  ].join("\n");
  // `#version` has to stay on the very first line (ANGLE rejects anything before it, comments
  // included), so the notes go straight after it and the shader body follows unchanged.
  const nl = FRAGMENT_SHADER.indexOf("\n");
  return `${FRAGMENT_SHADER.slice(0, nl)}\n${notes}\n${FRAGMENT_SHADER.slice(nl + 1)}`;
}

/** Minimal sanity checks used by tests and by the page before it tries to compile. */
export function lintGlsl(src: string): string[] {
  const problems: string[] = [];
  const stripped = src.replace(/\/\/.*$/gm, "");
  if (!/^\s*#version 300 es/m.test(stripped)) problems.push("missing #version 300 es");
  let depth = 0;
  for (const ch of stripped) {
    if (ch === "{") depth++;
    if (ch === "}") depth--;
    if (depth < 0) break;
  }
  if (depth !== 0) problems.push("unbalanced braces");
  if (!/void\s+main\s*\(\s*\)/.test(stripped)) problems.push("no main()");
  if (/\$\{|undefined|NaN/.test(stripped)) problems.push("unresolved template text");
  return problems;
}
