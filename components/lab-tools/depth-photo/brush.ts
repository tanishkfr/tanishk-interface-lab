/**
 * Depth painting. The visible depth is `base` (the estimate or the sample's own map) plus a
 * float `delta` of brush edits, clamped to 0..255. Keeping edits apart lets Erase put the
 * estimate back, and lets the estimate be recomputed without losing the paint.
 */
import { boxBlur, rectClamp, rectUnion, type Rect } from "./depth.ts";

export type BrushMode = "near" | "far" | "smooth" | "erase";

export interface DepthField {
  w: number;
  h: number;
  base: Uint8Array;
  delta: Float32Array;
  /** What the renderer sees: clamp(base + delta). */
  final: Uint8Array;
}

/** Share of the way toward the target that one stamp at full strength moves a pixel. */
export const FLOW = 0.14;
/** The first stamp of a stroke is stronger so a single click reads. */
export const FIRST_STAMP_BOOST = 3;
/** Distance between stamps as a fraction of the radius. */
export const SPACING = 0.18;

export function createField(base: Uint8Array, w: number, h: number): DepthField {
  const f: DepthField = {
    w,
    h,
    base,
    delta: new Float32Array(w * h),
    final: new Uint8Array(base),
  };
  return f;
}

export function setBase(f: DepthField, base: Uint8Array) {
  f.base = base;
  recompose(f);
}

/** Recomputes `final` from `base + delta` over a rect (or everything). */
export function recompose(f: DepthField, rect?: Rect) {
  const r = rect ? rectClamp(rect, f.w, f.h) : { x0: 0, y0: 0, x1: f.w, y1: f.h };
  if (!r) return;
  for (let y = r.y0; y < r.y1; y++) {
    const row = y * f.w;
    for (let x = r.x0; x < r.x1; x++) {
      const v = f.base[row + x] + f.delta[row + x];
      f.final[row + x] = v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
    }
  }
}

/** Smooth bell: 1 at the centre, 0 at the rim, flat-ish core. `t` is distance / radius. */
export function falloff(t: number): number {
  if (t >= 1) return 0;
  const u = 1 - t * t;
  return u * u;
}

function bboxOf(f: DepthField, cx: number, cy: number, radius: number): Rect | null {
  return rectClamp(
    { x0: cx - radius, y0: cy - radius, x1: cx + radius + 1, y1: cy + radius + 1 },
    f.w,
    f.h,
  );
}

/**
 * One round dab at (cx, cy) in grid pixels. `strength` is 0..1. Returns the rect it touched,
 * or null when it landed outside the grid.
 */
export function stamp(
  f: DepthField,
  cx: number,
  cy: number,
  radius: number,
  strength: number,
  mode: BrushMode,
  boost = 1,
): Rect | null {
  radius = Math.max(1, radius);
  const box = bboxOf(f, cx, cy, radius);
  if (!box) return null;
  const s = Math.min(1, Math.max(0, strength)) * FLOW * boost;
  const { w } = f;

  if (mode === "smooth") {
    const k = Math.max(1, Math.round(radius * 0.22));
    const pad = rectClamp(
      { x0: box.x0 - k, y0: box.y0 - k, x1: box.x1 + k, y1: box.y1 + k },
      f.w,
      f.h,
    )!;
    const pw = pad.x1 - pad.x0;
    const ph = pad.y1 - pad.y0;
    const crop = new Float32Array(pw * ph);
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) crop[y * pw + x] = f.final[(pad.y0 + y) * w + pad.x0 + x];
    }
    const blurred = boxBlur(crop, pw, ph, k, 2);
    for (let y = box.y0; y < box.y1; y++) {
      for (let x = box.x0; x < box.x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const t = Math.sqrt(dx * dx + dy * dy) / radius;
        const a = Math.min(1, falloff(t) * s * 2.2);
        if (a <= 0) continue;
        const i = y * w + x;
        const cur = f.final[i];
        const target = blurred[(y - pad.y0) * pw + (x - pad.x0)];
        f.delta[i] += (target - cur) * a;
      }
    }
  } else {
    for (let y = box.y0; y < box.y1; y++) {
      for (let x = box.x0; x < box.x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const t = Math.sqrt(dx * dx + dy * dy) / radius;
        const a = Math.min(1, falloff(t) * s);
        if (a <= 0) continue;
        const i = y * w + x;
        if (mode === "erase") {
          f.delta[i] *= 1 - Math.min(1, a * 1.6);
          if (Math.abs(f.delta[i]) < 0.05) f.delta[i] = 0;
        } else {
          const cur = f.base[i] + f.delta[i];
          const target = mode === "near" ? 255 : 0;
          f.delta[i] += (target - cur) * a;
        }
      }
    }
  }
  recompose(f, box);
  return box;
}

