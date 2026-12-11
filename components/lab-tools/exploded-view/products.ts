import * as THREE from "three";
import type { BuiltinProductId, PartSpec, ProductMeta } from "./types";

export interface BuiltPart {
  spec: PartSpec;
  object: THREE.Group;
  restPosition: THREE.Vector3;
}

export interface BuiltProduct {
  id: BuiltinProductId;
  name: string;
  root: THREE.Group;
  parts: BuiltPart[];
  defaultCamera: ProductMeta["defaultCamera"];
  shadowY: number;
  shadowScale: number;
}

export const PRODUCT_CATALOG: Record<BuiltinProductId, ProductMeta> = {
  chronograph: {
    id: "chronograph",
    name: "Chronograph",
    subtitle: "Calibre 04 mechanical watch · 23 parts",
    partCountHint: 23,
    defaultCamera: { azimuth: 0.58, elevation: 0.24, distance: 8.4, targetY: 0 },
  },
  switch: {
    id: "switch",
    name: "Switch",
    subtitle: "Tactile MX mechanical switch · 11 parts",
    partCountHint: 11,
    defaultCamera: { azimuth: 0.62, elevation: 0.28, distance: 6.8, targetY: 0.1 },
  },
  lamp: {
    id: "lamp",
    name: "Lamp",
    subtitle: "Articulated studio desk lamp · 12 parts",
    partCountHint: 12,
    defaultCamera: { azimuth: 0.56, elevation: 0.22, distance: 7.6, targetY: 0.1 },
  },
};

/* ───────────────────────── Procedural Textures ───────────────────────── */

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  srgb = true,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBrushedMetalTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#888888";
      ctx.fillRect(0, 0, w, h);
      let seed = 42;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 0xffffffff;
      };
      for (let y = 0; y < h; y++) {
        const v = Math.floor(110 + rand() * 50);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, w, 1);
      }
    },
    false,
  );
}

function makeGenevaStripesTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#a8abb2";
      ctx.fillRect(0, 0, w, h);
      const bands = 10;
      const bw = w / bands;
      for (let i = 0; i < bands; i++) {
        const g = ctx.createLinearGradient(i * bw, 0, (i + 1) * bw, 0);
        g.addColorStop(0, "#7f838b");
        g.addColorStop(0.5, "#d8dce3");
        g.addColorStop(1, "#7b7f88");
        ctx.fillStyle = g;
        ctx.fillRect(i * bw, 0, bw, h);
      }
    },
    true,
  );
}

function makeWatchDialTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx) => {
      ctx.scale(0.5, 0.5);
      const w = 1024;
      const h = 1024;
      const cx = w / 2;
      const cy = h / 2;
      const r = w * 0.48;

      // Deep anthracite sunburst
      const grad = ctx.createRadialGradient(cx - r * 0.15, cy - r * 0.15, r * 0.05, cx, cy, r);
      grad.addColorStop(0, "#272a33");
      grad.addColorStop(0.65, "#15171d");
      grad.addColorStop(1, "#0d0e12");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle concentric micro-grooves
      ctx.strokeStyle = "rgba(255,255,255,0.03)";
      ctx.lineWidth = 1;
      for (let rad = r * 0.12; rad < r * 0.96; rad += 8) {
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Outer minute track
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const isHour = i % 5 === 0;
        const r0 = isHour ? r * 0.78 : r * 0.87;
        const r1 = r * 0.93;
        ctx.strokeStyle = isHour ? "#e8e6de" : "rgba(232,230,222,0.45)";
        ctx.lineWidth = isHour ? 7 : 2.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();

        // Acid-yellow accent dot at 12 o'clock
        if (i === 0) {
          ctx.fillStyle = "#e5e94b";
          ctx.beginPath();
          ctx.arc(cx, cy - r * 0.72, 11, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Brand & calibre markings
      ctx.fillStyle = "#f2f1ea";
      ctx.font = "700 38px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("LAB · 04", cx, cy - r * 0.42);

      ctx.fillStyle = "rgba(242,241,234,0.58)";
      ctx.font = "500 20px monospace";
      ctx.fillText("CHRONOGRAPH", cx, cy - r * 0.32);

      ctx.fillStyle = "rgba(242,241,234,0.42)";
      ctx.font = "500 17px monospace";
      ctx.fillText("AUTOMATIC · 28,800 VPH", cx, cy + r * 0.74);
    },
    true,
  );
}

function makeSubdialTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const r = w * 0.46;
      ctx.fillStyle = "#101217";
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1.5;
      for (let rad = 16; rad < r; rad += 8) {
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const major = i % 3 === 0;
        ctx.strokeStyle = major ? "#f0efe8" : "rgba(240,239,232,0.45)";
        ctx.lineWidth = major ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * (major ? 0.68 : 0.78), cy + Math.sin(a) * r * (major ? 0.68 : 0.78));
        ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
        ctx.stroke();
      }
    },
    true,
  );
}

function makeKeycapTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#262830");
      grad.addColorStop(1, "#191b21");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle top dish highlight
      const dish = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.44);
      dish.addColorStop(0, "rgba(255,255,255,0.04)");
      dish.addColorStop(1, "rgba(0,0,0,0.18)");
      ctx.fillStyle = dish;
      ctx.fillRect(0, 0, w, h);

      // Primary legend
      ctx.fillStyle = "#f2f1e8";
      ctx.font = "800 170px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("E", 92, 76);

      // Acid-yellow sub-legend
      ctx.fillStyle = "#e5e94b";
      ctx.font = "600 34px monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText("MX-01", w - 84, h - 78);
    },
    true,
  );
}

export function makeContactShadowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.48);
      grad.addColorStop(0, "rgba(0, 0, 0, 0.58)");
      grad.addColorStop(0.45, "rgba(0, 0, 0, 0.24)");
      grad.addColorStop(0.78, "rgba(0, 0, 0, 0.06)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    true,
  );
}

