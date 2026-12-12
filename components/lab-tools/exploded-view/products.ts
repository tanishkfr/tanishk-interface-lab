import * as THREE from "three";
import type { BuiltinProductId, PartSpec, ProductMeta } from "./types";
import { rbox } from "./geo";
import { buildChronograph } from "./watch";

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
    defaultCamera: { azimuth: 0.78, elevation: 0.24, distance: 6.2, targetY: 0 },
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
      const pinGeo = rbox(0.08, 0.38, 0.035, 0.03, 2);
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
      const base = new THREE.Mesh(rbox(1.32, 0.48, 1.32, 0.03, 2), matNylonDark);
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
      const blade = new THREE.Mesh(rbox(0.05, 0.56, 0.38, 0.03, 2), matCopper);
      g.add(blade);
      const tab = new THREE.Mesh(rbox(0.18, 0.08, 0.14, 0.03, 2), matCopper);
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
      const blade = new THREE.Mesh(rbox(0.045, 0.52, 0.34, 0.03, 2), matCopper);
      blade.rotation.z = -0.14;
      g.add(blade);
      const arm = new THREE.Mesh(rbox(0.24, 0.06, 0.18, 0.03, 2), matCopper);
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
      const body = new THREE.Mesh(rbox(0.62, 0.44, 0.56, 0.03, 2), matStem);
      g.add(body);
      const railL = new THREE.Mesh(rbox(0.1, 0.48, 0.2, 0.03, 2), matStem);
      railL.position.x = -0.34;
      const railR = railL.clone();
      railR.position.x = 0.34;
      g.add(railL, railR);
      // MX '+' cross post
      const crossA = new THREE.Mesh(rbox(0.36, 0.42, 0.1, 0.03, 2), matStem);
      crossA.position.y = 0.4;
      const crossB = new THREE.Mesh(rbox(0.1, 0.42, 0.36, 0.03, 2), matStem);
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
      const pipe = new THREE.Mesh(rbox(0.42, 0.38, 0.18, 0.03, 2), matDiffuser);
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
      const collar = new THREE.Mesh(rbox(0.96, 0.08, 0.96, 0.03, 2), matSmokedPoly);
      collar.position.y = 0.26;
      g.add(collar);
      const rim = new THREE.Mesh(rbox(1.36, 0.1, 1.36, 0.03, 2), matSmokedPoly);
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
      const core = new THREE.Mesh(rbox(0.94, 0.16, 0.94, 0.03, 2), matStem);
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
      const top = new THREE.Mesh(rbox(1.06, 0.08, 1.06, 0.03, 2), [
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
      return buildChronograph(PRODUCT_CATALOG.chronograph);
    case "switch":
      return buildSwitch();
    case "lamp":
      return buildLamp();
  }
}
