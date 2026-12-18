"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import "./magnetic-dock.css";

export type MagneticDockItem = {
  /** Stable identifier; also the value reported by `onSelect` and `activeId`. */
  id: string;
  /** Accessible name, and the text of the floating label chip. */
  label: string;
  /** Any node, normally an inline SVG that fills its box (`width: 100%`). */
  icon: ReactNode;
  /** Render the item as a link instead of a button. */
  href?: string;
  /** Optional tile colour for this item, any CSS colour. */
  tint?: string;
  /** Called when this item is activated, before the dock's own `onSelect`. */
  onSelect?: (item: MagneticDockItem) => void;
};

export type MagneticDockProps = {
  items: MagneticDockItem[];
  /** The current item; it gets the dot underneath and `aria-current`. */
  activeId?: string;
  /** Resting tile size in px. Shrinks on its own if the container is narrow. */
  size?: number;
  /** Peak scale under the pointer, 1 (off) to 2.2. */
  magnification?: number;
  /** Distance in px over which the effect fades out, measured along the dock. */
  range?: number;
  /** Fired when an item is activated by pointer, touch or keyboard. */
  onSelect?: (id: string, item: MagneticDockItem) => void;
  /** Accessible name of the toolbar. */
  label?: string;
  className?: string;
};

/* ------------------------------------------------------------------ */
/* Model: pure functions, shared by the pointer, keyboard and render.  */
/* ------------------------------------------------------------------ */

const PAD_X = 10;
const PAD_Y = 9;
const DOT_ZONE = 9;
const MIN_SIZE = 28;
const MIN_TOUCH_SIZE = 36;

