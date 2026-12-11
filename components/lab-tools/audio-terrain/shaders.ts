/**
 * Audio Terrain: GLSL for the heightfield, the sky dome and the stars. three prefixes the version
 * line and maps attribute/varying/gl_FragColor/texture2D, so this reads as plain GLSL ES.
 */

const NOISE = /* glsl */ `
float h11(float n){ return fract(sin(n * 127.1 + 311.7) * 43758.5453123); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
}
`;

export const TERRAIN_VERT = /* glsl */ `
uniform sampler2D uHeights;
uniform float uHead;
uniform float uFrac;
uniform vec2 uDims;     // cols, rows
uniform vec2 uSize;     // world width, row spacing
uniform float uZ0;
varying vec3 vWorld;
varying vec2 vGrid;
varying float vH;
varying float vDepth;

void main() {
  vec2 g = floor(uv * (uDims - 1.0) + 0.5);
  int rows = int(uDims.y);
  int phys = (int(g.y) + int(uHead)) % rows;
  float h = texelFetch(uHeights, ivec2(int(g.x), phys), 0).r;
  // New rows rise out of the ground at the far end instead of popping in.
  float far = g.y / (uDims.y - 1.0);
  h *= 1.0 - smoothstep(0.8, 1.0, far);
  float x = (g.x / (uDims.x - 1.0) - 0.5) * uSize.x;
  float z = uZ0 - (g.y - uFrac) * uSize.y;
  vec3 p = vec3(x, h, z);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vWorld = p;
  vGrid = g;
  vH = h;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

export const TERRAIN_FRAG = /* glsl */ `
${NOISE}
uniform vec3 uGroundLow;
uniform vec3 uGroundHigh;
uniform vec3 uLineLow;
uniform vec3 uLineHigh;
uniform vec3 uLineHot;
uniform vec3 uFog;
uniform float uPulse;
uniform float uSolid;
uniform float uWidth;      // half line width in device pixels
uniform float uFogK;
uniform float uMaxH;
uniform float uColStep;
uniform float uContour;    // 0 wire grid .. 1 contour lines
uniform float uToLinear;
uniform float uTime;
uniform vec3 uLightDir;
varying vec3 vWorld;
varying vec2 vGrid;
varying float vH;
varying float vDepth;

float lineAA(float dpx, float hw) {
  return 1.0 - smoothstep(hw - 0.55, hw + 0.85, dpx);
}

