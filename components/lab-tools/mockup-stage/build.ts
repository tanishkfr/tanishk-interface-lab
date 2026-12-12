/**
 * Procedural hardware. Every device is built from rounded extrusions and a few
 * primitives, so there are no model downloads and the silhouettes stay crisp in
 * software WebGL.
 */

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { DeviceSpec, MaterialSpec } from "./devices.ts";

export type ScreenVariant = "primary" | "secondary";

export interface ScreenSurface {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  width: number;
  height: number;
  variant: ScreenVariant;
  texture: THREE.Texture | null;
}

export interface LidState {
  group: THREE.Group;
  angle: number;
  velocity: number;
}

export interface BuiltDevice {
  group: THREE.Group;
  screens: ScreenSurface[];
  lid: LidState | null;
  size: THREE.Vector3;
  dispose: () => void;
}

const ANISOTROPY = 4;

function roundedPanel(
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevel = 0.006,
): THREE.ExtrudeGeometry {
  const r = Math.min(radius, width / 2 - 0.001, height / 2 - 0.001);
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2 + r, -height / 2);
  shape.lineTo(width / 2 - r, -height / 2);
  shape.quadraticCurveTo(width / 2, -height / 2, width / 2, -height / 2 + r);
  shape.lineTo(width / 2, height / 2 - r);
  shape.quadraticCurveTo(width / 2, height / 2, width / 2 - r, height / 2);
  shape.lineTo(-width / 2 + r, height / 2);
  shape.quadraticCurveTo(-width / 2, height / 2, -width / 2, height / 2 - r);
  shape.lineTo(-width / 2, -height / 2 + r);
  shape.quadraticCurveTo(-width / 2, -height / 2, -width / 2 + r, -height / 2);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 8,
    steps: 1,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.computeVertexNormals();
  return geometry;
}

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  texture.needsUpdate = true;
  return texture;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function keyboardTexture(dark: boolean): THREE.CanvasTexture {
  return canvasTexture(1024, 480, (ctx, width, height) => {
    const deck = dark ? "#15161a" : "#b9b7b0";
    const key = dark ? "#4a4e57" : "#f7f5f0";
    const gapColor = dark ? "#08090b" : "#8f8d86";
    ctx.fillStyle = deck;
    ctx.fillRect(0, 0, width, height);

    const sheen = ctx.createLinearGradient(0, 0, 0, height);
    sheen.addColorStop(0, dark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.2)");
    sheen.addColorStop(1, "rgba(0,0,0,0.1)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);

    const rows: number[][] = [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
      [1.8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.8],
      [2.2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.2],
      [1.4, 1.4, 6.2, 1.4, 1.4],
    ];
    const padX = 40;
    const top = 24;
    const gap = 10;
    const rowHeights = [38, 68, 68, 68, 68];
    let y = top;
    for (let row = 0; row < rows.length; row++) {
      const weights = rows[row];
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      const usable = width - padX * 2 - gap * (weights.length - 1);
      let x = padX;
      const rowHeight = rowHeights[row];
      for (const weight of weights) {
        const keyWidth = (usable * weight) / total;
        roundRect(ctx, x, y, keyWidth, rowHeight, 8);
        ctx.fillStyle = key;
        ctx.fill();
        ctx.strokeStyle = gapColor;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + 6, y + 2);
        ctx.lineTo(x + keyWidth - 6, y + 2);
        ctx.strokeStyle = dark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.9)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        x += keyWidth + gap;
      }
      y += rowHeight + gap;
    }
  });
}