/* ───────────────────────── Geometry Helpers ───────────────────────── */

function createGearGeometry(
  teeth: number,
  outerRadius: number,
  rootRadius: number,
  holeRadius: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.46;
    const a3 = a0 + step * 0.64;

    const x0 = Math.cos(a0) * rootRadius;
    const y0 = Math.sin(a0) * rootRadius;
    if (i === 0) shape.moveTo(x0, y0);
    else shape.lineTo(x0, y0);

    shape.lineTo(Math.cos(a1) * outerRadius, Math.sin(a1) * outerRadius);
    shape.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
    shape.lineTo(Math.cos(a3) * rootRadius, Math.sin(a3) * rootRadius);
  }
  shape.closePath();

  if (holeRadius > 0.005) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, holeRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: Math.min(0.008, depth * 0.22),
    bevelThickness: Math.min(0.008, depth * 0.22),
  });
  geo.center();
  return geo;
}

function createRingGeometry(
  outerR: number,
  innerR: number,
  depth: number,
  bevel = 0.014,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 56,
    bevelEnabled: bevel > 0,
    bevelSegments: 3,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.center();
  return geo;
}

class HelixCurve extends THREE.Curve<THREE.Vector3> {
  private radius: number;
  private height: number;
  private turns: number;

  constructor(radius: number, height: number, turns: number) {
    super();
    this.radius = radius;
    this.height = height;
    this.turns = turns;
  }

  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * Math.PI * 2 * this.turns;
    return target.set(
      Math.cos(angle) * this.radius,
      (t - 0.5) * this.height,
      Math.sin(angle) * this.radius,
    );
  }
}

/* ───────────────────────── 1. Chronograph Watch (23 parts) ───────────────────────── */

