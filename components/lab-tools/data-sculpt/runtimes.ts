/**
 * Form runtimes for Data Sculpt: each returns a three.js group, its pick
 * targets, springy entrance state, and a hit test for the tooltip. Geometry is
 * rebuilt on data change, then animated in place.
 */

import * as THREE from "three";
import type { Dataset } from "./parse.ts";
import type { SculptForm, SculptMaterial } from "./types.ts";
import { CONTOUR_EDGE } from "./types.ts";
import {
  addContourEdges,
  addWireOverlay,
  makeEdgeMaterial,
  makeSeriesMaterial,
  makeTerrainMaterial,
  makeWireLineMaterial,
  makeWireMeshMaterial,
  toGeometry,
} from "./convert.ts";
import { buildBeveledBar, buildSphere } from "./geometry.ts";
import {
  arcBarGeometry,
  createRibbonPlan,
  createTerrainMesh,
  orbitUnits,
  ribbonData,
  ribbonLayout,
  ringUnits,
  terrainData,
  terrainField,
  terrainHeights,
  towerUnits,
  writeRibbonPlan,
  writeTerrainMesh,
} from "./forms.ts";
import { settleSpring, springAt, stepSpring, type Spring } from "./spring.ts";

export type RuntimeHit = {
  key: string;
  label: string;
  value: number;
  seriesName: string;
  seriesIndex: number;
  valueIndex: number;
};

export type RuntimeSnapshot = {
  form: SculptForm;
  values: number[][];
  heights?: number[][];
  radii?: number[][];
};

export type RuntimeInput = {
  form: SculptForm;
  dataset: Dataset;
  values: number[][];
  relief: number;
  material: SculptMaterial;
  colors: string[];
  previous: RuntimeSnapshot | null;
  reducedMotion: boolean;
};

export type FormRuntime = {
  group: THREE.Group;
  pick: THREE.Object3D[];
  width: number;
  depth: number;
  top: number;
  snapshot: RuntimeSnapshot;
  update(dt: number, elapsed: number): void;
  hitAt(object: THREE.Object3D, worldPoint: THREE.Vector3): RuntimeHit | null;
  dispose(): void;
};

const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;

function emptySeries(values: number[][]): number[][] {
  return values.map((series) => new Array<number>(series.length).fill(0));
}

function makeSeriesMaterials(
  kind: SculptMaterial,
  colors: string[],
  materials: Set<THREE.Material>,
): THREE.Material[] {
  if (kind === "contour") {
    const shared = makeSeriesMaterial("contour", colors[0] ?? "#25221e");
    materials.add(shared);
    return colors.map(() => shared);
  }
  return colors.map((color) => {
    const material = makeSeriesMaterial(kind, color);
    materials.add(material);
    return material;
  });
}

function hitFor(
  dataset: Dataset,
  seriesIndex: number,
  valueIndex: number,
): RuntimeHit {
  return {
    key: `${seriesIndex}:${valueIndex}`,
    label: dataset.labels[valueIndex] ?? `Row ${valueIndex + 1}`,
    value: dataset.series[seriesIndex]?.values[valueIndex] ?? 0,
    seriesName: dataset.series[seriesIndex]?.name ?? "Series",
    seriesIndex,
    valueIndex,
  };
}

function previousHeights(
  previous: RuntimeSnapshot | null,
  form: SculptForm,
  seriesIndex: number,
  valueIndex: number,
): number | undefined {
  if (previous?.form !== form) return undefined;
  return previous.heights?.[seriesIndex]?.[valueIndex];
}

function previousRadius(
  previous: RuntimeSnapshot | null,
  seriesIndex: number,
  valueIndex: number,
): number | undefined {
  if (previous?.form !== "orbit") return undefined;
  return previous.radii?.[seriesIndex]?.[valueIndex];
}

/* ───────────────────────── Towers ───────────────────────── */

