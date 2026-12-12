/**
 * Procedural hardware. Every device is assembled from hand-built rounded slabs,
 * lathe barrels and flat shapes, so there are no model downloads and the
 * silhouettes stay clean at any size. Frames are bead-blasted metal, the front
 * is black glass under a physically reflective layer, and the picture itself
 * is an unlit plane so a screenshot keeps its exact colours.
 */

import * as THREE from "three";
import type { DeviceSpec, MaterialSpec } from "./devices.ts";
import {
  barrelGeometry,
  roundedFrame,
  roundedPlane,
  roundedSlab,
  topRoundedPlane,
} from "./geometry.ts";

export type ScreenVariant = "primary" | "secondary";

export interface ScreenSurface {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  width: number;
  height: number;
  variant: ScreenVariant;
  texture: THREE.Texture | null;
  /** Resting height of the picture inside its glass. */
  homeY: number;
  /** Soft additive sweep that slides over the glass as the view changes. */
  glare: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null;
  /** The device group that owns this screen, for glare direction maths. */
  owner: THREE.Object3D;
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

type Built = { group: THREE.Group; screens: ScreenSurface[]; lid: LidState | null };

const ANISOTROPY = 8;

/* ───────────────────────── canvases ───────────────────────── */

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options: { srgb?: boolean; repeat?: boolean } = {},
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  if (options.repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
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

/** Fine blast grain, used as a roughness map so metal never looks like plastic. */
function grainTexture(): THREE.CanvasTexture {
  const size = 256;
  const texture = canvasTexture(
    size,
    size,
    (ctx, w, h) => {
      const image = ctx.createImageData(w, h);
      let seed = 1337;
      const random = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < w * h; i++) {
        const value = 205 + Math.floor(random() * 50);
        image.data[i * 4] = value;
        image.data[i * 4 + 1] = value;
        image.data[i * 4 + 2] = value;
        image.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
    },
    { srgb: false, repeat: true },
  );
  texture.repeat.set(5, 5);
  return texture;
}

/** A diagonal soft band. Sliding its offset across the glass gives the sweep. */
function glareTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(
    1024,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.setTransform(1, 0, -0.62, 1, h * 0.31, 0);
      const wide = ctx.createLinearGradient(260, 0, 640, 0);
      wide.addColorStop(0, "rgba(255,255,255,0)");
      wide.addColorStop(0.5, "rgba(255,255,255,0.34)");
      wide.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = wide;
      ctx.fillRect(0, 0, w, h);
      const thin = ctx.createLinearGradient(690, 0, 780, 0);
      thin.addColorStop(0, "rgba(255,255,255,0)");
      thin.addColorStop(0.5, "rgba(255,255,255,0.26)");
      thin.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = thin;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    },
    { repeat: true },
  );
  texture.repeat.set(0.42, 1);
  return texture;
}

/** A faint corner-to-corner sheen so large flat glass never reads as one flat tone. */
function rearGradientTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.45, "#c9c9c9");
    gradient.addColorStop(1, "#6e6e6e");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  });
}

function speakerTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#050506";
    const step = 12;
    for (let y = 8; y < h; y += step) {
      const row = Math.round((y - 8) / step);
      for (let x = row % 2 === 0 ? 8 : 14; x < w; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function chromeTexture(dark: boolean): THREE.CanvasTexture {
  const scale = 2;
  return canvasTexture(1024 * scale, 88 * scale, (ctx, width, height) => {
    ctx.scale(scale, scale);
    width /= scale;
    height /= scale;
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
    ctx.font = '500 15px "IBM Plex Mono", "SFMono-Regular", ui-monospace, monospace';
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

/* ───────────────────────── materials ───────────────────────── */

interface Materials {
  /** Bead-blasted anodised metal. */
  frame: THREE.MeshPhysicalMaterial;
  /** Polished metal for lens rings and bright trim. */
  polished: THREE.MeshStandardMaterial;
  /** The black cover glass. */
  glass: THREE.MeshPhysicalMaterial;
  /** Same glass for the flat frame that rounds the picture's corners. */
  mask: THREE.MeshPhysicalMaterial;
  /** Frosted rear glass. */
  rear: THREE.MeshPhysicalMaterial;
  /** The raised camera plateau, glossier than the glass around it. */
  plateau: THREE.MeshPhysicalMaterial;
  /** Black plastic and rubber. */
  dark: THREE.MeshStandardMaterial;
  /** Coated camera glass. */
  lens: THREE.MeshPhysicalMaterial;
  /** Black keycaps. */
  keys: THREE.MeshStandardMaterial;
  /** Specular-only layer that sits on the display. */
  reflection: THREE.MeshStandardMaterial;
  darkChrome: boolean;
  frameColor: string;
}

function makeMaterials(spec: MaterialSpec, internal: THREE.Texture[]): Materials {
  const grain = grainTexture();
  const rearGradient = rearGradientTexture();
  internal.push(grain, rearGradient);
  return {
    frame: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.color),
      metalness: spec.metalness,
      roughness: spec.roughness,
      roughnessMap: grain,
      clearcoat: spec.clearcoat,
      clearcoatRoughness: spec.clearcoatRoughness,
      envMapIntensity: 1.0,
    }),
    polished: new THREE.MeshStandardMaterial({
      color: new THREE.Color("#c9cacd"),
      metalness: 1,
      roughness: 0.16,
      envMapIntensity: 1.3,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#020203"),
      metalness: 0,
      roughness: 0.07,
      clearcoat: 1,
      clearcoatRoughness: 0.035,
      envMapIntensity: 1.35,
    }),
    mask: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#020203"),
      metalness: 0,
      roughness: 0.07,
      clearcoat: 1,
      clearcoatRoughness: 0.035,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide,
    }),
    rear: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.back),
      map: rearGradient,
      metalness: 0.45,
      roughness: 0.22,
      clearcoat: 0.8,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.7,
    }),
    plateau: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.back).multiplyScalar(0.92),
      metalness: 0.15,
      roughness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.2,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: new THREE.Color("#09090b"),
      metalness: 0.2,
      roughness: 0.55,
      envMapIntensity: 0.6,
    }),
    lens: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#07080f"),
      metalness: 0.25,
      roughness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      iridescence: 1,
      iridescenceIOR: 1.7,
      iridescenceThicknessRange: [140, 480],
      envMapIntensity: 1.6,
    }),
    keys: new THREE.MeshStandardMaterial({
      color: new THREE.Color("#111215"),
      metalness: 0.12,
      roughness: 0.52,
      envMapIntensity: 0.9,
    }),
    reflection: new THREE.MeshStandardMaterial({
      color: new THREE.Color("#000000"),
      metalness: 0,
      roughness: 0.14,
      envMapIntensity: 0.2,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    }),
    darkChrome: spec.dark,
    frameColor: spec.color,
  };
}

/* ───────────────────────── shared parts ───────────────────────── */

function layerOffset(material: THREE.Material, layer: number): void {
  material.polygonOffset = true;
  material.polygonOffsetFactor = -layer;
  material.polygonOffsetUnits = -layer * 2;
}

function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(x, y, z);
  return result;
}

interface DisplayOptions {
  /** Outer cover-glass outline. */
  outerWidth: number;
  outerHeight: number;
  outerRadius: number;
  /** Where the glass surface sits, in the parent's space. */
  centerX: number;
  centerY: number;
  surfaceZ: number;
  /** Add the specular reflection layer and glare sweep. */
  glassy?: boolean;
  /** Shifts the lit picture inside the glass, for a thin top bezel and a wider chin. */
  screenOffsetY?: number;
}

/**
 * Display stack, from the inside out: black cover glass, the picture plane, a
 * frame that rounds the picture's corners, then the reflection and glare.
 */
