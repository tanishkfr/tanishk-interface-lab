/**
 * The parallax shader, shared by the page and the exported embed so both look the same.
 *
 * Image and depth textures are uploaded unflipped, so texture coordinates have y pointing
 * down, matching array order and the CPU ray march in march.ts.
 *
 * Depth texture: R is the raw depth (used for fog, focus and the overlay), G is the march depth
 * (far side spread over edges, then softened) that the parallax ray marches against.
 */

export const VERTEX_SHADER = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uImg;
uniform sampler2D uDepth;
uniform sampler2D uBack;   // the picture with every near edge filled from the far side
uniform vec4  uFit;        // xy: visible fraction of the image, zw: offset
uniform vec2  uImgPx;      // picture size in px
uniform vec2  uDepthPx;    // depth grid size in px
uniform vec2  uOff;        // camera offset in image uv (look * travel)
uniform float uScale;      // depth relief
uniform float uPivot;      // layer that stays still
uniform float uFocus;      // layer that stays sharp
uniform float uFog;
uniform vec3  uFogColor;
uniform float uDof;
uniform float uLight;      // light sweep position, below -4 means off
uniform float uSteps;
uniform float uOverlay;
uniform float uExposure;   // 1 normal, lower fades from black
uniform float uVignette;

const int MAXS = 48;

float relief(float d) { return clamp((d - 0.5) * uScale + 0.5, 0.0, 1.0); }
float H(vec2 p) { return relief(textureLod(uDepth, p, 0.0).g); }

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 ramp(float d) {
  // far violet, mid coral, near acid yellow
  vec3 a = vec3(0.19, 0.12, 0.52);
  vec3 b = vec3(0.88, 0.30, 0.42);
  vec3 c = vec3(0.98, 0.95, 0.33);
  return d < 0.5 ? mix(a, b, d * 2.0) : mix(b, c, (d - 0.5) * 2.0);
}

