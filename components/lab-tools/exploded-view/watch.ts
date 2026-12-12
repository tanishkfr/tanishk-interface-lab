import * as THREE from "three";
import {
  SpiralCurve,
  bandLathe,
  createGearGeometry,
  extrudeOutline,
  hardLathe,
  makeBrushedRoughnessTexture,
  makeCanvasTexture,
  makeGrainTexture,
  rbox,
  seededRandom,
  smoothLathe,
  type ProfilePoint,
} from "./geo";
import type { PartSpec, ProductMeta } from "./types";

/* The watch faces +Z (dial toward the viewer), 12 o'clock is +Y and the crown sits on +X. */

export interface WatchPart {
  spec: PartSpec;
  object: THREE.Group;
  restPosition: THREE.Vector3;
}

export interface WatchProduct {
  id: "chronograph";
  name: string;
  root: THREE.Group;
  parts: WatchPart[];
  defaultCamera: ProductMeta["defaultCamera"];
  shadowY: number;
  shadowScale: number;
}

/* ───────────────────────── Procedural textures ───────────────────────── */

function makeGenevaStripesTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const bands = 14;
      const bw = w / bands;
      for (let i = 0; i < bands; i++) {
        const g = ctx.createLinearGradient(i * bw, 0, (i + 1) * bw, 0);
        g.addColorStop(0, "#6f747e");
        g.addColorStop(0.28, "#c9ced8");
        g.addColorStop(0.5, "#f2f4f8");
        g.addColorStop(0.72, "#b6bbc6");
        g.addColorStop(1, "#6a6f79");
        ctx.fillStyle = g;
        ctx.fillRect(i * bw, 0, bw + 1, h);
      }
    },
    true,
  );
  return tex;
}

function makeWatchDialTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    1024,
    1024,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const R = w / 2; // texture radius maps to dial radius 0.89
      const rand = seededRandom(11);

      // Deep anthracite base
      ctx.fillStyle = "#1b2740";
      ctx.fillRect(0, 0, w, h);

      // Sunburst: wedge-by-wedge luminance spread, like a machined brushed dial
      const wedges = 360;
      for (let i = 0; i < wedges; i++) {
        const a0 = (i / wedges) * Math.PI * 2;
        const a1 = ((i + 1.25) / wedges) * Math.PI * 2;
        const lum = 0.35 + 0.65 * Math.pow(Math.abs(Math.sin((i / wedges) * Math.PI * 2 * 2 - 0.6)), 1.6);
        const v = Math.floor(22 + lum * 62 + rand() * 8);
        ctx.fillStyle = `rgb(${Math.floor(v * 0.62)},${Math.floor(v * 0.78)},${Math.floor(v * 1.18)})`;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, R * 1.02, a0, a1);
        ctx.closePath();
        ctx.fill();
      }

      // Radial vignette so the rim reads darker than the centre
      const vg = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.5)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      // Fine minute track, sits just inside the chapter ring
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const major = i % 5 === 0;
        const r0 = R * (major ? 0.895 : 0.915);
        const r1 = R * 0.945;
        ctx.strokeStyle = major ? "rgba(240,238,228,0.92)" : "rgba(240,238,228,0.5)";
        ctx.lineWidth = major ? 5 : 2.2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }

      // Brand and calibre
      ctx.fillStyle = "#f2f1ea";
      ctx.font = "700 44px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("LAB", cx, cy - R * 0.5);
      ctx.fillStyle = "rgba(242,241,234,0.62)";
      ctx.font = "500 19px monospace";
      ctx.fillText("CHRONOGRAPH 04", cx, cy - R * 0.4);
      ctx.fillStyle = "rgba(242,241,234,0.42)";
      ctx.font = "500 16px monospace";
      ctx.fillText("AUTOMATIC", cx, cy + R * 0.56);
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
      const r = w * 0.5;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, "#162033");
      g.addColorStop(1, "#070a12");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.lineWidth = 1.2;
      for (let rad = 10; rad < r; rad += 6) {
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const major = i % 3 === 0;
        ctx.strokeStyle = major ? "#f0efe8" : "rgba(240,239,232,0.5)";
        ctx.lineWidth = major ? 4 : 2;
        const r0 = r * (major ? 0.66 : 0.76);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
        ctx.stroke();
      }
    },
    true,
  );
}

function makeTachymeterTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    1536,
    1536,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const R = w / 2; // = ring outer radius 1.085
      const scale = [500, 400, 300, 250, 200, 180, 160, 150, 140, 130, 120, 110, 100, 90, 85, 80, 75, 70, 65, 60];
      ctx.fillStyle = "rgba(236,234,224,0.94)";
      ctx.strokeStyle = "rgba(236,234,224,0.8)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "600 52px sans-serif";
      const n = scale.length;
      scale.forEach((label, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const rr = R * 0.9;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        ctx.rotate(a + Math.PI / 2);
        ctx.fillText(String(label), 0, 0);
        ctx.restore();
      });
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2 - Math.PI / 2;
        const major = i % 6 === 0;
        ctx.lineWidth = major ? 4 : 2;
        const r0 = R * (major ? 0.965 : 0.975);
        const r1 = R * 0.995;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
    },
    true,
  );
}