export interface StrokeState {
  lastX: number;
  lastY: number;
  /** Distance carried over so spacing stays even across pointer events. */
  carry: number;
  started: boolean;
  dirty: Rect | null;
}

export function beginStroke(): StrokeState {
  return { lastX: 0, lastY: 0, carry: 0, started: false, dirty: null };
}

/**
 * Extends a stroke to (x, y), stamping at an even spacing along the way.
 * Returns the rect touched by this call.
 */
export function strokeTo(
  f: DepthField,
  st: StrokeState,
  x: number,
  y: number,
  radius: number,
  strength: number,
  mode: BrushMode,
): Rect | null {
  const step = Math.max(1, radius * SPACING);
  let touched: Rect | null = null;
  if (!st.started) {
    st.started = true;
    st.lastX = x;
    st.lastY = y;
    st.carry = 0;
    touched = stamp(f, x, y, radius, strength, mode, FIRST_STAMP_BOOST);
    st.dirty = rectUnion(st.dirty, touched);
    return touched;
  }
  const dx = x - st.lastX;
  const dy = y - st.lastY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return null;
  let d = step - st.carry;
  while (d <= dist) {
    const t = d / dist;
    touched = rectUnion(
      touched,
      stamp(f, st.lastX + dx * t, st.lastY + dy * t, radius, strength, mode),
    );
    d += step;
  }
  st.carry = dist - (d - step);
  st.lastX = x;
  st.lastY = y;
  st.dirty = rectUnion(st.dirty, touched);
  return touched;
}

/* ───────────── undo ───────────── */

export interface HistoryEntry {
  rect: Rect;
  before: Float32Array;
  after: Float32Array;
}

export function cropDelta(delta: Float32Array, w: number, rect: Rect): Float32Array {
  const cw = rect.x1 - rect.x0;
  const out = new Float32Array(cw * (rect.y1 - rect.y0));
  for (let y = rect.y0; y < rect.y1; y++) {
    const s = y * w + rect.x0;
    out.set(delta.subarray(s, s + cw), (y - rect.y0) * cw);
  }
  return out;
}

export function pasteDelta(delta: Float32Array, w: number, rect: Rect, data: Float32Array) {
  const cw = rect.x1 - rect.x0;
  for (let y = rect.y0; y < rect.y1; y++) {
    delta.set(data.subarray((y - rect.y0) * cw, (y - rect.y0 + 1) * cw), y * w + rect.x0);
  }
}

/** Bounded undo/redo stack of rectangular delta patches. */
export class History {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private cost = 0;
  private readonly maxFloats: number;
  constructor(maxFloats = 6_000_000) {
    this.maxFloats = maxFloats;
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }

  private weigh(e: HistoryEntry) {
    return e.before.length + e.after.length;
  }

  push(e: HistoryEntry) {
    this.undoStack.push(e);
    this.cost += this.weigh(e);
    for (const r of this.redoStack) this.cost -= this.weigh(r);
    this.redoStack = [];
    while (this.cost > this.maxFloats && this.undoStack.length > 1) {
      this.cost -= this.weigh(this.undoStack.shift()!);
    }
  }

  undo(f: DepthField): Rect | null {
    const e = this.undoStack.pop();
    if (!e) return null;
    pasteDelta(f.delta, f.w, e.rect, e.before);
    recompose(f, e.rect);
    this.redoStack.push(e);
    return e.rect;
  }

  redo(f: DepthField): Rect | null {
    const e = this.redoStack.pop();
    if (!e) return null;
    pasteDelta(f.delta, f.w, e.rect, e.after);
    recompose(f, e.rect);
    this.undoStack.push(e);
    return e.rect;
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
    this.cost = 0;
  }
}

/** Radius in grid pixels for a brush size slider value (0..1) on a grid of this width. */
export function brushRadius(size: number, gridW: number): number {
  const s = Math.min(1, Math.max(0, size));
  return Math.max(2, gridW * (0.015 + s * 0.15));
}
