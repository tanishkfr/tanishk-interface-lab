/**
 * Smooth hardware geometry. Extrusions with a couple of bevel segments show
 * facets in a mirror-like reflection, so slabs are built by hand: a rounded
 * rectangle outline swept through an exact quarter-circle edge profile, with
 * analytic normals. Reflections roll over the edge instead of stepping.
 */

import * as THREE from "three";

export interface SlabOptions {
  /** Segments around each corner of the outline. */
  cornerSegments?: number;
  /** Segments along each rounded edge. */
  edgeSegments?: number;
  /** Build the rear cap too. Screens and masks only need the front. */
  backCap?: boolean;
}

interface OutlinePoint {
  cx: number;
  cy: number;
  cos: number;
  sin: number;
}

function outline(width: number, height: number, radius: number, segments: number): OutlinePoint[] {
  const cx = width / 2 - radius;
  const cy = height / 2 - radius;
  const centres = [
    [cx, cy],
    [-cx, cy],
    [-cx, -cy],
    [cx, -cy],
  ];
  const points: OutlinePoint[] = [];
  centres.forEach(([x, y], corner) => {
    for (let i = 0; i <= segments; i++) {
      const angle = (corner * Math.PI) / 2 + (i / segments) * (Math.PI / 2);
      points.push({ cx: x, cy: y, cos: Math.cos(angle), sin: Math.sin(angle) });
    }
  });
  return points;
}

function clampRadius(width: number, height: number, radius: number): number {
  return Math.max(0.0005, Math.min(radius, width / 2 - 1e-4, height / 2 - 1e-4));
}

/**
 * A rounded slab centred on the origin, `depth` thick along z, with an outline
 * corner radius `radius` and an edge roundover `edge`.
 */
export function roundedSlab(
  width: number,
  height: number,
  depth: number,
  radius: number,
  edge: number,
  options: SlabOptions = {},
): THREE.BufferGeometry {
  const { cornerSegments = 18, edgeSegments = 6, backCap = true } = options;
  const R = clampRadius(width, height, radius);
  const e = Math.max(0.0004, Math.min(edge, depth / 2 - 1e-5, R * 0.92));
  const ring = outline(width, height, R, cornerSegments);
  const count = ring.length;

  interface Profile {
    inset: number;
    z: number;
    nxy: number;
    nz: number;
  }
  const profile: Profile[] = [];
  const front = depth / 2;
  if (backCap) {
    for (let k = edgeSegments; k >= 0; k--) {
      const t = (k / edgeSegments) * (Math.PI / 2);
      profile.push({
        inset: e * (1 - Math.cos(t)),
        z: -(front - e) - e * Math.sin(t),
        nxy: Math.cos(t),
        nz: -Math.sin(t),
      });
    }
  } else {
    profile.push({ inset: e, z: -front, nxy: 0, nz: -1 });
    profile.push({ inset: 0, z: -(front - e), nxy: 1, nz: 0 });
  }
  for (let k = 0; k <= edgeSegments; k++) {
    const t = (k / edgeSegments) * (Math.PI / 2);
    profile.push({
      inset: e * (1 - Math.cos(t)),
      z: front - e + e * Math.sin(t),
      nxy: Math.cos(t),
      nz: Math.sin(t),
    });
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushVertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(x / width + 0.5, y / height + 0.5);
  };

  for (const level of profile) {
    for (const point of ring) {
      const r = R - level.inset;
      pushVertex(
        point.cx + point.cos * r,
        point.cy + point.sin * r,
        level.z,
        point.cos * level.nxy,
        point.sin * level.nxy,
        level.nz,
      );
    }
  }
  for (let level = 0; level < profile.length - 1; level++) {
    for (let j = 0; j < count; j++) {
      const a = level * count + j;
      const b = level * count + ((j + 1) % count);
      const c = (level + 1) * count + j;
      const d = (level + 1) * count + ((j + 1) % count);
      indices.push(a, b, c, b, d, c);
    }
  }

  // Flat caps, triangulated from the inner outline.
  const contour = ring.map((point) => new THREE.Vector2(point.cx + point.cos * (R - e), point.cy + point.sin * (R - e)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  const addCap = (z: number, nz: number) => {
    const base = positions.length / 3;
    for (const point of contour) pushVertex(point.x, point.y, z, 0, 0, nz);
    for (const face of faces) {
      const [i, j, k] = face;
      const area =
        (contour[j].x - contour[i].x) * (contour[k].y - contour[i].y) -
        (contour[j].y - contour[i].y) * (contour[k].x - contour[i].x);
      const facing = area > 0 ? nz > 0 : nz < 0;
      if (facing) indices.push(base + i, base + j, base + k);
      else indices.push(base + i, base + k, base + j);
    }
  };
  addCap(front, 1);
  if (backCap) addCap(-front, -1);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function roundedRectPath(path: THREE.Path, width: number, height: number, radius: number, segments: number): void {
  const R = clampRadius(width, height, radius);
  const points = outline(width, height, R, segments).map(
    (point) => new THREE.Vector2(point.cx + point.cos * R, point.cy + point.sin * R),
  );
  path.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) path.lineTo(points[i].x, points[i].y);
  path.closePath();
}

/** A flat rounded rectangle facing +z, with UVs spanning 0..1. */
export function roundedPlane(width: number, height: number, radius: number, segments = 18): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  roundedRectPath(shape, width, height, radius, segments);
  const geometry = new THREE.ShapeGeometry(shape);
  normaliseUv(geometry, width, height);
  return geometry;
}

/**
 * A flat frame: an outer rounded rectangle with a rounded window cut out. Laid
 * over a plain picture plane it gives the picture rounded display corners.
 */
export function roundedFrame(
  outerWidth: number,
  outerHeight: number,
  outerRadius: number,
  innerWidth: number,
  innerHeight: number,
  innerRadius: number,
  segments = 18,
  innerOffsetY = 0,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  roundedRectPath(shape, outerWidth, outerHeight, outerRadius, segments);
  const hole = new THREE.Path();
  roundedRectPath(hole, innerWidth, innerHeight, innerRadius, segments);
  const inner = hole.getPoints().map((p) => new THREE.Vector2(p.x, p.y + innerOffsetY));
  const holePath = new THREE.Path(inner);
  shape.holes.push(holePath);
  const geometry = new THREE.ShapeGeometry(shape);
  normaliseUv(geometry, outerWidth, outerHeight);
  return geometry;
}

function normaliseUv(geometry: THREE.BufferGeometry, width: number, height: number): void {
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  }
  uv.needsUpdate = true;
}

