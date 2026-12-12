import * as THREE from "three";
import { disposeObject3D, type LoadedCustomProduct } from "./gltf";
import {
  clamp,
  fitCameraToSpheres,
  insetsToWindow,
  layoutLabels,
  lerp,
  partProgress,
  stepCriticalSpring,
  type FitSphere,
} from "./math";
import { buildBuiltinProduct, type BuiltPart, type BuiltProduct } from "./products";
import {
  buildStudioEnvironment,
  isSoftwareRenderer,
  makeBackdropTexture,
  makeFloorTextures,
  type StudioEnvironment,
} from "./studio";
import type {
  BuiltinProductId,
  ExplodeParams,
  LabelInput,
  LabelPlacement,
  PartSnapshot,
  SpringState,
} from "./types";

interface MaterialBackup {
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
  baseOpacity: number;
  baseTransparent: boolean;
  baseDepthWrite: boolean;
}

interface RuntimePart {
  built: BuiltPart;
  materials: MaterialBackup[];
  worldAnchor: THREE.Vector3;
  /** Sampled hull points relative to the part origin (for tight camera framing). */
  fitPoints: Float32Array;
  /** Bounding sphere centre relative to the part origin, and radius. */
  fitOffset: THREE.Vector3;
  fitRadius: number;
}

/** Slow azimuth sway used instead of a full spin so the hero frame always stays flattering. */
const SWAY_AMPLITUDE = 0.32;
const SWAY_START_PHASE = -1.4;

export interface LabelDomNodes {
  pill: HTMLButtonElement | null;
  line: SVGPolylineElement | null;
  dot: SVGCircleElement | null;
}

export interface SceneCallbacks {
  onPartsChanged: (parts: PartSnapshot[], productName: string) => void;
  onExplodeReadout: (t: number) => void;
  onHoverChanged: (partId: string | null) => void;
  onIsolateChanged: (part: PartSnapshot | null) => void;
  onContextLost: (lost: boolean) => void;
}

export class ExplodedViewEngine {
  private canvas: HTMLCanvasElement;
  private stageEl: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private studio: StudioEnvironment;
  private backdropTex: THREE.CanvasTexture;
  private productHolder: THREE.Group;
  private shadowMesh: THREE.Mesh;
  private shadowMat: THREE.MeshBasicMaterial;
  private shadowTex: THREE.CanvasTexture;
  private poolMesh: THREE.Mesh;
  private poolMat: THREE.MeshBasicMaterial;
  private poolTex: THREE.CanvasTexture;
  private keyLight: THREE.DirectionalLight;
  private fog: THREE.Fog;
  private software = false;
  private shadowsOn = false;
  private slowFrames = 0;
  private fastFrames = 0;

  private callbacks: SceneCallbacks;
  private labelDomMap = new Map<string, LabelDomNodes>();

  private runtimeParts: RuntimePart[] = [];
  private activeRoot: THREE.Group | null = null;
  private maxOrder = 1;
  private baseCameraDist = 6.1;
  private baseTargetY = 0;
  private defaultAzimuth = 0.78;

  private params: ExplodeParams;
  private reducedMotion = false;

  // Motion state (imperative, zero React per-frame state)
  private targetT = 0.6;
  private springT: SpringState = { value: 0.42, velocity: 0 };
  private targetAzimuth = 0.78;
  private springAzimuth: SpringState = { value: 0.78, velocity: 0 };
  private targetElevation = 0.24;
  private springElevation: SpringState = { value: 0.24, velocity: 0 };

  // Auto-framing (camera distance + pan chosen every frame so no part ever leaves the stage)
  private fitDist: SpringState = { value: 9, velocity: 0 };
  private fitPanX: SpringState = { value: 0, velocity: 0 };
  private fitPanY: SpringState = { value: 0, velocity: 0 };
  private floorY: SpringState = { value: -2.5, velocity: 0 };
  private snapFit = true;
  private swayPhase = SWAY_START_PHASE;
  private swayGain = 1;
  private fitSpheres: FitSphere[] = [];
  private compact = false;
  private labelWidths = new Map<string, number>();

  private autoPlaying = false;
  private autoPlayPhase = 0;
  private recordingMode = false;
  private recordingStart = 0;
  private recordingDuration = 6;
  private recordingStartAzimuth = 0;

  // Pointer & raycast state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(-99, -99);
  private pointerInside = false;
  private dragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private dragMoved = false;
  private hoveredPartId: string | null = null;
  private isolatedPartId: string | null = null;

