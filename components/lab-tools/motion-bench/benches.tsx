"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useElementSize } from "@/components/lab-kit";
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

/** Every scene is drawn on one natural canvas, then scaled to fit its slot. */
export const SCENE_W = 320;
export const SCENE_H = 240;
const ScaleContext = createContext(1);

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
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** Scales a natural-size scene to whatever room its slot has. */
function Scene({ children, max = 1.5 }: { children: ReactNode; max?: number }) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const fit = size.width
    ? Math.min(
        max,
        Math.max(0.2, (size.width - 12) / SCENE_W),
        Math.max(0.2, (size.height - 12) / SCENE_H),
      )
    : 1;
  return (
    <div className="mb-scene-slot" ref={ref}>
      <ScaleContext.Provider value={fit}>
        <div
          className="mb-scene-fit"
          style={{
            width: SCENE_W,
            height: SCENE_H,
            transform: `translate(-50%, -50%) scale(${fit.toFixed(4)})`,
            opacity: size.width ? 1 : 0,
          }}
        >
          {children}
        </div>
      </ScaleContext.Provider>
    </div>
  );
}

/* ───────────────────────────── sheet ───────────────────────────── */

const TRACKS = [
  { title: "Night Shift", sub: "Marlowe · 3:42", tone: "a" },
  { title: "Glass Harbour", sub: "Ines Vale · 4:05", tone: "b" },
];