function addDisplay(
  parent: THREE.Object3D,
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
  options: DisplayOptions,
  internal: THREE.Texture[],
): ScreenSurface {
  const {
    outerWidth,
    outerHeight,
    outerRadius,
    centerX,
    centerY,
    surfaceZ,
    glassy = true,
    screenOffsetY = 0,
  } = options;
  const width = spec.screen.width;
  const height = spec.screen.height;

  const glass = mesh(
    roundedSlab(outerWidth, outerHeight, 0.016, outerRadius, 0.0055, {
      backCap: false,
      cornerSegments: 24,
      edgeSegments: 5,
    }),
    materials.glass,
    centerX,
    centerY,
    surfaceZ - 0.008,
  );
  parent.add(glass);

  const anchor = new THREE.Group();
  anchor.position.set(centerX, centerY, surfaceZ);
  parent.add(anchor);

  const displayMaterial = new THREE.MeshBasicMaterial({
    color: "#ffffff",
    toneMapped: false,
    map: null,
  });
  layerOffset(displayMaterial, 1);
  const display = new THREE.Mesh(
    roundedPlane(width, height, spec.screenRadius, 24),
    displayMaterial,
  );
  display.position.set(0, screenOffsetY, 0.0008);
  // Drawn first so the glass behind it is rejected by the depth test instead of shaded.
  display.renderOrder = -1;
  anchor.add(display);

  const mask = mesh(
    roundedFrame(
      outerWidth - 0.004,
      outerHeight - 0.004,
      Math.max(0.01, outerRadius - 0.002),
      width,
      height,
      spec.screenRadius,
      28,
      screenOffsetY,
    ),
    materials.mask,
    0,
    0,
    0.0014,
  );
  anchor.add(mask);

  let glare: ScreenSurface["glare"] = null;
  if (glassy) {
    const layer = mesh(
      roundedPlane(width, height, spec.screenRadius, 24),
      materials.reflection,
      0,
      screenOffsetY,
      0.0021,
    );
    layer.renderOrder = 4;
    anchor.add(layer);

    const texture = glareTexture();
    internal.push(texture);
    const glareMaterial = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      opacity: 0.2,
    });
    layerOffset(glareMaterial, 3);
    glare = new THREE.Mesh(roundedPlane(width, height, spec.screenRadius, 24), glareMaterial);
    glare.position.set(0, screenOffsetY, 0.0028);
    glare.renderOrder = 5;
    anchor.add(glare);
  }

  return {
    mesh: display as ScreenSurface["mesh"],
    width,
    height,
    variant,
    texture: null,
    homeY: screenOffsetY,
    glare,
    owner: parent,
  };
}

function pillButton(
  length: number,
  thick: number,
  protrude: number,
  side: 1 | -1,
  y: number,
  bodyWidth: number,
  material: THREE.Material,
): THREE.Mesh {
  const geometry = roundedSlab(thick, length, protrude, thick * 0.48, protrude * 0.42, {
    cornerSegments: 8,
    edgeSegments: 3,
  });
  geometry.rotateY((Math.PI / 2) * side);
  return mesh(geometry, material, side * (bodyWidth / 2 - protrude / 2 + 0.006), y, 0);
}

function lensAssembly(
  materials: Materials,
  radius: number,
  height: number,
): THREE.Group {
  const group = new THREE.Group();
  group.add(mesh(barrelGeometry(radius, height, radius * 0.1, 56), materials.polished));
  group.add(mesh(new THREE.CircleGeometry(radius * 0.77, 48), materials.glass, 0, 0, height + 0.0006));
  const coating = mesh(
    new THREE.CircleGeometry(radius * 0.66, 48),
    materials.lens,
    0,
    0,
    height + 0.0012,
  );
  group.add(coating);
  group.add(
    mesh(new THREE.RingGeometry(radius * 0.38, radius * 0.46, 40), materials.polished, 0, 0, height + 0.0018),
  );
  group.add(mesh(new THREE.CircleGeometry(radius * 0.27, 32), materials.lens, 0, 0, height + 0.0024));
  return group;
}

/** A small recessed hole or slot, drawn as a black flat shape. */
function slot(
  materials: Materials,
  width: number,
  height: number,
  radius: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  return mesh(roundedPlane(width, height, radius, 8), materials.dark, x, y, z);
}

function addBottomEdge(
  group: THREE.Group,
  materials: Materials,
  bodyHeight: number,
  portHalf: number,
  holes: number,
): void {
  const y = -bodyHeight / 2 - 0.0012;
  const port = slot(materials, 0.17, 0.05, 0.024, 0, 0, 0);
  port.rotation.x = Math.PI / 2;
  port.position.set(0, y, 0);
  group.add(port);
  for (const side of [-1, 1]) {
    for (let i = 0; i < holes; i++) {
      const hole = slot(materials, 0.02, 0.02, 0.01, 0, 0, 0);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(side * (portHalf + i * 0.052), y, 0);
      group.add(hole);
    }
  }
}

