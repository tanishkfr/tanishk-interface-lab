/** Thin WebGL2 wrapper for the glass shader: one program, one texture, one triangle. */
import {
  FRAGMENT_SHADER,
  UNIFORM_NAMES,
  VERTEX_SHADER,
  type UniformValue,
} from "./shader";

export interface CompileResult {
  ok: boolean;
  log: string;
}

/**
 * Compiles a fragment shader source against the page's vertex shader and links it.
 * Used by the renderer itself and to prove the exported snippet stands on its own.
 */
export function compileCheck(
  gl: WebGL2RenderingContext,
  fragmentSource: string,
): CompileResult {
  const vs = gl.createShader(gl.VERTEX_SHADER)!;
  const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
  gl.shaderSource(vs, VERTEX_SHADER);
  gl.compileShader(vs);
  gl.shaderSource(fs, fragmentSource);
  gl.compileShader(fs);
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  const ok =
    !!gl.getShaderParameter(vs, gl.COMPILE_STATUS) &&
    !!gl.getShaderParameter(fs, gl.COMPILE_STATUS) &&
    !!gl.getProgramParameter(prog, gl.LINK_STATUS);
  const log = [
    gl.getShaderInfoLog(vs),
    gl.getShaderInfoLog(fs),
    gl.getProgramInfoLog(prog),
  ]
    .filter(Boolean)
    .join("\n");
  gl.deleteProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return { ok, log };
}

export class GlassRenderer {
  readonly gl: WebGL2RenderingContext;
  readonly software: boolean;
  private program: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private texture: WebGLTexture;
  private locations = new Map<string, WebGLUniformLocation | null>();
  private texW = 0;
  private texH = 0;
  private mipsStale = true;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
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
    for (const n of UNIFORM_NAMES) this.locations.set(n, gl.getUniformLocation(prog, n));

    this.vao = gl.createVertexArray()!;
    this.texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.useProgram(prog);
    gl.uniform1i(this.locations.get("uScene") ?? null, 0);
  }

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

  /** Sets the drawing buffer size in canvas pixels. */
  resize(w: number, h: number) {
    const c = this.gl.canvas as HTMLCanvasElement;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  /** Uploads the scene canvas (y flipped so uv matches gl_FragCoord). */
  uploadScene(source: HTMLCanvasElement) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    if (source.width !== this.texW || source.height !== this.texH) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
      this.texW = source.width;
      this.texH = source.height;
      // A new size needs a complete mip chain before the texture is usable.
      gl.generateMipmap(gl.TEXTURE_2D);
      this.mipsStale = false;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
      this.mipsStale = true;
    }
  }

  render(values: Record<string, UniformValue>, needMips: boolean) {
    if (this.disposed) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    if (needMips && this.mipsStale) {
      gl.generateMipmap(gl.TEXTURE_2D);
      this.mipsStale = false;
    }
    for (const [name, v] of Object.entries(values)) {
      const loc = this.locations.get(name);
      if (!loc) continue;
      if (typeof v === "number") gl.uniform1f(loc, v);
      else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(loc, v[0], v[1], v[2]);
    }
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    try {
      gl.deleteTexture(this.texture);
      gl.deleteVertexArray(this.vao);
      gl.deleteProgram(this.program);
    } catch {
      // The context may already be gone.
    }
  }
}
