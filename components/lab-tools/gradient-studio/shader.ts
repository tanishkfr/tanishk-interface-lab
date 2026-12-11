/**
 * Gradient Studio: the WebGL2 shader.
 *
 * One full-screen triangle. The nine control colours are converted to OKLab on the
 * CPU, blended with inverse-distance weights in the fragment shader, domain-warped,
 * then lit, vignetted and grained. The app compiles this exact source, and the GLSL
 * export ships it verbatim.
 */

import { MAX_POINTS } from "./presets.ts";

export const VERTEX_SHADER = `#version 300 es
// Full-screen triangle from gl_VertexID; no buffers, no attributes.
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER = `#version 300 es
/*
  Gradient Studio — a mesh gradient in OKLab.
  Blend of ${MAX_POINTS} weighted control colours, domain-warped drift, film grain,
  vignette and a soft bloom around the lightest point.

  Uniforms:
    uRes        drawing-buffer size in pixels
    uAspect     width / height
    uTime       drift phase in radians (2π covers one loop)
    uCount      active control points, 1..${MAX_POINTS}
    uPoints     xy = position (0..1, y down), zw unused
    uLab        OKLab colour per point
    uWarp       0..1 domain warp
    uSoftness   0..1 blob falloff
    uGrain      0..1 film grain amount
    uGrainSize  grain cell size in pixels
    uGrainSeed  grain animation seed (0..1 recommended)
    uVignette   0..1
    uBloom      0..1 bloom around uGlowAt
    uGlowAt     brightest point, 0..1
    uGlowTint   its colour, linear-light
*/
precision highp float;

uniform vec2 uRes;
uniform float uAspect;
uniform float uTime;
uniform int uCount;
uniform vec4 uPoints[${MAX_POINTS}];
uniform vec3 uLab[${MAX_POINTS}];
uniform float uWarp;
uniform float uSoftness;
uniform float uGrain;
uniform float uGrainSize;
uniform float uGrainSeed;
uniform float uVignette;
uniform float uBloom;
uniform vec2 uGlowAt;
uniform vec3 uGlowTint;

out vec4 outColor;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec3 oklabToLinear(vec3 lab) {
  float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 linearToSrgb(vec3 c) {
  c = max(c, vec3(0.0));
  vec3 low = c * 12.92;
  vec3 high = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(low, high, step(vec3(0.0031308), c));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = vec2(uv.x, 1.0 - uv.y);

  // Domain warp: two octaves of smooth value noise travelling on a circle, so the
  // pattern loops exactly when uTime advances by 2π.
  vec2 q = p;
  if (uWarp > 0.001) {
    vec2 flow = vec2(cos(uTime), sin(uTime));
    vec2 field = vec2(
      vnoise(p * 2.8 + flow * 1.35),
      vnoise(p * 2.8 - flow.yx * 1.35 + 17.3)
    ) - 0.5;
    q += field * (0.42 * uWarp);
    q += vec2(sin(p.y * 3.6 + uTime), cos(p.x * 3.6 - uTime)) * (0.02 * uWarp);
  }

  // Inverse-distance blend in OKLab. Softness widens the kernel; the weights always
  // normalise, so the palette stays balanced as points move.
  vec2 aniso = vec2(uAspect, 1.0);
  float epsilon = mix(0.0006, 0.16, pow(clamp(uSoftness, 0.0, 1.0), 1.35));
  float total = 0.0;
  vec3 lab = vec3(0.0);
  for (int i = 0; i < ${MAX_POINTS}; i++) {
    if (i >= uCount) break;
    vec4 point = uPoints[i];
    float phase = uTime + float(i) * 1.93;
    vec2 bob = vec2(sin(phase), cos(phase * 2.0 + float(i))) * (0.007 + 0.011 * uWarp);
    vec2 delta = (q - point.xy - bob) * aniso;
    float weight = 1.0 / (epsilon + dot(delta, delta));
    weight *= weight;
    lab += uLab[i] * weight;
    total += weight;
  }
  lab /= max(total, 1e-6);

  vec3 rgb = max(oklabToLinear(lab), vec3(0.0));
  vec3 col = linearToSrgb(rgb);

  // Bloom: light bleeding from the brightest control point.
  vec2 glowDelta = (p - uGlowAt) * aniso;
  float glow = exp(-dot(glowDelta, glowDelta) * 7.0);
  col += uGlowTint * (glow * uBloom * 0.5);

  // Vignette, normalised so the corners reach 1 at any aspect.
  float corner = length(vec2(uAspect * 0.5, 0.5));
  float radius = length((p - 0.5) * aniso) / max(corner, 1e-4);
  col *= 1.0 - uVignette * smoothstep(0.45, 1.05, radius) * 0.9;

  // Film grain: two scales, cool tint, strongest in the midtones.
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float midtone = 0.55 + 1.1 * luma * (1.0 - luma);
  vec2 cell = gl_FragCoord.xy / max(uGrainSize, 0.5);
  float grain = vnoise(cell + uGrainSeed * 31.7) - 0.5;
  grain += (vnoise(cell * 0.42 - uGrainSeed * 17.3) - 0.5) * 0.6;
  col += grain * uGrain * 0.16 * vec3(0.84, 0.95, 1.12) * midtone;

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

/** Names the engine sets each frame; kept here so the export and the engine agree. */
export const UNIFORM_NAMES = [
  "uRes",
  "uAspect",
  "uTime",
  "uCount",
  "uPoints",
  "uLab",
  "uWarp",
  "uSoftness",
  "uGrain",
  "uGrainSize",
  "uGrainSeed",
  "uVignette",
  "uBloom",
  "uGlowAt",
  "uGlowTint",
] as const;
