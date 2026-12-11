/**
 * Form layouts and geometry for Data Sculpt. Everything here returns plain
 * typed arrays or scene descriptions, so node:test can inspect it without a
 * browser or a GPU.
 */

import type { Dataset } from "./parse.ts";
import { hexToLinearRgb } from "./data.ts";
import {
  loftClosedRings,
  roundedRectProfile,
  type GeometryData,
  type ProfilePoint,
  type Vec3,
} from "./geometry.ts";

export const SCULPT_WIDTH = 2.9;

const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;

const smoothstep = (t: number) => t * t * (3 - 2 * t);

/* ───────────────────────── Towers ───────────────────────── */

export type TowerUnit = {
  index: number;
  seriesIndex: number;
  valueIndex: number;
  label: string;
  value: number;
  norm: number;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
};

export type TowerLayout = {
  units: TowerUnit[];
  width: number;
  depth: number;
  top: number;
};

export function towerUnits(
  dataset: Dataset,
  values: number[][],
  relief: number,
): TowerLayout {
  const rows = dataset.labels.length;
  const seriesCount = dataset.series.length;
  const cell = SCULPT_WIDTH / Math.max(1, rows);
  const halfW = Math.min(0.24, cell * 0.36);
  const rowSpacing = Math.min(0.64, 1.7 / Math.max(1, seriesCount - 1 || 1));
  const halfD = Math.min(0.26, rowSpacing * 0.34);
  const units: TowerUnit[] = [];
  let top = 0;

  for (let s = 0; s < seriesCount; s++) {
    const z = (s - (seriesCount - 1) / 2) * rowSpacing;
    for (let i = 0; i < rows; i++) {
      const norm = values[s]?.[i] ?? 0;
      const height = 0.1 + norm * 1.5 * relief;
      top = Math.max(top, height);
      units.push({
        index: units.length,
        seriesIndex: s,
        valueIndex: i,
        label: dataset.labels[i] ?? `Row ${i + 1}`,
        value: dataset.series[s]?.values[i] ?? 0,
        norm,
        x: (i - (rows - 1) / 2) * cell,
        z,
        halfW,
        halfD,
        height,
      });
    }
  }

  return {
    units,
    width: SCULPT_WIDTH + cell,
    depth: rowSpacing * Math.max(0, seriesCount - 1) + halfD * 2,
    top,
  };
}

/* ───────────────────────── Terrain ───────────────────────── */

export type TerrainField = {
  nx: number;
  nz: number;
  count: number;
  seriesCount: number;
  width: number;
  depth: number;
  dx: number;
  dz: number;
  relief: number;
  xs: Float32Array;
  zs: Float32Array;
  centers: Float32Array;
  bumps: Float32Array;
  colA: Uint16Array;
  colB: Uint16Array;
  colT: Float32Array;
};

export function terrainField(
  count: number,
  seriesCount: number,
  relief: number,
): TerrainField {
  const safeCount = Math.max(1, count);
  const safeSeries = Math.max(1, seriesCount);
  const nx = clamp(Math.round(safeCount * 6), 36, 76);
  const nz = clamp(safeSeries * 8 + 6, 18, 34);
  const width = SCULPT_WIDTH;
  const depth = safeSeries === 1 ? 1.55 : 0.95 + 0.42 * safeSeries;
  const xs = new Float32Array(nx);
  const zs = new Float32Array(nz);
  const centers = new Float32Array(safeSeries);
  const bumps = new Float32Array(nz * safeSeries);

  for (let ix = 0; ix < nx; ix++) xs[ix] = (ix / (nx - 1) - 0.5) * width;
  for (let iz = 0; iz < nz; iz++) zs[iz] = (iz / (nz - 1) - 0.5) * depth;

  const spread = depth * 0.68;
  const spacing = safeSeries > 1 ? spread / (safeSeries - 1) : 0;
  const sigma = safeSeries > 1 ? spacing * 0.62 : depth * 0.62;
  for (let s = 0; s < safeSeries; s++) {
    centers[s] = safeSeries > 1 ? (s - (safeSeries - 1) / 2) * spacing : 0;
  }
  for (let iz = 0; iz < nz; iz++) {
    for (let s = 0; s < safeSeries; s++) {
      const d = (zs[iz] - centers[s]) / sigma;
      bumps[iz * safeSeries + s] = Math.exp(-d * d);
    }
  }

  const colA = new Uint16Array(nx);
  const colB = new Uint16Array(nx);
  const colT = new Float32Array(nx);
  for (let ix = 0; ix < nx; ix++) {
    const u = (ix / (nx - 1)) * (safeCount - 1);
    const a = Math.min(safeCount - 1, Math.floor(u));
    const b = Math.min(safeCount - 1, a + 1);
    colA[ix] = a;
    colB[ix] = b;
    colT[ix] = smoothstep(clamp(u - a, 0, 1));
  }

  return {
    nx,
    nz,
    count: safeCount,
    seriesCount: safeSeries,
    width,
    depth,
    dx: width / Math.max(1, nx - 1),
    dz: depth / Math.max(1, nz - 1),
    relief,
    xs,
    zs,
    centers,
    bumps,
    colA,
    colB,
    colT,
  };
}