/* ───────────────────────── phone ───────────────────────── */

function buildPhone(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
  internal: THREE.Texture[],
): Built {
  const group = new THREE.Group();
  const { width, height, depth, radius } = spec.body;
  const half = depth / 2;
  const edge = 0.02;

  group.add(
    mesh(roundedSlab(width, height, depth, radius, edge, { cornerSegments: 30, edgeSegments: 8 }), materials.frame),
  );

  const inset = 0.024;
  const screens = [
    addDisplay(
      group,
      spec,
      materials,
      variant,
      {
        outerWidth: width - inset * 2,
        outerHeight: height - inset * 2,
        outerRadius: radius - inset,
        centerX: 0,
        centerY: 0,
        surfaceZ: half + 0.004,
      },
      internal,
    ),
  ];

  // Dynamic island with its sensors.
  const islandY = spec.screen.height / 2 - 0.075;
  const islandZ = half + 0.004 + 0.0016;
  group.add(mesh(roundedPlane(0.4, 0.115, 0.0575, 20), materials.glass, 0, islandY, islandZ));
  group.add(mesh(new THREE.CircleGeometry(0.021, 24), materials.lens, 0.12, islandY, islandZ + 0.0006));
  group.add(mesh(new THREE.CircleGeometry(0.008, 16), materials.dark, -0.1, islandY, islandZ + 0.0006));

  // Side hardware: action button, volume pair, power.
  group.add(pillButton(0.1, 0.07, 0.03, -1, 0.82, width, materials.frame));
  group.add(pillButton(0.2, 0.07, 0.03, -1, 0.52, width, materials.frame));
  group.add(pillButton(0.2, 0.07, 0.03, -1, 0.24, width, materials.frame));
  group.add(pillButton(0.4, 0.07, 0.03, 1, 0.5, width, materials.frame));
  addBottomEdge(group, materials, height, 0.16, 5);

  // Frosted rear glass and the camera plateau.
  const rearZ = -(half + 0.004);
  const rear = roundedSlab(width - inset * 2, height - inset * 2, 0.016, radius - inset, 0.0055, {
    backCap: false,
    cornerSegments: 24,
  });
  rear.rotateY(Math.PI);
  group.add(mesh(rear, materials.rear, 0, 0, rearZ + 0.008));

  const plateauX = 0.33;
  const plateauY = height / 2 - 0.5;
  const plateau = roundedSlab(0.67, 0.67, 0.026, 0.16, 0.009, { backCap: false, cornerSegments: 20 });
  plateau.rotateY(Math.PI);
  group.add(mesh(plateau, materials.plateau, plateauX, plateauY, rearZ - 0.013));
  const topZ = rearZ - 0.026;
  const lensOffsets: Array<[number, number]> = [
    [-0.17, 0.17],
    [-0.17, -0.17],
    [0.17, 0],
  ];
  for (const [ox, oy] of lensOffsets) {
    const lens = lensAssembly(materials, 0.118, 0.03);
    lens.rotation.y = Math.PI;
    lens.position.set(plateauX + ox * -1, plateauY + oy, topZ);
    group.add(lens);
  }
  const flash = mesh(new THREE.CircleGeometry(0.036, 28), materials.lens, 0, 0, 0);
  flash.rotation.y = Math.PI;
  flash.position.set(plateauX - 0.2, plateauY + 0.225, topZ - 0.0006);
  group.add(flash);
  const lidar = mesh(new THREE.CircleGeometry(0.034, 28), materials.dark, 0, 0, 0);
  lidar.rotation.y = Math.PI;
  lidar.position.set(plateauX - 0.2, plateauY - 0.24, topZ - 0.0006);
  group.add(lidar);
  const mic = mesh(new THREE.CircleGeometry(0.012, 16), materials.dark, 0, 0, 0);
  mic.rotation.y = Math.PI;
  mic.position.set(plateauX - 0.04, plateauY + 0.27, topZ - 0.0006);
  group.add(mic);

  return { group, screens, lid: null };
}

/* ───────────────────────── tablet ───────────────────────── */

