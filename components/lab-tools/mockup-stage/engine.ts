/**
 * The Mockup Stage renderer. One WebGL context, one studio environment, a
 * procedurally built subject and a camera that springs between poses. React
 * never drives a frame; settings arrive as imperatively applied updates.
 */

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { backgroundById, isTransparent, type BackgroundId } from "./backgrounds.ts";
import { buildDevice, type BuiltDevice, type ScreenSurface } from "./build.ts";
import {
  DUO_SECONDARY,
  DEVICE_TILT,
  deviceById,
  materialById,
  type DeviceId,
  type DeviceSpec,
  type MaterialId,
} from "./devices.ts";
import {
  SAMPLE_ASPECT,
  createBlurCanvas,
  createSampleCanvas,
} from "./sample.ts";
import {
  captureSize,
  screenContentRect,
  textureCrop,
  type FitMode,
} from "./fit.ts";
import type { MediaSource } from "./media.ts";
import {
  CAMERA_PRESETS,
  ROTATION_RANGE,
  TILT_RANGE,
  cameraDistanceForBox,
  cameraPosition,
  clampRotation,
  clampTilt,
  degrees,
  duoLayout,
  orbitAt,
  radians,
  sceneById,
  sceneDeviceRotation,
  sceneFloat,
  type CameraPresetId,
  type SceneId,
} from "./scenes.ts";

export interface StageSettings {
  device: DeviceId;
  material: MaterialId;
  scene: SceneId;
  background: BackgroundId;
  fit: FitMode;
  rotation: number;
  tilt: number;
  scale: number;
  shadow: number;
  animate: boolean;
}

export interface StageView {
  rotation: number;
  tilt: number;
}

export interface EngineCallbacks {
  onReady?: () => void;
  onView?: (view: StageView) => void;
  onContextLost?: (lost: boolean) => void;
}

const CAMERA_FOV = 30;
const CAMERA_PADDING = 1.12;

interface ActiveDevice {
  spec: DeviceSpec;
  built: BuiltDevice;
}

interface CaptureState {
  start: number;
  duration: number;
  preset: CameraPresetId;
}

function springStep(
  value: number,
  velocity: number,
  target: number,
  dt: number,
  stiffness: number,
  damping: number,
): { value: number; velocity: number } {
  const force = (target - value) * stiffness - velocity * damping;
  const nextVelocity = velocity + force * dt;
  return { value: value + nextVelocity * dt, velocity: nextVelocity };
}

function shadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    const gradient = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
    gradient.addColorStop(0, "rgba(18,16,12,0.72)");
    gradient.addColorStop(0.38, "rgba(18,16,12,0.4)");
    gradient.addColorStop(0.72, "rgba(18,16,12,0.12)");
    gradient.addColorStop(1, "rgba(18,16,12,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function floorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(256, 256, 10, 256, 256, 254);
    gradient.addColorStop(0, "rgba(255,250,237,0.5)");
    gradient.addColorStop(0.55, "rgba(255,250,237,0.16)");
    gradient.addColorStop(1, "rgba(255,250,237,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 512);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function gradientTexture(top: string, bottom: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 512);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

export class MockupEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly stage: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envTarget: THREE.WebGLRenderTarget;

  private readonly holder = new THREE.Group();
  private readonly subject = new THREE.Group();
  private readonly ground = new THREE.Group();
  private readonly shadowGroup = new THREE.Group();

  private readonly shadowMaterial: THREE.MeshBasicMaterial;
  private readonly shadowGeometry: THREE.PlaneGeometry;
  private readonly shadowTexture: THREE.CanvasTexture;
  private readonly floorMaterial: THREE.MeshBasicMaterial;
  private readonly floorGeometry: THREE.PlaneGeometry;
  private readonly floorTexture: THREE.CanvasTexture;
  private readonly floorMesh: THREE.Mesh;

  private settings: StageSettings;
  private media: MediaSource | null = null;
  private active: ActiveDevice[] = [];
  private backgroundTexture: THREE.Texture | null = null;
  private reducedMotion: boolean;

  private subjectSize = new THREE.Vector3(1.5, 3, 0.2);
  private subjectTarget = new THREE.Vector3();
  private capture: CaptureState | null = null;

  private targetAzimuth: number;
  private targetElevation: number;
  private currentAzimuth: number;
  private currentElevation: number;
  private azimuthVelocity = 0;
  private elevationVelocity = 0;

  private width = 1;
  private height = 1;
  private elapsed = 0;
  private lastTime = 0;
  private rafId = 0;
  private running = false;
  private visible = true;
  private contextLost = false;
  private disposed = false;
  private readySent = false;

  private dragging = false;
  private pointerId = -1;
  private lastPointer = { x: 0, y: 0 };
  private lastViewNotify = 0;

  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;

  constructor(
    canvas: HTMLCanvasElement,
    stage: HTMLElement,
    settings: StageSettings,
    reducedMotion: boolean,
    callbacks: EngineCallbacks = {},
  ) {
    this.canvas = canvas;
    this.stage = stage;
    this.settings = { ...settings };
    this.reducedMotion = reducedMotion;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.05, 100);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    const room = new RoomEnvironment();
    this.envTarget = this.pmrem.fromScene(room, 0.04);
    room.dispose();
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.92;

    const key = new THREE.DirectionalLight("#fff6e8", 1.85);
    key.position.set(4.5, 7.2, 6);
    const rim = new THREE.DirectionalLight("#b7c8ff", 0.8);
    rim.position.set(-5.5, 3.4, -4.5);
    const fill = new THREE.DirectionalLight("#f4efe3", 0.38);
    fill.position.set(-1.5, -3.5, 4.5);
    this.scene.add(key, rim, fill);

    this.holder.add(this.subject, this.ground);
    this.ground.add(this.shadowGroup);
    this.scene.add(this.holder);

    this.shadowTexture = shadowTexture();
    this.shadowGeometry = new THREE.PlaneGeometry(1, 1);
    this.shadowMaterial = new THREE.MeshBasicMaterial({
      map: this.shadowTexture,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.floorTexture = floorTexture();
    this.floorGeometry = new THREE.PlaneGeometry(42, 42);
    this.floorMaterial = new THREE.MeshBasicMaterial({
      map: this.floorTexture,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.floorMesh = new THREE.Mesh(this.floorGeometry, this.floorMaterial);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.ground.add(this.floorMesh);

    this.targetAzimuth = radians(clampRotation(settings.rotation));
    this.targetElevation = radians(clampTilt(settings.tilt));
    this.currentAzimuth = this.targetAzimuth;
    this.currentElevation = this.targetElevation;

    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerUp);
    this.canvas.addEventListener("pointerleave", this.onPointerUp);
    this.canvas.addEventListener("keydown", this.onKeyDown);
    this.canvas.addEventListener("dblclick", this.onDoubleClick);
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
      { threshold: 0.01 },
    );
    this.intersectionObserver.observe(this.stage);

    this.handleResize();
    this.rebuild();
    this.applyBackground();
    this.syncLoop();
  }

  /* ───────────────────────── public API ───────────────────────── */

  setSettings(next: StageSettings): void {
    const previous = this.settings;
    this.settings = { ...next };
    const rebuild =
      previous.device !== next.device ||
      previous.material !== next.material ||
      previous.scene !== next.scene;
    if (rebuild) {
      this.rebuild();
      return;
    }
    if (previous.background !== next.background) this.applyBackground();
    if (previous.fit !== next.fit) this.layoutScreens();
    if (previous.scale !== next.scale) {
      this.holder.scale.setScalar(next.scale);
      this.updateCameraDistance();
    }
    if (previous.shadow !== next.shadow) this.applyShadow();
    this.targetAzimuth = radians(clampRotation(next.rotation));
    this.targetElevation = radians(clampTilt(next.tilt));
  }

  setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return;
    this.reducedMotion = reduced;
    if (reduced) {
      this.currentAzimuth = this.targetAzimuth;
      this.currentElevation = this.targetElevation;
      this.azimuthVelocity = 0;
      this.elevationVelocity = 0;
    }
    if (this.media?.kind === "video") {
      if (reduced) this.media.video.pause();
      else void this.media.video.play().catch(() => {});
    }
  }

  setMedia(media: MediaSource | null): void {
    this.media = media;
    if (media?.kind === "video" && !this.reducedMotion) {
      void media.video.play().catch(() => {});
    }
    this.applyScreenTextures();
    if (backgroundById(this.settings.background).kind === "blur") this.applyBackground();
  }

  beginOrbitCapture(seconds: number, preset: CameraPresetId): void {
    this.capture = {
      start: performance.now(),
      duration: Math.max(0.5, seconds) * 1000,
      preset,
    };
    this.syncLoop();
  }

  endOrbitCapture(): void {
    this.capture = null;
    this.syncLoop();
  }

  resetView(): void {
    const scene = sceneById(this.settings.scene);
    this.targetAzimuth = radians(scene.rotation);
    this.targetElevation = radians(
      scene.id === "flat" ? scene.tilt : Math.max(scene.tilt, DEVICE_TILT[this.settings.device]),
    );
    this.notifyView(true);
  }

  async capturePng(ratio: 1 | 2, transparent: boolean): Promise<Blob> {
    if (this.disposed) throw new Error("The stage is closed.");
    const pixel = captureSize(this.width, this.height, ratio);
    const previousRatio = this.renderer.getPixelRatio();
    const previousBackground = this.scene.background;
    const previousAlpha = this.renderer.getClearAlpha();
    const shadowsVisible = this.shadowGroup.visible;
    const groundVisible = this.ground.visible;
    try {
      if (transparent) {
        this.scene.background = null;
        this.renderer.setClearAlpha(0);
        this.ground.visible = false;
      }
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(pixel.width, pixel.height, false);
      this.camera.aspect = pixel.width / pixel.height;
      this.camera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.camera);
      return await new Promise<Blob>((resolve, reject) => {
        this.canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("The PNG could not be captured."))),
          "image/png",
        );
      });
    } finally {
      this.scene.background = previousBackground;
      this.renderer.setClearAlpha(previousAlpha);
      this.ground.visible = groundVisible;
      this.shadowGroup.visible = shadowsVisible;
      this.renderer.setPixelRatio(previousRatio);
      this.renderer.setSize(this.width, this.height, false);
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.camera);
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
    this.canvas.removeEventListener("pointerleave", this.onPointerUp);
    this.canvas.removeEventListener("keydown", this.onKeyDown);
    this.canvas.removeEventListener("dblclick", this.onDoubleClick);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    document.removeEventListener("visibilitychange", this.syncLoop);

    for (const entry of this.active) entry.built.dispose();
    this.active = [];
    this.subject.clear();
    this.shadowGroup.clear();
    this.backgroundTexture?.dispose();
    this.backgroundTexture = null;
    this.shadowTexture.dispose();
    this.shadowGeometry.dispose();
    this.shadowMaterial.dispose();
    this.floorTexture.dispose();
    this.floorGeometry.dispose();
    this.floorMaterial.dispose();
    this.envTarget.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.media = null;
  }

  /* ───────────────────────── subject ───────────────────────── */

  private rebuild(): void {
    for (const entry of this.active) entry.built.dispose();
    this.active = [];
    this.subject.clear();
    this.shadowGroup.clear();

    const device = deviceById(this.settings.device);
    const material = materialById(this.settings.material);
    const primary = buildDevice(device, material, "primary");
    this.subject.add(primary.group);
    this.active.push({ spec: device, built: primary });

    if (this.settings.scene === "duo") {
      const secondarySpec = deviceById(DUO_SECONDARY[device.id]);
      const secondary = buildDevice(secondarySpec, material, "secondary");
      this.subject.add(secondary.group);
      this.active.push({ spec: secondarySpec, built: secondary });
    }

    this.layoutDevices();
    this.measureWithLidsOpen();
    this.applyShadow();
    this.holder.scale.setScalar(this.settings.scale);
    this.applyScreenTextures();
    this.updateCameraDistance();
    this.targetAzimuth = radians(clampRotation(this.settings.rotation));
    this.targetElevation = radians(clampTilt(this.settings.tilt));
  }

  private layoutDevices(): void {
    const scene = this.settings.scene;
    for (const entry of this.active) {
      const group = entry.built.group;
      group.position.set(0, 0, 0);
      group.scale.setScalar(1);
      if (scene !== "duo" || this.active.length !== 2) {
        group.rotation.set(sceneDeviceRotation(scene, entry.spec.family), 0, 0);
      }
    }

    if (scene === "duo" && this.active.length === 2) {
      const first = this.active[0].built.size;
      const second = this.active[1].built.size;
      const placement = duoLayout(
        { width: first.x, height: first.y },
        { width: second.x, height: second.y },
      );
      const primary = this.active[0].built.group;
      primary.position.set(placement.primary.x, placement.primary.y, placement.primary.z);
      primary.rotation.set(0, placement.primary.rotationY, 0);
      primary.scale.setScalar(placement.primary.scale);

      const secondary = this.active[1].built.group;
      const secondaryRotation = sceneDeviceRotation(scene, this.active[1].spec.family);
      secondary.position.set(
        placement.secondary.x,
        placement.secondary.y,
        placement.secondary.z,
      );
      secondary.rotation.set(secondaryRotation, placement.secondary.rotationY, 0);
      secondary.scale.setScalar(placement.secondary.scale);
    }
  }

  private measureWithLidsOpen(): void {
    const lids = this.active
      .map((entry) => entry.built.lid)
      .filter((lid): lid is NonNullable<typeof lid> => lid !== null);
    const angles = lids.map((lid) => lid.angle);
    for (const lid of lids) lid.group.rotation.x = this.lidTarget();
    this.subject.updateMatrixWorld(true);
    this.buildShadows();
    this.measureSubject();
    lids.forEach((lid, index) => {
      lid.group.rotation.x = angles[index];
    });
  }

  private lidTarget(): number {
    return this.settings.scene === "flat" ? -0.46 : -0.12;
  }

  private buildShadows(): void {
    this.subject.updateMatrixWorld(true);
    const boxes = this.active.map((entry) => new THREE.Box3().setFromObject(entry.built.group));
    if (boxes.length === 0) return;
    const floor = Math.min(...boxes.map((box) => box.min.y)) - 0.03;

    boxes.forEach((box, index) => {
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const shadow = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
      shadow.rotation.x = -Math.PI / 2;
      const width = Math.max(0.6, size.x * 1.38);
      const depth = Math.max(0.34, size.z * 1.32 + 0.22);
      shadow.scale.set(width, depth, 1);
      shadow.position.set(center.x, floor + index * 0.002, center.z);
      this.shadowGroup.add(shadow);
    });

    const overall = new THREE.Box3().setFromObject(this.subject);
    const center = overall.getCenter(new THREE.Vector3());
    this.floorMesh.position.set(center.x, floor, center.z);
  }

  private measureSubject(): void {
    this.subject.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.subject);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    this.subjectSize = box.getSize(new THREE.Vector3());
    this.subjectTarget.copy(sphere.center);
  }

  private applyShadow(): void {
    const strength = Math.max(0, Math.min(100, this.settings.shadow)) / 100;
    this.shadowMaterial.opacity = 0.58 * strength;
    this.shadowGroup.visible = strength > 0.005;
    this.floorMaterial.opacity = 0.22 + strength * 0.4;
  }

  /* ───────────────────────── screens ───────────────────────── */

  private contentAspect(surface: ScreenSurface): number {
    if (this.media) return Math.max(0.05, this.media.aspect);
    const screenAspect = surface.width / surface.height;
    return screenAspect < 1 ? screenAspect : SAMPLE_ASPECT;
  }

  private applyScreenTextures(): void {
    for (const entry of this.active) {
      for (const surface of entry.built.screens) {
        surface.texture?.dispose();
        const texture = this.createTexture(surface);
        surface.texture = texture;
        surface.mesh.material.map = texture;
        surface.mesh.material.needsUpdate = true;
      }
    }
    this.layoutScreens();
  }

  private createTexture(surface: ScreenSurface): THREE.Texture {
    let texture: THREE.Texture;
    if (this.media?.kind === "video") {
      const video = new THREE.VideoTexture(this.media.video);
      video.minFilter = THREE.LinearFilter;
      video.magFilter = THREE.LinearFilter;
      video.generateMipmaps = false;
      texture = video;
    } else {
      const image =
        this.media?.kind === "image"
          ? this.media.image
          : createSampleCanvas(surface.variant, surface.width / surface.height);
      texture = new THREE.Texture(image);
      texture.generateMipmaps = true;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
    }
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    return texture;
  }

  private layoutScreens(): void {
    for (const entry of this.active) {
      for (const surface of entry.built.screens) {
        const aspect = this.contentAspect(surface);
        const rect = screenContentRect(
          aspect,
          surface.width,
          surface.height,
          this.settings.fit,
        );
        surface.mesh.scale.set(rect.width, rect.height, 1);
        surface.mesh.position.set(
          rect.x + rect.width / 2 - surface.width / 2,
          -(rect.y + rect.height / 2 - surface.height / 2),
          0,
        );
        if (surface.texture) {
          const crop = textureCrop(aspect, surface.width / surface.height, this.settings.fit);
          surface.texture.repeat.set(crop.repeatX, crop.repeatY);
          surface.texture.offset.set(crop.offsetX, crop.offsetY);
        }
      }
    }
  }

  /* ───────────────────────── background ───────────────────────── */

  private applyBackground(): void {
    this.backgroundTexture?.dispose();
    this.backgroundTexture = null;
    this.scene.background = null;
    this.renderer.setClearAlpha(1);

    const id = this.settings.background;
    const transparent = isTransparent(id);
    this.ground.visible = !transparent;
    if (transparent) {
      this.renderer.setClearAlpha(0);
      return;
    }
    const spec = backgroundById(id);
    if (spec.kind === "gradient") {
      const texture = gradientTexture(spec.top, spec.bottom);
      this.backgroundTexture = texture;
      this.scene.background = texture;
      return;
    }
    if (spec.kind === "blur") {
      const source =
        this.media?.kind === "video"
          ? this.media.video
          : this.media?.kind === "image"
            ? this.media.image
            : createSampleCanvas("primary");
      const texture = new THREE.CanvasTexture(createBlurCanvas(source));
      texture.colorSpace = THREE.SRGBColorSpace;
      this.backgroundTexture = texture;
      this.scene.background = texture;
      return;
    }
    this.scene.background = new THREE.Color(spec.top);
  }

  /* ───────────────────────── camera & loop ───────────────────────── */

  private updateCameraDistance(): void {
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  private updateMotion(dt: number): void {
    if (this.reducedMotion) {
      this.currentAzimuth = this.targetAzimuth;
      this.currentElevation = this.targetElevation;
    } else {
      const azimuth = springStep(
        this.currentAzimuth,
        this.azimuthVelocity,
        this.targetAzimuth,
        dt,
        82,
        17,
      );
      this.currentAzimuth = azimuth.value;
      this.azimuthVelocity = azimuth.velocity;
      const elevation = springStep(
        this.currentElevation,
        this.elevationVelocity,
        this.targetElevation,
        dt,
        82,
        17,
      );
      this.currentElevation = elevation.value;
      this.elevationVelocity = elevation.velocity;
    }

    for (const entry of this.active) {
      const lid = entry.built.lid;
      if (!lid) continue;
      const target = this.lidTarget();
      if (this.reducedMotion || !this.settings.animate) {
        lid.angle = target;
        lid.velocity = 0;
      } else {
        const step = springStep(lid.angle, lid.velocity, target, dt, 110, 14);
        lid.angle = step.value;
        lid.velocity = step.velocity;
      }
      lid.group.rotation.x = lid.angle;
    }

    const float = sceneFloat(this.settings.scene);
    const bob =
      this.settings.animate && !this.reducedMotion && float.amplitude > 0
        ? Math.sin(this.elapsed * float.speed) * float.amplitude
        : 0;
    this.subject.position.y = bob;

    let azimuth = this.currentAzimuth;
    let elevation = this.currentElevation;
    let distanceScale = 1;

    if (this.capture) {
      const progress = Math.min(
        1,
        Math.max(0, (performance.now() - this.capture.start) / this.capture.duration),
      );
      const sample = orbitAt(
        this.capture.preset,
        progress,
        radians(this.settings.rotation),
        radians(this.settings.tilt),
      );
      azimuth = sample.azimuth;
      elevation = sample.elevation;
      distanceScale = sample.distanceScale;
    } else if (
      this.settings.scene === "orbit" &&
      this.settings.animate &&
      !this.reducedMotion
    ) {
      azimuth += Math.sin(this.elapsed * 0.44) * radians(24);
    }

    const radiusScale = this.settings.scale;
    const distance =
      cameraDistanceForBox(
        {
          width: this.subjectSize.x * radiusScale,
          height: this.subjectSize.y * radiusScale,
          depth: this.subjectSize.z * radiusScale,
        },
        azimuth,
        elevation,
        CAMERA_FOV,
        this.width / Math.max(1, this.height),
        CAMERA_PADDING,
      ) * distanceScale;
    const target = new THREE.Vector3(
      this.subjectTarget.x * this.settings.scale,
      this.subjectTarget.y * this.settings.scale,
      this.subjectTarget.z * this.settings.scale,
    );
    target.y += bob * 0.35;
    const position = cameraPosition(azimuth, elevation, distance, target);
    this.camera.position.set(position.x, position.y, position.z);
    this.camera.lookAt(target);
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;
    this.updateMotion(dt);
    this.renderer.render(this.scene, this.camera);
    if (!this.readySent) {
      this.readySent = true;
      this.callbacks.onReady?.();
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  private syncLoop = (): void => {
    const shouldRun =
      !this.disposed &&
      (this.capture !== null ||
        (this.visible && !document.hidden && !this.contextLost));
    if (shouldRun && !this.running) {
      this.running = true;
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    } else if (!shouldRun && this.running) {
      this.running = false;
      cancelAnimationFrame(this.rafId);
    }
  };

  private stopLoop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private handleResize(): void {
    const rect = this.stage.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.updateCameraDistance();
    if (this.readySent) this.renderer.render(this.scene, this.camera);
  }

  /* ───────────────────────── input ───────────────────────── */

  private notifyView(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastViewNotify < 90) return;
    this.lastViewNotify = now;
    this.callbacks.onView?.({
      rotation: Math.round(degrees(this.targetAzimuth) * 10) / 10,
      tilt: Math.round(degrees(this.targetElevation) * 10) / 10,
    });
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.dragging = true;
    this.pointerId = event.pointerId;
    this.lastPointer = { x: event.clientX, y: event.clientY };
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.style.cursor = "grabbing";
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging || event.pointerId !== this.pointerId) return;
    const dx = event.clientX - this.lastPointer.x;
    const dy = event.clientY - this.lastPointer.y;
    this.lastPointer = { x: event.clientX, y: event.clientY };
    this.targetAzimuth = radians(
      clampRotation(degrees(this.targetAzimuth) - dx * 0.34),
    );
    this.targetElevation = radians(
      clampTilt(degrees(this.targetElevation) - dy * 0.28),
    );
    this.notifyView();
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    this.pointerId = -1;
    this.canvas.style.cursor = "";
    this.notifyView(true);
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    const step = 4;
    if (event.key === "ArrowLeft") {
      this.targetAzimuth = radians(clampRotation(degrees(this.targetAzimuth) - step));
    } else if (event.key === "ArrowRight") {
      this.targetAzimuth = radians(clampRotation(degrees(this.targetAzimuth) + step));
    } else if (event.key === "ArrowUp") {
      this.targetElevation = radians(clampTilt(degrees(this.targetElevation) + step));
    } else if (event.key === "ArrowDown") {
      this.targetElevation = radians(clampTilt(degrees(this.targetElevation) - step));
    } else if (event.key === "Home" || event.key === "0") {
      this.resetView();
      event.preventDefault();
      return;
    } else {
      return;
    }
    event.preventDefault();
    this.notifyView(true);
  };

  private onDoubleClick = (): void => {
    this.resetView();
  };

  private onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost?.(true);
    this.syncLoop();
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.callbacks.onContextLost?.(false);
    this.renderer.resetState();
    this.syncLoop();
  };
}

export const DEFAULT_STAGE_SETTINGS: StageSettings = {
  device: "phone",
  material: "titanium",
  scene: "hero",
  background: "studio",
  fit: "fit",
  rotation: 16,
  tilt: 8,
  scale: 1,
  shadow: 62,
  animate: true,
};

export const ROTATION_LIMITS = ROTATION_RANGE;
export const TILT_LIMITS = TILT_RANGE;
export const CAMERA_PRESET_OPTIONS = CAMERA_PRESETS.map((preset) => ({
  value: preset.id,
  label: preset.label,
}));
