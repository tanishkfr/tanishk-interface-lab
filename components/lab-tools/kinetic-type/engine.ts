/**
 * Kinetic Type engine: one Canvas 2D surface, a Verlet world of glyphs and
 * every behaviour in the experiment. React only calls in on control changes and
 * pointer events; the hot path never touches React state.
 */

import {
  makeBody,
  setVelocity,
  stepWorld,
  type Body,
} from "./solver.ts";
import {
  MAX_BODIES,
  entrancePose,
  entranceVariant,
  hashUnit,
  isBlank,
  layoutText,
  ringTargets,
  segmentText,
  type EntranceVariant,
  type MeasuredGlyph,
  type TextLayout,
} from "./layout.ts";
import {
  pushAccel,
  smoothstep,
  springAccel,
  windAccel,
} from "./fields.ts";
import {
  THEMES,
  behaviorLabel,
  bounceFactor,
  dampingRate,
  gravityAccel,
  springRate,
  windStrength,
  type Behavior,
  type SceneConfig,
  type Theme,
} from "./themes.ts";

const DISPLAY_FAMILY = "KT Gulax";
const SANS_FAMILY = "KT Sans";
const FALLBACK =
  'ui-sans-serif, system-ui, "Segoe UI", "Yu Gothic UI", Meiryo, "Noto Sans", "Apple Color Emoji", "Segoe UI Emoji", Arial, sans-serif';
const ENTRANCE_SECONDS = 0.72;
const ORBIT_SPEED = 0.38;

let fontPromise: Promise<boolean> | null = null;

/**
 * Load the two local faces through the FontFace API. Canvas fillText can only
 * use a family that is registered, and measuring before the faces are ready
 * would bake fallback metrics into the layout.
 */
export function loadKineticFonts(): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  if (fontPromise) return fontPromise;
  fontPromise = (async () => {
    if (!("fonts" in document)) return false;
    const faces = [
      new FontFace(DISPLAY_FAMILY, 'url("/fonts/gulax.woff2")', {
        weight: "400",
        display: "block",
      }),
      new FontFace(SANS_FAMILY, 'url("/fonts/apfel-satt.woff2")', {
        weight: "900",
        display: "block",
      }),
    ];
    let loaded = true;
    await Promise.all(
      faces.map(async (face) => {
        try {
          await face.load();
          document.fonts.add(face);
        } catch {
          loaded = false;
        }
      }),
    );
    try {
      await document.fonts.ready;
    } catch {
      // Font loading is best effort; the system stack is a fine fallback.
    }
    return loaded;
  })();
  return fontPromise;
}

interface GlyphBody extends Body {
  text: string;
  restX: number;
  restY: number;
  releaseAt: number;
  hold: boolean;
  targetScale: number;
  enterAt: number;
  variant: EntranceVariant;
  opacity: number;
  blur: number;
  phase: number;
}

interface DragState {
  body: GlyphBody;
  pointerId: number;
  offsetX: number;
  offsetY: number;
  startAngle: number;
  startX: number;
  targetAngle: number;
  samples: { t: number; x: number; y: number }[];
}

interface DrawOptions {
  transparent?: boolean;
  live?: boolean;
}

interface PointerState {
  x: number;
  y: number;
  active: boolean;
}

const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;

