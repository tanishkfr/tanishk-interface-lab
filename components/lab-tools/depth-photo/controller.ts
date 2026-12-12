/**
 * The stage controller: owns the engine, the depth field, the camera spring and every pointer
 * interaction. React hands it settings through `getLive` and receives events through `hooks`.
 * Nothing here touches React state per frame.
 */
import { recordCanvas } from "@/components/lab-kit";
import {
  beginStroke,
  brushRadius,
  cropDelta,
  createField,
  History,
  recompose,
  setBase,
  strokeTo,
  type BrushMode,
  type DepthField,
  type StrokeState,
} from "./brush.ts";
import {
  buildBackground,
  buildMarchDepth,
  estimateDepth,
  farColor,
  rectUnion,
  updateBackground,
  updateMarchDepth,
  type EstimateOptions,
  type Rect,
} from "./depth.ts";
import { buildEmbedHtml, embedSettings } from "./embed.ts";
import { DepthEngine, type FrameUniforms } from "./engine.ts";
import { marchPick, sampleBytes, screenToImageUv, type PickResult } from "./march.ts";
import {
  easeOutExpo,
  figureEight,
  lookFromPointer,
  makeSpring,
  springSettled,
  stepSpring,
} from "./motion.ts";
import {
  coverFit,
  edgeZoom,
  hexToRgb01,
  lookOffset,
  rgbToHex,
  type ViewParams,
} from "./params.ts";
import {
  decodePicture,
  encodeDepthPng,
  encodePictureJpeg,
  encodePlateJpeg,
  gridPixels,
  PictureError,
} from "./picture.ts";
import { drawSampleScene, type SampleScene } from "./scene.ts";
import { FOREST, loadForestRoad } from "./forest.ts";
import { stepsFor } from "./shader.ts";

export type Tool = "look" | BrushMode;

export interface Live {
  view: ViewParams;
  tool: Tool;
  size: number;
  strength: number;
  overlay: boolean;
  estimate: EstimateOptions;
  reduced: boolean;
}

export type SampleId = "forest" | "lake";

export interface PictureMeta {
  kind: "sample" | "photo";
  /** Which built-in sample this is, when `kind` is "sample". */
  sampleId?: SampleId;
  /** What the badge on the picture says about where its depth came from. */
  depthNote?: string;
  /** Attribution line for a built-in photograph. */
  credit?: string;
  name: string;
  w: number;
  h: number;
  srcW: number;
  srcH: number;
}

export interface Hooks {
  onPicture(meta: PictureMeta, fogColor: string, focus: number): void;
  onHistory(canUndo: boolean, canRedo: boolean): void;
  onFocus(focus: number): void;
  onStatus(message: string, tone?: "info" | "error"): void;
  onFallback(reason: string): void;
  onReady(): void;
  onDrop(active: boolean): void;
}

export interface Elements {
  canvas: HTMLCanvasElement;
  root: HTMLElement;
  cursor: HTMLElement | null;
  ping: HTMLElement | null;
  focusReadout: HTMLElement | null;
  scaleReadout: HTMLElement | null;
  hint: HTMLElement | null;
}

interface Picture {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  dw: number;
  dh: number;
  grid: Uint8ClampedArray | null;
  meta: PictureMeta;
}

const SWEEP_CYCLE = 9;
const SWEEP_LENGTH = 2.6;
const ORBIT_PERIOD = 11;
const IDLE_BEFORE_ORBIT_MS = 2200;
const REC_SECONDS = 6;

export interface Controller {
  kick(): void;
  syncCursor(): void;
  loadFile(file: File): Promise<void>;
  loadSample(id?: SampleId): void;
  undo(): void;
  redo(): void;
  clearEdits(): void;
  reestimate(): void;
  exportPng(): Promise<Blob>;
  recordOrbit(onProgress: (p: number) => void): Promise<{ blob: Blob; ext: "webm" | "mp4" }>;
  buildEmbed(): { html: string; settings: string; bytes: number };
  editVersion(): number;
  canRecord(): boolean;
  dispose(): void;
}

