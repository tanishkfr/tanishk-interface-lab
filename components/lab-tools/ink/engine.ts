/**
 * Ink: the WebGL2 fluid engine. Stable fluids on half-float (or float) textures:
 * vorticity confinement, pressure projection by Jacobi iteration, semi-Lagrangian
 * advection for velocity and a MacCormack step for dye. Written for this project.
 */
import {
  ADVECT,
  BLOOM_DOWN,
  BLOOM_PREFILTER,
  BLOOM_UP,
  COPY,
  CURL,
  DISPLAY,
  DIVERGENCE,
  GRADIENT,
  JACOBI,
  MACCORMACK,
  SCALE,
  SPLAT,
  VERT,
  VORTICITY,
  frag,
} from "./shaders";
import {
  BG_DARK,
  BG_PAPER,
  PHASE_PER_DIST,
  PHASE_PER_SEC,
  bezier,
  displayConfig,
  dyeColor,
  easeInOut,
  hexToRgb,
  idlePath,
  isSoftwareRenderer,
  openingGhosts,
  sweepPath,
  pickTextureMode,
  simGrid,
  softwareDefaults,
  type GhostSpec,
  type InkParams,
  type TextureMode,
} from "./presets";

export type EngineErrorCode = "no-webgl2" | "no-float" | "shader";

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
  resets: number;
  simW: number;
  simH: number;
  dyeW: number;
  dyeH: number;
  textureMode: TextureMode;
  renderer: string;
  software: boolean;
}

interface Format {
  internal: number;
  format: number;
  type: number;
}
interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
  tx: number;
  ty: number;
}
class Pair {
  read: Target;
  write: Target;
  constructor(a: Target, b: Target) {
    this.read = a;
    this.write = b;
  }
  swap() {
    const t = this.read;
    this.read = this.write;
    this.write = t;
  }
}

class Prog {
  program: WebGLProgram;
  private u = new Map<string, WebGLUniformLocation>();
  private gl: WebGL2RenderingContext;
  constructor(gl: WebGL2RenderingContext, fs: string) {
    this.gl = gl;
    const make = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) ?? "";
        gl.deleteShader(s);
        throw new EngineError("shader", `Shader failed to compile: ${log.slice(0, 300)}`);
      }
      return s;
    };
    const vs = make(gl.VERTEX_SHADER, VERT);
    const fsh = make(gl.FRAGMENT_SHADER, fs);
    const p = gl.createProgram()!;
    gl.attachShader(p, vs);
    gl.attachShader(p, fsh);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fsh);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p) ?? "";
      gl.deleteProgram(p);
      throw new EngineError("shader", `Program failed to link: ${log.slice(0, 300)}`);
    }
    this.program = p;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      if (!info) continue;
      const loc = gl.getUniformLocation(p, info.name);
      if (loc) this.u.set(info.name.replace(/\[0\]$/, ""), loc);
    }
  }
  use() {
    this.gl.useProgram(this.program);
    return this;
  }
  f(n: string, x: number) {
    const l = this.u.get(n);
    if (l) this.gl.uniform1f(l, x);
  }
  i(n: string, x: number) {
    const l = this.u.get(n);
    if (l) this.gl.uniform1i(l, x);
  }
  v2(n: string, x: number, y: number) {
    const l = this.u.get(n);
    if (l) this.gl.uniform2f(l, x, y);
  }
  v3(n: string, x: number, y: number, z: number) {
    const l = this.u.get(n);
    if (l) this.gl.uniform3f(l, x, y, z);
  }
  v4a(n: string, a: Float32Array) {
    const l = this.u.get(n);
    if (l) this.gl.uniform4fv(l, a);
  }
  dispose() {
    this.gl.deleteProgram(this.program);
  }
}

interface Splat {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  vs: number;
  c: [number, number, number];
  amt: number;
}
interface PointerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  down: boolean;
}
interface Ghost extends GhostSpec {
  id: string;
  t: number;
}