function buildTablet(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
  internal: THREE.Texture[],
): Built {
  const group = new THREE.Group();
  const { width, height, depth, radius } = spec.body;
  const half = depth / 2;

  group.add(
    mesh(roundedSlab(width, height, depth, radius, 0.014, { cornerSegments: 26, edgeSegments: 7 }), materials.frame),
  );

  const inset = 0.016;
  const screens = [
    addDisplay(
      group,
      spec,
      materials,
      variant,
      {
        outerWidth: width - inset * 2,
        outerHeight: height - inset * 2,
        outerRadius: radius - inset,
        centerX: 0,
        centerY: 0,
        surfaceZ: half + 0.0035,
      },
      internal,
    ),
  ];

  // Front camera and sensor sit in the top bezel.
  const cameraY = height / 2 - 0.04;
  const cameraZ = half + 0.0035 + 0.0018;
  group.add(mesh(new THREE.CircleGeometry(0.0125, 24), materials.lens, 0, cameraY, cameraZ));
  group.add(mesh(new THREE.CircleGeometry(0.005, 12), materials.lens, 0.045, cameraY, cameraZ));

  group.add(pillButton(0.2, 0.05, 0.028, -1, height / 2 - 0.34, width, materials.frame));
  group.add(pillButton(0.34, 0.05, 0.028, 1, height / 2 - 0.5, width, materials.frame));
  addBottomEdge(group, materials, height, 0.16, 4);

  const rearZ = -(half + 0.0035);
  const rear = roundedSlab(width - inset * 2, height - inset * 2, 0.014, radius - inset, 0.005, {
    backCap: false,
    cornerSegments: 22,
  });
  rear.rotateY(Math.PI);
  group.add(mesh(rear, materials.rear, 0, 0, rearZ + 0.007));
  const plateau = roundedSlab(0.36, 0.36, 0.02, 0.09, 0.007, { backCap: false, cornerSegments: 18 });
  plateau.rotateY(Math.PI);
  group.add(mesh(plateau, materials.plateau, 0.78, height / 2 - 0.26, rearZ - 0.01));
  const lens = lensAssembly(materials, 0.095, 0.024);
  lens.rotation.y = Math.PI;
  lens.position.set(0.8, height / 2 - 0.26, rearZ - 0.02);
  group.add(lens);

  return { group, screens, lid: null };
}

/* ───────────────────────── laptop ───────────────────────── */

const KEY_ROWS: number[][] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.15],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1.8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.2],
  [2.3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.4, 1.4],
  [1, 1, 1, 1.3, 5.1, 1.3, 1, 0.9, 0.9, 0.9],
];

function buildKeyboard(materials: Materials, width: number): THREE.Group {
  const group = new THREE.Group();
  const gap = 0.026;
  const heights = [0.115, 0.17, 0.17, 0.17, 0.17, 0.17];
  const total = heights.reduce((sum, value) => sum + value, 0) + gap * (heights.length - 1);
  const byWidth = new Map<string, { width: number; height: number; spots: Array<[number, number]> }>();
  let y = total / 2;
  KEY_ROWS.forEach((row, rowIndex) => {
    const weights = row.reduce((sum, value) => sum + value, 0);
    const rowWidth = width;
    const usable = rowWidth - gap * (row.length - 1);
    let x = -rowWidth / 2;
    const rowHeight = heights[rowIndex];
    for (const weight of row) {
      const keyWidth = (usable * weight) / weights;
      const key = `${keyWidth.toFixed(4)}:${rowHeight}`;
      const entry = byWidth.get(key) ?? { width: keyWidth, height: rowHeight, spots: [] };
      entry.spots.push([x + keyWidth / 2, y - rowHeight / 2]);
      byWidth.set(key, entry);
      x += keyWidth + gap;
    }
    y -= rowHeight + gap;
  });

  const matrix = new THREE.Matrix4();
  for (const entry of byWidth.values()) {
    const geometry = roundedSlab(entry.width, entry.height, 0.03, Math.min(0.03, entry.height * 0.22), 0.009, {
      cornerSegments: 5,
      edgeSegments: 3,
      backCap: false,
    });
    geometry.rotateX(-Math.PI / 2);
    const instances = new THREE.InstancedMesh(geometry, materials.keys, entry.spots.length);
    entry.spots.forEach(([sx, sy], index) => {
      matrix.makeTranslation(sx, 0, -sy);
      instances.setMatrixAt(index, matrix);
    });
    instances.instanceMatrix.needsUpdate = true;
    group.add(instances);
  }
  return group;
}