function createTowers(input: RuntimeInput): FormRuntime {
  const layout = towerUnits(input.dataset, input.values, input.relief);
  const group = new THREE.Group();
  group.name = "Data Sculpt · Towers";
  const materials = new Set<THREE.Material>();
  const seriesMaterials = makeSeriesMaterials(input.material, input.colors, materials);
  const edgeMaterial = input.material === "contour" ? makeEdgeMaterial() : null;
  if (edgeMaterial) materials.add(edgeMaterial);
  const wireLines =
    input.material === "wire"
      ? input.colors.map((color) => {
          const line = makeWireLineMaterial(color);
          materials.add(line);
          return line;
        })
      : [];
  const geometries: THREE.BufferGeometry[] = [];
  const bars: { mesh: THREE.Mesh; spring: Spring; delay: number }[] = [];
  const stagger = input.previous ? 0.014 : 0.045;

  for (const unit of layout.units) {
    const geometry = buildBeveledBar(
      unit.halfW,
      unit.halfD,
      unit.height,
      Math.min(0.03, unit.height * 0.22),
      2,
    );
    const mesh = new THREE.Mesh(toGeometry(geometry), seriesMaterials[unit.seriesIndex]);
    mesh.position.set(unit.x, 0, unit.z);
    mesh.name = `${input.dataset.series[unit.seriesIndex]?.name ?? "Series"} ${unit.label}`;
    mesh.userData.unit = unit.index;
    group.add(mesh);
    geometries.push(mesh.geometry);
    const lineMaterial = edgeMaterial ?? wireLines[unit.seriesIndex];
    if (lineMaterial) {
      const edges = addContourEdges(mesh, lineMaterial, edgeMaterial ? 40 : 30);
      geometries.push(edges);
    }
    const old = previousHeights(input.previous, "towers", unit.seriesIndex, unit.valueIndex);
    let from = 0.02;
    if (old !== undefined && unit.height > 0.001) from = clamp(old / unit.height, 0.02, 1.8);
    if (input.reducedMotion) from = 1;
    const spring = springAt(from);
    mesh.scale.y = from;
    bars.push({
      mesh,
      spring,
      delay: Math.min(0.55, unit.valueIndex * stagger + unit.seriesIndex * 0.03),
    });
  }

  const heights = emptySeries(input.values);
  for (const unit of layout.units) heights[unit.seriesIndex][unit.valueIndex] = unit.height;

  const snapshot: RuntimeSnapshot = {
    form: "towers",
    values: input.values.map((series) => series.slice()),
    heights,
  };

  return {
    group,
    pick: bars.map((bar) => bar.mesh),
    width: layout.width,
    depth: layout.depth,
    top: layout.top,
    snapshot,
    update(dt, elapsed) {
      for (const bar of bars) {
        if (input.reducedMotion) settleSpring(bar.spring, 1);
        else if (elapsed >= bar.delay) stepSpring(bar.spring, 1, dt);
        bar.mesh.scale.y = Math.max(0.001, bar.spring.value);
      }
    },
    hitAt(object) {
      const index = object.userData.unit as number | undefined;
      const unit = index === undefined ? undefined : layout.units[index];
      if (!unit) return null;
      return hitFor(input.dataset, unit.seriesIndex, unit.valueIndex);
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

/* ───────────────────────── Rings ───────────────────────── */

function createRings(input: RuntimeInput): FormRuntime {
  const layout = ringUnits(input.dataset, input.values, input.relief);
  const group = new THREE.Group();
  group.name = "Data Sculpt · Rings";
  const materials = new Set<THREE.Material>();
  const seriesMaterials = makeSeriesMaterials(input.material, input.colors, materials);
  const edgeMaterial = input.material === "contour" ? makeEdgeMaterial() : null;
  if (edgeMaterial) materials.add(edgeMaterial);
  const wireLines =
    input.material === "wire"
      ? input.colors.map((color) => {
          const line = makeWireLineMaterial(color);
          materials.add(line);
          return line;
        })
      : [];
  const geometries: THREE.BufferGeometry[] = [];
  const bars: { mesh: THREE.Mesh; spring: Spring; delay: number }[] = [];

  for (const unit of layout.units) {
    const geometry = arcBarGeometry(
      unit.innerRadius,
      unit.outerRadius,
      unit.height,
      unit.angleStart,
      unit.angleEnd,
    );
    const mesh = new THREE.Mesh(toGeometry(geometry), seriesMaterials[unit.seriesIndex]);
    mesh.name = `${input.dataset.series[unit.seriesIndex]?.name ?? "Series"} ${unit.label}`;
    mesh.userData.unit = unit.index;
    group.add(mesh);
    geometries.push(mesh.geometry);
    const lineMaterial = edgeMaterial ?? wireLines[unit.seriesIndex];
    if (lineMaterial) {
      const edges = addContourEdges(mesh, lineMaterial, edgeMaterial ? 40 : 30);
      geometries.push(edges);
    }
    const old = previousHeights(input.previous, "rings", unit.seriesIndex, unit.valueIndex);
    let from = 0.02;
    if (old !== undefined && unit.height > 0.001) from = clamp(old / unit.height, 0.02, 1.8);
    if (input.reducedMotion) from = 1;
    const spring = springAt(from);
    mesh.scale.y = from;
    bars.push({
      mesh,
      spring,
      delay: Math.min(0.6, unit.valueIndex * (input.previous ? 0.016 : 0.04)),
    });
  }

  const heights = emptySeries(input.values);
  for (const unit of layout.units) heights[unit.seriesIndex][unit.valueIndex] = unit.height;

  return {
    group,
    pick: bars.map((bar) => bar.mesh),
    width: layout.width,
    depth: layout.depth,
    top: layout.top,
    snapshot: {
      form: "rings",
      values: input.values.map((series) => series.slice()),
      heights,
    },
    update(dt, elapsed) {
      for (const bar of bars) {
        if (input.reducedMotion) settleSpring(bar.spring, 1);
        else if (elapsed >= bar.delay) stepSpring(bar.spring, 1, dt);
        bar.mesh.scale.y = Math.max(0.001, bar.spring.value);
      }
    },
    hitAt(object) {
      const index = object.userData.unit as number | undefined;
      const unit = index === undefined ? undefined : layout.units[index];
      if (!unit) return null;
      return hitFor(input.dataset, unit.seriesIndex, unit.valueIndex);
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

/* ───────────────────────── Terrain ───────────────────────── */

function createTerrain(input: RuntimeInput): FormRuntime {
  const layout = terrainField(
    input.dataset.labels.length,
    input.dataset.series.length,
    input.relief,
  );
  const shell = createTerrainMesh(layout, input.colors);
  const heights = new Float32Array(layout.nx * layout.nz);
  const springs = input.values.map((series, s) =>
    series.map((target, i) => {
      const previous = input.previous?.values?.[s]?.[i];
      const start = input.reducedMotion ? target : previous ?? 0;
      return {
        spring: springAt(start),
        target,
        delay: Math.min(0.35, i * 0.016),
      };
    }),
  );
  const live = input.values.map((series) => series.map(() => 0));
  // `live` needs the concrete starting values, not just its length.
  for (let s = 0; s < live.length; s++) {
    for (let i = 0; i < live[s].length; i++) live[s][i] = springs[s][i].spring.value;
  }
  terrainHeights(layout, live, heights);
  writeTerrainMesh(layout, heights, shell);

  const geometry = toGeometry(terrainData(shell));
  const material = makeTerrainMaterial(input.material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "Data Sculpt · Terrain";
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.name = "Data Sculpt · Terrain";
  group.add(mesh);

  const materials = new Set<THREE.Material>([material]);
  if (input.material === "contour") {
    const overlay = addWireOverlay(mesh, geometry, 0.24);
    materials.add(overlay.material as THREE.Material);
  }
  if (input.material === "wire") {
    const overlayMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      wireframe: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const overlay = new THREE.Mesh(geometry, overlayMaterial);
    overlay.raycast = () => {};
    mesh.add(overlay);
    materials.add(overlayMaterial);
  }

  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const normal = geometry.getAttribute("normal") as THREE.BufferAttribute;
  const top = 1.45 * input.relief + 0.1;

  return {
    group,
    pick: [mesh],
    width: layout.width,
    depth: layout.depth,
    top,
    snapshot: {
      form: "terrain",
      values: input.values.map((series) => series.slice()),
    },
    update(dt, elapsed) {
      for (let s = 0; s < springs.length; s++) {
        const row = springs[s];
        for (let i = 0; i < row.length; i++) {
          const cell = row[i];
          if (input.reducedMotion) {
            settleSpring(cell.spring, cell.target);
          } else if (elapsed >= cell.delay) {
            stepSpring(cell.spring, cell.target, dt);
          }
          live[s][i] = cell.spring.value;
        }
      }
      terrainHeights(layout, live, heights);
      writeTerrainMesh(layout, heights, shell);
      position.needsUpdate = true;
      normal.needsUpdate = true;
    },
    hitAt(_object, worldPoint) {
      const local = group.worldToLocal(worldPoint.clone());
      const u = clamp(local.x / layout.width + 0.5, 0, 1);
      const valueIndex = Math.round(u * (layout.count - 1));
      let bestSeries = 0;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let s = 0; s < layout.seriesCount; s++) {
        const distance = Math.abs(local.z - (layout.centers[s] ?? 0));
        if (distance < bestDistance) {
          bestDistance = distance;
          bestSeries = s;
        }
      }
      return hitFor(input.dataset, bestSeries, valueIndex);
    },
    dispose() {
      geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

/* ───────────────────────── Ribbon ───────────────────────── */

function createRibbon(input: RuntimeInput): FormRuntime {
  const layout = ribbonLayout(input.dataset.labels.length, input.dataset.series.length);
  const springs = input.values.map((series, s) =>
    series.map((target, i) => ({
      spring: springAt(input.reducedMotion ? target : input.previous?.values?.[s]?.[i] ?? 0),
      target,
      delay: Math.min(0.35, i * 0.018),
    })),
  );
  const live = input.values.map((series) => series.slice());
  for (let s = 0; s < live.length; s++) {
    for (let i = 0; i < live[s].length; i++) live[s][i] = springs[s][i].spring.value;
  }

  const group = new THREE.Group();
  group.name = "Data Sculpt · Ribbon";
  const materials = new Set<THREE.Material>();
  const seriesMaterials = makeSeriesMaterials(input.material, input.colors, materials);
  const edgeMaterial = input.material === "contour" ? makeEdgeMaterial() : null;
  if (edgeMaterial) materials.add(edgeMaterial);
  const wireLines =
    input.material === "wire"
      ? input.colors.map((color) => {
          const line = makeWireLineMaterial(color);
          materials.add(line);
          return line;
        })
      : [];
  const geometries: THREE.BufferGeometry[] = [];
  const ribbons: { mesh: THREE.Mesh; plan: ReturnType<typeof createRibbonPlan>; seriesIndex: number }[] = [];

  for (let s = 0; s < input.values.length; s++) {
    const plan = createRibbonPlan(layout, s, live[s], input.relief);
    const geometry = toGeometry(ribbonData(plan));
    const mesh = new THREE.Mesh(geometry, seriesMaterials[s]);
    mesh.name = `Data Sculpt · ${input.dataset.series[s]?.name ?? `Series ${s + 1}`}`;
    mesh.frustumCulled = false;
    mesh.userData.seriesIndex = s;
    group.add(mesh);
    geometries.push(geometry);
    const lineMaterial = edgeMaterial ?? wireLines[s];
    if (lineMaterial) {
      const edges = addContourEdges(mesh, lineMaterial, edgeMaterial ? 40 : 30);
      geometries.push(edges);
    }
    ribbons.push({ mesh, plan, seriesIndex: s });
  }

  const top = 1.43 * input.relief + 0.2;

  return {
    group,
    pick: ribbons.map((ribbon) => ribbon.mesh),
    width: layout.width,
    depth: layout.depth,
    top,
    snapshot: {
      form: "ribbon",
      values: input.values.map((series) => series.slice()),
    },
    update(dt, elapsed) {
      for (let s = 0; s < springs.length; s++) {
        const row = springs[s];
        for (let i = 0; i < row.length; i++) {
          const cell = row[i];
          if (input.reducedMotion) settleSpring(cell.spring, cell.target);
          else if (elapsed >= cell.delay) stepSpring(cell.spring, cell.target, dt);
          live[s][i] = cell.spring.value;
        }
      }
      for (const ribbon of ribbons) {
        writeRibbonPlan(ribbon.plan, live[ribbon.seriesIndex], input.relief);
        const position = ribbon.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
        const normal = ribbon.mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
        position.needsUpdate = true;
        normal.needsUpdate = true;
      }
    },
    hitAt(object, worldPoint) {
      const seriesIndex = object.userData.seriesIndex as number | undefined;
      if (seriesIndex === undefined) return null;
      const local = group.worldToLocal(worldPoint.clone());
      const u = clamp(local.x / layout.width + 0.5, 0, 1);
      const valueIndex = Math.round(u * (layout.count - 1));
      return hitFor(input.dataset, seriesIndex, valueIndex);
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

/* ───────────────────────── Orbit ───────────────────────── */

function createOrbit(input: RuntimeInput): FormRuntime {
  const layout = orbitUnits(input.dataset, input.values, input.relief);
  const group = new THREE.Group();
  group.name = "Data Sculpt · Orbit";
  const materials = new Set<THREE.Material>();
  const seriesMaterials = makeSeriesMaterials(input.material, input.colors, materials);
  const sphereData = buildSphere(16, 12);
  const geometry = toGeometry(sphereData);
  const edgeMaterial = input.material === "contour" ? makeEdgeMaterial() : null;
  if (edgeMaterial) materials.add(edgeMaterial);
  const wireMaterials =
    input.material === "wire"
      ? input.colors.map((color) => {
          const wire = makeWireMeshMaterial(color);
          materials.add(wire);
          return wire;
        })
      : [];
  const edgeGeometry = edgeMaterial
    ? new THREE.EdgesGeometry(geometry, 34)
    : null;

  const spheres: { mesh: THREE.Mesh; spring: Spring; delay: number; radius: number }[] = [];
  const pathPositions = new Float32Array(layout.units.length * 3);
  for (const unit of layout.units) {
    const mesh = new THREE.Mesh(geometry, seriesMaterials[unit.seriesIndex]);
    mesh.position.set(unit.x, unit.y, unit.z);
    mesh.name = `${input.dataset.series[unit.seriesIndex]?.name ?? "Series"} ${unit.label}`;
    mesh.userData.unit = unit.index;
    if (edgeGeometry && edgeMaterial) {
      const lines = new THREE.LineSegments(edgeGeometry, edgeMaterial);
      lines.raycast = () => {};
      mesh.add(lines);
    }
    if (wireMaterials.length) {
      const wire = new THREE.Mesh(geometry, wireMaterials[unit.seriesIndex]);
      wire.raycast = () => {};
      mesh.add(wire);
    }
    pathPositions[unit.index * 3] = unit.x;
    pathPositions[unit.index * 3 + 1] = unit.y;
    pathPositions[unit.index * 3 + 2] = unit.z;
    group.add(mesh);
    const old = previousRadius(input.previous, unit.seriesIndex, unit.valueIndex);
    let from = 0.02;
    if (old !== undefined && unit.radius > 0.001) from = clamp(old / unit.radius, 0.02, 1.6);
    if (input.reducedMotion) from = 1;
    const spring = springAt(from);
    mesh.scale.setScalar(unit.radius * from);
    spheres.push({ mesh, spring, delay: unit.delay, radius: unit.radius });
  }

  const radii = emptySeries(input.values);
  for (const unit of layout.units) radii[unit.seriesIndex][unit.valueIndex] = unit.radius;

  const pathGeometry = new THREE.BufferGeometry();
  pathGeometry.setAttribute("position", new THREE.BufferAttribute(pathPositions, 3));
  const pathMaterial = new THREE.LineBasicMaterial({
    color: CONTOUR_EDGE,
    transparent: true,
    opacity: input.material === "wire" ? 0.6 : 0.26,
    depthWrite: false,
  });
  const path = new THREE.Line(pathGeometry, pathMaterial);
  path.raycast = () => {};
  path.name = "Orbit path";
  group.add(path);
  materials.add(pathMaterial);

  return {
    group,
    pick: spheres.map((sphere) => sphere.mesh),
    width: layout.width,
    depth: layout.depth,
    top: layout.top,
    snapshot: {
      form: "orbit",
      values: input.values.map((series) => series.slice()),
      radii,
    },
    update(dt, elapsed) {
      for (const sphere of spheres) {
        if (input.reducedMotion) settleSpring(sphere.spring, 1);
        else if (elapsed >= sphere.delay) stepSpring(sphere.spring, 1, dt);
        sphere.mesh.scale.setScalar(sphere.radius * Math.max(0.001, sphere.spring.value));
      }
    },
    hitAt(object) {
      const index = object.userData.unit as number | undefined;
      const unit = index === undefined ? undefined : layout.units[index];
      if (!unit) return null;
      return hitFor(input.dataset, unit.seriesIndex, unit.valueIndex);
    },
    dispose() {
      geometry.dispose();
      edgeGeometry?.dispose();
      pathGeometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

export function createFormRuntime(input: RuntimeInput): FormRuntime {
  switch (input.form) {
    case "terrain":
      return createTerrain(input);
    case "ribbon":
      return createRibbon(input);
    case "rings":
      return createRings(input);
    case "orbit":
      return createOrbit(input);
    default:
      return createTowers(input);
  }
}