/** Writes nx*nz world heights. The tallest ridge is about 1.4 * relief. */
export function terrainHeights(
  field: TerrainField,
  values: number[][],
  out?: Float32Array,
): Float32Array {
  const heights = out ?? new Float32Array(field.nx * field.nz);
  const scale = 1.4 * field.relief;
  heights.fill(0);
  for (let s = 0; s < field.seriesCount; s++) {
    const series = values[s];
    if (!series) continue;
    for (let iz = 0; iz < field.nz; iz++) {
      const bump = field.bumps[iz * field.seriesCount + s];
      const profile = 0.3 + 0.7 * bump;
      const row = iz * field.nx;
      for (let ix = 0; ix < field.nx; ix++) {
        const a = field.colA[ix];
        const b = field.colB[ix];
        const t = field.colT[ix];
        const value = (series[a] ?? 0) * (1 - t) + (series[b] ?? 0) * t;
        const h = 0.05 + value * profile * scale;
        if (h > heights[row + ix]) heights[row + ix] = h;
      }
    }
  }
  return heights;
}

export type TerrainMesh = {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  colors: Float32Array;
  topCount: number;
  skirtStart: number;
  edgeCount: number;
  /** Grid index for the two top vertices of every skirt quad. */
  skirtGrid: Uint32Array;
  perimeter: Uint32Array;
};

/**
 * Allocates the complete terrain solid: top surface, flat bottom, and a side
 * skirt. Positions and normals are updated in place by writeTerrainMesh.
 */
