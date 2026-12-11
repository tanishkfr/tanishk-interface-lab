/**
 * Particle Portrait: GLSL ES 3.00.
 * One transform-feedback pass integrates every particle (position + velocity ping-pong),
 * one point pass draws them. Nothing is read back to the CPU.
 */

const COMMON = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aVel;
layout(location = 2) in vec2 aHomeA;
layout(location = 3) in vec2 aHomeB;
layout(location = 4) in vec2 aSeed;

uniform float uTime;
uniform float uAspect;
uniform float uScaleA;
uniform float uScaleB;
uniform float uMorph;     // 0 = portrait A, 1 = portrait B
uniform vec2  uOrigin;    // where the morph front starts
uniform float uMaxD;
uniform float uPtrOn;
uniform vec2  uPtr;
uniform float uPtrR;

const float PI = 3.14159265;

// Per-particle morph progress: a front sweeps out from uOrigin and each particle
// follows a little after the one before it, so the picture streams instead of switching.
float morphMix(vec2 hA, vec2 seed) {
  float dly = clamp(distance(hA, uOrigin) / uMaxD, 0.0, 1.0) * 0.55 + seed.x * 0.25;
  float t = clamp((uMorph - dly) / 0.2, 0.0, 1.0);
  t = t * t * (3.0 - 2.0 * t);
  return t;
}
`;

export const UPDATE_VS = /* glsl */ `${COMMON}
uniform float uDt;
uniform float uK;
uniform float uC;
uniform float uHold;
uniform float uFlow;
uniform float uCalm;
uniform float uPush;
uniform vec2  uPtrVel;
uniform int   uMode;
uniform vec2  uWind;
uniform float uBurst;
uniform vec2  uBurstAt;
uniform float uBurstR;
uniform float uExplode;
uniform vec2  uExplodeAt;

out vec2 vPos;
out vec2 vVel;

// Divergence-free noise: curl of a sum of travelling sines. Cheap, smooth, no textures.
vec2 curl(vec2 p, float t) {
  float a1 = 1.7 * p.x + 1.3 * p.y + t * 0.6;
  float a2 = 2.9 * p.y - 2.3 * p.x - t * 0.45;
  float a3 = 4.1 * p.x + 3.7 * p.y + t * 0.8;
  float dx = 1.7 * cos(a1) - 0.6 * 2.3 * cos(a2) + 0.3 * 4.1 * cos(a3);
  float dy = 1.3 * cos(a1) + 0.6 * 2.9 * cos(a2) + 0.3 * 3.7 * cos(a3);
  return vec2(dy, -dx);
}

void main() {
  vec2 hA = aHomeA * uScaleA;
  vec2 hB = aHomeB * uScaleB;
  float m = morphMix(hA, aSeed);
  float tr = sin(PI * m);

  vec2 dAB = hB - hA;
  vec2 tgt = mix(hA, hB, m);
  tgt += vec2(-dAB.y, dAB.x) * (aSeed.y - 0.5) * 0.9 * tr;
  tgt += curl(hA * 3.1, uTime * 0.5) * 0.0055 * uCalm;

  vec2 p = aPos;
  vec2 v = aVel;

  float flow = max(tr, uFlow);
  float kk = uK * uHold * (0.82 + 0.36 * aSeed.y) * (1.0 - 0.5 * tr);
  vec2 acc = (tgt - p) * kk;

  // Loose cloud while scattered: drift on the noise field, a soft pull to the middle.
  acc += (1.0 - uHold) * (-p * 0.42 + curl(p * 0.9, uTime * 0.4) * 2.4);

  // Streaming flow in transit and on gather.
  acc += curl(p * 1.7 + aSeed * 3.0, uTime * 0.8) * flow * 5.5;
  acc += vec2(-p.y, p.x) * tr * 1.4;

  if (uPtrOn > 0.5) {
    vec2 d = p - uPtr;
    float r = length(d);
    float f = max(0.0, 1.0 - r / uPtrR);
    f *= f;
    vec2 n = d / (r + 1e-4);
    if (uMode == 0) {
      acc += n * f * uPush + uPtrVel * f * 5.0;
    } else if (uMode == 1) {
      acc += n * f * uPush * 0.35 + uPtrVel * f * 4.0;
    } else if (uMode == 2) {
      vec2 tang = vec2(-n.y, n.x);
      acc += (tang * 1.1 - n * 0.4) * f * uPush * 0.85;
    } else {
      acc += uPtrVel * f * 11.0 + n * f * uPush * 0.2;
    }
  }

  if (uMode == 3) {
    // Wind lifts a slice of the surface at a time and the spring brings it home.
    float wob = 0.5 + 0.5 * sin(p.x * 2.3 + p.y * 1.4 - uTime * 1.2 + aSeed.y * 6.0);
    float lift = smoothstep(0.5, 1.05, aSeed.x * 0.65 + wob * 0.55);
    acc += uWind * lift * (0.5 + aSeed.y);
  }

  if (uBurst > 0.0) {
    vec2 d = p - uBurstAt;
    float r = length(d);
    float f = exp(-(r * r) / (uBurstR * uBurstR));
    vec2 n = d / (r + 1e-4);
    v += (n + vec2(-n.y, n.x) * 0.35) * uBurst * f * (0.65 + 0.7 * aSeed.x);
  }

  if (uExplode > 0.0) {
    float ang = aSeed.x * 6.2831853 + aSeed.y * 3.0;
    vec2 rnd = vec2(cos(ang), sin(ang));
    vec2 rad = normalize(p - uExplodeAt + rnd * 0.08);
    v += normalize(mix(rad, rnd, 0.55)) * uExplode * (0.35 + 1.25 * aSeed.y);
  }

  v += acc * uDt;
  float fric = mix(1.5, uC, uHold);
  v *= exp(-fric * uDt);
  p += v * uDt;

  // Keep stray particles on the stage: a soft wall just outside the frame.
  vec2 lim = vec2(uAspect * 1.18, 1.18);
  vec2 over = max(abs(p) - lim, 0.0);
  v -= sign(p) * over * 14.0 * uDt;

  vPos = p;
  vVel = v;
}
`;

export const UPDATE_FS = /* glsl */ `#version 300 es
precision lowp float;
void main() {}
`;

export const RENDER_VS = /* glsl */ `${COMMON}
layout(location = 5) in vec4 aColA;
layout(location = 6) in vec4 aColB;

