/** Plain geometry construction. No three.js here, so the builders are unit-testable. */

export type GeometryData = {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  /** Linear RGB, three vertices per colour. Optional. */
  colors?: Float32Array;
};

export type Vec3 = readonly [number, number, number];

export type ProfilePoint = { a: number; b: number };

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** A small triangle soup builder that orients every face with an outward hint. */
export class MeshBuilder {
  private readonly points: number[] = [];
  private readonly tris: number[] = [];

  addVertex(x: number, y: number, z: number): number {
    this.points.push(x, y, z);
    return this.points.length / 3 - 1;
  }

  addPoint(point: Vec3): number {
    return this.addVertex(point[0], point[1], point[2]);
  }

  addTriangle(a: number, b: number, c: number, hint: Vec3): void {
    const normal = this.faceNormal(a, b, c);
    if (normal[0] * hint[0] + normal[1] * hint[1] + normal[2] * hint[2] >= 0) {
      this.tris.push(a, b, c);
    } else {
      this.tris.push(a, c, b);
    }
  }

  addQuad(a: number, b: number, c: number, d: number, hint: Vec3): void {
    const normal = this.faceNormal(a, b, c);
    if (normal[0] * hint[0] + normal[1] * hint[1] + normal[2] * hint[2] >= 0) {
      this.tris.push(a, b, c, a, c, d);
    } else {
      this.tris.push(a, c, b, a, d, c);
    }
  }

  private faceNormal(a: number, b: number, c: number): [number, number, number] {
    const ax = this.points[a * 3];
    const ay = this.points[a * 3 + 1];
    const az = this.points[a * 3 + 2];
    const ux = this.points[b * 3] - ax;
    const uy = this.points[b * 3 + 1] - ay;
    const uz = this.points[b * 3 + 2] - az;
    const vx = this.points[c * 3] - ax;
    const vy = this.points[c * 3 + 1] - ay;
    const vz = this.points[c * 3 + 2] - az;
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  }

  build(colors?: Float32Array): GeometryData {
    const positions = new Float32Array(this.points);
    const normals = new Float32Array(positions.length);
    const indices = new Uint32Array(this.tris);

    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3;
      const b = indices[i + 1] * 3;
      const c = indices[i + 2] * 3;
      const ux = positions[b] - positions[a];
      const uy = positions[b + 1] - positions[a + 1];
      const uz = positions[b + 2] - positions[a + 2];
      const vx = positions[c] - positions[a];
      const vy = positions[c + 1] - positions[a + 1];
      const vz = positions[c + 2] - positions[a + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      for (const offset of [a, b, c]) {
        normals[offset] += nx;
        normals[offset + 1] += ny;
        normals[offset + 2] += nz;
      }
    }

    for (let i = 0; i < normals.length; i += 3) {
      const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
      if (length > 1e-8) {
        normals[i] /= length;
        normals[i + 1] /= length;
        normals[i + 2] /= length;
      } else {
        normals[i] = 0;
        normals[i + 1] = 1;
        normals[i + 2] = 0;
      }
    }

    const result: GeometryData = { positions, normals, indices };
    if (colors && colors.length === positions.length) result.colors = colors;
    return result;
  }
}

/** A rounded rectangle outline in a 2D plane, counter-clockwise. */
export function roundedRectProfile(
  halfA: number,
  halfB: number,
  radius: number,
  cornerSteps = 2,
): ProfilePoint[] {
  const a = Math.max(0.0005, halfA);
  const b = Math.max(0.0005, halfB);
  const r = clamp(radius, 0.0002, Math.min(a, b) * 0.98);
  const steps = Math.max(1, Math.floor(cornerSteps));

  if (r < 0.0015) {
    return [
      { a, b: -b },
      { a, b },
      { a: -a, b },
      { a: -a, b: -b },
    ];
  }

  const corners = [
    { ca: a - r, cb: b - r, start: 0 },
    { ca: -a + r, cb: b - r, start: Math.PI / 2 },
    { ca: -a + r, cb: -b + r, start: Math.PI },
    { ca: a - r, cb: -b + r, start: 3 * Math.PI / 2 },
  ];
  const points: ProfilePoint[] = [];
  for (const corner of corners) {
    for (let i = 0; i <= steps; i++) {
      const angle = corner.start + (i / steps) * (Math.PI / 2);
      points.push({
        a: corner.ca + Math.cos(angle) * r,
        b: corner.cb + Math.sin(angle) * r,
      });
    }
  }
  return points;
}

/**
 * Lofts closed rings into a prism. `centers` gives each ring's sweep axis; the
 * outward hint for a side quad is the quad midpoint minus the axis midpoint.
 * Caps are triangle fans over a centre vertex, oriented with the supplied normals.
 */
