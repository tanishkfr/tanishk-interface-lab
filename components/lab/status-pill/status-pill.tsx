"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import "./status-pill.css";

export type StatusPillState = "idle" | "working" | "done" | "error";
export type StatusPillTone = "ink" | "paper" | "acid";
export type StatusPillDoneIcon = "lock" | "check";

export type StatusPillProps = {
  /** Where the process is right now. Fully controlled. */
  state: StatusPillState;
  /** Label for each state. Missing entries fall back to sensible defaults. */
  labels?: Partial<Record<StatusPillState, string>>;
  /**
   * Progress of the working state, 0 to 1. Fills the ring; leave it out for
   * an indeterminate spinner.
   */
  progress?: number;
  /** Append a tabular percentage to the working label when progress is set. */
  showPercent?: boolean;
  /** Surface of the pill. */
  tone?: StatusPillTone;
  /** Glyph drawn for the done state: a padlock that closes, or a check. */
  doneIcon?: StatusPillDoneIcon;
  /** Replace the built-in glyph of any state with your own node. */
  icon?: Partial<Record<StatusPillState, ReactNode>>;
  /**
   * Makes the pill a real button. It only acts in `actionStates`, e.g. to
   * retry a failed sync.
   */
  onClick?: () => void;
  /** States in which `onClick` fires. */
  actionStates?: StatusPillState[];
  className?: string;
};

const DEFAULT_LABELS: Record<StatusPillState, string> = {
  idle: "Ready",
  working: "Working…",
  done: "Done",
  error: "Failed",
};

/** How long the outgoing face stays mounted while it fades away. */
const EXIT_MS = 260;

/* Layout effects warn during SSR; fall back to a plain effect on the server. */
const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function IdleGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle
        cx="8"
        cy="8"
        r="5.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        opacity="0.55"
      />
      <circle cx="8" cy="8" r="2" fill="currentColor" />
    </svg>
  );
}

function WorkingGlyph({ progress }: { progress?: number }) {
  const determinate = typeof progress === "number" && Number.isFinite(progress);
  const dash = determinate
    ? Math.max(2, Math.min(100, Math.round(progress * 100)))
    : 28;
  return (
    <svg
      className="sp-ring"
      data-indeterminate={determinate ? undefined : ""}
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="sp-ring-track" cx="8" cy="8" r="6" pathLength={100} />
      <circle
        className="sp-ring-arc"
        cx="8"
        cy="8"
        r="6"
        pathLength={100}
        strokeDasharray={`${dash} 100`}
      />
    </svg>
  );
}