  // Lifecycle & throttling
  private width = 1;
  private height = 1;
  private rafId = 0;
  private lastTime = 0;
  private lastReadoutTime = 0;
  private isVisible = true;
  private isTabVisible = true;
  private contextLost = false;
  private disposed = false;

  private resizeObserver: ResizeObserver;
  private intersectionObserver: IntersectionObserver;

  // Reusable math temporaries
  private tmpVec = new THREE.Vector3();
  private tmpProj = new THREE.Vector3();
  private tmpHighlightColor = new THREE.Color("#525824");

  constructor(
    canvas: HTMLCanvasElement,
    stageEl: HTMLElement,
    initialParams: ExplodeParams,
    reducedMotion: boolean,
    callbacks: SceneCallbacks,
  ) {
    this.canvas = canvas;
    this.stageEl = stageEl;
    this.params = { ...initialParams };
    this.reducedMotion = reducedMotion;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    const fxParam =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("fx") : null;
    this.software = fxParam === "low" ? true : fxParam === "high" ? false : isSoftwareRenderer(this.renderer.getContext());
    this.shadowsOn = !this.software;

    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.backdropTex = makeBackdropTexture();
    this.scene.background = this.backdropTex;
    this.fog = new THREE.Fog("#12141a", 10, 24);
    this.scene.fog = this.fog;

    // Procedural softbox studio baked through PMREM (no network assets)
    this.studio = buildStudioEnvironment(this.renderer);
    this.scene.environment = this.studio.texture;
    this.scene.environmentIntensity = this.params.envIntensity;

    // Key (shadow casting) and cool rim; image-based light does the rest
    this.keyLight = new THREE.DirectionalLight("#fff3e2", 1.25);
    this.keyLight.position.set(-4.5, 7, 6.5);
    this.keyLight.castShadow = this.shadowsOn;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.left = -6;
    this.keyLight.shadow.camera.right = 6;
    this.keyLight.shadow.camera.top = 6;
    this.keyLight.shadow.camera.bottom = -6;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 24;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    this.keyLight.shadow.radius = 3;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight("#a9c4ff", 1.0);
    rimLight.position.set(6, 3.5, -6.5);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight("#e8e4da", 0.25);
    fillLight.position.set(3, -3, 5);
    this.scene.add(fillLight);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);

    this.productHolder = new THREE.Group();
    this.scene.add(this.productHolder);

