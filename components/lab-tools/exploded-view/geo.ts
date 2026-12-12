import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Small deterministic PRNG so procedural textures are identical every load. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  srgb = true,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export type ProfilePoint = [number, number];

/**
 * Crisp surface of revolution about the Z axis. Each consecutive profile pair [radius, z] becomes
 * its own flat/conical band so hard edges keep hard normals (no smeared shading across a chamfer).
 * Traverse the profile counter-clockwise in (r, z): outer wall up, top inward, inner wall down.
 */
export function hardLathe(
  profile: ProfilePoint[],
  segments = 96,
  from = 0,
  to = profile.length - 1,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = from; i < to; i++) {
    const [r0, z0] = profile[i];
    const [r1, z1] = profile[i + 1];
    if (Math.abs(r1 - r0) + Math.abs(z1 - z0) < 1e-5) continue;
    const g = new THREE.LatheGeometry([new THREE.Vector2(r0, z0), new THREE.Vector2(r1, z1)], segments);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
  for (const g of parts) g.dispose();
  merged.rotateX(Math.PI / 2);
  return merged;
}

/** One lathe band, returned as a ready geometry (axis = Z). */
export function bandLathe(a: ProfilePoint, b: ProfilePoint, segments = 96): THREE.BufferGeometry {
  return hardLathe([a, b], segments);
}

/** Smooth revolved surface (domes, tapered shades) about the Z axis. */
export function smoothLathe(profile: ProfilePoint[], segments = 96): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    segments,
  );
  g.rotateX(Math.PI / 2);
  return g;
}

export function rbox(w: number, h: number, d: number, radius = 0.02, segments = 3): THREE.BufferGeometry {
  const r = Math.min(radius, Math.min(w, h, d) * 0.49);
  return new RoundedBoxGeometry(w, h, d, segments, r);
}

export interface GearOptions {
  spokes?: number;
  spokeRadius?: number;
  spokeHole?: number;
  bevel?: number;
}

/** Bevelled gear wheel (axis = Z) with optional skeletonised spoke windows. */
export function createGearGeometry(
  teeth: number,
  outerRadius: number,
  rootRadius: number,
  holeRadius: number,
  depth: number,
  opts: GearOptions = {},
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const pts: Array<[number, number]> = [
      [a0, rootRadius],
      [a0 + step * 0.16, outerRadius * 0.985],
      [a0 + step * 0.22, outerRadius],
      [a0 + step * 0.42, outerRadius],
      [a0 + step * 0.48, outerRadius * 0.985],
      [a0 + step * 0.66, rootRadius],
    ];
    pts.forEach(([a, r], k) => {
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0 && k === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
  }
  shape.closePath();

  if (holeRadius > 0.005) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, holeRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const spokes = opts.spokes ?? 0;
  if (spokes > 0) {
    const sr = opts.spokeRadius ?? rootRadius * 0.58;
    const hr = opts.spokeHole ?? rootRadius * 0.24;
    for (let i = 0; i < spokes; i++) {
      const a = ((i + 0.5) / spokes) * Math.PI * 2;
      const w = new THREE.Path();
      w.absarc(Math.cos(a) * sr, Math.sin(a) * sr, hr, 0, Math.PI * 2, true);
      shape.holes.push(w);
    }
  }

  const bevel = Math.min(opts.bevel ?? 0.009, depth * 0.3);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 18,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.center();
  return geo;
}

/** Bevelled flat outline (hands, lugs, bridges). Axis = Z, centred in depth. */
export function extrudeOutline(
  shape: THREE.Shape,
  depth: number,
  bevel = 0.006,
  segments = 2,
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 14,
    bevelEnabled: bevel > 0,
    bevelSegments: segments,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

export class SpiralCurve extends THREE.Curve<THREE.Vector3> {
  constructor(
    private innerR: number,
    private outerR: number,
    private turns: number,
  ) {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const a = t * Math.PI * 2 * this.turns;
    const r = this.innerR + (this.outerR - this.innerR) * t;
    return target.set(Math.cos(a) * r, Math.sin(a) * r, 0);
  }
}

export class HelixCurve extends THREE.Curve<THREE.Vector3> {
  constructor(
    private radius: number,
    private height: number,
    private turns: number,
  ) {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * Math.PI * 2 * this.turns;
    return target.set(
      Math.cos(angle) * this.radius,
      (t - 0.5) * this.height,
      Math.sin(angle) * this.radius,
    );
  }
}

/** Fine brushed-metal roughness variation. Rows run along U so brushing follows lathe circumference. */
export function makeBrushedRoughnessTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(
    64,
    512,
    (ctx, w, h) => {
      const rand = seededRandom(42);
      for (let y = 0; y < h; y++) {
        const v = Math.floor(84 + rand() * 46 + (rand() < 0.08 ? 40 : 0));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, w, 1);
      }
    },
    false,
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

/** Fine surface grain used as a bump map on rubber and leather. */
export function makeGrainTexture(size = 256): THREE.CanvasTexture {
  const tex = makeCanvasTexture(
    size,
    size,
    (ctx, w, h) => {
      const rand = seededRandom(9);
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < w * h * 0.5; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const v = Math.floor(110 + rand() * 60);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 1.6, 1.6);
      }
    },
    false,
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export { mergeGeometries };
