/**
 * The Mockup Stage renderer. One WebGL context, a softbox studio environment,
 * a procedurally built subject and a camera that glides between poses. React
 * never drives a frame; settings arrive as imperatively applied updates.
 */

import * as THREE from "three";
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
import { SAMPLE_ASPECT, createBlurCanvas, createSampleCanvas } from "./sample.ts";
import { captureSize, screenContentRect, textureCrop, type FitMode } from "./fit.ts";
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
  easeOutExpo,
  orbitAt,
  radians,
  sceneById,
  sceneDeviceRotation,
  sceneFloat,
  smoothDamp,
  wallLayout,
  type CameraPresetId,
  type SceneId,
} from "./scenes.ts";
import {
  averageColor,
  backdropCanvas,
  buildEnvironment,
  createOverlay,
  cycloramaGeometry,
  wallPaintTexture,
  disposeScene,
  glowTexture,
  mirrorMaterial,
  softShadowTexture,
  type MirrorUniforms,
  type Overlay,
} from "./studio.ts";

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

const CAMERA_FOV = 28;
const CAMERA_PADDING = 1.13;
const COMPACT_PADDING = 1.03;
const FLOOR_GAP = 0.03;

interface ActiveDevice {
  spec: DeviceSpec;
  built: BuiltDevice;
  halo: THREE.Mesh | null;
  /** Position set by the layout; the float is added on top each frame. */
  base: THREE.Vector3;
  amplitude: number;
  phase: number;
  /** Pairs of original and mirrored nodes, walked in the same order. */
  mirror: Array<[THREE.Object3D, THREE.Object3D]>;
  mirrorRoot: THREE.Object3D | null;
}

interface CaptureState {
  start: number;
  duration: number;
  preset: CameraPresetId;
}

function springAdvance(
  state: { value: number; velocity: number },
  target: number,
  dt: number,
  stiffness: number,
  damping: number,
): void {
  const steps = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const force = (target - state.value) * stiffness - state.velocity * damping;
    state.velocity += force * h;
    state.value += state.velocity * h;
  }
}

function boundsOf(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.skipBounds) return;
    part.setFromObject(object);
    if (!part.isEmpty()) box.union(part);
  });
  return box;
}

