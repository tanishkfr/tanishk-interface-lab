"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import "./spotlight-cards.css";

export type SpotlightItem = {
  id: string;
  title: string;
  body: string;
  /** Small mono label above the title, e.g. "Sync". */
  tag?: string;
  /** Any node; an inline SVG at 20px reads best. Decorative. */
  icon?: ReactNode;
  /** Renders the card as a link. */
  href?: string;
};

export type SpotlightCardsProps = {
  items: SpotlightItem[];
  /** Desktop column count. Narrow containers step down on their own. */
  columns?: number;
  /** Card corner radius in px. */
  radius?: number;
  /** Colour of the light: surface tint and pool in the gaps. */
  glow?: string;
  /** Colour the borders take where the light touches them. */
  edge?: string;
  /** Radius of the light in px. */
  size?: number;
  /** Fired when a card is activated (click, Enter or Space). */
  onSelect?: (item: SpotlightItem) => void;
  /** Accessible name for the group. */
  label?: string;
  className?: string;
};

type Light = { x: number; y: number };

/** Time constant of the light's easing, in ms. */
const FOLLOW_MS = 70;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * SPOTLIGHT CARDS — one soft light across a whole group of cards.
 *
 * A single pointer listener on the group feeds every card the light's
 * position relative to itself (--mx / --my), so a card's border and
 * surface catch the light as it nears, and borders glow in the gaps
 * between neighbours too. Keyboard focus parks the light on the focused
 * card; with no pointer (touch, idle) it rests as a gentle highlight.
 * One rAF loop, only while the light is travelling; it writes custom
 * properties only, so nothing re-lays out.
 */
