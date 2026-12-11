/**
 * Ink: GLSL ES 3.00 sources. Velocity is stored in stage heights per second (y is up, x is
 * scaled by the aspect ratio), so the look does not depend on the grid resolution.
 * Projection runs in grid units, where it is scale invariant.
 */

export const VERT = `#version 300 es
precision highp float;
uniform vec2 uTexel;
out vec2 vUv;
out vec2 vL;
out vec2 vR;
out vec2 vT;
out vec2 vB;
void main() {
  // One oversized triangle covers the viewport: (0,0) (2,0) (0,2) in uv.
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  vL = p - vec2(uTexel.x, 0.0);
  vR = p + vec2(uTexel.x, 0.0);
  vT = p + vec2(0.0, uTexel.y);
  vB = p - vec2(0.0, uTexel.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;
out vec4 outColor;

#ifdef MANUAL_FILTER
vec4 samp(sampler2D s, vec2 uv, vec2 texel) {
  vec2 st = uv / texel - 0.5;
  vec2 i = floor(st);
  vec2 f = st - i;
  vec4 a = texture(s, (i + vec2(0.5, 0.5)) * texel);
  vec4 b = texture(s, (i + vec2(1.5, 0.5)) * texel);
  vec4 c = texture(s, (i + vec2(0.5, 1.5)) * texel);
  vec4 d = texture(s, (i + vec2(1.5, 1.5)) * texel);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
#else
vec4 samp(sampler2D s, vec2 uv, vec2 texel) {
  return texture(s, uv);
}
#endif

// Dye density to light. Hue is preserved; only very dense dye burns toward white.
vec3 tonemap(vec3 dye) {
  float m = max(dye.r, max(dye.g, dye.b));
  if (m < 1e-5) return vec3(0.0);
  float tone = pow(1.0 - exp(-m * 1.25), 1.55);
  vec3 hue = dye / m;
  vec3 lit = hue * tone;
  return mix(lit, vec3(tone), smoothstep(1.6, 6.0, m) * 0.55);
}
`;

export function frag(body: string, defines: string[] = []): string {
  // #version must stay on line one, so defines are spliced in after it.
  const lines = HEAD.split("\n");
  lines.splice(1, 0, ...defines.map((d) => `#define ${d}`));
  return lines.join("\n") + body;
}

/** Batched Gaussian splats. Velocity relaxes toward the target, dye accumulates. */
export const SPLAT = `
#define MAXS 16
uniform sampler2D uTarget;
uniform float uAspect;
uniform int uCount;
uniform vec4 uA[MAXS]; // x, y, radius, strength
uniform vec4 uB[MAXS]; // value (velocity xy, or dye rgb)
uniform float uMax;
void main() {
  vec4 base = texture(uTarget, vUv);
#ifdef VELOCITY
  vec2 v = base.xy;
  for (int i = 0; i < MAXS; i++) {
    if (i >= uCount) break;
    vec2 d = vUv - uA[i].xy;
    d.x *= uAspect;
    float g = exp(-dot(d, d) / (uA[i].z * uA[i].z));
    v = mix(v, uB[i].xy, clamp(g * uA[i].w, 0.0, 1.0));
  }
  outColor = vec4(v, 0.0, 1.0);
#else
  vec3 c = base.rgb;
  for (int i = 0; i < MAXS; i++) {
    if (i >= uCount) break;
    vec2 d = vUv - uA[i].xy;
    d.x *= uAspect;
    float g = exp(-dot(d, d) / (uA[i].z * uA[i].z));
    c += uB[i].rgb * (g * uA[i].w);
  }
  outColor = vec4(clamp(c, 0.0, uMax), 1.0);
#endif
}
`;

export const CURL = `
uniform sampler2D uVelocity;
void main() {
  float l = texture(uVelocity, vL).y;
  float r = texture(uVelocity, vR).y;
  float t = texture(uVelocity, vT).x;
  float b = texture(uVelocity, vB).x;
  outColor = vec4(0.5 * ((r - l) - (t - b)), 0.0, 0.0, 1.0);
}
`;

/** Vorticity confinement: push along N x omega, with N the unit gradient of |omega|. */
export const VORTICITY = `
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float uStrength;
uniform float uDt;
uniform float uMaxV;
void main() {
  float l = texture(uCurl, vL).x;
  float r = texture(uCurl, vR).x;
  float t = texture(uCurl, vT).x;
  float b = texture(uCurl, vB).x;
  float c = texture(uCurl, vUv).x;
  vec2 grad = 0.5 * vec2(abs(r) - abs(l), abs(t) - abs(b));
  vec2 n = grad / (length(grad) + 1e-5);
  vec2 force = uStrength * c * vec2(n.y, -n.x);
  vec2 v = texture(uVelocity, vUv).xy + force * uDt;
  float m = length(v);
  if (m > uMaxV) v *= uMaxV / m;
  outColor = vec4(v, 0.0, 1.0);
}
`;