function chromeTexture(dark: boolean): THREE.CanvasTexture {
  return canvasTexture(1024, 88, (ctx, width, height) => {
    ctx.fillStyle = dark ? "#232428" : "#f1eee6";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = dark ? "rgba(255,255,255,0.09)" : "rgba(32,33,28,0.1)";
    ctx.fillRect(0, height - 2, width, 2);

    const dots = ["#ff5f57", "#febc2e", "#28c840"];
    dots.forEach((color, index) => {
      ctx.beginPath();
      ctx.arc(30 + index * 28, height / 2, 7, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    roundRect(ctx, 132, 22, 512, 44, 22);
    ctx.fillStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(32,33,28,0.06)";
    ctx.fill();
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.06)" : "rgba(32,33,28,0.08)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font =
      '500 15px "IBM Plex Mono", "SFMono-Regular", ui-monospace, monospace';
    ctx.fillStyle = dark ? "rgba(242,242,231,0.62)" : "rgba(32,33,28,0.55)";
    ctx.textBaseline = "middle";
    ctx.fillText("mockup.studio/preview", 156, height / 2 + 1);

    ctx.strokeStyle = dark ? "rgba(242,242,231,0.5)" : "rgba(32,33,28,0.45)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(948, height / 2, 8, 0, Math.PI * 2);
    ctx.moveTo(948, height / 2 - 4);
    ctx.lineTo(948, height / 2 + 4);
    ctx.moveTo(944, height / 2);
    ctx.lineTo(952, height / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(986, height / 2 - 5);
    ctx.lineTo(986, height / 2 + 5);
    ctx.lineTo(994, height / 2 + 5);
    ctx.stroke();
  });
}

function addScreen(
  parent: THREE.Object3D,
  spec: DeviceSpec,
  centerX: number,
  centerY: number,
  z: number,
  variant: ScreenVariant,
  glass: THREE.Material,
): ScreenSurface {
  const width = spec.screen.width;
  const height = spec.screen.height;
  const frame = new THREE.Mesh(
    roundedPanel(width + 0.05, height + 0.05, 0.012, 0.05, 0.002),
    glass,
  );
  frame.position.set(centerX, centerY, z - 0.006);
  parent.add(frame);

  const anchor = new THREE.Group();
  anchor.position.set(centerX, centerY, z + 0.006);
  parent.add(anchor);

  const material = new THREE.MeshBasicMaterial({
    color: "#ffffff",
    toneMapped: false,
    map: null,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.scale.set(width, height, 1);
  anchor.add(mesh);

  return { mesh, width, height, variant, texture: null };
}

interface Materials {
  body: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  dark: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  trackpad: THREE.MeshStandardMaterial;
  darkChrome: boolean;
}

function makeMaterials(spec: MaterialSpec): Materials {
  return {
    body: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.color),
      metalness: spec.metalness,
      roughness: spec.roughness,
      clearcoat: spec.clearcoat,
      clearcoatRoughness: spec.clearcoatRoughness,
      envMapIntensity: 1.15,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#060708"),
      metalness: 0.42,
      roughness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.1,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: new THREE.Color("#111214"),
      metalness: 0.55,
      roughness: 0.38,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: new THREE.Color("#43454a"),
      metalness: 0.92,
      roughness: 0.26,
    }),
    trackpad: new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.color).multiplyScalar(spec.dark ? 0.55 : 0.9),
      metalness: 0.55,
      roughness: 0.4,
    }),
    darkChrome: spec.dark,
  };
}

function addRearLens(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius: number,
  dark: THREE.Material,
  glass: THREE.Material,
): void {
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.028, 20), glass);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, y, z);
  parent.add(ring);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.66, 20), dark);
  lens.rotation.y = Math.PI;
  lens.position.set(x, y, z - 0.016);
  parent.add(lens);
}

