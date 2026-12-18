"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  isValidElement,
  type CSSProperties,
  type ReactNode,
} from "react";
import "./velocity-marquee.css";

export type MarqueeItem = ReactNode | { id: string | number; content: ReactNode };

export type VelocityMarqueeProps = {
  /** Nodes, or `{ id, content }` when you want stable keys. */
  items: MarqueeItem[];
  /** Resting speed in px per second. */
  baseSpeed?: number;
  /**
   * How strongly scroll velocity adds to the speed: at 1, scrolling at
   * 1000 px/s doubles it. Scrolling the other way reverses the marquee.
   */
  velocityGain?: number;
  /** 1 travels left, -1 travels right. */
  direction?: 1 | -1;
  /** Space between items in px. */
  gap?: number;
  /** Ease to a stop under the pointer. Focus inside always pauses. */
  pauseOnHover?: boolean;
  /** Lean into the motion in proportion to scroll velocity. */
  skew?: boolean;
  /** Total copies of the list. Computed to fill the width when omitted. */
  repeat?: number;
  /** Externally pause the motion (for a visible pause control). */
  paused?: boolean;
  /** Fade the left and right edges. */
  fade?: boolean;
  /** Accessible name for the region. */
  label?: string;
  className?: string;
};

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

function unwrap(item: MarqueeItem, index: number) {
  if (
    typeof item === "object" &&
    item !== null &&
    !isValidElement(item) &&
    "content" in item
  ) {
    return { key: String(item.id), node: item.content };
  }
  return { key: `i${index}`, node: item as ReactNode };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Largest skew in degrees, and the degrees added per unit of boost. */
const MAX_SKEW = 11;
const SKEW_PER_BOOST = 3.4;
const MAX_BOOST = 10;

/**
 * VELOCITY MARQUEE — an endless row that reads the scroll.
 *
 * It drifts at `baseSpeed`; scrolling speeds it up in proportion to the
 * scroll velocity and scrolling the other way flips it, with a light
 * skew that leans into the motion. Everything is smoothed (the multiplier
 * eases through zero on a reversal, so it never jolts). One rAF loop
 * writes a single transform, runs only while the marquee is on screen,
 * the tab is visible and nothing holds it, and wraps seamlessly over
 * copies sized to the width. Reduced motion renders a still, scrollable
 * row; the copies are hidden from assistive tech and from Tab.
 */
export function VelocityMarquee({
  items,
  baseSpeed = 60,
  velocityGain = 1,
  direction = 1,
  gap = 32,
  pauseOnHover = true,
  skew = true,
  repeat,
  paused = false,
  fade = false,
  label,
  className,
}: VelocityMarqueeProps) {
  const reduced = useReducedMotion();
  const [extra, setExtra] = useState(1);

  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const rafRef = useRef<number | null>(null);
  const lastRef = useRef(0);
  const posRef = useRef(0);
  const widthRef = useRef(0);
  const multRef = useRef(1);
  const boostRef = useRef(0);
  const skewRef = useRef(0);
  const holdRef = useRef(1);
  const dirRef = useRef<1 | -1>(1);
  const velRef = useRef(0);
  const pendingRef = useRef(0);
  const lastTransformRef = useRef("");
  const onScreenRef = useRef(true);
  const tabVisibleRef = useRef(true);
  const hoverRef = useRef(false);
  const focusRef = useRef(false);
  const scrollMap = useRef(new WeakMap<object, number>());

  const propsRef = useRef({ baseSpeed, velocityGain, direction, skew, pauseOnHover, paused });
  useEffect(() => {
    propsRef.current = { baseSpeed, velocityGain, direction, skew, pauseOnHover, paused };
  });

  const resolved = items.map(unwrap);

  const holding = useCallback(() => {
    const p = propsRef.current;
    return p.paused || focusRef.current || (p.pauseOnHover && hoverRef.current);
  }, []);

  const frameRef = useRef<(now: number) => void>(() => {});
  const tick = useCallback((now: number) => frameRef.current(now), []);

  const frame = useCallback((now: number) => {
    rafRef.current = null;
    const track = trackRef.current;
    if (!track) return;
    const p = propsRef.current;
    const dt = lastRef.current ? clamp(now - lastRef.current, 1, 64) : 0;
    lastRef.current = now;

    if (dt > 0) {
      /* Scroll velocity: px moved since last frame, then smoothed. */
      const inst = pendingRef.current / (dt / 1000);
      pendingRef.current = 0;
      velRef.current += (inst - velRef.current) * (1 - Math.exp(-dt / 110));
      const v = velRef.current;
      if (Math.abs(v) > 12) dirRef.current = v > 0 ? 1 : -1;

      const boostTarget = clamp((Math.abs(v) * p.velocityGain) / 1000, 0, MAX_BOOST);
      boostRef.current += (boostTarget - boostRef.current) * (1 - Math.exp(-dt / 140));
      const multTarget = dirRef.current * (1 + boostRef.current);
      multRef.current += (multTarget - multRef.current) * (1 - Math.exp(-dt / 170));

      const holdTarget = holding() ? 0 : 1;
      holdRef.current += (holdTarget - holdRef.current) * (1 - Math.exp(-dt / 160));

      const skewTarget = p.skew
        ? dirRef.current * p.direction * Math.min(MAX_SKEW, boostRef.current * SKEW_PER_BOOST)
        : 0;
      skewRef.current += (skewTarget - skewRef.current) * (1 - Math.exp(-dt / 140));

      const L = widthRef.current;
      posRef.current +=
        p.baseSpeed * p.direction * multRef.current * holdRef.current * (dt / 1000);
      if (L > 0 && Math.abs(posRef.current) > L * 4) posRef.current %= L;
    }

    const L = widthRef.current;
    if (L > 0) {
      const x = ((posRef.current % L) + L) % L;
      const angle = Math.abs(skewRef.current) < 0.02 ? 0 : skewRef.current;
      const value = `translate3d(${(-x).toFixed(2)}px,0,0)${
        angle ? ` skewX(${angle.toFixed(2)}deg)` : ""
      }`;
      if (value !== lastTransformRef.current) {
        lastTransformRef.current = value;
        track.style.transform = value;
      }
    }

    /* Keep going unless held at rest or nothing is allowed to run. */
    const settledHold = holding() && holdRef.current < 0.002 && Math.abs(skewRef.current) < 0.02;
    if (onScreenRef.current && tabVisibleRef.current && !settledHold) {
      rafRef.current = window.requestAnimationFrame(tick);
    } else {
      lastRef.current = 0;
    }
  }, [holding, tick]);

  useEffect(() => {
    frameRef.current = frame;
  }, [frame]);

  const wake = useCallback(() => {
    if (rafRef.current !== null) return;
    if (!onScreenRef.current || !tabVisibleRef.current) return;
    lastRef.current = 0;
    pendingRef.current = 0;
    rafRef.current = window.requestAnimationFrame(tick);
  }, [tick]);

  const sleep = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastRef.current = 0;
  }, []);

  /* Fill the width: copies of one list, measured, never guessed. */
  useLayoutEffect(() => {
    const root = rootRef.current;
    const list = listRef.current;
    if (!root || !list || reduced || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const L = list.getBoundingClientRect().width;
      widthRef.current = L;
      if (L <= 0) return;
      const total = repeat ?? Math.ceil(root.clientWidth / L) + 1;
      setExtra(Math.max(1, Math.round(total)) - 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(list);
    return () => observer.disconnect();
  }, [reduced, repeat]);

  /* Run only while on screen and the tab is visible. */
  useEffect(() => {
    if (reduced) return;
    const root = rootRef.current;
    if (!root) return;
    const onVisibility = () => {
      tabVisibleRef.current = !document.hidden;
      if (tabVisibleRef.current) wake();
      else sleep();
    };
    onVisibility();
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      onScreenRef.current = false;
      io = new IntersectionObserver((entries) => {
        onScreenRef.current = entries.some((entry) => entry.isIntersecting);
        if (onScreenRef.current) wake();
        else sleep();
      });
      io.observe(root);
    } else {
      onScreenRef.current = true;
      wake();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      sleep();
    };
  }, [reduced, wake, sleep]);

  /* Scroll velocity from whichever scroller moves (window or a pane). */
  useEffect(() => {
    if (reduced) return;
    const onScroll = (event: Event) => {
      const target = event.target;
      let pos = 0;
      let key: object = window;
      if (target instanceof Element) {
        pos = target.scrollTop;
        key = target;
        /* The marquee's own scroller (static mode) is not a source. */
        if (rootRef.current?.contains(target)) return;
      } else {
        pos = window.scrollY;
      }
      const last = scrollMap.current.get(key);
      scrollMap.current.set(key, pos);
      if (last !== undefined) pendingRef.current += pos - last;
    };
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => document.removeEventListener("scroll", onScroll, true);
  }, [reduced]);

  /* Holds and prop changes can wake a loop that went to sleep. */
  useEffect(() => {
    wake();
  }, [paused, pauseOnHover, baseSpeed, wake]);

  const style = {
    "--vmq-gap": `${gap}px`,
  } as CSSProperties;

  const renderList = (copy: boolean, index: number) => (
    <ul
      key={copy ? `copy-${index}` : "list"}
      ref={copy ? undefined : listRef}
      className="vmq-list"
      role={copy ? undefined : "list"}
      aria-hidden={copy ? true : undefined}
      {...(copy ? { inert: true } : null)}
    >
      {resolved.map(({ key, node }) => (
        <li key={key} className="vmq-item">
          {node}
        </li>
      ))}
    </ul>
  );

  const rootClass = `vmq-root${className ? ` ${className}` : ""}`;

  if (reduced) {
    return (
      <div
        className={rootClass}
        style={style}
        data-static="true"
        data-fade={fade ? "true" : undefined}
        role="region"
        aria-label={label ?? "Marquee"}
        tabIndex={0}
      >
        <div className="vmq-track">{renderList(false, 0)}</div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={rootClass}
      style={style}
      data-fade={fade ? "true" : undefined}
      role={label ? "group" : undefined}
      aria-label={label}
      onPointerEnter={(event) => {
        if (event.pointerType === "touch") return;
        hoverRef.current = true;
      }}
      onPointerLeave={() => {
        hoverRef.current = false;
        wake();
      }}
      onFocusCapture={() => {
        focusRef.current = true;
      }}
      onBlurCapture={(event) => {
        if (event.relatedTarget && rootRef.current?.contains(event.relatedTarget as Node)) return;
        focusRef.current = false;
        wake();
      }}
    >
      <div ref={trackRef} className="vmq-track">
        {renderList(false, 0)}
        {Array.from({ length: extra }, (_, i) => renderList(true, i))}
      </div>
    </div>
  );
}