function LockGlyph() {
  return (
    <svg
      className="sp-lock"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="sp-shackle"
        d="M5.3 7.4V5.2a2.7 2.7 0 0 1 5.4 0v2.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <g className="sp-lock-body">
        <rect x="3" y="7" width="10" height="7.6" rx="2.1" fill="currentColor" />
        <circle className="sp-keyhole" cx="8" cy="10.2" r="1.2" />
        <rect className="sp-keyhole" x="7.5" y="10.6" width="1" height="2.1" rx="0.5" />
      </g>
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg
      className="sp-check"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.2 8.6 6.7 12 12.8 4.4"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ErrorGlyph() {
  return (
    <svg
      className="sp-alert"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="8"
        cy="8"
        r="5.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M8 4.9v3.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="8" cy="11" r="1" fill="currentColor" />
    </svg>
  );
}

type FaceProps = {
  state: StatusPillState;
  label: string;
  progress?: number;
  showPercent: boolean;
  doneIcon: StatusPillDoneIcon;
  icon?: Partial<Record<StatusPillState, ReactNode>>;
};

/** Icon + label (+ percent) for one state. Shared by faces and the sizer. */
function FaceContent({
  state,
  label,
  progress,
  showPercent,
  doneIcon,
  icon,
}: FaceProps) {
  const custom = icon?.[state];
  let glyph: ReactNode;
  if (custom !== undefined) glyph = custom;
  else if (state === "idle") glyph = <IdleGlyph />;
  else if (state === "working") glyph = <WorkingGlyph progress={progress} />;
  else if (state === "done")
    glyph = doneIcon === "check" ? <CheckGlyph /> : <LockGlyph />;
  else glyph = <ErrorGlyph />;

  const pct =
    state === "working" && showPercent && typeof progress === "number"
      ? Math.round(Math.max(0, Math.min(1, progress)) * 100)
      : null;

  return (
    <>
      <span className="sp-icon" data-state={state}>
        {glyph}
      </span>
      <span className="sp-label">{label}</span>
      {pct !== null ? <span className="sp-pct">{pct}%</span> : null}
    </>
  );
}

/**
 * STATUS PILL — one capsule for a process that moves through states.
 *
 * The pill measures its own content and animates its width to fit each new
 * label, while the outgoing face blurs away and the incoming one slides in.
 * Icons are drawn inline: a spinner ring that fills with `progress`, a
 * padlock whose shackle closes, a check that draws itself, an alert mark.
 * The component is controlled — the host owns `state` — and announces every
 * new label through a polite live region. With `onClick` it becomes a real
 * button in `actionStates` (by default only `error`, for retry).
 */
export function StatusPill({
  state,
  labels,
  progress,
  showPercent = false,
  tone = "ink",
  doneIcon = "lock",
  icon,
  onClick,
  actionStates = ["error"],
  className,
}: StatusPillProps) {
  const [view, setView] = useState<{
    cur: StatusPillState;
    prev: StatusPillState | null;
    tick: number;
  }>({ cur: state, prev: null, tick: 0 });
  const [focused, setFocused] = useState(false);

  const rootRef = useRef<HTMLSpanElement>(null);
  const sizerRef = useRef<HTMLSpanElement>(null);

  /* Adjusting state while rendering: the standard "state changed" pattern. */
  if (view.cur !== state) {
    setView({ cur: state, prev: view.cur, tick: view.tick + 1 });
  }

  const resolved: Record<StatusPillState, string> = {
    ...DEFAULT_LABELS,
    ...labels,
  };

  /* The outgoing face unmounts once its exit animation is done. */
  useEffect(() => {
    if (view.prev === null) return;
    const id = window.setTimeout(() => {
      setView((v) => (v.tick === view.tick ? { ...v, prev: null } : v));
    }, EXIT_MS);
    return () => window.clearTimeout(id);
  }, [view.prev, view.tick]);

  const label = resolved[state];
  const pctKey =
    state === "working" && showPercent && typeof progress === "number"
      ? Math.round(progress * 100)
      : -1;

  /**
   * Measure the invisible sizer (the current face in normal flow) and write
   * its width to a CSS variable. The pill transitions to that width, so a new
   * label never jumps the layout.
   */
  const measure = useCallback(() => {
    const root = rootRef.current;
    const sizer = sizerRef.current;
    if (!root || !sizer) return;
    root.style.setProperty("--sp-w", `${sizer.offsetWidth}px`);
    root.dataset.measured = "";
  }, []);

  useIsoLayoutEffect(() => {
    measure();
  }, [measure, state, label, pctKey, doneIcon]);

  useEffect(() => {
    const sizer = sizerRef.current;
    if (!sizer || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(sizer);
    return () => ro.disconnect();
  }, [measure]);

  const interactive = typeof onClick === "function";
  const actionable = interactive && actionStates.includes(state);

  const faceBase = { showPercent, doneIcon, icon, progress };
  const first = view.tick === 0;

  const inner = (
    <span className="sp-inner" aria-hidden="true">
      <span className="sp-sizer" ref={sizerRef}>
        <FaceContent
          state={state}
          label={label}
          {...faceBase}
        />
      </span>
      {view.prev !== null ? (
        <span
          key={`f${view.tick - 1}`}
          className="sp-face sp-face--out"
          data-state={view.prev}
        >
          <FaceContent state={view.prev} label={resolved[view.prev]} {...faceBase} />
        </span>
      ) : null}
      <span
        key={`f${view.tick}`}
        className="sp-face sp-face--in"
        data-state={state}
        data-still={first ? "" : undefined}
      >
        <FaceContent state={state} label={label} {...faceBase} />
      </span>
    </span>
  );

  const shared = {
    className: "sp-pill",
    "data-actionable": actionable ? "" : undefined,
  };

  return (
    <span
      ref={rootRef}
      className={`sp-root${className ? ` ${className}` : ""}`}
      data-state={state}
      data-tone={tone}
    >
      {interactive ? (
        <button
          {...shared}
          type="button"
          aria-label={label}
          aria-disabled={actionable ? undefined : true}
          tabIndex={actionable || focused ? 0 : -1}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onClick={() => {
            if (actionable) onClick?.();
          }}
        >
          {inner}
        </button>
      ) : (
        <span {...shared}>{inner}</span>
      )}
      <span className="sp-sr" role="status" aria-live="polite" aria-atomic="true">
        {label}
      </span>
    </span>
  );
}
