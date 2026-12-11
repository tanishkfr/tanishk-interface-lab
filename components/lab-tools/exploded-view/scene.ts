import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { disposeObject3D, type LoadedCustomProduct } from "./gltf";
import { clamp, layoutLabels, lerp, partProgress, stepCriticalSpring } from "./math";
import {
  buildBuiltinProduct,
  makeContactShadowTexture,
  type BuiltPart,
  type BuiltProduct,
} from "./products";
import type {
  BuiltinProductId,
  ExplodeParams,
  LabelInput,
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
}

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
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private productHolder: THREE.Group;
  private shadowMesh: THREE.Mesh;
  private shadowMat: THREE.MeshBasicMaterial;
  private shadowTex: THREE.CanvasTexture;

  private callbacks: SceneCallbacks;
  private labelDomMap = new Map<string, LabelDomNodes>();

  private runtimeParts: RuntimePart[] = [];
  private activeRoot: THREE.Group | null = null;
  private maxOrder = 1;
  private baseCameraDist = 6.1;
  private baseTargetY = 0;

  private params: ExplodeParams;
  private reducedMotion = false;

  // Motion state (imperative, zero React per-frame state)
  private targetT = 0.62;
  private springT: SpringState = { value: 0.44, velocity: 0 };
  private targetAzimuth = 0.62;
  private springAzimuth: SpringState = { value: 0.62, velocity: 0 };
  private targetElevation = 0.24;
  private springElevation: SpringState = { value: 0.24, velocity: 0 };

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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#101116");

    // Studio RoomEnvironment IBL
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = this.params.envIntensity;

    // Subtle sculpted studio lights complementing RoomEnvironment
    const keyLight = new THREE.DirectionalLight("#fff8ee", 1.35);
    keyLight.position.set(5.5, 7.5, 6.0);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#a8c2ff", 0.85);
    rimLight.position.set(-6.0, 3.2, -5.5);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight("#e6e2d8", 0.45);
    fillLight.position.set(0, -4.5, 4.0);
    this.scene.add(fillLight);

    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);

    this.productHolder = new THREE.Group();
    this.scene.add(this.productHolder);

    // Soft contact shadow plane beneath the product
    this.shadowTex = makeContactShadowTexture();
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.shadowMat);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadowMesh);

    if (reducedMotion) {
      this.targetT = 0.58;
      this.springT = { value: 0.58, velocity: 0 };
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
    this.targetAzimuth = 0.65;
    this.setTargetT(0.58);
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
      defaultCamera: { azimuth: 0.6, elevation: 0.24, distance: 5.8, targetY: 0 },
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

    this.shadowMesh.position.y = product.shadowY;
    this.shadowMesh.scale.set(product.shadowScale, product.shadowScale, 1);

    this.baseCameraDist = product.defaultCamera.distance;
    this.baseTargetY = product.defaultCamera.targetY;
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

      return {
        built,
        materials,
        worldAnchor: new THREE.Vector3(),
      };
    });

    this.maxOrder = Math.max(1, ...this.runtimeParts.map((p) => p.built.spec.order));

    const snapshots = this.runtimeParts.map((p) => this.toSnapshot(p.built));
    this.callbacks.onPartsChanged(snapshots, product.name);
    this.updateAssembly(this.springT.value);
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

  private handleResize(): void {
    const rect = this.stageEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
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
    this.shadowMat.opacity = lerp(0.76, 0.26, clamp(t, 0, 1));
    const spread = 1 + t * 0.35;
    this.shadowMesh.scale.setScalar(4.2 * spread);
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
      const estWidth = Math.min(184, Math.max(88, spec.label.length * 7.4 + 28));

      inputs.push({
        id: spec.id,
        anchorX: ax,
        anchorY: ay,
        depth: this.tmpProj.z,
        preferredSide: spec.preferredSide ?? 0,
        width: estWidth,
        height: 26,
        priority: spec.id === this.isolatedPartId ? 100 : spec.id === this.hoveredPartId ? 80 : 0,
      });
    }

    const placements = layoutLabels(inputs, this.width, this.height);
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
        } else {
          nodes.pill.style.opacity = "0";
          nodes.pill.style.pointerEvents = "none";
        }
      }

      const showLine = this.params.showLeaders && p && alpha > 0.02;
      if (nodes.line) {
        if (showLine) {
          const endX = p.side === -1 ? p.elbowX - 6 : p.elbowX + 6;
          nodes.line.setAttribute(
            "points",
            `${p.anchorX.toFixed(1)},${p.anchorY.toFixed(1)} ${p.elbowX.toFixed(1)},${p.elbowY.toFixed(1)} ${endX.toFixed(1)},${p.labelY.toFixed(1)}`,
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

  private tick = (now: number): void => {
    if (this.disposed) return;
    const dt = clamp((now - this.lastTime) / 1000, 0.001, 0.05);
    this.lastTime = now;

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
      if (this.params.autoRotate && !this.dragging && !this.reducedMotion) {
        this.targetAzimuth += dt * this.params.spinSpeed;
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

    // Camera orbit + gentle dolly out as product explodes + portrait pullback for mobile
    const portraitBoost =
      this.camera.aspect < 1.05
        ? lerp(1.0, 1.58, clamp((1.05 - this.camera.aspect) / 0.55, 0, 1))
        : 1.0;
    const dist = (this.baseCameraDist + t * 1.45) * portraitBoost;
    const az = this.springAzimuth.value;
    const el = this.springElevation.value;
    const cosEl = Math.cos(el);
    this.camera.position.set(
      Math.sin(az) * cosEl * dist,
      this.baseTargetY + Math.sin(el) * dist,
      Math.cos(az) * cosEl * dist,
    );
    this.camera.lookAt(0, this.baseTargetY, 0);
    this.camera.updateMatrixWorld();

    this.renderer.render(this.scene, this.camera);
    this.updateLabels(t);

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
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.labelDomMap.clear();
  }
}
