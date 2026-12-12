/**
 * The photography studio around the hardware: a softbox environment for
 * reflections, a painted cyclorama, baked contact shadows, floor reflection
 * and the final vignette and film grain. Everything here is procedural.
 */

import * as THREE from "three";
import type { BackgroundSpec } from "./backgrounds.ts";

/* ───────────────────────── environment ───────────────────────── */

/**
 * A light tent for PMREM: a dark room with a few emissive softboxes. Metal only
 * looks like metal when it has something bright and clean to reflect, so the
 * panels carry values well above 1 and the room itself stays near black.
 */
export function buildEnvironment(wall: THREE.Color): THREE.Scene {
  const scene = new THREE.Scene();

  const room = new THREE.Mesh(
    new THREE.BoxGeometry(60, 34, 60),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.012, 0.012, 0.015).add(wall.clone().multiplyScalar(0.06)),
      side: THREE.BackSide,
    }),
  );
  room.position.y = 8;
  scene.add(room);

  const panel = (
    width: number,
    height: number,
    color: [number, number, number],
    position: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side: THREE.DoubleSide }),
    );
    mesh.position.set(...position);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };

  // Key softbox, high and to the left of the lens.
  panel(11, 7.5, [5.2, 4.9, 4.6], [-7.5, 8.5, 8.5]);
  // Overhead strip for the top edges.
  panel(18, 3.2, [3.8, 3.8, 4.0], [0.5, 12.5, -1.5]);
  // Cool rim strips either side, long and thin for clean edge lines.
  panel(2.2, 15, [8, 8.8, 11], [12.5, 5, -2.5]);
  panel(1.5, 13, [3.6, 3.9, 5.2], [-12.5, 5, -5]);
  // Tall scrims at about 40 degrees either side of the lens. A flat back or lid that is
  // turned a little picks these up, which is what gives glass and metal a gradient.
  panel(7, 16, [1.7, 1.65, 1.6], [-12.5, 4, 12]);
  panel(6, 14, [1.9, 2.0, 2.4], [12.5, 4, 12]);
  // A long horizon band behind the subject: the clean gradient that flat decks and
  // rear glass pick up at a grazing angle.
  panel(46, 7, [1.5, 1.45, 1.6], [0, 5.5, -17.5]);
  // Low front fill so screens and undersides never go to pure black.
  panel(16, 4.5, [1.3, 1.28, 1.3], [2, 0.5, 13.5]);

  // Painted floor and backdrop bounce, tinted by the wall colour.
  const bounce = wall.clone().multiplyScalar(0.5).add(new THREE.Color(0.06, 0.06, 0.06));
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 70),
    new THREE.MeshBasicMaterial({ color: bounce, side: THREE.DoubleSide }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.2;
  scene.add(floor);

  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 36),
    new THREE.MeshBasicMaterial({
      color: wall.clone().multiplyScalar(0.62),
      side: THREE.DoubleSide,
    }),
  );
  back.position.set(0, 6, -19);
  scene.add(back);

  return scene;
}

export function disposeScene(scene: THREE.Scene): void {
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const material = object.material;
    if (Array.isArray(material)) for (const item of material) item.dispose();
    else material.dispose();
  });
}

/* ───────────────────────── backdrop ───────────────────────── */

/** The screen-space backdrop: a gradient with a pool of light behind the subject. */
export function backdropCanvas(spec: BackgroundSpec): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const base = ctx.createLinearGradient(0, 0, 0, 1024);
  base.addColorStop(0, spec.top);
  base.addColorStop(1, spec.bottom);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.save();
  ctx.translate(512, 400);
  ctx.scale(1.25, 1);
  const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 520);
  pool.addColorStop(0, `${spec.glow}${spec.dark ? "66" : "88"}`);
  pool.addColorStop(0.55, `${spec.glow}${spec.dark ? "22" : "30"}`);
  pool.addColorStop(1, `${spec.glow}00`);
  ctx.fillStyle = pool;
  ctx.fillRect(-1024, -1024, 2048, 2048);
  ctx.restore();

  // A faint horizon so the floor reads as a surface, not a gradient.
  const horizon = ctx.createLinearGradient(0, 560, 0, 1024);
  horizon.addColorStop(0, "rgba(0,0,0,0)");
  horizon.addColorStop(1, spec.dark ? "rgba(0,0,0,0.28)" : "rgba(60,50,35,0.14)");
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 560, 1024, 464);
  return canvas;
}

