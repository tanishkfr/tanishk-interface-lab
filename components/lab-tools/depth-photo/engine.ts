/** WebGL2 renderer for the parallax shader: one program, an image texture, a depth texture. */
import {
  FRAGMENT_SHADER,
  UNIFORM_NAMES,
  VERTEX_SHADER,
  type UniformName,
  type UniformValue,
} from "./shader.ts";
import type { Rect } from "./depth.ts";

export type FrameUniforms = Partial<Record<UniformName, UniformValue>>;

export class DepthEngine {
  readonly gl: WebGL2RenderingContext;
  readonly software: boolean;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private imgTex: WebGLTexture | null = null;
  private depthTex: WebGLTexture | null = null;
  private backTex: WebGLTexture | null = null;
  private locs = new Map<string, WebGLUniformLocation | null>();
  private disposed = false;
  private lost = false;
  /** Copies the engine can re-upload after the context is restored. */
  private imgSource: HTMLCanvasElement | null = null;
  private backPlate: { rgba: Uint8Array; w: number; h: number } | null = null;
  private depthPair: { raw: Uint8Array; march: Uint8Array; w: number; h: number } | null = null;
  onContext?: (state: "lost" | "restored") => void;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true, // keeps the last frame readable for PNG export and capture tools
    });
    if (!gl) throw new Error("WebGL2 is not available.");
    this.gl = gl;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(name);
    canvas.addEventListener("webglcontextlost", this.handleLost);
    canvas.addEventListener("webglcontextrestored", this.handleRestored);
    this.build();
  }

  private handleLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    this.onContext?.("lost");
  };

  private handleRestored = () => {
    try {
      this.build();
      if (this.imgSource) this.setImage(this.imgSource);
      if (this.depthPair) {
        const d = this.depthPair;
        this.setDepth(d.raw, d.march, d.w, d.h);
      }
      if (this.backPlate) {
        const b = this.backPlate;
        this.setBack(b.rgba, b.w, b.h);
      }
      this.lost = false;
      this.onContext?.("restored");
    } catch {
      this.lost = true;
    }
  };

  private shader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(`Shader compile failed: ${log}`);
    }
    return s;
  }

  private build() {
    const gl = this.gl;
    const vs = this.shader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = this.shader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Shader link failed: ${gl.getProgramInfoLog(prog)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = prog;
    this.locs.clear();
    for (const n of UNIFORM_NAMES) this.locs.set(n, gl.getUniformLocation(prog, n));
    this.vao = gl.createVertexArray();
    gl.useProgram(prog);
    gl.uniform1i(this.locs.get("uImg") ?? null, 0);
    gl.uniform1i(this.locs.get("uDepth") ?? null, 1);
    gl.uniform1i(this.locs.get("uBack") ?? null, 2);

    this.imgTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.depthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.backTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.backTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // until a plate is supplied, a 1x1 mid-grey: the shader only blends it in where edges stretch
    this.backPlate = null;
  }

  get isLost() {
    return this.lost;
  }

  resize(w: number, h: number) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (!this.lost) this.gl.viewport(0, 0, w, h);
  }

  /** Uploads the picture (the canvas is kept so the texture can be rebuilt after a context loss). */
  setImage(source: HTMLCanvasElement) {
    this.imgSource = source;
    if (this.lost) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** Uploads both depth maps whole: R = raw, G = march. */
  setDepth(raw: Uint8Array, march: Uint8Array, w: number, h: number) {
    this.depthPair = { raw, march, w, h };
    if (this.lost) return;
    const gl = this.gl;
    const rg = new Uint8Array(w * h * 2);
    for (let i = 0, j = 0; i < raw.length; i++, j += 2) {
      rg[j] = raw[i];
      rg[j + 1] = march[i];
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, w, h, 0, gl.RG, gl.UNSIGNED_BYTE, rg);
  }

  /** Uploads the background plate (RGBA bytes at the depth grid's size). */
  setBack(rgba: Uint8Array, w: number, h: number) {
    this.backPlate = { rgba, w, h };
    if (this.lost) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.backTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  }

  /** Uploads only a rectangle of the background plate. */
  updateBackRect(rect: Rect) {
    const b = this.backPlate;
    if (!b || this.lost) return;
    const gl = this.gl;
    const rw = rect.x1 - rect.x0;
    const rh = rect.y1 - rect.y0;
    if (rw <= 0 || rh <= 0) return;
    const out = new Uint8Array(rw * rh * 4);
    for (let y = 0; y < rh; y++) {
      const s = ((rect.y0 + y) * b.w + rect.x0) * 4;
      out.set(b.rgba.subarray(s, s + rw * 4), y * rw * 4);
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.backTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, rect.x0, rect.y0, rw, rh, gl.RGBA, gl.UNSIGNED_BYTE, out);
  }

  /** Uploads only a rectangle of the depth maps (a brush stroke). */
  updateDepthRect(rect: Rect) {
    const d = this.depthPair;
    if (!d || this.lost) return;
    const gl = this.gl;
    const rw = rect.x1 - rect.x0;
    const rh = rect.y1 - rect.y0;
    if (rw <= 0 || rh <= 0) return;
    const rg = new Uint8Array(rw * rh * 2);
    let j = 0;
    for (let y = rect.y0; y < rect.y1; y++) {
      for (let x = rect.x0; x < rect.x1; x++) {
        const i = y * d.w + x;
        rg[j++] = d.raw[i];
        rg[j++] = d.march[i];
      }
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, rect.x0, rect.y0, rw, rh, gl.RG, gl.UNSIGNED_BYTE, rg);
  }

  render(values: FrameUniforms) {
    if (this.disposed || this.lost || !this.program) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.backTex);
    for (const name of Object.keys(values) as UniformName[]) {
      const loc = this.locs.get(name);
      const v = values[name];
      if (!loc || v === undefined) continue;
      if (typeof v === "number") gl.uniform1f(loc, v);
      else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(loc, v[0], v[1], v[2]);
      else if (v.length === 4) gl.uniform4f(loc, v[0], v[1], v[2], v[3]);
    }
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener("webglcontextlost", this.handleLost);
    this.canvas.removeEventListener("webglcontextrestored", this.handleRestored);
    const gl = this.gl;
    try {
      gl.deleteTexture(this.imgTex);
      gl.deleteTexture(this.depthTex);
      gl.deleteTexture(this.backTex);
      gl.deleteVertexArray(this.vao);
      gl.deleteProgram(this.program);
    } catch {
      // The context may already be gone.
    }
  }
}