const nextFrames = (n: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
    step(n);
  });

export function createController(
  el: Elements,
  getLive: () => Live,
  hooks: Hooks,
): Controller {
  const { canvas, root } = el;
  let engine: DepthEngine | null = null;
  try {
    engine = new DepthEngine(canvas);
  } catch (err) {
    hooks.onFallback(err instanceof Error ? err.message : "WebGL2 is not available.");
  }

  let disposed = false;
  let pic: Picture | null = null;
  let field: DepthField | null = null;
  let march: Uint8Array = new Uint8Array(1);
  /** The picture at the depth grid's size, and the background plate built from it. */
  let rgbGrid: ArrayLike<number> = new Uint8ClampedArray(4);
  let plate: Uint8Array = new Uint8Array(4);
  const history = new History();
  let sample: SampleScene | null = null;
  let version = 0;
  let loadToken = 0;

  const s = {
    spring: makeSpring(-1, 0.28),
    pointer: { x: 0, y: 0 },
    lastInput: -1e9,
    orbitMix: 0,
    orbitT: 0,
    overlay: 0,
    introT: 0,
    sweepClock: SWEEP_CYCLE - 1.4,
    sweepPos: -9,
    focusEff: 0.5,
    fit: [1, 1, 0, 0] as [number, number, number, number],
    scale: engine?.software ? 0.55 : 1,
    ema: 16,
    chain: 0,
    slowFrames: 0,
    fastFrames: 0,
    raf: 0,
    last: 0,
    visible: true,
    size: { w: 0, h: 0 },
    appliedPx: { w: 0, h: 0 },
    cursor: { x: 0, y: 0, inside: false },
    down: null as null | { id: number; x: number; y: number; t: number; moved: boolean },
    paint: null as null | {
      id: number;
      stroke: StrokeState;
      snapshot: Float32Array;
      mode: BrushMode;
    },
    rec: null as null | { t0: number; started: boolean },
    exporting: false,
    shownFocus: -1,
    shownScale: "",
    fogRgb: hexToRgb01("#f0b8a0"),
    fogHex: "#f0b8a0",
    dirty: true,
    firstInput: false,
    targetX: 0,
    targetY: 0,
    loaded: false,
  };

  /* ───────── picture management ───────── */

  function applyPicture(p: Picture, depth: Uint8Array, fog: string, focus: number) {
    pic = p;
    field = createField(depth, p.dw, p.dh);
    march = buildMarchDepth(field.final, p.dw, p.dh);
    rgbGrid = p.grid ?? gridPixels(p.canvas, p.dw, p.dh);
    plate = buildBackground(rgbGrid, field.final, p.dw, p.dh);
    history.clear();
    hooks.onHistory(false, false);
    version++;
    const L = getLive();
    s.introT = L.reduced ? 99 : 0;
    s.spring = L.reduced ? makeSpring(0.35, -0.1) : makeSpring(-1, 0.28);
    s.pointer = { x: 0, y: 0 };
    s.lastInput = -1e9;
    s.orbitMix = 0;
    s.orbitT = 0;
    s.focusEff = focus;
    s.fogRgb = hexToRgb01(fog);
    s.fogHex = fog;
    if (engine) {
      engine.setImage(p.canvas);
      engine.setDepth(field.final, march, p.dw, p.dh);
      engine.setBack(plate, p.dw, p.dh);
    }
    hooks.onPicture(p.meta, fog, focus);
    s.dirty = true;
    applySize();
    kick();
  }

  function applyLake() {
    if (!sample) sample = drawSampleScene(800);
    const sc = sample;
    const meta: PictureMeta = {
      kind: "sample",
      sampleId: "lake",
      depthNote: "Depth painted in code",
      name: sc.name,
      w: sc.color.width,
      h: sc.color.height,
      srcW: sc.color.width,
      srcH: sc.color.height,
    };
    applyPicture(
      {
        canvas: sc.color,
        w: sc.color.width,
        h: sc.color.height,
        dw: sc.depthW,
        dh: sc.depthH,
        grid: null,
        meta,
      },
      sc.depth.slice(),
      sc.fog,
      0.58,
    );
    hooks.onStatus("Painted lake ready. Its depth was drawn with the picture, so it is exact.");
  }

  /** The real photograph with its hand-built depth; falls back to the painted lake if it cannot load. */
  async function loadForest() {
    const token = ++loadToken;
    try {
      const f = await loadForestRoad();
      if (disposed || token !== loadToken) return;
      const meta: PictureMeta = {
        kind: "sample",
        sampleId: "forest",
        depthNote: "Depth modelled by hand",
        credit: FOREST.credit,
        name: FOREST.name,
        w: f.w,
        h: f.h,
        srcW: f.w,
        srcH: f.h,
      };
      applyPicture(
        { canvas: f.canvas, w: f.w, h: f.h, dw: f.dw, dh: f.dh, grid: null, meta },
        f.depth.slice(),
        FOREST.fog,
        FOREST.focus,
      );
      hooks.onStatus("Forest road ready. Its depth is a model of the place: ground plane, walls of trees, a few hand-placed shapes.");
    } catch {
      if (disposed || token !== loadToken) return;
      applyLake();
    }
  }

  function loadSample(id: SampleId = "forest") {
    loadToken++;
    if (id === "lake") applyLake();
    else void loadForest();
  }

  async function loadFile(file: File) {
    loadToken++;
    hooks.onStatus(`Reading ${file.name || "picture"}…`);
    try {
      const d = await decodePicture(file);
      if (disposed) return;
      const L = getLive();
      const base = estimateDepth(d.grid, d.gw, d.gh, L.estimate);
      const far = farColor(d.grid, base, 0.18);
      const fog = rgbToHex(
        far[0] + (255 - far[0]) * 0.35,
        far[1] + (255 - far[1]) * 0.35,
        far[2] + (255 - far[2]) * 0.35,
      );
      const centre = sampleBytes(base, d.gw, d.gh, 0.5, 0.55);
      const focus = Math.min(0.8, Math.max(0.25, centre));
      const name = (file.name || "Picture").replace(/\.[^.]+$/, "").slice(0, 40) || "Picture";
      const meta: PictureMeta = {
        kind: "photo",
        name,
        w: d.w,
        h: d.h,
        srcW: d.srcW,
        srcH: d.srcH,
      };
      applyPicture(
        { canvas: d.canvas, w: d.w, h: d.h, dw: d.gw, dh: d.gh, grid: d.grid, meta },
        base,
        fog,
        focus,
      );
      const scaled = d.srcW > d.w || d.srcH > d.h ? ` Scaled from ${d.srcW} × ${d.srcH}.` : "";
      hooks.onStatus(
        `Depth estimated for ${name}. It is a guess from brightness, height and detail.${scaled}`,
      );
    } catch (err) {
      const msg =
        err instanceof PictureError
          ? err.message
          : "That picture could not be opened. Try a JPG, PNG or WebP.";
      hooks.onStatus(msg, "error");
    }
  }

  function reestimate() {
    if (!pic || !pic.grid || !field) return;
    const L = getLive();
    const base = estimateDepth(pic.grid, pic.dw, pic.dh, L.estimate);
    setBase(field, base);
    march.set(buildMarchDepth(field.final, pic.dw, pic.dh));
    plate = buildBackground(rgbGrid, field.final, pic.dw, pic.dh);
    engine?.setDepth(field.final, march, pic.dw, pic.dh);
    engine?.setBack(plate, pic.dw, pic.dh);
    version++;
    s.dirty = true;
    kick();
  }

  function pushDepth(rect: Rect | null) {
    if (!pic || !field || !rect) return;
    const wrote = updateMarchDepth(field.final, march, pic.dw, pic.dh, rect);
    engine?.updateDepthRect(rectUnion(rect, wrote) ?? rect);
    const backWrote = updateBackground(rgbGrid, field.final, plate, pic.dw, pic.dh, rect);
    if (backWrote) engine?.updateBackRect(backWrote);
    version++;
    s.dirty = true;
    kick();
  }

  function undo() {
    if (!field) return;
    const r = history.undo(field);
    pushDepth(r);
    hooks.onHistory(history.canUndo, history.canRedo);
  }
  function redo() {
    if (!field) return;
    const r = history.redo(field);
    pushDepth(r);
    hooks.onHistory(history.canUndo, history.canRedo);
  }
  function clearEdits() {
    if (!field || !pic) return;
    let any = false;
    for (let i = 0; i < field.delta.length; i++) {
      if (field.delta[i] !== 0) {
        any = true;
        break;
      }
    }
    if (!any) return;
    const rect: Rect = { x0: 0, y0: 0, x1: pic.dw, y1: pic.dh };
    history.push({
      rect,
      before: cropDelta(field.delta, pic.dw, rect),
      after: new Float32Array(pic.dw * pic.dh),
    });
    field.delta.fill(0);
    recompose(field);
    pushDepth(rect);
    hooks.onHistory(history.canUndo, history.canRedo);
  }

  /* ───────── sizing ───────── */

  function applySize() {
    if (!engine) return;
    const rect = root.getBoundingClientRect();
    s.size = { w: rect.width, h: rect.height };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const k = s.rec ? 1 : s.scale;
    const w = Math.max(2, Math.round(rect.width * dpr * k));
    const h = Math.max(2, Math.round(rect.height * dpr * k));
    if (w !== s.appliedPx.w || h !== s.appliedPx.h) {
      engine.resize(w, h);
      s.appliedPx = { w, h };
      s.dirty = true;
    }
    const label = s.scale < 0.94 && !s.rec ? `Render ${Math.round(s.scale * 100)}%` : "";
    if (label !== s.shownScale && el.scaleReadout) {
      el.scaleReadout.textContent = label;
      s.shownScale = label;
    }
  }

  /* ───────── uniforms ───────── */

  function buildUniforms(): FrameUniforms {
    const L = getLive();
    const v = L.view;
    const p = pic!;
    const fit = coverFit(canvas.width, canvas.height, p.w, p.h, edgeZoom(v.parallax, v.depthScale));
    s.fit = fit;
    const [ox, oy] = lookOffset(s.spring.x, s.spring.y, v.parallax, p.w / p.h);
    const len = Math.hypot(ox, oy);
    const k = L.reduced ? 1 : easeOutExpo(s.introT / 1.8);
    const ek = L.reduced ? 1 : easeOutExpo(s.introT / 1.1);
    if (s.fogHex !== v.fogColor) {
      s.fogHex = v.fogColor;
      s.fogRgb = hexToRgb01(v.fogColor);
    }
    return {
      uFit: fit,
      uImgPx: [p.w, p.h],
      uDepthPx: [p.dw, p.dh],
      uOff: [ox, oy],
      uScale: v.depthScale,
      uPivot: s.focusEff,
      uFocus: s.focusEff,
      uFog: Math.min(1, v.fog + (1 - k) * 0.5),
      uFogColor: s.fogRgb,
      uDof: Math.min(1, v.dof + (1 - k) * 0.9),
      uLight: s.sweepPos,
      uSteps: stepsFor(len, p.w),
      uOverlay: s.overlay,
      uExposure: 0.12 + 0.88 * ek,
      uVignette: 0.38,
    };
  }

  /* ───────── the frame loop ───────── */

  function kick() {
    if (disposed || s.raf || !s.visible || document.hidden) return;
    s.last = performance.now();
    s.chain = 0;
    s.raf = requestAnimationFrame(frame);
  }

  function frame(now: number) {
    s.raf = 0;
    if (disposed || !pic) return;
    const L = getLive();
    const rawDt = (now - s.last) / 1000;
    // Wall-clock based so the reveal takes the same time on a slow machine; the spring sub-steps.
    const dt = Math.min(Math.max(rawDt, 0), 0.25);
    s.last = now;
    s.chain++;
    const tool = L.tool;
    const painting = !!s.paint;
    const recording = s.rec;

    applySize();

    s.introT = L.reduced ? 99 : s.introT + dt;
    if (!L.reduced && L.view.lightSweep) s.sweepClock += dt;
    const cyc = s.sweepClock % SWEEP_CYCLE;
    const sweeping = !L.reduced && L.view.lightSweep && cyc < SWEEP_LENGTH;
    s.sweepPos = sweeping ? -0.9 + 1.9 * easeOutExpo01(cyc / SWEEP_LENGTH) : -9;

    // rack focus toward the requested plane
    s.focusEff += (L.view.focus - s.focusEff) * (1 - Math.exp(-dt * 8));
    if (Math.abs(L.view.focus - s.focusEff) < 0.0008) s.focusEff = L.view.focus;

    // overlay fade
    const ovTarget = L.overlay ? 1 : 0;
    s.overlay += (ovTarget - s.overlay) * (1 - Math.exp(-dt * 10));
    if (Math.abs(ovTarget - s.overlay) < 0.004) s.overlay = ovTarget;

    // camera
    const idle = now - s.lastInput > IDLE_BEFORE_ORBIT_MS;
    const wantOrbit = L.view.autoOrbit && !L.reduced && idle && tool === "look" && !painting;
    s.orbitMix += ((wantOrbit ? 1 : 0) - s.orbitMix) * (1 - Math.exp(-dt * 1.6));
    if (s.orbitMix < 0.002 && !wantOrbit) s.orbitMix = 0;
    if (s.orbitMix > 0) s.orbitT += dt;
    if (recording) {
      const t = recording.started ? (now - recording.t0) / 1000 : 0;
      const [rx, ry] = figureEight(t, REC_SECONDS, 0.9, 0.45);
      s.spring.x = rx;
      s.spring.y = ry;
      s.spring.vx = 0;
      s.spring.vy = 0;
    } else if (!painting) {
      const [ox, oy] = figureEight(s.orbitT, ORBIT_PERIOD, 0.74, 0.4);
      const tx = s.pointer.x * (1 - s.orbitMix) + ox * s.orbitMix;
      const ty = s.pointer.y * (1 - s.orbitMix) + oy * s.orbitMix;
      stepSpring(s.spring, tx, ty, dt);
      s.targetX = tx;
      s.targetY = ty;
    } else {
      stepSpring(s.spring, s.targetX, s.targetY, dt);
    }

    if (engine) engine.render(buildUniforms());
    else drawStill();
    if (s.focusEff !== s.shownFocus && el.focusReadout) {
      el.focusReadout.textContent = s.focusEff.toFixed(2);
      s.shownFocus = s.focusEff;
    }

    // adapt render resolution to what the machine can sustain while the view is moving
    if (engine && s.chain > 10 && rawDt > 0.004 && rawDt < 0.3 && !recording) {
      s.ema = s.ema * 0.9 + rawDt * 1000 * 0.1;
      if (s.ema > 30 && s.scale > 0.42) {
        if (++s.slowFrames > 6) {
          s.scale = Math.max(0.42, s.scale * 0.85);
          s.slowFrames = 0;
          s.ema = 20;
        }
      } else s.slowFrames = 0;
      if (s.ema < 15.5 && s.scale < 1) {
        if (++s.fastFrames > 150) {
          s.scale = Math.min(1, s.scale * 1.12);
          s.fastFrames = 0;
        }
      } else s.fastFrames = 0;
    }

    if (!s.loaded) {
      s.loaded = true;
      hooks.onReady();
    }
    s.dirty = false;

    const moving =
      !springSettled(s.spring, s.targetX, s.targetY) ||
      Math.abs(L.view.focus - s.focusEff) > 0.0008 ||
      s.overlay !== ovTarget;
    const active =
      moving ||
      wantOrbit ||
      s.orbitMix > 0 ||
      s.introT < 2.4 ||
      sweeping ||
      !!recording ||
      s.dirty;
    if (active && s.visible && !document.hidden) s.raf = requestAnimationFrame(frame);
  }

  /** Plain 2D drawing of the picture, used when WebGL2 is missing. */
  function drawStill() {
    if (!pic) return;
    const rect = root.getBoundingClientRect();
    const w = Math.max(2, Math.round(rect.width));
    const h = Math.max(2, Math.round(rect.height));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const fit = coverFit(w, h, pic.w, pic.h, 1);
    const sw = pic.w * fit[0];
    const sh = pic.h * fit[1];
    ctx.drawImage(pic.canvas, (pic.w - sw) / 2, (pic.h - sh) / 2, sw, sh, 0, 0, w, h);
  }

  /* ───────── picking and painting ───────── */

  function pickAt(clientX: number, clientY: number): PickResult | null {
    if (!pic) return null;
    const r = root.getBoundingClientRect();
    const sx = (clientX - r.left) / r.width;
    const sy = (clientY - r.top) / r.height;
    if (sx < 0 || sx > 1 || sy < 0 || sy > 1) return null;
    const [u0, v0] = screenToImageUv(sx, sy, s.fit);
    const L = getLive();
    const [ox, oy] = lookOffset(s.spring.x, s.spring.y, L.view.parallax, pic.w / pic.h);
    return marchPick(march, pic.dw, pic.dh, u0, v0, ox, oy, s.focusEff, L.view.depthScale, 64);
  }

  function paintAt(clientX: number, clientY: number) {
    if (!pic || !field || !s.paint) return;
    const hit = pickAt(clientX, clientY);
    if (!hit || hit.u < -0.02 || hit.u > 1.02 || hit.v < -0.02 || hit.v > 1.02) return;
    const L = getLive();
    const radius = brushRadius(L.size, pic.dw);
    const rect = strokeTo(
      field,
      s.paint.stroke,
      hit.u * pic.dw,
      hit.v * pic.dh,
      radius,
      L.strength,
      s.paint.mode,
    );
    if (rect) pushDepth(rect);
  }

  function endStroke() {
    const p = s.paint;
    s.paint = null;
    if (!p || !pic || !field) return;
    const rect = p.stroke.dirty;
    if (rect) {
      const clipped: Rect = {
        x0: Math.max(0, Math.floor(rect.x0)),
        y0: Math.max(0, Math.floor(rect.y0)),
        x1: Math.min(pic.dw, Math.ceil(rect.x1)),
        y1: Math.min(pic.dh, Math.ceil(rect.y1)),
      };
      history.push({
        rect: clipped,
        before: cropDelta(p.snapshot, pic.dw, clipped),
        after: cropDelta(field.delta, pic.dw, clipped),
      });
      hooks.onHistory(history.canUndo, history.canRedo);
    }
    kick();
  }

  function pingAt(x: number, y: number) {
    const ping = el.ping;
    if (!ping) return;
    ping.style.transform = `translate(${x}px, ${y}px)`;
    ping.classList.remove("is-on");
    void ping.offsetWidth;
    ping.classList.add("is-on");
  }

  function syncCursor() {
    const c = el.cursor;
    if (!c || !pic) return;
    const L = getLive();
    const show = L.tool !== "look" && s.cursor.inside;
    c.style.opacity = show ? "1" : "0";
    if (!show) return;
    const radiusGrid = brushRadius(L.size, pic.dw);
    const rpx = (radiusGrid / pic.dw) * (s.size.w / s.fit[0]);
    c.style.width = `${rpx * 2}px`;
    c.style.height = `${rpx * 2}px`;
    c.style.transform = `translate(${s.cursor.x - rpx}px, ${s.cursor.y - rpx}px)`;
  }

  function noteInput() {
    s.lastInput = performance.now();
    if (!s.firstInput) {
      s.firstInput = true;
      if (el.hint) el.hint.dataset.gone = "true";
    }
  }

  function lookFrom(e: PointerEvent, amp: number) {
    const r = root.getBoundingClientRect();
    const [lx, ly] = lookFromPointer(e.clientX, e.clientY, r.left, r.top, r.width, r.height);
    s.pointer.x = lx * amp;
    s.pointer.y = ly * amp;
  }

  const onMove = (e: PointerEvent) => {
    const r = root.getBoundingClientRect();
    s.cursor = { x: e.clientX - r.left, y: e.clientY - r.top, inside: e.pointerType !== "touch" };
    const L = getLive();
    if (s.paint && e.pointerId === s.paint.id) {
      noteInput();
      const events = e.getCoalescedEvents?.() ?? [];
      if (events.length) for (const ev of events) paintAt(ev.clientX, ev.clientY);
      else paintAt(e.clientX, e.clientY);
      syncCursor();
      return;
    }
    syncCursor();
    if (e.pointerType === "touch" && !s.down) return;
    noteInput();
    if (s.down && e.pointerId === s.down.id) {
      if (Math.hypot(e.clientX - s.down.x, e.clientY - s.down.y) > 7) s.down.moved = true;
    }
    lookFrom(e, L.tool === "look" ? 1 : 0.38);
    kick();
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || !pic || !field) return;
    const L = getLive();
    noteInput();
    root.focus({ preventScroll: true });
    try {
      root.setPointerCapture(e.pointerId);
    } catch {
      // Capture can fail for synthetic pointers; painting still works.
    }
    if (L.tool === "look") {
      s.down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      lookFrom(e, 1);
    } else {
      s.paint = {
        id: e.pointerId,
        stroke: beginStroke(),
        snapshot: field.delta.slice(),
        mode: L.tool,
      };
      s.targetX = s.spring.x;
      s.targetY = s.spring.y;
      paintAt(e.clientX, e.clientY);
    }
    kick();
  };

  const onUp = (e: PointerEvent) => {
    if (s.paint && e.pointerId === s.paint.id) {
      endStroke();
      return;
    }
    const d = s.down;
    if (d && e.pointerId === d.id) {
      s.down = null;
      if (!d.moved && performance.now() - d.t < 600) {
        const hit = pickAt(e.clientX, e.clientY);
        if (hit) {
          const next = Math.min(1, Math.max(0, hit.layer));
          hooks.onFocus(Math.round(next * 1000) / 1000);
          const r = root.getBoundingClientRect();
          pingAt(e.clientX - r.left, e.clientY - r.top);
        }
      }
    }
    if (e.pointerType === "touch") {
      s.pointer.x = 0;
      s.pointer.y = 0;
      kick();
    }
  };

  const onCancel = (e: PointerEvent) => {
    if (s.paint && e.pointerId === s.paint.id) endStroke();
    if (s.down && e.pointerId === s.down.id) s.down = null;
  };

  const onLeave = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    s.cursor.inside = false;
    syncCursor();
    if (!s.paint) {
      s.pointer.x = 0;
      s.pointer.y = 0;
      kick();
    }
  };

  const onKey = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
      return;
    }
    const step = 0.28;
    let handled = true;
    if (e.key === "ArrowLeft") s.pointer.x = Math.max(-1, s.pointer.x - step);
    else if (e.key === "ArrowRight") s.pointer.x = Math.min(1, s.pointer.x + step);
    else if (e.key === "ArrowUp") s.pointer.y = Math.max(-1, s.pointer.y - step);
    else if (e.key === "ArrowDown") s.pointer.y = Math.min(1, s.pointer.y + step);
    else if (e.key === "Home") {
      s.pointer.x = 0;
      s.pointer.y = 0;
    } else handled = false;
    if (handled) {
      e.preventDefault();
      noteInput();
      kick();
    }
  };

  const onDragOver = (e: DragEvent) => {
    if (e.dataTransfer?.types.includes("Files")) {
      e.preventDefault();
      hooks.onDrop(true);
    }
  };
  const onDragLeave = (e: DragEvent) => {
    if (e.relatedTarget && root.contains(e.relatedTarget as Node)) return;
    hooks.onDrop(false);
  };
  const onDropFile = (e: DragEvent) => {
    e.preventDefault();
    hooks.onDrop(false);
    const f = Array.from(e.dataTransfer?.files ?? []).find((x) => x.type.startsWith("image/"));
    if (f) void loadFile(f);
    else if (e.dataTransfer?.files.length) hooks.onStatus("Drop a picture file (JPG, PNG or WebP).", "error");
  };

  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onCancel);
  root.addEventListener("pointerleave", onLeave);
  root.addEventListener("keydown", onKey);
  root.addEventListener("dragover", onDragOver);
  root.addEventListener("dragleave", onDragLeave);
  root.addEventListener("drop", onDropFile);

  const ro = new ResizeObserver(() => {
    applySize();
    syncCursor();
    kick();
  });
  ro.observe(root);
  const io = new IntersectionObserver(
    ([entry]) => {
      s.visible = entry.isIntersecting;
      if (s.visible) kick();
    },
    { threshold: 0 },
  );
  io.observe(root);
  const onVisibility = () => {
    if (!document.hidden) kick();
  };
  document.addEventListener("visibilitychange", onVisibility);
  if (engine) {
    engine.onContext = (state) => {
      if (state === "restored") {
        s.appliedPx = { w: 0, h: 0 };
        s.dirty = true;
        kick();
        hooks.onStatus("Graphics context restored.");
      } else hooks.onStatus("The graphics context was lost. Restoring…");
    };
  }

  /* ───────── exports ───────── */

  async function exportPng(): Promise<Blob> {
    if (!pic) throw new Error("Nothing to export yet.");
    if (!engine) {
      return new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed"))), "image/png"),
      );
    }
    s.exporting = true;
    try {
      const rect = root.getBoundingClientRect();
      const dpr = Math.min(2, Math.max(window.devicePixelRatio || 1, 1.5));
      engine.resize(Math.round(rect.width * dpr), Math.round(rect.height * dpr));
      engine.render(buildUniforms());
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed"))), "image/png"),
      );
      return blob;
    } finally {
      s.exporting = false;
      s.appliedPx = { w: 0, h: 0 };
      applySize();
      s.dirty = true;
      kick();
    }
  }

  function canRecord() {
    return !!engine && typeof MediaRecorder !== "undefined" && typeof canvas.captureStream === "function";
  }

  async function recordOrbit(onProgress: (p: number) => void) {
    if (!engine) throw new Error("Video needs WebGL2.");
    s.rec = { t0: 0, started: false };
    applySize();
    kick();
    try {
      await nextFrames(4);
      s.rec.t0 = performance.now();
      s.rec.started = true;
      return await recordCanvas(canvas, REC_SECONDS, { fps: 60, bitrate: 10_000_000, onProgress });
    } finally {
      s.rec = null;
      s.appliedPx = { w: 0, h: 0 };
      applySize();
      s.dirty = true;
      kick();
    }
  }

  function buildEmbed() {
    if (!pic || !field) throw new Error("Nothing to export yet.");
    const L = getLive();
    const imageUrl = encodePictureJpeg(pic.canvas, 1280, 0.86);
    const depthUrl = encodeDepthPng(field.final, march, pic.dw, pic.dh);
    const backUrl = encodePlateJpeg(plate, pic.dw, pic.dh);
    const html = buildEmbedHtml({
      imageUrl,
      depthUrl,
      backUrl,
      imgW: pic.w,
      imgH: pic.h,
      depthW: pic.dw,
      depthH: pic.dh,
      view: { ...L.view, focus: s.focusEff },
      title: pic.meta.name,
    });
    const settings = JSON.stringify(embedSettings({ ...L.view, focus: s.focusEff }), null, 2);
    return { html, settings, bytes: new Blob([html]).size };
  }

  /* ───────── start ───────── */

  loadSample();

  return {
    kick,
    syncCursor,
    loadFile,
    loadSample,
    undo,
    redo,
    clearEdits,
    reestimate,
    exportPng,
    recordOrbit,
    buildEmbed,
    editVersion: () => version,
    canRecord,
    dispose() {
      disposed = true;
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onCancel);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("keydown", onKey);
      root.removeEventListener("dragover", onDragOver);
      root.removeEventListener("dragleave", onDragLeave);
      root.removeEventListener("drop", onDropFile);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      engine?.dispose();
      engine = null;
      pic = null;
      field = null;
    },
  };
}

function easeOutExpo01(t: number): number {
  // a gentle ease through the sweep so the band glides in and out
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c) * 0.55 + c * 0.45;
}