const shortestAngle = (delta: number) => {
  let a = delta;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export class KineticEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private measureCtx: CanvasRenderingContext2D | null;
  private config: SceneConfig;
  private theme: Theme;
  private bodies: GlyphBody[] = [];
  private layout: TextLayout | null = null;
  private measureCache = new Map<string, number>();
  private width = 0;
  private height = 0;
  private marginX = 32;
  private dpr = 1;
  private floorY = 400;
  private time = 0;
  private fontSize = 120;
  private orbitScale = 0.58;
  private drag: DragState | null = null;
  private pointer: PointerState = { x: 0, y: 0, active: false };
  private grainTile: HTMLCanvasElement | null = null;
  private background: HTMLCanvasElement | null = null;
  private backgroundKey = "";
  private ready = false;
  private paused = false;
  private disposed = false;
  private firstPaint = false;

  /** Called once the first frame with a real layout has been painted. */
  onFirstPaint: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, config: SceneConfig) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.measureCtx = document.createElement("canvas").getContext("2d");
    this.config = { ...config };
    this.theme = THEMES[config.theme];
    this.grainTile = this.makeGrainTile();
    this.canvas.addEventListener("contextlost", this.onContextLost);
    this.canvas.addEventListener("contextrestored", this.onContextRestored);
    this.resize(
      Math.max(1, canvas.clientWidth),
      Math.max(1, canvas.clientHeight),
      Math.min(2, window.devicePixelRatio || 1),
    );
    this.boot();
  }

  private boot() {
    void loadKineticFonts()
      .then(() => {
        if (this.disposed) return;
        this.measureCache.clear();
        this.rebuild(true);
        this.renderNow();
      })
      .catch(() => {
        if (!this.disposed) this.renderNow();
      });
  }

  /* ───────── lifecycle ───────── */

  resize(width: number, height: number, dpr = 1) {
    if (width < 2 || height < 2) return;
    this.width = width;
    this.height = height;
    this.marginX = Math.max(18, Math.min(44, width * 0.055));
    this.dpr = clamp(dpr, 1, 2);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    // The floor sits above the stage's bottom edge so the pile is part of the
    // first viewport, not hidden under the site chrome.
    this.floorY = Math.round(height * 0.775);
    this.background = null;
    this.rebuild(true);
  }

  setConfig(next: SceneConfig) {
    const previous = this.config;
    this.config = { ...next };
    this.theme = THEMES[next.theme];
    if (previous.theme !== next.theme) this.background = null;
    const relayout =
      previous.text !== next.text ||
      previous.face !== next.face ||
      previous.size !== next.size ||
      previous.tracking !== next.tracking;
    if (relayout) {
      // Editing the text should not restart the drop from above on every
      // keystroke; the new glyphs settle from their layout. Type-on, whose
      // whole point is the entrance, replays for a fresh line.
      this.rebuild(next.behavior !== "typeon");
      return;
    }
    if (previous.behavior !== next.behavior) {
      const fresh = next.behavior === "drop" || next.behavior === "typeon";
      this.startBehavior(next.behavior, fresh);
      if (this.paused) this.presentStatic();
    }
    this.renderNow();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.presentStatic();
      this.renderNow();
    }
  }

  replay() {
    this.time = 0;
    this.startBehavior(this.config.behavior, true);
    if (this.paused) this.presentStatic();
    this.renderNow();
  }

  dispose() {
    this.disposed = true;
    this.canvas.removeEventListener("contextlost", this.onContextLost);
    this.canvas.removeEventListener("contextrestored", this.onContextRestored);
    this.bodies = [];
    this.drag = null;
    this.pointer.active = false;
  }

  private onContextLost = (event: Event) => {
    event.preventDefault();
    this.background = null;
  };

  private onContextRestored = () => {
    this.ctx = this.canvas.getContext("2d");
    this.background = null;
    this.measureCache.clear();
    this.rebuild(false);
    this.renderNow();
  };

  /* ───────── text ───────── */

  private fontFor(face: "gulax" | "apfel", size: number) {
    if (face === "gulax") {
      return `400 ${size}px "${DISPLAY_FAMILY}", ${FALLBACK}`;
    }
    return `900 ${size}px "${SANS_FAMILY}", ${FALLBACK}`;
  }

  private fontForBody(size: number) {
    return this.fontFor(this.config.face, size);
  }

  private measureGlyph(glyph: string): MeasuredGlyph {
    const size = this.config.size;
    const family = this.fontForBody(size);
    const key = `${family}|${glyph}`;
    const cached = this.measureCache.get(key);
    if (cached !== undefined) {
      return { text: glyph, advance: cached, isSpace: isBlank(glyph) };
    }
    const ctx = this.measureCtx;
    let advance = 0;
    if (ctx) {
      ctx.font = family;
      try {
        advance = ctx.measureText(glyph).width;
      } catch {
        advance = 0;
      }
    }
    if (!Number.isFinite(advance) || advance < 0) advance = 0;
    if (advance === 0) advance = isBlank(glyph) ? size * 0.28 : size * 0.6;
    this.measureCache.set(key, advance);
    return { text: glyph, advance, isSpace: isBlank(glyph) };
  }

  private rebuild(replay: boolean) {
    if (this.width < 20 || this.height < 20) return;
    const lines = segmentText(
      this.config.text.length > 400
        ? this.config.text.slice(0, 400)
        : this.config.text,
    ).slice(0, 7);
    const measures = lines.map((line) => line.map((glyph) => this.measureGlyph(glyph)));
    const layout = layoutText(measures, {
      width: this.width,
      height: this.height,
      size: this.config.size,
      tracking: this.config.tracking,
      marginY: Math.max(64, Math.min(150, this.height * 0.2)),
    });
    this.layout = layout;
    this.fontSize = layout.fontSize;
    this.bodies = layout.glyphs.slice(0, MAX_BODIES).map((glyph, index) => {
      const body = makeBody(
        index,
        glyph.x,
        glyph.y,
        Math.max(4, glyph.w),
        Math.max(4, glyph.h),
        (hashUnit(index * 3.7 + 1.3) - 0.5) * 0.35,
      ) as GlyphBody;
      body.text = glyph.text;
      body.restX = glyph.x;
      body.restY = glyph.y;
      body.releaseAt = this.time;
      body.hold = false;
      body.targetScale = 1;
      body.enterAt = this.time;
      body.variant = entranceVariant(index);
      body.opacity = 1;
      body.blur = 0;
      body.phase = hashUnit(index * 5.1 + 2.7) * Math.PI * 2;
      return body;
    });
    this.updateOrbitScale();
    this.drag = null;
    this.ready = true;
    if (replay) {
      this.time = 0;
      this.startBehavior(this.config.behavior, true);
    } else {
      this.startBehavior(
        this.config.behavior,
        this.config.behavior === "typeon",
      );
    }
    if (this.paused) this.presentStatic();
  }

  private updateOrbitScale() {
    if (this.bodies.length === 0) return;
    const radius = Math.max(52, Math.min(this.width, this.height) * 0.33);
    const circumference = Math.PI * 2 * radius;
    const totalWidth = this.bodies.reduce(
      (sum, body) => sum + Math.max(body.w, this.fontSize * 0.18),
      0,
    );
    const scale = totalWidth > 0 ? (circumference * 0.56) / totalWidth : 0.58;
    this.orbitScale = clamp(scale, 0.18, 0.62);
  }

  /* ───────── behaviours ───────── */

  private startBehavior(behavior: Behavior, fresh: boolean) {
    this.updateOrbitScale();
    for (const [index, body] of this.bodies.entries()) {
      body.held = false;
      body.hold = false;
      body.ax = 0;
      body.ay = 0;
      body.torque = 0;
      body.opacity = 1;
      body.blur = 0;
      body.targetScale = behavior === "orbit" ? this.orbitScale : 1;
      if (!fresh) {
        // Switching behaviours keeps the current pose; the new force takes over
        // from there, which is what makes the transitions readable.
        body.px = body.x;
        body.py = body.y;
        body.pa = body.angle;
        continue;
      }
      body.scale = behavior === "orbit" ? Math.min(body.scale, this.orbitScale) : 1;
      if (behavior === "drop") {
        body.releaseAt = this.time + index * 0.036 + hashUnit(index * 9.1 + 4) * 0.06;
        body.hold = true;
        body.x = clamp(
          body.restX +
            (hashUnit(index * 2.3 + 0.7) - 0.5) * Math.min(this.width * 0.12, 96),
          this.marginX + body.w * 0.5,
          this.width - this.marginX - body.w * 0.5,
        );
        body.y = -body.h * (0.8 + (index % 5) * 0.34) - 20;
        body.angle = (hashUnit(index * 7.7 + 2.1) - 0.5) * 0.34;
        body.px = body.x;
        body.py = body.y;
        body.pa = body.angle;
      } else if (behavior === "spring") {
        const spread = Math.min(this.width, this.height);
        body.x = clamp(
          body.restX + (hashUnit(index * 4.4 + 6.2) - 0.5) * this.width * 0.72,
          body.w / 2,
          this.width - body.w / 2,
        );
        body.y = clamp(
          body.restY + (hashUnit(index * 8.8 + 3.4) - 0.5) * spread * 0.62,
          body.h / 2 + 60,
          this.floorY - body.h / 2,
        );
        body.angle = (hashUnit(index * 6.6 + 9.3) - 0.5) * 1.2;
        body.px = body.x;
        body.py = body.y;
        body.pa = body.angle;
      } else if (behavior === "wind") {
        body.x = body.restX + (hashUnit(index * 3.1 + 5.5) - 0.5) * 24;
        body.y = body.restY + (hashUnit(index * 5.9 + 1.1) - 0.5) * 14;
        body.angle = (hashUnit(index * 2.9) - 0.5) * 0.12;
        body.px = body.x;
        body.py = body.y;
        body.pa = body.angle;
      } else if (behavior === "orbit") {
        body.x = body.restX;
        body.y = body.restY;
        body.px = body.x;
        body.py = body.y;
        body.pa = body.angle;
      } else {
        body.enterAt = this.time + index * 0.052;
        body.opacity = 0;
        body.x = body.restX;
        body.y = body.restY;
        body.px = body.x;
        body.py = body.y;
        body.pa = body.angle;
      }
    }
    if (behavior === "wind") {
      for (const body of this.bodies) {
        body.px -= (hashUnit(body.id * 3.3) - 0.5) * 5;
        body.py -= (hashUnit(body.id * 4.1) - 0.5) * 3;
      }
    }
  }

  /** Calm composition used for reduced motion and while paused. */
  private presentStatic() {
    const ring = ringTargets(
      this.bodies.length,
      this.width,
      this.height,
      0,
    );
    this.bodies.forEach((body, index) => {
      const point = ring[index];
      if (this.config.behavior === "orbit" && point) {
        body.x = point.x;
        body.y = point.y;
        body.angle = point.angle;
        body.scale = this.orbitScale;
      } else {
        body.x = body.restX;
        body.y = body.restY;
        body.angle = 0;
        body.scale = 1;
      }
      body.ax = 0;
      body.ay = 0;
      body.torque = 0;
      body.held = false;
      body.hold = false;
      body.opacity = 1;
      body.blur = 0;
      body.px = body.x;
      body.py = body.y;
      body.pa = body.angle;
    });
  }

  /* ───────── pointer ───────── */

  pointerDown(x: number, y: number, pointerId: number) {
    const body = this.hitTest(x, y);
    if (!body) return false;
    this.drag = {
      body,
      pointerId,
      offsetX: x - body.x,
      offsetY: y - body.y,
      startAngle: body.angle,
      startX: body.x,
      targetAngle: body.angle,
      samples: [{ t: performance.now(), x, y }],
    };
    body.held = true;
    body.hold = false;
    if (this.config.behavior === "typeon") {
      body.enterAt = this.time - ENTRANCE_SECONDS;
      body.opacity = 1;
      body.blur = 0;
    }
    body.px = body.x;
    body.py = body.y;
    body.supported = false;
    this.pointer = { x, y, active: true };
    this.canvas.style.cursor = "grabbing";
    this.renderNow();
    return true;
  }

  pointerMove(x: number, y: number, pointerId: number) {
    this.pointer = { x, y, active: true };
    const drag = this.drag;
    if (!drag || drag.pointerId !== pointerId) {
      const hit = this.hitTest(x, y);
      this.canvas.style.cursor = hit ? "grab" : "default";
      return;
    }
    drag.samples.push({ t: performance.now(), x, y });
    const cutoff = performance.now() - 140;
    while (drag.samples.length > 2 && drag.samples[0].t < cutoff) drag.samples.shift();
    drag.targetAngle = clamp(
      drag.startAngle + (x - drag.startX) * 0.0045,
      drag.startAngle - 0.6,
      drag.startAngle + 0.6,
    );
    if (this.paused) {
      const body = drag.body;
      body.x = clamp(x - drag.offsetX, 0, this.width);
      body.y = clamp(y - drag.offsetY, 0, this.floorY);
      body.angle += shortestAngle(drag.targetAngle - body.angle) * 0.5;
      body.px = body.x;
      body.py = body.y;
      body.pa = body.angle;
      this.renderNow();
    }
  }

  pointerUp(pointerId: number) {
    const drag = this.drag;
    this.pointer.active = false;
    if (!drag || drag.pointerId !== pointerId) return;
    const samples = drag.samples;
    const last = samples[samples.length - 1];
    const first = samples[0];
    const elapsed = Math.max(16, last.t - first.t) / 1000;
    const vx = clamp((last.x - first.x) / elapsed, -2200, 2200);
    const vy = clamp((last.y - first.y) / elapsed, -2200, 2200);
    const body = drag.body;
    body.held = false;
    if (!this.paused) {
      setVelocity(body, vx, vy, 1 / 120);
      body.pa = body.angle - clamp(vx * 0.00012, -0.12, 0.12);
    } else {
      body.px = body.x;
      body.py = body.y;
      body.pa = body.angle;
    }
    body.ax = 0;
    body.ay = 0;
    this.drag = null;
    this.canvas.style.cursor = "grab";
    if (this.paused) this.renderNow();
  }

  pointerCancel() {
    const drag = this.drag;
    if (drag) {
      drag.body.held = false;
      drag.body.px = drag.body.x;
      drag.body.py = drag.body.y;
    }
    this.drag = null;
    this.pointer.active = false;
    this.canvas.style.cursor = "grab";
  }

  pointerLeave() {
    if (!this.drag) {
      this.pointer.active = false;
      this.canvas.style.cursor = "default";
    }
  }

  private hitTest(x: number, y: number): GlyphBody | null {
    let best: GlyphBody | null = null;
    let bestY = -Infinity;
    for (const body of this.bodies) {
      const dx = x - body.x;
      const dy = y - body.y;
      const cos = Math.cos(-body.angle);
      const sin = Math.sin(-body.angle);
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;
      const pad = 6;
      if (
        Math.abs(localX) <= (body.w * body.scale) / 2 + pad &&
        Math.abs(localY) <= (body.h * body.scale) / 2 + pad
      ) {
        if (body.y > bestY) {
          best = body;
          bestY = body.y;
        }
      }
    }
    return best;
  }

  /* ───────── simulation ───────── */

  frame(dt: number) {
    if (this.disposed) return;
    const step = clamp(dt, 0, 1 / 20);
    if (this.ready && !this.paused) {
      this.time += step;
      this.simulate(step);
    }
    this.renderNow();
  }

  private simulate(dt: number) {
    if (!this.layout || this.bodies.length === 0) return;
    const config = this.config;
    const behavior = config.behavior;
    const gravity = behavior === "drop" ? gravityAccel(config.gravity) : 0;
    const bounce = bounceFactor(config.bounce);
    const stiffness = springRate(config.stiffness);
    const damping = dampingRate(config.damping);
    const wind = windStrength(config.wind);
    const ring = ringTargets(
      this.bodies.length,
      this.width,
      this.height,
      this.time * ORBIT_SPEED,
    );
    const pushRadius = Math.max(88, this.fontSize * 0.85);
    const pushStrength = 760;

    for (const [index, body] of this.bodies.entries()) {
      const targetScale = behavior === "orbit" ? this.orbitScale : 1;
      body.targetScale = targetScale;
      body.scale += (targetScale - body.scale) * Math.min(1, dt * 6);
      if (!Number.isFinite(body.scale) || body.scale <= 0) body.scale = 1;

      if (this.drag && this.drag.body === body) {
        const drag = this.drag;
        const targetX = clamp(this.pointer.x, 0, this.width);
        const targetY = clamp(this.pointer.y, 0, this.floorY);
        const follow = Math.min(1, dt * 24);
        body.x += (targetX - drag.offsetX - body.x) * follow;
        body.y += (targetY - drag.offsetY - body.y) * follow;
        body.angle += shortestAngle(drag.targetAngle - body.angle) * Math.min(1, dt * 12);
        body.px = body.x;
        body.py = body.y;
        body.pa = body.angle;
        continue;
      }

      if (body.hold) {
        if (behavior === "drop" && this.time >= body.releaseAt) {
          body.hold = false;
        } else {
          body.px = body.x;
          body.py = body.y;
          body.pa = body.angle;
          continue;
        }
      }

      body.ax = 0;
      body.ay = 0;
      body.torque = 0;

      const pushed = this.pointer.active
        ? pushAccel(
            body.x,
            body.y,
            this.pointer.x,
            this.pointer.y,
            pushRadius,
            pushStrength,
          )
        : { ax: 0, ay: 0 };
      const pushScale = behavior === "drop" ? 0.55 : 1;
      body.ax += pushed.ax * pushScale;
      body.ay += pushed.ay * pushScale;

      if (behavior === "spring") {
        const bobX = Math.sin(this.time * 1.6 + body.phase) * 2.4;
        const bobY = Math.cos(this.time * 1.25 + body.phase * 1.3) * 1.8;
        const pull = springAccel(
          body.x,
          body.y,
          body.restX + bobX,
          body.restY + bobY,
          stiffness,
        );
        body.ax += pull.ax;
        body.ay += pull.ay;
        body.angle += shortestAngle(-body.angle) * Math.min(1, dt * 3.2);
        body.pa = body.angle;
      } else if (behavior === "wind") {
        const gust = windAccel(body.x, body.y, this.time, wind, body.phase);
        const pull = springAccel(
          body.x,
          body.y,
          body.restX,
          body.restY,
          stiffness * 0.3,
        );
        body.ax += pull.ax + gust.ax;
        body.ay += pull.ay + gust.ay;
        const lean =
          clamp(gust.ax / 2600, -0.24, 0.24) +
          Math.sin(this.time * 1.1 + body.phase) * 0.035;
        body.angle += (lean - body.angle) * Math.min(1, dt * 3.2);
        body.pa = body.angle;
        body.torque += Math.sin(this.time * 0.9 + body.phase * 2) * wind * 2.4;
      } else if (behavior === "orbit") {
        const point = ring[index];
        if (point) {
          const pull = springAccel(
            body.x,
            body.y,
            point.x,
            point.y,
            stiffness * 1.45,
          );
          body.ax += pull.ax;
          body.ay += pull.ay;
          const delta = shortestAngle(point.angle - body.angle);
          body.angle += delta * Math.min(1, dt * 4.5);
          body.pa = body.angle;
        }
      } else if (behavior === "typeon") {
        const progress = clamp(
          (this.time - body.enterAt) / ENTRANCE_SECONDS,
          0,
          1,
        );
        if (progress < 1) {
          const pose = entrancePose(
            body.variant,
            progress,
            { x: body.restX, y: body.restY, w: body.w, h: body.h },
            this.fontSize,
          );
          body.held = true;
          body.x = pose.x;
          body.y = pose.y;
          body.angle = pose.angle;
          body.scale = pose.scale;
          body.opacity = pose.alpha;
          body.blur = pose.blur;
          body.px = body.x;
          body.py = body.y;
          body.pa = body.angle;
          continue;
        }
        body.held = false;
        body.opacity = 1;
        body.blur = 0;
        const pull = springAccel(
          body.x,
          body.y,
          body.restX,
          body.restY,
          stiffness * 0.9,
        );
        body.ax += pull.ax;
        body.ay += pull.ay;
      } else if (behavior === "drop") {
        const settle = smoothstep(2.4, 3.6, this.time);
        body.ax += Math.sin(this.time * 0.6 + body.phase) * 9 * settle;
      }
    }

    stepWorld(
      this.bodies,
      {
        gravity,
        bounce,
        damping: behavior === "drop" ? damping * 0.22 : damping,
        angularDamping: behavior === "drop" ? 1.8 : 1.1,
        floor: behavior === "orbit" ? this.height + 1000 : this.floorY,
        left: this.marginX,
        right: this.width - this.marginX,
        maxSpeed: 3000,
        maxAngular: 15,
        iterations: 2,
        contacts: behavior === "drop",
      },
      dt,
    );
  }

  renderNow() {
    const ctx = this.ctx;
    if (!ctx) return;
    this.draw(ctx, this.width, this.height, this.dpr, { live: true });
    if (!this.firstPaint && this.ready) {
      this.firstPaint = true;
      this.onFirstPaint?.();
    }
  }

  poster(scale = 2): HTMLCanvasElement | null {
    if (typeof document === "undefined" || this.width < 2) return null;
    const targetW = clamp(Math.round(this.width * scale), 640, 3200);
    const pixelScale = targetW / this.width;
    const targetH = Math.round(this.height * pixelScale);
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    this.draw(ctx, this.width, this.height, pixelScale, {
      transparent: this.config.transparent,
    });
    return canvas;
  }

  /* ───────── drawing ───────── */

  private makeGrainTile(): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;
    const tile = document.createElement("canvas");
    tile.width = 128;
    tile.height = 128;
    const ctx = tile.getContext("2d");
    if (!ctx) return null;
    const image = ctx.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) {
      const value = Math.floor(hashUnit(i * 1.7 + 0.3) * 255);
      image.data[i * 4] = value;
      image.data[i * 4 + 1] = value;
      image.data[i * 4 + 2] = value;
      image.data[i * 4 + 3] = 20;
    }
    ctx.putImageData(image, 0, 0);
    return tile;
  }

  private draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    pixelScale: number,
    options: DrawOptions,
  ) {
    if (width < 2 || height < 2) return;
    const transparent = options.transparent === true;
    ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (transparent) {
      ctx.clearRect(0, 0, width, height);
    } else {
      this.drawBackground(ctx, width, height, options.live === true && pixelScale === this.dpr);
    }

    if (!transparent && !this.paused && this.config.behavior === "drop") {
      this.drawGhostLayout(ctx);
    }

    if (!transparent && this.config.behavior === "drop") {
      this.drawFloor(ctx, width);
    }

    if (this.bodies.length === 0) {
      this.drawEmptyState(ctx, width, height);
    }

    const sorted = this.bodies.slice().sort((a, b) => a.y - b.y);
    for (const body of sorted) {
      this.drawGlyph(ctx, body, transparent);
    }

    if (!transparent) this.drawMarks(ctx, width, height);
  }

  private drawBackground(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    useCache: boolean,
  ) {
    const theme = this.theme;
    const key = `${Math.round(width)}x${Math.round(height)}@${this.dpr}:${theme.id}`;
    if (useCache && this.background && this.backgroundKey === key) {
      ctx.drawImage(this.background, 0, 0, width, height);
      return;
    }
    if (useCache) {
      const cache = document.createElement("canvas");
      cache.width = Math.round(width * this.dpr);
      cache.height = Math.round(height * this.dpr);
      const cacheCtx = cache.getContext("2d");
      if (cacheCtx) {
        cacheCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.paintBackground(cacheCtx, width, height);
        this.background = cache;
        this.backgroundKey = key;
        ctx.drawImage(cache, 0, 0, width, height);
        return;
      }
    }
    this.paintBackground(ctx, width, height);
  }

  private paintBackground(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
  ) {
    const theme = this.theme;
    const gradient = ctx.createLinearGradient(0, 0, width * 0.35, height);
    gradient.addColorStop(0, theme.bg2);
    gradient.addColorStop(0.55, theme.bg);
    gradient.addColorStop(1, theme.bg);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const gap = clamp(Math.round(width / 46), 18, 34);
    ctx.fillStyle = theme.grid;
    for (let y = gap; y < height; y += gap) {
      for (let x = gap; x < width; x += gap) {
        ctx.beginPath();
        ctx.arc(x, y, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sunX = width * 0.775;
    const sunY = height * 0.285;
    const sunR = Math.min(width, height) * 0.255;
    ctx.save();
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = theme.signal;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = theme.ink;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR + 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (this.grainTile) {
      const pattern = ctx.createPattern(this.grainTile, "repeat");
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    const vignette = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.24,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.76,
    );
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.13)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  private drawFloor(ctx: CanvasRenderingContext2D, width: number) {
    const margin = clamp(width * 0.055, 18, 44);
    ctx.save();
    ctx.strokeStyle = this.theme.ink;
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(margin, this.floorY + 0.5);
    ctx.lineTo(width - margin, this.floorY + 0.5);
    ctx.stroke();
    ctx.globalAlpha = 0.4;
    for (let x = margin; x <= width - margin; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, this.floorY + 1);
      ctx.lineTo(x, this.floorY + 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGhostLayout(ctx: CanvasRenderingContext2D) {
    if (!this.layout) return;
    ctx.save();
    ctx.globalAlpha = 0.085;
    ctx.fillStyle = this.theme.ink;
    ctx.font = this.fontForBody(this.fontSize);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const glyph of this.layout.glyphs) {
      ctx.fillText(glyph.text, glyph.x, glyph.y);
    }
    ctx.restore();
  }

  private drawEmptyState(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
  ) {
    const theme = this.theme;
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = theme.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = this.fontForBody(Math.min(72, width * 0.1));
    ctx.fillText("TYPE SOMETHING", width / 2, height / 2);
    ctx.restore();
  }

  private drawGlyph(
    ctx: CanvasRenderingContext2D,
    body: GlyphBody,
    transparent: boolean,
  ) {
    if (body.text.trim().length === 0) return;
    if (body.opacity <= 0.01) return;
    const size = this.fontSize;
    const theme = this.theme;
    const held = this.drag?.body === body;

    ctx.save();
    ctx.globalAlpha = clamp(body.opacity, 0, 1);
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    ctx.scale(body.scale, body.scale);
    ctx.font = this.fontForBody(size);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (held) {
      ctx.save();
      ctx.fillStyle = theme.signal;
      const padX = size * 0.1;
      const padY = size * 0.07;
      this.roundRect(
        ctx,
        -body.w / 2 - padX,
        -body.h / 2 - padY,
        body.w + padX * 2,
        body.h + padY * 2,
        size * 0.1,
      );
      ctx.fill();
      ctx.restore();
    }

    if (body.blur > 0.4) {
      ctx.save();
      ctx.globalAlpha *= 0.45;
      ctx.filter = `blur(${Math.min(18, body.blur)}px)`;
      ctx.fillStyle = theme.ink;
      ctx.fillText(body.text, 0, 0);
      ctx.filter = "none";
      ctx.restore();
    }

    const shade = size * 0.036;
    if (!transparent) {
      ctx.fillStyle = theme.shade;
      ctx.fillText(body.text, shade * 0.4, shade * 0.9);
    }
    ctx.fillStyle = theme.accent;
    ctx.fillText(body.text, shade * 0.18, shade * 0.55);
    ctx.fillStyle = theme.ink;
    ctx.fillText(body.text, 0, 0);
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  private drawMarks(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
  ) {
    const theme = this.theme;
    const margin = this.marginX;
    const top = clamp(height * 0.055, 20, 34);
    const small = width < 520 ? 9 : 10;
    const gap = 1.8;
    ctx.save();
    ctx.fillStyle = theme.ink;
    ctx.globalAlpha = 0.72;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `900 ${small}px "${SANS_FAMILY}", ${FALLBACK}`;
    this.tracked(ctx, "KINETIC TYPE", margin, top, gap);
    const labelWidth = this.trackedWidth(ctx, "KINETIC TYPE", gap);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(margin + labelWidth + 10, top - small * 0.7, small * 0.7, small * 0.7);
    ctx.globalAlpha = 0.72;
    this.tracked(ctx, "LAB / 002", margin + labelWidth + 10 + small * 1.6, top, gap);

    ctx.textAlign = "right";
    this.tracked(
      ctx,
      behaviorLabel(this.config.behavior).toUpperCase(),
      width - margin,
      top,
      gap,
    );

    ctx.textAlign = "left";
    ctx.globalAlpha = 0.6;
    this.tracked(
      ctx,
      width < 520 ? "DRAG A LETTER" : "DRAG A LETTER · THROW IT",
      margin,
      height - top + 4,
      gap,
    );

    if (this.config.behavior === "drop") {
      ctx.globalAlpha = 0.46;
      this.tracked(ctx, "FLOOR / 0", margin, this.floorY + 17, gap);
    }

    ctx.textAlign = "right";
    const right =
      width < 430
        ? `${this.bodies.length} GLYPHS`
        : `${this.bodies.length} GLYPHS · BODY VERLET`;
    this.tracked(ctx, right, width - margin, height - top + 4, gap);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = theme.ink;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1;
    const arm = clamp(width * 0.018, 8, 14);
    const pads: [number, number, number, number][] = [
      [margin * 0.5, top * 0.55, 1, 1],
      [width - margin * 0.5, top * 0.55, -1, 1],
      [margin * 0.5, height - top * 0.55, 1, -1],
      [width - margin * 0.5, height - top * 0.55, -1, -1],
    ];
    for (const [x, y, dx, dy] of pads) {
      ctx.beginPath();
      ctx.moveTo(x, y + arm * dy);
      ctx.lineTo(x, y);
      ctx.lineTo(x + arm * dx, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private tracked(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    extra: number,
  ) {
    const align = ctx.textAlign;
    const width = this.trackedWidth(ctx, text, extra);
    const start = align === "right" ? x - width : align === "center" ? x - width / 2 : x;
    ctx.save();
    ctx.textAlign = "left";
    let cursor = start;
    for (const character of text) {
      ctx.fillText(character, cursor, y);
      cursor += ctx.measureText(character).width + extra;
    }
    ctx.restore();
  }

  private trackedWidth(ctx: CanvasRenderingContext2D, text: string, extra: number) {
    let total = 0;
    for (const character of text) total += ctx.measureText(character).width + extra;
    return Math.max(0, total - extra);
  }
}
