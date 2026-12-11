import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { computeAutoExplode } from "./math.ts";
import type { BuiltPart } from "./products";

const MAX_GLB_BYTES = 40 * 1024 * 1024; // 40 MB safety cap

export interface LoadedCustomProduct {
  name: string;
  root: THREE.Group;
  parts: BuiltPart[];
  shadowY: number;
  shadowScale: number;
}

/** Recursively disposes every geometry, material, and texture in an Object3D subtree. */
export function disposeObject3D(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === "function") {
      geometries.add(mesh.geometry);
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m && materials.add(m));
    } else if (mat) {
      materials.add(mat);
    }
  });

  for (const mat of materials) {
    for (const val of Object.values(mat)) {
      if (val && typeof val === "object" && (val as THREE.Texture).isTexture) {
        textures.add(val as THREE.Texture);
      }
    }
    mat.dispose();
  }
  for (const tex of textures) tex.dispose();
  for (const geo of geometries) geo.dispose();
}

function cleanPartLabel(rawName: string, index: number): string {
  const cleaned = rawName
    .replace(/[_-]+/g, " ")
    .replace(/\.(mesh|obj|00\d)$/i, "")
    .trim();
  if (!cleaned) return `Part ${index + 1}`;
  return cleaned.slice(0, 32);
}

/**
 * Parses a user-dropped `.glb` or `.gltf` file into a normalized, centered
 * exploded-view assembly where each top-level mesh/group becomes an addressable part.
 */
export async function loadGltfProduct(file: File): Promise<LoadedCustomProduct> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith(".glb") && !lower.endsWith(".gltf")) {
    throw new Error("Drop a .glb or .gltf 3D model file.");
  }
  if (file.size === 0) {
    throw new Error("That file is empty.");
  }
  if (file.size > MAX_GLB_BYTES) {
    throw new Error("Model exceeds 40 MB. Try a smaller or Draco-free .glb file.");
  }

  const buffer = await file.arrayBuffer();
  const loader = new GLTFLoader();

  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.parse(
      buffer,
      "",
      (result) => resolve(result),
      (err) =>
        reject(
          new Error(
            err instanceof Error
              ? `Could not parse 3D model: ${err.message}`
              : "Could not parse that .glb/.gltf file.",
          ),
        ),
    );
  });

  const sourceRoot = gltf.scene;
  sourceRoot.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(sourceRoot);
  if (bounds.isEmpty()) {
    disposeObject3D(sourceRoot);
    throw new Error("This file contains no visible 3D meshes.");
  }

  const center = bounds.getCenter(new THREE.Vector3());
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.001);
  const normScale = 1.65 / radius;

  // Unwrap single-wrapper container nodes so multi-part models split cleanly
  let container: THREE.Object3D = sourceRoot;
  while (container.children.length === 1 && !(container.children[0] as THREE.Mesh).isMesh) {
    container = container.children[0];
  }

  const rawNodes = [...container.children].filter((child) => {
    const b = new THREE.Box3().setFromObject(child);
    return !b.isEmpty();
  });

  if (rawNodes.length === 0) {
    disposeObject3D(sourceRoot);
    throw new Error("No renderable mesh parts found in this model.");
  }

  const root = new THREE.Group();
  const parts: BuiltPart[] = [];

  rawNodes.forEach((node, index) => {
    // Bake world transform relative to normalized center
    node.updateMatrixWorld(true);
    const worldMat = node.matrixWorld.clone();

    const partGroup = new THREE.Group();
    const id = `custom-part-${index}`;
    partGroup.name = id;

    const wrapper = new THREE.Group();
    wrapper.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
    wrapper.scale.setScalar(normScale);

    // Detach node cleanly and preserve its world transform
    node.parent?.remove(node);
    node.matrixAutoUpdate = true;
    worldMat.decompose(node.position, node.quaternion, node.scale);
    wrapper.add(node);
    partGroup.add(wrapper);
    partGroup.updateMatrixWorld(true);

    const partBox = new THREE.Box3().setFromObject(partGroup);
    const partCenter = partBox.getCenter(new THREE.Vector3());
    const partSphere = partBox.getBoundingSphere(new THREE.Sphere());

    const auto = computeAutoExplode(
      [partCenter.x, partCenter.y, partCenter.z],
      [0, 0, 0],
      partSphere.radius,
      1.65,
      index,
    );

    const label = cleanPartLabel(node.name || "", index);
    parts.push({
      spec: {
        id,
        label,
        detail: `Imported mesh node #${index + 1} from ${file.name}.`,
        material: "Imported GLTF",
        dir: auto.dir,
        distance: auto.distance,
        order: auto.order,
        anchorOffset: [partCenter.x, partCenter.y, partCenter.z],
        preferredSide: 0,
        showLabel: index < 12,
      },
      object: partGroup,
      restPosition: new THREE.Vector3(0, 0, 0),
    });
    root.add(partGroup);
  });

  const displayName = file.name.replace(/\.(glb|gltf)$/i, "").slice(0, 28) || "Your model";
  const finalBox = new THREE.Box3().setFromObject(root);
  const shadowY = Number.isFinite(finalBox.min.y) ? finalBox.min.y - 0.35 : -1.8;

  return {
    name: displayName,
    root,
    parts,
    shadowY,
    shadowScale: 4.2,
  };
}