type Model = { n: number; size: number; gap: number; mag: number; range: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const gapFor = (size: number) => Math.max(4, Math.round(size * 0.16));
const baseWidth = (m: Model) => m.n * m.size + Math.max(0, m.n - 1) * m.gap;
const centreOf = (m: Model, i: number) => i * (m.size + m.gap) + m.size / 2;

/** Cosine falloff: 1 under the pointer, 0 at `range`, smooth at both ends. */
function falloff(distance: number, range: number) {
  if (distance >= range) return 0;
  return 0.5 + 0.5 * Math.cos((Math.PI * distance) / range);
}

function scalesAt(m: Model, u: number, amount: number) {
  const scales: number[] = new Array(m.n);
  for (let i = 0; i < m.n; i += 1) {
    const f = falloff(Math.abs(centreOf(m, i) - u), m.range);
    scales[i] = 1 + (m.mag - 1) * amount * f;
  }
  return scales;
}

/** Left edge of every tile, keeping the whole row centred on the resting row. */
function layoutOf(m: Model, scales: number[]) {
  let total = Math.max(0, m.n - 1) * m.gap;
  for (const s of scales) total += m.size * s;
  const start = (baseWidth(m) - total) / 2;
  const xs: number[] = new Array(m.n);
  let x = start;
  for (let i = 0; i < m.n; i += 1) {
    xs[i] = x;
    x += m.size * scales[i] + m.gap;
  }
  return { xs, total, start };
}

/** Where a point of the resting row lands once the row is magnified. */
function toView(m: Model, scales: number[], xs: number[], u: number) {
  const pitch = m.size + m.gap;
  const k = clamp(Math.floor(u / pitch), 0, m.n - 1);
  const frac = u - k * pitch;
  if (frac <= m.size) return xs[k] + frac * scales[k];
  return xs[k] + m.size * scales[k] + (frac - m.size);
}

/**
 * The magnified row moves tiles away from where they rest, so the pointer
 * cannot be compared with resting positions directly. This inverts the layout
 * (bisection, ~20 cheap steps) to find the resting-row point the pointer is
 * over. The result never depends on the previous frame, so nothing jitters.
 */
function toBase(m: Model, px: number) {
  let lo = 0;
  let hi = baseWidth(m);
  for (let step = 0; step < 20; step += 1) {
    const mid = (lo + hi) / 2;
    const scales = scalesAt(m, mid, 1);
    const { xs } = layoutOf(m, scales);
    if (toView(m, scales, xs, mid) < px) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Width of the fully magnified row, including the dock's own padding. */
function widestRow(size: number, mag: number, range: number, n: number) {
  const m: Model = { n, size, gap: gapFor(size), mag, range };
  return layoutOf(m, scalesAt(m, baseWidth(m) / 2, 1)).total + PAD_X * 2 + 4;
}

/**
 * Narrow containers: give up some magnification first (down to 60% of the
 * requested swell), then some tile size (down to `floor`), so the fully
 * magnified row always stays inside `available`.
 */
function fitDock(want: number, floor: number, mag: number, range: number, n: number, available: number) {
  const first = Math.max(floor, Math.round(want));
  if (!(available > 0) || n === 0) return { size: first, mag };
  const keep = 1 + (mag - 1) * 0.6;
  for (let size = first; size >= floor; size -= 1) {
    let best = mag;
    if (widestRow(size, mag, range, n) > available) {
      let lo = 1;
      let hi = mag;
      for (let step = 0; step < 12; step += 1) {
        const mid = (lo + hi) / 2;
        if (widestRow(size, mid, range, n) <= available) lo = mid;
        else hi = mid;
      }
      best = lo;
    }
    if ((best >= keep && widestRow(size, best, range, n) <= available) || size === floor) {
      return { size, mag: best };
    }
  }
  return { size: floor, mag: 1 };
}

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * MAGNETIC DOCK — a row of icon buttons that swell toward the pointer.
 *
 * Tiles scale by a cosine falloff of their distance to the pointer, the
 * neighbours slide apart and the row stays centred. A label chip rides above
 * the hovered tile and a dot marks the current one. It is a real toolbar:
 * one tab stop, arrow keys move focus, and a focused tile magnifies exactly
 * as if hovered. Touch and reduced-motion users get plain, unscaled tiles
 * with the same labels.
 */
export function MagneticDock({
  items,
  activeId,
  size = 48,
  magnification = 1.7,
  range = 140,
  onSelect,
  label = "Dock",
  className,
}: MagneticDockProps) {
  const n = items.length;

  const [env, setEnv] = useState({ reduced: false, coarse: false });
  const [width, setWidth] = useState(0);
  const [peak, setPeak] = useState(-1);
  const [roving, setRoving] = useState(0);
  const [active, setActive] = useState(activeId);
  const [lastActiveProp, setLastActiveProp] = useState(activeId);
  if (activeId !== lastActiveProp) {
    setLastActiveProp(activeId);
    setActive(activeId);
  }

  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const slotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const hoverRef = useRef(false);
  const focusRef = useRef(-1);
  const rafRef = useRef(0);
  const sim = useRef({ u: 0, uT: 0, a: 0, aT: 0, last: 0 });

  /* Environment: reduced motion and coarse pointers disable magnification. */
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)");
    const read = () => setEnv({ reduced: reduced.matches, coarse: coarse.matches });
    read();
    reduced.addEventListener("change", read);
    coarse.addEventListener("change", read);
    return () => {
      reduced.removeEventListener("change", read);
      coarse.removeEventListener("change", read);
    };
  }, []);

  /* Container width, for the shrink-to-fit rule. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setWidth(root.clientWidth));
    observer.observe(root);
    setWidth(root.clientWidth);
    return () => observer.disconnect();
  }, []);

  const magnify = !env.reduced && !env.coarse;
  const wantedMag = magnify ? clamp(magnification, 1, 2.2) : 1;
  const rng = Math.max(40, range);
  const wanted = env.coarse ? Math.max(size, 44) : size;
  const fitted = useMemo(
    () => fitDock(wanted, env.coarse ? MIN_TOUCH_SIZE : MIN_SIZE, wantedMag, rng, n, width),
    [wanted, env.coarse, wantedMag, rng, n, width],
  );
  const S = fitted.size;
  const mag = fitted.mag;
  const model: Model = useMemo(
    () => ({ n, size: S, gap: gapFor(S), mag, range: rng }),
    [n, S, mag, rng],
  );
  const modelRef = useRef(model);

  const W = baseWidth(model);
  const H = S + PAD_Y * 2 + DOT_ZONE;
  const headroom = Math.round(S * (mag - 1) + 46);
  const slack = magnify ? Math.round((mag - 1) * S * 1.6) : 0;

  /** Writes the current simulation state straight to the DOM. */
  const apply = useCallback(() => {
    const m = modelRef.current;
    const { u, a } = sim.current;
    const scales = scalesAt(m, u, a);
    const { xs, total, start } = layoutOf(m, scales);
    for (let i = 0; i < m.n; i += 1) {
      const slot = slotRefs.current[i];
      if (!slot) continue;
      const s = scales[i];
      slot.style.transform = `translate3d(${xs[i].toFixed(2)}px,0,0)`;
      slot.style.width = `${(m.size * s).toFixed(2)}px`;
      slot.style.setProperty("--md-s", s.toFixed(4));
      slot.style.setProperty("--md-h", `${(m.size * s).toFixed(2)}px`);
    }
    const pill = pillRef.current;
    if (pill) {
      pill.style.left = `${(start - PAD_X).toFixed(2)}px`;
      pill.style.width = `${(total + PAD_X * 2).toFixed(2)}px`;
    }
  }, []);

  const stepRef = useRef<(now: number) => void>(() => {});
  const frame = useCallback((now: number) => stepRef.current(now), []);

  useEffect(() => {
    stepRef.current = (now: number) => {
      const s = sim.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - (s.last || now - 16)) / 1000));
      s.last = now;
      s.u += (s.uT - s.u) * (1 - Math.exp(-dt / 0.045));
      s.a += (s.aT - s.a) * (1 - Math.exp(-dt / 0.11));
      apply();
      if (Math.abs(s.uT - s.u) > 0.05 || Math.abs(s.aT - s.a) > 0.002) {
        rafRef.current = window.requestAnimationFrame(frame);
      } else {
        s.u = s.uT;
        s.a = s.aT;
        s.last = 0;
        rafRef.current = 0;
        apply();
      }
    };
  }, [apply, frame]);

  const kick = useCallback(() => {
    if (rafRef.current) return;
    sim.current.last = 0;
    rafRef.current = window.requestAnimationFrame(frame);
  }, [frame]);

  useEffect(
    () => () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  /* Keep the DOM in step with the model after every render. */
  useIsoLayoutEffect(() => {
    modelRef.current = model;
    apply();
  });

  const aimAt = (u: number, index: number) => {
    const s = sim.current;
    if (s.a < 0.01) s.u = u;
    s.uT = u;
    s.aT = 1;
    setPeak(index);
    kick();
  };

  const rest = () => {
    sim.current.aT = 0;
    kick();
  };

  const indexNear = (u: number) =>
    clamp(Math.round((u - model.size / 2) / (model.size + model.gap)), 0, n - 1);

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch" || n === 0) return;
    const track = trackRef.current;
    if (!track) return;
    hoverRef.current = true;
    const px = event.clientX - track.getBoundingClientRect().left;
    const u = magnify ? toBase(model, px) : clamp(px, 0, W);
    aimAt(u, indexNear(u));
  };

  const onPointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    hoverRef.current = false;
    if (focusRef.current >= 0) {
      aimAt(centreOf(model, focusRef.current), focusRef.current);
    } else {
      setPeak(-1);
      rest();
    }
  };

  const onFocus = (event: ReactFocusEvent<HTMLDivElement>) => {
    const index = itemRefs.current.indexOf(event.target as HTMLElement);
    if (index < 0) return;
    setRoving(index);
    let visible = true;
    try {
      visible = event.target.matches(":focus-visible");
    } catch {
      /* Older engines: treat every focus as keyboard focus. */
    }
    if (!visible) return;
    focusRef.current = index;
    if (!hoverRef.current) aimAt(centreOf(model, index), index);
  };

  const onBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    focusRef.current = -1;
    if (!hoverRef.current) {
      setPeak(-1);
      rest();
    }
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const index = itemRefs.current.indexOf(event.target as HTMLElement);
    if (index < 0) return;
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = Math.min(n - 1, index + 1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = Math.max(0, index - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = n - 1;
    else if (event.key === " " && items[index]?.href) {
      event.preventDefault();
      (event.target as HTMLElement).click();
      return;
    } else return;
    event.preventDefault();
    itemRefs.current[next]?.focus();
  };

  const activate = (item: MagneticDockItem) => {
    setActive(item.id);
    item.onSelect?.(item);
    onSelect?.(item.id, item);
  };

  const rovingIndex = clamp(roving, 0, Math.max(0, n - 1));

  return (
    <div
      ref={rootRef}
      className={`md-root${className ? ` ${className}` : ""}`}
      data-magnify={magnify ? "on" : "off"}
      style={
        {
          "--md-size": `${S}px`,
          "--md-radius": `${Math.round(S * 0.46)}px`,
        } as CSSProperties
      }
    >
      <div
        className="md-hit"
        style={{
          paddingTop: headroom,
          paddingInline: slack + PAD_X,
        }}
        onPointerEnter={onPointerMove}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        <div
          ref={trackRef}
          className="md-track"
          role="toolbar"
          aria-label={label}
          aria-orientation="horizontal"
          style={{ width: W, height: H }}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          onBlur={onBlur}
        >
          <span ref={pillRef} className="md-pill" aria-hidden="true" style={{ left: -PAD_X, width: W + PAD_X * 2 }} />
          {items.map((item, i) => {
            const isActive = item.id === active;
            const common = {
              ref: (node: HTMLElement | null) => {
                itemRefs.current[i] = node;
              },
              className: "md-item",
              "aria-label": item.label,
              "aria-current": isActive ? (item.href ? "page" : "true") : undefined,
              tabIndex: i === rovingIndex ? 0 : -1,
              onClick: () => activate(item),
            } as const;
            const face = (
              <span className="md-face" style={item.tint ? ({ "--md-tile": item.tint } as CSSProperties) : undefined}>
                <span className="md-glyph" aria-hidden="true">
                  {item.icon}
                </span>
              </span>
            );
            return (
              <span
                key={item.id}
                ref={(node) => {
                  slotRefs.current[i] = node;
                }}
                className="md-slot"
                data-current={peak === i ? "true" : undefined}
                data-active={isActive ? "true" : undefined}
                style={
                  {
                    width: S,
                    transform: `translate3d(${i * (S + model.gap)}px,0,0)`,
                    "--md-s": 1,
                    "--md-h": `${S}px`,
                  } as CSSProperties
                }
              >
                {item.href ? (
                  <a {...common} href={item.href}>
                    {face}
                  </a>
                ) : (
                  <button {...common} type="button">
                    {face}
                  </button>
                )}
                <span className="md-chip" aria-hidden="true">
                  {item.label}
                </span>
                {isActive ? <span className="md-dot" aria-hidden="true" /> : null}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