uniform float uPx;
uniform int   uColorMode;
uniform vec3  uDuoShadow;
uniform vec3  uDuoLight;
uniform float uGain;

out vec4 vColor;
flat out vec2 vDir;
flat out float vRatio;

void main() {
  vec2 hA = aHomeA * uScaleA;
  vec2 hB = aHomeB * uScaleB;
  float m = morphMix(hA, aSeed);

  // Colour follows where the particle actually is along its journey, not the clock.
  vec2 dAB = hB - hA;
  float L2 = dot(dAB, dAB);
  float cm = m;
  if (L2 > 4e-4) {
    float s = clamp(dot(aPos - hA, dAB) / L2, 0.0, 1.0);
    cm = min(m, s + 0.06);
  }
  cm = smoothstep(0.0, 1.0, cm);
  vec3 c = mix(aColA.rgb, aColB.rgb, cm);

  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (uColorMode == 1) {
    c = mix(vec3(0.05, 0.05, 0.06), vec3(0.97, 0.95, 0.90), pow(l, 0.85));
  } else if (uColorMode == 2) {
    c = mix(uDuoShadow, uDuoLight, smoothstep(0.03, 0.9, l));
  } else {
    c *= uGain;
  }

  float sp = length(aVel);
  float spark = smoothstep(0.4, 3.2, sp);
  c = c + (vec3(1.0) - c) * spark * 0.35;

  vColor = vec4(c, 0.94);
  gl_Position = vec4(aPos.x / uAspect, aPos.y, 0.0, 1.0);
  // Fast particles smear into short streaks along their velocity.
  float base = max(1.0, uPx * (0.72 + 0.56 * aSeed.y));
  float stretch = 1.0 + min(sp * 1.5, 4.5) * step(0.25, sp);
  float size = min(base * stretch, 15.0);
  vRatio = clamp(base / size, 0.12, 1.0);
  vDir = sp > 0.01 ? vec2(aVel.x, -aVel.y) / sp : vec2(1.0, 0.0);
  gl_PointSize = size;
}
`;

export const RENDER_FS = /* glsl */ `#version 300 es
precision mediump float;
in vec4 vColor;
flat in vec2 vDir;
flat in float vRatio;
out vec4 outColor;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  vec2 q = vec2(dot(p, vDir), dot(p, vec2(-vDir.y, vDir.x)));
  q.y /= vRatio;
  float d = length(q);
  float a = (1.0 - smoothstep(0.5, 1.0, d)) * vColor.a * mix(0.62, 1.0, vRatio);
  outColor = vec4(vColor.rgb * a, a);
}
`;