function buildLaptop(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
  internal: THREE.Texture[],
): Built {
  const group = new THREE.Group();
  const width = spec.body.width;
  const baseDepth = 2.5;
  const baseThick = 0.1;

  const baseGeometry = roundedSlab(width, baseDepth, baseThick, 0.11, 0.024, {
    cornerSegments: 22,
    edgeSegments: 6,
  });
  baseGeometry.rotateX(-Math.PI / 2);
  group.add(mesh(baseGeometry, materials.frame));
  const deckY = baseThick / 2;

  // Keyboard well, keys and trackpad.
  const wellWidth = 3.14;
  const wellDepth = 1.17;
  const wellZ = -0.46;
  const wellGeometry = roundedPlane(wellWidth + 0.06, wellDepth + 0.06, 0.04, 12);
  wellGeometry.rotateX(-Math.PI / 2);
  group.add(mesh(wellGeometry, materials.dark, 0, deckY + 0.0006, wellZ));
  const keyboard = buildKeyboard(materials, wellWidth);
  keyboard.position.set(0, deckY + 0.0006 + 0.015, wellZ);
  group.add(keyboard);

  const speakers = speakerTexture();
  internal.push(speakers);
  const speakerMaterial = new THREE.MeshBasicMaterial({
    map: speakers,
    transparent: true,
    toneMapped: false,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  for (const side of [-1, 1]) {
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.62), speakerMaterial);
    grille.rotation.x = -Math.PI / 2;
    grille.position.set(side * (wellWidth / 2 + 0.2), deckY + 0.0008, wellZ - 0.15);
    group.add(grille);
  }

  const trackpadGeometry = roundedSlab(1.28, 0.84, 0.006, 0.05, 0.002, { backCap: false, cornerSegments: 10 });
  trackpadGeometry.rotateX(-Math.PI / 2);
  group.add(mesh(trackpadGeometry, materials.frame, 0, deckY + 0.0005, 0.76));

  // Side ports.
  const portGroups: Array<{ side: 1 | -1; items: Array<[number, number]> }> = [
    { side: -1, items: [[0.26, 0.16], [0.56, 0.16], [0.86, 0.1]] },
    { side: 1, items: [[0.3, 0.16], [0.62, 0.16]] },
  ];
  for (const { side, items } of portGroups) {
    for (const [zOffset, length] of items) {
      const port = slot(materials, length, 0.036, 0.017, 0, 0, 0);
      port.rotation.y = (Math.PI / 2) * side;
      port.position.set(side * (width / 2 + 0.0012), 0, -baseDepth / 2 + 0.2 + zOffset * 1.9);
      group.add(port);
    }
  }

  // Hinge and lid.
  const hingeZ = -baseDepth / 2 + 0.07;
  const hinge = mesh(
    new THREE.CylinderGeometry(0.05, 0.05, width - 0.6, 24),
    materials.dark,
    0,
    deckY + 0.012,
    hingeZ,
  );
  hinge.rotation.z = Math.PI / 2;
  group.add(hinge);

  const lid = new THREE.Group();
  lid.position.set(0, deckY + 0.04, hingeZ);
  group.add(lid);

  const lidHeight = 2.34;
  const lidThick = 0.07;
  lid.add(
    mesh(
      roundedSlab(width, lidHeight, lidThick, 0.1, 0.02, { cornerSegments: 22, edgeSegments: 6 }),
      materials.frame,
      0,
      lidHeight / 2,
      0,
    ),
  );

  const inset = 0.022;
  const screenCenter = lidHeight - 0.075 - spec.screen.height / 2;
  const screens = [
    addDisplay(
      lid,
      spec,
      materials,
      variant,
      {
        outerWidth: width - inset * 2,
        outerHeight: lidHeight - inset * 2,
        outerRadius: 0.085,
        centerX: 0,
        centerY: lidHeight / 2,
        surfaceZ: lidThick / 2 + 0.0035,
        screenOffsetY: screenCenter - lidHeight / 2,
      },
      internal,
    ),
  ];

  const notchZ = lidThick / 2 + 0.0035 + 0.0016;
  const notchTop = screenCenter + spec.screen.height / 2;
  lid.add(mesh(roundedPlane(0.4, 0.1, 0.034, 14), materials.glass, 0, notchTop - 0.025, notchZ));
  lid.add(mesh(new THREE.CircleGeometry(0.0125, 20), materials.lens, 0, notchTop - 0.025, notchZ + 0.0006));
  lid.add(mesh(new THREE.CircleGeometry(0.0045, 12), materials.dark, 0.06, notchTop - 0.025, notchZ + 0.0006));

  const lidState: LidState = { group: lid, angle: 1.24, velocity: 0 };
  lid.rotation.x = lidState.angle;

  return { group, screens, lid: lidState };
}