export function createTerrainMesh(
  field: TerrainField,
  seriesColors: readonly string[],
): TerrainMesh {
  const { nx, nz } = field;
  const N = nx * nz;

  const perimeter: number[] = [];
  for (let ix = 0; ix < nx; ix++) perimeter.push(ix);
  for (let iz = 1; iz < nz; iz++) perimeter.push(iz * nx + nx - 1);
  for (let ix = nx - 2; ix >= 0; ix--) perimeter.push((nz - 1) * nx + ix);
  for (let iz = nz - 2; iz >= 1; iz--) perimeter.push(iz * nx);
  const edges = perimeter.length;
  const skirtStart = N * 2;
  const total = skirtStart + edges * 4;

  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const skirtGrid = new Uint32Array(edges * 2);

  const rgb = seriesColors.map((hex) => hexToLinearRgb(hex));
  const rowColors = new Float32Array(nz * 3);
  for (let iz = 0; iz < nz; iz++) {
    let r = 0;
    let g = 0;
    let b = 0;
    let weight = 0;
    for (let s = 0; s < field.seriesCount; s++) {
      const w = field.bumps[iz * field.seriesCount + s] ** 2 + 1e-4;
      const color = rgb[s % rgb.length] ?? [0.72, 0.5, 0.34];
      r += color[0] * w;
      g += color[1] * w;
      b += color[2] * w;
      weight += w;
    }
    if (weight > 0) {
      rowColors[iz * 3] = r / weight;
      rowColors[iz * 3 + 1] = g / weight;
      rowColors[iz * 3 + 2] = b / weight;
    }
  }

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const i = iz * nx + ix;
      positions[i * 3] = field.xs[ix];
      positions[i * 3 + 1] = 0.05;
      positions[i * 3 + 2] = field.zs[iz];
      normals[i * 3 + 1] = 1;
      colors[i * 3] = rowColors[iz * 3];
      colors[i * 3 + 1] = rowColors[iz * 3 + 1];
      colors[i * 3 + 2] = rowColors[iz * 3 + 2];

      const bottom = N + i;
      positions[bottom * 3] = field.xs[ix];
      positions[bottom * 3 + 1] = 0;
      positions[bottom * 3 + 2] = field.zs[iz];
      normals[bottom * 3 + 1] = -1;
      colors[bottom * 3] = rowColors[iz * 3] * 0.34;
      colors[bottom * 3 + 1] = rowColors[iz * 3 + 1] * 0.34;
      colors[bottom * 3 + 2] = rowColors[iz * 3 + 2] * 0.34;
    }
  }

  for (let e = 0; e < edges; e++) {
    const p = perimeter[e];
    const q = perimeter[(e + 1) % edges];
    skirtGrid[e * 2] = p;
    skirtGrid[e * 2 + 1] = q;
    const base = skirtStart + e * 4;
    const px = field.xs[p % nx];
    const pz = field.zs[Math.floor(p / nx)];
    const qx = field.xs[q % nx];
    const qz = field.zs[Math.floor(q / nx)];
    const midX = (px + qx) / 2;
    const midZ = (pz + qz) / 2;
    const length = Math.hypot(midX, midZ) || 1;
    const outX = midX / length;
    const outZ = midZ / length;

    for (let v = 0; v < 4; v++) {
      const index = base + v;
      const isTop = v < 2;
      positions[index * 3] = v === 1 || v === 2 ? qx : px;
      positions[index * 3 + 1] = isTop ? 0.05 : 0;
      positions[index * 3 + 2] = v === 1 || v === 2 ? qz : pz;
      normals[index * 3] = outX;
      normals[index * 3 + 1] = 0;
      normals[index * 3 + 2] = outZ;
      const source = v === 0 || v === 3 ? p : q;
      const iz = Math.floor(source / nx);
      colors[index * 3] = rowColors[iz * 3] * (isTop ? 0.78 : 0.42);
      colors[index * 3 + 1] = rowColors[iz * 3 + 1] * (isTop ? 0.78 : 0.42);
      colors[index * 3 + 2] = rowColors[iz * 3 + 2] * (isTop ? 0.78 : 0.42);
    }
  }

  const topTriangles = (nx - 1) * (nz - 1) * 2;
  const skirtTriangles = edges * 2;
  const indices = new Uint32Array((topTriangles * 2 + skirtTriangles) * 3);
  let cursor = 0;
  const addTri = (a: number, b: number, c: number) => {
    indices[cursor++] = a;
    indices[cursor++] = b;
    indices[cursor++] = c;
  };

  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      addTri(a, c, b);
      addTri(b, c, d);
      addTri(N + a, N + b, N + c);
      addTri(N + b, N + d, N + c);
    }
  }

  for (let e = 0; e < edges; e++) {
    const base = skirtStart + e * 4;
    const p = perimeter[e];
    const q = perimeter[(e + 1) % edges];
    const px = field.xs[p % nx];
    const pz = field.zs[Math.floor(p / nx)];
    const qx = field.xs[q % nx];
    const qz = field.zs[Math.floor(q / nx)];
    const hint: Vec3 = [(px + qx) / 2, 0, (pz + qz) / 2];
    const v0 = base;
    const v1 = base + 1;
    const v2 = base + 2;
    const v3 = base + 3;
    const ux = positions[v1 * 3] - positions[v0 * 3];
    const uy = positions[v1 * 3 + 1] - positions[v0 * 3 + 1];
    const uz = positions[v1 * 3 + 2] - positions[v0 * 3 + 2];
    const wx = positions[v2 * 3] - positions[v0 * 3];
    const wy = positions[v2 * 3 + 1] - positions[v0 * 3 + 1];
    const wz = positions[v2 * 3 + 2] - positions[v0 * 3 + 2];
    const nxv = uy * wz - uz * wy;
    const nyv = uz * wx - ux * wz;
    const nzv = ux * wy - uy * wx;
    if (nxv * hint[0] + nyv * hint[1] + nzv * hint[2] >= 0) {
      addTri(v0, v1, v2);
      addTri(v0, v2, v3);
    } else {
      addTri(v0, v2, v1);
      addTri(v0, v3, v2);
    }
  }

  return {
    positions,
    normals,
    indices,
    colors,
    topCount: N,
    skirtStart,
    edgeCount: edges,
    skirtGrid,
    perimeter: Uint32Array.from(perimeter),
  };
}

