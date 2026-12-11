/**
 * Gradient Studio: the WebGL2 renderer.
 *
 * One program, one full-screen triangle, no textures. Colours are prepared in OKLab
 * on the CPU so the fragment shader only blends. Software rasterisers get a smaller
 * drawing buffer; everything else runs at device pixel ratio, capped at 2.
 */

import { clamp, hexToOklab, hexToRgb, srgbToLinear } from "./color.ts";
import { MAX_POINTS, type GradientParams } from "./presets.ts";
import { FRAGMENT_SHADER, VERTEX_SHADER } from "./shader.ts";

export type GradientErrorCode = "no-webgl2" | "shader";

export class GradientError extends Error {
  code: GradientErrorCode;
  constructor(code: GradientErrorCode, message: string) {
    super(message);
    this.name = "GradientError";
    this.code = code;
  }
}

interface Prepared {
  count: number;
  pts: Float32Array;
  labs: Float32Array;
  warp: number;
  softness: number;
  grain: number;
  grainSize: number;
  vignette: number;
  bloom: number;
  glowX: number;
  glowY: number;
  glowR: number;
  glowG: number;
  glowB: number;
}

const MORPH_SECONDS = 0.9;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function clonePrepared(source: Prepared): Prepared {
  return {
    ...source,
    pts: new Float32Array(source.pts),
    labs: new Float32Array(source.labs),
  };
}

function lerpPrepared(out: Prepared, a: Prepared, b: Prepared, t: number): void {
  out.count = Math.round(lerp(a.count, b.count, t));
  for (let i = 0; i < out.pts.length; i++) out.pts[i] = lerp(a.pts[i], b.pts[i], t);
  for (let i = 0; i < out.labs.length; i++) out.labs[i] = lerp(a.labs[i], b.labs[i], t);
  out.warp = lerp(a.warp, b.warp, t);
  out.softness = lerp(a.softness, b.softness, t);
  out.grain = lerp(a.grain, b.grain, t);
  out.grainSize = lerp(a.grainSize, b.grainSize, t);
  out.vignette = lerp(a.vignette, b.vignette, t);
  out.bloom = lerp(a.bloom, b.bloom, t);
  out.glowX = lerp(a.glowX, b.glowX, t);
  out.glowY = lerp(a.glowY, b.glowY, t);
  out.glowR = lerp(a.glowR, b.glowR, t);
  out.glowG = lerp(a.glowG, b.glowG, t);
  out.glowB = lerp(a.glowB, b.glowB, t);
}

function prepare(params: GradientParams): Prepared {
  const pts = new Float32Array(MAX_POINTS * 4);
  const labs = new Float32Array(MAX_POINTS * 3);
  let brightest = 0;
  let brightestL = -Infinity;

  for (let i = 0; i < MAX_POINTS; i++) {
    const point = params.points[i] ?? params.points[0];
    pts[i * 4 + 0] = point.x;
    pts[i * 4 + 1] = point.y;
    const lab = hexToOklab(point.color) ?? { l: 0.5, a: 0, b: 0 };
    labs[i * 3 + 0] = lab.l;
    labs[i * 3 + 1] = lab.a;
    labs[i * 3 + 2] = lab.b;
    if (i < params.count && lab.l > brightestL) {
      brightestL = lab.l;
      brightest = i;
    }
  }

  const glowPoint = params.points[brightest] ?? params.points[0];
  const glowRgb = hexToRgb(glowPoint.color) ?? { r: 1, g: 1, b: 1 };

  return {
    count: clamp(Math.round(params.count), 1, MAX_POINTS),
    pts,
    labs,
    warp: params.warp,
    softness: params.softness,
    grain: params.grain,
    grainSize: params.grainSize,
    vignette: params.vignette,
    bloom: params.bloom,
    glowX: glowPoint.x,
    glowY: glowPoint.y,
    glowR: srgbToLinear(glowRgb.r),
    glowG: srgbToLinear(glowRgb.g),
    glowB: srgbToLinear(glowRgb.b),
  };
}

export class GradientEngine {
  readonly software: boolean;

  private canvasEl: HTMLCanvasElement;
  private glCtx: WebGL2RenderingContext;
  private program: WebGLProgram;
  private uniforms = new Map<string, WebGLUniformLocation>();
  private vao: WebGLVertexArrayObject | null;

