/**
 * Particle Portrait: the WebGL2 engine.
 * Positions and velocities live in two GPU buffers that swap every frame (transform
 * feedback), so 100k+ particles cost the CPU a handful of uniform writes per frame.
 */
import { RENDER_FS, RENDER_VS, UPDATE_FS, UPDATE_VS } from "./shaders.ts";
import {
  easeToward,
  fitScale,
  frictionC,
  hexToRgb,
  isSoftwareRenderer,
  pointerPush,
  springK,
  stepToward,
  type Mode,
  type PortraitParams,
} from "./params.ts";
import type { ParticleData } from "./morph.ts";

export type EngineErrorCode = "no-webgl2" | "shader";

export class EngineError extends Error {
  code: EngineErrorCode;
  constructor(code: EngineErrorCode, message: string) {
    super(message);
    this.name = "EngineError";
    this.code = code;
  }
}

export interface EngineStats {
  fps: number;
  count: number;
  software: boolean;
  scattered: boolean;
  side: "A" | "B";
}

export const MORPH_SECONDS = 2.8;
const MODE_INDEX: Record<Mode, number> = { scatter: 0, morph: 1, swirl: 2, wind: 3 };

type Uniforms = Record<string, WebGLUniformLocation | null>;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new EngineError("shader", "Could not create a shader.");
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) ?? "";
    gl.deleteShader(sh);
    throw new EngineError("shader", log.slice(0, 400));
  }
  return sh;
}

function link(
  gl: WebGL2RenderingContext,
  vs: string,
  fs: string,
  varyings?: string[],
): { prog: WebGLProgram; uniforms: Uniforms } {
  const v = compile(gl, gl.VERTEX_SHADER, vs);
  const f = compile(gl, gl.FRAGMENT_SHADER, fs);
  const prog = gl.createProgram();
  if (!prog) throw new EngineError("shader", "Could not create a program.");
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  if (varyings) gl.transformFeedbackVaryings(prog, varyings, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(prog);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) ?? "";
    gl.deleteProgram(prog);
    throw new EngineError("shader", log.slice(0, 400));
  }
  const uniforms: Uniforms = {};
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(prog, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(prog, info.name);
  }
  return { prog, uniforms };
}

function rgbUnit(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  return [r / 255, g / 255, b / 255];
}

export class ParticleEngine {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  readonly stats: EngineStats = { fps: 60, count: 0, software: false, scattered: false, side: "A" };
  params: PortraitParams;

  private upd: { prog: WebGLProgram; uniforms: Uniforms };
  private rnd: { prog: WebGLProgram; uniforms: Uniforms };
  private vao: [WebGLVertexArrayObject, WebGLVertexArrayObject];
  private dyn: [WebGLBuffer, WebGLBuffer];
  private statics: Record<"homeA" | "homeB" | "seed" | "colA" | "colB", WebGLBuffer>;
  private tf: WebGLTransformFeedback;
  private cur = 0;
  private n = 0;
  private data: ParticleData | null = null;
  private disposed = false;

  // dynamic state
  private hold = 1;
  private holdTarget = 1;
  private morph = 0;
  private morphTarget = 0;
  private flow = 0;
  private time = 0;
  private lastNow = 0;
  private introIn = -1;
  private fpsAcc = 0;
  private fpsFrames = 0;

  private ptr = { x: 0, y: 0, on: false, vx: 0, vy: 0 };
  private windBoost = { x: 0, y: 0 };
  private pendingBurst: { x: number; y: number; s: number } | null = null;
  private pendingExplode: { x: number; y: number; s: number } | null = null;
  private origin = { x: 0, y: -0.15 };
  private aspect = 1;
  private reduced: boolean;
  private dpr = 1;
  private widthCss = 1;
  private heightCss = 1;

  constructor(
    canvas: HTMLCanvasElement,
    params: PortraitParams,
    opts: { reducedMotion?: boolean } = {},
  ) {
    this.canvas = canvas;
    this.params = params;
    this.reduced = !!opts.reducedMotion;
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new EngineError("no-webgl2", "WebGL 2 is not available.");
    this.gl = gl;
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const name = dbg ? (gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) as string) : "";
    this.stats.software = isSoftwareRenderer(name);

    this.upd = link(gl, UPDATE_VS, UPDATE_FS, ["vPos", "vVel"]);
    this.rnd = link(gl, RENDER_VS, RENDER_FS);

    const buf = () => {
      const b = gl.createBuffer();
      if (!b) throw new EngineError("shader", "Could not allocate a buffer.");
      return b;
    };
    this.dyn = [buf(), buf()];
    this.statics = { homeA: buf(), homeB: buf(), seed: buf(), colA: buf(), colB: buf() };
    const tf = gl.createTransformFeedback();
    if (!tf) throw new EngineError("shader", "Could not create transform feedback.");
    this.tf = tf;
    const v0 = gl.createVertexArray();
    const v1 = gl.createVertexArray();
    if (!v0 || !v1) throw new EngineError("shader", "Could not create a vertex array.");
    this.vao = [v0, v1];
    this.bindVaos();
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /* ───────── data ───────── */

