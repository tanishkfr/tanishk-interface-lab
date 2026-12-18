"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import "./fan-stack.css";

export type FanStackItem = {
  /** Stable key, also reported by `onSelect`. */
  id: string;
  /** Short name, printed on the card and used as its accessible name. */
  title: string;
  /** Optional small detail line, e.g. "PDF · 2.4 MB". */
  meta?: string;
  /** The card face: an image, an SVG, a thumbnail. Decorative to assistive tech. */
  visual: ReactNode;
};

export type FanStackTrigger = "hover" | "click";

export type FanStackProps = {
  /** The cards, back to front. The last item sits on top of the closed stack. */
  items: FanStackItem[];
  /** Controlled open state. Pair with `onOpenChange`. */
  open?: boolean;
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean;
  /** Called whenever the stack wants to fan out or close. */
  onOpenChange?: (open: boolean) => void;
  /** Controlled id of the lifted card, or `null` for none. */
  selectedId?: string | null;
  /** Initial lifted card when uncontrolled. */
  defaultSelectedId?: string | null;
  /** Called with the picked id, or `null` when the pick is dismissed. */
  onSelect?: (id: string | null) => void;
  /** Total angle of the fan in degrees, end card to end card. */
  spread?: number;
  /** How far, in px, a hovered or picked card rises out of the fan. */
  lift?: number;
  /** "hover" fans on mouse hover; "click" only on click. Touch and keyboard always use tap / Enter. */
  trigger?: FanStackTrigger;
  /** Card width in px. Cards are 3:4. The stack scales down to fit narrow parents. */
  cardWidth?: number;
  /** Accessible name of the stack and its disclosure button. */
  label?: string;
  className?: string;
};

type SlotState = "stacked" | "fanned" | "hot" | "picked" | "tucked";

type Slot = {
  rot: number;
  x: number;
  y: number;
  s: number;
  z: number;
  state: SlotState;
};

const JITTER = [-2.2, 1.6, -0.9, 2.4, 0.5];

function layoutSlot(
  i: number,
  n: number,
  o: { open: boolean; spread: number; lift: number; active: number; picked: number },
): Slot {
  const mid = (n - 1) / 2;
  const step = n > 1 ? o.spread / (n - 1) : 0;
  const base = (i - mid) * step;

  if (!o.open) {
    const j = JITTER[i % JITTER.length];
    const depth = n - 1 - i;
    return { rot: j, x: j * 1.2, y: -depth * 4, s: 1 - depth * 0.012, z: i, state: "stacked" };
  }

  if (o.picked >= 0) {
    if (i === o.picked) {
      return { rot: 0, x: 0, y: -o.lift * 1.3, s: 1.14, z: 200, state: "picked" };
    }
    const dir = Math.sign(i - o.picked) || 1;
    return {
      rot: base * 1.15 + dir * 7,
      x: 0,
      y: o.lift * 0.45,
      s: 0.93,
      z: i,
      state: "tucked",
    };
  }

  if (o.active >= 0) {
    const d = i - o.active;
    if (d === 0) {
      return { rot: base, x: 0, y: -o.lift * 0.75, s: 1.06, z: 100, state: "hot" };
    }
    const part = (Math.sign(d) * step * 0.7) / Math.pow(Math.abs(d), 0.8);
    return { rot: base + part, x: 0, y: 0, s: 1, z: i, state: "fanned" };
  }

  return { rot: base, x: 0, y: 0, s: 1, z: i, state: "fanned" };
}

/** A shared spring-ish setter for controlled / uncontrolled props. */
function useControllable<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (next: T) => void,
) {
  const [inner, setInner] = useState<T>(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? (value as T) : inner;
  const set = useCallback(
    (next: T) => {
      if (!controlled) setInner(next);
      onChange?.(next);
    },
    [controlled, onChange],
  );
  return [current, set] as const;
}

function StackGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <rect x="2.2" y="5.4" width="8.6" height="8" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" transform="rotate(-8 6.5 9.4)" />
      <rect x="5.2" y="2.6" width="8.6" height="8" rx="1" fill="var(--fs-paper)" stroke="currentColor" strokeWidth="1.4" transform="rotate(6 9.5 6.6)" />
    </svg>
  );
}

