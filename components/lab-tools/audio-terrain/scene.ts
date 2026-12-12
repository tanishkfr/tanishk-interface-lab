/**
 * Audio Terrain: the three.js engine. One displaced grid whose heights live in a float texture
 * (a ring buffer, so a new row is one texture upload), a sky dome with the sun, a few hundred stars,
 * and on real GPUs a bloom pass that swells on the beat. Owns its own render loop and cleans up
 * everything it creates.
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RowBuffer, colsForHalf, sampleBins, terrainRow } from "./rows.ts";
import { SpectrumPipeline, clamp, hash1 } from "./spectrum.ts";
import {
  SPECTRUM_BINS,
  TERRAIN_DEPTH,
  TERRAIN_WIDTH,
  THEMES,
  WORLD_SPEED,
  isSoftwareRenderer,
  qualityFor,
  type Quality,
  type TerrainParams,
  type Theme,
} from "./themes.ts";
import {
  SKY_FRAG,
  SKY_VERT,
  STAR_FRAG,
  STAR_VERT,
  TERRAIN_FRAG,
  TERRAIN_VERT,
} from "./shaders.ts";

export type EngineErrorCode = "no-webgl" | "shader";

export class EngineError extends Error {
  constructor(
    readonly code: EngineErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface EngineStats {
  bass: number;
  level: number;
  pulse: number;
  bpm: number;
  fps: number;
  software: boolean;
}

export type FftReader = () => { data: ArrayLike<number>; sampleRate: number } | null;

type Uni = { value: unknown };
const color = (hex: string) => new THREE.Color(hex);
const BASE_HEIGHT = 8.5;

/** Shared uniforms: the theme colours and flags, eased toward their targets every frame. */
function makeTheme() {
  return {
    uSkyTop: { value: color("#000000") },
    uSkyMid: { value: color("#000000") },
    uFog: { value: color("#000000") },
    uGroundLow: { value: color("#000000") },
    uGroundHigh: { value: color("#000000") },
    uLineLow: { value: color("#000000") },
    uLineHigh: { value: color("#000000") },
    uLineHot: { value: color("#000000") },
    uSunTop: { value: color("#000000") },
    uSunBottom: { value: color("#000000") },
    uAuroraA: { value: color("#000000") },
    uAuroraB: { value: color("#000000") },
    uSunSize: { value: 0.1 },
    uSunAmt: { value: 1 },
    uSunBands: { value: 0 },
    uAurora: { value: 0 },
    uContour: { value: 0 },
    uPulse: { value: 0 },
    uTime: { value: 0 },
    uToLinear: { value: 0 },
  };
}

type ThemeUniforms = ReturnType<typeof makeTheme>;

function themeTargets(t: Theme) {
  return {
    colors: {
      uSkyTop: color(t.skyTop),
      uSkyMid: color(t.skyMid),
      uFog: color(t.skyHorizon),
      uGroundLow: color(t.groundLow),
      uGroundHigh: color(t.groundHigh),
      uLineLow: color(t.lineLow),
      uLineHigh: color(t.lineHigh),
      uLineHot: color(t.lineHot),
      uSunTop: color(t.sunTop),
      uSunBottom: color(t.sunBottom),
      uAuroraA: color(t.lineLow),
      uAuroraB: color(t.lineHigh),
    },
    floats: {
      uSunSize: t.sunSize,
      uSunAmt: t.sun === "none" ? 0 : 1,
      uSunBands: t.sun === "bands" ? 1 : 0,
      uAurora: t.aurora ? 1 : 0,
      uContour: t.contour ? 1 : 0,
    },
  };
}

