/**
 * The live part of Liquid Glass: render loop, drag and resize with springs, scene texture,
 * context-loss recovery. It owns no React state; the page pushes params in and reads geometry out.
 */
import { GlassRenderer } from "./gl";
import {
  DEFAULT_PARAMS,
  clamp,
  clampRect,
  easeParams,
  initialRect,
  jellyScale,
  mixHex,
  reshape,
  resizeFromCorner,
  smoothing,
  stepSpring,
  superellipseExponent,
  type GlassParams,
  type GlassRect,
  type SceneKind,
  type Spring,
} from "./params";
import { buildScene, resolveFonts, type Scene } from "./scenes";
import { uniformValues, type FrameGeometry } from "./shader";

export interface EngineOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  pane: HTMLElement;
  readout: HTMLElement | null;
  reduced: boolean;
  onAnnounce: (message: string) => void;
  onContext: (lost: boolean) => void;
  onInteract: () => void;
}

const FROZEN_T = 3.1;
const MAX_PIXELS = 4_200_000;

export class GlassEngine {
  readonly software: boolean;
  private o: EngineOptions;
  private renderer: GlassRenderer;
  private raf = 0;
  private last = performance.now();
  private clock = 0;
  private cleanup: (() => void)[] = [];

  private target: GlassParams = DEFAULT_PARAMS;
  private cur: GlassParams = DEFAULT_PARAMS;
  private lensMix = 0;
  private rectT: GlassRect = { cx: 0, cy: 0, hx: 80, hy: 60 };
  private base: GlassRect = { cx: 0, cy: 0, hx: 80, hy: 60 };
  private sp = {
    cx: { x: 0, v: 0 } as Spring,
    cy: { x: 0, v: 0 } as Spring,
    hx: { x: 80, v: 0 } as Spring,
    hy: { x: 60, v: 0 } as Spring,
    press: { x: 0, v: 0 } as Spring,
  };
  private w = 0;
  private h = 0;
  private scale = 1;

  private sceneKind: SceneKind = "poster";
  private scene: Scene | null = null;
  private sceneCanvas: HTMLCanvasElement | null = null;
  private sceneCtx: CanvasRenderingContext2D | null = null;
  private sceneT = FROZEN_T;
  private sceneDirty = true;
  private lastUpload = 0;
  private animate = true;
  private reduced: boolean;
  private dirty = true;
  private visible = true;
  private lost = false;
  private interacted = false;
  private drag:
    | null
    | { kind: "move"; dx: number; dy: number }
    | { kind: "resize"; corner: [1 | -1, 1 | -1]; dx: number; dy: number } = null;
  private readoutAt = 0;
  private announceTimer = 0;