  private params: GradientParams;
  private live: Prepared;
  private from: Prepared;
  private target: Prepared;

  private morphActive = false;
  private morphElapsed = 0;
  private phase = 0;
  private grainSeed = 0;
  private lastFrame = 0;
  private dirty = true;
  private captureStart: number | null = null;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, params: GradientParams) {
    this.canvasEl = canvas;
    this.params = params;

    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    if (!gl) {
      throw new GradientError(
        "no-webgl2",
        "WebGL 2 is not available in this browser or is switched off.",
      );
    }
    this.glCtx = gl;

    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : "";
    this.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);

    let vertex: WebGLShader | null = null;
    let fragment: WebGLShader | null = null;
    let program: WebGLProgram | null = null;
    try {
      vertex = this.compile(gl.VERTEX_SHADER, VERTEX_SHADER);
      fragment = this.compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      program = gl.createProgram();
      if (!program) throw new GradientError("shader", "Could not allocate a program.");
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new GradientError(
          "shader",
          (gl.getProgramInfoLog(program) ?? "The shader program did not link.").trim(),
        );
      }
    } catch (error) {
      if (program) gl.deleteProgram(program);
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      throw error;
    }
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    this.program = program;

    const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < uniformCount; i++) {
      const info = gl.getActiveUniform(program, i);
      if (!info) continue;
      const location = gl.getUniformLocation(program, info.name);
      if (location) this.uniforms.set(info.name.replace(/\[0\]$/, ""), location);
    }

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    this.live = prepare(params);
    this.from = clonePrepared(this.live);
    this.target = clonePrepared(this.live);
  }

  private compile(type: number, source: string): WebGLShader {
    const gl = this.glCtx;
    const shader = gl.createShader(type);
    if (!shader) throw new GradientError("shader", "Could not allocate a shader.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = (gl.getShaderInfoLog(shader) ?? "The shader did not compile.").trim();
      gl.deleteShader(shader);
      throw new GradientError("shader", log);
    }
    return shader;
  }

  /** Change the look immediately; cancels a running preset morph. */
  setParams(next: GradientParams): void {
    this.params = next;
    this.target = prepare(next);
    this.morphActive = false;
    this.live = clonePrepared(this.target);
    this.dirty = true;
  }

  /** Blend from the current look to a preset over 0.9s. */
  morphTo(next: GradientParams): void {
    this.params = next;
    this.from = clonePrepared(this.live);
    this.target = prepare(next);
    this.morphElapsed = 0;
    this.morphActive = true;
    this.dirty = true;
  }

  resize(cssWidth: number, cssHeight: number): void {
    const width = Math.max(1, cssWidth);
    const height = Math.max(1, cssHeight);
    const maxPixels = this.software ? 620_000 : 4_200_000;
    const dpr = this.software ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const fit = Math.sqrt(maxPixels / (width * height));
    const scale = Math.max(0.35, Math.min(dpr, fit));
    const pixelWidth = Math.max(2, Math.min(4096, Math.round(width * scale)));
    const pixelHeight = Math.max(2, Math.min(4096, Math.round(height * scale)));
    if (this.canvasEl.width !== pixelWidth || this.canvasEl.height !== pixelHeight) {
      this.canvasEl.width = pixelWidth;
      this.canvasEl.height = pixelHeight;
      this.dirty = true;
    }
  }

  /** Draw the current state once, synchronously. */
  renderNow(): void {
    this.applyUniforms(this.live);
    this.draw(this.canvasEl.width, this.canvasEl.height);
    this.dirty = false;
  }

  /** Six-second loop for the video export: phase 0 at start, 2π at the end. */
  beginLoopCapture(startMs: number): void {
    this.captureStart = startMs;
  }

  endLoopCapture(): void {
    this.captureStart = null;
    this.dirty = true;
  }

  /** Advance and draw. `visible` false keeps the clock honest but does no GPU work. */
  frame(nowMs: number, visible: boolean): void {
    if (this.disposed) return;
    const last = this.lastFrame || nowMs;
    const dt = clamp((nowMs - last) / 1000, 0, 1 / 20);
    this.lastFrame = nowMs;
    if (!visible && this.captureStart === null) return;

    if (this.captureStart !== null) {
      this.phase = ((nowMs - this.captureStart) / 6000) * Math.PI * 2;
      this.grainSeed = (Math.floor(nowMs / 41.667) % 512) / 512;
      this.stepMorph(dt);
      this.renderNow();
      return;
    }

    let needs = this.dirty;
    if (this.morphActive) {
      this.stepMorph(dt);
      needs = true;
    }
    if (this.params.animate) {
      const period = 40 - 30 * clamp(this.params.drift, 0, 1);
      this.phase += (dt * Math.PI * 2) / period;
      this.grainSeed = (Math.floor(nowMs / 41.667) % 512) / 512;
      needs = true;
    }
    if (!needs) return;
    this.applyUniforms(this.live);
    this.draw(this.canvasEl.width, this.canvasEl.height);
    this.dirty = false;
  }

  private stepMorph(dt: number): void {
    this.morphElapsed += dt;
    const t = Math.min(1, this.morphElapsed / MORPH_SECONDS);
    lerpPrepared(this.live, this.from, this.target, easeInOut(t));
    if (t >= 1) {
      this.morphActive = false;
      this.live = clonePrepared(this.target);
    }
  }

  private applyUniforms(p: Prepared): void {
    const gl = this.glCtx;
    gl.useProgram(this.program);
    const set = (name: string, apply: (location: WebGLUniformLocation) => void) => {
      const location = this.uniforms.get(name);
      if (location) apply(location);
    };

    set("uRes", (l) => gl.uniform2f(l, this.canvasEl.width, this.canvasEl.height));
    set("uAspect", (l) => gl.uniform1f(l, this.canvasEl.width / Math.max(1, this.canvasEl.height)));
    set("uTime", (l) => gl.uniform1f(l, this.phase));
    set("uCount", (l) => gl.uniform1i(l, p.count));
    set("uPoints", (l) => gl.uniform4fv(l, p.pts));
    set("uLab", (l) => gl.uniform3fv(l, p.labs));
    set("uWarp", (l) => gl.uniform1f(l, p.warp));
    set("uSoftness", (l) => gl.uniform1f(l, p.softness));
    set("uGrain", (l) => gl.uniform1f(l, p.grain));
    set("uGrainSize", (l) => gl.uniform1f(l, p.grainSize));
    set("uGrainSeed", (l) => gl.uniform1f(l, this.grainSeed));
    set("uVignette", (l) => gl.uniform1f(l, p.vignette));
    set("uBloom", (l) => gl.uniform1f(l, p.bloom));
    set("uGlowAt", (l) => gl.uniform2f(l, p.glowX, p.glowY));
    set("uGlowTint", (l) => gl.uniform3f(l, p.glowR, p.glowG, p.glowB));
  }

  private draw(width: number, height: number): void {
    const gl = this.glCtx;
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Render at an arbitrary size and return top-down RGBA pixels for a PNG. The live
   * canvas keeps its own size and contents.
   */
  snapshot(width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
    const gl = this.glCtx;
    const w = Math.max(2, Math.min(4096, Math.round(width)));
    const h = Math.max(2, Math.min(4096, Math.round(height)));

    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    if (!texture || !framebuffer) {
      if (texture) gl.deleteTexture(texture);
      if (framebuffer) gl.deleteFramebuffer(framebuffer);
      throw new Error("Could not allocate the export surface.");
    }

    try {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("The graphics card refused the export surface.");
      }

      gl.useProgram(this.program);
      this.applyUniforms(this.live);
      const resize = this.uniforms.get("uRes");
      const aspect = this.uniforms.get("uAspect");
      if (resize) gl.uniform2f(resize, w, h);
      if (aspect) gl.uniform1f(aspect, w / h);
      gl.bindVertexArray(this.vao);
      gl.viewport(0, 0, w, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const raw = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw);

      const out = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
      const row = w * 4;
      for (let y = 0; y < h; y++) {
        out.set(raw.subarray((h - 1 - y) * row, (h - y) * row), y * row);
      }
      this.dirty = true;
      return out;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(texture);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.glCtx;
    if (this.vao) gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
    this.uniforms.clear();
  }
}