function SheetBench({ side, register }: BenchProps) {
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLSpanElement>(null);
  usePlayer(side, register, (p) => {
    const lift = clamp01(p);
    const y = (1 - lift) * 106;
    if (sheet.current) sheet.current.style.transform = `translate3d(0, ${y.toFixed(2)}%, 0)`;
    if (scrim.current) scrim.current.style.opacity = (lift * 0.5).toFixed(3);
    if (grip.current) grip.current.style.opacity = String(0.4 + lift * 0.6);
  });
  return (
    <div className="mb-scene">
      <div className="mb-app-head">
        <span className="mb-app-title">Library</span>
        <span className="mb-app-meta">24 tracks</span>
      </div>
      <div className="mb-rows" aria-hidden="true">
        {TRACKS.map((t) => (
          <div className="mb-row" key={t.title}>
            <span className={`mb-art mb-art--${t.tone}`} />
            <span className="mb-row-copy">
              <strong>{t.title}</strong>
              <em>{t.sub}</em>
            </span>
          </div>
        ))}
      </div>
      <div className="mb-sheet-scrim" ref={scrim} />
      <div className="mb-sheet" ref={sheet}>
        <span className="mb-sheet-grip" ref={grip} />
        <div className="mb-sheet-title">
          <strong>Share track</strong>
          <span>4.2 MB</span>
        </div>
        <div className="mb-sheet-actions">
          {["Copy link", "Message", "Save"].map((label, i) => (
            <span className="mb-sheet-act" key={label}>
              <span className="mb-act-icon">
                {i === 0 ? (
                  <Svg><path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.8-2.8a3 3 0 0 0-4.2-4.2l-.9.9" /><path d="M11.5 8.5a3 3 0 0 0-4.2 0L4.5 11.3a3 3 0 0 0 4.2 4.2l.9-.9" /></Svg>
                ) : i === 1 ? (
                  <Svg><path d="M3.5 5.5h13v8h-7l-3.5 3v-3h-2.5z" /></Svg>
                ) : (
                  <Svg><path d="M5.5 3.5h9v13L10 13.5l-4.5 3z" /></Svg>
                )}
              </span>
              <span>{label}</span>
            </span>
          ))}
        </div>
        <div className="mb-sheet-cta">Send link</div>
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
      ripple.current.style.transform = `scale(${(1 + q * 0.4).toFixed(3)})`;
      ripple.current.style.opacity = String((1 - q) * 0.5);
    }
    if (check.current) {
      check.current.style.opacity = String(clamp01((q - 0.45) / 0.3));
      check.current.style.transform = `scale(${(0.7 + clamp01((q - 0.45) / 0.3) * 0.3).toFixed(3)})`;
    }
    if (label.current) label.current.textContent = q > 0.55 ? "Published" : "Publish changes";
  });
  return (
    <div className="mb-scene mb-scene--pad">
      <div className="mb-eyebrow-sm">Release 4.2</div>
      <div className="mb-press-copy">
        <strong>Ready to ship</strong>
        <span>Three changes, one review.</span>
      </div>
      <ul className="mb-press-list" aria-hidden="true">
        <li><i />Spring tokens updated</li>
        <li><i />Sheet motion tightened</li>
      </ul>
      <div className="mb-press-row">
        <div className="mb-press-btn" ref={button}>
          <span className="mb-press-ripple" ref={ripple} />
          <span className="mb-press-check" ref={check}><Svg><path d="M4 10.5 8 14l8-9" /></Svg></span>
          <span className="mb-press-label" ref={label}>Publish changes</span>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── toggle ───────────────────────────── */

const KNOB_TRAVEL = 22;

function ToggleBench({ side, register }: BenchProps) {
  const knob = useRef<HTMLSpanElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const state = useRef<HTMLSpanElement>(null);
  usePlayer(side, register, (p) => {
    const q = clamp01(p);
    if (knob.current) knob.current.style.transform = `translate3d(${(q * KNOB_TRAVEL).toFixed(2)}px, 0, 0)`;
    if (fill.current) fill.current.style.opacity = q.toFixed(3);
    if (state.current) state.current.textContent = q > 0.5 ? "On" : "Off";
  });
  return (
    <div className="mb-scene">
      <div className="mb-app-head">
        <span className="mb-app-title">Playback</span>
        <span className="mb-app-meta">Settings</span>
      </div>
      <div className="mb-setting-row">
        <span className="mb-setting-copy">
          <strong>Spatial audio</strong>
          <span ref={state}>Off</span>
        </span>
        <span className="mb-switch" role="presentation">
          <span className="mb-switch-fill" ref={fill} />
          <span className="mb-switch-knob" ref={knob} />
        </span>
      </div>
      <div className="mb-setting-row">
        <span className="mb-setting-copy">
          <strong>Lossless</strong>
          <span>Up to 24-bit</span>
        </span>
        <span className="mb-switch is-on" role="presentation">
          <span className="mb-switch-fill" style={{ opacity: 1 }} />
          <span
            className="mb-switch-knob"
            style={{ transform: `translate3d(${KNOB_TRAVEL}px, 0, 0)` }}
          />
        </span>
      </div>
      <div className="mb-setting-row">
        <span className="mb-setting-copy">
          <strong>Crossfade</strong>
          <span>8 seconds</span>
        </span>
        <span className="mb-mini-bar"><i /></span>
      </div>
    </div>
  );
}

/* ─────────────────────────── card reorder ─────────────────────────── */

const QUEUE = [
  { id: "type", label: "Night Shift", meta: "Marlowe", dur: "3:42", tone: "a" },
  { id: "color", label: "Glass Harbour", meta: "Ines Vale", dur: "4:05", tone: "b" },
  { id: "space", label: "Slow Lantern", meta: "Quiet Hours", dur: "2:58", tone: "c" },
  { id: "motion", label: "Paper Moons", meta: "Okafor", dur: "3:21", tone: "d" },
];
const ROW_STEP = 48;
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
      el.style.setProperty("--mb-lift", active.toFixed(3));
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
    <div className="mb-scene">
      <div className="mb-app-head">
        <span className="mb-app-title">Up next</span>
        <span className="mb-app-meta">{QUEUE.length} songs</span>
      </div>
      <div className="mb-queue-list">
        {QUEUE.map((item) => (
          <div
            className="mb-queue-card"
            key={item.id}
            data-card={item.id}
            style={{
              transform: `translate3d(0, ${SHUFFLE[item.id] * ROW_STEP}px, 0)`,
            } as CSSProperties}
            ref={(el) => {
              nodes.current[item.id] = el;
            }}
          >
            <span className="mb-queue-handle" aria-hidden="true">
              <svg viewBox="0 0 10 16" width="10" height="16">
                <circle cx="3" cy="3" r="1.3" /><circle cx="7" cy="3" r="1.3" />
                <circle cx="3" cy="8" r="1.3" /><circle cx="7" cy="8" r="1.3" />
                <circle cx="3" cy="13" r="1.3" /><circle cx="7" cy="13" r="1.3" />
              </svg>
            </span>
            <span className={`mb-art mb-art--${item.tone}`} />
            <span className="mb-row-copy">
              <strong>{item.label}</strong>
              <em>{item.meta}</em>
            </span>
            <span className="mb-queue-dur">{item.dur}</span>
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
    if (scrim.current) scrim.current.style.opacity = (q * 0.55).toFixed(3);
    if (dialog.current) {
      dialog.current.style.opacity = String(clamp01(q * 2.2));
      dialog.current.style.transform = `translate3d(0, ${((1 - q) * 12).toFixed(2)}px, 0) scale(${(0.9 + q * 0.1).toFixed(4)})`;
    }
  });
  return (
    <div className="mb-scene">
      <div className="mb-app-head">
        <span className="mb-app-title">Workspace</span>
        <span className="mb-app-meta">Draft</span>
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
          <div className="mb-dialog-icon"><Svg><path d="M10 3.5v9M6.5 7 10 3.5 13.5 7" /><path d="M4 12.5v3h12v-3" /></Svg></div>
          <strong>Publish this version?</strong>
          <p>Everyone with the link will see the new draft.</p>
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

const CHART = [38, 56, 44, 72, 60, 84, 66, 92, 74, 88, 62, 80];

function ToastBench({ side, register }: BenchProps) {
  const toast = useRef<HTMLDivElement>(null);
  usePlayer(side, register, (p) => {
    const q = p;
    if (toast.current) {
      toast.current.style.opacity = String(clamp01(q * 1.8));
      toast.current.style.transform = `translate3d(0, ${((1 - q) * 44).toFixed(2)}px, 0) scale(${(0.96 + q * 0.04).toFixed(4)})`;
    }
  });
  return (
    <div className="mb-scene">
      <div className="mb-app-head">
        <span className="mb-app-title">Deploys</span>
        <span className="mb-pill-live"><i />Live</span>
      </div>
      <div className="mb-metric">
        <strong>98.2%</strong>
        <span>Success rate, 30 days</span>
      </div>
      <div className="mb-toast-chart" aria-hidden="true">
        {CHART.map((h, i) => (
          <span key={i} style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="mb-toast" ref={toast} role="presentation">
        <span className="mb-toast-icon"><Svg><path d="M4 10.5 8 14l8-9" /></Svg></span>
        <span className="mb-toast-copy">
          <strong>Project published</strong>
          <em>12 pages rebuilt in 4.1 s</em>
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
    <div className="mb-scene mb-scene--pad">
      <div className="mb-counter-top">
        <span className="mb-eyebrow-sm">Weekly installs</span>
        <span className="mb-badge" ref={badge}>+18.2%</span>
      </div>
      <div className="mb-counter-value">
        <span ref={value}>0</span>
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

const SLOT = 56;
const SLOTS = [-112, -56, 0, 56, 112];
const DRAG_LIMIT = 116;

function DragBench({ side, curve, register }: BenchProps) {
  const scale = useContext(ScaleContext);
  const scaleRef = useRef(scale);
  useEffect(() => {
    scaleRef.current = scale;
  });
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
      card.current.style.transform = `translate3d(${base.current.toFixed(2)}px, 0, 0) rotate(${(base.current * 0.02).toFixed(3)}deg)`;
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
    const x = (1 - Math.max(0, p)) * 112;
    base.current = x;
    paint();
  });

  const release = (v: number) => {
    const c = curveRef.current;
    const projected = base.current + v * 120;
    const target = SLOTS.reduce((best, slot) =>
      Math.abs(slot - projected) < Math.abs(best - projected) ? slot : best,
    );
    const distance = Math.abs(target - base.current);
    const duration = Math.max(160, c.durationMs * (0.55 + (distance / 224) * 0.45));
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
        { transform: `translate3d(${from.toFixed(2)}px, 0, 0) rotate(${(from * 0.02).toFixed(3)}deg)` },
        { transform: `translate3d(${target.toFixed(2)}px, 0, 0) rotate(${(target * 0.02).toFixed(3)}deg)` },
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
    <div className="mb-scene mb-scene--pad">
      <div className="mb-drag-head">
        <span className="mb-eyebrow-sm">Shelf</span>
        <span className="mb-drag-hint">Drag and flick</span>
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
            const k = scaleRef.current || 1;
            velocity.current = (e.clientX - lastMove.current.x) / k / dt;
            lastMove.current = { x: e.clientX, t: now };
            base.current = Math.max(
              -DRAG_LIMIT,
              Math.min(DRAG_LIMIT, start.current.base + (e.clientX - start.current.x) / k),
            );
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
              base.current = Math.max(
                -DRAG_LIMIT,
                Math.min(DRAG_LIMIT, base.current + (e.key === "ArrowLeft" ? -nudge : nudge)),
              );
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
          <span className="mb-drag-meta">3:42</span>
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

function Single({ id, ...props }: BenchProps & { id: Exclude<BenchId, "moves"> }) {
  switch (id) {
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

/** The default overview: four everyday moves on one clock. */
const MOVES = [
  { id: "sheet", label: "Sheet", note: "rises over content" },
  { id: "toast", label: "Toast", note: "arrives from below" },
  { id: "toggle", label: "Toggle", note: "settles into place" },
  { id: "reorder", label: "Reorder", note: "swaps with FLIP" },
] as const;

export function Bench(props: BenchProps & { id: BenchId }) {
  const { id, ...rest } = props;
  if (id === "moves") {
    return (
      <div className="mb-moves">
        {MOVES.map((move) => (
          <figure className="mb-move" key={move.id}>
            <div className="mb-move-view">
              <Scene max={1.2}>
                <Single id={move.id} {...rest} />
              </Scene>
            </div>
            <figcaption>
              <strong>{move.label}</strong>
              <span>{move.note}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    );
  }
  return (
    <Scene max={1.5}>
      <Single id={id} {...rest} />
    </Scene>
  );
}
