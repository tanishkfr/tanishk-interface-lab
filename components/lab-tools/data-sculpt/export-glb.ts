/**
 * GLB export for Data Sculpt. Builds a clean scene from the current targets
 * (not the mid-spring frame) with standard PBR materials that import cleanly
 * into Blender, then hands it to three's GLTFExporter.
 */

import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import type { Dataset } from "./parse.ts";
import type { SculptForm, SculptMaterial } from "./types.ts";
import { FORM_LABEL, SERIES_COLORS } from "./types.ts";
import { toGeometry } from "./convert.ts";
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
  writeTerrainMesh,
} from "./forms.ts";

export type ExportOptions = {
  material: SculptMaterial;
  relief: number;
};

function exportMaterial(kind: SculptMaterial, color: string): THREE.Material {
  if (kind === "resin") {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.18,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
    });
  }
  if (kind === "contour") {
    return new THREE.MeshStandardMaterial({
      color: "#25221e",
      roughness: 0.5,
      metalness: 0.15,
    });
  }
  return new THREE.MeshStandardMaterial({
    color,
    roughness: kind === "wire" ? 0.6 : 0.78,
    metalness: 0,
  });
}

function palette(kind: SculptMaterial): string[] {
  return SERIES_COLORS[kind].slice();
}

/**
 * Builds the exportable sculpture. The caller owns the returned group and
 * should dispose it once GLTFExporter has finished reading it.
 */
export function buildExportGroup(
  form: SculptForm,
  dataset: Dataset,
  values: number[][],
  options: ExportOptions,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `Data Sculpt · ${FORM_LABEL[form]}`;
  group.userData = {
    generator: "Lab · Data Sculpt",
    form,
    relief: Number(options.relief.toFixed(3)),
    rows: dataset.labels.length,
    series: dataset.series.map((serie) => serie.name),
  };
  const colors = palette(options.material);
  const materials = colors.map((color) => exportMaterial(options.material, color));

  if (form === "terrain") {
    const field = terrainField(dataset.labels.length, dataset.series.length, options.relief);
    const shell = createTerrainMesh(field, colors);
    const heights = terrainHeights(field, values);
    writeTerrainMesh(field, heights, shell);
    const terrainMaterial = exportMaterial(options.material, "#ffffff");
    if (options.material !== "contour") {
      (terrainMaterial as THREE.MeshStandardMaterial).vertexColors = true;
    }
    const mesh = new THREE.Mesh(toGeometry(terrainData(shell)), terrainMaterial);
    mesh.name = "Terrain";
    group.add(mesh);
    return group;
  }

  if (form === "ribbon") {
    const layout = ribbonLayout(dataset.labels.length, dataset.series.length);
    for (let s = 0; s < dataset.series.length; s++) {
      const plan = createRibbonPlan(layout, s, values[s] ?? [], options.relief);
      const mesh = new THREE.Mesh(toGeometry(ribbonData(plan)), materials[s % materials.length]);
      mesh.name = dataset.series[s]?.name ?? `Series ${s + 1}`;
      group.add(mesh);
    }
    return group;
  }

  if (form === "orbit") {
    const layout = orbitUnits(dataset, values, options.relief);
    const sphere = toGeometry(buildSphere(20, 14));
    for (const unit of layout.units) {
      const mesh = new THREE.Mesh(sphere, materials[unit.seriesIndex % materials.length]);
      mesh.position.set(unit.x, unit.y, unit.z);
      mesh.scale.setScalar(unit.radius);
      mesh.name = `${dataset.series[unit.seriesIndex]?.name ?? "Series"} · ${unit.label}`;
      group.add(mesh);
    }
    return group;
  }

  if (form === "rings") {
    const layout = ringUnits(dataset, values, options.relief);
    for (const unit of layout.units) {
      const mesh = new THREE.Mesh(
        toGeometry(
          arcBarGeometry(
            unit.innerRadius,
            unit.outerRadius,
            unit.height,
            unit.angleStart,
            unit.angleEnd,
          ),
        ),
        materials[unit.seriesIndex % materials.length],
      );
      mesh.name = `${dataset.series[unit.seriesIndex]?.name ?? "Series"} · ${unit.label}`;
      group.add(mesh);
    }
    return group;
  }

  const layout = towerUnits(dataset, values, options.relief);
  for (const unit of layout.units) {
    const mesh = new THREE.Mesh(
      toGeometry(
        buildBeveledBar(unit.halfW, unit.halfD, unit.height, Math.min(0.03, unit.height * 0.22)),
      ),
      materials[unit.seriesIndex % materials.length],
    );
    mesh.position.set(unit.x, 0, unit.z);
    mesh.name = `${dataset.series[unit.seriesIndex]?.name ?? "Series"} · ${unit.label}`;
    group.add(mesh);
  }
  return group;
}

/** Exports a binary glTF. Rejects if the exporter returns JSON instead. */
export function exportGlb(root: THREE.Object3D): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else reject(new Error("The exporter returned text, not a binary GLB."));
      },
      (error) => reject(error instanceof Error ? error : new Error("GLB export failed.")),
      { binary: true, onlyVisible: true },
    );
  });
}