/**
 * A seamless cyclorama: a floor that curves up into a wall. Built along its
 * profile so the normals are exact and the join has no visible line.
 */
export const CYC_HALF_WIDTH = 30;

export function cycloramaGeometry(floorZ: number, wallZ: number, curve: number): THREE.BufferGeometry {
  const profile: Array<{ z: number; y: number; ny: number; nz: number }> = [];
  const floorSteps = 4;
  for (let i = 0; i <= floorSteps; i++) {
    const z = floorZ + ((wallZ + curve - floorZ) * i) / floorSteps;
    profile.push({ z, y: 0, ny: 1, nz: 0 });
  }
  const arcSteps = 28;
  for (let i = 1; i <= arcSteps; i++) {
    const t = (i / arcSteps) * (Math.PI / 2);
    profile.push({
      z: wallZ + curve - Math.sin(t) * curve,
      y: curve - Math.cos(t) * curve,
      ny: Math.cos(t),
      nz: Math.sin(t),
    });
  }
  const wallSteps = 4;
  for (let i = 1; i <= wallSteps; i++) {
    profile.push({ z: wallZ, y: curve + (40 * i) / wallSteps, ny: 0, nz: 1 });
  }

  // Arc length along the profile gives the v coordinate for the painted texture.
  const lengths: number[] = [0];
  for (let i = 1; i < profile.length; i++) {
    lengths.push(
      lengths[i - 1] + Math.hypot(profile[i].z - profile[i - 1].z, profile[i].y - profile[i - 1].y),
    );
  }
  const total = lengths[lengths.length - 1];

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  profile.forEach((point, index) => {
    for (const x of [-CYC_HALF_WIDTH, CYC_HALF_WIDTH]) {
      positions.push(x, point.y, point.z);
      normals.push(0, point.ny, point.nz);
      uvs.push((x + CYC_HALF_WIDTH) / (CYC_HALF_WIDTH * 2), lengths[index] / total);
    }
  });
  for (let i = 0; i < profile.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

function shade(hex: string, factor: number): string {
  const color = new THREE.Color(hex);
  color.multiplyScalar(factor);
  return `#${color.getHexString(THREE.SRGBColorSpace)}`;
}

/**
 * Paint the wall with its own studio lighting: a pool of light behind the
 * subject that falls off up the wall and out across the floor. The floor is
 * the low half of the image, the wall the high half.
 */
export function wallPaintTexture(spec: BackgroundSpec, seam: number): THREE.CanvasTexture {
  const width = 1024;
  const height = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const seamY = (1 - seam) * height;
    const vertical = ctx.createLinearGradient(0, 0, 0, height);
    vertical.addColorStop(0, shade(spec.wall, 0.3));
    vertical.addColorStop(Math.max(0.01, seamY / height - 0.3), shade(spec.wall, 0.82));
    vertical.addColorStop(seamY / height, shade(spec.wall, 1.0));
    vertical.addColorStop(Math.min(0.99, seamY / height + 0.2), shade(spec.wall, 0.62));
    vertical.addColorStop(1, shade(spec.wall, 0.34));
    ctx.fillStyle = vertical;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width / 2, seamY - 90);
    ctx.scale(1, 1.55);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 520);
    pool.addColorStop(0, `${spec.glow}${spec.dark ? "80" : "90"}`);
    pool.addColorStop(0.5, `${spec.glow}${spec.dark ? "34" : "3a"}`);
    pool.addColorStop(1, `${spec.glow}00`);
    ctx.fillStyle = pool;
    ctx.fillRect(-1024, -1024, 2048, 2048);
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/* ───────────────────────── shadows and glow ───────────────────────── */

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/**
 * A blurred rounded rectangle as a shadow. The shape is drawn far off canvas
 * and only its shadow lands inside, which blurs the same way in every browser.
 */
export function softShadowTexture(blur: number, inset: number, opacity: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const away = 4000;
    ctx.shadowColor = `rgba(8,6,12,${opacity})`;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = away;
    ctx.fillStyle = "#000";
    roundRectPath(ctx, inset - away, inset, size - inset * 2, size - inset * 2, (size - inset * 2) * 0.18);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function glowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.35, "rgba(255,255,255,0.62)");
    gradient.addColorStop(0.68, "rgba(255,255,255,0.16)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Average colour of a picture, used to tint the glow that leaks from a screen. */
export function averageColor(source: CanvasImageSource): THREE.Color {
  const color = new THREE.Color(0.9, 0.9, 0.88);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 8;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return color;
    ctx.drawImage(source, 0, 0, 8, 8);
    const data = ctx.getImageData(0, 0, 8, 8).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    const n = data.length / 4;
    color.setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
  } catch {
    // Tainted or still-loading sources keep the neutral default.
  }
  return color;
}

/* ───────────────────────── reflection ───────────────────────── */

export interface MirrorUniforms {
  floor: { value: number };
  fade: { value: number };
  strength: { value: number };
}

/**
 * A copy of a material that fades out with distance below the floor, so a
 * mirrored clone of the hardware reads as a soft reflection on polished stone.
 */
export function mirrorMaterial(source: THREE.Material, uniforms: MirrorUniforms): THREE.Material {
  const material = source.clone();
  material.transparent = true;
  material.depthWrite = false;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMirrorFloor = uniforms.floor;
    shader.uniforms.uMirrorFade = uniforms.fade;
    shader.uniforms.uMirrorStrength = uniforms.strength;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vMirrorY;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 mirrorPoint = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mirrorPoint = instanceMatrix * mirrorPoint;
        #endif
        vMirrorY = (modelMatrix * mirrorPoint).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying float vMirrorY;\nuniform float uMirrorFloor;\nuniform float uMirrorFade;\nuniform float uMirrorStrength;",
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        float mirrorDepth = clamp((uMirrorFloor - vMirrorY) / uMirrorFade, 0.0, 1.0);
        gl_FragColor.a *= uMirrorStrength * pow(1.0 - mirrorDepth, 1.8);`,
      );
  };
  material.customProgramCacheKey = () => "mockup-mirror";
  return material;
}

/* ───────────────────────── vignette and grain ───────────────────────── */

export interface Overlay {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  material: THREE.ShaderMaterial;
  dispose: () => void;
}

export function createOverlay(): Overlay {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uRes: { value: new THREE.Vector2(1, 1) },
      uVig: { value: 0.34 },
      uGrain: { value: 0.07 },
      uScale: { value: 1 },
      uSeed: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec2 uRes;
      uniform float uVig;
      uniform float uGrain;
      uniform float uScale;
      uniform float uSeed;
      varying vec2 vUv;
      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      void main() {
        vec2 c = vUv - 0.5;
        c.x *= uRes.x / uRes.y;
        float d = length(c * vec2(0.74, 1.0));
        float vig = smoothstep(0.42, 1.0, d) * uVig;
        vec2 px = floor(gl_FragCoord.xy / uScale);
        float g = hash(px + uSeed) - 0.5;
        float lift = max(g, 0.0) * uGrain;
        float dark = max(-g, 0.0) * uGrain + vig;
        gl_FragColor = vec4(vec3(lift), clamp(lift + dark, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    scene,
    camera,
    material,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
