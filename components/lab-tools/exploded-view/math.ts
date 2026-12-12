import type {
  LabelInput,
  LabelPlacement,
  PartSnapshot,
  SpringState,
  Vec3Tuple,
} from "./types";

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smooth ease-out cubic for tactile mechanical deceleration. */
export function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

/**
 * Critically-damped spring integration (semi-implicit / analytical hybrid).
 * Guaranteed stable and non-oscillating for any dt > 0.
 */
export function stepCriticalSpring(
  state: SpringState,
  target: number,
  dt: number,
  omega = 11,
): SpringState {
  const safeDt = clamp(dt, 0, 0.1);
  if (safeDt === 0) return { ...state };
  const x = state.value - target;
  const v = state.velocity;
  const exp = Math.exp(-omega * safeDt);
  const nextX = (x + (v + omega * x) * safeDt) * exp;
  const nextV = (v - (v + omega * x) * omega * safeDt) * exp;
  const value = Math.abs(nextX) < 1e-5 && Math.abs(nextV) < 1e-5 ? target : target + nextX;
  const velocity = value === target ? 0 : nextV;
  return { value, velocity };
}

/**
 * Computes an individual part's normalized explode progress [0..1]
 * given global `t` [0..1], part `order`, `maxOrder`, and `stagger` [0..1].
 *
 * Outer layers (higher order) begin pulling away first and settle cleanly by t = 1,
 * while inner layers follow behind for a choreographed Apple-style reveal.
 */
export function partProgress(
  t: number,
  order: number,
  maxOrder: number,
  stagger: number,
): number {
  const gt = clamp(t, 0, 1);
  if (gt <= 0) return 0;
  if (gt >= 1) return 1;
  const s = clamp(stagger, 0, 0.9);
  if (maxOrder <= 0 || s <= 0.001) {
    return easeOutCubic(gt);
  }
  // Invert order so outer parts (high order) lead the separation
  const rank = clamp(1 - order / maxOrder, 0, 1);
  const delay = rank * s * 0.55;
  const span = Math.max(0.25, 1 - s * 0.55);
  const local = clamp((gt - delay) / span, 0, 1);
  return easeOutCubic(local);
}

/** Bounding sphere in camera basis relative to the orbit target (x right, y up, z toward camera). */
export interface FitSphere {
  x: number;
  y: number;
  z: number;
  r: number;
}

export interface FitWindow {
  /** Usable NDC rectangle (-1..1) the projected bounds must stay inside. */
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface CameraFit {
  distance: number;
  panX: number;
  panY: number;
}

/**
 * Finds the closest camera distance (and a centring pan in the view plane) at which every
 * bounding sphere projects inside `win`. Pure and cheap (bisection over a handful of spheres),
 * so it can run every frame and keep every part in view at every explode value and aspect ratio.
 */
export function fitCameraToSpheres(
  spheres: FitSphere[],
  tanHalfFovV: number,
  aspect: number,
  win: FitWindow,
  minDistance: number,
  maxDistance = 240,
): CameraFit {
  if (spheres.length === 0) return { distance: minDistance, panX: 0, panY: 0 };
  const kx = tanHalfFovV * aspect;
  const ky = tanHalfFovV;

  const solve = (D: number): { ok: boolean; panX: number; panY: number } => {
    let loX = -Infinity;
    let hiX = Infinity;
    let loY = -Infinity;
    let hiY = Infinity;
    for (const s of spheres) {
      const d = D - s.z;
      const r = s.r * 1.04;
      if (d <= r * 1.02) return { ok: false, panX: 0, panY: 0 };
      loX = Math.max(loX, s.x + r - win.xMax * kx * d);
      hiX = Math.min(hiX, s.x - r - win.xMin * kx * d);
      loY = Math.max(loY, s.y + r - win.yMax * ky * d);
      hiY = Math.min(hiY, s.y - r - win.yMin * ky * d);
    }
    const ok = loX <= hiX && loY <= hiY;
    return { ok, panX: (loX + hiX) * 0.5, panY: (loY + hiY) * 0.5 };
  };

  const atMin = solve(minDistance);
  if (atMin.ok) return { distance: minDistance, panX: atMin.panX, panY: atMin.panY };

  let lo = minDistance;
  let hi = maxDistance;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) * 0.5;
    if (solve(mid).ok) hi = mid;
    else lo = mid;
  }
  const best = solve(hi);
  return { distance: hi, panX: best.panX, panY: best.panY };
}