export function SpotlightCards({
  items,
  columns = 3,
  radius = 18,
  glow = "#e5e94b",
  edge,
  size = 240,
  onSelect,
  label,
  className,
}: SpotlightCardsProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLUListElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef(0);
  const modeRef = useRef<"rest" | "pointer" | "focus">("rest");
  const pointerRef = useRef<{ cx: number; cy: number } | null>(null);
  const focusIndexRef = useRef(-1);
  const curRef = useRef<Light | null>(null);
  const idBase = useId();

  /** Where the light wants to be, in group coordinates. */
  const computeTarget = useCallback((): Light => {
    const group = groupRef.current;
    if (!group) return { x: 0, y: 0 };
    const rect = group.getBoundingClientRect();
    if (modeRef.current === "pointer" && pointerRef.current) {
      return {
        x: pointerRef.current.cx - rect.left,
        y: pointerRef.current.cy - rect.top,
      };
    }
    if (modeRef.current === "focus") {
      const card = cardRefs.current[focusIndexRef.current];
      if (card) {
        return {
          x: card.offsetLeft + card.offsetWidth / 2,
          y: card.offsetTop + card.offsetHeight / 2,
        };
      }
    }
    return { x: rect.width * 0.26, y: Math.min(rect.height * 0.3, 190) };
  }, []);

  /** Writes the light to the group and to each card, reads first. */
  const paint = useCallback((light: Light) => {
    const group = groupRef.current;
    const root = rootRef.current;
    if (!group || !root) return;
    const cards = cardRefs.current;
    const geo = cards.map((card) =>
      card ? { left: card.offsetLeft, top: card.offsetTop } : null,
    );
    root.style.setProperty("--ssc-lx", `${light.x.toFixed(1)}px`);
    root.style.setProperty("--ssc-ly", `${light.y.toFixed(1)}px`);
    for (let i = 0; i < cards.length; i += 1) {
      const card = cards[i];
      const g = geo[i];
      if (!card || !g) continue;
      card.style.setProperty("--mx", `${(light.x - g.left).toFixed(1)}px`);
      card.style.setProperty("--my", `${(light.y - g.top).toFixed(1)}px`);
    }
  }, []);

  const stepRef = useRef<(now: number) => void>(() => {});
  const tick = useCallback((now: number) => stepRef.current(now), []);

  const step = useCallback(
    (now: number) => {
      rafRef.current = null;
      const target = computeTarget();
      const cur = curRef.current ?? target;
      const dt = Math.min(64, Math.max(1, now - (lastTimeRef.current || now)));
      lastTimeRef.current = now;

      let next = target;
      let settled = true;
      if (!prefersReducedMotion()) {
        const k = 1 - Math.exp(-dt / FOLLOW_MS);
        const nx = cur.x + (target.x - cur.x) * k;
        const ny = cur.y + (target.y - cur.y) * k;
        settled = Math.abs(target.x - nx) < 0.4 && Math.abs(target.y - ny) < 0.4;
        next = settled ? target : { x: nx, y: ny };
      }
      curRef.current = next;
      paint(next);
      if (!settled) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        lastTimeRef.current = 0;
      }
    },
    [computeTarget, paint, tick],
  );

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  const schedule = useCallback(() => {
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(tick);
    }
  }, [tick]);

  const setMode = useCallback(
    (mode: "rest" | "pointer" | "focus") => {
      modeRef.current = mode;
      rootRef.current?.setAttribute("data-light", mode);
      schedule();
    },
    [schedule],
  );

  /* Park the light before first paint and keep it parked on resize. */
  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const target = computeTarget();
    curRef.current = target;
    paint(target);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (modeRef.current !== "pointer") {
        const t = computeTarget();
        curRef.current = t;
        paint(t);
      }
    });
    observer.observe(group);
    return () => observer.disconnect();
  }, [computeTarget, paint, items.length, columns]);

  /* While the pointer is inside, scrolling moves the group under it. */
  useEffect(() => {
    const onScroll = () => {
      if (modeRef.current === "pointer") schedule();
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [schedule]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const onPointerMove = (event: ReactPointerEvent<HTMLUListElement>) => {
    pointerRef.current = { cx: event.clientX, cy: event.clientY };
    if (modeRef.current !== "pointer") {
      /* Keyboard focus keeps priority until the pointer really moves. */
      setMode("pointer");
    } else {
      schedule();
    }
  };

  const onPointerLeave = () => {
    pointerRef.current = null;
    const focused = focusIndexRef.current >= 0;
    setMode(focused ? "focus" : "rest");
  };

  const onFocusCapture = (event: ReactFocusEvent<HTMLUListElement>) => {
    const index = cardRefs.current.findIndex((card) => card === event.target);
    if (index < 0) return;
    let visible = true;
    try {
      visible = (event.target as HTMLElement).matches(":focus-visible");
    } catch {
      /* Older engines: treat any focus as keyboard focus. */
    }
    focusIndexRef.current = index;
    if (visible) setMode("focus");
  };

  const onBlurCapture = (event: ReactFocusEvent<HTMLUListElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && groupRef.current?.contains(next)) return;
    focusIndexRef.current = -1;
    setMode(pointerRef.current ? "pointer" : "rest");
  };

  const style = {
    "--ssc-cols": Math.max(1, Math.round(columns)),
    "--ssc-radius": `${radius}px`,
    "--ssc-glow": glow,
    "--ssc-size": `${size}px`,
    ...(edge ? { "--ssc-edge": edge } : null),
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`ssc-root${className ? ` ${className}` : ""}`}
      style={style}
      data-light="rest"
    >
      <span className="ssc-pool" aria-hidden="true" />
      <ul
        ref={groupRef}
        className="ssc-grid"
        role="list"
        aria-label={label}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerCancel={onPointerLeave}
        onFocusCapture={onFocusCapture}
        onBlurCapture={onBlurCapture}
      >
        {items.map((item, index) => {
          const titleId = `${idBase}-t-${item.id}`;
          const bodyId = `${idBase}-b-${item.id}`;
          const setRef = (node: HTMLElement | null) => {
            cardRefs.current[index] = node;
          };
          const interactive = Boolean(item.href || onSelect);
          const content = (
            <>
              <span className="ssc-sheen" aria-hidden="true" />
              <span className="ssc-ring" aria-hidden="true" />
              <span className="ssc-body">
                <span className="ssc-top">
                  {item.icon ? (
                    <span className="ssc-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                  ) : (
                    <span />
                  )}
                  {item.tag ? <span className="ssc-tag">{item.tag}</span> : null}
                </span>
                <span className="ssc-title" id={titleId}>
                  {item.title}
                </span>
                <span className="ssc-text" id={bodyId}>
                  {item.body}
                </span>
                {interactive ? (
                  <span className="ssc-arrow" aria-hidden="true">
                    <svg viewBox="0 0 16 16" width="14" height="14" focusable="false">
                      <path
                        d="M3.5 8h9M8.5 4l4 4-4 4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                ) : null}
              </span>
            </>
          );
          const common = {
            className: "ssc-card",
            "aria-labelledby": titleId,
            "aria-describedby": bodyId,
            "data-interactive": interactive ? "true" : undefined,
          };
          return (
            <li key={item.id} className="ssc-item">
              {item.href ? (
                <a
                  {...common}
                  ref={setRef as (node: HTMLAnchorElement | null) => void}
                  href={item.href}
                  onClick={() => onSelect?.(item)}
                >
                  {content}
                </a>
              ) : onSelect ? (
                <button
                  {...common}
                  ref={setRef as (node: HTMLButtonElement | null) => void}
                  type="button"
                  onClick={() => onSelect(item)}
                >
                  {content}
                </button>
              ) : (
                <article
                  {...common}
                  ref={setRef as (node: HTMLElement | null) => void}
                >
                  {content}
                </article>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