export function loftClosedRings(
  rings: Vec3[][],
  centers: Vec3[],
  capStartNormal: Vec3 | null,
  capEndNormal: Vec3 | null,
): GeometryData {
  if (rings.length < 2) return new MeshBuilder().build();
  const builder = new MeshBuilder();
  const ids = rings.map((ring) => ring.map((point) => builder.addPoint(point)));

  for (let r = 0; r < rings.length - 1; r++) {
    const ringA = rings[r];
    const ringB = rings[r + 1];
    const centerA = centers[r];
    const centerB = centers[r + 1];
    if (ringA.length !== ringB.length) continue;
    const axisX = (centerA[0] + centerB[0]) / 2;
    const axisY = (centerA[1] + centerB[1]) / 2;
    const axisZ = (centerA[2] + centerB[2]) / 2;
    for (let i = 0; i < ringA.length; i++) {
      const j = (i + 1) % ringA.length;
      const midX = (ringA[i][0] + ringB[j][0]) / 2;
      const midY = (ringA[i][1] + ringB[j][1]) / 2;
      const midZ = (ringA[i][2] + ringB[j][2]) / 2;
      const hint: Vec3 = [midX - axisX, midY - axisY, midZ - axisZ];
      builder.addQuad(ids[r][i], ids[r][j], ids[r + 1][j], ids[r + 1][i], hint);
    }
  }

  if (capStartNormal) {
    const ring = rings[0];
    const ringIds = ids[0];
    const center = builder.addPoint(centers[0]);
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      builder.addTriangle(center, ringIds[i], ringIds[j], capStartNormal);
    }
  }
  if (capEndNormal) {
    const last = rings.length - 1;
    const ring = rings[last];
    const ringIds = ids[last];
    const center = builder.addPoint(centers[last]);
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      builder.addTriangle(center, ringIds[i], ringIds[j], capEndNormal);
    }
  }

  return builder.build();
}

/** A bar with a chamfered base and top, standing on y = 0. */
export function buildBeveledBar(
  halfWidth: number,
  halfDepth: number,
  height: number,
  bevel = 0.03,
  cornerSteps = 2,
): GeometryData {
  const h = Math.max(0.02, height);
  const b = clamp(bevel, 0.001, Math.min(halfWidth, halfDepth, h) * 0.35);
  const innerW = Math.max(0.01, halfWidth - b);
  const innerD = Math.max(0.01, halfDepth - b);
  const radius = Math.min(b * 0.95, innerW * 0.8, innerD * 0.8);
  const outerRadius = Math.min(b * 0.95, halfWidth * 0.8, halfDepth * 0.8);
  const inset = roundedRectProfile(innerW, innerD, radius, cornerSteps);
  const full = roundedRectProfile(halfWidth, halfDepth, outerRadius, cornerSteps);

  const heights: { y: number; ring: ProfilePoint[] }[] = [
    { y: 0, ring: inset },
    { y: b, ring: full },
    { y: h - b, ring: full },
    { y: h, ring: inset },
  ];
  const rings = heights.map(({ y, ring }) =>
    ring.map((point): Vec3 => [point.a, y, point.b]),
  );
  const centers = heights.map(({ y }): Vec3 => [0, y, 0]);
  return loftClosedRings(rings, centers, [0, -1, 0], [0, 1, 0]);
}

/** A unit UV sphere, radius 1, with the pole rings closed. */
export function buildSphere(widthSegments = 20, heightSegments = 14): GeometryData {
  const w = Math.max(6, Math.floor(widthSegments));
  const h = Math.max(4, Math.floor(heightSegments));
  const builder = new MeshBuilder();
  const ringIds: number[][] = [];
  for (let iy = 1; iy < h; iy++) {
    const phi = (iy / h) * Math.PI;
    const y = Math.cos(phi);
    const r = Math.sin(phi);
    const ids: number[] = [];
    for (let ix = 0; ix <= w; ix++) {
      const theta = (ix / w) * Math.PI * 2;
      ids.push(builder.addVertex(r * Math.cos(theta), y, r * Math.sin(theta)));
    }
    ringIds.push(ids);
  }
  const north = builder.addVertex(0, 1, 0);
  const south = builder.addVertex(0, -1, 0);

  for (let ix = 0; ix < w; ix++) {
    const theta = ((ix + 0.5) / w) * Math.PI * 2;
    builder.addTriangle(north, ringIds[0][ix], ringIds[0][ix + 1], [
      Math.cos(theta) * 0.4,
      1,
      Math.sin(theta) * 0.4,
    ]);
  }
  for (let iy = 0; iy < ringIds.length - 1; iy++) {
    for (let ix = 0; ix < w; ix++) {
      const a = ringIds[iy][ix];
      const b = ringIds[iy][ix + 1];
      const c = ringIds[iy + 1][ix + 1];
      const d = ringIds[iy + 1][ix];
      const theta = ((ix + 0.5) / w) * Math.PI * 2;
      const phi = ((iy + 1) / h) * Math.PI;
      const hint: Vec3 = [
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta),
      ];
      builder.addQuad(a, b, c, d, hint);
    }
  }
  const last = ringIds[ringIds.length - 1];
  for (let ix = 0; ix < w; ix++) {
    const theta = ((ix + 0.5) / w) * Math.PI * 2;
    builder.addTriangle(south, last[ix + 1], last[ix], [
      Math.cos(theta) * 0.4,
      -1,
      Math.sin(theta) * 0.4,
    ]);
  }
  return builder.build();
}

/** Exposed for tests: every finite, every index inside range. */
export function geometryIsSane(data: GeometryData): boolean {
  if (data.positions.length === 0 || data.indices.length === 0) return false;
  if (data.positions.length % 3 !== 0) return false;
  if (data.normals.length !== data.positions.length) return false;
  const count = data.positions.length / 3;
  for (const index of data.indices) {
    if (index >= count) return false;
  }
  for (const value of data.positions) if (!Number.isFinite(value)) return false;
  for (const value of data.normals) if (!Number.isFinite(value)) return false;
  return true;
}