/** Pixel insets -> NDC fit window for a stage of the given size. */
export function insetsToWindow(
  width: number,
  height: number,
  insets: { left: number; right: number; top: number; bottom: number },
): FitWindow {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  return {
    xMin: -1 + (2 * insets.left) / w,
    xMax: 1 - (2 * insets.right) / w,
    yMin: -1 + (2 * insets.bottom) / h,
    yMax: 1 - (2 * insets.top) / h,
  };
}

/**
 * Computes an automatic explode direction and travel distance for an imported
 * GLB/GLTF mesh part based on its offset from the model center.
 * Blends the radial vector toward its dominant world axis so assemblies pull apart
 * cleanly along engineering axes rather than looking chaotic.
 */
export function computeAutoExplode(
  partCenter: Vec3Tuple,
  modelCenter: Vec3Tuple,
  partRadius: number,
  modelRadius: number,
  index: number,
): { dir: Vec3Tuple; distance: number; order: number } {
  const dx = partCenter[0] - modelCenter[0];
  const dy = partCenter[1] - modelCenter[1];
  const dz = partCenter[2] - modelCenter[2];
  const radialDist = Math.hypot(dx, dy, dz);

  let rx: number;
  let ry: number;
  let rz: number;

  if (radialDist < 1e-4) {
    // Part sits right on the centroid: fan deterministically on Y / X / Z
    const angle = index * 2.39996323; // golden angle
    rx = Math.cos(angle) * 0.35;
    ry = index % 2 === 0 ? 0.9 : -0.9;
    rz = Math.sin(angle) * 0.35;
  } else {
    rx = dx / radialDist;
    ry = dy / radialDist;
    rz = dz / radialDist;
  }

  // Blend 55% toward dominant axis for crisp mechanical alignment
  const ax = Math.abs(rx);
  const ay = Math.abs(ry);
  const az = Math.abs(rz);
  let domX = 0;
  let domY = 0;
  let domZ = 0;
  if (ay >= ax && ay >= az) {
    domY = ry >= 0 ? 1 : -1;
  } else if (az >= ax && az >= ay) {
    domZ = rz >= 0 ? 1 : -1;
  } else {
    domX = rx >= 0 ? 1 : -1;
  }

  const blend = 0.55;
  const bx = lerp(rx, domX, blend);
  const by = lerp(ry, domY, blend);
  const bz = lerp(rz, domZ, blend);
  const len = Math.hypot(bx, by, bz) || 1;

  const normModelR = Math.max(modelRadius, 0.25);
  const relativeOffset = clamp(radialDist / normModelR, 0, 1.5);
  const sizeFactor = clamp(partRadius / normModelR, 0.15, 1);
  const distance = Number(
    clamp(0.55 + relativeOffset * 0.95 + sizeFactor * 0.35, 0.45, 2.1).toFixed(3),
  );
  const order = Math.max(1, Math.round(relativeOffset * 5) + 1);

  return {
    dir: [bx / len, by / len, bz / len],
    distance,
    order,
  };
}

/**
 * Places 2D callout labels in two clean columns (left / right of the model)
 * with vertical collision relaxation and strict stage-edge clamping so labels
 * never collide with each other or overflow the stage into the side panel.
 */