export class MockupEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly stage: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private envKey = "";
  private readonly software: boolean;
  private readonly maxRatio: number;

  private readonly key: THREE.SpotLight;
  private readonly rim: THREE.DirectionalLight;
  private readonly fill: THREE.DirectionalLight;

  private readonly holder = new THREE.Group();
  private readonly subject = new THREE.Group();
  private readonly ground = new THREE.Group();
  private readonly shadowGroup = new THREE.Group();
  private readonly mirrorRoot = new THREE.Group();
  private readonly mirrorSubject = new THREE.Group();

  private readonly contactTexture: THREE.CanvasTexture;
  private readonly ambientTexture: THREE.CanvasTexture;
  private readonly contactMaterial: THREE.MeshBasicMaterial;
  private readonly ambientMaterial: THREE.MeshBasicMaterial;
  private readonly shadowGeometry: THREE.PlaneGeometry;
  private readonly glowMap: THREE.CanvasTexture;
  private readonly haloGeometry: THREE.PlaneGeometry;
  private readonly mirrorUniforms: MirrorUniforms = {
    floor: { value: 0 },
    fade: { value: 1.7 },
    strength: { value: 0.34 },
  };
  private mirrorMaterials: THREE.Material[] = [];

  private readonly cyc: THREE.Mesh;
  private readonly cycMaterial: THREE.MeshBasicMaterial;
  private readonly cycShadow: THREE.Mesh;
  private readonly cycShadowMaterial: THREE.ShadowMaterial;
  private cycPaint: THREE.Texture | null = null;
  private readonly overlay: Overlay;

  private settings: StageSettings;
  private media: MediaSource | null = null;
  private active: ActiveDevice[] = [];
  private backgroundTexture: THREE.Texture | null = null;
  private reducedMotion: boolean;
  private tint = new THREE.Color(0.9, 0.9, 0.88);

  private subjectSize = new THREE.Vector3(1.5, 3, 0.2);
  private subjectTarget = new THREE.Vector3();
  private floorY = 0;
  private capture: CaptureState | null = null;

  private targetAzimuth: number;
  private targetElevation: number;
  private currentAzimuth: number;
  private currentElevation: number;
  private azimuthVelocity = 0;
  private elevationVelocity = 0;
  private hoverX = 0;
  private hoverY = 0;
  private hoverTargetX = 0;
  private hoverTargetY = 0;

  private cameraReady = false;
  private cameraDistance = 12;
  private distanceVelocity = 0;
  private readonly cameraAim = new THREE.Vector3();
  private readonly aimVelocity = new THREE.Vector3();
  private introAge = 0;
  private introLength = 1.5;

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
  private frames = 0;
  /** Tall stages get a tighter wall arrangement. */
  private compact = false;
  private capturing = false;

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
    this.software = this.detectSoftware();
    this.maxRatio = this.software ? 1 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxRatio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.5, 80);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environmentIntensity = 1;

    // The softbox environment carries most of the look; these add a hard-edged
    // key for the wall shadow and a little separation on the far edges.
    this.key = new THREE.SpotLight("#fff1de", 3.4, 0, 0.5, 0.85, 0);
    this.key.position.set(-3.2, 7.5, 12);
    this.key.target.position.set(0.3, 2.2, -4);
    this.key.shadow.mapSize.set(this.software ? 1024 : 2048, this.software ? 1024 : 2048);
    this.key.shadow.camera.near = 4;
    this.key.shadow.camera.far = 40;
    this.key.shadow.bias = -0.00035;
    this.key.shadow.normalBias = 0.025;
    this.key.shadow.radius = 5;
    this.rim = new THREE.DirectionalLight("#bcd0ff", 0.7);
    this.rim.position.set(6.5, 3.4, -5.5);
    this.fill = new THREE.DirectionalLight("#f6efe4", 0.22);
    this.fill.position.set(-2, -2.5, 5);
    this.scene.add(this.key, this.key.target, this.rim, this.fill);

    this.holder.add(this.subject, this.ground, this.mirrorRoot);
    this.ground.add(this.shadowGroup);
    this.mirrorRoot.add(this.mirrorSubject);
    this.mirrorRoot.scale.y = -1;
    this.mirrorRoot.renderOrder = -1;
    this.scene.add(this.holder);

    this.contactTexture = softShadowTexture(16, 74, 0.92);
    this.ambientTexture = softShadowTexture(46, 62, 0.62);
    this.shadowGeometry = new THREE.PlaneGeometry(1, 1);
    this.contactMaterial = new THREE.MeshBasicMaterial({
      map: this.contactTexture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.ambientMaterial = new THREE.MeshBasicMaterial({
      map: this.ambientTexture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.glowMap = glowTexture();
    this.haloGeometry = new THREE.PlaneGeometry(1, 1);

    // The wall is painted with its own lighting; the spot only draws the shadows.
    this.cycMaterial = new THREE.MeshBasicMaterial({ color: "#5b3ad8", toneMapped: false });
    this.cyc = new THREE.Mesh(cycloramaGeometry(40, -4.2, 3.4), this.cycMaterial);
    this.cyc.visible = false;
    this.cyc.userData.skipBounds = true;
    this.cycShadowMaterial = new THREE.ShadowMaterial({ color: "#10062f", opacity: 0.42 });
    this.cycShadowMaterial.polygonOffset = true;
    this.cycShadowMaterial.polygonOffsetFactor = -1;
    this.cycShadowMaterial.polygonOffsetUnits = -1;
    this.cycShadow = new THREE.Mesh(this.cyc.geometry, this.cycShadowMaterial);
    this.cycShadow.receiveShadow = true;
    this.cycShadow.userData.skipBounds = true;
    this.cycShadow.renderOrder = -5;
    this.cyc.add(this.cycShadow);
    this.holder.add(this.cyc);

    this.overlay = createOverlay();

    this.targetAzimuth = radians(clampRotation(settings.rotation));
    this.targetElevation = radians(clampTilt(settings.tilt));
    this.currentAzimuth = this.targetAzimuth;
    this.currentElevation = this.targetElevation;

    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerUp);
    this.canvas.addEventListener("pointerleave", this.onPointerLeave);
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
      this.updateMirrorFloor();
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
      this.introAge = this.introLength;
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
    this.refreshMirror();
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
      scene.id === "flat" || scene.id === "wall"
        ? scene.tilt
        : Math.max(scene.tilt, DEVICE_TILT[this.settings.device]),
    );
    this.notifyView(true);
  }

  async capturePng(ratio: 1 | 2, transparent: boolean): Promise<Blob> {
    if (this.disposed) throw new Error("The stage is closed.");
    const pixel = captureSize(this.width, this.height, ratio);
    const previousRatio = this.renderer.getPixelRatio();
    const previousBackground = this.scene.background;
    const previousAlpha = this.renderer.getClearAlpha();
    const hidden = this.setStudioVisible(!transparent && !isTransparent(this.settings.background));
    this.capturing = true;
    try {
      if (transparent) {
        this.scene.background = null;
        this.renderer.setClearAlpha(0);
      }
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(pixel.width, pixel.height, false);
      this.camera.aspect = pixel.width / pixel.height;
      this.camera.updateProjectionMatrix();
      this.renderFrame(pixel.width, pixel.height, ratio, !transparent);
      return await new Promise<Blob>((resolve, reject) => {
        this.canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("The PNG could not be captured."))),
          "image/png",
        );
      });
    } finally {
      this.capturing = false;
      this.scene.background = previousBackground;
      this.renderer.setClearAlpha(previousAlpha);
      hidden();
      this.renderer.setPixelRatio(previousRatio);
      this.renderer.setSize(this.width, this.height, false);
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderFrame(this.width, this.height, previousRatio, !isTransparent(this.settings.background));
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
    this.canvas.removeEventListener("keydown", this.onKeyDown);
    this.canvas.removeEventListener("dblclick", this.onDoubleClick);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    document.removeEventListener("visibilitychange", this.syncLoop);

    this.clearActive();
    this.backgroundTexture?.dispose();
    this.backgroundTexture = null;
    this.contactTexture.dispose();
    this.ambientTexture.dispose();
    this.contactMaterial.dispose();
    this.ambientMaterial.dispose();
    this.shadowGeometry.dispose();
    this.glowMap.dispose();
    this.haloGeometry.dispose();
    this.cyc.geometry.dispose();
    this.cycMaterial.dispose();
    this.cycShadowMaterial.dispose();
    this.cycPaint?.dispose();
    this.overlay.dispose();
    this.key.shadow.map?.dispose();
    this.envTarget?.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.media = null;
  }

  /* ───────────────────────── subject ───────────────────────── */

  private detectSoftware(): boolean {
    try {
      const gl = this.renderer.getContext();
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
      return /swiftshader|llvmpipe|software|softpipe/i.test(name);
    } catch {
      return false;
    }
  }

  private clearActive(): void {
    for (const material of this.mirrorMaterials) material.dispose();
    this.mirrorMaterials = [];
    for (const entry of this.active) {
      (entry.halo?.material as THREE.Material | undefined)?.dispose();
      entry.built.dispose();
    }
    this.active = [];
    this.subject.clear();
    this.mirrorSubject.clear();
    this.shadowGroup.clear();
  }

  private rebuild(): void {
    this.clearActive();

    const material = materialById(this.settings.material);
    const scene = this.settings.scene;
    const specs: Array<{ spec: DeviceSpec; variant: "primary" | "secondary" }> = [];
    if (scene === "wall") {
      specs.push(
        { spec: deviceById("laptop"), variant: "primary" },
        { spec: deviceById("phone"), variant: "secondary" },
        { spec: deviceById("phone"), variant: "primary" },
      );
    } else {
      const device = deviceById(this.settings.device);
      specs.push({ spec: device, variant: "primary" });
      if (scene === "duo") {
        specs.push({ spec: deviceById(DUO_SECONDARY[device.id]), variant: "secondary" });
      }
    }

    for (const { spec, variant } of specs) {
      const built = buildDevice(spec, material, variant);
      this.subject.add(built.group);
      this.active.push({
        spec,
        built,
        halo: null,
        base: new THREE.Vector3(),
        amplitude: 0,
        phase: this.active.length * 2.1,
        mirror: [],
        mirrorRoot: null,
      });
    }

    this.layoutDevices();
    this.measureWithLidsOpen();
    this.applyScreenTextures();
    this.buildMirror();
    this.applyBackground();
    this.applyShadow();
    this.holder.scale.setScalar(this.settings.scale);
    this.updateMirrorFloor();
    this.markShadowCasters();
    this.targetAzimuth = radians(clampRotation(this.settings.rotation));
    this.targetElevation = radians(clampTilt(this.settings.tilt));
    this.introAge = this.reducedMotion || this.frames === 0 ? 0 : 0.35;
    this.introLength = this.frames === 0 ? 1.6 : 1.1;
    if (this.reducedMotion) this.introAge = this.introLength;
  }

  private openSize(entry: ActiveDevice): THREE.Vector3 {
    const lid = entry.built.lid;
    const angle = lid?.group.rotation.x ?? 0;
    if (lid) lid.group.rotation.x = this.lidTarget();
    const box = boundsOf(entry.built.group);
    if (lid) lid.group.rotation.x = angle;
    return box.getSize(new THREE.Vector3());
  }

  private placeOnFloor(
    entry: ActiveDevice,
    x: number,
    z: number,
    lift: number,
    rotationX: number,
    rotationY: number,
    scale: number,
  ): void {
    const group = entry.built.group;
    const lid = entry.built.lid;
    const angle = lid?.group.rotation.x ?? 0;
    if (lid) lid.group.rotation.x = this.lidTarget();
    group.rotation.set(rotationX, rotationY, 0);
    group.scale.setScalar(scale);
    group.position.set(x, 0, z);
    const box = boundsOf(group);
    group.position.y = lift - box.min.y;
    if (lid) lid.group.rotation.x = angle;
    entry.base.copy(group.position);
  }

  private layoutDevices(): void {
    const scene = this.settings.scene;
    if (scene === "wall" && this.active.length === 3) {
      const [laptop, back, front] = this.active;
      const laptopSize = this.openSize(laptop);
      const phoneSize = back.built.size;
      const layout = wallLayout(
        { width: laptopSize.x, height: laptopSize.y },
        { width: phoneSize.x, height: phoneSize.y },
        this.compact,
      );
      const place = (entry: ActiveDevice, p: (typeof layout)["laptop"]) => {
        this.placeOnFloor(entry, p.x, p.z, p.lift, p.rotationX, p.rotationY, p.scale);
        entry.phase = p.phase;
        entry.amplitude = p.lift > 0 ? 0.03 : 0;
      };
      place(laptop, layout.laptop);
      place(back, layout.phoneBack);
      place(front, layout.phoneFront);
      this.floorY = 0;
      return;
    }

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
    for (const entry of this.active) entry.base.copy(entry.built.group.position);
  }

  private measureWithLidsOpen(): void {
    const lids = this.active
      .map((entry) => entry.built.lid)
      .filter((lid): lid is NonNullable<typeof lid> => lid !== null);
    const angles = lids.map((lid) => lid.angle);
    for (const lid of lids) lid.group.rotation.x = this.lidTarget();
    this.subject.updateMatrixWorld(true);
    this.buildHalos();
    this.buildShadows();
    this.measureSubject();
    lids.forEach((lid, index) => {
      lid.group.rotation.x = angles[index];
    });
  }

  private lidTarget(): number {
    return this.settings.scene === "flat" ? -0.5 : -0.27;
  }

  /** Soft light leaking from each screen, tinted by what the screen shows. */
  private buildHalos(): void {
    const wall = this.settings.scene === "wall";
    this.active.forEach((entry, index) => {
      const size = entry.built.size;
      const material = new THREE.MeshBasicMaterial({
        map: this.glowMap,
        color: this.tint,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
        opacity: 0.4,
      });
      const halo = new THREE.Mesh(this.haloGeometry, material);
      halo.userData.skipBounds = true;
      halo.userData.noMirror = true;
      halo.renderOrder = -2;
      // A device turned away from the lens throws its light on the wall it faces.
      const faceAway = wall && index === 1;
      const side = faceAway ? 1 : -1;
      halo.position.set(0, 0, side * (size.z / 2 + 0.32));
      halo.scale.set(size.x * 1.7, size.y * 1.5, 1);
      entry.built.group.add(halo);
      entry.halo = halo;
    });
    this.updateHalos();
  }

  private updateHalos(): void {
    const spec = backgroundById(this.settings.background);
    const wall = this.settings.scene === "wall";
    const base = spec.dark ? (wall ? 0.5 : 0.42) : 0.16;
    for (const entry of this.active) {
      const material = entry.halo?.material as THREE.MeshBasicMaterial | undefined;
      if (!material) continue;
      material.opacity = base;
      material.color.copy(this.tint).lerp(new THREE.Color(spec.glow), 0.35);
    }
  }

  private buildShadows(): void {
    this.subject.updateMatrixWorld(true);
    const boxes = this.active.map((entry) => boundsOf(entry.built.group));
    if (boxes.length === 0) return;
    this.floorY =
      this.settings.scene === "wall"
        ? 0
        : Math.min(...boxes.map((box) => box.min.y)) - FLOOR_GAP;

    boxes.forEach((box, index) => {
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const contact = new THREE.Mesh(this.shadowGeometry, this.contactMaterial);
      contact.rotation.x = -Math.PI / 2;
      contact.scale.set(Math.max(0.5, size.x * 1.16), Math.max(0.3, size.z * 1.4 + 0.12), 1);
      contact.position.set(center.x, this.floorY + 0.004 + index * 0.001, center.z);
      contact.renderOrder = -3;
      this.shadowGroup.add(contact);

      const ambient = new THREE.Mesh(this.shadowGeometry, this.ambientMaterial);
      ambient.rotation.x = -Math.PI / 2;
      ambient.scale.set(Math.max(0.9, size.x * 1.7), Math.max(0.7, size.z * 3.4 + 0.6), 1);
      ambient.position.set(center.x - 0.05, this.floorY + 0.002 + index * 0.001, center.z - 0.05);
      ambient.renderOrder = -4;
      this.shadowGroup.add(ambient);
    });
    this.cyc.position.y = this.floorY;
  }

  private measureSubject(): void {
    const box = boundsOf(this.subject);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    this.subjectSize = box.getSize(new THREE.Vector3());
    this.subjectTarget.copy(sphere.center);
  }

  private markShadowCasters(): void {
    const casting = this.settings.scene === "wall" && !isTransparent(this.settings.background);
    for (const entry of this.active) {
      entry.built.group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const material = object.material as THREE.Material;
        object.castShadow = casting && !material.transparent;
      });
    }
  }

  private applyShadow(): void {
    const strength = Math.max(0, Math.min(100, this.settings.shadow)) / 100;
    const wall = this.settings.scene === "wall";
    this.contactMaterial.opacity = strength;
    this.ambientMaterial.opacity = (wall ? 0.5 : 0.8) * strength;
    this.shadowGroup.visible = strength > 0.005;
    this.cycShadowMaterial.opacity = 0.1 + 0.28 * strength;
    this.mirrorUniforms.strength.value = 0.2 + 0.2 * strength;
  }

  /* ───────────────────────── reflection ───────────────────────── */

  private buildMirror(): void {
    const cache = new Map<THREE.Material, THREE.Material>();
    const convert = (source: THREE.Material) => {
      let result = cache.get(source);
      if (!result) {
        result = mirrorMaterial(source, this.mirrorUniforms);
        cache.set(source, result);
        this.mirrorMaterials.push(result);
      }
      return result;
    };
    for (const entry of this.active) {
      const clone = entry.built.group.clone(true);
      const originals: THREE.Object3D[] = [];
      const copies: THREE.Object3D[] = [];
      entry.built.group.traverse((node) => originals.push(node));
      clone.traverse((node) => copies.push(node));
      const removals: THREE.Object3D[] = [];
      entry.mirror = [];
      copies.forEach((copy, index) => {
        const original = originals[index];
        if (!original) return;
        if (original.userData.noMirror) {
          removals.push(copy);
          return;
        }
        entry.mirror.push([original, copy]);
        if (copy instanceof THREE.Mesh) {
          copy.castShadow = false;
          copy.receiveShadow = false;
          copy.material = Array.isArray(copy.material)
            ? copy.material.map(convert)
            : convert(copy.material);
          copy.renderOrder = -1;
        }
      });
      for (const node of removals) node.removeFromParent();
      entry.mirrorRoot = clone;
      this.mirrorSubject.add(clone);
    }
  }

  private refreshMirror(): void {
    for (const material of this.mirrorMaterials) material.dispose();
    this.mirrorMaterials = [];
    this.mirrorSubject.clear();
    this.buildMirror();
  }

  private syncMirror(): void {
    this.mirrorSubject.position.copy(this.subject.position);
    this.mirrorSubject.scale.copy(this.subject.scale);
    for (const entry of this.active) {
      for (const [original, copy] of entry.mirror) {
        copy.position.copy(original.position);
        copy.quaternion.copy(original.quaternion);
        copy.scale.copy(original.scale);
      }
    }
  }

  private updateMirrorFloor(): void {
    // The mirror plane sits at the floor; the group flips around it.
    this.mirrorRoot.position.y = 2 * this.floorY;
    this.mirrorUniforms.floor.value = this.floorY * this.holder.scale.y;
    this.mirrorUniforms.fade.value = 1.8 * this.holder.scale.y;
  }

  private mirrorEnabled(): boolean {
    return this.settings.scene !== "wall" && !isTransparent(this.settings.background);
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
    this.tint = this.screenTint();
    this.updateHalos();
  }

  private screenTint(): THREE.Color {
    const first = this.active[0]?.built.screens[0]?.texture;
    const image = first?.image as CanvasImageSource | undefined;
    if (!image || this.media?.kind === "video") return new THREE.Color(0.92, 0.92, 0.9);
    const color = averageColor(image);
    const hsl = { h: 0, s: 0, l: 0 };
    color.getHSL(hsl);
    return color.setHSL(hsl.h, Math.min(1, hsl.s * 1.4 + 0.08), Math.min(0.78, hsl.l));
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
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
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
        surface.mesh.scale.set(rect.width / surface.width, rect.height / surface.height, 1);
        surface.mesh.position.x = rect.x + rect.width / 2 - surface.width / 2;
        surface.mesh.position.y =
          surface.homeY - (rect.y + rect.height / 2 - surface.height / 2);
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
    const spec = backgroundById(id);
    const wall = this.settings.scene === "wall";

    this.setStudioVisible(!transparent);
    this.applyEnvironment(spec.wall);
    this.updateHalos();
    this.markShadowCasters();
    // On the wall the spot only casts shadows; elsewhere it adds a soft highlight.
    this.key.intensity = wall ? 0.001 : 2.2;
    this.overlay.material.uniforms.uVig.value = spec.dark ? 0.4 : 0.26;
    this.overlay.material.uniforms.uGrain.value = spec.dark ? 0.045 : 0.032;

    if (transparent) {
      this.renderer.setClearAlpha(0);
      return;
    }
    if (wall) {
      this.cycPaint?.dispose();
      this.cycPaint = wallPaintTexture(spec, 0.474);
      this.cycMaterial.map = this.cycPaint;
      this.cycMaterial.color.set("#ffffff");
      this.cycMaterial.needsUpdate = true;
      this.scene.background = new THREE.Color(spec.wall).multiplyScalar(0.45);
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
    const texture = new THREE.CanvasTexture(backdropCanvas(spec));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    this.backgroundTexture = texture;
    this.scene.background = texture;
  }

  /** Show or hide everything that belongs to the studio and not the hardware. */
  private setStudioVisible(visible: boolean): () => void {
    const wall = this.settings.scene === "wall";
    const state = {
      ground: this.ground.visible,
      mirror: this.mirrorRoot.visible,
      cyc: this.cyc.visible,
      halos: this.active.map((entry) => entry.halo?.visible ?? false),
      cast: this.key.castShadow,
    };
    const apply = (show: boolean) => {
      this.ground.visible = show;
      this.mirrorRoot.visible = show && this.mirrorEnabledFor(wall);
      this.cyc.visible = show && wall;
      this.active.forEach((entry) => {
        if (entry.halo) entry.halo.visible = show;
      });
      this.key.castShadow = show && wall;
    };
    apply(visible);
    return () => {
      this.ground.visible = state.ground;
      this.mirrorRoot.visible = state.mirror;
      this.cyc.visible = state.cyc;
      this.active.forEach((entry, index) => {
        if (entry.halo) entry.halo.visible = state.halos[index] ?? true;
      });
      this.key.castShadow = state.cast;
    };
  }

  private mirrorEnabledFor(wall: boolean): boolean {
    return !wall;
  }

  private applyEnvironment(wallColor: string): void {
    const key = `${wallColor}`;
    if (key === this.envKey && this.envTarget) return;
    const environment = buildEnvironment(new THREE.Color(wallColor));
    const target = this.pmrem.fromScene(environment, 0.025);
    disposeScene(environment);
    this.envTarget?.dispose();
    this.envTarget = target;
    this.envKey = key;
    this.scene.environment = target.texture;
  }

  /* ───────────────────────── camera & loop ───────────────────────── */

  private updateCameraAspect(): void {
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  private updateMotion(dt: number): void {
    const calm = this.reducedMotion;
    this.introAge += dt;
    const introT = calm ? 1 : easeOutExpo(Math.min(1, this.introAge / this.introLength));

    // Orbit angles glide toward their targets and hover parallax rides on top.
    if (calm) {
      this.currentAzimuth = this.targetAzimuth;
      this.currentElevation = this.targetElevation;
      this.hoverX = 0;
      this.hoverY = 0;
    } else {
      const azimuth = smoothDamp(
        this.currentAzimuth,
        this.targetAzimuth,
        this.azimuthVelocity,
        0.2,
        dt,
      );
      this.currentAzimuth = azimuth.value;
      this.azimuthVelocity = azimuth.velocity;
      const elevation = smoothDamp(
        this.currentElevation,
        this.targetElevation,
        this.elevationVelocity,
        0.2,
        dt,
      );
      this.currentElevation = elevation.value;
      this.elevationVelocity = elevation.velocity;
      const follow = 1 - Math.exp(-dt * 3.2);
      this.hoverX += (this.hoverTargetX - this.hoverX) * follow;
      this.hoverY += (this.hoverTargetY - this.hoverY) * follow;
    }

    // Laptop lids open on a spring and settle with a small overshoot.
    for (const entry of this.active) {
      const lid = entry.built.lid;
      if (!lid) continue;
      const target = this.lidTarget();
      if (calm || !this.settings.animate) {
        lid.angle = target;
        lid.velocity = 0;
      } else {
        const state = { value: lid.angle, velocity: lid.velocity };
        springAdvance(state, target, Math.min(dt, 0.25), 70, 11);
        lid.angle = state.value;
        lid.velocity = state.velocity;
      }
      lid.group.rotation.x = lid.angle;
    }

    // Float: one shared bob for single subjects, per-device phases on the wall.
    const float = sceneFloat(this.settings.scene);
    const animate = this.settings.animate && !calm;
    const perDevice = this.settings.scene === "wall";
    const bob =
      animate && float.amplitude > 0 && !perDevice
        ? Math.sin(this.elapsed * float.speed) * float.amplitude
        : 0;
    if (perDevice) {
      for (const entry of this.active) {
        const offset = animate
          ? Math.sin(this.elapsed * float.speed + entry.phase) * entry.amplitude
          : 0;
        entry.built.group.position.y = entry.base.y + offset;
      }
    }
    this.subject.position.y = bob - (1 - introT) * 0.4;
    this.subject.scale.setScalar(0.94 + 0.06 * introT);

    // Screen glare slides as the camera moves and drifts slowly on its own.
    this.active.forEach((entry, index) => {
      for (const surface of entry.built.screens) {
        const glare = surface.glare;
        const map = glare?.material.map;
        if (!glare || !map) continue;
        const drift = animate ? Math.sin(this.elapsed * 0.28 + index * 1.7) * 0.22 : 0;
        map.offset.x = 0.32 + drift - this.currentAzimuth * 0.55;
        glare.material.opacity = 0.5 * introT;
      }
    });

    let azimuth = this.currentAzimuth + this.hoverX * 0.045;
    let elevation = this.currentElevation - this.hoverY * 0.028;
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
    } else if (this.settings.scene === "orbit" && animate) {
      azimuth += Math.sin(this.elapsed * 0.44) * radians(24);
    }

    const wantedDistance =
      cameraDistanceForBox(
        {
          width: this.subjectSize.x,
          height: this.subjectSize.y,
          depth: this.subjectSize.z,
        },
        azimuth,
        elevation,
        CAMERA_FOV,
        this.width / Math.max(1, this.height),
        this.compact && this.settings.scene === "wall" ? COMPACT_PADDING : CAMERA_PADDING,
      ) * distanceScale;
    const scale = this.settings.scale;
    const wantedAim = new THREE.Vector3(
      this.subjectTarget.x * scale,
      this.subjectTarget.y * scale + bob * 0.35,
      this.subjectTarget.z * scale,
    );

    if (!this.cameraReady || calm || this.capture) {
      this.cameraDistance = wantedDistance;
      this.cameraAim.copy(wantedAim);
      this.distanceVelocity = 0;
      this.aimVelocity.set(0, 0, 0);
      this.cameraReady = true;
    } else {
      const distance = smoothDamp(this.cameraDistance, wantedDistance, this.distanceVelocity, 0.55, dt);
      this.cameraDistance = distance.value;
      this.distanceVelocity = distance.velocity;
      const x = smoothDamp(this.cameraAim.x, wantedAim.x, this.aimVelocity.x, 0.55, dt);
      const y = smoothDamp(this.cameraAim.y, wantedAim.y, this.aimVelocity.y, 0.55, dt);
      const z = smoothDamp(this.cameraAim.z, wantedAim.z, this.aimVelocity.z, 0.55, dt);
      this.cameraAim.set(x.value, y.value, z.value);
      this.aimVelocity.set(x.velocity, y.velocity, z.velocity);
    }

    // The entrance starts slightly wide and pushes in as the intro settles.
    const dolly = this.cameraDistance * (1 + (1 - introT) * 0.16);
    const position = cameraPosition(azimuth, elevation, dolly, this.cameraAim);
    this.camera.position.set(position.x, position.y, position.z);
    this.camera.lookAt(this.cameraAim);
  }

  private renderFrame(width: number, height: number, ratio: number, withOverlay: boolean): void {
    this.syncMirror();
    // Software renderers refresh the shadow map every few frames; it barely moves.
    this.renderer.shadowMap.autoUpdate = !this.software || this.frames % 6 === 0;
    this.renderer.autoClear = true;
    this.renderer.render(this.scene, this.camera);
    if (!withOverlay) return;
    const uniforms = this.overlay.material.uniforms;
    (uniforms.uRes.value as THREE.Vector2).set(width, height);
    uniforms.uScale.value = Math.max(1, ratio);
    this.renderer.autoClear = false;
    this.renderer.render(this.overlay.scene, this.overlay.camera);
    this.renderer.autoClear = true;
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    // Wall-clock time, so a slow renderer still reaches the end of every ease.
    const dt = Math.min(0.5, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    if (this.capturing) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }
    this.elapsed += dt;
    this.updateMotion(dt);
    this.mirrorRoot.visible = this.mirrorEnabled() && this.ground.visible;
    this.renderFrame(
      this.width,
      this.height,
      this.renderer.getPixelRatio(),
      !isTransparent(this.settings.background),
    );
    this.frames += 1;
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
    // Cap the pixel count as well as the ratio, so large stages stay smooth.
    let ratio = Math.min(window.devicePixelRatio || 1, this.maxRatio);
    const budget = this.software ? 1.2e6 : 6.5e6;
    while (ratio > 1 && this.width * this.height * ratio * ratio > budget) ratio -= 0.25;
    this.renderer.setPixelRatio(Math.max(1, ratio));
    this.renderer.setSize(this.width, this.height, false);
    this.updateCameraAspect();
    const compact = this.width / this.height < 1.05;
    if (compact !== this.compact) {
      this.compact = compact;
      if (this.settings.scene === "wall" && this.readySent) this.rebuild();
    }
    if (this.readySent) {
      this.renderFrame(
        this.width,
        this.height,
        this.renderer.getPixelRatio(),
        !isTransparent(this.settings.background),
      );
    }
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
    if (!this.dragging) {
      if (event.pointerType === "mouse") {
        const rect = this.canvas.getBoundingClientRect();
        this.hoverTargetX = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        this.hoverTargetY = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      }
      return;
    }
    if (event.pointerId !== this.pointerId) return;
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

  private onPointerLeave = (event: PointerEvent): void => {
    this.hoverTargetX = 0;
    this.hoverTargetY = 0;
    this.onPointerUp(event);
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
  scene: "wall",
  background: "violet",
  fit: "fit",
  rotation: 7,
  tilt: 4,
  scale: 1,
  shadow: 70,
  animate: true,
};

export const ROTATION_LIMITS = ROTATION_RANGE;
export const TILT_LIMITS = TILT_RANGE;
export const CAMERA_PRESET_OPTIONS = CAMERA_PRESETS.map((preset) => ({
  value: preset.id,
  label: preset.label,
}));
