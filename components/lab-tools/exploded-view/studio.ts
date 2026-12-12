import * as THREE from "three";

/**
 * Procedural photo-studio lighting for PBR products. Everything is generated in code:
 * a dark gradient "cyc" sphere plus emissive softboxes, baked once through PMREM.
 * The long strip lights are what give brushed metal, ceramic and glass their crisp,
 * recognisably "product photography" reflection bands.
 */

function gradientCanvasTexture(
  size: number,
  stops: Array<[number, string]>,
  srgb = true,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface Softbox {
  pos: [number, number, number];
  size: [number, number];
  color: string;
  intensity: number;
}

const SOFTBOXES: Softbox[] = [
  // Key: warm softbox, upper left front
  { pos: [-5.5, 5.5, 6.5], size: [4.2, 3.2], color: "#fff0dc", intensity: 5.5 },
  // Front fills (camera side) so face-on gold and steel never reflect pure black
  { pos: [5, 1.5, 8.5], size: [5.5, 3.2], color: "#eef3ff", intensity: 1.9 },
  { pos: [-2.5, -1.5, 9], size: [6, 2.6], color: "#fff4e6", intensity: 1.3 },
  // Right strip: tall cool fill, gives the vertical highlight line on cylinders
  { pos: [7.5, 1.2, 3.5], size: [1.1, 8], color: "#e6eeff", intensity: 3.2 },
  // Left strip: narrow hard highlight
  { pos: [-8, 0.5, 0.5], size: [0.8, 8], color: "#ffffff", intensity: 5.5 },
  // Rim strips behind the product for edge definition
  { pos: [-6.5, 2.5, -8], size: [1.0, 9], color: "#ffffff", intensity: 8 },
  { pos: [6.5, 3.5, -8], size: [1.2, 9], color: "#b9d0ff", intensity: 5 },
  // Overhead panel: glass and ceramic top reflections
  { pos: [0, 9.5, 0.5], size: [6, 4], color: "#ffffff", intensity: 2.4 },
  // Floor bounce, kept low so undersides fall off into shadow
  { pos: [0, -7, 1], size: [14, 10], color: "#8a8f9c", intensity: 0.45 },
];

export interface StudioEnvironment {
  texture: THREE.Texture;
  dispose: () => void;
}

export function buildStudioEnvironment(renderer: THREE.WebGLRenderer): StudioEnvironment {
  const scene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];

  // Dark gradient dome with a faint horizon glow
  const domeTex = gradientCanvasTexture(256, [
    [0, "#2b2f3a"],
    [0.38, "#14161c"],
    [0.5, "#1b1e26"],
    [0.62, "#0b0c10"],
    [1, "#050507"],
  ]);
  const domeMat = new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide });
  const domeGeo = new THREE.SphereGeometry(18, 48, 32);
  scene.add(new THREE.Mesh(domeGeo, domeMat));
  disposables.push(domeTex, domeMat, domeGeo);

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  disposables.push(planeGeo);
  for (const box of SOFTBOXES) {
    const color = new THREE.Color(box.color).multiplyScalar(box.intensity);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.position.set(...box.pos);
    mesh.scale.set(box.size[0], box.size[1], 1);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
    disposables.push(mat);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.03, 0.1, 60);
  pmrem.dispose();
  for (const d of disposables) d.dispose();

  return {
    texture: rt.texture,
    dispose: () => rt.dispose(),
  };
}

/** Screen-space backdrop: soft spotlight pool behind the product fading to near black. */
export function makeBackdropTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#0b0c10";
    ctx.fillRect(0, 0, w, h);
    const pool = ctx.createRadialGradient(w * 0.5, h * 0.46, 0, w * 0.5, h * 0.46, w * 0.62);
    pool.addColorStop(0, "#2b303c");
    pool.addColorStop(0.35, "#1d2029");
    pool.addColorStop(0.72, "#101218");
    pool.addColorStop(1, "#07080a");
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, w, h);
    // Faint cool kick from lower right, warm from upper left
    const warm = ctx.createRadialGradient(w * 0.1, h * 0.05, 0, w * 0.1, h * 0.05, w * 0.55);
    warm.addColorStop(0, "rgba(255,226,190,0.07)");
    warm.addColorStop(1, "rgba(255,226,190,0)");
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, w, h);
    const cool = ctx.createRadialGradient(w * 0.95, h * 0.95, 0, w * 0.95, h * 0.95, w * 0.5);
    cool.addColorStop(0, "rgba(120,160,255,0.06)");
    cool.addColorStop(1, "rgba(120,160,255,0)");
    ctx.fillStyle = cool;
    ctx.fillRect(0, 0, w, h);
    // Dither noise to prevent gradient banding on the dark ground
    const img = ctx.getImageData(0, 0, w, h);
    let seed = 7;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = ((seed >>> 24) / 255 - 0.5) * 3.2;
      img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
      img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
      img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Wide soft light pool + tight contact shadow stacked on the floor under the product. */
export function makeFloorTextures(): { shadow: THREE.CanvasTexture; pool: THREE.CanvasTexture } {
  const mk = (draw: (ctx: CanvasRenderingContext2D, s: number) => void) => {
    const s = 256;
    const canvas = document.createElement("canvas");
    canvas.width = s;
    canvas.height = s;
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx, s);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  const shadow = mk((ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s * 0.5);
    g.addColorStop(0, "rgba(0,0,0,0.85)");
    g.addColorStop(0.35, "rgba(0,0,0,0.42)");
    g.addColorStop(0.7, "rgba(0,0,0,0.1)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  const pool = mk((ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.5);
    g.addColorStop(0, "rgba(190,205,235,0.34)");
    g.addColorStop(0.5, "rgba(150,170,210,0.12)");
    g.addColorStop(1, "rgba(120,140,190,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  return { shadow, pool };
}

/** Detect software rasterisers (SwiftShader, llvmpipe) so fill-rate heavy effects can be skipped. */
export function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}
