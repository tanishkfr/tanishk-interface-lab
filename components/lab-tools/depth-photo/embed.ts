/**
 * Standalone HTML export: one file, no network, a tiny WebGL2 parallax viewer that uses the
 * same fragment shader as the page. The picture and the depth map travel as data URLs.
 */
import { FRAGMENT_SHADER, UNIFORM_NAMES, VERTEX_SHADER } from "./shader.ts";
import { MAX_SHIFT, clampView, edgeZoom, hexToRgb01, type ViewParams } from "./params.ts";

export interface EmbedOptions {
  /** Colour picture as a data URL (JPEG or PNG). */
  imageUrl: string;
  /** Depth map as a PNG data URL: R is raw depth, G is the march depth. */
  depthUrl: string;
  /** Optional background plate (picture with near edges filled from the far side), as a data URL. */
  backUrl?: string;
  imgW: number;
  imgH: number;
  depthW: number;
  depthH: number;
  view: Partial<ViewParams>;
  title: string;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** JSON that is safe to place inside a <script> element. */
export function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function isDataUrl(s: string): boolean {
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
}

/** Settings baked into the viewer. Kept small and numeric so they are easy to edit by hand. */
export function embedSettings(view: Partial<ViewParams>) {
  const v = clampView(view);
  return {
    parallax: round(v.parallax),
    depthScale: round(v.depthScale),
    focus: round(v.focus),
    fog: round(v.fog),
    dof: round(v.dof),
    fogColor: v.fogColor,
    autoOrbit: v.autoOrbit,
    lightSweep: v.lightSweep,
  };
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** The viewer script. No template literals inside, so it can be embedded as plain text. */
export function viewerScript(): string {
  return `(function () {
  var C = window.__DEPTH_PHOTO__;
  var cv = document.getElementById("v");
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function still() {
    var i = new Image();
    i.src = C.img;
    i.alt = C.title;
    i.style.cssText = "position:fixed;inset:0;width:100%;height:100%;object-fit:cover";
    document.body.appendChild(i);
    cv.parentNode && cv.parentNode.removeChild(cv);
  }
  var gl = cv.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) { still(); return; }
  function sh(t, s) {
    var o = gl.createShader(t);
    gl.shaderSource(o, s);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    return o;
  }
  var pr = gl.createProgram();
  try {
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, C.vs));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, C.fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  } catch (e) { still(); return; }
  gl.useProgram(pr);
  var U = {};
  C.uniforms.forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
  gl.uniform1i(U.uImg, 0);
  gl.uniform1i(U.uDepth, 1);
  gl.uniform1i(U.uBack, 2);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  function load(src) {
    return new Promise(function (ok, no) {
      var i = new Image();
      i.onload = function () { ok(i); };
      i.onerror = no;
      i.src = src;
    });
  }
  function tex(unit, img, mips) {
    var t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  Promise.all([load(C.img), load(C.depth), C.back ? load(C.back) : Promise.resolve(null)]).then(function (im) {
    tex(0, im[0], true);
    tex(1, im[1], false);
    tex(2, im[2] || im[0], false);
    start();
  }, still);

  function start() {
    var S = C.settings, Z = C.zoom;
    var cur = { x: reduce ? 0.35 : -0.95, y: reduce ? -0.1 : 0.25, vx: 0, vy: 0 };
    var ptr = { x: 0, y: 0 }, lastInput = -1e9, t0 = performance.now(), last = t0, orbitMix = 0, orbitT = 0, raf = 0;
    function resize() {
      var d = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(cv.clientWidth * d)), h = Math.max(1, Math.round(cv.clientHeight * d));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    }
    function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    function spring(dt) {
      var w = 2 * Math.PI * 2.6, k = w * w, c = 2 * 0.78 * w, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      var tx = ptr.x, ty = ptr.y;
      for (var i = 0; i < n; i++) {
        cur.vx += (k * (tx - cur.x) - c * cur.vx) * h; cur.vy += (k * (ty - cur.y) - c * cur.vy) * h;
        cur.x += cur.vx * h; cur.y += cur.vy * h;
      }
    }
    function frame(now) {
      raf = 0;
      var dt = Math.min((now - last) / 1000, 0.05); last = now;
      var idle = now - lastInput > 2200;
      var orbit = S.autoOrbit && !reduce && idle;
      orbitMix += ((orbit ? 1 : 0) - orbitMix) * (1 - Math.exp(-dt * 1.6));
      if (orbitMix > 0.001) orbitT += dt;
      var th = 2 * Math.PI * orbitT / 11;
      var ox = 0.82 * Math.sin(th), oy = 0.42 * Math.sin(2 * th);
      var tx0 = ptr.x, ty0 = ptr.y;
      ptr.x = tx0 * (1 - orbitMix) + ox * orbitMix; ptr.y = ty0 * (1 - orbitMix) + oy * orbitMix;
      spring(dt);
      ptr.x = tx0; ptr.y = ty0;
      var tt = (now - t0) / 1000;
      var intro = reduce ? 1 : 1 - Math.pow(2, -10 * Math.min(1, tt / 1.8));
      var expo = reduce ? 1 : 0.15 + 0.85 * (1 - Math.pow(2, -10 * Math.min(1, tt / 1.2)));
      var cyc = tt % 9, sweep = S.lightSweep && !reduce && cyc < 2.6 ? -0.9 + 1.9 * (cyc / 2.6) : -9;
      resize();
      var sa = cv.width / cv.height, ia = C.w / C.h, sx = 1, sy = 1;
      if (sa > ia) sy = ia / sa; else sx = sa / ia;
      var shift = S.parallax * C.maxShift, offx = cur.x * shift, offy = cur.y * shift * ia;
      var len = Math.sqrt(offx * offx + offy * offy);
      gl.uniform4f(U.uFit, sx / Z, sy / Z, 0, 0);
      gl.uniform2f(U.uImgPx, C.w, C.h);
      gl.uniform2f(U.uDepthPx, C.dw, C.dh);
      gl.uniform2f(U.uOff, offx, offy);
      gl.uniform1f(U.uScale, S.depthScale);
      gl.uniform1f(U.uPivot, S.focus);
      gl.uniform1f(U.uFocus, S.focus);
      gl.uniform1f(U.uFog, S.fog + (1 - intro) * 0.5);
      gl.uniform3f(U.uFogColor, C.fogRgb[0], C.fogRgb[1], C.fogRgb[2]);
      gl.uniform1f(U.uDof, S.dof + (1 - intro) * 0.9);
      gl.uniform1f(U.uLight, sweep);
      gl.uniform1f(U.uSteps, Math.max(6, Math.min(44, Math.ceil(len * C.w * 0.42))));
      gl.uniform1f(U.uOverlay, 0);
      gl.uniform1f(U.uExposure, expo);
      gl.uniform1f(U.uVignette, 0.38);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      var moving = Math.abs(cur.vx) + Math.abs(cur.vy) > 0.0008 || Math.abs(cur.x - ptr.x) > 0.001 || Math.abs(cur.y - ptr.y) > 0.001;
      if (moving || orbit || orbitMix > 0.01 || tt < 2 || sweep > -5) kick();
    }
    function point(e) {
      var r = cv.getBoundingClientRect();
      var nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      var f = function (n) { n = Math.max(-1.4, Math.min(1.4, n)); return Math.tanh(n * 1.15) / Math.tanh(1.15); };
      ptr.x = f(nx); ptr.y = f(ny); lastInput = performance.now(); kick();
    }
    cv.addEventListener("pointermove", function (e) { if (e.pointerType !== "touch" || e.buttons) point(e); });
    cv.addEventListener("pointerdown", point);
    cv.addEventListener("pointerleave", function () { ptr.x = 0; ptr.y = 0; kick(); });
    window.addEventListener("resize", kick);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) kick(); });
    kick();
  }
})();`;
}

/** Builds the full standalone HTML document. Throws if a data URL is not an image. */
export function buildEmbedHtml(o: EmbedOptions): string {
  if (!isDataUrl(o.imageUrl) || !isDataUrl(o.depthUrl) || (o.backUrl !== undefined && !isDataUrl(o.backUrl))) {
    throw new Error("The picture and depth map must be image data URLs.");
  }
  const settings = embedSettings(o.view);
  const config = {
    img: o.imageUrl,
    depth: o.depthUrl,
    back: o.backUrl ?? null,
    w: o.imgW,
    h: o.imgH,
    dw: o.depthW,
    dh: o.depthH,
    title: o.title,
    settings,
    zoom: round(edgeZoom(settings.parallax, settings.depthScale)),
    maxShift: MAX_SHIFT,
    fogRgb: hexToRgb01(settings.fogColor).map(round),
    uniforms: UNIFORM_NAMES,
    vs: VERTEX_SHADER,
    fs: FRAGMENT_SHADER,
  };
  const title = escapeHtml(o.title || "Depth photo");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  html, body { margin: 0; height: 100%; background: #0d0d10; overflow: hidden; }
  canvas { position: fixed; inset: 0; width: 100%; height: 100%; display: block; touch-action: pan-y; }
</style>
</head>
<body>
<canvas id="v" role="img" aria-label="${title}. A still picture with depth; move the pointer to look around inside it."></canvas>
<script>window.__DEPTH_PHOTO__ = ${safeJson(config)};</script>
<script>
${viewerScript()}
</script>
</body>
</html>
`;
}

/** Shortens long data URLs so a file can be skimmed or logged. */
export function abbreviateDataUrls(text: string): string {
  return text.replace(/data:image\/[a-z]+;base64,[A-Za-z0-9+/=]{64,}/g, (m) => {
    const kb = Math.round((m.length * 3) / 4 / 1024);
    return `${m.slice(0, m.indexOf(",") + 1)}[${kb} KB]`;
  });
}
