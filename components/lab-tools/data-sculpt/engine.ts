/**
 * The Data Sculpt stage: one renderer, one camera, a studio ground, and a form
 * runtime that is rebuilt when the data, form, material or relief changes.
 * Nothing here touches React per frame.
 */

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Dataset } from "./parse.ts";
import { normaliseDataset, type Normalised } from "./data.ts";
import type { BackgroundId, SculptForm, SculptMaterial } from "./types.ts";
import { SERIES_COLORS, backgroundById } from "./types.ts";
import { disposeObject3D } from "./convert.ts";
import { buildExportGroup, exportGlb as glbFromScene } from "./export-glb.ts";
import { createFormRuntime, type FormRuntime, type RuntimeHit } from "./runtimes.ts";
import { springAt, stepSpring } from "./spring.ts";
export type SculptureParams = {
  form: SculptForm;
  material: SculptMaterial;
  relief: number;
  keyAngle: number;
  softness: number;
  background: BackgroundId;
  turntable: boolean;
};

export type EngineCallbacks = {
  onHover: (hit: RuntimeHit | null) => void;
  onContextLost: (lost: boolean) => void;
  onError: (message: string) => void;
};

const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const CAMERA_FOV = 30;
const BASE_AZIMUTH = 0.64;
const BASE_ELEVATION = 0.48;

function gradientTexture(top: string, bottom: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 8, 512);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

function radialTexture(stops: readonly [number, string][]): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The PNG could not be captured."))),
      "image/png",
    );
  });
}