/** Updates top heights and normals, and the skirt's top edge, in place. */
export function writeTerrainMesh(
  field: TerrainField,
  heights: Float32Array,
  mesh: TerrainMesh,
): void {
  const { nx, nz } = field;
  const positions = mesh.positions;
  const normals = mesh.normals;

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const i = iz * nx + ix;
      const h = heights[i];
      positions[i * 3 + 1] = h;
      const left = ix > 0 ? heights[i - 1] : h;
      const right = ix < nx - 1 ? heights[i + 1] : h;
      const down = iz > 0 ? heights[i - nx] : h;
      const up = iz < nz - 1 ? heights[i + nx] : h;
      const spanX = (ix > 0 && ix < nx - 1 ? 2 : 1) * field.dx;
      const spanZ = (iz > 0 && iz < nz - 1 ? 2 : 1) * field.dz;
      const dx = (right - left) / spanX;
      const dz = (up - down) / spanZ;
      const length = Math.hypot(dx, 1, dz);
      normals[i * 3] = -dx / length;
      normals[i * 3 + 1] = 1 / length;
      normals[i * 3 + 2] = -dz / length;
    }
  }

  for (let e = 0; e < mesh.edgeCount; e++) {
    const p = mesh.skirtGrid[e * 2];
    const q = mesh.skirtGrid[e * 2 + 1];
    const base = mesh.skirtStart + e * 4;
    positions[base * 3 + 1] = heights[p];
    positions[(base + 1) * 3 + 1] = heights[q];
  }
}

export function terrainData(mesh: TerrainMesh): GeometryData {
  return {
    positions: mesh.positions,
    normals: mesh.normals,
    indices: mesh.indices,
    colors: mesh.colors,
  };
}

/* ───────────────────────── Ribbon ───────────────────────── */

export const RIBBON_SAMPLES = 6;

export type RibbonLayout = {
  count: number;
  seriesCount: number;
  samples: number;
  knotX: Float32Array;
  sampleX: Float32Array;
  sampleSegment: Uint16Array;
  sampleT: Float32Array;
  zs: Float32Array;
  halfWidth: number;
  halfThickness: number;
  width: number;
  depth: number;
};

export function ribbonLayout(count: number, seriesCount: number): RibbonLayout {
  const safeCount = Math.max(1, count);
  const safeSeries = Math.max(1, seriesCount);
  const samples = safeCount > 1 ? (safeCount - 1) * RIBBON_SAMPLES + 1 : 1;
  const knotX = new Float32Array(safeCount);
  const sampleX = new Float32Array(samples);
  const sampleSegment = new Uint16Array(samples);
  const sampleT = new Float32Array(samples);
  const width = SCULPT_WIDTH;

  for (let i = 0; i < safeCount; i++) {
    knotX[i] = safeCount > 1 ? (i / (safeCount - 1) - 0.5) * width : 0;
  }
  for (let k = 0; k < samples; k++) {
    const segment = Math.min(Math.max(0, safeCount - 2), Math.floor(k / RIBBON_SAMPLES));
    const t = safeCount > 1 ? (k - segment * RIBBON_SAMPLES) / RIBBON_SAMPLES : 0;
    sampleSegment[k] = segment;
    sampleT[k] = t;
    const a = knotX[segment] ?? 0;
    const b = knotX[Math.min(safeCount - 1, segment + 1)] ?? 0;
    sampleX[k] = a + (b - a) * t;
  }

  const spacing = 0.44;
  const zs = new Float32Array(safeSeries);
  for (let s = 0; s < safeSeries; s++) {
    zs[s] = (s - (safeSeries - 1) / 2) * spacing;
  }

  return {
    count: safeCount,
    seriesCount: safeSeries,
    samples,
    knotX,
    sampleX,
    sampleSegment,
    sampleT,
    zs,
    halfWidth: 0.185,
    halfThickness: 0.055,
    width,
    depth: spacing * Math.max(0, safeSeries - 1) + 0.37,
  };
}