export function layoutLabels(
  items: LabelInput[],
  stageWidth: number,
  stageHeight: number,
  opts: {
    marginX?: number;
    marginTop?: number;
    marginBottom?: number;
    rightReserve?: number;
    gapY?: number;
    maxVisible?: number;
  } = {},
): LabelPlacement[] {
  const marginX = opts.marginX ?? 16;
  const marginTop = opts.marginTop ?? 62;
  const marginBottom = opts.marginBottom ?? 58;
  const rightReserve = opts.rightReserve ?? 58; // room for vertical scrubber rail
  const gapY = opts.gapY ?? 8;
  const maxVisible = opts.maxVisible ?? (stageWidth < 520 ? 5 : 10);

  if (stageWidth < 200 || stageHeight < 180 || items.length === 0) {
    return items.map((item) => ({
      id: item.id,
      anchorX: item.anchorX,
      anchorY: item.anchorY,
      elbowX: item.anchorX,
      elbowY: item.anchorY,
      labelX: item.anchorX,
      labelY: item.anchorY,
      side: 1,
      visible: false,
    }));
  }

  const usableRight = stageWidth - rightReserve;
  const centerX = (marginX + usableRight) * 0.5;

  // Choose top N items by priority (hovered/isolated first), then closer depth
  const ranked = [...items].sort((a, b) => {
    const pDiff = (b.priority ?? 0) - (a.priority ?? 0);
    if (pDiff !== 0) return pDiff;
    return a.depth - b.depth;
  });
  const allowedIds = new Set(ranked.slice(0, maxVisible).map((i) => i.id));

  type Working = {
    item: LabelInput;
    side: -1 | 1;
    y: number;
    visible: boolean;
  };

  const leftCol: Working[] = [];
  const rightCol: Working[] = [];
  const hidden: Working[] = [];

  for (const item of items) {
    const inStage =
      item.anchorX >= -40 &&
      item.anchorX <= stageWidth + 40 &&
      item.anchorY >= -40 &&
      item.anchorY <= stageHeight + 40 &&
      item.depth <= 1.0;

    if (!allowedIds.has(item.id) || !inStage) {
      hidden.push({ item, side: 1, y: item.anchorY, visible: false });
      continue;
    }

    const side: -1 | 1 = item.preferredSide
      ? item.preferredSide
      : item.anchorX < centerX
        ? -1
        : 1;

    const entry: Working = {
      item,
      side,
      y: clamp(item.anchorY, marginTop + item.height * 0.5, stageHeight - marginBottom - item.height * 0.5),
      visible: true,
    };

    if (side === -1) leftCol.push(entry);
    else rightCol.push(entry);
  }

  // Relax vertical collisions within each column
  const relaxColumn = (col: Working[]) => {
    col.sort((a, b) => a.y - b.y);
    const minY = marginTop;
    const maxY = stageHeight - marginBottom;

    // Forward pass: push downward
    for (let i = 1; i < col.length; i++) {
      const prev = col[i - 1];
      const curr = col[i];
      const minSpacing = (prev.item.height + curr.item.height) * 0.5 + gapY;
      if (curr.y - prev.y < minSpacing) {
        curr.y = prev.y + minSpacing;
      }
    }
    // Clamp bottom and push upward
    if (col.length > 0) {
      const last = col[col.length - 1];
      const maxCenter = maxY - last.item.height * 0.5;
      if (last.y > maxCenter) last.y = maxCenter;
      for (let i = col.length - 2; i >= 0; i--) {
        const next = col[i + 1];
        const curr = col[i];
        const minSpacing = (next.item.height + curr.item.height) * 0.5 + gapY;
        if (next.y - curr.y < minSpacing) {
          curr.y = next.y - minSpacing;
        }
      }
      // Hide any top overflow if stage is very short
      for (const entry of col) {
        if (entry.y < minY + entry.item.height * 0.5 - 2 || entry.y > maxY - entry.item.height * 0.5 + 2) {
          entry.visible = false;
        }
      }
    }
  };

  relaxColumn(leftCol);
  relaxColumn(rightCol);

  const byId = new Map<string, LabelPlacement>();

  const finalize = (w: Working) => {
    const { item, side, y, visible } = w;
    const halfW = item.width * 0.5;
    let labelX: number;
    let elbowX: number;

    if (side === -1) {
      const boxLeft = marginX;
      labelX = boxLeft + halfW;
      elbowX = Math.min(item.anchorX - 10, boxLeft + item.width + 18);
    } else {
      const boxLeft = Math.max(marginX, usableRight - item.width - 6);
      labelX = boxLeft + halfW;
      elbowX = Math.max(item.anchorX + 10, boxLeft - 18);
    }

    byId.set(item.id, {
      id: item.id,
      anchorX: item.anchorX,
      anchorY: item.anchorY,
      elbowX,
      elbowY: y,
      labelX,
      labelY: y,
      side,
      visible,
    });
  };

  for (const w of leftCol) finalize(w);
  for (const w of rightCol) finalize(w);
  for (const w of hidden) {
    byId.set(w.item.id, {
      id: w.item.id,
      anchorX: w.item.anchorX,
      anchorY: w.item.anchorY,
      elbowX: w.item.anchorX,
      elbowY: w.item.anchorY,
      labelX: w.item.anchorX,
      labelY: w.item.anchorY,
      side: 1,
      visible: false,
    });
  }

  return items.map((item) => byId.get(item.id)!);
}