/**
 * FAN STACK: a pile of cards that spreads into an arc and lets you pick one.
 *
 * The stack is a real disclosure (a button with `aria-expanded`). Open it
 * and the cards fan out on springs; neighbours part around the card you
 * point at, and a pick lifts forward and straightens while the rest tuck
 * back. Fanned cards are a roving-tabindex list: arrow keys move, Enter or
 * Space picks, Escape returns to the stack. Under reduced motion the arc is
 * replaced by a plain row that fades in.
 */
export function FanStack({
  items,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  selectedId: selectedProp,
  defaultSelectedId = null,
  onSelect,
  spread = 64,
  lift = 28,
  trigger = "hover",
  cardWidth = 150,
  label = "Items",
  className,
}: FanStackProps) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const [selectedId, setSelected] = useControllable<string | null>(
    selectedProp,
    defaultSelectedId,
    onSelect,
  );

  const n = items.length;
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const [hover, setHover] = useState(-1);
  const [focused, setFocused] = useState(-1);
  const [rove, setRove] = useState(0);
  const [fit, setFit] = useState(1);

  const pickedIndex = open && selectedId ? items.findIndex((it) => it.id === selectedId) : -1;
  const active = pickedIndex >= 0 ? -1 : open ? (hover >= 0 ? hover : focused) : -1;
  const roveIndex = Math.min(Math.max(rove, 0), Math.max(n - 1, 0));

  /* Geometry. Cards are 3:4; the fan pivots around a point below the pile. */
  const W = Math.max(60, cardWidth);
  const H = Math.round((W * 4) / 3);
  const pivot = Math.round(H * 0.8);
  const step = n > 1 ? spread / (n - 1) : 0;
  const edge = Math.min(82, spread / 2 + step * 0.7);
  const rad = (edge * Math.PI) / 180;
  const outer = (pivot + H) * Math.sin(rad) + (W / 2) * Math.cos(rad);
  const reach = Math.ceil(Math.max(W + 40, outer * 2 * 1.04 + 28));
  /* Outer cards swing down around the pivot: reserve room under the pile. */
  const cornerR = Math.hypot(pivot, W / 2);
  const dip = Math.max(0, pivot - cornerR * Math.cos(rad + Math.atan2(W / 2, pivot)));
  const padBottom = Math.round(Math.max(lift * 0.5 + 12, dip + 10));
  const topRoom = Math.round(lift * 1.3 + H * 0.08 + 12);
  const stageH = padBottom + H + topRoom;

  /* Scale the whole stage down when the parent is narrower than the fan. */
  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width > 0) setFit(Math.min(1, width / reach));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [reach]);

  /* Stagger the springs only when the stack opens or closes, never while
     hovering between cards. Written straight to the DOM before paint. */
  const firstRun = useRef(true);
  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    node.dataset.stagger = open ? "open" : "close";
    const timer = window.setTimeout(() => {
      delete node.dataset.stagger;
    }, 900);
    return () => window.clearTimeout(timer);
  }, [open]);

  const close = useCallback(
    (restoreFocus: boolean) => {
      if (selectedId) setSelected(null);
      setHover(-1);
      setOpen(false);
      if (restoreFocus) toggleRef.current?.focus();
    },
    [selectedId, setOpen, setSelected],
  );

  /* A tap or click outside returns to the stack. */
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        close(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, close]);

  const focusCard = (index: number) => {
    const next = (index + n) % n;
    setRove(next);
    cardRefs.current[next]?.focus();
  };

  const onRootKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      const inside = rootRef.current?.contains(document.activeElement);
      close(Boolean(inside) && document.activeElement !== toggleRef.current);
    }
  };

  const onToggleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (open && (event.key === "ArrowDown" || event.key === "ArrowRight")) {
      event.preventDefault();
      focusCard(pickedIndex >= 0 ? pickedIndex : roveIndex);
    }
  };

  const onListKeyDown = (event: ReactKeyboardEvent<HTMLUListElement>) => {
    if (!open) return;
    const cur = cardRefs.current.findIndex((el) => el === document.activeElement);
    if (cur < 0) return;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        focusCard(cur + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        focusCard(cur - 1);
        break;
      case "Home":
        event.preventDefault();
        focusCard(0);
        break;
      case "End":
        event.preventDefault();
        focusCard(n - 1);
        break;
    }
  };

  const onCardClick = (item: FanStackItem) => {
    if (!open) {
      setOpen(true);
      return;
    }
    if (selectedId === item.id) {
      close(false);
    } else {
      setSelected(item.id);
    }
  };

  const onCardPointerEnter = (event: ReactPointerEvent, index: number) => {
    if (event.pointerType === "touch") return;
    if (trigger === "hover" && !open) setOpen(true);
    setHover(index);
  };

  const onStageLeave = (event: ReactPointerEvent) => {
    if (event.pointerType === "touch") return;
    setHover(-1);
    if (trigger === "hover" && open && !selectedId && focused < 0) {
      setOpen(false);
    }
  };

  const status = !open
    ? ""
    : pickedIndex >= 0
      ? `${items[pickedIndex].title} lifted`
      : `Fanned out, ${n} item${n === 1 ? "" : "s"}`;

  const rootStyle = {
    "--fs-w": `${W}px`,
    "--fs-h": `${H}px`,
    "--fs-pivot": `${pivot}px`,
    "--fs-pad": `${padBottom}px`,
    "--fs-n": n,
  } as CSSProperties;

  const fitStyle = { height: stageH * fit } as CSSProperties;
  const stageStyle = {
    width: reach,
    height: stageH,
    transform: `translateX(-50%) scale(${fit})`,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`fs-root${className ? ` ${className}` : ""}`}
      data-open={open}
      data-picked={pickedIndex >= 0}
      style={rootStyle}
      onKeyDown={onRootKeyDown}
    >
      <button
        ref={toggleRef}
        type="button"
        className="fs-toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={onToggleKeyDown}
      >
        <StackGlyph />
        <span className="fs-toggle-label">{label}</span>
        <span className="fs-toggle-count" aria-hidden="true">
          {String(n).padStart(2, "0")}
        </span>
        <svg className="fs-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="fs-fit" style={fitStyle} onPointerLeave={onStageLeave}>
        <div className="fs-stage" style={stageStyle}>
          <ul
            id={listId}
            className="fs-list"
            aria-label={label}
            aria-hidden={!open}
            onKeyDown={onListKeyDown}
          >
            {items.map((item, i) => {
              const slot = layoutSlot(i, n, { open, spread, lift, active, picked: pickedIndex });
              const style = {
                "--fs-i": i,
                "--fs-rot": `${slot.rot.toFixed(2)}deg`,
                "--fs-x": `${slot.x.toFixed(1)}px`,
                "--fs-y": `${slot.y.toFixed(1)}px`,
                "--fs-s": slot.s,
                zIndex: slot.z,
              } as CSSProperties;
              return (
                <li key={item.id} className="fs-slot" data-state={slot.state} style={style}>
                  <button
                    ref={(el) => {
                      cardRefs.current[i] = el;
                    }}
                    type="button"
                    className="fs-card"
                    tabIndex={open && i === roveIndex ? 0 : -1}
                    aria-pressed={open ? item.id === selectedId : undefined}
                    aria-label={item.meta ? `${item.title}, ${item.meta}` : item.title}
                    onClick={() => onCardClick(item)}
                    onPointerEnter={(e) => onCardPointerEnter(e, i)}
                    onFocus={() => {
                      setFocused(i);
                      setRove(i);
                    }}
                    onBlur={() => setFocused((cur) => (cur === i ? -1 : cur))}
                  >
                    <span className="fs-head" aria-hidden="true">
                      <span className="fs-title">{item.title}</span>
                      {item.meta ? <span className="fs-meta">{item.meta}</span> : null}
                    </span>
                    <span className="fs-face" aria-hidden="true">
                      {item.visual}
                    </span>
                    <span className="fs-shade" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <span className="fs-sr" role="status" aria-live="polite">
        {status}
      </span>
    </div>
  );
}