function catmullRom(y0: number, y1: number, y2: number, y3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * y1 +
      (-y0 + y2) * t +
      (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 +
      (-y0 + 3 * y1 - 3 * y2 + y3) * t3)
  );
}

/** World height of a ribbon sample, smoothed through the knots. */
export function ribbonHeight(
  layout: RibbonLayout,
  values: number[],
  sample: number,
  relief: number,
): number {
  const segment = layout.sampleSegment[sample];
  const t = layout.sampleT[sample];
  const n = layout.count;
  const i1 = Math.min(n - 1, segment);
  const i2 = Math.min(n - 1, segment + 1);
  const i0 = Math.max(0, i1 - 1);
  const i3 = Math.min(n - 1, i2 + 1);
  const y = catmullRom(
    values[i0] ?? 0,
    values[i1] ?? 0,
    values[i2] ?? 0,
    values[i3] ?? 0,
    t,
  );
  return 0.1 + Math.max(0, y) * 1.33 * relief;
}

export type RibbonPlan = {
  layout: RibbonLayout;
  seriesIndex: number;
  z: number;
  profile: ProfilePoint[];
  profileNormals: ProfilePoint[];
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  halfWidth: number;
  halfThickness: number;
};

function ribbonRings(
  layout: RibbonLayout,
  values: number[],
  relief: number,
  z: number,
  profile: ProfilePoint[],
): { rings: Vec3[][]; centers: Vec3[]; startNormal: Vec3; endNormal: Vec3 } {
  const rings: Vec3[][] = [];
  const centers: Vec3[] = [];
  for (let k = 0; k < layout.samples; k++) {
    const x = layout.sampleX[k];
    const y = ribbonHeight(layout, values, k, relief);
    const prev = ribbonHeight(layout, values, Math.max(0, k - 1), relief);
    const next = ribbonHeight(layout, values, Math.min(layout.samples - 1, k + 1), relief);
    const prevX = layout.sampleX[Math.max(0, k - 1)];
    const nextX = layout.sampleX[Math.min(layout.samples - 1, k + 1)];
    let tx = nextX - prevX;
    let ty = next - prev;
    const length = Math.hypot(tx, ty) || 1;
    tx /= length;
    ty /= length;
    const upX = -ty;
    const upY = tx;
    centers.push([x, y, z]);
    rings.push(
      profile.map((point): Vec3 => [
        x + upX * point.b,
        y + upY * point.b,
        z + point.a,
      ]),
    );
  }

  const edge = (a: number, b: number): Vec3 => {
    const dx = layout.sampleX[b] - layout.sampleX[a];
    const dy = ribbonHeight(layout, values, b, relief) - ribbonHeight(layout, values, a, relief);
    const length = Math.hypot(dx, dy) || 1;
    return [dx / length, dy / length, 0];
  };
  const startNormal: Vec3 =
    layout.samples > 1 ? negate(edge(0, 1)) : [0, 0, 1];
  const endNormal: Vec3 =
    layout.samples > 1 ? edge(layout.samples - 2, layout.samples - 1) : [0, 0, 1];
  return { rings, centers, startNormal, endNormal };
}

function negate(v: Vec3): Vec3 {
  return [-v[0], -v[1], -v[2]];
}

/**
 * Builds the fixed topology of one ribbon and fills in its first geometry.
 * Later updates rewrite positions and normals in place.
 */