function buildPhone(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
): { group: THREE.Group; screens: ScreenSurface[]; lid: LidState | null } {
  const group = new THREE.Group();
  const front = spec.body.depth / 2 + 0.012;
  const body = new THREE.Mesh(
    roundedPanel(spec.body.width, spec.body.height, spec.body.depth, spec.body.radius, 0.012),
    materials.body,
  );
  group.add(body);

  const screens = [addScreen(group, spec, 0, 0, front + 0.001, variant, materials.glass)];

  const island = new THREE.Mesh(
    roundedPanel(0.36, 0.1, 0.014, 0.05, 0.002),
    materials.dark,
  );
  island.position.set(0, spec.screen.height / 2 - 0.065, front + 0.012);
  group.add(island);
  const selfie = new THREE.Mesh(new THREE.CircleGeometry(0.022, 16), materials.glass);
  selfie.position.set(0.11, spec.screen.height / 2 - 0.065, front + 0.021);
  group.add(selfie);

  const buttonGeo = new THREE.BoxGeometry(0.022, 0.52, 0.07);
  const rocker = new THREE.Mesh(buttonGeo, materials.metal);
  rocker.position.set(spec.body.width / 2 + 0.002, 0.55, 0);
  group.add(rocker);
  const rockerSmall = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.26, 0.07), materials.metal);
  rockerSmall.position.set(spec.body.width / 2 + 0.002, 0.12, 0);
  group.add(rockerSmall);
  const power = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.44, 0.07), materials.metal);
  power.position.set(-spec.body.width / 2 - 0.002, 0.46, 0);
  group.add(power);

  const plateau = new THREE.Mesh(
    roundedPanel(0.56, 0.56, 0.034, 0.14, 0.004),
    materials.body,
  );
  plateau.position.set(-0.3, 1.0, -front - 0.003);
  group.add(plateau);
  addRearLens(group, -0.42, 1.11, -front - 0.026, 0.082, materials.dark, materials.glass);
  addRearLens(group, -0.18, 1.11, -front - 0.026, 0.082, materials.dark, materials.glass);
  addRearLens(group, -0.3, 0.88, -front - 0.026, 0.05, materials.dark, materials.glass);

  return { group, screens, lid: null };
}

function buildTablet(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
): { group: THREE.Group; screens: ScreenSurface[]; lid: LidState | null } {
  const group = new THREE.Group();
  const front = spec.body.depth / 2 + 0.01;
  const body = new THREE.Mesh(
    roundedPanel(spec.body.width, spec.body.height, spec.body.depth, spec.body.radius, 0.01),
    materials.body,
  );
  group.add(body);

  const screens = [addScreen(group, spec, 0, 0, front + 0.001, variant, materials.glass)];

  const camera = new THREE.Mesh(new THREE.CircleGeometry(0.024, 16), materials.dark);
  camera.position.set(0, spec.screen.height / 2 + 0.055, front + 0.004);
  group.add(camera);

  const button = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 0.06), materials.metal);
  button.position.set(spec.body.width / 2 + 0.002, 0.62, 0);
  group.add(button);

  const plateau = new THREE.Mesh(
    roundedPanel(0.34, 0.34, 0.026, 0.09, 0.003),
    materials.body,
  );
  plateau.position.set(-0.55, 1.0, -front - 0.002);
  group.add(plateau);
  addRearLens(group, -0.55, 1.0, -front - 0.02, 0.085, materials.dark, materials.glass);

  return { group, screens, lid: null };
}

function buildLaptop(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
  internal: THREE.Texture[],
): { group: THREE.Group; screens: ScreenSurface[]; lid: LidState | null } {
  const group = new THREE.Group();
  const width = spec.body.width;
  const depth = spec.body.depth;

  const base = new THREE.Mesh(new RoundedBoxGeometry(width, 0.12, depth, 2, 0.05), materials.body);
  base.position.set(0, 0, 0);
  group.add(base);

  const keys = keyboardTexture(materials.darkChrome);
  keys.minFilter = THREE.LinearFilter;
  keys.magFilter = THREE.LinearFilter;
  keys.generateMipmaps = false;
  keys.anisotropy = 8;
  keys.needsUpdate = true;
  internal.push(keys);
  const keyMaterial = new THREE.MeshStandardMaterial({
    map: keys,
    roughness: 0.68,
    metalness: 0.18,
  });
  const keyboard = new THREE.Mesh(new THREE.PlaneGeometry(3.18, 1.5), keyMaterial);
  keyboard.rotation.x = -Math.PI / 2;
  keyboard.position.set(0, 0.061, -0.3);
  group.add(keyboard);

  const trackpad = new THREE.Mesh(
    roundedPanel(1.05, 0.6, 0.008, 0.06, 0.002),
    materials.trackpad,
  );
  trackpad.rotation.x = -Math.PI / 2;
  trackpad.position.set(0, 0.062, 0.72);
  group.add(trackpad);

  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.18, 18), materials.dark);
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, 0.06, -depth / 2 + 0.07);
  group.add(hinge);

  const lid = new THREE.Group();
  lid.position.set(0, 0.06, -depth / 2 + 0.09);
  group.add(lid);

  const lidShell = new THREE.Mesh(
    roundedPanel(width, 2.3, 0.08, 0.09, 0.006),
    materials.body,
  );
  lidShell.position.set(0, 1.15, 0);
  lid.add(lidShell);

  const screens = [addScreen(lid, spec, 0, 1.15, 0.048, variant, materials.glass)];

  const notch = new THREE.Mesh(roundedPanel(0.42, 0.04, 0.012, 0.012, 0.002), materials.dark);
  notch.position.set(0, 2.16, 0.05);
  lid.add(notch);

  const lidState: LidState = {
    group: lid,
    angle: 1.24,
    velocity: 0,
  };
  lid.rotation.x = lidState.angle;

  return { group, screens, lid: lidState };
}