/**
 * A lathe profile for lens barrels and port rings: revolved around z so it can
 * be dropped on a surface facing the camera.
 */
export function barrelGeometry(
  radius: number,
  height: number,
  bevel: number,
  segments = 48,
): THREE.BufferGeometry {
  const b = Math.min(bevel, radius * 0.4, height * 0.45);
  const points: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  points.push(new THREE.Vector2(radius - b, 0));
  const steps = 5;
  for (let i = 1; i <= steps; i++) {
    const t = (i / steps) * (Math.PI / 2);
    points.push(new THREE.Vector2(radius - b + Math.sin(t) * b, b - Math.cos(t) * b));
  }
  points.push(new THREE.Vector2(radius, height - b));
  for (let i = 1; i <= steps; i++) {
    const t = (i / steps) * (Math.PI / 2);
    points.push(new THREE.Vector2(radius - b + Math.cos(t) * b, height - b + Math.sin(t) * b));
  }
  points.push(new THREE.Vector2(0, height));
  const geometry = new THREE.LatheGeometry(points, segments);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

/** A flat plane with only its top corners rounded, for a window title bar. */
export function topRoundedPlane(width: number, height: number, radius: number, segments = 14): THREE.BufferGeometry {
  const r = Math.max(0.001, Math.min(radius, width / 2 - 1e-4, height - 1e-4));
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, -height / 2);
  shape.lineTo(width / 2, -height / 2);
  shape.lineTo(width / 2, height / 2 - r);
  for (let i = 1; i <= segments; i++) {
    const a = (i / segments) * (Math.PI / 2);
    shape.lineTo(width / 2 - r + Math.cos(a) * r, height / 2 - r + Math.sin(a) * r);
  }
  shape.lineTo(-width / 2 + r, height / 2);
  for (let i = 1; i <= segments; i++) {
    const a = Math.PI / 2 + (i / segments) * (Math.PI / 2);
    shape.lineTo(-width / 2 + r + Math.cos(a) * r, height / 2 - r + Math.sin(a) * r);
  }
  shape.lineTo(-width / 2, -height / 2);
  const geometry = new THREE.ShapeGeometry(shape);
  normaliseUv(geometry, width, height);
  return geometry;
}