const MAX_VEL = 9;
const MAX_DYE = 8;
const MAX_POINTER_SPEED = 7;
const OVERLAP = 3.4;
const SPLAT_BATCH = 16;
const IDLE_BEFORE_AMBIENT = 1.8;

export class FluidEngine {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  params: InkParams;
  readonly stats: EngineStats;

  private reduced: boolean;
  private mode: TextureMode;
  private linear: boolean;
  private rgba: Format;
  private scalar: Format;
  private canBloom: boolean;
  private software: boolean;

  private progs: Record<string, Prog> = {};
  private vao: WebGLVertexArrayObject | null;

  private vel!: Pair;
  private pressure!: Pair;
  private div!: Target;
  private curl!: Target;
  private dye!: Pair;
  private dyeTmp!: Target;
  private bloom: Target[] = [];
  private builtAspect = 0;
  private builtSim = 0;
  private builtDye = 0;

  private aspect = 1;
  private queue: Splat[] = [];
  private pointers = new Map<string, PointerState>();
  private ghosts: Ghost[] = [];
  private idleClock = 0;
  private sweepIn = 0.6;
  private sweepCount = 0;
  private lastInput = -10;
  private time = 0;
  private lastFrame = 0;
  private burstPhase = 0.1;
  private phaseClock = 0.05;
  private monoMix = 0;
  private frameCount = 0;
  private healthOk = true;
  private healthPending = false;
  private pbo: (WebGLBuffer | null)[] = [null, null];
  private rng = 0x9e3779b9;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    params: InkParams,
    opts: { reducedMotion?: boolean; lowerForSoftware?: boolean } = {},
  ) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new EngineError("no-webgl2", "WebGL2 is not available.");
    this.canvas = canvas;
    this.gl = gl;
    this.reduced = !!opts.reducedMotion;

    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "unknown";
    this.software = isSoftwareRenderer(renderer);
    this.params = this.software && opts.lowerForSoftware ? softwareDefaults(params) : params;

    gl.getExtension("EXT_color_buffer_float");
    gl.getExtension("EXT_color_buffer_half_float");
    const floatLinear = !!gl.getExtension("OES_texture_float_linear");
    const floatBlend = !!gl.getExtension("EXT_float_blend");

    const formats = (m: TextureMode): { rgba: Format; r: Format } =>
      m === "half"
        ? {
            rgba: { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT },
            r: { internal: gl.R16F, format: gl.RED, type: gl.HALF_FLOAT },
          }
        : {
            rgba: { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT },
            r: { internal: gl.R32F, format: gl.RED, type: gl.FLOAT },
          };
    const mode = pickTextureMode((m) => this.renderable(formats(m).rgba));
    if (!mode) {
      throw new EngineError("no-float", "Floating-point render targets are not supported.");
    }
    this.mode = mode;
    const f = formats(mode);
    this.rgba = f.rgba;
    this.scalar = this.renderable(f.r) ? f.r : f.rgba;
    this.linear = mode === "half" ? true : floatLinear;
    this.canBloom = this.linear && (mode === "half" || floatBlend);

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const manual = this.linear ? [] : ["MANUAL_FILTER"];
    const mk = (body: string, defs: string[] = []) => new Prog(gl, frag(body, [...manual, ...defs]));
    try {
      this.progs = {
        splatV: mk(SPLAT, ["VELOCITY"]),
        splatD: mk(SPLAT),
        curl: mk(CURL),
        vort: mk(VORTICITY),
        div: mk(DIVERGENCE),
        jacobi: mk(JACOBI),
        grad: mk(GRADIENT),
        scale: mk(SCALE),
        copy: mk(COPY),
        advectV: mk(ADVECT, ["VELOCITY"]),
        advectD: mk(ADVECT),
        mac: mk(MACCORMACK),
        bloomPre: mk(BLOOM_PREFILTER),
        bloomDown: mk(BLOOM_DOWN),
        bloomUp: mk(BLOOM_UP),
        display: mk(DISPLAY),
      };
    } catch (e) {
      this.dispose();
      throw e;
    }

    this.stats = {
      fps: 0,
      resets: 0,
      simW: 0,
      simH: 0,
      dyeW: 0,
      dyeH: 0,
      textureMode: mode,
      renderer,
      software: this.software,
    };
    this.monoMix = this.params.mode === "ink" ? 1 : 0;
    this.aspect = Math.max(1, canvas.width) / Math.max(1, canvas.height);
    this.ensureTargets(true);
    this.reseed();
  }

  /* ───────── setup ───────── */

  private renderable(fmt: Format): boolean {
    const gl = this.gl;
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internal, 4, 4, 0, fmt.format, fmt.type, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok =
      gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
    while (gl.getError() !== gl.NO_ERROR) {
      /* drain */
    }
    return ok;
  }

  private makeTarget(w: number, h: number, fmt: Format): Target {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const filter = this.linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internal, w, h, 0, fmt.format, fmt.type, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h, tx: 1 / w, ty: 1 / h };
  }

  private freeTarget(t: Target | undefined) {
    if (!t) return;
    this.gl.deleteFramebuffer(t.fbo);
    this.gl.deleteTexture(t.tex);
  }

  private makePair(w: number, h: number, fmt: Format) {
    return new Pair(this.makeTarget(w, h, fmt), this.makeTarget(w, h, fmt));
  }

  private bind(unit: number, t: Target) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
  }

  private blit(t: Target | null) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** (Re)build grids when resolution or aspect changed, carrying the picture across. */
  private ensureTargets(force = false) {
    const p = this.params;
    const aspect = this.aspect;
    const aspectMoved = !this.builtAspect || Math.abs(aspect / this.builtAspect - 1) > 0.03;
    const simChanged = force || p.simRes !== this.builtSim || aspectMoved;
    const dyeChanged = force || p.dyeRes !== this.builtDye || aspectMoved;
    if (!simChanged && !dyeChanged) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    const sg = simGrid(p.simRes, aspect);
    const dg = simGrid(p.dyeRes, aspect);

    if (simChanged) {
      const old = { vel: this.vel, pressure: this.pressure, div: this.div, curl: this.curl };
      this.vel = this.makePair(sg.w, sg.h, this.rgba);
      this.pressure = this.makePair(sg.w, sg.h, this.scalar);
      this.div = this.makeTarget(sg.w, sg.h, this.scalar);
      this.curl = this.makeTarget(sg.w, sg.h, this.scalar);
      if (old.vel) {
        this.copyInto(old.vel.read, this.vel.read);
        this.freeTarget(old.vel.read);
        this.freeTarget(old.vel.write);
        this.freeTarget(old.pressure.read);
        this.freeTarget(old.pressure.write);
        this.freeTarget(old.div);
        this.freeTarget(old.curl);
      }
      this.builtSim = p.simRes;
    }
    if (dyeChanged) {
      const old = { dye: this.dye, tmp: this.dyeTmp };
      this.dye = this.makePair(dg.w, dg.h, this.rgba);
      this.dyeTmp = this.makeTarget(dg.w, dg.h, this.rgba);
      if (old.dye) {
        this.copyInto(old.dye.read, this.dye.read);
        this.freeTarget(old.dye.read);
        this.freeTarget(old.dye.write);
        this.freeTarget(old.tmp);
      }
      this.builtDye = p.dyeRes;
    }
    // Bloom pyramid: shorter side 256 (128 on software GL), halving to about 16.
    for (const t of this.bloom) this.freeTarget(t);
    this.bloom = [];
    if (this.canBloom) {
      const base = simGrid(this.software ? 128 : 256, aspect);
      let w = base.w;
      let h = base.h;
      for (let i = 0; i < 5 && Math.min(w, h) >= 8; i++) {
        this.bloom.push(this.makeTarget(w, h, this.rgba));
        w = Math.max(1, w >> 1);
        h = Math.max(1, h >> 1);
      }
    }
    this.builtAspect = aspect;
    this.stats.simW = this.vel.read.w;
    this.stats.simH = this.vel.read.h;
    this.stats.dyeW = this.dye.read.w;
    this.stats.dyeH = this.dye.read.h;
  }

  private copyInto(src: Target, dst: Target) {
    const gl = this.gl;
    const pr = this.progs.copy.use();
    pr.v2("uTexel", dst.tx, dst.ty);
    pr.i("uTexture", 0);
    this.bind(0, src);
    this.blit(dst);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /* ───────── public controls ───────── */

  setParams(next: InkParams) {
    const prev = this.params;
    this.params = next;
    if (next.simRes !== prev.simRes || next.dyeRes !== prev.dyeRes) this.ensureTargets();
  }

  resize(width: number, height: number) {
    const w = Math.max(2, Math.floor(width));
    const h = Math.max(2, Math.floor(height));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.aspect = w / h;
    this.ensureTargets();
  }

  clear() {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 1);
    for (const t of [
      this.vel.read,
      this.vel.write,
      this.dye.read,
      this.dye.write,
      this.pressure.read,
      this.pressure.write,
    ]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.viewport(0, 0, t.w, t.h);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    this.queue.length = 0;
  }

  /** Replays the opening gesture, optionally after a pause (used when the preset changes). */
  reseed(delay = 0) {
    this.ghosts = openingGhosts().map((g, i) => ({ ...g, id: `ghost${i}`, t: -(g.delay + delay) }));
    for (const g of this.ghosts) this.pointers.delete(g.id);
    this.lastInput = this.time;
  }

  private rand() {
    // xorshift32: deterministic so captures are reproducible
    let x = this.rng;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x >>> 0;
    return this.rng / 4294967296;
  }

  /* ───────── input ───────── */

  pointerDown(id: string, x: number, y: number) {
    this.lastInput = this.time;
    const s = this.pointers.get(id);
    if (s) {
      s.down = true;
      s.x = x;
      s.y = y;
    } else {
      this.pointers.set(id, { x, y, vx: 0, vy: 0, phase: this.phaseClock, down: true });
    }
    this.burst(x, y, 1);
  }

  pointerMove(id: string, x: number, y: number, dt: number) {
    this.lastInput = this.time;
    this.inject(id, x, y, dt, 1);
  }

  pointerUp(id: string) {
    const s = this.pointers.get(id);
    if (s) s.down = false;
  }

  pointerLeave(id: string) {
    this.pointers.delete(id);
  }

  /** Moves a pointer and lays dye and momentum along the segment it just travelled. */
  private inject(id: string, x: number, y: number, dt: number, scale: number) {
    let s = this.pointers.get(id);
    if (!s) {
      s = { x, y, vx: 0, vy: 0, phase: this.phaseClock, down: false };
      this.pointers.set(id, s);
      return;
    }
    const ox = s.x;
    const oy = s.y;
    const dx = (x - ox) * this.aspect;
    const dy = y - oy;
    const dist = Math.hypot(dx, dy);
    s.x = x;
    s.y = y;
    if (dist < 1e-5) {
      s.vx *= 0.6;
      s.vy *= 0.6;
      return;
    }
    const step = Math.max(dt, 1 / 240);
    let tvx = dx / step;
    let tvy = dy / step;
    const m = Math.hypot(tvx, tvy);
    if (m > MAX_POINTER_SPEED) {
      tvx *= MAX_POINTER_SPEED / m;
      tvy *= MAX_POINTER_SPEED / m;
    }
    s.vx += (tvx - s.vx) * 0.55;
    s.vy += (tvy - s.vy) * 0.55;
    const R = this.params.splatRadius;
    const spacing = R * 0.5;
    const n = Math.min(24, Math.max(1, Math.ceil(dist / spacing)));
    const amt = Math.min(1.4, ((dist / n) / spacing / OVERLAP) * scale);
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      this.push({
        x: ox + (x - ox) * t,
        y: oy + (y - oy) * t,
        r: R,
        vx: s.vx,
        vy: s.vy,
        vs: 0.5,
        c: dyeColor(this.params, s.phase + t * dist * PHASE_PER_DIST),
        amt,
      });
    }
    s.phase += dist * PHASE_PER_DIST + step * PHASE_PER_SEC;
  }

  burst(x: number, y: number, scale = 1) {
    const R = this.params.splatRadius;
    const n = 12;
    const base = (this.burstPhase += 0.17);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.rand() * 0.3;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      this.push({
        x: x + (cx * R * 0.8) / this.aspect,
        y: y + cy * R * 0.8,
        r: R * 0.9,
        vx: cx * 2.2 * scale,
        vy: cy * 2.2 * scale,
        vs: 0.8,
        c: dyeColor(this.params, base + (i / n) * 0.5),
        amt: 0.32 * scale,
      });
    }
    this.push({
      x,
      y,
      r: R * 1.1,
      vx: 0,
      vy: 0,
      vs: 0.3,
      c: dyeColor(this.params, base + 0.25),
      amt: 0.5 * scale,
    });
  }

  private push(s: Splat) {
    if (this.queue.length > 160) this.queue.shift();
    this.queue.push(s);
  }

  /* ───────── frame ───────── */

  /** Advance with real time. `active` false keeps the clock honest but does no work. */
  frame(nowMs: number, active: boolean) {
    if (this.disposed) return;
    const raw = this.lastFrame ? (nowMs - this.lastFrame) / 1000 : 1 / 60;
    this.lastFrame = nowMs;
    if (!active) return;
    if (raw > 0) {
      const inst = Math.min(240, 1 / raw);
      this.stats.fps = this.stats.fps ? this.stats.fps + (inst - this.stats.fps) * 0.08 : inst;
    }
    this.step(Math.min(Math.max(raw, 0), 1 / 30), true);
  }

  /** Run the simulation ahead without drawing, for a calm first frame under reduced motion. */
  fastForward(seconds: number) {
    const dt = 1 / 30;
    for (let t = 0; t < seconds; t += dt) this.step(dt, false);
    this.render();
  }

  private step(dt: number, draw: boolean) {
    const p = this.params;
    this.time += dt;
    this.phaseClock += dt * PHASE_PER_SEC;
    const target = p.mode === "ink" ? 1 : 0;
    this.monoMix += (target - this.monoMix) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.monoMix - target) < 0.004) this.monoMix = target;

    if (!p.paused) this.drive(dt);
    this.flushSplats();
    if (!p.paused) {
      this.simulate(dt);
      this.frameCount++;
      if (this.frameCount % 150 === 0) this.healthStart();
      else if (this.frameCount % 150 === 12) this.healthFinish();
    }
    if (draw) this.render();
  }

  /** Invisible hands: the opening gesture, then a slow wanderer once the pointer is idle. */
  private drive(dt: number) {
    const p = this.params;
    for (const g of this.ghosts) {
      g.t += dt;
      if (g.t < 0) continue;
      const u = g.t / g.duration;
      if (u >= 1) {
        this.pointers.delete(g.id);
        continue;
      }
      const [x, y] = bezier(g.path, easeInOut(u));
      if (!this.pointers.has(g.id)) {
        this.pointers.set(g.id, { x, y, vx: 0, vy: 0, phase: g.phase, down: false });
      } else {
        this.inject(g.id, x, y, dt, 0.95);
      }
    }
    this.ghosts = this.ghosts.filter((g) => g.t / g.duration < 1);

    const idle = p.ambient && !this.reduced && this.time - this.lastInput > IDLE_BEFORE_AMBIENT;
    if (idle) {
      // Every few seconds an invisible hand draws a fresh stroke; in between, a slow wanderer.
      this.sweepIn -= dt;
      if (this.sweepIn <= 0 && this.ghosts.length < 2) {
        const s = sweepPath(() => this.rand());
        this.ghosts.push({
          id: `sweep${this.sweepCount++}`,
          delay: 0,
          duration: s.duration,
          path: s.path,
          phase: this.phaseClock + this.rand(),
          t: 0,
        });
        this.sweepIn = 1.2 + this.rand() * 1.2;
      }
    }
    if (idle && this.ghosts.length === 0) {
      this.idleClock += dt;
      const [x, y] = idlePath(this.idleClock * 1.5);
      this.inject("idle", x, y, dt, 0.8);
    } else {
      this.pointers.delete("idle");
    }

    // A held pointer keeps pouring.
    for (const s of this.pointers.values()) {
      if (!s.down) continue;
      s.phase += dt * 0.09;
      this.push({
        x: s.x,
        y: s.y,
        r: p.splatRadius * 0.85,
        vx: (this.rand() - 0.5) * 0.9 + s.vx * 0.3,
        vy: (this.rand() - 0.5) * 0.9 + s.vy * 0.3,
        vs: 0.25,
        c: dyeColor(p, s.phase),
        amt: 2.4 * dt,
      });
    }
  }

  private flushSplats() {
    if (!this.queue.length) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    const gain = this.params.mode === "ink" ? 0.38 : 0.62;
    const a = new Float32Array(SPLAT_BATCH * 4);
    const b = new Float32Array(SPLAT_BATCH * 4);
    for (let i = 0; i < this.queue.length; i += SPLAT_BATCH) {
      const chunk = this.queue.slice(i, i + SPLAT_BATCH);
      // velocity
      chunk.forEach((s, k) => {
        a.set([s.x, s.y, s.r, s.vs], k * 4);
        b.set([s.vx, s.vy, 0, 0], k * 4);
      });
      let pr = this.progs.splatV.use();
      pr.v2("uTexel", this.vel.read.tx, this.vel.read.ty);
      pr.f("uAspect", this.aspect);
      pr.i("uCount", chunk.length);
      pr.v4a("uA", a);
      pr.v4a("uB", b);
      pr.i("uTarget", 0);
      this.bind(0, this.vel.read);
      this.blit(this.vel.write);
      this.vel.swap();
      // dye
      chunk.forEach((s, k) => {
        a.set([s.x, s.y, s.r, s.amt * gain], k * 4);
        b.set([s.c[0], s.c[1], s.c[2], 0], k * 4);
      });
      pr = this.progs.splatD.use();
      pr.v2("uTexel", this.dye.read.tx, this.dye.read.ty);
      pr.f("uAspect", this.aspect);
      pr.f("uMax", MAX_DYE);
      pr.i("uCount", chunk.length);
      pr.v4a("uA", a);
      pr.v4a("uB", b);
      pr.i("uTarget", 0);
      this.bind(0, this.dye.read);
      this.blit(this.dye.write);
      this.dye.swap();
    }
    this.queue.length = 0;
  }

  private simulate(dt: number) {
    const p = this.params;
    const v = this.vel;
    const tx = v.read.tx;
    const ty = v.read.ty;
    const invWorld: [number, number] = [1 / this.aspect, 1];
    const gl = this.gl;
    gl.bindVertexArray(this.vao);

    let pr = this.progs.curl.use();
    pr.v2("uTexel", tx, ty);
    pr.i("uVelocity", 0);
    this.bind(0, v.read);
    this.blit(this.curl);

    pr = this.progs.vort.use();
    pr.v2("uTexel", tx, ty);
    pr.i("uVelocity", 0);
    pr.i("uCurl", 1);
    pr.f("uStrength", p.vorticity * (v.read.h / 256));
    pr.f("uDt", dt);
    pr.f("uMaxV", MAX_VEL);
    this.bind(0, v.read);
    this.bind(1, this.curl);
    this.blit(v.write);
    v.swap();

    pr = this.progs.div.use();
    pr.v2("uTexel", tx, ty);
    pr.i("uVelocity", 0);
    this.bind(0, v.read);
    this.blit(this.div);

    pr = this.progs.scale.use();
    pr.v2("uTexel", tx, ty);
    pr.i("uTexture", 0);
    pr.f("uValue", 0.8);
    this.bind(0, this.pressure.read);
    this.blit(this.pressure.write);
    this.pressure.swap();

    pr = this.progs.jacobi.use();
    pr.v2("uTexel", tx, ty);
    pr.i("uPressure", 0);
    pr.i("uDivergence", 1);
    this.bind(1, this.div);
    for (let i = 0; i < p.iterations; i++) {
      this.bind(0, this.pressure.read);
      this.blit(this.pressure.write);
      this.pressure.swap();
    }

    pr = this.progs.grad.use();
    pr.v2("uTexel", tx, ty);
    pr.i("uPressure", 0);
    pr.i("uVelocity", 1);
    this.bind(0, this.pressure.read);
    this.bind(1, v.read);
    this.blit(v.write);
    v.swap();

    pr = this.progs.advectV.use();
    pr.v2("uTexel", tx, ty);
    pr.i("uVelocity", 0);
    pr.i("uSource", 0);
    pr.v2("uVelTexel", tx, ty);
    pr.v2("uSrcTexel", tx, ty);
    pr.v2("uInvWorld", invWorld[0], invWorld[1]);
    pr.f("uDt", dt);
    pr.f("uDecay", Math.exp(-p.viscosity * dt));
    pr.f("uMax", MAX_VEL);
    this.bind(0, v.read);
    this.blit(v.write);
    v.swap();

    // Dye: forward step, then MacCormack correction. While the colour mode flips between
    // glow and paper, the old picture is washed out quickly.
    const flipping = Math.abs(this.monoMix - (p.mode === "ink" ? 1 : 0)) > 0.02;
    const decay = Math.exp(-(p.dyeFade + (flipping ? 7 : 0)) * dt);
    const dyeT = this.dye.read;
    pr = this.progs.advectD.use();
    pr.v2("uTexel", dyeT.tx, dyeT.ty);
    pr.i("uVelocity", 0);
    pr.i("uSource", 1);
    pr.v2("uVelTexel", tx, ty);
    pr.v2("uSrcTexel", dyeT.tx, dyeT.ty);
    pr.v2("uInvWorld", invWorld[0], invWorld[1]);
    pr.f("uDt", dt);
    pr.f("uDecay", 1);
    pr.f("uMax", MAX_DYE);
    this.bind(0, v.read);
    this.bind(1, this.dye.read);
    this.blit(this.dyeTmp);

    pr = this.progs.mac.use();
    pr.v2("uTexel", dyeT.tx, dyeT.ty);
    pr.i("uVelocity", 0);
    pr.i("uSource", 1);
    pr.i("uForward", 2);
    pr.v2("uVelTexel", tx, ty);
    pr.v2("uInvWorld", invWorld[0], invWorld[1]);
    pr.f("uDt", dt);
    pr.f("uDecay", decay);
    pr.f("uMax", MAX_DYE);
    this.bind(0, v.read);
    this.bind(1, this.dye.read);
    this.bind(2, this.dyeTmp);
    this.blit(this.dye.write);
    this.dye.swap();
  }

  render() {
    const gl = this.gl;
    const p = this.params;
    gl.bindVertexArray(this.vao);
    const cfg = displayConfig(p);
    const glow = this.canBloom && this.bloom.length > 1 ? cfg.glow * (1 - this.monoMix) : 0;
    if (glow > 0.001) this.bloomPass();

    const dye = this.dye.read;
    const bg = hexToRgb(BG_DARK);
    const paper = hexToRgb(BG_PAPER);
    const pr = this.progs.display.use();
    pr.v2("uTexel", dye.tx, dye.ty);
    pr.i("uDye", 0);
    pr.i("uBloom", 1);
    pr.f("uAspect", this.aspect);
    pr.f("uTime", this.time);
    pr.f("uMono", this.monoMix);
    pr.f("uBloomAmt", glow * 0.6);
    pr.f("uShade", 0.7);
    pr.v3("uBg", bg[0], bg[1], bg[2]);
    pr.v3("uPaper", paper[0], paper[1], paper[2]);
    this.bind(0, dye);
    this.bind(1, this.bloom[0] ?? dye);
    this.blit(null);
  }

  private bloomPass() {
    const gl = this.gl;
    const lv = this.bloom;
    const dye = this.dye.read;
    let pr = this.progs.bloomPre.use();
    pr.v2("uTexel", lv[0].tx, lv[0].ty);
    pr.i("uDye", 0);
    pr.f("uExposure", 1.15);
    pr.f("uThreshold", 0.28);
    this.bind(0, dye);
    this.blit(lv[0]);

    pr = this.progs.bloomDown.use();
    pr.i("uTexture", 0);
    for (let i = 1; i < lv.length; i++) {
      pr.v2("uTexel", lv[i - 1].tx, lv[i - 1].ty);
      this.bind(0, lv[i - 1]);
      this.blit(lv[i]);
    }

    pr = this.progs.bloomUp.use();
    pr.i("uTexture", 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = lv.length - 1; i > 0; i--) {
      // the shader reads in source texels; the vertex stage only needs a valid uTexel
      pr.v2("uTexel", lv[i].tx, lv[i].ty);
      this.bind(0, lv[i]);
      this.blit(lv[i - 1]);
    }
    gl.disable(gl.BLEND);
  }

  /**
   * Divergence watchdog. Two small readbacks go into pixel-pack buffers and are collected a few
   * frames later, so the GPU is never stalled. A non-finite value means the solver diverged:
   * clear it and replay the opening.
   */
  private healthStart() {
    if (!this.healthOk) return;
    const gl = this.gl;
    if (!this.pbo[0]) {
      for (let i = 0; i < 2; i++) {
        const b = gl.createBuffer()!;
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, 4 * 4 * 4 * 4, gl.STREAM_READ);
        this.pbo[i] = b;
      }
    }
    [this.vel.read, this.dye.read].forEach((t, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      const x = Math.floor(this.rand() * Math.max(1, t.w - 4));
      const y = Math.floor(this.rand() * Math.max(1, t.h - 4));
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo[i]);
      gl.readPixels(x, y, 4, 4, gl.RGBA, gl.FLOAT, 0);
    });
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (gl.getError() !== gl.NO_ERROR) this.healthOk = false;
    else this.healthPending = true;
  }

  private healthFinish() {
    if (!this.healthPending) return;
    this.healthPending = false;
    const gl = this.gl;
    const buf = new Float32Array(4 * 4 * 4);
    let ok = true;
    for (const b of this.pbo) {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, buf);
      for (let i = 0; i < buf.length; i++) {
        if (!Number.isFinite(buf[i]) || Math.abs(buf[i]) > 1e4) ok = false;
      }
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    if (!ok) {
      this.stats.resets++;
      this.clear();
      this.reseed();
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    for (const p of Object.values(this.progs)) p.dispose();
    for (const t of [
      this.vel?.read,
      this.vel?.write,
      this.pressure?.read,
      this.pressure?.write,
      this.div,
      this.curl,
      this.dye?.read,
      this.dye?.write,
      this.dyeTmp,
      ...this.bloom,
    ]) {
      this.freeTarget(t);
    }
    for (const b of this.pbo) if (b) gl.deleteBuffer(b);
    if (this.vao) gl.deleteVertexArray(this.vao);
  }
}