  constructor(opts: EngineOptions) {
    this.o = opts;
    this.reduced = opts.reduced;
    this.renderer = new GlassRenderer(opts.canvas);
    this.software = this.renderer.software;

    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      this.onSize(Math.round(width), Math.round(height));
    });
    ro.observe(opts.root);
    this.cleanup.push(() => ro.disconnect());

    const io = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.dirty = true;
    });
    io.observe(opts.root);
    this.cleanup.push(() => io.disconnect());

    this.bindPointer();
    this.bindKeys();
    this.bindContext();
    this.loadFonts();

    this.raf = requestAnimationFrame(this.tick);
  }

  /* ───────── inputs from the page ───────── */

  setParams(next: GlassParams) {
    const prev = this.target;
    this.target = next;
    if (prev.shape !== next.shape && this.w > 0) {
      this.rectT = clampRect(reshape(this.rectT, next.shape), this.w, this.h);
      this.base = reshape(this.base, next.shape);
    }
    this.dirty = true;
  }

  setScene(kind: SceneKind) {
    if (kind === this.sceneKind && this.scene) return;
    this.sceneKind = kind;
    this.rebuildScene();
  }

  setAnimate(on: boolean) {
    this.animate = on;
    this.dirty = true;
  }

  setReduced(on: boolean) {
    this.reduced = on;
    this.dirty = true;
  }

  /** Geometry the exports need, in CSS pixels. */
  geometry(): FrameGeometry {
    return {
      stageW: this.w,
      stageH: this.h,
      scale: this.scale,
      rect: { ...this.rectT },
      lensMix: this.target.shape === "lens" ? 1 : 0,
    };
  }

  /** Renders one frame right now and returns it as a PNG. */
  snapshot(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      try {
        this.renderFrame(true);
        const src = this.o.canvas;
        const copy = document.createElement("canvas");
        copy.width = src.width;
        copy.height = src.height;
        const ctx = copy.getContext("2d");
        if (!ctx) throw new Error("No 2D context for the export.");
        ctx.drawImage(src, 0, 0);
        copy.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Could not encode the PNG."))),
          "image/png",
        );
      } catch (e) {
        reject(e instanceof Error ? e : new Error("Export failed."));
      }
    });
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.announceTimer);
    for (const fn of this.cleanup) fn();
    this.cleanup = [];
    this.renderer.dispose();
  }

  /* ───────── sizing and scene ───────── */

  private onSize(w: number, h: number) {
    if (w < 2 || h < 2) return;
    const first = this.w === 0;
    const pw = this.w;
    const ph = this.h;
    this.w = w;
    this.h = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let s = this.software ? 1 : dpr;
    s = Math.min(s, Math.sqrt(MAX_PIXELS / (w * h)));
    this.scale = Math.max(0.5, s);
    this.renderer.resize(Math.round(w * this.scale), Math.round(h * this.scale));
    this.scale = this.o.canvas.width / w;

    if (first) {
      const r = initialRect(w, h, this.target.shape);
      this.rectT = r;
      this.base = r;
      this.sp.cx = { x: r.cx, v: 0 };
      this.sp.cy = { x: r.cy, v: 0 };
      this.sp.hx = { x: r.hx, v: 0 };
      this.sp.hy = { x: r.hy, v: 0 };
    } else {
      const k = Math.min(w / pw, h / ph);
      const fit = (r: GlassRect): GlassRect =>
        clampRect(
          { cx: (r.cx / pw) * w, cy: (r.cy / ph) * h, hx: r.hx * k, hy: r.hy * k },
          w,
          h,
        );
      this.rectT = fit(this.rectT);
      this.base = fit(this.base);
    }
    this.rebuildScene();
  }

  private rebuildScene() {
    if (this.w < 2) return;
    const W = this.w;
    const H = this.h;
    const px = this.scale;
    const c = document.createElement("canvas");
    c.width = this.o.canvas.width;
    c.height = this.o.canvas.height;
    this.sceneCanvas = c;
    this.sceneCtx = c.getContext("2d", { alpha: false });
    this.scene = buildScene(this.sceneKind, W, H, px, resolveFonts());
    this.sceneDirty = true;
    this.dirty = true;
  }

  private loadFonts() {
    const fonts = resolveFonts();
    const fs = document.fonts;
    if (!fs?.load) return;
    Promise.all([
      fs.load(`800 40px ${fonts.sans}`),
      fs.load(`450 14px ${fonts.sans}`),
      fs.load(`500 11px ${fonts.mono}`),
    ])
      .catch(() => undefined)
      .then(() => {
        if (this.scene) this.rebuildScene();
      });
  }

  /* ───────── input ───────── */

  private local(e: PointerEvent) {
    const r = this.o.root.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private touch() {
    if (!this.interacted) {
      this.interacted = true;
      this.o.onInteract();
    }
  }

  private bindPointer() {
    const root = this.o.root;
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (this.w === 0) return;
      const t = e.target as Element;
      const p = this.local(e);
      const handle = t.closest<HTMLElement>("[data-corner]");
      const onPane = !!t.closest(".lg-pane");
      if (handle) {
        const [sx, sy] = handle.dataset.corner!.split(",").map(Number) as [1 | -1, 1 | -1];
        const r = this.rectT;
        this.drag = {
          kind: "resize",
          corner: [sx, sy],
          dx: p.x - (r.cx + sx * r.hx),
          dy: p.y - (r.cy + sy * r.hy),
        };
      } else if (onPane) {
        this.drag = { kind: "move", dx: p.x - this.sp.cx.x, dy: p.y - this.sp.cy.x };
      } else {
        // Tapping the picture sends the glass there.
        this.drag = { kind: "move", dx: 0, dy: 0 };
        this.rectT = clampRect({ ...this.rectT, cx: p.x, cy: p.y }, this.w, this.h);
      }
      this.touch();
      this.o.pane.dataset.drag = "true";
      try {
        root.setPointerCapture(e.pointerId);
      } catch {
        // Capture can fail for synthetic pointers; dragging still works while inside the stage.
      }
      if (onPane || handle) e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      if (!this.drag) return;
      const p = this.local(e);
      if (this.drag.kind === "move") {
        this.rectT = clampRect(
          { ...this.rectT, cx: p.x - this.drag.dx, cy: p.y - this.drag.dy },
          this.w,
          this.h,
        );
      } else {
        const next = resizeFromCorner(
          this.rectT,
          this.drag.corner,
          { x: p.x - this.drag.dx, y: p.y - this.drag.dy },
          this.target.shape,
        );
        this.rectT = clampRect(next, this.w, this.h);
      }
      this.dirty = true;
    };
    const up = (e: PointerEvent) => {
      if (!this.drag) return;
      this.drag = null;
      delete this.o.pane.dataset.drag;
      try {
        root.releasePointerCapture(e.pointerId);
      } catch {
        // Already released.
      }
      this.announce();
    };
    root.addEventListener("pointerdown", down);
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", up);
    this.cleanup.push(() => {
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", up);
    });
  }

  private bindKeys() {
    const pane = this.o.pane;
    const key = (e: KeyboardEvent) => {
      const dir: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const d = dir[e.key];
      if (!d || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const step = 12;
      const r = this.rectT;
      this.touch();
      if (e.shiftKey) {
        const lens = this.target.shape === "lens";
        const hx = r.hx + (d[0] * step) / 2;
        const hy = r.hy + (d[1] * step) / 2;
        this.rectT = clampRect(
          lens
            ? { ...r, hx: r.hx + ((d[0] || d[1]) * step) / 2, hy: r.hy + ((d[0] || d[1]) * step) / 2 }
            : { ...r, hx, hy },
          this.w,
          this.h,
        );
      } else {
        this.rectT = clampRect({ ...r, cx: r.cx + d[0] * step, cy: r.cy + d[1] * step }, this.w, this.h);
      }
      this.dirty = true;
      this.announce();
    };
    pane.addEventListener("keydown", key);
    this.cleanup.push(() => pane.removeEventListener("keydown", key));
  }

  private bindContext() {
    const c = this.o.canvas;
    const lost = (e: Event) => {
      e.preventDefault();
      this.lost = true;
      this.o.onContext(true);
    };
    const restored = () => {
      try {
        this.renderer.dispose();
        this.renderer = new GlassRenderer(c);
        this.renderer.resize(c.width, c.height);
        this.lost = false;
        this.sceneDirty = true;
        this.dirty = true;
        this.o.onContext(false);
      } catch {
        this.lost = true;
      }
    };
    c.addEventListener("webglcontextlost", lost);
    c.addEventListener("webglcontextrestored", restored);
    this.cleanup.push(() => {
      c.removeEventListener("webglcontextlost", lost);
      c.removeEventListener("webglcontextrestored", restored);
    });
  }

  private announce() {
    clearTimeout(this.announceTimer);
    this.announceTimer = window.setTimeout(() => {
      const r = this.rectT;
      this.o.onAnnounce(
        `Glass at ${Math.round(r.cx)}, ${Math.round(r.cy)}, ${Math.round(r.hx * 2)} by ${Math.round(r.hy * 2)} pixels`,
      );
    }, 250);
  }

  /* ───────── frame ───────── */

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    if (!this.visible || document.hidden || this.lost || this.w === 0) return;
    this.clock += dt;
    this.step(dt, now);
  };

  private step(dt: number, now: number) {
    const reduced = this.reduced;

    // Until the first touch the glass drifts on its own, so the first view is alive.
    if (!this.interacted && !reduced) {
      const t = this.clock;
      const b = this.base;
      this.rectT = clampRect(
        {
          ...b,
          cx: b.cx + Math.sin(t * 0.42) * this.w * 0.17,
          cy: b.cy + Math.sin(t * 0.31 + 1.2) * this.h * 0.09,
        },
        this.w,
        this.h,
      );
    }

    const k = reduced ? 900 : 380;
    const z = reduced ? 1 : 0.8;
    const sp = this.sp;
    const t = this.rectT;
    sp.cx = stepSpring(sp.cx, t.cx, dt, k, z);
    sp.cy = stepSpring(sp.cy, t.cy, dt, k, z);
    sp.hx = stepSpring(sp.hx, t.hx, dt, k * 0.8, reduced ? 1 : 0.86);
    sp.hy = stepSpring(sp.hy, t.hy, dt, k * 0.8, reduced ? 1 : 0.86);
    sp.press = stepSpring(sp.press, this.drag ? 1 : 0, dt, 260, 0.9);

    // Params ease toward their targets, so a preset glides.
    const ease = smoothing(dt, reduced ? 30 : 11);
    const next = easeParams(this.cur, this.target, ease);
    next.tint = this.cur.tint === this.target.tint ? this.target.tint : mixHex(this.cur.tint, this.target.tint, ease);
    const paramsMoved =
      next.tint !== this.cur.tint ||
      Object.keys(next).some((key) => {
        const a = next[key as keyof GlassParams];
        const b = this.cur[key as keyof GlassParams];
        return a !== b;
      });
    this.cur = next;
    const wantLens = this.target.shape === "lens" ? 1 : 0;
    const lensBefore = this.lensMix;
    this.lensMix += (wantLens - this.lensMix) * smoothing(dt, reduced ? 30 : 9);
    if (Math.abs(wantLens - this.lensMix) < 0.002) this.lensMix = wantLens;

    const settled = (s: Spring, goal: number, eps = 0.03) =>
      Math.abs(s.x - goal) < eps && Math.abs(s.v) < eps * 12;
    const moving =
      !settled(sp.cx, t.cx) ||
      !settled(sp.cy, t.cy) ||
      !settled(sp.hx, t.hx) ||
      !settled(sp.hy, t.hy) ||
      !settled(sp.press, this.drag ? 1 : 0, 0.003) ||
      paramsMoved ||
      lensBefore !== this.lensMix ||
      !!this.drag ||
      (!this.interacted && !reduced);

    const sceneAnimating = this.animate && !reduced && !!this.scene?.animated;
    if (sceneAnimating) this.sceneT += dt;
    // Software GL cannot afford a full upload every frame; 20 fps is plenty for background drift.
    const uploadDue = !this.software || now - this.lastUpload > 48;
    if (this.sceneDirty || (sceneAnimating && uploadDue)) {
      this.uploadScene(now);
    }

    if (!(moving || sceneAnimating || this.dirty)) return;
    this.renderFrame(false);
    this.dirty = false;
  }

  private uploadScene(now: number) {
    const ctx = this.sceneCtx;
    const scene = this.scene;
    const canvas = this.sceneCanvas;
    if (!ctx || !scene || !canvas) return;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    scene.draw(ctx, this.sceneT);
    this.renderer.uploadScene(canvas);
    this.sceneDirty = false;
    this.lastUpload = now;
  }

  /** Where the pane is drawn right now, including the springy stretch while it is thrown around. */
  private displayRect(): GlassRect {
    const sp = this.sp;
    let hx = Math.max(sp.hx.x, 8);
    let hy = Math.max(sp.hy.x, 8);
    if (!this.reduced) {
      const j = jellyScale(sp.cx.v, sp.cy.v);
      hx *= j.sx;
      hy *= j.sy;
    }
    const lift = 1 + 0.02 * clamp(sp.press.x, 0, 1);
    return { cx: sp.cx.x, cy: sp.cy.x, hx: hx * lift, hy: hy * lift };
  }

  private renderFrame(forceUpload: boolean) {
    if (!this.scene) return;
    if (forceUpload || this.sceneDirty) this.uploadScene(performance.now());
    const rect = this.displayRect();
    const values = uniformValues(this.cur, {
      stageW: this.w,
      stageH: this.h,
      scale: this.scale,
      rect,
      press: clamp(this.sp.press.x, 0, 1),
      lensMix: this.lensMix,
    });
    this.renderer.render(values, this.cur.blur > 0.4);
    this.placePane(rect);
  }

  private placePane(rect: GlassRect) {
    const m = this.lensMix;
    const hx = rect.hx + (Math.min(rect.hx, rect.hy) - rect.hx) * m;
    const hy = rect.hy + (Math.min(rect.hx, rect.hy) - rect.hy) * m;
    const pane = this.o.pane;
    pane.style.width = `${hx * 2}px`;
    pane.style.height = `${hy * 2}px`;
    pane.style.transform = `translate3d(${rect.cx - hx}px, ${rect.cy - hy}px, 0)`;
    const n = 2 + (superellipseExponent(this.cur.roundness) - 2) * (1 - m);
    pane.style.setProperty("--lg-f", String(Math.pow(0.5, 1 / n)));
    pane.style.borderRadius = m > 0.5 ? "50%" : `${Math.round(Math.min(hx, hy) * (0.3 + 0.7 * this.cur.roundness))}px`;

    const ro = this.o.readout;
    const now = performance.now();
    if (ro && now - this.readoutAt > 100) {
      this.readoutAt = now;
      const r = this.rectT;
      ro.textContent = `${Math.round(r.cx)}, ${Math.round(r.cy)}  /  ${Math.round(hx * 2)} x ${Math.round(hy * 2)}`;
    }
  }
}
