import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import {
  buildEmbedHtml,
  computeAutoExplode,
  fitCameraToSpheres,
  insetsToWindow,
  layoutLabels,
  partProgress,
  stepCriticalSpring,
} from "../components/lab-tools/exploded-view/math.ts";
import { loadGltfProduct, disposeObject3D } from "../components/lab-tools/exploded-view/gltf.ts";

test("critically-damped spring converges smoothly without overshoot", () => {
  let state = { value: 0, velocity: 0 };
  for (let i = 0; i < 120; i++) {
    state = stepCriticalSpring(state, 1, 1 / 60, 11);
    assert.ok(Number.isFinite(state.value), "spring value must stay finite");
    assert.ok(state.value >= 0 && state.value <= 1.0001, `no overshoot expected, got ${state.value}`);
  }
  assert.ok(Math.abs(state.value - 1) < 1e-3, `expected convergence near 1, got ${state.value}`);
});

test("partProgress respects endpoints and staggers outer layers ahead of inner layers", () => {
  assert.equal(partProgress(0, 1, 10, 0.5), 0);
  assert.equal(partProgress(1, 1, 10, 0.5), 1);

  const outerMid = partProgress(0.35, 10, 10, 0.6);
  const innerMid = partProgress(0.35, 1, 10, 0.6);
  assert.ok(outerMid > innerMid, `outer layer (${outerMid}) should lead inner layer (${innerMid})`);
});

test("computeAutoExplode returns unit vector snapped toward dominant axis", () => {
  const res = computeAutoExplode([0.1, 1.2, 0.05], [0, 0, 0], 0.4, 1.6, 0);
  const len = Math.hypot(res.dir[0], res.dir[1], res.dir[2]);
  assert.ok(Math.abs(len - 1) < 1e-6, `direction must be unit length, got ${len}`);
  assert.ok(res.dir[1] > 0.9, `expected dominant +Y direction, got ${res.dir}`);
  assert.ok(res.distance >= 0.45 && res.distance <= 2.1);
});

test("layoutLabels prevents vertical overlap and stays inside stage bounds", () => {
  const stageW = 900;
  const stageH = 600;
  const inputs = Array.from({ length: 8 }, (_, i) => ({
    id: `p-${i}`,
    anchorX: i < 4 ? 380 : 520,
    anchorY: 300 + i * 2, // deliberately clustered tightly
    depth: 0.2 + i * 0.02,
    preferredSide: (i < 4 ? -1 : 1) as -1 | 1,
    width: 120,
    height: 26,
  }));

  const placements = layoutLabels(inputs, stageW, stageH);
  const visible = placements.filter((p) => p.visible);
  assert.ok(visible.length >= 6, "expected clustered labels to relax and remain visible");

  // Verify no overlap in each column and strictly within stage bounds (never into panel)
  for (const side of [-1, 1] as const) {
    const col = visible.filter((p) => p.side === side).sort((a, b) => a.labelY - b.labelY);
    for (let i = 1; i < col.length; i++) {
      assert.ok(
        col[i].labelY - col[i - 1].labelY >= 26,
        `labels overlapped vertically on side ${side}`,
      );
    }
    for (const p of col) {
      assert.ok(p.labelX - 60 >= 0 && p.labelX + 60 <= stageW, `label X out of stage bounds: ${p.labelX}`);
      assert.ok(p.labelY - 13 >= 0 && p.labelY + 13 <= stageH, `label Y out of stage bounds: ${p.labelY}`);
    }
  }
});

test("buildEmbedHtml outputs standalone HTML with importmap and serialized parts", () => {
  const html = buildEmbedHtml(
    "Chronograph",
    [
      {
        id: "crystal",
        label: "Sapphire Crystal",
        detail: "Domed crystal",
        material: "Sapphire",
        order: 10,
        dir: [0, 0, 1],
        distance: 2.6,
      },
    ],
    { distance: 1.1, stagger: 0.5, envIntensity: 1.2 },
  );
  assert.ok(html.includes("<!doctype html>"));
  assert.ok(html.includes('"three": "https://esm.sh/three@0.180.0"'));
  assert.ok(html.includes('"id": "crystal"'));
  assert.ok(html.includes('window.addEventListener("scroll"'));
});