export function createRibbonPlan(
  layout: RibbonLayout,
  seriesIndex: number,
  values: number[],
  relief: number,
): RibbonPlan {
  const halfWidth = layout.halfWidth;
  const halfThickness = layout.halfThickness;
  const profile = roundedRectProfile(halfWidth, halfThickness, halfThickness * 0.95, 2);
  const profileNormals = profile.map((point) => {
    const na = point.a / (halfWidth * halfWidth + 1e-6);
    const nb = point.b / (halfThickness * halfThickness + 1e-6);
    const length = Math.hypot(na, nb) || 1;
    return { a: na / length, b: nb / length };
  });
  const z = layout.zs[seriesIndex] ?? 0;
  const { rings, centers, startNormal, endNormal } = ribbonRings(
    layout,
    values,
    relief,
    z,
    profile,
  );
  const built = loftClosedRings(
    rings,
    centers,
    startNormal,
    endNormal,
  );
  const plan: RibbonPlan = {
    layout,
    seriesIndex,
    z,
    profile,
    profileNormals,
    positions: built.positions,
    normals: built.normals,
    indices: built.indices,
    halfWidth,
    halfThickness,
  };
  writeRibbonPlan(plan, values, relief);
  return plan;
}

export function writeRibbonPlan(plan: RibbonPlan, values: number[], relief: number): void {
  const { layout, profile, profileNormals, positions, normals } = plan;
  const P = profile.length;
  for (let k = 0; k < layout.samples; k++) {
    const x = layout.sampleX[k];
    const y = ribbonHeight(layout, values, k, relief);
    const prev = ribbonHeight(layout, values, Math.max(0, k - 1), relief);
    const next = ribbonHeight(layout, values, Math.min(layout.samples - 1, k + 1), relief);
    const prevX = layout.sampleX[Math.max(0, k - 1)];
    const nextX = layout.sampleX[Math.min(layout.samples - 1, k + 1)];
    let tx = nextX - prevX;
    let ty = next - prev;
    const length = Math.hypot(tx, ty) || 1;
    tx /= length;
    ty /= length;
    const upX = -ty;
    const upY = tx;
    for (let p = 0; p < P; p++) {
      const point = profile[p];
      const normal = profileNormals[p];
      const index = k * P + p;
      positions[index * 3] = x + upX * point.b;
      positions[index * 3 + 1] = y + upY * point.b;
      positions[index * 3 + 2] = plan.z + point.a;
      normals[index * 3] = upX * normal.b;
      normals[index * 3 + 1] = upY * normal.b;
      normals[index * 3 + 2] = normal.a;
    }
  }
  const capStart = layout.samples * P;
  const capEnd = capStart + 1;
  positions[capStart * 3] = layout.sampleX[0];
  positions[capStart * 3 + 1] = ribbonHeight(layout, values, 0, relief);
  positions[capStart * 3 + 2] = plan.z;
  positions[capEnd * 3] = layout.sampleX[layout.samples - 1];
  positions[capEnd * 3 + 1] = ribbonHeight(layout, values, layout.samples - 1, relief);
  positions[capEnd * 3 + 2] = plan.z;

  const last = layout.samples - 1;
  const dx = layout.sampleX[last] - layout.sampleX[last - 1];
  const dy =
    ribbonHeight(layout, values, last, relief) -
    ribbonHeight(layout, values, last - 1, relief);
  const len = Math.hypot(dx, dy) || 1;
  normals[capStart * 3] = -dx / len;
  normals[capStart * 3 + 1] = -dy / len;
  normals[capStart * 3 + 2] = 0;
  normals[capEnd * 3] = dx / len;
  normals[capEnd * 3 + 1] = dy / len;
  normals[capEnd * 3 + 2] = 0;
}

export function ribbonData(plan: RibbonPlan): GeometryData {
  return { positions: plan.positions, normals: plan.normals, indices: plan.indices };
}

/* ───────────────────────── Rings ───────────────────────── */

export type RingUnit = {
  index: number;
  seriesIndex: number;
  valueIndex: number;
  label: string;
  value: number;
  norm: number;
  innerRadius: number;
  outerRadius: number;
  angleStart: number;
  angleEnd: number;
  height: number;
};

export type RingLayout = {
  units: RingUnit[];
  maxRadius: number;
  top: number;
  width: number;
  depth: number;
};