/* ───────────────────────── browser ───────────────────────── */

function buildBrowser(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
  internal: THREE.Texture[],
): Built {
  const group = new THREE.Group();
  const { width, height, depth, radius } = spec.body;
  const half = depth / 2;

  const body = new THREE.MeshPhysicalMaterial({
    color: materials.darkChrome ? "#17181b" : "#f4f1e9",
    metalness: 0,
    roughness: 0.38,
    clearcoat: 0.5,
    clearcoatRoughness: 0.25,
    envMapIntensity: 0.9,
  });
  group.add(mesh(roundedSlab(width, height, depth, radius, 0.02, { cornerSegments: 22 }), body));

  const chrome = chromeTexture(materials.darkChrome);
  internal.push(chrome);
  const chromeMaterial = new THREE.MeshBasicMaterial({ map: chrome, toneMapped: false });
  layerOffset(chromeMaterial, 1);
  const barHeight = 0.368;
  const bar = new THREE.Mesh(
    topRoundedPlane(width - 0.016, barHeight, radius - 0.008, 18),
    chromeMaterial,
  );
  bar.position.set(0, height / 2 - 0.008 - barHeight / 2, half + 0.0012);
  group.add(bar);

  const anchor = new THREE.Group();
  anchor.position.set(0, -0.13, half + 0.0012);
  group.add(anchor);
  const displayMaterial = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false, map: null });
  layerOffset(displayMaterial, 1);
  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.screen.width, spec.screen.height),
    displayMaterial,
  );
  anchor.add(display);

  return {
    group,
    screens: [
      {
        mesh: display as ScreenSurface["mesh"],
        width: spec.screen.width,
        height: spec.screen.height,
        variant,
        texture: null,
        homeY: 0,
        glare: null,
        owner: group,
      },
    ],
    lid: null,
  };
}

/* ───────────────────────── card ───────────────────────── */

function buildCard(
  spec: DeviceSpec,
  materials: Materials,
  variant: ScreenVariant,
  internal: THREE.Texture[],
): Built {
  const group = new THREE.Group();
  const { width, height, depth, radius } = spec.body;
  const half = depth / 2;
  group.add(
    mesh(roundedSlab(width, height, depth, radius, 0.016, { cornerSegments: 26, edgeSegments: 7 }), materials.frame),
  );
  const inset = 0.02;
  const screens = [
    addDisplay(
      group,
      spec,
      materials,
      variant,
      {
        outerWidth: width - inset * 2,
        outerHeight: height - inset * 2,
        outerRadius: radius - inset,
        centerX: 0,
        centerY: 0,
        surfaceZ: half + 0.0035,
      },
      internal,
    ),
  ];
  return { group, screens, lid: null };
}

/* ───────────────────────── assembly ───────────────────────── */

export function buildDevice(
  spec: DeviceSpec,
  material: MaterialSpec,
  variant: ScreenVariant,
): BuiltDevice {
  const internal: THREE.Texture[] = [];
  const materials = makeMaterials(material, internal);
  let built: Built;
  switch (spec.family) {
    case "phone":
      built = buildPhone(spec, materials, variant, internal);
      break;
    case "tablet":
      built = buildTablet(spec, materials, variant, internal);
      break;
    case "laptop":
      built = buildLaptop(spec, materials, variant, internal);
      break;
    case "browser":
      built = buildBrowser(spec, materials, variant, internal);
      break;
    default:
      built = buildCard(spec, materials, variant, internal);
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
