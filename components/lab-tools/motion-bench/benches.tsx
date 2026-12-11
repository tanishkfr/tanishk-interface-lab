"use client";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { BenchId, Frame } from "./model";
import type { MotionCurve } from "./curve";
import { linearEasingAt } from "./linear";

export type BenchRenderer = (frame: Frame) => void;
export type BenchRegister = (renderer: BenchRenderer) => () => void;

type BenchProps = {
  side: "a" | "b";
  curve: MotionCurve;
  register: BenchRegister;
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function usePlayer(
  side: "a" | "b",
  register: BenchRegister,
  draw: (p: number, t: number, wall: number) => void,
) {
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  });
  useEffect(
    () =>
      register((frame) =>
        drawRef.current(frame[side].p, frame[side].t, frame.wall),
      ),
    [register, side],
  );
}

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/* ───────────────────────────── sheet ───────────────────────────── */

function SheetBench({ side, register }: BenchProps) {
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLSpanElement>(null);
  usePlayer(side, register, (p) => {
    const lift = clamp01(p);
    const y = (1 - lift) * 108;
    if (sheet.current) sheet.current.style.transform = `translate3d(0, ${y.toFixed(2)}%, 0)`;
    if (scrim.current) scrim.current.style.opacity = (lift * 0.42).toFixed(3);
    if (handle.current) handle.current.style.opacity = String(0.35 + lift * 0.65);
  });
  return (
    <div className="mb-window mb-sheet-demo">
      <div className="mb-win-head">
        <span className="mb-avatar" />
        <span className="mb-win-title">Library</span>
        <span className="mb-win-pill">24 tracks</span>
      </div>
      <div className="mb-track-list" aria-hidden="true">
        <div className="mb-track is-on">
          <span className="mb-art mb-art--a" />
          <span className="mb-track-lines">
            <i style={{ width: "62%" }} />
            <i style={{ width: "38%" }} />
          </span>
          <span className="mb-eq"><i /><i /><i /></span>
        </div>
        <div className="mb-track">
          <span className="mb-art mb-art--b" />
          <span className="mb-track-lines">
            <i style={{ width: "54%" }} />
            <i style={{ width: "44%" }} />
          </span>
        </div>
      </div>
      <div className="mb-sheet-scrim" ref={scrim} />
      <div className="mb-sheet" ref={sheet}>
        <span className="mb-sheet-grip" ref={handle} />
        <div className="mb-sheet-title">
          <strong>Share this track</strong>
          <span>4.2 MB · lossless</span>
        </div>
        <div className="mb-sheet-actions">
          {["Copy link", "Message", "AirDrop", "Save"].map((label, i) => (
            <span className="mb-sheet-act" key={label}>
              <span className="mb-act-icon">
                {i === 0 ? <Svg><path d="M7 6h8v9H5V6" /><path d="M10 3v7M7.5 5.5 10 3l2.5 2.5" /></Svg>
                  : i === 1 ? <Svg><path d="M3 5h14v9H8l-4 3v-3H3z" /></Svg>
                  : i === 2 ? <Svg><path d="M10 13V4M6.5 7 10 3.5 13.5 7" /><path d="M4 11v5h12v-5" /></Svg>
                  : <Svg><path d="M4 10h12M4 6h12M4 14h8" /></Svg>}
              </span>
              <span>{label}</span>
            </span>
          ))}
        </div>
        <div className="mb-sheet-rows">
          <span><i>Add to queue</i><em>Next</em></span>
          <span><i>Go to album</i><em>Night Shift</em></span>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── press ───────────────────────────── */

function PressBench({ side, register }: BenchProps) {
  const button = useRef<HTMLDivElement>(null);
  const ripple = useRef<HTMLSpanElement>(null);
  const check = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  usePlayer(side, register, (p) => {
    const q = clamp01(p);
    const scale = 0.94 + q * 0.06;
    if (button.current) button.current.style.transform = `scale(${scale.toFixed(4)})`;
    if (ripple.current) {
      ripple.current.style.transform = `scale(${(1 + q * 0.55).toFixed(3)})`;
      ripple.current.style.opacity = String((1 - q) * 0.45);
    }
    if (check.current) {
      check.current.style.opacity = String(clamp01((q - 0.45) / 0.3));
      check.current.style.transform = `scale(${(0.7 + clamp01((q - 0.45) / 0.3) * 0.3).toFixed(3)})`;
    }
    if (label.current) label.current.textContent = q > 0.55 ? "Published" : "Publish changes";
  });
  return (
    <div className="mb-card mb-press-demo">
      <div className="mb-card-eyebrow">Release 4.2</div>
      <div className="mb-press-copy">
        <strong>Ready to ship</strong>
        <span>Three changes, one review.</span>
      </div>
      <div className="mb-press-row">
        <div className="mb-press-btn" ref={button}>
          <span className="mb-press-ripple" ref={ripple} />
          <span className="mb-press-check" ref={check}><Svg><path d="M4 10.5 8 14l8-9" /></Svg></span>
          <span className="mb-press-label" ref={label}>Publish changes</span>
        </div>
        <span className="mb-press-note">⌘ ↵</span>
      </div>
    </div>
  );
}

/* ───────────────────────────── toggle ───────────────────────────── */

function ToggleBench({ side, register }: BenchProps) {
  const knob = useRef<HTMLSpanElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const state = useRef<HTMLSpanElement>(null);
  usePlayer(side, register, (p) => {
    const q = clamp01(p);
    if (knob.current) knob.current.style.transform = `translate3d(${(q * 20).toFixed(2)}px, 0, 0)`;
    if (fill.current) fill.current.style.transform = `scaleX(${q.toFixed(3)})`;
    if (state.current) state.current.textContent = q > 0.5 ? "On" : "Off";
  });
  return (
    <div className="mb-card mb-toggle-demo">
      <div className="mb-card-eyebrow">Playback</div>
      <div className="mb-setting-row">
        <span className="mb-setting-copy">
          <strong>Spatial audio</strong>
          <span>Head tracking for supported devices</span>
        </span>
        <span className="mb-switch" role="presentation">
          <span className="mb-switch-fill" ref={fill} />
          <span className="mb-switch-knob" ref={knob} />
        </span>
        <span className="mb-switch-state" ref={state}>Off</span>
      </div>
      <div className="mb-setting-row is-muted">
        <span className="mb-setting-copy">
          <strong>Crossfade</strong>
          <span>Overlap tracks for 8 seconds</span>
        </span>
        <span className="mb-mini-bar"><i /></span>
      </div>
    </div>
  );
}

/* ─────────────────────────── card reorder ─────────────────────────── */

const QUEUE = [
  { id: "type", label: "Type scale", meta: "04 tokens" },
  { id: "color", label: "Color ramp", meta: "11 steps" },
  { id: "space", label: "Space grid", meta: "8pt" },
  { id: "motion", label: "Motion set", meta: "03 curves" },
];
const ROW_STEP = 46;
const SHUFFLE: Record<string, number> = { type: 2, color: 0, space: 3, motion: 1 };

function ReorderBench({ side, register }: BenchProps) {
  const nodes = useRef<Record<string, HTMLDivElement | null>>({});
  const state = useRef({
    start: { ...SHUFFLE } as Record<string, number>,
    target: { type: 0, color: 1, space: 2, motion: 3 } as Record<string, number>,
    lastT: -1,
  });

  const place = (positions: Record<string, number>, lift: number, lead: string) => {
    for (const item of QUEUE) {
      const el = nodes.current[item.id];
      if (!el) continue;
      const y = positions[item.id] * ROW_STEP;
      const active = item.id === lead ? lift : 0;
      el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${(1 + active * 0.035).toFixed(4)})`;
      el.style.zIndex = active > 0.02 ? "3" : "1";
      el.style.boxShadow = active > 0.02 ? "0 18px 34px -18px rgba(0,0,0,.8)" : "none";
    }
  };

  usePlayer(side, register, (p, t) => {
    const s = state.current;
    if (t < s.lastT - 0.5) {
      // a new pass: finish from where we were, then rotate the targets
      s.start = { ...s.target };
      const next: Record<string, number> = {};
      for (const item of QUEUE) next[item.id] = (s.target[item.id] + 1) % QUEUE.length;
      s.target = next;
    }
    s.lastT = t;
    const q = p;
    const positions: Record<string, number> = {};
    for (const item of QUEUE) {
      positions[item.id] = s.start[item.id] + (s.target[item.id] - s.start[item.id]) * q;
    }
    // the card that travels furthest gets the lift, so the motion reads
    let lead = "";
    let distance = 0;
    for (const item of QUEUE) {
      const d = Math.abs(s.target[item.id] - s.start[item.id]);
      if (d > distance) {
        distance = d;
        lead = item.id;
      }
    }
    const lift = Math.sin(Math.min(1, Math.max(0, q)) * Math.PI);
    place(positions, lift, lead);
  });

  return (
    <div className="mb-queue">
      <div className="mb-queue-head">
        <span>Queue</span>
        <span>{QUEUE.length} items</span>
      </div>
      <div className="mb-queue-list">
        {QUEUE.map((item) => (
          <div
            className={`mb-queue-card mb-queue-card--${item.id}`}
            key={item.id}
            data-card={item.id}
            style={{ ["--mb-slot" as string]: SHUFFLE[item.id] } as CSSProperties}
            ref={(el) => {
              nodes.current[item.id] = el;
            }}
          >
            <span className="mb-queue-handle" aria-hidden="true">⠿</span>
            <span className="mb-queue-swatch" />
            <span className="mb-queue-copy">
              <strong>{item.label}</strong>
              <em>{item.meta}</em>
            </span>
            <span className="mb-queue-dots" aria-hidden="true">···</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ──────────────────────────── modal ──────────────────────────── */

function ModalBench({ side, register }: BenchProps) {
  const scrim = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  usePlayer(side, register, (p) => {
    const q = clamp01(p);
    if (scrim.current) scrim.current.style.opacity = (q * 0.62).toFixed(3);
    if (dialog.current) {
      dialog.current.style.opacity = String(clamp01(q * 2.2));
      dialog.current.style.transform = `translate3d(0, ${((1 - q) * 10).toFixed(2)}px, 0) scale(${(0.9 + q * 0.1).toFixed(4)})`;
    }
  });
  return (
    <div className="mb-window mb-modal-demo">
      <div className="mb-win-head">
        <span className="mb-win-title">Workspace</span>
        <span className="mb-win-pill">Draft</span>
      </div>
      <div className="mb-modal-lines" aria-hidden="true">
        <span style={{ width: "72%" }} />
        <span style={{ width: "46%" }} />
        <span style={{ width: "58%" }} />
      </div>
      <div className="mb-modal-grid" aria-hidden="true">
        <span /><span /><span />
      </div>
      <div className="mb-modal-scrim" ref={scrim} />
      <div className="mb-dialog-wrap">
        <div className="mb-dialog" ref={dialog}>
          <div className="mb-dialog-icon"><Svg><path d="M10 3v4M10 13v1.5M3 10h4M13 10h1.5" /><circle cx="10" cy="10" r="2.4" /></Svg></div>
          <strong>Publish this version?</strong>
          <p>Everyone with the link will see the new draft. You can restore the previous one for 30 days.</p>
          <div className="mb-dialog-actions">
            <span className="mb-dialog-cancel">Cancel</span>
            <span className="mb-dialog-ok">Publish</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────── toast ──────────────────────────── */

function ToastBench({ side, register }: BenchProps) {
  const toast = useRef<HTMLDivElement>(null);
  usePlayer(side, register, (p) => {
    const q = p;
    if (toast.current) {
      toast.current.style.opacity = String(clamp01(q * 1.8));
      toast.current.style.transform = `translate3d(0, ${((1 - q) * 34).toFixed(2)}px, 0) scale(${(0.96 + q * 0.04).toFixed(4)})`;
    }
  });
  return (
    <div className="mb-window mb-toast-demo">
      <div className="mb-win-head">
        <span className="mb-win-title">Deploys</span>
        <span className="mb-win-pill is-live"><i /> Live</span>
      </div>
      <div className="mb-toast-chart" aria-hidden="true">
        {[38, 56, 44, 72, 60, 84, 66, 92, 74, 88, 62, 80].map((h, i) => (
          <span key={i} style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="mb-toast-bar">
        <span className="mb-toast-dot" />
        <span>production · main</span>
        <span>2m ago</span>
      </div>
      <div className="mb-toast" ref={toast} role="presentation">
        <span className="mb-toast-icon"><Svg><path d="M4 10.5 8 14l8-9" /></Svg></span>
        <span className="mb-toast-copy">
          <strong>Project published</strong>
          <em>12 pages rebuilt in 4.1s</em>
        </span>
        <span className="mb-toast-undo">Undo</span>
      </div>
    </div>
  );
}

/* ─────────────────────────── counter ─────────────────────────── */

const NUMBER = new Intl.NumberFormat("en-US");
const BAR_HEIGHTS = [34, 52, 44, 66, 58, 78, 64, 88, 72, 96];

function CounterBench({ side, register }: BenchProps) {
  const value = useRef<HTMLSpanElement>(null);
  const badge = useRef<HTMLSpanElement>(null);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  usePlayer(side, register, (p) => {
    const q = Math.max(0, p);
    if (value.current) value.current.textContent = NUMBER.format(Math.round(12480 * q));
    if (badge.current) {
      badge.current.style.opacity = String(clamp01(q * 3));
      badge.current.style.transform = `translate3d(0, ${((1 - clamp01(q * 3)) * 6).toFixed(2)}px, 0)`;
    }
    for (let i = 0; i < bars.current.length; i++) {
      const bar = bars.current[i];
      if (!bar) continue;
      const local = clamp01((q - i * 0.035) / 0.7);
      bar.style.transform = `scaleY(${Math.max(0.04, local).toFixed(3)})`;
    }
  });
  return (
    <div className="mb-card mb-counter-demo">
      <div className="mb-counter-top">
        <span className="mb-card-eyebrow">Weekly installs</span>
        <span className="mb-badge" ref={badge}>+18.2%</span>
      </div>
      <div className="mb-counter-value">
        <span ref={value}>0</span>
        <em>installs</em>
      </div>
      <div className="mb-counter-bars" aria-hidden="true">
        {BAR_HEIGHTS.map((h, i) => (
          <span
            key={i}
            ref={(el) => {
              bars.current[i] = el;
            }}
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
      <div className="mb-counter-foot">
        <span>Last 7 days</span>
        <span>Updated now</span>
      </div>
    </div>
  );
}

/* ───────────────────────────── drag ───────────────────────────── */

const SLOT = 48;
const SLOTS = [-96, -48, 0, 48, 96];

function DragBench({ side, curve, register }: BenchProps) {
  const card = useRef<HTMLDivElement>(null);
  const base = useRef(0);
  const interacted = useRef(false);
  const dragging = useRef(false);
  const anim = useRef<Animation | null>(null);
  const start = useRef({ x: 0, base: 0 });
  const lastMove = useRef({ x: 0, t: 0 });
  const velocity = useRef(0);
  const lastWall = useRef(0);
  const curveRef = useRef(curve);
  useEffect(() => {
    curveRef.current = curve;
  });
  useEffect(() => () => anim.current?.cancel(), []);

  const paint = () => {
    if (card.current) {
      card.current.style.transform = `translate3d(${base.current.toFixed(2)}px, 0, 0) rotate(${(base.current * 0.018).toFixed(3)}deg)`;
    }
  };

  usePlayer(side, register, (p, _t, wall) => {
    if (wall < lastWall.current - 1) {
      lastWall.current = wall;
      if (interacted.current) {
        interacted.current = false;
        anim.current?.cancel();
      }
    } else {
      lastWall.current = wall;
    }
    if (interacted.current || dragging.current || anim.current) return;
    const x = (1 - Math.max(0, p)) * 96;
    base.current = x;
    paint();
  });

  const release = (v: number) => {
    const c = curveRef.current;
    const projected = base.current + v * 110;
    const target = SLOTS.reduce((best, slot) =>
      Math.abs(slot - projected) < Math.abs(best - projected) ? slot : best,
    );
    const distance = Math.abs(target - base.current);
    const duration = Math.max(160, c.durationMs * (0.55 + (distance / 192) * 0.45));
    const from = base.current;
    const el = card.current;
    if (!el) return;
    anim.current?.cancel();
    if (Math.abs(target - from) < 0.5) {
      base.current = target;
      paint();
      return;
    }
    if (typeof el.animate !== "function") {
      base.current = target;
      paint();
      return;
    }
    const animation = el.animate(
      [
        { transform: `translate3d(${from.toFixed(2)}px, 0, 0) rotate(${(from * 0.018).toFixed(3)}deg)` },
        { transform: `translate3d(${target.toFixed(2)}px, 0, 0) rotate(${(target * 0.018).toFixed(3)}deg)` },
      ],
      {
        duration,
        easing: linearEasingAt(c.normalized, 48),
        fill: "both",
      },
    );
    anim.current = animation;
    animation.onfinish = () => {
      base.current = target;
      anim.current = null;
      paint();
    };
    animation.oncancel = () => {
      anim.current = null;
    };
  };

  const settleToNearest = () => {
    release(0);
  };

  return (
    <div className="mb-card mb-drag-demo">
      <div className="mb-drag-head">
        <span className="mb-card-eyebrow">Shelf</span>
        <span className="mb-drag-hint">Drag, flick, release</span>
      </div>
      <div className="mb-shelf">
        <div className="mb-shelf-slots" aria-hidden="true">
          {SLOTS.map((x) => (
            <span key={x} style={{ transform: `translate3d(${x}px, 0, 0)` }} />
          ))}
        </div>
        <div
          className="mb-drag-card"
          ref={card}
          tabIndex={0}
          role="button"
          aria-label="Throwable card. Drag and release, or use the left and right arrow keys and Enter."
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragging.current = true;
            interacted.current = true;
            anim.current?.cancel();
            start.current = { x: e.clientX, base: base.current };
            lastMove.current = { x: e.clientX, t: performance.now() };
            velocity.current = 0;
          }}
          onPointerMove={(e) => {
            if (!dragging.current) return;
            const now = performance.now();
            const dt = Math.max(1, now - lastMove.current.t);
            velocity.current = (e.clientX - lastMove.current.x) / dt;
            lastMove.current = { x: e.clientX, t: now };
            base.current = Math.max(-132, Math.min(132, start.current.base + (e.clientX - start.current.x)));
            paint();
          }}
          onPointerUp={() => {
            if (!dragging.current) return;
            dragging.current = false;
            release(velocity.current);
          }}
          onPointerCancel={() => {
            dragging.current = false;
            release(0);
          }}
          onKeyDown={(e) => {
            const nudge = e.shiftKey ? SLOT : SLOT / 2;
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              interacted.current = true;
              anim.current?.cancel();
              base.current = Math.max(-132, Math.min(132, base.current + (e.key === "ArrowLeft" ? -nudge : nudge)));
              paint();
            } else if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              interacted.current = true;
              anim.current?.cancel();
              settleToNearest();
            }
          }}
        >
          <span className="mb-drag-glow" aria-hidden="true" />
          <span className="mb-drag-title">Night Shift</span>
          <span className="mb-drag-meta">02:14</span>
        </div>
      </div>
      <div className="mb-drag-foot">
        <span>5 slots</span>
        <span>Velocity decides the snap</span>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────── */

export function Bench(props: BenchProps & { id: BenchId }) {
  switch (props.id) {
    case "sheet":
      return <SheetBench {...props} />;
    case "press":
      return <PressBench {...props} />;
    case "toggle":
      return <ToggleBench {...props} />;
    case "reorder":
      return <ReorderBench {...props} />;
    case "modal":
      return <ModalBench {...props} />;
    case "toast":
      return <ToastBench {...props} />;
    case "counter":
      return <CounterBench {...props} />;
    case "drag":
      return <DragBench {...props} />;
  }
}