  private bindVaos() {
    const gl = this.gl;
    for (let i = 0; i < 2; i++) {
      gl.bindVertexArray(this.vao[i]);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn[i]);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
      const f = (loc: number, b: WebGLBuffer, size: number, type: number, norm: boolean) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, type, norm, 0, 0);
      };
      f(2, this.statics.homeA, 2, gl.FLOAT, false);
      f(3, this.statics.homeB, 2, gl.FLOAT, false);
      f(4, this.statics.seed, 2, gl.FLOAT, false);
      f(5, this.statics.colA, 4, gl.UNSIGNED_BYTE, true);
      f(6, this.statics.colB, 4, gl.UNSIGNED_BYTE, true);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /**
   * Upload a particle table. `start`:
   *  - "cloud": particles begin scattered and gather into the portrait (the opening),
   *  - "home": particles begin on their homes (calm start, or a new count),
   *  - "keep": keep positions and velocities, so a new picture pours out of the old one.
   */
  setData(data: ParticleData, start: "cloud" | "home" | "keep") {
    if (this.disposed) return;
    const gl = this.gl;
    const n = data.count;
    const resize = n !== this.n;
    const up = (b: WebGLBuffer, arr: ArrayBufferView) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    };
    up(this.statics.homeA, data.homeA);
    up(this.statics.homeB, data.homeB);
    up(this.statics.seed, data.seed);
    up(this.statics.colA, data.colA);
    up(this.statics.colB, data.colB);
    this.data = data;
    this.n = n;
    this.stats.count = n;

    if (resize || start !== "keep") {
      const init = new Float32Array(n * 4);
      const sA = this.scaleA();
      const sB = this.scaleB();
      const useB = this.morphTarget > 0.5;
      for (let i = 0; i < n; i++) {
        const o = i * 4;
        if (start === "cloud") {
          const a = data.seed[i * 2] * Math.PI * 2 + data.seed[i * 2 + 1] * 7;
          const r = 0.55 + Math.sqrt(data.seed[i * 2 + 1]) * 1.1;
          init[o] = Math.cos(a) * r * Math.max(1, this.aspect * 0.8);
          init[o + 1] = Math.sin(a) * r * 0.9;
          init[o + 2] = -Math.sin(a) * 0.5;
          init[o + 3] = Math.cos(a) * 0.5;
        } else {
          const hx = useB ? data.homeB[i * 2] * sB : data.homeA[i * 2] * sA;
          const hy = useB ? data.homeB[i * 2 + 1] * sB : data.homeA[i * 2 + 1] * sA;
          init[o] = hx;
          init[o + 1] = hy;
        }
      }
      for (let k = 0; k < 2; k++) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn[k]);
        gl.bufferData(gl.ARRAY_BUFFER, init, gl.DYNAMIC_COPY);
      }
      this.cur = 0;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    if (start === "cloud") {
      this.hold = 0;
      this.holdTarget = 0;
      this.stats.scattered = true;
      this.flow = 0;
      // Let the cloud breathe for a beat, then pull it together.
      this.introIn = this.reduced ? -1 : 0.45;
      if (this.reduced) {
        this.hold = 1;
        this.holdTarget = 1;
        this.stats.scattered = false;
        this.setData(data, "home");
      }
    }
  }

  /* ───────── params and sizing ───────── */

  setParams(p: PortraitParams) {
    this.params = p;
  }

  resize(widthCss: number, heightCss: number, dprCap = 2) {
    const dpr = this.stats.software ? 1 : Math.min(window.devicePixelRatio || 1, dprCap);
    this.dpr = dpr;
    this.widthCss = Math.max(1, widthCss);
    this.heightCss = Math.max(1, heightCss);
    const w = Math.max(2, Math.round(widthCss * dpr));
    const h = Math.max(2, Math.round(heightCss * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.aspect = w / h;
  }

  private scaleA() {
    const u = this.data?.unitA ?? { w: 0.8, h: 1 };
    return fitScale(u.w, u.h, this.aspect);
  }
  private scaleB() {
    const u = this.data?.unitB ?? { w: 0.8, h: 1 };
    return fitScale(u.w, u.h, this.aspect);
  }

  /* ───────── pointer ───────── */

  /** nx, ny in 0..1 over the canvas, y up. */
  pointerMove(nx: number, ny: number, dt: number) {
    const x = (nx * 2 - 1) * this.aspect;
    const y = ny * 2 - 1;
    const d = Math.max(dt, 1 / 240);
    if (this.ptr.on) {
      const vx = (x - this.ptr.x) / d;
      const vy = (y - this.ptr.y) / d;
      const a = Math.min(1, d * 14);
      this.ptr.vx += (clampV(vx) - this.ptr.vx) * a;
      this.ptr.vy += (clampV(vy) - this.ptr.vy) * a;
      if (this.params.mode === "wind") {
        this.windBoost.x = clampW(this.windBoost.x + clampV(vx) * 0.05);
        this.windBoost.y = clampW(this.windBoost.y + clampV(vy) * 0.05);
      }
    } else {
      this.ptr.vx = 0;
      this.ptr.vy = 0;
    }
    this.ptr.x = x;
    this.ptr.y = y;
    this.ptr.on = true;
  }

  pointerLeave() {
    this.ptr.on = false;
    this.ptr.vx = 0;
    this.ptr.vy = 0;
  }

  /** A shockwave at a point. strength 1 is the default press. */
  burst(nx: number, ny: number, strength = 1) {
    this.pendingBurst = { x: (nx * 2 - 1) * this.aspect, y: ny * 2 - 1, s: strength };
  }

  /* ───────── commands ───────── */

  scatter(at?: { nx: number; ny: number }) {
    const ex = at ? (at.nx * 2 - 1) * this.aspect : 0;
    const ey = at ? at.ny * 2 - 1 : -0.1;
    this.pendingExplode = { x: ex, y: ey, s: 3.1 };
    this.holdTarget = 0;
    this.hold = Math.min(this.hold, 0.2);
    this.introIn = -1;
    this.stats.scattered = true;
  }

  gather() {
    this.holdTarget = 1;
    this.flow = 1;
    this.introIn = -1;
    this.stats.scattered = false;
  }

  /** Send the portrait to image B (true) or back to A (false). The front starts at `from` when given. */
  morphTo(side: "A" | "B", from?: { nx: number; ny: number }, instant = false) {
    if (from) {
      this.origin.x = (from.nx * 2 - 1) * this.aspect;
      this.origin.y = from.ny * 2 - 1;
    } else {
      this.origin.x = 0;
      this.origin.y = -0.2;
    }
    this.morphTarget = side === "B" ? 1 : 0;
    if (instant) this.morph = this.morphTarget;
    this.stats.side = side;
    if (this.stats.scattered) this.gather();
  }

  /** Settle the opening instantly (used for reduced motion and tests). */
  snapHome() {
    this.hold = 1;
    this.holdTarget = 1;
    this.stats.scattered = false;
    this.introIn = -1;
    if (this.data) this.setData(this.data, "home");
  }

  /* ───────── frame ───────── */

  frame(now: number, visible: boolean) {
    if (this.disposed) return;
    if (!this.lastNow) this.lastNow = now;
    const raw = (now - this.lastNow) / 1000;
    this.lastNow = now;
    if (!visible) return;
    const dt = Math.min(Math.max(raw, 0), 1 / 30);
    this.time += dt;

    if (raw > 0 && raw < 0.5) {
      this.fpsAcc += raw;
      this.fpsFrames++;
      if (this.fpsAcc >= 0.5) {
        this.stats.fps = this.fpsFrames / this.fpsAcc;
        this.fpsAcc = 0;
        this.fpsFrames = 0;
      }
    }

    if (this.introIn >= 0) {
      this.introIn -= dt;
      if (this.introIn < 0) this.gather();
    }
    this.hold = this.holdTarget >= this.hold
      ? easeToward(this.hold, this.holdTarget, dt, 2.4)
      : easeToward(this.hold, this.holdTarget, dt, 10);
    if (Math.abs(this.hold - this.holdTarget) < 0.001) this.hold = this.holdTarget;
    this.morph = stepToward(this.morph, this.morphTarget, dt, MORPH_SECONDS);
    this.flow = easeToward(this.flow, 0, dt, 0.9);
    if (this.flow < 0.01) this.flow = 0;
    this.windBoost.x *= Math.exp(-2.2 * dt);
    this.windBoost.y *= Math.exp(-2.2 * dt);

    if (this.n > 0) this.step(dt);
    this.render();
  }

  private setU(u: Uniforms, name: string, v: number | number[]) {
    const gl = this.gl;
    const loc = u[name];
    if (!loc) return;
    if (typeof v === "number") gl.uniform1f(loc, v);
    else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
    else gl.uniform3f(loc, v[0], v[1], v[2]);
  }
  private setI(u: Uniforms, name: string, v: number) {
    const loc = u[name];
    if (loc) this.gl.uniform1i(loc, v);
  }

  private shared(u: Uniforms) {
    const p = this.params;
    const sA = this.scaleA();
    this.setU(u, "uTime", this.time);
    this.setU(u, "uAspect", this.aspect);
    this.setU(u, "uScaleA", sA);
    this.setU(u, "uScaleB", this.scaleB());
    this.setU(u, "uMorph", this.morph);
    this.setU(u, "uOrigin", [this.origin.x, this.origin.y]);
    this.setU(u, "uMaxD", Math.max(0.2, sA * 1.15));
    this.setU(u, "uPtrOn", this.ptr.on ? 1 : 0);
    this.setU(u, "uPtr", [this.ptr.x, this.ptr.y]);
    this.setU(u, "uPtrR", p.radius);
  }

  private step(dt: number) {
    const gl = this.gl;
    const p = this.params;
    const u = this.upd.uniforms;
    gl.useProgram(this.upd.prog);
    this.shared(u);
    this.setU(u, "uDt", dt);
    this.setU(u, "uK", springK(p.stiffness));
    this.setU(u, "uC", frictionC(p.damping));
    this.setU(u, "uHold", this.hold);
    this.setU(u, "uFlow", this.flow);
    this.setU(u, "uCalm", this.reduced ? 0 : 1);
    this.setU(u, "uPush", pointerPush(p.strength));
    this.setU(u, "uPtrVel", [this.ptr.vx, this.ptr.vy]);
    this.setI(u, "uMode", MODE_INDEX[p.mode]);

    // Wind: a slow breeze that veers and gusts, plus whatever the pointer has just dragged.
    const t = this.time;
    const ang = 0.18 * Math.sin(t * 0.11) + 0.05;
    const gust = this.reduced ? 0.4 : 0.5 + 0.5 * Math.sin(t * 0.55 + Math.sin(t * 1.3) * 1.2);
    const mag = (0.4 + 2.4 * p.strength) * (0.35 + 0.65 * gust);
    this.setU(u, "uWind", [
      Math.cos(ang) * mag + this.windBoost.x * 10 * p.strength,
      Math.sin(ang) * mag * 0.6 + this.windBoost.y * 10 * p.strength,
    ]);

    const b = this.pendingBurst;
    this.setU(u, "uBurst", b ? b.s * (1.2 + 3.6 * p.strength) : 0);
    this.setU(u, "uBurstAt", b ? [b.x, b.y] : [0, 0]);
    this.setU(u, "uBurstR", Math.max(0.2, p.radius * 1.9));
    this.pendingBurst = null;
    const e = this.pendingExplode;
    this.setU(u, "uExplode", e ? e.s : 0);
    this.setU(u, "uExplodeAt", e ? [e.x, e.y] : [0, 0]);
    this.pendingExplode = null;

    gl.bindVertexArray(this.vao[this.cur]);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tf);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.dyn[1 - this.cur]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, this.n);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    this.cur = 1 - this.cur;
  }

  /** Draw the current state. Safe to call outside the frame loop (PNG export). */
  render() {
    if (this.disposed) return;
    const gl = this.gl;
    const p = this.params;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const [br, bg, bb] = rgbUnit(p.background);
    gl.clearColor(br, bg, bb, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.n === 0) return;

    const u = this.rnd.uniforms;
    gl.useProgram(this.rnd.prog);
    this.shared(u);
    // Point size is tied to the picture's height so a phone and a monitor read the same.
    const sA = this.scaleA();
    const imgH = ((sA * (this.data?.unitA.h ?? 1)) / 2) * this.heightCss;
    const px = p.size * this.dpr * Math.min(1.8, Math.max(0.4, imgH / 800));
    this.setU(u, "uPx", px);
    this.setI(u, "uColorMode", p.colorMode === "mono" ? 1 : p.colorMode === "duotone" ? 2 : 0);
    this.setU(u, "uDuoShadow", rgbUnit(p.duoShadow));
    this.setU(u, "uDuoLight", rgbUnit(p.duoLight));
    this.setU(u, "uGain", 1.12);
    gl.bindVertexArray(this.vao[this.cur]);
    gl.drawArrays(gl.POINTS, 0, this.n);
    gl.bindVertexArray(null);
  }

  /** `release` also gives the GPU context back to the browser (unmount); skip it to reuse the canvas. */
  dispose(release = false) {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    try {
      gl.deleteProgram(this.upd.prog);
      gl.deleteProgram(this.rnd.prog);
      this.dyn.forEach((b) => gl.deleteBuffer(b));
      Object.values(this.statics).forEach((b) => gl.deleteBuffer(b));
      this.vao.forEach((v) => gl.deleteVertexArray(v));
      gl.deleteTransformFeedback(this.tf);
      if (release) gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      /* the context may already be gone */
    }
    this.data = null;
  }
}

function clampW(v: number): number {
  return Math.max(-3, Math.min(3, v));
}

function clampV(v: number): number {
  return Math.max(-9, Math.min(9, v));
}