export class TerrainEngine {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly quality: Quality;
  readonly software: boolean;
  readonly pipeline = new SpectrumPipeline(SPECTRUM_BINS);
  onLost: (() => void) | null = null;
  onRestored: (() => void) | null = null;
  /** Called after every rendered frame; for cheap direct-DOM readouts only. */
  onFrame: ((s: EngineStats) => void) | null = null;

  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1.6, 0.1, 700);
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private buffer: RowBuffer;
  private half: number;
  private tex: THREE.DataTexture;
  private terrain: THREE.Mesh;
  private terrainMat: THREE.ShaderMaterial;
  private terrainGeo: THREE.BufferGeometry;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private skyGeo: THREE.BufferGeometry;
  private stars: THREE.Points;
  private starMat: THREE.ShaderMaterial;
  private starGeo: THREE.BufferGeometry;
  private theme = makeTheme();
  private target: ReturnType<typeof themeTargets>;
  private params: TerrainParams;
  private reducedMotion: boolean;
  private reader: FftReader | null = null;
  private strip: HTMLCanvasElement | null = null;
  private stripCtx: CanvasRenderingContext2D | null = null;
  private tmpRow: Float32Array;
  private rowSpacing: number;
  private size = { w: 2, h: 2 };
  private raf = 0;
  private running = false;
  private visible = true;
  private last = 0;
  private simTime = 0;
  private fly = 0;
  private frac = 0;
  private fps = 60;
  private disposed = false;
  private lost = false;
  private bloomNow = 0;
  private pulseSmooth = 0;
  private readonly onContextLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    this.pause();
    this.onLost?.();
  };
  private readonly onContextRestored = () => {
    this.lost = false;
    this.onRestored?.();
  };
  private readonly onVisibility = () => this.sync();

  constructor(canvas: HTMLCanvasElement, params: TerrainParams, opts: { reducedMotion: boolean }) {
    this.canvas = canvas;
    this.params = params;
    this.reducedMotion = opts.reducedMotion;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        preserveDrawingBuffer: true,
        alpha: false,
        powerPreference: "high-performance",
        stencil: false,
        depth: true,
      });
    } catch {
      throw new EngineError("no-webgl", "WebGL is not available");
    }
    this.renderer = renderer;
    const gl = renderer.getContext();
    if (!gl || (gl as WebGLRenderingContext).isContextLost?.()) {
      renderer.dispose();
      throw new EngineError("no-webgl", "WebGL is not available");
    }
    let gpu = "";
    try {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
    } catch {}
    this.software = isSoftwareRenderer(gpu);
    this.quality = qualityFor(this.software, window.devicePixelRatio);
    renderer.setPixelRatio(this.quality.dpr * this.quality.scale);
    renderer.setClearColor(0x000000, 1);
    canvas.addEventListener("webglcontextlost", this.onContextLost);
    canvas.addEventListener("webglcontextrestored", this.onContextRestored);
    document.addEventListener("visibilitychange", this.onVisibility);

    // Terrain: a grid whose vertex shader reads heights from the ring-buffer texture.
    const half = this.quality.half;
    const cols = colsForHalf(half);
    const rows = this.quality.rows;
    this.half = half;
    this.buffer = new RowBuffer(cols, rows);
    this.tmpRow = new Float32Array(cols);
    this.rowSpacing = TERRAIN_DEPTH / (rows - 1);
    this.tex = new THREE.DataTexture(this.buffer.data, cols, rows, THREE.RedFormat, THREE.FloatType);
    this.tex.minFilter = THREE.NearestFilter;
    this.tex.magFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.needsUpdate = true;

    this.terrainGeo = new THREE.PlaneGeometry(1, 1, cols - 1, rows - 1);
    this.terrainMat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERT,
      fragmentShader: TERRAIN_FRAG,
      uniforms: {
        ...(this.pick(["uGroundLow", "uGroundHigh", "uLineLow", "uLineHigh", "uLineHot", "uFog", "uContour", "uPulse", "uTime", "uToLinear"]) as Record<string, Uni>),
        uHeights: { value: this.tex },
        uHead: { value: 0 },
        uFrac: { value: 0 },
        uDims: { value: new THREE.Vector2(cols, rows) },
        uSize: { value: new THREE.Vector2(TERRAIN_WIDTH, this.rowSpacing) },
        uZ0: { value: 6 },
        uSolid: { value: params.solid },
        uWidth: { value: 0.7 },
        uFogK: { value: 0.02 },
        uMaxH: { value: BASE_HEIGHT },
        uColStep: { value: this.software ? 1 : 3 },
        uLightDir: { value: new THREE.Vector3(0.25, 0.75, 0.6).normalize() },
      },
    });
    this.terrain = new THREE.Mesh(this.terrainGeo, this.terrainMat);
    this.terrain.frustumCulled = false;
    this.scene.add(this.terrain);

    // Sky dome and stars are rotation-only, so they sit at infinity.
    this.skyGeo = new THREE.SphereGeometry(100, 32, 16);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      uniforms: this.pick([
        "uSkyTop",
        "uSkyMid",
        "uFog",
        "uGroundLow",
        "uSunTop",
        "uSunBottom",
        "uAuroraA",
        "uAuroraB",
        "uSunSize",
        "uSunAmt",
        "uSunBands",
        "uAurora",
        "uPulse",
        "uTime",
        "uToLinear",
      ]) as Record<string, Uni>,
    });
    this.sky = new THREE.Mesh(this.skyGeo, this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    const n = this.quality.stars;
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const phase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const az = hash1(i * 1.7) * Math.PI * 2;
      const el = Math.asin(0.02 + 0.98 * Math.pow(hash1(i * 3.1 + 9), 0.8));
      pos[i * 3] = Math.cos(el) * Math.sin(az) * 90;
      pos[i * 3 + 1] = Math.sin(el) * 90;
      pos[i * 3 + 2] = -Math.cos(el) * Math.cos(az) * 90;
      size[i] = 1.2 + hash1(i * 5.3) * hash1(i * 5.3) * 2.6;
      phase[i] = hash1(i * 7.7);
    }
    this.starGeo = new THREE.BufferGeometry();
    this.starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.starGeo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    this.starGeo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    this.starMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...(this.pick(["uPulse", "uTime", "uToLinear"]) as Record<string, Uni>),
        uDpr: { value: renderer.getPixelRatio() },
        uColor: { value: color("#ffffff") },
        uAmount: { value: 1 },
      },
    });
    this.stars = new THREE.Points(this.starGeo, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -9;
    this.scene.add(this.stars);

    if (this.quality.bloom) {
      const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.9, 0.62, 0.3);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.theme.uToLinear.value = 1;
    }

    this.target = themeTargets(THEMES[params.theme]);
    this.snapTheme();
    this.applyParams();
    this.prewarm();
  }

  private pick(keys: (keyof ThemeUniforms)[]) {
    const out: Record<string, Uni> = {};
    for (const k of keys) out[k] = this.theme[k];
    return out;
  }

  private snapTheme() {
    for (const [k, c] of Object.entries(this.target.colors)) {
      (this.theme[k as keyof ThemeUniforms].value as THREE.Color).copy(c);
    }
    for (const [k, v] of Object.entries(this.target.floats)) {
      (this.theme[k as keyof ThemeUniforms] as { value: number }).value = v;
    }
    const t = THEMES[this.params.theme];
    (this.starMat.uniforms.uColor.value as THREE.Color).set(t.starColor);
    this.starMat.uniforms.uAmount.value = t.starAmount;
    this.bloomNow = t.bloom;
  }

  setParams(p: TerrainParams) {
    const themeChanged = p.theme !== this.params.theme;
    this.params = p;
    if (themeChanged) this.target = themeTargets(THEMES[p.theme]);
    this.applyParams();
  }

  setReducedMotion(v: boolean) {
    this.reducedMotion = v;
  }

  setReader(reader: FftReader | null) {
    this.reader = reader;
  }

  /** A 2D canvas the engine paints the live spectrum onto, in the theme's accent colour. */
  setStrip(strip: HTMLCanvasElement | null) {
    this.strip = strip;
    this.stripCtx = strip ? strip.getContext("2d") : null;
  }

  get stats(): EngineStats {
    return {
      bass: this.pipeline.bass,
      level: this.pipeline.level,
      pulse: this.pipeline.beat.pulse,
      bpm: this.pipeline.beat.bpm,
      fps: this.fps,
      software: this.software,
    };
  }

  private applyParams() {
    const p = this.params;
    const u = this.terrainMat.uniforms;
    u.uSolid.value = p.solid;
    u.uWidth.value = Math.max(0.3, p.lineWidth * 0.5 * this.renderer.getPixelRatio());
    u.uFogK.value = 0.01 + p.fog * 0.026;
    u.uMaxH.value = BASE_HEIGHT * p.height * 0.95;
  }

  /** Fills the whole ring from a stretch of synthetic music, so frame one is a full landscape. */
  private prewarm() {
    const step = this.rowSpacing / WORLD_SPEED;
    const t0 = -this.buffer.rows * step;
    this.simTime = t0;
    for (let k = 0; k < this.buffer.rows; k++) {
      this.simTime += step;
      this.pipeline.frame(step, this.simTime, null, 44100, this.params.smoothing, this.params.reactivity);
      this.pushRow();
    }
    this.simTime = 0;
    this.tex.needsUpdate = true;
  }

  private pushRow() {
    const scale = BASE_HEIGHT * this.params.height;
    terrainRow(
      this.pipeline.view,
      this.half,
      { scale, pulse: this.pipeline.beat.pulse, rowIndex: this.buffer.pushed, hills: 0.85 },
      this.tmpRow,
    );
    this.buffer.push(this.tmpRow);
  }

  resize(w: number, h: number) {
    w = Math.max(2, Math.floor(w));
    h = Math.max(2, Math.floor(h));
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Narrow stages need a wider field of view to keep the canyon in frame.
    this.camera.fov = w / h < 1 ? 74 : 62;
    this.camera.updateProjectionMatrix();
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
    this.starMat.uniforms.uDpr.value = this.renderer.getPixelRatio();
    this.applyParams();
    this.drawStrip();
  }

  setVisible(v: boolean) {
    this.visible = v;
    this.sync();
  }

  private sync() {
    if (this.disposed || this.lost) return;
    if (this.visible && !document.hidden) this.play();
    else this.pause();
  }

  start() {
    this.sync();
  }

  private play() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min((now - this.last) / 1000, 1 / 15);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private pause() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** One simulation and render step. */
  frame(dt: number) {
    if (this.disposed || this.lost) return;
    const p = this.params;
    const calm = this.reducedMotion;
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.08;
    this.simTime += dt;

    const live = this.reader?.() ?? null;
    this.pipeline.frame(
      dt,
      this.simTime,
      live ? live.data : null,
      live ? live.sampleRate : 44100,
      p.smoothing,
      p.reactivity,
    );
    // Beats arrive as a hard 0->1 jump. Passing that straight to light and camera reads as a strobe,
    // so ease it: a quick-but-soft rise, a slow fall, and a much smaller swing overall.
    const rawPulse = this.pipeline.beat.pulse * (calm ? 0.4 : 1);
    this.pulseSmooth += (rawPulse - this.pulseSmooth) * (1 - Math.exp(-dt * (rawPulse > this.pulseSmooth ? 7 : 2.2)));
    const pulse = this.pulseSmooth * 0.3;

    // Scroll: rows enter at the far end; the fractional part slides the whole grid.
    const speed = p.speed * (calm ? 0.28 : 1);
    this.fly += dt * speed;
    this.frac += (dt * speed * WORLD_SPEED) / this.rowSpacing;
    let pushed = false;
    let guard = 6;
    while (this.frac >= 1 && guard-- > 0) {
      this.frac -= 1;
      this.pushRow();
      pushed = true;
    }
    if (this.frac > 1) this.frac = 0;
    if (pushed) this.tex.needsUpdate = true;
    const tu = this.terrainMat.uniforms;
    tu.uHead.value = this.buffer.head;
    tu.uFrac.value = this.frac;

    // Theme easing: colours and flags glide to the new theme over about a second.
    const k = 1 - Math.exp(-dt * 3.4);
    for (const [name, c] of Object.entries(this.target.colors)) {
      (this.theme[name as keyof ThemeUniforms].value as THREE.Color).lerp(c, k);
    }
    for (const [name, v] of Object.entries(this.target.floats)) {
      const u = this.theme[name as keyof ThemeUniforms] as { value: number };
      u.value += (v - u.value) * k;
    }
    const th = THEMES[p.theme];
    (this.starMat.uniforms.uColor.value as THREE.Color).lerp(color(th.starColor), k);
    this.starMat.uniforms.uAmount.value += (th.starAmount - this.starMat.uniforms.uAmount.value) * k;
    this.bloomNow += (th.bloom - this.bloomNow) * k;
    this.theme.uPulse.value = pulse;
    this.theme.uTime.value = this.simTime;

    this.updateCamera(pulse, calm);
    if (this.bloom) this.bloom.strength = this.bloomNow * (0.92 + pulse * 0.5);

    this.render();
    this.drawStrip();
    this.onFrame?.(this.stats);
  }

  private updateCamera(pulse: number, calm: boolean) {
    const f = this.fly;
    const cam = this.camera;
    const sway = calm ? 0.35 : 1;
    const x = (Math.sin(f * 0.071) * 2.2 + Math.sin(f * 0.173 + 1.3) * 0.7) * sway;
    const vx = (Math.cos(f * 0.071) * 2.2 * 0.071 + Math.cos(f * 0.173 + 1.3) * 0.7 * 0.173) * sway;
    const y = 3.5 + Math.sin(f * 0.13) * 0.3 * sway + this.pipeline.level * 0.5;
    const sx = 0;
    let sy = 0;
    if (!calm) sy = -pulse * 0.05; // a soft dip on the beat, never a shake
    cam.position.set(x + sx, y + sy, 0);
    cam.up.set(0, 1, 0);
    cam.lookAt(x * 0.3 + Math.sin(f * 0.09) * 3.2 * sway, 2.35 + Math.sin(f * 0.11) * 0.25 * sway, -34);
    // Bank into the drift, with a slow independent roll.
    cam.rotateZ(-vx * 0.075 + Math.sin(f * 0.1) * 0.022 * sway);
    cam.updateMatrixWorld();
  }

  private render() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private drawStrip() {
    const c = this.stripCtx;
    const el = this.strip;
    if (!c || !el) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(el.clientWidth * dpr));
    const h = Math.max(2, Math.round(el.clientHeight * dpr));
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    c.clearRect(0, 0, w, h);
    const bars = 72;
    const gap = Math.max(1, Math.round(1.5 * dpr));
    const bw = (w - gap * (bars - 1)) / bars;
    const v = this.pipeline.view;
    const col = THEMES[this.params.theme].accent;
    c.fillStyle = col;
    for (let i = 0; i < bars; i++) {
      // Mirror around the centre, bass outside, like the terrain.
      const m = Math.abs((i + 0.5) / bars - 0.5) * 2;
      const val = clamp(sampleBins(v, 1 - m), 0, 1);
      const bh = Math.max(dpr * 1.5, Math.pow(val, 0.9) * h);
      c.globalAlpha = 0.35 + 0.65 * val;
      c.fillRect(i * (bw + gap), h - bh, bw, bh);
    }
    c.globalAlpha = 1;
  }

  /** Renders the current frame and returns it as a PNG. */
  capture(): Promise<Blob> {
    this.render();
    return new Promise((resolve, reject) =>
      this.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not capture the frame."))), "image/png"),
    );
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.pause();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.onLost = null;
    this.onRestored = null;
    this.onFrame = null;
    this.reader = null;
    this.setStrip(null);
    this.scene.remove(this.terrain, this.sky, this.stars);
    this.terrainGeo.dispose();
    this.terrainMat.dispose();
    this.skyGeo.dispose();
    this.skyMat.dispose();
    this.starGeo.dispose();
    this.starMat.dispose();
    this.tex.dispose();
    if (this.composer) {
      this.composer.renderTarget1.dispose();
      this.composer.renderTarget2.dispose();
      this.composer.passes.forEach((p) => p.dispose?.());
      this.composer.dispose?.();
    }
    // No forceContextLoss: React may remount onto this same canvas, which needs a live context.
    this.renderer.dispose();
  }
}