export class SculptureEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly stage: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envTarget: THREE.WebGLRenderTarget;

  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;

  private readonly groundMaterial: THREE.MeshBasicMaterial;
  private readonly shadowMaterial: THREE.MeshBasicMaterial;
  private readonly shadowMesh: THREE.Mesh;
  private readonly groundTexture: THREE.CanvasTexture;
  private readonly shadowTexture: THREE.CanvasTexture;
  private backgroundTexture: THREE.CanvasTexture;

  private dataset: Dataset | null = null;
  private normalised: Normalised | null = null;
  private params: SculptureParams;
  private reducedMotion: boolean;
  private runtime: FormRuntime | null = null;

  private width = 1;
  private height = 1;
  private fitHalfWidth = 1.8;
  private fitHalfHeight = 1.5;
  private focusY = 0.6;

  private azimuth = springAt(BASE_AZIMUTH);
  private targetAzimuth = BASE_AZIMUTH;
  private elevation = springAt(BASE_ELEVATION);
  private targetElevation = BASE_ELEVATION;
  private zoom = springAt(1);
  private targetZoom = 1;

  private pointer = new THREE.Vector2(-4, -4);
  private pointerInside = false;
  private pointerDown = false;
  private lastPointer = { x: 0, y: 0 };
  private dragDistance = 0;
  private dragVelocity = 0;
  private lastInteraction = 0;
  private lastHoverCheck = 0;
  private hoverKey: string | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly cameraTarget = new THREE.Vector3();

  private elapsed = 0;
  private lastTime = 0;
  private rafId = 0;
  private running = false;
  private visible = true;
  private contextLost = false;
  private disposed = false;

  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;

  constructor(
    canvas: HTMLCanvasElement,
    stage: HTMLElement,
    params: SculptureParams,
    reducedMotion: boolean,
    callbacks: EngineCallbacks,
  ) {
    this.canvas = canvas;
    this.stage = stage;
    this.params = { ...params };
    this.reducedMotion = reducedMotion;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 60);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    const room = new RoomEnvironment();
    this.envTarget = this.pmrem.fromScene(room, 0.035);
    room.dispose();
    this.scene.environment = this.envTarget.texture;

    this.keyLight = new THREE.DirectionalLight("#fff3e2", 1.6);
    this.rimLight = new THREE.DirectionalLight("#c6d5ff", 0.55);
    this.hemiLight = new THREE.HemisphereLight("#e4e9f4", "#2a221a", 0.3);
    this.scene.add(this.keyLight, this.rimLight, this.hemiLight);

    this.backgroundTexture = gradientTexture("#453e35", "#1c1a17");
    this.scene.background = this.backgroundTexture;
    this.scene.fog = new THREE.Fog("#1c1a17", 7.5, 17);

    this.groundTexture = radialTexture([
      [0, "rgba(255,246,228,0.72)"],
      [0.42, "rgba(255,246,228,0.28)"],
      [1, "rgba(255,246,228,0)"],
    ]);
    this.shadowTexture = radialTexture([
      [0, "rgba(0,0,0,0.9)"],
      [0.45, "rgba(0,0,0,0.4)"],
      [1, "rgba(0,0,0,0)"],
    ]);

    this.groundMaterial = new THREE.MeshBasicMaterial({
      map: this.groundTexture,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), this.groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.name = "Studio pool";
    this.scene.add(ground);

    this.shadowMaterial = new THREE.MeshBasicMaterial({
      map: this.shadowTexture,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.shadowMaterial);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = -0.008;
    this.shadowMesh.name = "Contact shadow";
    this.scene.add(this.shadowMesh);

    this.applyBackground();
    this.applyLighting();

    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerUp);
    this.canvas.addEventListener("pointerleave", this.onPointerLeave);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.canvas.addEventListener("dblclick", this.onDoubleClick);
    this.canvas.addEventListener("keydown", this.onKeyDown);
    this.canvas.addEventListener("webglcontextlost", this.onContextLost);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored);
    document.addEventListener("visibilitychange", this.syncLoop);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.stage);
    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.visible = entries[0]?.isIntersecting ?? true;
        this.syncLoop();
      },
      { threshold: 0.02 },
    );
    this.intersectionObserver.observe(this.stage);

    this.handleResize();
    this.syncLoop();
  }

  /* ───────────── public API ───────────── */

  setDataset(dataset: Dataset): void {
    this.dataset = dataset;
    this.normalised = normaliseDataset(dataset);
    this.rebuild();
  }

  setParams(next: SculptureParams): void {
    const previous = this.params;
    this.params = { ...next };
    const rebuild =
      previous.form !== next.form ||
      previous.material !== next.material ||
      previous.relief !== next.relief;
    if (rebuild) this.rebuild();
    if (previous.background !== next.background) this.applyBackground();
    this.applyLighting();
    if (!next.turntable) this.targetAzimuth = this.azimuth.value;
  }

  setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return;
    this.reducedMotion = reduced;
    this.rebuild();
  }

  resetView(): void {
    this.targetAzimuth = BASE_AZIMUTH;
    this.targetElevation = BASE_ELEVATION;
    this.targetZoom = 1;
    this.lastInteraction = performance.now();
  }

  async capturePng(): Promise<Blob> {
    const previousRatio = this.renderer.getPixelRatio();
    try {
      this.renderer.setPixelRatio(2);
      this.renderer.setSize(this.width, this.height, false);
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.camera);
      return await canvasBlob(this.renderer.domElement);
    } finally {
      this.renderer.setPixelRatio(previousRatio);
      this.renderer.setSize(this.width, this.height, false);
      this.renderer.render(this.scene, this.camera);
    }
  }

  async exportGlb(): Promise<ArrayBuffer> {
    if (!this.dataset || !this.normalised) throw new Error("There is no table to export yet.");
    const group = buildExportGroup(this.params.form, this.dataset, this.normalised.values, {
      material: this.params.material,
      relief: this.params.relief,
    });
    try {
      return await glbFromScene(group);
    } finally {
      disposeObject3D(group);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("dblclick", this.onDoubleClick);
    this.canvas.removeEventListener("keydown", this.onKeyDown);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    document.removeEventListener("visibilitychange", this.syncLoop);

    this.runtime?.dispose();
    this.runtime = null;
    disposeObject3D(this.scene);
    this.backgroundTexture.dispose();
    this.groundTexture.dispose();
    this.shadowTexture.dispose();
    this.envTarget.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }

  /* ───────────── scene ───────────── */

  private rebuild(): void {
    if (!this.dataset || !this.normalised) return;
    const previous = this.runtime?.snapshot ?? null;
    if (this.runtime) {
      this.scene.remove(this.runtime.group);
      this.runtime.dispose();
      this.runtime = null;
    }
    try {
      this.runtime = createFormRuntime({
        form: this.params.form,
        dataset: this.dataset,
        values: this.normalised.values,
        relief: this.params.relief,
        material: this.params.material,
        colors: this.seriesColors(),
        previous,
        reducedMotion: this.reducedMotion,
      });
      this.scene.add(this.runtime.group);
    } catch (error) {
      this.callbacks.onError(
        error instanceof Error ? error.message : "The sculpture could not be built.",
      );
      return;
    }
    this.elapsed = 0;
    this.clearHover();
    this.updateCameraFit();
    this.updateShadow();
    this.applyLighting();
  }

  private seriesColors(): string[] {
    const palette = SERIES_COLORS[this.params.material];
    return (
      this.normalised?.raw.map((_, index) => palette[index % palette.length]) ?? []
    );
  }

  private updateCameraFit(): void {
    if (!this.runtime) {
      this.fitHalfWidth = 1.8;
      this.fitHalfHeight = 1.5;
      this.focusY = 0.7;
      return;
    }
    const { width, depth, top } = this.runtime;
    const horizontal = Math.hypot(width, depth) / 2;
    this.fitHalfWidth = horizontal * 1.04;
    this.fitHalfHeight = (Math.max(0.35, top) / 2) * 1.12 + horizontal * 0.34;
    this.focusY = Math.max(0.35, top * 0.36);
  }

  private updateShadow(): void {
    if (!this.runtime) return;
    this.shadowMesh.scale.set(
      Math.max(0.5, this.runtime.width * 0.66),
      Math.max(0.5, this.runtime.depth * 0.66),
      1,
    );
    this.shadowMesh.position.z = 0;
  }

  private applyBackground(): void {
    const background = backgroundById(this.params.background);
    this.backgroundTexture.dispose();
    this.backgroundTexture = gradientTexture(background.top, background.bottom);
    this.scene.background = this.backgroundTexture;
    this.scene.fog = new THREE.Fog(background.bottom, 7.5, 17);
    this.groundMaterial.color.set(background.pool);
  }

  private applyLighting(): void {
    const background = backgroundById(this.params.background);
    const angle = (this.params.keyAngle * Math.PI) / 180;
    const soft = clamp(this.params.softness, 0, 1);
    this.keyLight.position.set(Math.cos(angle) * 6, 6.6, Math.sin(angle) * 6);
    this.keyLight.intensity = lerp(2.2, 0.9, soft);
    this.rimLight.position.set(-Math.cos(angle) * 5, 3.6, -Math.sin(angle) * 5);
    this.rimLight.intensity = lerp(0.72, 0.42, soft);
    this.hemiLight.intensity = lerp(0.18, 0.42, soft);
    this.scene.environmentIntensity = lerp(0.38, 1.15, soft);
    this.shadowMaterial.opacity = lerp(0.82, 0.36, soft) * background.shadow;
  }

  private clearHover(): void {
    this.pointerInside = false;
    if (this.hoverKey !== null) {
      this.hoverKey = null;
      this.callbacks.onHover(null);
    }
  }

  /* ───────────── loop ───────────── */

  private syncLoop = (): void => {
    const shouldRun = this.visible && !document.hidden && !this.disposed && !this.contextLost;
    if (shouldRun && !this.running) this.startLoop();
    if (!shouldRun && this.running) this.stopLoop();
  };

  private startLoop(): void {
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    const dt = clamp((now - this.lastTime) / 1000, 0, 1 / 20);
    this.lastTime = now;
    this.elapsed += dt;
    this.updateCamera(dt);
    this.runtime?.update(dt, this.elapsed);
    this.renderer.render(this.scene, this.camera);
    if (this.pointerInside && !this.pointerDown && now - this.lastHoverCheck > 90) {
      this.lastHoverCheck = now;
      this.updateHover();
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  private updateCamera(dt: number): void {
    if (
      this.params.turntable &&
      !this.pointerDown &&
      !this.reducedMotion &&
      performance.now() - this.lastInteraction > 2600
    ) {
      this.targetAzimuth += dt * 0.055;
    }
    if (this.reducedMotion) {
      // Keep drags responsive but settle instantly.
      this.azimuth.value = this.targetAzimuth;
      this.elevation.value = this.targetElevation;
      this.zoom.value = this.targetZoom;
    } else {
      stepSpring(this.azimuth, this.targetAzimuth, dt, 90, 19);
      stepSpring(this.elevation, this.targetElevation, dt, 90, 19);
      stepSpring(this.zoom, this.targetZoom, dt, 110, 20);
    }

    const aspect = Math.max(0.25, this.camera.aspect);
    const halfFov = (this.camera.fov * Math.PI) / 360;
    const tangent = Math.tan(halfFov);
    const fitHeight = this.fitHalfHeight / tangent;
    const fitWidth = this.fitHalfWidth / (tangent * aspect);
    const distance =
      (Math.max(fitHeight, fitWidth) + this.fitHalfWidth * 0.25) *
      1.06 *
      clamp(this.zoom.value, 0.6, 2);

    const elevation = clamp(this.elevation.value, 0.08, 1.18);
    const azimuth = this.azimuth.value;
    this.cameraTarget.set(0, this.focusY, 0);
    this.camera.position.set(
      Math.sin(azimuth) * Math.cos(elevation) * distance,
      this.focusY + Math.sin(elevation) * distance,
      Math.cos(azimuth) * Math.cos(elevation) * distance,
    );
    this.camera.lookAt(this.cameraTarget);
  }

  private handleResize(): void {
    const width = Math.max(1, Math.round(this.stage.clientWidth));
    const height = Math.max(1, Math.round(this.stage.clientHeight));
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /* ───────────── picking ───────────── */

  private updatePointer(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  private updateHover(): void {
    if (!this.runtime) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.runtime.pick, false);
    const hit = hits[0] ? this.runtime.hitAt(hits[0].object, hits[0].point) : null;
    const key = hit?.key ?? null;
    if (key !== this.hoverKey) {
      this.hoverKey = key;
      this.callbacks.onHover(hit);
    }
  }

  /* ───────────── events ───────────── */

  private onPointerDown = (event: PointerEvent): void => {
    this.pointerDown = true;
    this.lastPointer = { x: event.clientX, y: event.clientY };
    this.dragDistance = 0;
    this.dragVelocity = 0;
    this.lastInteraction = performance.now();
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best effort.
    }
    this.canvas.focus({ preventScroll: true });
    this.canvas.style.cursor = "grabbing";
  };

  private onPointerMove = (event: PointerEvent): void => {
    this.updatePointer(event);
    this.pointerInside = true;
    if (!this.pointerDown) {
      if (performance.now() - this.lastHoverCheck > 45) {
        this.lastHoverCheck = performance.now();
        this.updateHover();
      }
      return;
    }
    const dx = event.clientX - this.lastPointer.x;
    const dy = event.clientY - this.lastPointer.y;
    this.lastPointer = { x: event.clientX, y: event.clientY };
    this.dragDistance += Math.abs(dx) + Math.abs(dy);
    this.dragVelocity = dx;
    this.targetAzimuth -= dx * 0.0062;
    this.targetElevation = clamp(this.targetElevation + dy * 0.0042, 0.1, 1.16);
    this.lastInteraction = performance.now();
    this.clearHover();
    this.pointerInside = false;
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.dragDistance < 6) {
      // A tap inspects a value on touch screens, where there is no hover.
      this.dragVelocity = 0;
      this.updatePointer(event);
      this.updateHover();
      this.pointerInside = false;
    } else {
      this.targetAzimuth -= this.dragVelocity * 0.05;
    }
    this.lastInteraction = performance.now();
    this.canvas.style.cursor = "grab";
    try {
      this.canvas.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore.
    }
  };

  private onPointerLeave = (event: PointerEvent): void => {
    if (this.pointerDown) return;
    // Touch has no hover: keep the tapped readout until the next tap.
    if (event.pointerType === "touch") return;
    this.pointerInside = false;
    this.clearHover();
  };

  private onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.targetZoom = clamp(this.targetZoom * Math.exp(event.deltaY * 0.0011), 0.62, 1.85);
    this.lastInteraction = performance.now();
  };

  private onDoubleClick = (): void => {
    this.resetView();
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    const step = 0.1;
    if (event.key === "ArrowLeft") this.targetAzimuth += step;
    else if (event.key === "ArrowRight") this.targetAzimuth -= step;
    else if (event.key === "ArrowUp") this.targetElevation = clamp(this.targetElevation + 0.07, 0.1, 1.16);
    else if (event.key === "ArrowDown") this.targetElevation = clamp(this.targetElevation - 0.07, 0.1, 1.16);
    else if (event.key === "+" || event.key === "=") this.targetZoom = clamp(this.targetZoom * 0.9, 0.62, 1.85);
    else if (event.key === "-" || event.key === "_") this.targetZoom = clamp(this.targetZoom * 1.1, 0.62, 1.85);
    else if (event.key === "0" || event.key === "Home") this.resetView();
    else return;
    event.preventDefault();
    this.lastInteraction = performance.now();
  };

  private onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost(true);
    this.syncLoop();
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.callbacks.onContextLost(false);
    this.renderer.resetState();
    this.syncLoop();
  };
}