/** Divergence with reflecting walls: the normal component flips at the border. */
export const DIVERGENCE = `
uniform sampler2D uVelocity;
void main() {
  vec2 c = texture(uVelocity, vUv).xy;
  float l = texture(uVelocity, vL).x;
  float r = texture(uVelocity, vR).x;
  float t = texture(uVelocity, vT).y;
  float b = texture(uVelocity, vB).y;
  if (vL.x < 0.0) l = -c.x;
  if (vR.x > 1.0) r = -c.x;
  if (vT.y > 1.0) t = -c.y;
  if (vB.y < 0.0) b = -c.y;
  outColor = vec4(0.5 * ((r - l) + (t - b)), 0.0, 0.0, 1.0);
}
`;

export const JACOBI = `
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
void main() {
  float l = texture(uPressure, vL).x;
  float r = texture(uPressure, vR).x;
  float t = texture(uPressure, vT).x;
  float b = texture(uPressure, vB).x;
  float d = texture(uDivergence, vUv).x;
  outColor = vec4((l + r + t + b - d) * 0.25, 0.0, 0.0, 1.0);
}
`;

export const GRADIENT = `
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
void main() {
  float l = texture(uPressure, vL).x;
  float r = texture(uPressure, vR).x;
  float t = texture(uPressure, vT).x;
  float b = texture(uPressure, vB).x;
  vec2 v = texture(uVelocity, vUv).xy - 0.5 * vec2(r - l, t - b);
  outColor = vec4(v, 0.0, 1.0);
}
`;

export const SCALE = `
uniform sampler2D uTexture;
uniform float uValue;
void main() {
  outColor = uValue * texture(uTexture, vUv);
}
`;

export const COPY = `
uniform sampler2D uTexture;
void main() {
  outColor = texture(uTexture, vUv);
}
`;

/** Semi-Lagrangian advection with decay and a hard cap (the cap is the NaN guard). */
export const ADVECT = `
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uVelTexel;
uniform vec2 uSrcTexel;
uniform vec2 uInvWorld;
uniform float uDt;
uniform float uDecay;
uniform float uMax;
void main() {
  vec2 vel = samp(uVelocity, vUv, uVelTexel).xy;
  vec2 pos = vUv - uDt * vel * uInvWorld;
  vec4 s = samp(uSource, pos, uSrcTexel);
  if (any(isnan(s)) || any(isinf(s))) s = vec4(0.0);
#ifdef VELOCITY
  s.xy *= uDecay;
  float m = length(s.xy);
  if (m > uMax) s.xy *= uMax / m;
  outColor = vec4(s.xy, 0.0, 1.0);
#else
  s.rgb = max(s.rgb * uDecay - 1e-4, 0.0);
  outColor = vec4(min(s.rgb, vec3(uMax)), 1.0);
#endif
}
`;

/** Second half of a MacCormack step: add half the round-trip error, limited to the local range. */
export const MACCORMACK = `
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform sampler2D uForward;
uniform vec2 uVelTexel;
uniform vec2 uTexel;
uniform vec2 uInvWorld;
uniform float uDt;
uniform float uDecay;
uniform float uMax;
void main() {
  vec2 vel = samp(uVelocity, vUv, uVelTexel).xy;
  vec2 off = uDt * vel * uInvWorld;
  vec4 fwd = texture(uForward, vUv);
  vec4 back = samp(uForward, vUv + off, uTexel);
  vec4 orig = texture(uSource, vUv);
  vec4 corr = fwd + 0.5 * (orig - back);

  vec2 st = (vUv - off) / uTexel - 0.5;
  vec2 c = (floor(st) + 0.5) * uTexel;
  vec4 a = texture(uSource, c);
  vec4 b = texture(uSource, c + vec2(uTexel.x, 0.0));
  vec4 d = texture(uSource, c + vec2(0.0, uTexel.y));
  vec4 e = texture(uSource, c + uTexel);
  vec4 lo = min(min(a, b), min(d, e));
  vec4 hi = max(max(a, b), max(d, e));
  corr = clamp(corr, lo, hi);
  if (any(isnan(corr)) || any(isinf(corr))) corr = vec4(0.0);
  vec3 rgb = max(corr.rgb * uDecay - 1e-4, 0.0);
  outColor = vec4(min(rgb, vec3(uMax)), 1.0);
}
`;

/* ───────── bloom (dual filter) ───────── */