    // Floor: wide soft light pool + tight contact shadow, tracking the lowest part
    const floor = makeFloorTextures();
    this.shadowTex = floor.shadow;
    this.poolTex = floor.pool;
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      fog: false,
    });
    this.shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.shadowMat);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.renderOrder = -1;
    this.scene.add(this.shadowMesh);
    this.poolMat = new THREE.MeshBasicMaterial({
      map: this.poolTex,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.poolMat);
    this.poolMesh.rotation.x = -Math.PI / 2;
    this.poolMesh.renderOrder = -2;
    this.scene.add(this.poolMesh);

    if (reducedMotion) {
      this.targetT = 0.6;
      this.springT = { value: 0.6, velocity: 0 };
      this.swayPhase = 0;
    }

    // Bind events
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointerleave", this.onPointerLeave);
    this.stageEl.addEventListener("wheel", this.onWheel, { passive: false });
    this.canvas.addEventListener("webglcontextlost", this.onWebglContextLost);
    this.canvas.addEventListener("webglcontextrestored", this.onWebglContextRestored);
    document.addEventListener("visibilitychange", this.onVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.stageEl);
    this.handleResize();

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? true;
        this.syncLoop();
      },
      { threshold: 0.02 },
    );
    this.intersectionObserver.observe(this.stageEl);
    this.syncLoop();
  }

  public registerLabelDom(id: string, nodes: LabelDomNodes | null): void {
    if (!nodes) this.labelDomMap.delete(id);
    else this.labelDomMap.set(id, nodes);
  }

  public setParams(next: ExplodeParams): void {
    this.params = { ...next };
    this.scene.environmentIntensity = this.params.envIntensity;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.autoPlaying = false;
    }
  }

  public setTargetT(t: number, immediate = false): void {
    this.autoPlaying = false;
    this.targetT = clamp(t, 0, 1);
    if (immediate || this.reducedMotion) {
      this.springT = { value: this.targetT, velocity: 0 };
    }
  }

  public getTargetT(): number {
    return this.targetT;
  }

  public getCurrentT(): number {
    return this.springT.value;
  }

  public setAutoPlay(playing: boolean): void {
    if (playing && !this.autoPlaying) {
      // Align sine phase smoothly with current t
      const clamped = clamp(this.springT.value, 0, 1);
      this.autoPlayPhase = Math.acos(1 - 2 * clamped);
    }
    this.autoPlaying = playing;
  }

  public resetView(): void {
    this.isolatedPartId = null;
    this.callbacks.onIsolateChanged(null);
    this.targetElevation = 0.24;
    this.targetAzimuth = this.defaultAzimuth;
    this.setTargetT(0.6);
  }

  public isolatePart(partId: string | null): void {
    this.isolatedPartId = this.isolatedPartId === partId ? null : partId;
    const found = this.runtimeParts.find((p) => p.built.spec.id === this.isolatedPartId);
    this.callbacks.onIsolateChanged(found ? this.toSnapshot(found.built) : null);
    this.applyMaterialHighlight();
  }

  public startRecordingCycle(durationSeconds: number): void {
    this.recordingMode = true;
    this.autoPlaying = false;
    this.recordingStart = performance.now();
    this.recordingDuration = Math.max(1, durationSeconds);
    this.recordingStartAzimuth = this.springAzimuth.value;
    this.isolatedPartId = null;
    this.callbacks.onIsolateChanged(null);
    this.applyMaterialHighlight();
  }

  public stopRecordingCycle(): void {
    this.recordingMode = false;
  }

  public renderOnce(): void {
    if (this.contextLost || this.disposed) return;
    this.renderer.render(this.scene, this.camera);
  }

  public loadBuiltin(id: BuiltinProductId): void {
    const built = buildBuiltinProduct(id);
    this.mountProduct(built);
  }

  public loadCustom(custom: LoadedCustomProduct): void {
    const built: BuiltProduct = {
      id: "chronograph", // unused for custom display
      name: custom.name,
      root: custom.root,
      parts: custom.parts,
      defaultCamera: { azimuth: 0.7, elevation: 0.24, distance: 4.2, targetY: 0 },
      shadowY: custom.shadowY,
      shadowScale: custom.shadowScale,
    };
    this.mountProduct(built);
  }

  private mountProduct(product: BuiltProduct): void {
    if (this.activeRoot) {
      this.productHolder.remove(this.activeRoot);
      disposeObject3D(this.activeRoot);
      this.activeRoot = null;
    }

    this.hoveredPartId = null;
    this.isolatedPartId = null;
    this.callbacks.onHoverChanged(null);
    this.callbacks.onIsolateChanged(null);

    this.activeRoot = product.root;
    this.productHolder.add(product.root);

    this.baseCameraDist = product.defaultCamera.distance;
    this.baseTargetY = product.defaultCamera.targetY;
    this.defaultAzimuth = product.defaultCamera.azimuth;
    this.targetAzimuth = product.defaultCamera.azimuth;
    this.targetElevation = product.defaultCamera.elevation;
    this.springAzimuth = { value: this.targetAzimuth, velocity: 0 };
    this.springElevation = { value: this.targetElevation, velocity: 0 };

    // Clone materials per-part so hover/isolation never bleeds across shared materials
    this.runtimeParts = product.parts.map((built) => {
      const materials: MaterialBackup[] = [];
      built.object.traverse((obj) => {
        obj.userData.partId = built.spec.id;
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        const firstMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const clearGlass = firstMat.transparent && firstMat.blending === THREE.AdditiveBlending;
        mesh.castShadow = !clearGlass;
        mesh.receiveShadow = !clearGlass;

        const cloneOne = (m: THREE.Material): THREE.Material => {
          const cloned = m.clone();
          if (
            (cloned as THREE.MeshStandardMaterial).isMeshStandardMaterial ||
            (cloned as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial
          ) {
            const std = cloned as THREE.MeshStandardMaterial;
            materials.push({
              mat: std,
              baseEmissive: std.emissive.clone(),
              baseEmissiveIntensity: std.emissiveIntensity,
              baseOpacity: std.opacity,
              baseTransparent: std.transparent,
              baseDepthWrite: std.depthWrite,
            });
          }
          return cloned;
        };

        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(cloneOne);
        } else {
          mesh.material = cloneOne(mesh.material);
        }
      });

      // Sampled hull points (relative to the part origin) for tight camera framing
      built.object.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(built.object);
      const fitOffset = new THREE.Vector3();
      let fitRadius = 0.1;
      if (!box.isEmpty()) {
        box.getCenter(fitOffset);
        fitRadius = Math.max(0.05, box.getSize(new THREE.Vector3()).length() * 0.5);
        fitOffset.sub(built.object.position);
      }
      const samples: number[] = [];
      const v = new THREE.Vector3();
      built.object.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        const pos = m.geometry.getAttribute("position");
        if (!pos) return;
        const stride = Math.max(1, Math.ceil(pos.count / 56));
        for (let i = 0; i < pos.count; i += stride) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).sub(built.object.position);
          samples.push(v.x, v.y, v.z);
        }
      });
      const fitPoints = new Float32Array(samples.length > 0 ? samples : [fitOffset.x, fitOffset.y, fitOffset.z]);

      return {
        built,
        materials,
        worldAnchor: new THREE.Vector3(),
        fitPoints,
        fitOffset,
        fitRadius,
      };
    });
    let pointTotal = 0;
    for (const p of this.runtimeParts) pointTotal += p.fitPoints.length / 3;
    this.fitSpheres = Array.from({ length: pointTotal }, () => ({ x: 0, y: 0, z: 0, r: 0.03 }));
    this.snapFit = true;
    this.labelWidths.clear();

    this.maxOrder = Math.max(1, ...this.runtimeParts.map((p) => p.built.spec.order));

    const snapshots = this.runtimeParts.map((p) => this.toSnapshot(p.built));
    this.callbacks.onPartsChanged(snapshots, product.name);
    this.updateAssembly(this.springT.value);
    this.updateCamera(0);
    this.renderOnce();
  }

  private toSnapshot(built: BuiltPart): PartSnapshot {
    return {
      id: built.spec.id,
      label: built.spec.label,
      detail: built.spec.detail,
      material: built.spec.material,
      order: built.spec.order,
      dir: [...built.spec.dir],
      distance: built.spec.distance,
    };
  }

  private pixelRatio(): number {
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    return this.software ? 1 : Math.min(dpr, 2);
  }

  private handleResize(): void {
    const rect = this.stageEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.compact = w < 560;
    this.stageEl.dataset.evCompact = this.compact ? "true" : "false";
    this.labelWidths.clear();
    this.updateCamera(0);
    this.renderOnce();
  }

  private onVisibilityChange = (): void => {
    this.isTabVisible = document.visibilityState === "visible";
    this.syncLoop();
  };

  private onWebglContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost(true);
    this.syncLoop();
  };

  private onWebglContextRestored = (): void => {
    this.contextLost = false;
    this.callbacks.onContextLost(false);
    this.syncLoop();
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.autoPlaying = false;
    const delta = clamp(e.deltaY * 0.00075, -0.14, 0.14);
    this.targetT = clamp(this.targetT + delta, 0, 1);
    if (this.reducedMotion) {
      this.springT = { value: this.targetT, velocity: 0 };
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.dragging = true;
    this.dragMoved = false;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointerPos = { x: e.clientX, y: e.clientY };
    this.canvas.setPointerCapture?.(e.pointerId);
    this.canvas.style.cursor = "grabbing";
  };

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.pointerNdc.set(nx, ny);
      this.pointerInside = nx >= -1 && nx <= 1 && ny >= -1 && ny <= 1;
    }

    if (!this.dragging) {
      if (this.pointerInside) this.updateHoverRaycast();
      return;
    }

    const dx = e.clientX - this.lastPointerPos.x;
    const dy = e.clientY - this.lastPointerPos.y;
    this.lastPointerPos = { x: e.clientX, y: e.clientY };

    if (
      Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 5
    ) {
      this.dragMoved = true;
    }

    this.targetAzimuth -= dx * 0.0072;
    this.targetElevation = clamp(this.targetElevation + dy * 0.0062, -1.05, 1.18);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    this.canvas.releasePointerCapture?.(e.pointerId);
    this.canvas.style.cursor = this.hoveredPartId ? "pointer" : "grab";

    if (!this.dragMoved) {
      const hitId = this.pickPartId();
      if (hitId) {
        this.isolatePart(hitId);
      } else if (this.isolatedPartId) {
        this.isolatePart(null);
      }
    }
  };

  private onPointerLeave = (): void => {
    this.pointerInside = false;
    if (this.hoveredPartId !== null) {
      this.hoveredPartId = null;
      this.callbacks.onHoverChanged(null);
      this.applyMaterialHighlight();
    }
    if (!this.dragging) this.canvas.style.cursor = "grab";
  };

  private pickPartId(): string | null {
    if (!this.activeRoot) return null;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.activeRoot, true);
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (typeof cur.userData?.partId === "string") {
          return cur.userData.partId;
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  private updateHoverRaycast(): void {
    const hitId = this.pickPartId();
    if (hitId !== this.hoveredPartId) {
      this.hoveredPartId = hitId;
      this.callbacks.onHoverChanged(hitId);
      this.canvas.style.cursor = hitId ? "pointer" : "grab";
      this.applyMaterialHighlight();
    }
  }

  private applyMaterialHighlight(): void {
    const focusId = this.isolatedPartId ?? this.hoveredPartId;
    const isIsolated = this.isolatedPartId !== null;

    for (const part of this.runtimeParts) {
      const id = part.built.spec.id;
      const isFocused = id === focusId;
      const isHovered = id === this.hoveredPartId;

      for (const b of part.materials) {
        if (!focusId) {
          b.mat.emissive.copy(b.baseEmissive);
          b.mat.emissiveIntensity = b.baseEmissiveIntensity;
          b.mat.opacity = b.baseOpacity;
          b.mat.transparent = b.baseTransparent;
          b.mat.depthWrite = b.baseDepthWrite;
        } else if (isFocused || isHovered) {
          b.mat.emissive.copy(b.baseEmissive).lerp(this.tmpHighlightColor, 0.55);
          b.mat.emissiveIntensity = Math.max(b.baseEmissiveIntensity, 0.42);
          b.mat.opacity = b.baseOpacity;
          b.mat.transparent = b.baseTransparent;
          b.mat.depthWrite = b.baseDepthWrite;
        } else if (isIsolated) {
          b.mat.emissive.copy(b.baseEmissive);
          b.mat.emissiveIntensity = b.baseEmissiveIntensity * 0.25;
          b.mat.opacity = Math.min(b.baseOpacity, 0.22);
          b.mat.transparent = true;
          b.mat.depthWrite = false;
        } else {
          // Hovering another part: subtle dim without harsh transparency artifacts
          b.mat.emissive.copy(b.baseEmissive);
          b.mat.emissiveIntensity = b.baseEmissiveIntensity * 0.4;
          b.mat.opacity = Math.min(b.baseOpacity, 0.72);
          b.mat.transparent = true;
          b.mat.depthWrite = b.baseDepthWrite;
        }
      }
    }
  }

  private updateAssembly(t: number): void {
    for (const part of this.runtimeParts) {
      const { spec, object, restPosition } = part.built;
      const p = partProgress(t, spec.order, this.maxOrder, this.params.stagger);
      const dist = spec.distance * this.params.distance * p;
      object.position.set(
        restPosition.x + spec.dir[0] * dist,
        restPosition.y + spec.dir[1] * dist,
        restPosition.z + spec.dir[2] * dist,
      );
    }

    // Contact shadow softens as parts float apart
    this.shadowMat.opacity = lerp(0.78, 0.34, clamp(t, 0, 1));
    const spread = 1 + t * 0.3;
    this.shadowMesh.scale.set(4.4 * spread, 4.4 * spread, 1);
  }

  /** Fit window insets in CSS px; labels and the scrubber reserve space so they never sit on the product. */
  private fitInsets(): { left: number; right: number; top: number; bottom: number } {
    const w = this.width;
    if (this.compact) {
      return { left: 12, right: 56, top: 58, bottom: 64 };
    }
    const labelsOn = this.params.showLabels;
    const side = clamp(w * 0.16, 110, 184);
    return {
      left: labelsOn ? side : 56,
      right: labelsOn ? side + 40 : 76,
      top: 52,
      bottom: 40,
    };
  }

  private updateCamera(dt: number): void {
    const snap = this.snapFit || dt <= 0;
    const t = clamp(this.springT.value, 0, 1);

    // Sway replaces a full spin: the hero frame never rotates into a bad angle
    const wantSway =
      this.params.autoRotate && !this.dragging && !this.reducedMotion && !this.recordingMode ? 1 : 0;
    if (dt > 0) {
      this.swayGain += (wantSway - this.swayGain) * (1 - Math.exp(-dt * 2.4));
      if (wantSway) this.swayPhase += dt * this.params.spinSpeed * 1.6;
    }
    const sway = Math.sin(this.swayPhase) * SWAY_AMPLITUDE * this.swayGain;
    const bob = Math.sin(this.swayPhase * 0.7 + 1.1) * 0.035 * this.swayGain;
    const az = this.springAzimuth.value + sway;
    const el = this.springElevation.value + bob;

    const cosEl = Math.cos(el);
    const dirX = Math.sin(az) * cosEl;
    const dirY = Math.sin(el);
    const dirZ = Math.cos(az) * cosEl;
    const rightX = Math.cos(az);
    const rightZ = -Math.sin(az);
    // up = dir x right
    const upX = dirY * rightZ;
    const upY = dirZ * rightX - dirX * rightZ;
    const upZ = -dirY * rightX;

    // Sampled hull points into camera basis (tight to what is actually on screen)
    let lowest = Infinity;
    let k = 0;
    for (let i = 0; i < this.runtimeParts.length; i++) {
      const p = this.runtimeParts[i];
      const o = p.built.object.position;
      const pts = p.fitPoints;
      for (let j = 0; j < pts.length; j += 3) {
        const cx = o.x + pts[j];
        const cy = o.y + pts[j + 1];
        const cz = o.z + pts[j + 2];
        const s = this.fitSpheres[k++];
        const ry = cy - this.baseTargetY;
        s.x = cx * rightX + cz * rightZ;
        s.y = cx * upX + ry * upY + cz * upZ;
        s.z = cx * dirX + ry * dirY + cz * dirZ;
        if (cy < lowest) lowest = cy;
      }
    }

    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const win = insetsToWindow(this.width, this.height, this.fitInsets());
    const fit = fitCameraToSpheres(
      this.fitSpheres,
      tanHalf,
      this.camera.aspect,
      win,
      Math.max(3.4, this.baseCameraDist * 0.6),
    );

    const targetFloor = Number.isFinite(lowest) ? lowest - 0.3 : -2.5;
    if (snap) {
      this.fitDist = { value: fit.distance, velocity: 0 };
      this.fitPanX = { value: fit.panX, velocity: 0 };
      this.fitPanY = { value: fit.panY, velocity: 0 };
      this.floorY = { value: targetFloor, velocity: 0 };
      this.snapFit = dt <= 0 ? this.snapFit : false;
    } else {
      this.fitDist = stepCriticalSpring(this.fitDist, fit.distance, dt, 4.2);
      this.fitPanX = stepCriticalSpring(this.fitPanX, fit.panX, dt, 4.2);
      this.fitPanY = stepCriticalSpring(this.fitPanY, fit.panY, dt, 4.2);
      this.floorY = stepCriticalSpring(this.floorY, targetFloor, dt, 6);
    }

    const D = this.fitDist.value;
    const ty = this.baseTargetY;
    const px = this.fitPanX.value;
    const py = this.fitPanY.value;
    this.camera.position.set(
      dirX * D + rightX * px + upX * py,
      ty + dirY * D + upY * py,
      dirZ * D + rightZ * px + upZ * py,
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(
      this.camera.position.x - dirX,
      this.camera.position.y - dirY,
      this.camera.position.z - dirZ,
    );
    this.camera.updateMatrixWorld();

    // Depth falloff tracks the camera so far parts sink gently into the dark ground
    this.fog.near = D + 2;
    this.fog.far = D + 17;

    // Floor tracks the lowest part
    this.shadowMesh.position.set(0, this.floorY.value, 0);
    this.poolMesh.position.set(0, this.floorY.value - 0.002, 0);
    const poolScale = 9 + t * 2;
    this.poolMesh.scale.set(poolScale, poolScale, 1);
    this.poolMat.opacity = lerp(0.9, 0.55, t);
  }

  private updateLabels(t: number): void {
    const showAny = this.params.showLabels || this.isolatedPartId !== null || this.hoveredPartId !== null;
    const baseAlpha = clamp((t - 0.14) / 0.26, 0, 1);

    if (!showAny || (baseAlpha <= 0.01 && !this.isolatedPartId && !this.hoveredPartId)) {
      for (const nodes of this.labelDomMap.values()) {
        if (nodes.pill) {
          nodes.pill.style.opacity = "0";
          nodes.pill.style.pointerEvents = "none";
        }
        if (nodes.line) nodes.line.style.opacity = "0";
        if (nodes.dot) nodes.dot.style.opacity = "0";
      }
      return;
    }

    const inputs: LabelInput[] = [];
    for (const part of this.runtimeParts) {
      const spec = part.built.spec;
      const isActive = spec.id === this.isolatedPartId || spec.id === this.hoveredPartId;
      if (!isActive && (!this.params.showLabels || !spec.showLabel)) continue;

      if (spec.anchorOffset) {
        this.tmpVec.set(spec.anchorOffset[0], spec.anchorOffset[1], spec.anchorOffset[2]);
      } else {
        this.tmpVec.set(0, 0, 0);
      }
      part.built.object.localToWorld(this.tmpVec);
      this.tmpProj.copy(this.tmpVec).project(this.camera);

      const ax = (this.tmpProj.x * 0.5 + 0.5) * this.width;
      const ay = (-this.tmpProj.y * 0.5 + 0.5) * this.height;
      const textWidth = Math.min(184, Math.max(88, spec.label.length * 7.4 + 28));
      const compactChip = this.compact && !isActive;
      const labelWidth = compactChip ? 38 : (this.labelWidths.get(spec.id) ?? textWidth);

      inputs.push({
        id: spec.id,
        anchorX: ax,
        anchorY: ay,
        depth: this.tmpProj.z,
        preferredSide: 0,
        width: labelWidth,
        height: 26,
        priority: spec.id === this.isolatedPartId ? 100 : spec.id === this.hoveredPartId ? 80 : spec.showLabel ? 10 : 0,
      });
    }

    let rail = false;
    let placements: LabelPlacement[];
    if (this.compact) {
      // Narrow stage: numbered chips sit in one row along the bottom; the isolate card owns that space when open
      rail = true;
      const railY = this.height - 30;
      const slot = 38;
      const gap = 10;
      const x0 = 64;
      const x1 = this.width - 64;
      const visibleInputs = this.isolatedPartId
        ? []
        : [...inputs]
            .filter(
              (i) => i.anchorX >= 0 && i.anchorX <= this.width && i.anchorY >= 0 && i.anchorY <= this.height && i.depth <= 1,
            )
            .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.depth - b.depth)
            .slice(0, Math.max(1, Math.floor((x1 - x0 + gap) / (slot + gap))))
            .sort((a, b) => a.anchorX - b.anchorX);
      const rowWidth = visibleInputs.length * slot + Math.max(0, visibleInputs.length - 1) * gap;
      const startX = (x0 + x1) * 0.5 - rowWidth * 0.5 + slot * 0.5;
      const slotOf = new Map(visibleInputs.map((i, n) => [i.id, n]));
      placements = inputs.map((i) => {
        const n = slotOf.get(i.id);
        const x = n === undefined ? i.anchorX : startX + n * (slot + gap);
        return {
          id: i.id,
          anchorX: i.anchorX,
          anchorY: i.anchorY,
          elbowX: x,
          elbowY: railY - 14,
          labelX: x,
          labelY: railY,
          side: 1 as const,
          visible: n !== undefined,
        };
      });
    } else {
      placements = layoutLabels(inputs, this.width, this.height, {
        marginX: 18,
        marginTop: 66,
        marginBottom: 50,
        rightReserve: 62,
        maxVisible: 8,
        gapY: 10,
      });
    }
    const placementMap = new Map(placements.map((p) => [p.id, p]));

    for (const [id, nodes] of this.labelDomMap.entries()) {
      const p = placementMap.get(id);
      const isFocused = id === this.isolatedPartId || id === this.hoveredPartId;
      const alpha = !p || !p.visible ? 0 : isFocused ? 1 : baseAlpha * (this.isolatedPartId ? 0.25 : 0.94);

      if (nodes.pill) {
        if (p && alpha > 0.02) {
          nodes.pill.style.transform = `translate3d(${p.labelX.toFixed(1)}px, ${p.labelY.toFixed(1)}px, 0) translate(-50%, -50%)`;
          nodes.pill.style.opacity = alpha.toFixed(3);
          nodes.pill.style.pointerEvents = "auto";
          nodes.pill.dataset.active = isFocused ? "true" : "false";
          if (!this.compact && !this.labelWidths.has(id)) {
            const measured = nodes.pill.offsetWidth;
            if (measured > 0) this.labelWidths.set(id, measured);
          }
        } else {
          nodes.pill.style.opacity = "0";
          nodes.pill.style.pointerEvents = "none";
        }
      }

      const showLine = this.params.showLeaders && p && alpha > 0.02;
      if (nodes.line) {
        if (showLine) {
          const endX = rail ? p.elbowX : p.side === -1 ? p.elbowX - 6 : p.elbowX + 6;
          const endY = rail ? p.elbowY : p.labelY;
          nodes.line.setAttribute(
            "points",
            `${p.anchorX.toFixed(1)},${p.anchorY.toFixed(1)} ${p.elbowX.toFixed(1)},${p.elbowY.toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}`,
          );
          nodes.line.style.opacity = (alpha * (isFocused ? 0.95 : 0.45)).toFixed(3);
        } else {
          nodes.line.style.opacity = "0";
        }
      }

      if (nodes.dot) {
        if (showLine) {
          nodes.dot.setAttribute("cx", p.anchorX.toFixed(1));
          nodes.dot.setAttribute("cy", p.anchorY.toFixed(1));
          nodes.dot.style.opacity = (alpha * (isFocused ? 1 : 0.72)).toFixed(3);
        } else {
          nodes.dot.style.opacity = "0";
        }
      }
    }
  }

  private syncLoop(): void {
    const shouldRun = !this.disposed && !this.contextLost && this.isVisible && this.isTabVisible;
    if (shouldRun && !this.rafId) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    } else if (!shouldRun && this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  /** Drops the shadow pass when frames run slow (software GL, busy laptops); never touches look on real GPUs. */
  private adaptQuality(frameCostMs: number): void {
    if (!this.shadowsOn || this.recordingMode) return;
    if (frameCostMs > 38) this.slowFrames++;
    else this.slowFrames = Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 40) {
      this.shadowsOn = false;
      this.keyLight.castShadow = false;
    }
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    const dt = clamp((now - this.lastTime) / 1000, 0.001, 0.05);
    this.lastTime = now;
    const frameStart = performance.now();

    if (this.recordingMode) {
      const elapsed = (now - this.recordingStart) / 1000;
      const u = clamp(elapsed / this.recordingDuration, 0, 1);
      // Smooth explode-out and reassemble over the 6s turntable
      const wave = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
      this.targetT = 0.05 + wave * 0.95;
      this.springT = { value: this.targetT, velocity: 0 };
      this.targetAzimuth = this.recordingStartAzimuth + u * Math.PI * 2;
      this.springAzimuth = { value: this.targetAzimuth, velocity: 0 };
    } else {
      if (this.autoPlaying && !this.reducedMotion) {
        this.autoPlayPhase += dt * 0.95;
        this.targetT = 0.5 - 0.5 * Math.cos(this.autoPlayPhase);
      }

      if (this.reducedMotion) {
        this.springT = { value: this.targetT, velocity: 0 };
        this.springAzimuth = { value: this.targetAzimuth, velocity: 0 };
        this.springElevation = { value: this.targetElevation, velocity: 0 };
      } else {
        this.springT = stepCriticalSpring(this.springT, this.targetT, dt, 10.5);
        this.springAzimuth = stepCriticalSpring(this.springAzimuth, this.targetAzimuth, dt, 12);
        this.springElevation = stepCriticalSpring(this.springElevation, this.targetElevation, dt, 12);
      }
    }

    const t = clamp(this.springT.value, 0, 1);
    this.updateAssembly(t);

    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);
    this.updateLabels(t);
    this.adaptQuality(now - frameStart);

    // Throttled UI readout (max ~20Hz) so React never churns at 60fps
    if (now - this.lastReadoutTime > 48) {
      this.lastReadoutTime = now;
      this.callbacks.onExplodeReadout(t);
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.disposed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.stageEl.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("webglcontextlost", this.onWebglContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onWebglContextRestored);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);

    if (this.activeRoot) {
      this.productHolder.remove(this.activeRoot);
      disposeObject3D(this.activeRoot);
      this.activeRoot = null;
    }
    this.shadowMesh.geometry.dispose();
    this.shadowMat.dispose();
    this.shadowTex.dispose();
    this.poolMesh.geometry.dispose();
    this.poolMat.dispose();
    this.poolTex.dispose();
    this.backdropTex.dispose();
    this.keyLight.shadow.map?.dispose();
    this.studio.dispose();
    this.renderer.dispose();
    this.labelDomMap.clear();
  }
}