export function ringUnits(
  dataset: Dataset,
  values: number[][],
  relief: number,
): RingLayout {
  const rows = dataset.labels.length;
  const seriesCount = dataset.series.length;
  const step = (Math.PI * 2) / Math.max(1, rows);
  const gap = step * 0.16;
  const baseRadius = 0.82;
  const ringGap = 0.44;
  const halfThickness = Math.min(0.14, ringGap * 0.3);
  const units: RingUnit[] = [];
  let top = 0;
  let maxRadius = 0;

  for (let s = 0; s < seriesCount; s++) {
    const radius = baseRadius + s * ringGap;
    maxRadius = Math.max(maxRadius, radius + halfThickness);
    for (let i = 0; i < rows; i++) {
      const norm = values[s]?.[i] ?? 0;
      const height = 0.1 + norm * 1.15 * relief;
      top = Math.max(top, height);
      units.push({
        index: units.length,
        seriesIndex: s,
        valueIndex: i,
        label: dataset.labels[i] ?? `Row ${i + 1}`,
        value: dataset.series[s]?.values[i] ?? 0,
        norm,
        innerRadius: radius - halfThickness,
        outerRadius: radius + halfThickness,
        angleStart: i * step + gap / 2,
        angleEnd: (i + 1) * step - gap / 2,
        height,
      });
    }
  }

  return {
    units,
    maxRadius,
    top,
    width: maxRadius * 2,
    depth: maxRadius * 2,
  };
}

/** One annular sector bar, standing on y = 0. */
export function arcBarGeometry(
  innerRadius: number,
  outerRadius: number,
  height: number,
  angleStart: number,
  angleEnd: number,
): GeometryData {
  const h = Math.max(0.02, height);
  const radialHalf = Math.max(0.01, (outerRadius - innerRadius) / 2);
  const radius = (innerRadius + outerRadius) / 2;
  const bevel = Math.min(radialHalf * 0.45, h * 0.3, 0.025);
  const profile = roundedRectProfile(radialHalf, h / 2 - 0.0005, bevel, 2);
  const span = Math.max(0.01, angleEnd - angleStart);
  const steps = Math.max(3, Math.ceil(span / (Math.PI / 30)));
  const rings: Vec3[][] = [];
  const centers: Vec3[] = [];
  for (let k = 0; k <= steps; k++) {
    const angle = angleStart + (span * k) / steps;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    centers.push([cos * radius, h / 2, sin * radius]);
    rings.push(
      profile.map((point): Vec3 => [
        cos * (radius + point.a),
        h / 2 + point.b,
        sin * (radius + point.a),
      ]),
    );
  }
  const tangentStart: Vec3 = [Math.sin(angleStart), 0, -Math.cos(angleStart)];
  const tangentEnd: Vec3 = [-Math.sin(angleEnd), 0, Math.cos(angleEnd)];
  return loftClosedRings(rings, centers, tangentStart, tangentEnd);
}

/* ───────────────────────── Orbit ───────────────────────── */

export type OrbitUnit = {
  index: number;
  seriesIndex: number;
  valueIndex: number;
  label: string;
  value: number;
  norm: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  delay: number;
};

export type OrbitLayout = {
  units: OrbitUnit[];
  width: number;
  depth: number;
  top: number;
};

export function orbitUnits(
  dataset: Dataset,
  values: number[][],
  relief: number,
): OrbitLayout {
  const rows = dataset.labels.length;
  const seriesCount = dataset.series.length;
  const total = rows * seriesCount;
  const units: OrbitUnit[] = [];
  let maxXZ = 0;
  let top = 0;
  let k = 0;

  for (let i = 0; i < rows; i++) {
    for (let s = 0; s < seriesCount; s++) {
      const t = total > 1 ? k / (total - 1) : 0;
      const angle = 0.35 + k * 0.52;
      const radius = 0.3 + k * 0.052;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const norm = values[s]?.[i] ?? 0;
      const sphereRadius = 0.05 + norm ** 0.85 * 0.17;
      const y = 0.1 + t * 0.8 * relief;
      maxXZ = Math.max(maxXZ, Math.hypot(x, z) + sphereRadius);
      top = Math.max(top, y + sphereRadius);
      units.push({
        index: k,
        seriesIndex: s,
        valueIndex: i,
        label: dataset.labels[i] ?? `Row ${i + 1}`,
        value: dataset.series[s]?.values[i] ?? 0,
        norm,
        x,
        y,
        z,
        radius: sphereRadius,
        delay: k * 0.018,
      });
      k++;
    }
  }

  return {
    units,
    width: maxXZ * 2,
    depth: maxXZ * 2,
    top,
  };
}