export const BLOOM_PREFILTER = `
uniform sampler2D uDye;
uniform float uExposure;
uniform float uThreshold;
void main() {
  vec3 lit = tonemap(texture(uDye, vUv).rgb);
  float br = max(lit.r, max(lit.g, lit.b));
  float w = smoothstep(uThreshold, uThreshold + 0.4, br);
  outColor = vec4(lit * w, 1.0);
}
`;

export const BLOOM_DOWN = `
uniform sampler2D uTexture;
uniform vec2 uTexel;
void main() {
  vec4 s = texture(uTexture, vUv) * 4.0;
  s += texture(uTexture, vUv + uTexel * vec2(-1.0, -1.0));
  s += texture(uTexture, vUv + uTexel * vec2(1.0, -1.0));
  s += texture(uTexture, vUv + uTexel * vec2(-1.0, 1.0));
  s += texture(uTexture, vUv + uTexel * vec2(1.0, 1.0));
  outColor = vec4((s * 0.125).rgb, 1.0);
}
`;

export const BLOOM_UP = `
uniform sampler2D uTexture;
uniform vec2 uTexel;
void main() {
  vec2 t = uTexel * 0.5;
  vec4 s = texture(uTexture, vUv + vec2(-2.0, 0.0) * t);
  s += texture(uTexture, vUv + vec2(-1.0, 1.0) * t) * 2.0;
  s += texture(uTexture, vUv + vec2(0.0, 2.0) * t);
  s += texture(uTexture, vUv + vec2(1.0, 1.0) * t) * 2.0;
  s += texture(uTexture, vUv + vec2(2.0, 0.0) * t);
  s += texture(uTexture, vUv + vec2(1.0, -1.0) * t) * 2.0;
  s += texture(uTexture, vUv + vec2(0.0, -2.0) * t);
  s += texture(uTexture, vUv + vec2(-1.0, -1.0) * t) * 2.0;
  outColor = vec4((s / 12.0).rgb, 1.0);
}
`;

/* ───────── display ───────── */

export const DISPLAY = `
uniform sampler2D uDye;
uniform sampler2D uBloom;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uTime;
uniform float uMono;      // 0 dark glow, 1 ink on paper
uniform float uBloomAmt;
uniform float uShade;
uniform vec3 uBg;
uniform vec3 uPaper;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float dens(vec2 uv) {
  vec3 c = samp(uDye, uv, uTexel).rgb;
  return dot(c, vec3(0.3, 0.45, 0.25));
}

void main() {
  vec2 uv = vUv;
  vec3 dye = samp(uDye, uv, uTexel).rgb;
  vec2 q = uv - 0.5;
  q.x *= uAspect;
  float rr = length(q);

  // Surface from the density gradient: gives the dye a wet, lit edge.
  vec2 e = uTexel * 1.5;
  float dl = dens(uv - vec2(e.x, 0.0));
  float dr = dens(uv + vec2(e.x, 0.0));
  float dt = dens(uv + vec2(0.0, e.y));
  float db = dens(uv - vec2(0.0, e.y));
  vec2 g = vec2(dr - dl, dt - db);

  // dark: dye glows on a dim ground
  vec3 bg = uBg * (1.0 + 0.7 * (1.0 - smoothstep(0.0, 0.85, rr)));
  bg *= 1.0 - 0.45 * smoothstep(0.4, 1.2, rr);
  vec3 lit = tonemap(dye);
  vec3 dark = 1.0 - (1.0 - bg) * (1.0 - lit);
  float mask = smoothstep(0.01, 0.4, dens(uv));
  vec3 n = normalize(vec3(-g * 6.0, 1.0));
  vec3 L = normalize(vec3(-0.5, 0.6, 0.62));
  float diff = dot(n, L) - L.z;
  float spec = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 60.0);
  dark *= 1.0 + diff * 0.9 * uShade * mask;
  dark += vec3(spec) * 0.45 * uShade * mask * (0.4 + 0.6 * lit);
  dark += texture(uBloom, uv).rgb * uBloomAmt;

  // mono: ink absorbs light from paper (multiply)
  float fibre = vnoise(gl_FragCoord.xy * 0.55) * 0.6 + vnoise(gl_FragCoord.xy * 0.09) * 0.4;
  vec3 paper = uPaper * (1.0 + (fibre - 0.5) * 0.045);
  paper *= 1.0 - 0.09 * smoothstep(0.35, 1.2, rr);
  vec3 ink = paper * exp(-dye * 1.35);
  ink *= 1.0 - clamp(length(g) * 7.0, 0.0, 0.35) * uShade * 0.8; // darker, pooled edges
  ink += vec3(spec) * 0.06 * uShade * mask;

  vec3 col = mix(dark, ink, uMono);
  float grain = hash(gl_FragCoord.xy + fract(uTime * 7.31) * 91.7) - 0.5;
  col += grain * (mix(0.012, 0.006, uMono));
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
