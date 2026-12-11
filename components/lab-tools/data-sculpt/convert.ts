/** three.js material and geometry helpers for Data Sculpt. */

import * as THREE from "three";
import type { GeometryData } from "./geometry.ts";
import type { SculptMaterial } from "./types.ts";
import { CONTOUR_EDGE, CONTOUR_FILL } from "./types.ts";

export function toGeometry(data: GeometryData): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(data.positions, 3);
  position.setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.BufferAttribute(data.normals, 3);
  normal.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("normal", normal);
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
  if (data.colors) {
    geometry.setAttribute("color", new THREE.BufferAttribute(data.colors, 3));
  }
  geometry.computeBoundingSphere();
  return geometry;
}

export function makeSeriesMaterial(kind: SculptMaterial, color: string): THREE.Material {
  if (kind === "resin") {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.16,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.15,
    });
  }
  if (kind === "wire") {
    return new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(0.07),
    });
  }
  if (kind === "contour") {
    return new THREE.MeshStandardMaterial({
      color: CONTOUR_FILL,
      roughness: 0.5,
      metalness: 0.12,
      envMapIntensity: 0.55,
    });
  }
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.6,
  });
}

export function makeTerrainMaterial(kind: SculptMaterial): THREE.Material {
  if (kind === "resin") {
    return new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.2,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.05,
    });
  }
  if (kind === "wire") {
    return new THREE.MeshBasicMaterial({ color: "#1a1714" });
  }
  if (kind === "contour") {
    return new THREE.MeshStandardMaterial({
      color: CONTOUR_FILL,
      roughness: 0.48,
      metalness: 0.12,
      envMapIntensity: 0.5,
    });
  }
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.74,
    metalness: 0.02,
    envMapIntensity: 0.6,
  });
}

export function makeEdgeMaterial(): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: CONTOUR_EDGE,
    transparent: true,
    opacity: 0.66,
  });
}

export function makeWireLineMaterial(color: string): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
  });
}

export function makeWireMeshMaterial(color: string): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    wireframe: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
}

/** Disposes every geometry, material and texture below a node. */
export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((item) => item && materials.add(item));
    else if (material) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value && typeof value === "object" && (value as THREE.Texture).isTexture) {
        textures.add(value as THREE.Texture);
      }
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  for (const geometry of geometries) geometry.dispose();
}

/** Adds a contour line child. Returns the geometry so the runtime can dispose it. */
export function addContourEdges(
  mesh: THREE.Mesh,
  material: THREE.LineBasicMaterial,
  threshold = 26,
): THREE.BufferGeometry {
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  const lines = new THREE.LineSegments(edges, material);
  lines.raycast = () => {};
  lines.userData.decorative = true;
  mesh.add(lines);
  return edges;
}

/** Adds a wire overlay for surfaces whose triangle grid reads as topography. */
export function addWireOverlay(
  mesh: THREE.Mesh,
  geometry: THREE.BufferGeometry,
  opacity = 0.32,
): THREE.Mesh {
  const overlay = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: CONTOUR_EDGE,
      wireframe: true,
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  );
  overlay.raycast = () => {};
  overlay.userData.decorative = true;
  mesh.add(overlay);
  return overlay;
}