void main() {
  vec2 s = vec2(vUv.x, 1.0 - vUv.y);
  vec2 p0 = (s - 0.5) * uFit.xy + 0.5 + uFit.zw;

  // ray march the depth surface
  vec2 p = p0;
  float layer = relief(textureLod(uDepth, p0, 0.0).g);
  if (dot(uOff, uOff) > 1e-9) {
    float n = clamp(uSteps, 4.0, float(MAXS));
    float dL = 1.0 / n;
    float prevL = 1.0;
    vec2 top = p0 + uOff * (1.0 - uPivot);
    bool hit = H(top) >= 1.0;
    p = top;
    layer = 1.0;
    if (!hit) {
      for (int i = 1; i <= MAXS; i++) {
        if (float(i) > n) break;
        float L = 1.0 - float(i) * dL;
        vec2 q = p0 + uOff * (L - uPivot);
        if (H(q) >= L) {
          float a = prevL;
          float b = L;
          for (int j = 0; j < 5; j++) {
            float m = 0.5 * (a + b);
            if (H(p0 + uOff * (m - uPivot)) >= m) b = m; else a = m;
          }
          p = p0 + uOff * (b - uPivot);
          layer = b;
          hit = true;
          break;
        }
        prevL = L;
      }
      if (!hit) { p = p0 + uOff * (0.0 - uPivot); layer = 0.0; }
    }
  }
  p = clamp(p, vec2(0.0), vec2(1.0));

  float raw = texture(uDepth, p).r;
  float hh = relief(raw);

  // near a depth wall, borrow colour from the far side instead of smearing the wall's edge
  vec2 e = 2.5 / uDepthPx;
  float gx = H(p + vec2(e.x, 0.0)) - H(p - vec2(e.x, 0.0));
  float gy = H(p + vec2(0.0, e.y)) - H(p - vec2(0.0, e.y));
  vec2 g = vec2(gx, gy);
  float gm = length(g);
  // only where something was uncovered: this pixel's own depth is nearer than the surface its ray found
  float uncovered = smoothstep(0.06, 0.32, H(p0) - layer);
  float edge = smoothstep(0.05, 0.22, gm) * uncovered;
  vec2 pc = p - (g / (gm + 1e-4)) * (e.x * 1.2 + length(uOff) * 0.35) * edge;

  // depth of field: a golden-angle disc whose size grows with distance from the focus layer
  float coc = uDof * abs(hh - uFocus);
  float r = coc * 0.022;
  vec3 col;
  if (r > 0.0005) {
    float lod = clamp(log2(r * uImgPx.x / 5.0), 0.0, 6.0);
    float rot = hash12(gl_FragCoord.xy) * 6.2831853;
    float aspect = uImgPx.x / uImgPx.y;
    vec3 acc = textureLod(uImg, pc, lod * 0.6).rgb;
    float wsum = 1.0;
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float a = fi * 2.3999632 + rot;
      float rr = sqrt((fi + 0.5) / 9.0) * r;
      vec2 o = vec2(cos(a), sin(a) * aspect) * rr;
      vec2 q = clamp(pc + o, vec2(0.0), vec2(1.0));
      // taps that land on something nearer than this pixel are down-weighted so it cannot halo
      float dh = relief(textureLod(uDepth, q, 0.0).r) - hh;
      float w = 1.0 - smoothstep(0.02, 0.2, dh) * 0.92;
      acc += textureLod(uImg, q, lod).rgb * w;
      wsum += w;
    }
    col = acc / wsum;
  } else {
    col = textureLod(uImg, pc, 0.0).rgb;
  }

  // a ray that lands on the wall of an edge is looking at the shape's own rim, stretched. Show the
  // background plate there instead, so what is uncovered reads as the background continuing.
  float wall = smoothstep(0.02, 0.14, gm) * smoothstep(0.03, 0.2, H(p0) - layer) * smoothstep(0.0012, 0.01, length(uOff));
  col = mix(col, texture(uBack, pc).rgb, wall);

  // depth fog: the far end of the scene sinks into the haze colour, thinner toward the top of the frame
  float rise = mix(0.22, 1.0, smoothstep(0.02, 0.55, s.y));
  float f = clamp(uFog * pow(1.0 - hh, 1.25) * rise, 0.0, 1.0);
  col = mix(col, uFogColor, f) + uFogColor * f * 0.035;

  // light sweep: a soft diagonal band that nearer surfaces catch more strongly
  if (uLight > -4.0) {
    vec2 q = s - 0.5;
    float t = dot(q, normalize(vec2(1.0, -0.62)));
    float band = exp(-pow((t - uLight) * 3.4, 2.0));
    float catchy = 0.25 + 0.95 * pow(hh, 1.2);
    col += col * band * catchy * 0.7 + vec3(1.0, 0.86, 0.62) * band * catchy * 0.1;
  }

  if (uOverlay > 0.001) col = mix(col, ramp(raw), uOverlay * 0.84);

  // gentle vignette, then dither so smooth skies never band
  vec2 v = s - 0.5;
  col *= 1.0 - uVignette * smoothstep(0.25, 0.95, dot(v, v) * 2.0);
  col *= uExposure;
  col += (hash12(gl_FragCoord.xy + 17.0) - 0.5) / 255.0;
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export const UNIFORM_NAMES = [
  "uImg",
  "uDepth",
  "uBack",
  "uFit",
  "uImgPx",
  "uDepthPx",
  "uOff",
  "uScale",
  "uPivot",
  "uFocus",
  "uFog",
  "uFogColor",
  "uDof",
  "uLight",
  "uSteps",
  "uOverlay",
  "uExposure",
  "uVignette",
] as const;

export type UniformName = (typeof UNIFORM_NAMES)[number];
export type UniformValue = number | readonly number[];

/** Number of ray-march steps for a camera offset (image uv) on a picture this wide. */
export function stepsFor(offLenUv: number, imgW: number): number {
  return Math.max(6, Math.min(44, Math.ceil(offLenUv * imgW * 0.42)));
}