/* ───────────────────────── Builder ───────────────────────── */

export function buildChronograph(meta: ProductMeta): WatchProduct {
  const root = new THREE.Group();
  const parts: WatchPart[] = [];

  const brushedRough = makeBrushedRoughnessTexture();
  const genevaTex = makeGenevaStripesTexture();
  const dialTex = makeWatchDialTexture();
  const subdialTex = makeSubdialTexture();
  const tachyTex = makeTachymeterTexture();
  const grainTex = makeGrainTexture();

  /* ── Materials: real PBR values, metals fully metallic with roughness carrying the finish ── */
  const matTitanium = new THREE.MeshStandardMaterial({
    color: "#9aa0ac",
    metalness: 1,
    roughness: 1,
    roughnessMap: brushedRough,
  });
  // Plain satin titanium for extruded parts whose UVs are in object units (no brushed map)
  const matTitaniumSatin = new THREE.MeshStandardMaterial({
    color: "#7c828d",
    metalness: 1,
    roughness: 0.24,
  });
  const matPolishedSteel = new THREE.MeshStandardMaterial({
    color: "#eef0f5",
    metalness: 1,
    roughness: 0.075,
  });
  const matCaseInner = new THREE.MeshStandardMaterial({
    color: "#4b4f59",
    metalness: 1,
    roughness: 0.42,
  });
  const matCeramic = new THREE.MeshPhysicalMaterial({
    color: "#15161a",
    metalness: 0,
    roughness: 0.26,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    specularIntensity: 1,
    ior: 1.52,
  });
  const matGold = new THREE.MeshStandardMaterial({
    color: "#ffd27d",
    metalness: 1,
    roughness: 0.3,
  });
  const matRoseGold = new THREE.MeshStandardMaterial({
    color: "#f2ae85",
    metalness: 1,
    roughness: 0.3,
  });
  const matRuby = new THREE.MeshStandardMaterial({
    color: "#d41a52",
    metalness: 0,
    roughness: 0.06,
    emissive: "#52061f",
    emissiveIntensity: 0.6,
  });
  const matBlueSteel = new THREE.MeshStandardMaterial({
    color: "#2c4f9e",
    metalness: 0.85,
    roughness: 0.28,
  });
  const matRhodium = new THREE.MeshStandardMaterial({
    map: genevaTex,
    color: "#ffffff",
    metalness: 1,
    roughness: 0.3,
  });
  const matDial = new THREE.MeshStandardMaterial({
    map: dialTex,
    metalness: 0.7,
    roughness: 0.34,
  });
  const matSubdial = new THREE.MeshStandardMaterial({
    map: subdialTex,
    metalness: 0.6,
    roughness: 0.4,
  });
  const matLume = new THREE.MeshStandardMaterial({
    color: "#d9ecc9",
    metalness: 0,
    roughness: 0.5,
    emissive: "#9ad08a",
    emissiveIntensity: 0.32,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: "#e5e94b",
    metalness: 0.15,
    roughness: 0.28,
    emissive: "#505410",
    emissiveIntensity: 0.4,
  });
  // Clear glass: no body colour, additive blend so only sharp environment reflections show.
  const matSapphire = new THREE.MeshStandardMaterial({
    color: "#000000",
    metalness: 0,
    roughness: 0.015,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 2.4,
  });
  const matTacho = new THREE.MeshStandardMaterial({
    map: tachyTex,
    transparent: true,
    alphaTest: 0.04,
    roughness: 0.45,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const matStrap = new THREE.MeshStandardMaterial({
    color: "#1b1d23",
    metalness: 0,
    roughness: 0.55,
    bumpMap: grainTex,
    bumpScale: 0.6,
  });
  const matGasket = new THREE.MeshStandardMaterial({
    color: "#0e0f12",
    metalness: 0,
    roughness: 0.7,
  });

  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => new THREE.Mesh(geo, mat);

  const addPart = (
    spec: PartSpec,
    build: (g: THREE.Group) => void,
    rest: [number, number, number] = [0, 0, 0],
  ) => {
    const g = new THREE.Group();
    g.name = spec.id;
    g.position.set(rest[0], rest[1], rest[2]);
    build(g);
    root.add(g);
    parts.push({ spec, object: g, restPosition: new THREE.Vector3(...rest) });
  };

  /** Lathe band from [r,z] profile pairs, one mesh per material. */
  const banded = (
    g: THREE.Group,
    segs: Array<{ a: ProfilePoint; b: ProfilePoint; mat: THREE.Material }>,
    seg = 112,
  ) => {
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const s of segs) {
      const list = byMat.get(s.mat) ?? [];
      list.push(bandLathe(s.a, s.b, seg));
      byMat.set(s.mat, list);
    }
    for (const [mat, geos] of byMat) {
      geos.forEach((geo) => g.add(mesh(geo, mat)));
    }
  };

  /* ───────── 1. Exhibition caseback (rest z = -0.27) ───────── */
  addPart(
    {
      id: "case-back",
      label: "Exhibition Caseback",
      detail: "Screw-down Grade 5 titanium ring with a flat sapphire exhibition window.",
      material: "Titanium + Sapphire",
      dir: [0, 0, -1],
      distance: 2.1,
      order: 9,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      banded(g, [
        { a: [1.06, -0.05], b: [1.06, 0.035], mat: matTitanium },
        { a: [1.06, 0.035], b: [1.03, 0.06], mat: matPolishedSteel },
        { a: [1.03, 0.06], b: [0.82, 0.06], mat: matTitanium },
        { a: [0.82, 0.06], b: [0.78, 0.02], mat: matPolishedSteel },
        { a: [0.78, 0.02], b: [0.78, -0.05], mat: matCaseInner },
        { a: [0.78, -0.05], b: [0.84, -0.06], mat: matPolishedSteel },
        { a: [0.84, -0.06], b: [1.03, -0.06], mat: matTitanium },
        { a: [1.03, -0.06], b: [1.06, -0.05], mat: matPolishedSteel },
      ]);
      const glass = mesh(new THREE.CircleGeometry(0.8, 64), matSapphire);
      glass.position.z = -0.045;
      glass.rotation.y = Math.PI;
      g.add(glass);
      const screwGeo = hardLathe(
        [
          [0, -0.06],
          [0.034, -0.06],
          [0.034, -0.075],
          [0, -0.075],
        ],
        20,
      );
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const screw = mesh(screwGeo, matPolishedSteel);
        screw.position.set(Math.cos(a) * 0.93, Math.sin(a) * 0.93, 0);
        g.add(screw);
      }
    },
    [0, 0, -0.27],
  );

  /* ───────── 2. Skeleton rotor ───────── */
  addPart(
    {
      id: "rotor",
      label: "Skeleton Rotor",
      detail: "Bi-directional gold winding weight with tungsten rim on ceramic ball bearings.",
      material: "Gold + Tungsten",
      dir: [0, 0, -1],
      distance: 1.65,
      order: 8,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const shape = new THREE.Shape();
      const a0 = -Math.PI * 0.94;
      const a1 = -Math.PI * 0.06;
      shape.absarc(0, 0, 0.76, a0, a1, false);
      shape.absarc(0, 0, 0.3, a1, a0, true);
      shape.closePath();
      for (const [cx, cy, rr] of [
        [-0.42, -0.5, 0.075],
        [0, -0.55, 0.085],
        [0.42, -0.5, 0.075],
      ] as const) {
        const hole = new THREE.Path();
        hole.absarc(cx, cy, rr, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
      const body = mesh(extrudeOutline(shape, 0.04, 0.01, 3), matRoseGold);
      g.add(body);
      // Tungsten rim segment
      const rim = new THREE.Shape();
      rim.absarc(0, 0, 0.76, a0 + 0.24, a1 - 0.24, false);
      rim.absarc(0, 0, 0.67, a1 - 0.24, a0 + 0.24, true);
      rim.closePath();
      const rimMesh = mesh(extrudeOutline(rim, 0.05, 0.008, 2), matCaseInner);
      g.add(rimMesh);
      banded(g, [
        { a: [0, -0.04], b: [0.14, -0.04], mat: matPolishedSteel },
        { a: [0.14, -0.04], b: [0.14, 0.05], mat: matPolishedSteel },
        { a: [0.14, 0.05], b: [0.05, 0.07], mat: matPolishedSteel },
        { a: [0.05, 0.07], b: [0, 0.07], mat: matPolishedSteel },
      ], 40);
    },
    [0, 0, -0.17],
  );

  /* ───────── 3. Movement mainplate ───────── */
  addPart(
    {
      id: "movement-plate",
      label: "Calibre Mainplate",
      detail: "Rhodium-plated brass bridge finished with vertical Côtes de Genève.",
      material: "Rhodium Brass",
      dir: [0, 0, -1],
      distance: 1.3,
      order: 7,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const plate = mesh(new THREE.CylinderGeometry(0.87, 0.87, 0.05, 72), matRhodium);
      plate.rotation.x = Math.PI / 2;
      g.add(plate);
      banded(g, [
        { a: [0.87, 0.025], b: [0.895, 0.0], mat: matPolishedSteel },
        { a: [0.895, 0.0], b: [0.87, -0.025], mat: matPolishedSteel },
      ]);
      const chaton = hardLathe(
        [
          [0.075, 0.025],
          [0.075, 0.04],
          [0.05, 0.045],
          [0.05, 0.025],
        ],
        28,
      );
      for (const [jx, jy] of [
        [-0.28, 0.25],
        [0.32, 0.18],
        [0.0, -0.32],
      ]) {
        const ring = mesh(chaton, matGold);
        ring.position.set(jx, jy, 0);
        g.add(ring);
        const jewel = mesh(new THREE.SphereGeometry(0.046, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), matRuby);
        jewel.rotation.x = Math.PI / 2;
        jewel.position.set(jx, jy, 0.04);
        g.add(jewel);
      }
      const screwGeo = hardLathe(
        [
          [0, 0.025],
          [0.04, 0.025],
          [0.04, 0.04],
          [0.034, 0.046],
          [0, 0.046],
        ],
        20,
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const screw = mesh(screwGeo, matBlueSteel);
        screw.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0);
        g.add(screw);
        const slot = mesh(rbox(0.05, 0.009, 0.012, 0.003, 1), matCaseInner);
        slot.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.046);
        slot.rotation.z = a * 1.7;
        g.add(slot);
      }
    },
    [0, 0, -0.12],
  );

  /* ───────── 4. Mainspring barrel ───────── */
  addPart(
    {
      id: "mainspring-barrel",
      label: "Mainspring Barrel",
      detail: "68-hour power reserve drum housing a high-torque alloy mainspring.",
      material: "Gold-Plated Brass",
      dir: [-0.22, 0.18, -0.95],
      distance: 1.05,
      order: 6,
      preferredSide: -1,
      showLabel: false,
    },
    (g) => {
      g.add(mesh(createGearGeometry(32, 0.36, 0.325, 0.08, 0.045, { spokes: 5, spokeRadius: 0.21, spokeHole: 0.062 }), matGold));
      banded(g, [
        { a: [0, 0.03], b: [0.12, 0.03], mat: matPolishedSteel },
        { a: [0.12, 0.03], b: [0.12, 0.05], mat: matPolishedSteel },
        { a: [0.12, 0.05], b: [0, 0.05], mat: matPolishedSteel },
      ], 40);
    },
    [-0.28, 0.26, -0.05],
  );

  /* ───────── 5. Centre wheel ───────── */
  addPart(
    {
      id: "gear-train-center",
      label: "Centre Wheel",
      detail: "Primary drive wheel transmitting torque from barrel to escapement.",
      material: "Gilded Brass",
      dir: [0, 0, -1],
      distance: 0.85,
      order: 5,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      g.add(mesh(createGearGeometry(26, 0.31, 0.275, 0.07, 0.042, { spokes: 4, spokeRadius: 0.17, spokeHole: 0.05 }), matGold));
      const pinion = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 24), matPolishedSteel);
      pinion.rotation.x = Math.PI / 2;
      g.add(pinion);
    },
    [0.02, 0.0, -0.045],
  );

  /* ───────── 6. Escape wheel ───────── */
  addPart(
    {
      id: "gear-train-escape",
      label: "Escapement Wheel",
      detail: "18-tooth Swiss lever escapement metering energy at 4 Hz.",
      material: "Rose Gold Alloy",
      dir: [0.24, 0.12, -0.96],
      distance: 1.0,
      order: 6,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      g.add(mesh(createGearGeometry(18, 0.235, 0.18, 0.05, 0.036, { spokes: 5, spokeRadius: 0.11, spokeHole: 0.036 }), matRoseGold));
      const hub = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 18), matRuby);
      hub.rotation.x = Math.PI / 2;
      g.add(hub);
    },
    [0.34, 0.18, -0.045],
  );

  /* ───────── 7. Balance wheel ───────── */
  addPart(
    {
      id: "balance-wheel",
      label: "Balance Wheel",
      detail: "Free-sprung Glucydur oscillator with a concentric blued hairspring.",
      material: "Gold + Silicon",
      dir: [0.16, -0.22, -0.96],
      distance: 1.1,
      order: 6,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      g.add(mesh(new THREE.TorusGeometry(0.245, 0.026, 18, 64), matGold));
      const bar = mesh(rbox(0.5, 0.04, 0.03, 0.012, 2), matGold);
      g.add(bar);
      const bar2 = mesh(rbox(0.04, 0.5, 0.03, 0.012, 2), matGold);
      g.add(bar2);
      // Eight timing screws on the rim
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const s = mesh(new THREE.SphereGeometry(0.02, 12, 8), matPolishedSteel);
        s.position.set(Math.cos(a) * 0.245, Math.sin(a) * 0.245, 0.02);
        g.add(s);
      }
      const spring = mesh(new THREE.TubeGeometry(new SpiralCurve(0.03, 0.15, 4.5), 220, 0.0055, 6, false), matBlueSteel);
      spring.position.z = 0.03;
      g.add(spring);
      const jewel = mesh(new THREE.SphereGeometry(0.04, 18, 10), matRuby);
      jewel.scale.z = 0.8;
      g.add(jewel);
    },
    [0.14, -0.34, -0.055],
  );

  /* ───────── 8. Case (anchor) ───────── */
  addPart(
    {
      id: "case-middle",
      label: "Titanium Case",
      detail: "CNC-milled 41 mm monobloc case with chamfered integrated lugs.",
      material: "Brushed Titanium",
      dir: [0, 0, 0],
      distance: 0,
      order: 0,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      banded(g, [
        { a: [1.12, -0.15], b: [1.12, 0.15], mat: matTitanium },
        { a: [1.12, 0.15], b: [1.075, 0.21], mat: matPolishedSteel },
        { a: [1.075, 0.21], b: [0.97, 0.21], mat: matTitanium },
        { a: [0.97, 0.21], b: [0.92, 0.165], mat: matPolishedSteel },
        { a: [0.92, 0.165], b: [0.92, -0.165], mat: matCaseInner },
        { a: [0.92, -0.165], b: [0.97, -0.21], mat: matPolishedSteel },
        { a: [0.97, -0.21], b: [1.075, -0.21], mat: matTitanium },
        { a: [1.075, -0.21], b: [1.12, -0.15], mat: matPolishedSteel },
      ], 128);

      // Four bevelled lugs: swept outline, extruded with a polished edge break
      const lug = new THREE.Shape();
      lug.moveTo(-0.17, 0);
      lug.lineTo(-0.16, 0.5);
      lug.quadraticCurveTo(-0.15, 0.7, -0.03, 0.72);
      lug.lineTo(0.03, 0.72);
      lug.quadraticCurveTo(0.15, 0.7, 0.16, 0.5);
      lug.lineTo(0.17, 0);
      lug.closePath();
      const lugGeo = extrudeOutline(lug, 0.2, 0.028, 3);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const m = mesh(lugGeo, matTitaniumSatin);
          m.position.set(sx * 0.62, sy * 0.84, -0.02);
          m.rotation.z = sy < 0 ? Math.PI : 0;
          m.rotation.z += sx * sy * -0.04;
          g.add(m);
          // Strap spring-bar
          const bar = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.86, 12), matPolishedSteel);
          bar.rotation.z = Math.PI / 2;
          bar.position.set(0, sy * 1.46, -0.02);
          if (sx === 1) g.add(bar);
        }
      }
      // Crown guard and shoulder
      const guard = mesh(rbox(0.2, 0.58, 0.3, 0.05, 3), matTitanium);
      guard.position.set(1.1, 0, 0);
      g.add(guard);
    },
    [0, 0, 0],
  );

  /* ───────── 9. Crown ───────── */
  addPart(
    {
      id: "crown",
      label: "Knurled Crown",
      detail: "Twin-gasket screw-down winding crown with fluted grip and stem.",
      material: "Polished Steel",
      dir: [1, 0, 0],
      distance: 1.0,
      order: 5,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const stem = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.44, 18), matPolishedSteel);
      stem.rotation.z = Math.PI / 2;
      stem.position.x = -0.16;
      g.add(stem);
      const gasket = mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 30), matGasket);
      gasket.rotation.z = Math.PI / 2;
      gasket.position.x = -0.04;
      g.add(gasket);
      // Fluted grip: gear outline extruded along X
      const head = mesh(createGearGeometry(30, 0.168, 0.15, 0, 0.14, { bevel: 0.01 }), matPolishedSteel);
      head.rotation.y = Math.PI / 2;
      head.position.x = 0.07;
      g.add(head);
      const cap = mesh(
        hardLathe(
          [
            [0, 0.0],
            [0.12, 0.0],
            [0.12, 0.012],
            [0.1, 0.028],
            [0, 0.028],
          ],
          40,
        ),
        matAccent,
      );
      cap.rotation.y = Math.PI / 2;
      cap.position.x = 0.15;
      g.add(cap);
    },
    [1.3, 0, 0],
  );

  /* ───────── 10 & 11. Pushers ───────── */
  const pusher = (id: string, label: string, detail: string, sy: 1 | -1) => {
    addPart(
      {
        id,
        label,
        detail,
        material: "Polished Steel",
        dir: [0.86, 0.5 * sy, 0],
        distance: 0.85,
        order: 4,
        preferredSide: 1,
        showLabel: false,
      },
      (g) => {
        const axis = new THREE.Group();
        axis.rotation.z = sy * (Math.PI / 6);
        const stem = mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.26, 14), matPolishedSteel);
        stem.rotation.z = Math.PI / 2;
        stem.position.x = -0.04;
        axis.add(stem);
        const capGeo = hardLathe(
          [
            [0, 0],
            [0.085, 0],
            [0.085, 0.09],
            [0.07, 0.115],
            [0, 0.115],
          ],
          32,
        );
        capGeo.rotateY(Math.PI / 2);
        const cap = mesh(capGeo, matPolishedSteel);
        cap.position.x = 0.09;
        axis.add(cap);
        g.add(axis);
      },
      [1.04, 0.58 * sy, 0],
    );
  };
  pusher("pusher-start", "Start Pusher", "Column-wheel chronograph start/stop actuator at 2 o'clock.", 1);
  pusher("pusher-reset", "Reset Pusher", "Flyback zero-reset pusher actuating the heart-cam hammer.", -1);

  /* ───────── 12. Dial ───────── */
  addPart(
    {
      id: "dial",
      label: "Sunburst Dial",
      detail: "Galvanic anthracite brass dial with applied faceted indices and a railway track.",
      material: "Galvanic Brass",
      dir: [0, 0, 1],
      distance: 0.62,
      order: 4,
      preferredSide: -1,
      showLabel: true,
    },
    (g) => {
      const disc = mesh(new THREE.CylinderGeometry(0.89, 0.89, 0.04, 96), matDial);
      disc.rotation.x = Math.PI / 2;
      g.add(disc);
      // Applied indices
      const idxGeo = rbox(0.05, 0.16, 0.03, 0.01, 2);
      for (let i = 0; i < 12; i++) {
        if (i === 3 || i === 6 || i === 9) continue; // subdial positions
        const a = (i / 12) * Math.PI * 2;
        const r = 0.72;
        const m = mesh(idxGeo, i === 0 ? matAccent : matPolishedSteel);
        m.position.set(Math.sin(a) * r, Math.cos(a) * r, 0.03);
        m.rotation.z = -a;
        g.add(m);
      }
    },
    [0, 0, 0.12],
  );

  /* ───────── 13-15. Sub-dials ───────── */
  const subdialDefs: Array<{ id: string; label: string; detail: string; pos: [number, number, number]; handAngle: number }> = [
    {
      id: "subdial-seconds",
      label: "Running Seconds",
      detail: "Recessed 9 o'clock constant-seconds register with concentric guilloché.",
      pos: [-0.42, 0.0, 0.155],
      handAngle: 0.8,
    },
    {
      id: "subdial-minutes",
      label: "30-Min Counter",
      detail: "3 o'clock elapsed chronograph minutes register with instant jump.",
      pos: [0.42, 0.0, 0.155],
      handAngle: -1.1,
    },
    {
      id: "subdial-hours",
      label: "12-Hour Counter",
      detail: "6 o'clock continuous hour totalizer for long-duration timing.",
      pos: [0.0, -0.42, 0.155],
      handAngle: 2.2,
    },
  ];
  subdialDefs.forEach((sd, idx) => {
    addPart(
      {
        id: sd.id,
        label: sd.label,
        detail: sd.detail,
        material: "Guilloché Alloy",
        dir: [sd.pos[0] * 0.25, sd.pos[1] * 0.25, 1],
        distance: 0.92 + idx * 0.06,
        order: 5,
        preferredSide: idx === 0 ? -1 : 1,
        showLabel: false,
      },
      (g) => {
        const disc = mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.02, 48), matSubdial);
        disc.rotation.x = Math.PI / 2;
        g.add(disc);
        banded(g, [
          { a: [0.215, 0.0], b: [0.215, 0.012], mat: matPolishedSteel },
          { a: [0.215, 0.012], b: [0.235, 0.018], mat: matPolishedSteel },
          { a: [0.235, 0.018], b: [0.235, -0.002], mat: matPolishedSteel },
        ], 48);
        const pivot = new THREE.Group();
        pivot.rotation.z = sd.handAngle;
        const needleShape = new THREE.Shape();
        needleShape.moveTo(-0.012, -0.04);
        needleShape.lineTo(-0.007, 0.15);
        needleShape.lineTo(0, 0.18);
        needleShape.lineTo(0.007, 0.15);
        needleShape.lineTo(0.012, -0.04);
        needleShape.closePath();
        const needle = mesh(extrudeOutline(needleShape, 0.006, 0.002, 1), matPolishedSteel);
        needle.position.z = 0.02;
        pivot.add(needle);
        const hub = mesh(
          hardLathe(
            [
              [0, 0.014],
              [0.022, 0.014],
              [0.022, 0.026],
              [0, 0.03],
            ],
            24,
          ),
          matPolishedSteel,
        );
        pivot.add(hub);
        g.add(pivot);
      },
      sd.pos,
    );
  });

  /* ───────── 16. Chapter ring ───────── */
  addPart(
    {
      id: "chapter-ring",
      label: "Chapter Ring",
      detail: "Angled inner rehaut ring bridging the dial edge and sapphire crystal.",
      material: "Anodized Alloy",
      dir: [0, 0, 1],
      distance: 1.14,
      order: 6,
      preferredSide: 1,
      showLabel: false,
    },
    (g) => {
      banded(g, [
        { a: [0.935, -0.03], b: [0.935, 0.02], mat: matCaseInner },
        { a: [0.935, 0.02], b: [0.9, 0.034], mat: matPolishedSteel },
        { a: [0.9, 0.034], b: [0.855, 0.034], mat: matCeramic },
        { a: [0.855, 0.034], b: [0.84, 0.0], mat: matPolishedSteel },
        { a: [0.84, 0.0], b: [0.84, -0.03], mat: matCaseInner },
        { a: [0.84, -0.03], b: [0.935, -0.03], mat: matCaseInner },
      ], 112);
    },
    [0, 0, 0.165],
  );

  /* ───────── 17-19. Hands ───────── */
  const handPart = (
    id: string,
    label: string,
    detail: string,
    points: Array<[number, number]>,
    lumeScale: number,
    rotZ: number,
    zRest: number,
    distance: number,
    order: number,
    side: -1 | 1,
  ) => {
    addPart(
      {
        id,
        label,
        detail,
        material: "Rhodium Steel",
        dir: [0, 0, 1],
        distance,
        order,
        preferredSide: side,
        showLabel: false,
      },
      (g) => {
        const pivot = new THREE.Group();
        pivot.rotation.z = rotZ;
        const outline = new THREE.Shape();
        points.forEach(([x, y], i) => (i === 0 ? outline.moveTo(x, y) : outline.lineTo(x, y)));
        outline.closePath();
        pivot.add(mesh(extrudeOutline(outline, 0.012, 0.006, 2), matPolishedSteel));
        // Lume channel inlay
        const inner = new THREE.Shape();
        points.forEach(([x, y], i) => {
          const px = x * lumeScale;
          const py = y > 0 ? y * 0.9 + 0.02 : y;
          if (i === 0) inner.moveTo(px, py);
          else inner.lineTo(px, py);
        });
        inner.closePath();
        const lume = mesh(extrudeOutline(inner, 0.004, 0, 1), matLume);
        lume.position.z = 0.014;
        pivot.add(lume);
        const hub = mesh(
          hardLathe(
            [
              [0, -0.012],
              [0.05, -0.012],
              [0.05, 0.016],
              [0.038, 0.026],
              [0, 0.026],
            ],
            36,
          ),
          matPolishedSteel,
        );
        pivot.add(hub);
        g.add(pivot);
      },
      [0, 0, zRest],
    );
  };
  handPart(
    "hand-hour",
    "Hour Hand",
    "Diamond-faceted sword hour hand with Super-LumiNova centre channel.",
    [
      [0, -0.1],
      [-0.052, -0.01],
      [-0.04, 0.26],
      [0, 0.5],
      [0.04, 0.26],
      [0.052, -0.01],
    ],
    0.45,
    0.95,
    0.2,
    1.34,
    7,
    -1,
  );
  handPart(
    "hand-minute",
    "Minute Hand",
    "Extended lance minute hand sweeping to the outer minute track.",
    [
      [0, -0.12],
      [-0.04, -0.01],
      [-0.027, 0.4],
      [0, 0.8],
      [0.027, 0.4],
      [0.04, -0.01],
    ],
    0.42,
    -1.02,
    0.228,
    1.52,
    7,
    1,
  );

  addPart(
    {
      id: "hand-chrono",
      label: "Chronograph Hand",
      detail: "Counterweighted central sweep seconds hand lacquered in acid yellow.",
      material: "Lacquered Steel",
      dir: [0, 0, 1],
      distance: 1.72,
      order: 8,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const pivot = new THREE.Group();
      pivot.rotation.z = -0.18;
      const outline = new THREE.Shape();
      outline.moveTo(-0.011, -0.22);
      outline.lineTo(-0.034, -0.17);
      outline.lineTo(-0.034, -0.1);
      outline.lineTo(-0.011, -0.075);
      outline.lineTo(-0.007, 0.86);
      outline.lineTo(0, 0.9);
      outline.lineTo(0.007, 0.86);
      outline.lineTo(0.011, -0.075);
      outline.lineTo(0.034, -0.1);
      outline.lineTo(0.034, -0.17);
      outline.lineTo(0.011, -0.22);
      outline.closePath();
      pivot.add(mesh(extrudeOutline(outline, 0.01, 0.004, 2), matAccent));
      const hub = mesh(
        hardLathe(
          [
            [0, -0.012],
            [0.036, -0.012],
            [0.036, 0.02],
            [0.026, 0.034],
            [0, 0.034],
          ],
          36,
        ),
        matPolishedSteel,
      );
      pivot.add(hub);
      g.add(pivot);
    },
    [0, 0, 0.245],
  );

  /* ───────── 20. Tachymeter bezel ───────── */
  addPart(
    {
      id: "bezel",
      label: "Ceramic Bezel",
      detail: "Scratch-proof matte ceramic tachymeter ring press-fitted to the case.",
      material: "Zirconia Ceramic",
      dir: [0, 0, 1],
      distance: 2.0,
      order: 9,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      banded(g, [
        { a: [1.13, -0.045], b: [1.13, 0.02], mat: matTitanium },
        { a: [1.13, 0.02], b: [1.1, 0.052], mat: matPolishedSteel },
        { a: [1.1, 0.052], b: [0.94, 0.052], mat: matCeramic },
        { a: [0.94, 0.052], b: [0.915, 0.03], mat: matPolishedSteel },
        { a: [0.915, 0.03], b: [0.915, -0.045], mat: matCaseInner },
        { a: [0.915, -0.045], b: [1.13, -0.045], mat: matTitanium },
      ], 160);
      const ring = mesh(new THREE.RingGeometry(0.955, 1.085, 160, 1), matTacho);
      ring.position.z = 0.0524;
      g.add(ring);
      const pip = mesh(
        hardLathe(
          [
            [0, 0.0],
            [0.036, 0.0],
            [0.036, 0.008],
            [0.028, 0.014],
            [0, 0.014],
          ],
          28,
        ),
        matLume,
      );
      pip.position.set(0, 1.015, 0.053);
      g.add(pip);
    },
    [0, 0, 0.26],
  );

  /* ───────── 21. Sapphire crystal ───────── */
  addPart(
    {
      id: "crystal",
      label: "Sapphire Crystal",
      detail: "Double-domed synthetic sapphire with dual-side anti-reflective coating.",
      material: "Sapphire (IOR 1.77)",
      dir: [0, 0, 1],
      distance: 2.35,
      order: 10,
      preferredSide: 1,
      showLabel: true,
    },
    (g) => {
      const domeProfile: ProfilePoint[] = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps; // 0 centre .. 1 rim
        const r = 0.9 * u;
        const z = 0.085 * Math.sqrt(Math.max(0, 1 - u * u * 0.96)) - 0.0;
        domeProfile.push([r, z]);
      }
      domeProfile.push([0.9, -0.04]);
      domeProfile.push([0, -0.04]);
      g.add(mesh(smoothLathe(domeProfile, 112), matSapphire));
      banded(g, [
        { a: [0.9, -0.03], b: [0.9, 0.0], mat: matPolishedSteel },
        { a: [0.9, 0.0], b: [0.94, 0.0], mat: matPolishedSteel },
        { a: [0.94, 0.0], b: [0.94, -0.03], mat: matPolishedSteel },
        { a: [0.94, -0.03], b: [0.9, -0.03], mat: matPolishedSteel },
      ], 112);
    },
    [0, 0, 0.32],
  );

  /* ───────── 22 & 23. Strap ───────── */
  const strapPart = (id: string, label: string, detail: string, sy: 1 | -1, showLabel: boolean) => {
    addPart(
      {
        id,
        label,
        detail,
        material: "FKM + Titanium",
        dir: [0, sy, -0.1],
        distance: 0.42,
        order: 6,
        preferredSide: -1,
        showLabel,
      },
      (g) => {
        // Titanium end link, then a graduated tail of rubber links curving back around the wrist
        const endLink = mesh(rbox(0.84, 0.2, 0.17, 0.045, 3), matTitanium);
        endLink.position.set(0, sy * 0.0, 0);
        g.add(endLink);
        for (let i = 0; i < 2; i++) {
          const w = 0.82 - i * 0.05;
          const link = mesh(rbox(w, 0.26, 0.13, 0.05, 3), matStrap);
          link.position.set(0, sy * (0.25 + i * 0.285), -0.03 - i * 0.06);
          link.rotation.x = -sy * (0.12 + i * 0.12);
          g.add(link);
        }
      },
      [0, sy * 1.42, -0.03],
    );
  };
  strapPart("strap-top", "Upper Strap Links", "Articulated fluoroelastomer links on a brushed titanium end-link.", 1, true);
  strapPart("strap-bottom", "Lower Strap & Clasp", "Tapered lower strap segment with micro-adjust deployant buckle.", -1, false);

  return {
    id: "chronograph",
    name: meta.name,
    root,
    parts,
    defaultCamera: meta.defaultCamera,
    shadowY: -2.55,
    shadowScale: 4.4,
  };
}