function buildChronograph(): BuiltProduct {
  const root = new THREE.Group();
  const parts: BuiltPart[] = [];

  const brushedTex = makeBrushedMetalTexture();
  const genevaTex = makeGenevaStripesTexture();
  const dialTex = makeWatchDialTexture();
  const subdialTex = makeSubdialTexture();

  const matTitanium = new THREE.MeshPhysicalMaterial({
    color: "#c6cad2",
    metalness: 0.92,
    roughness: 0.26,
    roughnessMap: brushedTex,
    clearcoat: 0.25,
    clearcoatRoughness: 0.22,
  });
  const matPolishedSteel = new THREE.MeshPhysicalMaterial({
    color: "#e6e9ef",
    metalness: 0.96,
    roughness: 0.12,
    clearcoat: 0.5,
  });
  const matCeramicDark = new THREE.MeshPhysicalMaterial({
    color: "#1b1d23",
    metalness: 0.25,
    roughness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const matBrass = new THREE.MeshPhysicalMaterial({
    color: "#d8b268",
    metalness: 0.92,
    roughness: 0.22,
    clearcoat: 0.2,
  });
  const matRoseGold = new THREE.MeshPhysicalMaterial({
    color: "#d49a74",
    metalness: 0.9,
    roughness: 0.2,
  });
  const matRuby = new THREE.MeshPhysicalMaterial({
    color: "#e0245e",
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1.0,
    emissive: "#5c0822",
    emissiveIntensity: 0.55,
  });
  const matMovementPlate = new THREE.MeshPhysicalMaterial({
    map: genevaTex,
    color: "#d2d6de",
    metalness: 0.88,
    roughness: 0.3,
  });
  const matDial = new THREE.MeshPhysicalMaterial({
    map: dialTex,
    metalness: 0.35,
    roughness: 0.42,
    clearcoat: 0.2,
  });
  const matSubdial = new THREE.MeshPhysicalMaterial({
    map: subdialTex,
    metalness: 0.3,
    roughness: 0.45,
  });
  const matAccent = new THREE.MeshPhysicalMaterial({
    color: "#e5e94b",
    metalness: 0.2,
    roughness: 0.28,
    emissive: "#595c14",
    emissiveIntensity: 0.35,
  });
  const matSapphire = new THREE.MeshPhysicalMaterial({
    color: "#d4e4ff",
    metalness: 0.06,
    roughness: 0.04,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    ior: 1.77,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.2,
  });
  const matStrap = new THREE.MeshPhysicalMaterial({
    color: "#22252d",
    metalness: 0.15,
    roughness: 0.58,
    clearcoat: 0.1,
  });

  const addPart = (spec: PartSpec, build: (g: THREE.Group) => void, rest: [number, number, number] = [0, 0, 0]) => {
    const g = new THREE.Group();
    g.name = spec.id;
    g.position.set(rest[0], rest[1], rest[2]);
    build(g);
    root.add(g);
    parts.push({ spec, object: g, restPosition: new THREE.Vector3(...rest) });
  };

  // 1. Exhibition Caseback
  addPart(
    {
      id: "case-back",
      label: "Exhibition Caseback",
      detail: "Screw-down Grade 5 titanium ring with flat sapphire exhibition window.",
      material: "Titanium + Sapphire",
      dir: [0, 0, -1],
      distance: 2.35,
      order: 9,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const ring = new THREE.Mesh(createRingGeometry(1.06, 0.78, 0.09, 0.018), matTitanium);
      g.add(ring);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.79, 0.035, 48), matSapphire);
      glass.rotation.x = Math.PI / 2;
      g.add(glass);
    },
    [0, 0, -0.34],
  );

  // 2. Oscillating Rotor
  addPart(
    {
      id: "rotor",
      label: "Skeleton Rotor",
      detail: "Bi-directional tungsten-rimmed winding weight on ceramic ball bearings.",
      material: "Brushed Brass",
      dir: [0, 0, -1],
      distance: 1.9,
      order: 8,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, 0.74, -Math.PI * 0.88, -Math.PI * 0.12, false);
      shape.lineTo(0.16, -0.05);
      shape.absarc(0, 0, 0.16, 0, Math.PI * 2, false);
      shape.closePath();
      const body = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 }),
        matBrass,
      );
      body.geometry.center();
      body.position.y = -0.22;
      g.add(body);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 28), matPolishedSteel);
      hub.rotation.x = Math.PI / 2;
      g.add(hub);
    },
    [0, 0, -0.24],
  );

  // 3. Movement Mainplate
  addPart(
    {
      id: "movement-plate",
      label: "Calibre Mainplate",
      detail: "Rhodium-plated brass bridge finished with vertical Cotes de Geneve.",
      material: "Rhodium Brass",
      dir: [0, 0, -1],
      distance: 1.45,
      order: 7,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.08, 56), matMovementPlate);
      plate.rotation.x = Math.PI / 2;
      g.add(plate);
      // 3 jewel chatons
      for (const [jx, jy] of [[-0.28, 0.25], [0.32, 0.18], [0.0, -0.32]]) {
        const jewel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.095, 20), matRuby);
        jewel.rotation.x = Math.PI / 2;
        jewel.position.set(jx, jy, 0);
        g.add(jewel);
      }
    },
    [0, 0, -0.15],
  );

  // 4. Mainspring Barrel
  addPart(
    {
      id: "mainspring-barrel",
      label: "Mainspring Barrel",
      detail: "68-hour power reserve drum housing a high-torque alloy mainspring.",
      material: "Machined Brass",
      dir: [-0.22, 0.18, -0.95],
      distance: 1.15,
      order: 6,
      preferredSide: -1,
      showLabel: false,
    },
    (g) => {
      const gear = new THREE.Mesh(createGearGeometry(28, 0.34, 0.29, 0.08, 0.065), matBrass);
      g.add(gear);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.085, 32), matPolishedSteel);
      cap.rotation.x = Math.PI / 2;
      g.add(cap);
    },
    [-0.28, 0.26, -0.07],
  );

  // 5. Center Gear Train
  addPart(
    {
      id: "gear-train-center",
      label: "Center Wheel",
      detail: "Primary drive wheel transmitting torque from barrel to escapement.",
      material: "Gilded Brass",
      dir: [0, 0, -1],
      distance: 0.92,
      order: 5,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const gear = new THREE.Mesh(createGearGeometry(24, 0.3, 0.25, 0.07, 0.045), matBrass);
      g.add(gear);
      const pinion = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.13, 20), matPolishedSteel);
      pinion.rotation.x = Math.PI / 2;
      g.add(pinion);
    },
    [0.02, 0.0, -0.06],
  );

  // 6. Escape Wheel
  addPart(
    {
      id: "gear-train-escape",
      label: "Escapement Wheel",
      detail: "18-tooth Swiss lever escapement metering energy at 4 Hz.",
      material: "Rose Gold Alloy",
      dir: [0.24, 0.12, -0.96],
      distance: 1.12,
      order: 6,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      const gear = new THREE.Mesh(createGearGeometry(18, 0.23, 0.17, 0.05, 0.04), matRoseGold);
      g.add(gear);
      const ruby = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.07, 16), matRuby);
      ruby.rotation.x = Math.PI / 2;
      g.add(ruby);
    },
    [0.34, 0.18, -0.07],
  );

  // 7. Balance Wheel
  addPart(
    {
      id: "balance-wheel",
      label: "Balance Wheel",
      detail: "Free-sprung Glucydur oscillator with concentric hairspring coil.",
      material: "Gold + Silicon",
      dir: [0.16, -0.22, -0.96],
      distance: 1.24,
      order: 6,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 16, 40), matBrass);
      g.add(rim);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.028), matBrass);
      g.add(bar);
      const spring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.01, 10, 32), matPolishedSteel);
      spring.position.z = 0.025;
      g.add(spring);
      const jewel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 18), matRuby);
      jewel.rotation.x = Math.PI / 2;
      g.add(jewel);
    },
    [0.14, -0.34, -0.08],
  );

  // 8. Middle Case (Anchor = order 0)
  addPart(
    {
      id: "case-middle",
      label: "Titanium Case",
      detail: "CNC-milled 41mm monobloc case with chamfered integrated lugs.",
      material: "Brushed Titanium",
      dir: [0, 0, 0],
      distance: 0,
      order: 0,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const barrel = new THREE.Mesh(createRingGeometry(1.12, 0.9, 0.44, 0.032), matTitanium);
      g.add(barrel);
      // 4 sculpted lugs
      const lugGeo = new THREE.BoxGeometry(0.22, 0.44, 0.28);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const lug = new THREE.Mesh(lugGeo, matTitanium);
          lug.position.set(sx * 0.62, sy * 1.06, -0.04);
          lug.rotation.z = sx * sy * -0.18;
          g.add(lug);
        }
      }
      // Crown guard
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.26), matTitanium);
      guard.position.set(1.12, 0, 0);
      g.add(guard);
    },
    [0, 0, 0],
  );

  // 9. Winding Crown
  addPart(
    {
      id: "crown",
      label: "Knurled Crown",
      detail: "Twin-gasket screw-down winding crown with fluted grip and stem.",
      material: "Polished Steel",
      dir: [1, 0, 0],
      distance: 1.15,
      order: 5,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 16), matPolishedSteel);
      stem.rotation.z = Math.PI / 2;
      stem.position.x = -0.18;
      g.add(stem);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 24), matPolishedSteel);
      head.rotation.z = Math.PI / 2;
      head.position.x = 0.08;
      g.add(head);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 24), matAccent);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = 0.165;
      g.add(cap);
    },
    [1.24, 0, 0],
  );

  // 10. Start/Stop Pusher (2 o'clock)
  addPart(
    {
      id: "pusher-start",
      label: "Start Pusher",
      detail: "Column-wheel chronograph start/stop actuator at 2 o'clock.",
      material: "Polished Steel",
      dir: [0.86, 0.5, 0],
      distance: 0.95,
      order: 4,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 16), matPolishedSteel);
      pin.rotation.z = -Math.PI / 3;
      g.add(pin);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.11, 20), matPolishedSteel);
      cap.rotation.z = -Math.PI / 3;
      cap.position.set(0.1, 0.058, 0);
      g.add(cap);
    },
    [1.04, 0.58, 0],
  );

  // 11. Reset Pusher (4 o'clock)
  addPart(
    {
      id: "pusher-reset",
      label: "Reset Pusher",
      detail: "Flyback zero-reset pusher actuating the heart-cam hammer.",
      material: "Polished Steel",
      dir: [0.86, -0.5, 0],
      distance: 0.95,
      order: 4,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 16), matPolishedSteel);
      pin.rotation.z = Math.PI / 3;
      g.add(pin);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.11, 20), matPolishedSteel);
      cap.rotation.z = Math.PI / 3;
      cap.position.set(0.1, -0.058, 0);
      g.add(cap);
    },
    [1.04, -0.58, 0],
  );

  // 12. Main Dial
  addPart(
    {
      id: "dial",
      label: "Sunburst Dial",
      detail: "Galvanic obsidian brass dial with baton indices and railway track.",
      material: "Galvanic Brass",
      dir: [0, 0, 1],
      distance: 0.72,
      order: 4,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.89, 0.89, 0.04, 64), matDial);
      disc.rotation.x = Math.PI / 2;
      g.add(disc);
    },
    [0, 0, 0.11],
  );

  // 13-15. Three Sub-dials (9, 3, 6 o'clock)
  const subdialDefs: Array<{ id: string; label: string; detail: string; pos: [number, number, number]; handAngle: number }> = [
    {
      id: "subdial-seconds",
      label: "Running Seconds",
      detail: "Recessed 9 o'clock constant-seconds register with concentric guilloche.",
      pos: [-0.42, 0.0, 0.145],
      handAngle: 0.8,
    },
    {
      id: "subdial-minutes",
      label: "30-Min Counter",
      detail: "3 o'clock elapsed chronograph minutes register with instant jump.",
      pos: [0.42, 0.0, 0.145],
      handAngle: -1.1,
    },
    {
      id: "subdial-hours",
      label: "12-Hour Counter",
      detail: "6 o'clock continuous hour totalizer for long-duration timing.",
      pos: [0.0, -0.42, 0.145],
      handAngle: 2.2,
    },
  ];

  subdialDefs.forEach((sd, idx) => {
    addPart(
      {
        id: sd.id,
        label: sd.label,
        detail: sd.detail,
        material: "Guilloche Alloy",
        dir: [sd.pos[0] * 0.25, sd.pos[1] * 0.25, 1],
        distance: 1.02 + idx * 0.06,
        order: 5,
        preferredSide: idx === 0 ? -1 : 1,
        showLabel: false,
      },
      (g) => {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.025, 36), matSubdial);
        disc.rotation.x = Math.PI / 2;
        g.add(disc);
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.014, 12, 36), matPolishedSteel);
        bezel.position.z = 0.012;
        g.add(bezel);
        const needle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.17, 0.012), matPolishedSteel);
        needle.position.set(0, 0.06, 0.022);
        const pivot = new THREE.Group();
        pivot.rotation.z = sd.handAngle;
        pivot.add(needle);
        g.add(pivot);
      },
      sd.pos,
    );
  });

  // 16. Chapter Ring
  addPart(
    {
      id: "chapter-ring",
      label: "Chapter Ring",
      detail: "Angled inner rehaut ring bridging dial edge and sapphire crystal.",
      material: "Anodized Alloy",
      dir: [0, 0, 1],
      distance: 1.24,
      order: 6,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      const ring = new THREE.Mesh(createRingGeometry(0.93, 0.84, 0.065, 0.008), matCeramicDark);
      g.add(ring);
    },
    [0, 0, 0.16],
  );

  // 17. Hour Hand
  addPart(
    {
      id: "hand-hour",
      label: "Hour Hand",
      detail: "Diamond-faceted sword hour hand with Super-LumiNova center channel.",
      material: "Rhodium Steel",
      dir: [0, 0, 1],
      distance: 1.46,
      order: 7,
      preferredSide: -1,
      showLabel: false,
    },
    (g) => {
      const pivot = new THREE.Group();
      pivot.rotation.z = 0.95; // ~10:10 aesthetic
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.48, 0.016), matPolishedSteel);
      blade.position.y = 0.2;
      pivot.add(blade);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20), matPolishedSteel);
      hub.rotation.x = Math.PI / 2;
      pivot.add(hub);
      g.add(pivot);
    },
    [0, 0, 0.19],
  );

  // 18. Minute Hand
  addPart(
    {
      id: "hand-minute",
      label: "Minute Hand",
      detail: "Extended lance minute hand sweeping cleanly to the outer minute track.",
      material: "Rhodium Steel",
      dir: [0, 0, 1],
      distance: 1.66,
      order: 7,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      const pivot = new THREE.Group();
      pivot.rotation.z = -1.02; // ~10:10 aesthetic
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.72, 0.016), matPolishedSteel);
      blade.position.y = 0.31;
      pivot.add(blade);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.034, 20), matPolishedSteel);
      hub.rotation.x = Math.PI / 2;
      pivot.add(hub);
      g.add(pivot);
    },
    [0, 0, 0.215],
  );

  // 19. Chronograph Seconds Hand
  addPart(
    {
      id: "hand-chrono",
      label: "Chronograph Hand",
      detail: "Counterweighted central sweep seconds hand lacquered in acid yellow.",
      material: "Lacquered Steel",
      dir: [0, 0, 1],
      distance: 1.88,
      order: 8,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const pivot = new THREE.Group();
      pivot.rotation.z = -0.18;
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.92, 0.014), matAccent);
      needle.position.y = 0.24;
      pivot.add(needle);
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.018, 20), matAccent);
      tail.rotation.x = Math.PI / 2;
      tail.position.y = -0.22;
      pivot.add(tail);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 20), matAccent);
      cap.rotation.x = Math.PI / 2;
      pivot.add(cap);
      g.add(pivot);
    },
    [0, 0, 0.24],
  );

  // 20. Tachymeter Bezel
  addPart(
    {
      id: "bezel",
      label: "Ceramic Bezel",
      detail: "Scratch-proof matte ceramic tachymeter ring press-fitted to the case.",
      material: "Zirconia Ceramic",
      dir: [0, 0, 1],
      distance: 2.2,
      order: 9,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const ring = new THREE.Mesh(createRingGeometry(1.13, 0.91, 0.11, 0.022), matCeramicDark);
      g.add(ring);
      // 12 subtle metallic index pips around bezel
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const pip = new THREE.Mesh(
          new THREE.BoxGeometry(i % 3 === 0 ? 0.075 : 0.04, 0.02, 0.02),
          matPolishedSteel,
        );
        pip.position.set(Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0.068);
        pip.rotation.z = a;
        g.add(pip);
      }
    },
    [0, 0, 0.25],
  );

  // 21. Domed Sapphire Crystal
  addPart(
    {
      id: "crystal",
      label: "Sapphire Crystal",
      detail: "Double-domed synthetic sapphire with dual-side anti-reflective coating.",
      material: "Sapphire (IOR 1.77)",
      dir: [0, 0, 1],
      distance: 2.65,
      order: 10,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.94, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.24),
        matSapphire,
      );
      dome.rotation.x = Math.PI / 2;
      dome.position.z = -0.68;
      g.add(dome);
      const edge = new THREE.Mesh(new THREE.TorusGeometry(0.89, 0.018, 14, 56), matPolishedSteel);
      edge.position.z = 0.02;
      g.add(edge);
    },
    [0, 0, 0.31],
  );

  // 22. Upper Strap Links
  addPart(
    {
      id: "strap-top",
      label: "Upper Strap Links",
      detail: "Articulated three-link fluoroelastomer & brushed titanium end-links.",
      material: "FKM + Titanium",
      dir: [0, 1, -0.1],
      distance: 1.25,
      order: 6,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      for (let i = 0; i < 4; i++) {
        const link = new THREE.Mesh(new THREE.BoxGeometry(0.84 - i * 0.04, 0.24, 0.14), matStrap);
        link.position.set(0, i * 0.27, -i * 0.045);
        link.rotation.x = i * 0.12;
        g.add(link);
        const center = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.155), matTitanium);
        center.position.copy(link.position);
        center.rotation.copy(link.rotation);
        g.add(center);
      }
    },
    [0, 1.26, -0.06],
  );

  // 23. Lower Strap Links
  addPart(
    {
      id: "strap-bottom",
      label: "Lower Strap & Clasp",
      detail: "Tapered lower bracelet segment with micro-adjust deployant buckle.",
      material: "FKM + Titanium",
      dir: [0, -1, -0.1],
      distance: 1.25,
      order: 6,
      preferredSide: -1,
      showLabel: false,
    },
    (g) => {
      for (let i = 0; i < 4; i++) {
        const link = new THREE.Mesh(new THREE.BoxGeometry(0.84 - i * 0.04, 0.24, 0.14), matStrap);
        link.position.set(0, -i * 0.27, -i * 0.045);
        link.rotation.x = -i * 0.12;
        g.add(link);
        const center = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.155), matTitanium);
        center.position.copy(link.position);
        center.rotation.copy(link.rotation);
        g.add(center);
      }
    },
    [0, -1.26, -0.06],
  );

  return {
    id: "chronograph",
    name: PRODUCT_CATALOG.chronograph.name,
    root,
    parts,
    defaultCamera: PRODUCT_CATALOG.chronograph.defaultCamera,
    shadowY: -2.05,
    shadowScale: 4.4,
  };
}