void main() {
  float hN = clamp(vH / uMaxH, 0.0, 1.0);

  // Surface normal from screen-space derivatives of the world position (flat shading per face).
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (n.y < 0.0) n = -n;
  float lam = clamp(dot(n, uLightDir) * 0.5 + 0.5, 0.0, 1.0);
  float rim = pow(1.0 - clamp(n.y, 0.0, 1.0), 1.5);

  // Wire grid: one line per row, one per uColStep columns.
  vec2 gc = vec2(vGrid.x / uColStep, vGrid.y);
  vec2 fw = max(fwidth(gc), vec2(1e-4));
  vec2 dpx = abs(fract(gc + 0.5) - 0.5) / fw;
  vec2 fade = 1.0 - smoothstep(vec2(0.2), vec2(0.5), fw);
  float grid = max(lineAA(dpx.x, uWidth) * fade.x, lineAA(dpx.y, uWidth) * fade.y);
  float gridGlow = max(exp(-dpx.x / (uWidth * 2.2 + 1.2)) * fade.x, exp(-dpx.y / (uWidth * 2.2 + 1.2)) * fade.y);

  // Contours of height, a heavier index line every fifth step.
  float ch = vH * 2.3;
  float cfw = max(fwidth(ch), 1e-4);
  float cd = abs(fract(ch + 0.5) - 0.5) / cfw;
  float ci = abs(fract(ch / 5.0 + 0.5) - 0.5) / max(cfw / 5.0, 1e-4);
  float cfade = 1.0 - smoothstep(0.3, 0.7, cfw);
  float contour = max(lineAA(cd, uWidth * 0.8) * 0.65, lineAA(ci, uWidth * 1.6)) * cfade;
  float contourGlow = exp(-cd / (uWidth * 2.0 + 1.0)) * 0.35 * cfade;

  float lineI = mix(grid, max(contour, grid * 0.2), uContour);
  float glowI = mix(gridGlow * 0.3, contourGlow, uContour);

  vec3 lineCol = mix(uLineLow, uLineHigh, smoothstep(0.04, 0.8, hN));
  lineCol = mix(lineCol, uLineHot, clamp(uPulse * (0.25 + hN) * 0.7, 0.0, 1.0));
  float gain = 1.0 + uPulse * 0.9;

  // Fill: nearly black when wire, a lit, graded surface when solid.
  vec3 base = mix(uGroundLow, uGroundHigh, smoothstep(0.0, 0.9, hN));
  vec3 tint = mix(uLineLow, uLineHigh, hN);
  vec3 solid = base + tint * (0.1 + 0.34 * lam) * (0.35 + 0.9 * hN) + uLineHigh * rim * 0.12;
  vec3 fill = mix(base * 0.55, solid, uSolid);
  // Topo reads as a hillshaded paper map.
  fill = mix(fill, base * (0.5 + 1.2 * lam) + tint * 0.07 * hN, uContour);

  vec3 col = fill + lineCol * (lineI * gain * (0.9 + 0.4 * hN) + glowI * 0.9 * (0.5 + uPulse));

  float f = 1.0 - exp(-pow(vDepth * uFogK, 2.0));
  col = mix(col, uFog, clamp(f, 0.0, 1.0));
  col += (h21(gl_FragCoord.xy) - 0.5) / 255.0;
  col = max(col, 0.0);
  if (uToLinear > 0.5) col = pow(col, vec3(2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

export const SKY_FRAG = /* glsl */ `
${NOISE}
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uFog;
uniform vec3 uGroundLow;
uniform vec3 uSunTop;
uniform vec3 uSunBottom;
uniform vec3 uAuroraA;
uniform vec3 uAuroraB;
uniform float uSunSize;
uniform float uSunAmt;    // 0 hidden .. 1 shown
uniform float uSunBands;  // 0 plain disc .. 1 banded
uniform float uAurora;
uniform float uPulse;
uniform float uTime;
uniform float uToLinear;
varying vec3 vDir;

void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  float t = clamp(e, 0.0, 1.0);
  vec3 col = mix(uFog, uSkyMid, smoothstep(0.0, 0.2, t));
  col = mix(col, uSkyTop, smoothstep(0.1, 0.8, t));
  col = mix(col, uGroundLow, smoothstep(0.0, -0.3, e));

  // Horizon glow, swells on the beat.
  float hg = exp(-abs(e) * 16.0);
  col += uFog * hg * (0.45 + 0.5 * uPulse);

  // Aurora curtains: vertical streaks of noise riding two slow waves.
  if (uAurora > 0.01) {
    float az = atan(d.x, -d.z);
    float up = clamp(e, 0.0, 1.0);
    float wave = sin(az * 2.3 + uTime * 0.11) * 0.09 + sin(az * 5.1 - uTime * 0.07) * 0.04;
    float curtain = smoothstep(0.08, 0.26, up + wave) * (1.0 - smoothstep(0.42, 0.95, up + wave * 0.5));
    float streak = vnoise(vec2(az * 26.0 + uTime * 0.25, up * 3.0 - uTime * 0.04));
    float body = vnoise(vec2(az * 3.2 - uTime * 0.05, up * 2.4 + uTime * 0.03));
    float a = curtain * pow(streak * 0.7 + 0.3, 1.6) * smoothstep(0.25, 0.8, body + 0.15) * step(d.z, 0.0);
    vec3 ac = mix(uAuroraA, uAuroraB, smoothstep(0.1, 0.7, up + 0.2 * body));
    col += ac * a * uAurora * (0.9 + 0.5 * uPulse);
  }

  // Sun: a disc sitting on the horizon, banded in the synthwave look.
  if (uSunAmt > 0.01 && d.z < 0.0) {
    vec2 p = d.xy / -d.z;
    float size = uSunSize * (1.0 + uPulse * 0.04);
    vec2 q = (p - vec2(0.0, size * 0.62)) / size;
    float r = length(q);
    float aa = max(fwidth(r) * 1.2, 0.002);
    float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
    vec3 sc = mix(uSunBottom, uSunTop, clamp(q.y * 0.5 + 0.55, 0.0, 1.0));
    {
      // Slits cut across the lower half, thicker toward the bottom.
      float k = clamp(-q.y, 0.0, 1.0);
      float band = fract(q.y * 6.5);
      float gap = mix(0.0, 0.6, k);
      float slit = smoothstep(gap, gap + 0.07, band);
      float cut = mix(1.0, slit, smoothstep(0.04, 0.22, k) * uSunBands);
      disc *= cut;
    }
    float halo = exp(-max(r - 1.0, 0.0) * 3.2) * 0.5 + exp(-max(r - 1.0, 0.0) * 0.9) * 0.14;
    col += sc * halo * (0.7 + 0.8 * uPulse) * (1.0 - disc) * uSunAmt;
    col = mix(col, sc * (1.0 + uPulse * 0.25), disc * uSunAmt);
  }

  col += (h21(gl_FragCoord.xy) - 0.5) / 255.0;
  col = max(col, 0.0);
  if (uToLinear > 0.5) col = pow(col, vec3(2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;

export const STAR_VERT = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uDpr;
uniform float uPulse;
varying float vA;
void main() {
  vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
  float tw = 0.65 + 0.35 * sin(uTime * (0.8 + aPhase * 1.6) + aPhase * 40.0);
  vA = tw * smoothstep(0.02, 0.28, normalize(position).y);
  gl_PointSize = aSize * uDpr * (0.85 + 0.3 * tw + uPulse * 0.2);
}
`;

export const STAR_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAmount;
uniform float uToLinear;
varying float vA;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  float a = (1.0 - smoothstep(0.0, 1.0, r));
  a *= a;
  vec3 col = uColor * a * vA * uAmount;
  if (uToLinear > 0.5) col = pow(max(col, 0.0), vec3(2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;