function buildBrowser(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
  internal: THREE.Texture[],
): { group: THREE.Group; screens: ScreenSurface[]; lid: LidState | null } {
  const group = new THREE.Group();
  const front = spec.body.depth / 2 + 0.008;
  const body = new THREE.Mesh(
    roundedPanel(spec.body.width, spec.body.height, spec.body.depth, spec.body.radius, 0.008),
    materials.body,
  );
  group.add(body);

  const chrome = chromeTexture(materials.darkChrome);
  internal.push(chrome);
  const chromeMaterial = new THREE.MeshBasicMaterial({ map: chrome, toneMapped: false });
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(4.14, 0.36), chromeMaterial);
  bar.position.set(0, 1.3, front + 0.002);
  group.add(bar);

  const screens = [addScreen(group, spec, 0, -0.13, front + 0.001, variant, materials.glass)];

  return { group, screens, lid: null };
}

function buildCard(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
): { group: THREE.Group; screens: ScreenSurface[]; lid: LidState | null } {
  const group = new THREE.Group();
  const front = spec.body.depth / 2 + 0.012;
  const body = new THREE.Mesh(
    roundedPanel(spec.body.width, spec.body.height, spec.body.depth, spec.body.radius, 0.012),
    materials.body,
  );
  group.add(body);

  const screens = [addScreen(group, spec, 0, 0, front + 0.001, variant, materials.glass)];

  return { group, screens, lid: null };
}

export function buildDevice(
  spec: DeviceSpec,
  material: MaterialSpec,
  variant: ScreenVariant,
): BuiltDevice {
  const materials = makeMaterials(material);
  const internal: THREE.Texture[] = [];
  let built: { group: THREE.Group; screens: ScreenSurface[]; lid: LidState | null };
  switch (spec.family) {
    case "phone":
      built = buildPhone(spec, materials, variant);
      break;
    case "tablet":
      built = buildTablet(spec, materials, variant);
      break;
    case "laptop":
      built = buildLaptop(spec, materials, variant, internal);
      break;
    case "browser":
      built = buildBrowser(spec, materials, variant, internal);
      break;
    default:
      built = buildCard(spec, materials, variant);
      break;
  }

  const inner = built.group;
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());

  const outer = new THREE.Group();
  inner.position.sub(center);
  outer.add(inner);

  const dispose = () => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materialSet = new Set<THREE.Material>();
    outer.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      const value = object.material;
      if (Array.isArray(value)) {
        for (const item of value) materialSet.add(item);
      } else {
        materialSet.add(value);
      }
    });
    for (const geometry of geometries) geometry.dispose();
    for (const item of materialSet) item.dispose();
    for (const texture of internal) texture.dispose();
    for (const surface of built.screens) surface.texture?.dispose();
  };

  return {
    group: outer,
    screens: built.screens,
    lid: built.lid,
    size,
    dispose,
  };
}