/**
 * Generates a self-contained HTML snippet using three from esm.sh importmap
 * with the current parts array serialized, animating smoothly on page scroll.
 */
export function buildEmbedHtml(
  productName: string,
  parts: PartSnapshot[],
  params: {
    distance: number;
    stagger: number;
    envIntensity: number;
  },
): string {
  const safeTitle = productName.replace(/[<>&"]/g, "");
  const serializedParts = JSON.stringify(
    parts.map((p) => ({
      id: p.id,
      label: p.label,
      dir: p.dir.map((n) => Number(n.toFixed(3))),
      distance: Number(p.distance.toFixed(3)),
      order: p.order,
    })),
    null,
    2,
  );

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle} — Exploded View</title>
  <style>
    * { box-sizing: border-box; margin: 0; }
    body { background: #121318; color: #f2f2ef; font-family: system-ui, sans-serif; height: 320vh; }
    .stage { position: sticky; top: 0; height: 100vh; width: 100%; overflow: hidden; }
    canvas { display: block; width: 100%; height: 100%; }
    .hud { position: fixed; left: 24px; bottom: 24px; font: 500 12px/1.4 ui-monospace, monospace; opacity: 0.75; letter-spacing: 0.06em; text-transform: uppercase; }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://esm.sh/three@0.180.0",
        "three/addons/": "https://esm.sh/three@0.180.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div class="stage"><canvas id="c"></canvas></div>
  <div class="hud">${safeTitle} · Scroll to explode · <span id="pct">0%</span></div>
  <script type="module">
    import * as THREE from "three";
    import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

    const PARTS = ${serializedParts};
    const CONFIG = { distance: ${params.distance.toFixed(2)}, stagger: ${params.stagger.toFixed(2)}, envIntensity: ${params.envIntensity.toFixed(2)} };

    const canvas = document.getElementById("c");
    const pctEl = document.getElementById("pct");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#121318");
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = CONFIG.envIntensity;

    const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 1.1, 5.4);

    const root = new THREE.Group();
    scene.add(root);

    // Replace these placeholder primitives with your GLB nodes matched by part.id
    const maxOrder = Math.max(1, ...PARTS.map((p) => p.order));
    const meshes = PARTS.map((part, i) => {
      const geo = i % 2 === 0
        ? new THREE.CylinderGeometry(0.45 - (i % 4) * 0.06, 0.45 - (i % 4) * 0.06, 0.12, 36)
        : new THREE.BoxGeometry(0.55, 0.16, 0.55);
      const mat = new THREE.MeshPhysicalMaterial({
        color: i === 0 ? "#e5e94b" : "#9aa0ab",
        metalness: 0.72,
        roughness: 0.28,
        clearcoat: 0.35,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = part.id;
      root.add(mesh);
      return { mesh, part };
    });

    let targetT = 0, currentT = 0, velocity = 0;
    const onScroll = () => {
      const maxScroll = Math.max(1, document.body.scrollHeight - window.innerHeight);
      targetT = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const resize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", resize);
    resize();

    let last = performance.now();
    function frame(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const omega = 10;
      const x = currentT - targetT;
      const exp = Math.exp(-omega * dt);
      currentT = targetT + (x + (velocity + omega * x) * dt) * exp;
      velocity = (velocity - (velocity + omega * x) * omega * dt) * exp;

      for (const { mesh, part } of meshes) {
        const rank = 1 - part.order / maxOrder;
        const delay = rank * CONFIG.stagger * 0.55;
        const local = Math.min(1, Math.max(0, (currentT - delay) / Math.max(0.25, 1 - CONFIG.stagger * 0.55)));
        const eased = 1 - Math.pow(1 - local, 3);
        const d = part.distance * CONFIG.distance * eased;
        mesh.position.set(part.dir[0] * d, part.dir[1] * d, part.dir[2] * d);
      }

      root.rotation.y += dt * 0.18;
      camera.position.z = 5.2 + currentT * 1.6;
      camera.lookAt(0, 0, 0);
      pctEl.textContent = Math.round(currentT * 100) + "%";
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  </script>
</body>
</html>`;
}