/* ───────────────────────── 2. Mechanical Keyboard Switch (11 parts) ───────────────────────── */

function buildSwitch(): BuiltProduct {
  const root = new THREE.Group();
  const parts: BuiltPart[] = [];

  const keycapTex = makeKeycapTexture();

  const matNylonDark = new THREE.MeshPhysicalMaterial({
    color: "#1e2028",
    metalness: 0.06,
    roughness: 0.48,
    clearcoat: 0.15,
  });
  const matSmokedPoly = new THREE.MeshPhysicalMaterial({
    color: "#8e9db8",
    metalness: 0.08,
    roughness: 0.12,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    ior: 1.58,
    clearcoat: 0.95,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.8,
  });
  const matStem = new THREE.MeshPhysicalMaterial({
    color: "#e5e94b",
    metalness: 0.04,
    roughness: 0.28,
    clearcoat: 0.35,
  });
  const matCopper = new THREE.MeshPhysicalMaterial({
    color: "#d88d58",
    metalness: 0.94,
    roughness: 0.22,
  });
  const matSpringSteel = new THREE.MeshPhysicalMaterial({
    color: "#d5dae3",
    metalness: 0.96,
    roughness: 0.16,
  });
  const matSilicone = new THREE.MeshPhysicalMaterial({
    color: "#ff795b",
    metalness: 0.0,
    roughness: 0.62,
  });
  const matDiffuser = new THREE.MeshPhysicalMaterial({
    color: "#e8f0ff",
    metalness: 0.0,
    roughness: 0.22,
    transparent: true,
    opacity: 0.72,
    emissive: "#5834d7",
    emissiveIntensity: 0.45,
    clearcoat: 0.6,
  });
  const matKeycapSide = new THREE.MeshPhysicalMaterial({
    color: "#22242c",
    metalness: 0.05,
    roughness: 0.52,
  });
  const matKeycapTop = new THREE.MeshPhysicalMaterial({
    map: keycapTex,
    metalness: 0.05,
    roughness: 0.46,
  });

  const addPart = (spec: PartSpec, build: (g: THREE.Group) => void, rest: [number, number, number]) => {
    const g = new THREE.Group();
    g.name = spec.id;
    g.position.set(rest[0], rest[1], rest[2]);
    build(g);
    root.add(g);
    parts.push({ spec, object: g, restPosition: new THREE.Vector3(...rest) });
  };

  // 1. PCB Contact Pins
  addPart(
    {
      id: "pcb-pins",
      label: "Gold-Plated Pins",
      detail: "Dual hot-swap PCB terminal legs with gold-alloy anti-oxidation plating.",
      material: "Gold-Plated Brass",
      dir: [0, -1, 0],
      distance: 1.55,
      order: 6,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const pinGeo = new THREE.BoxGeometry(0.08, 0.38, 0.035);
      const p1 = new THREE.Mesh(pinGeo, matCopper);
      p1.position.set(-0.28, 0, -0.22);
      const p2 = new THREE.Mesh(pinGeo, matCopper);
      p2.position.set(0.32, 0, -0.18);
      g.add(p1, p2);
    },
    [0, -0.82, 0],
  );

  // 2. Bottom Housing
  addPart(
    {
      id: "housing-bottom",
      label: "Bottom Housing",
      detail: "Glass-filled nylon base with central stabilizer post and PCB alignment pegs.",
      material: "PA66 Nylon",
      dir: [0, -1, 0],
      distance: 0.92,
      order: 4,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.48, 1.32), matNylonDark);
      g.add(base);
      const centerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.28, 28), matNylonDark);
      centerPost.position.y = -0.32;
      g.add(centerPost);
      const innerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.44, 24), matNylonDark);
      innerPole.position.y = 0.28;
      g.add(innerPole);
    },
    [0, -0.4, 0],
  );

  // 3. Stationary Contact Leaf
  addPart(
    {
      id: "leaf-stationary",
      label: "Stationary Leaf",
      detail: "Fixed copper contact blade with gold crosspoint actuator bar.",
      material: "Phosphor Bronze",
      dir: [0.65, -0.2, -0.4],
      distance: 1.05,
      order: 5,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.38), matCopper);
      g.add(blade);
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.14), matCopper);
      tab.position.set(-0.08, 0.18, 0);
      g.add(tab);
    },
    [0.34, -0.1, -0.24],
  );

  // 4. Movable Tactile Leaf
  addPart(
    {
      id: "leaf-movable",
      label: "Tactile Leaf",
      detail: "Pre-tensioned beryllium-copper spring leaf generating the tactile bump.",
      material: "Beryllium Copper",
      dir: [-0.65, 0.12, -0.4],
      distance: 1.08,
      order: 5,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.52, 0.34), matCopper);
      blade.rotation.z = -0.14;
      g.add(blade);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.18), matCopper);
      arm.position.set(0.11, 0.12, 0);
      arm.rotation.z = 0.32;
      g.add(arm);
    },
    [-0.32, -0.06, -0.24],
  );

  // 5. Helical Coil Spring (TubeGeometry)
  addPart(
    {
      id: "spring",
      label: "62g Helical Spring",
      detail: "Progressive 15mm stainless-steel coil spring with 62gf bottom-out force.",
      material: "Stainless Steel",
      dir: [0, 1, 0],
      distance: 0.32,
      order: 2,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const curve = new HelixCurve(0.22, 0.88, 7.5);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 128, 0.026, 10, false), matSpringSteel);
      g.add(tube);
    },
    [0, 0.06, 0],
  );

  // 6. MX Cross Stem
  addPart(
    {
      id: "stem",
      label: "POM Cross Stem",
      detail: "Low-friction self-lubricating POM slider with standard MX cross mount.",
      material: "Acetal POM",
      dir: [0, 1, 0],
      distance: 0.98,
      order: 5,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.56), matStem);
      g.add(body);
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.2), matStem);
      railL.position.x = -0.34;
      const railR = railL.clone();
      railR.position.x = 0.34;
      g.add(railL, railR);
      // MX '+' cross post
      const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.1), matStem);
      crossA.position.y = 0.4;
      const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.36), matStem);
      crossB.position.y = 0.4;
      g.add(crossA, crossB);
    },
    [0, 0.25, 0],
  );

  // 7. LED Diffuser
  addPart(
    {
      id: "led-diffuser",
      label: "SMD Light Pipe",
      detail: "Frosted polycarbonate condenser channeling north-facing RGB light.",
      material: "Frosted Polycarbonate",
      dir: [0, 0.5, 0.9],
      distance: 1.15,
      order: 6,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      const pipe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.18), matDiffuser);
      g.add(pipe);
    },
    [0, 0.12, 0.46],
  );

  // 8. Top Housing (Translucent Smoked Polycarbonate)
  addPart(
    {
      id: "housing-top",
      label: "Top Housing",
      detail: "Tapered smoked polycarbonate upper shell with snap-fit side latches.",
      material: "Smoked Polycarbonate",
      dir: [0, 1, 0],
      distance: 1.55,
      order: 7,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const walls = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.92, 0.56, 4, 1, true),
        matSmokedPoly,
      );
      walls.rotation.y = Math.PI / 4;
      g.add(walls);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.96), matSmokedPoly);
      collar.position.y = 0.26;
      g.add(collar);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 1.36), matSmokedPoly);
      rim.position.y = -0.26;
      g.add(rim);
    },
    [0, 0.14, 0],
  );

  // 9. Silicone O-Ring
  addPart(
    {
      id: "o-ring",
      label: "Dampening O-Ring",
      detail: "50A durometer silicone ring softening keycap bottom-out acoustics.",
      material: "50A Silicone",
      dir: [0, 1, 0],
      distance: 1.98,
      order: 8,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 16, 40), matSilicone);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
    },
    [0, 0.58, 0],
  );

  // 10. Double-Shot Inner Core
  addPart(
    {
      id: "keycap-inner",
      label: "Double-Shot Core",
      detail: "Second-shot PBT legend insert molded flush inside the outer cap.",
      material: "PBT Polymer",
      dir: [0, 1, 0],
      distance: 2.32,
      order: 9,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 0.94), matStem);
      g.add(core);
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 24), matStem);
      socket.position.y = -0.2;
      g.add(socket);
    },
    [0, 0.86, 0],
  );

  // 11. Sculpted PBT Keycap
  addPart(
    {
      id: "keycap",
      label: "Sculpted PBT Keycap",
      detail: "1.6mm thick textured PBT keycap with spherical finger dish.",
      material: "Textured PBT",
      dir: [0, 1, 0],
      distance: 2.75,
      order: 10,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.76, 1.08, 0.72, 4),
        matKeycapSide,
      );
      skirt.rotation.y = Math.PI / 4;
      g.add(skirt);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 1.06), [
        matKeycapSide,
        matKeycapSide,
        matKeycapTop,
        matKeycapSide,
        matKeycapSide,
        matKeycapSide,
      ]);
      top.position.y = 0.34;
      g.add(top);
    },
    [0, 0.96, 0],
  );

  return {
    id: "switch",
    name: PRODUCT_CATALOG.switch.name,
    root,
    parts,
    defaultCamera: PRODUCT_CATALOG.switch.defaultCamera,
    shadowY: -1.45,
    shadowScale: 3.8,
  };
}