test("GLB round-trip: exports a multi-part .glb via GLTFExporter and loads it into exploded parts", async () => {
  // Minimal FileReader polyfill for Node when GLTFExporter writes binary GLB
  if (typeof globalThis.FileReader === "undefined") {
    class NodeFileReader {
      result: ArrayBuffer | null = null;
      onloadend: (() => void) | null = null;
      readAsArrayBuffer(blob: Blob) {
        blob.arrayBuffer().then((buf) => {
          this.result = buf;
          this.onloadend?.();
        });
      }
    }
    (globalThis as unknown as { FileReader: typeof NodeFileReader }).FileReader = NodeFileReader;
  }

  // Build a tiny 3-part assembly in memory
  const assembly = new THREE.Group();
  assembly.name = "TestAssembly";

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(1, 0.2, 1),
    new THREE.MeshStandardMaterial({ color: "#333333" }),
  );
  base.name = "Base_Plate";
  base.position.set(0, -0.5, 0);

  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.5, 12),
    new THREE.MeshStandardMaterial({ color: "#e5e94b" }),
  );
  core.name = "Core_Spindle";
  core.position.set(0, 0, 0);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 12, 12),
    new THREE.MeshStandardMaterial({ color: "#cccccc" }),
  );
  cap.name = "Top_Cap";
  cap.position.set(0, 0.65, 0);

  assembly.add(base, core, cap);

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      assembly,
      (res) => {
        if (res instanceof ArrayBuffer) resolve(res);
        else reject(new Error("Expected binary ArrayBuffer from GLTFExporter"));
      },
      (err) => reject(err),
      { binary: true },
    );
  });

  // Verify GLB binary magic header "glTF"
  const magic = new TextDecoder().decode(new Uint8Array(glbBuffer, 0, 4));
  assert.equal(magic, "glTF");
  assert.ok(glbBuffer.byteLength > 100);

  // Feed into our actual loadGltfProduct loader
  const file = new File([glbBuffer], "mini-product.glb", { type: "model/gltf-binary" });
  const loaded = await loadGltfProduct(file);

  assert.equal(loaded.name, "mini-product");
  assert.equal(loaded.parts.length, 3);
  assert.deepEqual(
    loaded.parts.map((p) => p.spec.label),
    ["Base Plate", "Core Spindle", "Top Cap"],
  );
  for (const part of loaded.parts) {
    const len = Math.hypot(...part.spec.dir);
    assert.ok(Math.abs(len - 1) < 1e-5, "each loaded part must have normalized explode dir");
    assert.ok(part.spec.distance > 0, "each loaded part must have positive explode distance");
  }

  disposeObject3D(loaded.root);
  disposeObject3D(assembly);
});

test("fitCameraToSpheres keeps every sphere inside the window for any aspect ratio", () => {
  const spheres = [
    { x: -2.6, y: 0.4, z: 1.8, r: 1.2 },
    { x: 2.4, y: -0.3, z: -2.2, r: 1.1 },
    { x: 0.2, y: 2.9, z: 0.1, r: 0.6 },
    { x: -0.1, y: -2.9, z: 0.2, r: 0.6 },
  ];
  const tanHalf = Math.tan((30 * Math.PI) / 360);
  for (const [w, h] of [
    [998, 648],
    [358, 523],
    [1920, 700],
  ]) {
    const win = insetsToWindow(w, h, { left: 40, right: 60, top: 50, bottom: 40 });
    const aspect = w / h;
    const fit = fitCameraToSpheres(spheres, tanHalf, aspect, win, 3);
    for (const s of spheres) {
      const d = fit.distance - s.z;
      assert.ok(d > s.r, "camera must stay outside every sphere");
      const nx = (s.x - fit.panX) / (d * tanHalf * aspect);
      const ny = (s.y - fit.panY) / (d * tanHalf);
      const rx = s.r / (d * tanHalf * aspect);
      const ry = s.r / (d * tanHalf);
      assert.ok(nx - rx >= win.xMin - 1e-6 && nx + rx <= win.xMax + 1e-6, `x out of window at ${w}x${h}`);
      assert.ok(ny - ry >= win.yMin - 1e-6 && ny + ry <= win.yMax + 1e-6, `y out of window at ${w}x${h}`);
    }
  }
});

test("fitCameraToSpheres is monotonic: a more spread-out explosion never moves the camera closer", () => {
  const tanHalf = Math.tan((30 * Math.PI) / 360);
  const win = insetsToWindow(900, 600, { left: 20, right: 20, top: 20, bottom: 20 });
  const build = (spread: number) => [
    { x: -spread, y: 0, z: 0, r: 0.5 },
    { x: spread, y: 0, z: 0, r: 0.5 },
  ];
  const near = fitCameraToSpheres(build(1), tanHalf, 1.5, win, 2).distance;
  const far = fitCameraToSpheres(build(3), tanHalf, 1.5, win, 2).distance;
  assert.ok(far > near);
  assert.deepEqual(fitCameraToSpheres([], tanHalf, 1.5, win, 4), { distance: 4, panX: 0, panY: 0 });
});