/* ───────────────────────── 3. Articulated Desk Lamp (12 parts) ───────────────────────── */

function buildLamp(): BuiltProduct {
  const root = new THREE.Group();
  const parts: BuiltPart[] = [];

  const brushedTex = makeBrushedMetalTexture();

  const matCastIron = new THREE.MeshPhysicalMaterial({
    color: "#22242b",
    metalness: 0.45,
    roughness: 0.56,
    clearcoat: 0.12,
  });
  const matAnodized = new THREE.MeshPhysicalMaterial({
    color: "#cfd4dc",
    metalness: 0.88,
    roughness: 0.26,
    roughnessMap: brushedTex,
    clearcoat: 0.25,
  });
  const matBrass = new THREE.MeshPhysicalMaterial({
    color: "#d9b164",
    metalness: 0.92,
    roughness: 0.2,
    clearcoat: 0.3,
  });
  const matCork = new THREE.MeshPhysicalMaterial({
    color: "#52463a",
    metalness: 0.0,
    roughness: 0.88,
  });
  const matShadeOuter = new THREE.MeshPhysicalMaterial({
    color: "#1c1e24",
    metalness: 0.32,
    roughness: 0.34,
    clearcoat: 0.4,
    side: THREE.FrontSide,
  });
  const matShadeInner = new THREE.MeshPhysicalMaterial({
    color: "#e2be76",
    metalness: 0.82,
    roughness: 0.28,
    side: THREE.BackSide,
  });
  const matCeramic = new THREE.MeshPhysicalMaterial({
    color: "#ebe8df",
    metalness: 0.02,
    roughness: 0.22,
    clearcoat: 0.6,
  });
  const matBulb = new THREE.MeshPhysicalMaterial({
    color: "#fff5dc",
    metalness: 0.0,
    roughness: 0.14,
    transparent: true,
    opacity: 0.88,
    emissive: "#ffcb6b",
    emissiveIntensity: 1.2,
    clearcoat: 0.9,
  });

  const addPart = (spec: PartSpec, build: (g: THREE.Group) => void, rest: [number, number, number]) => {
    const g = new THREE.Group();
    g.name = spec.id;
    g.position.set(rest[0], rest[1], rest[2]);
    build(g);
    root.add(g);
    parts.push({ spec, object: g, restPosition: new THREE.Vector3(...rest) });
  };

  // 1. Anti-Slip Cork Pad
  addPart(
    {
      id: "base-pad",
      label: "Cork Isolation Pad",
      detail: "4mm high-density cork foot protecting desk surfaces from scratches.",
      material: "Natural Cork",
      dir: [0, -1, 0],
      distance: 1.25,
      order: 6,
      preferredSide: -1,
      showLabel: false,
    },
    (g) => {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.06, 48), matCork);
      g.add(pad);
    },
    [-0.35, -1.42, 0],
  );

  // 2. Cast-Iron Weighted Base
  addPart(
    {
      id: "base-weight",
      label: "Cast-Iron Base",
      detail: "2.4 kg sand-cast iron counterweighted disc keeping full reach stable.",
      material: "Powder-Coated Iron",
      dir: [0, -1, 0],
      distance: 0.65,
      order: 3,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.96, 0.24, 52), matCastIron);
      g.add(base);
    },
    [-0.35, -1.26, 0],
  );

  // 3. Brass Dimmer Dial
  addPart(
    {
      id: "base-switch",
      label: "Rotary Dimmer",
      detail: "Stepless machined brass rotary potentiometer with tactile click-off.",
      material: "Machined Brass",
      dir: [0.3, 0.6, 0.8],
      distance: 0.95,
      order: 5,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 28), matBrass);
      g.add(knob);
    },
    [0.12, -1.08, 0.34],
  );

  // 4. Swivel Collar
  addPart(
    {
      id: "swivel-post",
      label: "Swivel Collar",
      detail: "360-degree bronze-bushed pivot stem anchored into the cast base.",
      material: "Anodized Aluminum",
      dir: [0, 0.55, 0],
      distance: 0.45,
      order: 2,
      preferredSide: -1,
      showLabel: false,
    },
    (g) => {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.32, 28), matAnodized);
      g.add(collar);
    },
    [-0.35, -0.98, 0],
  );

  // 5. Lower Parallel Struts
  addPart(
    {
      id: "lower-arm",
      label: "Lower Strut Pair",
      detail: "Twin extruded 6061 aluminum parallelogram rods for constant shade angle.",
      material: "6061 Aluminum",
      dir: [-0.85, 0.35, 0],
      distance: 0.92,
      order: 4,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const strutGeo = new THREE.CylinderGeometry(0.048, 0.048, 1.56, 20);
      const s1 = new THREE.Mesh(strutGeo, matAnodized);
      s1.position.set(0, 0, -0.09);
      const s2 = new THREE.Mesh(strutGeo, matAnodized);
      s2.position.set(0, 0, 0.09);
      g.add(s1, s2);
      g.rotation.z = 0.42;
    },
    [-0.66, -0.22, 0],
  );

  // 6. Brass Tension Elbow
  addPart(
    {
      id: "elbow-joint",
      label: "Tension Knuckle",
      detail: "Friction-disc brass elbow with knurled locking thumbscrew.",
      material: "Solid Brass",
      dir: [-1, 0.4, 0],
      distance: 1.35,
      order: 6,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.32, 28), matBrass);
      drum.rotation.x = Math.PI / 2;
      g.add(drum);
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.44, 20), matCastIron);
      screw.rotation.x = Math.PI / 2;
      g.add(screw);
    },
    [-0.98, 0.48, 0],
  );

  // 7. Upper Boom Arm
  addPart(
    {
      id: "upper-arm",
      label: "Upper Boom",
      detail: "Tapered hollow aluminum cantilever routing braided cloth power cable.",
      material: "6061 Aluminum",
      dir: [0.25, 0.92, 0],
      distance: 1.05,
      order: 5,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 1.62, 24), matAnodized);
      g.add(boom);
      g.rotation.z = -1.08;
    },
    [-0.24, 0.86, 0],
  );

  // 8. Ball-Socket Wrist Joint
  addPart(
    {
      id: "wrist-joint",
      label: "Shade Pivot",
      detail: "Dual-axis brass gimbal allowing 140-degree reflector tilt.",
      material: "Machined Brass",
      dir: [0.55, 0.85, 0],
      distance: 1.25,
      order: 6,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 24), matBrass);
      g.add(ball);
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 20), matAnodized);
      fork.position.y = -0.14;
      g.add(fork);
    },
    [0.52, 1.22, 0],
  );

  // 9. Vented Heat-Sink Collar
  addPart(
    {
      id: "shade-collar",
      label: "Thermal Collar",
      detail: "Slotted convection chimney venting heat upward from the lamp head.",
      material: "Anodized Aluminum",
      dir: [0.45, 0.9, 0],
      distance: 1.62,
      order: 7,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.34, 32), matCastIron);
      g.add(cyl);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 12, 32), matBrass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12;
      g.add(ring);
      g.rotation.z = -0.35;
    },
    [0.64, 1.02, 0],
  );

  // 10. Spun Conical Reflector Shade
  addPart(
    {
      id: "shade",
      label: "Spun Reflector",
      detail: "Spun aluminum dome with matte charcoal exterior and satin-brass reflector.",
      material: "Spun Aluminum + Brass",
      dir: [0.6, 0.8, 0],
      distance: 2.05,
      order: 8,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const profile = [
        new THREE.Vector2(0.28, 0.42),
        new THREE.Vector2(0.36, 0.3),
        new THREE.Vector2(0.58, 0.02),
        new THREE.Vector2(0.84, -0.38),
        new THREE.Vector2(0.88, -0.44),
      ];
      const latheGeo = new THREE.LatheGeometry(profile, 48);
      const outer = new THREE.Mesh(latheGeo, matShadeOuter);
      const inner = new THREE.Mesh(latheGeo, matShadeInner);
      g.add(outer, inner);
      g.rotation.z = -0.35;
    },
    [0.78, 0.62, 0],
  );

  // 11. Ceramic E27 Socket
  addPart(
    {
      id: "bulb-socket",
      label: "Ceramic E27 Socket",
      detail: "Glazed porcelain lamp holder rated for continuous thermal cycles.",
      material: "Glazed Porcelain",
      dir: [0.65, -0.35, 0],
      distance: 1.18,
      order: 7,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.28, 28), matCeramic);
      g.add(body);
      const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.14, 28), matBrass);
      thread.position.y = -0.18;
      g.add(thread);
      g.rotation.z = -0.35;
    },
    [0.74, 0.72, 0],
  );

  // 12. Warm Frosted LED Bulb
  addPart(
    {
      id: "bulb",
      label: "Warm LED Globe",
      detail: "2700K CRI-97 frosted glass globe casting soft directional studio light.",
      material: "Frosted Borosilicate",
      dir: [0.72, -0.7, 0],
      distance: 1.65,
      order: 9,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.18, 24), matBrass);
      neck.position.y = 0.24;
      g.add(neck);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 32, 32), matBulb);
      g.add(globe);
      g.rotation.z = -0.35;
    },
    [0.86, 0.32, 0],
  );

  return {
    id: "lamp",
    name: PRODUCT_CATALOG.lamp.name,
    root,
    parts,
    defaultCamera: PRODUCT_CATALOG.lamp.defaultCamera,
    shadowY: -1.52,
    shadowScale: 4.6,
  };
}

export function buildBuiltinProduct(id: BuiltinProductId): BuiltProduct {
  switch (id) {
    case "chronograph":
      return buildChronograph();
    case "switch":
      return buildSwitch();
    case "lamp":
      return buildLamp();
  }
}
