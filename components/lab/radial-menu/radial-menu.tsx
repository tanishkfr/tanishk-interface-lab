"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import "./radial-menu.css";

export type RadialMenuItem = {
  /** Stable key, also how you recognise the action in `onSelect`. */
  id: string;
  /** Short action name: shown while highlighted, and the accessible name. */
  label: string;
  /** A small glyph, ideally an inline SVG using `currentColor`. */
  icon: ReactNode;
  /** Visible but not selectable. */
  disabled?: boolean;
};

export type RadialMenuTrigger = "hold" | "contextmenu" | "both";

export type RadialMenuProps = {
  /** 4 to 8 actions, laid out clockwise from the top. */
  items: RadialMenuItem[];
  /** Called with the chosen item after the ring closes. */
  onSelect?: (item: RadialMenuItem) => void;
  /** Distance in px from the press point to the centre of each action. */
  radius?: number;
  /** How long a press must be held before the ring opens, in ms. */
  holdDelay?: number;
  /** "hold" (press and hold, long-press), "contextmenu" (right-click), or "both". */
  trigger?: RadialMenuTrigger;
  /** The target the gesture attaches to. */
  children: ReactNode;
  /** Accessible name of the menu. */
  label?: string;
  /** Accessible name of the target group. */
  targetLabel?: string;
  /** Make the target itself a tab stop so Enter / Space can open the ring. Default true. */
  focusable?: boolean;
  /** Fires when the ring opens or closes. */
  onOpenChange?: (open: boolean) => void;
  className?: string;
};

type Menu = {
  /** Ring centre, clamped inside the viewport. */
  cx: number;
  cy: number;
  /** Where the press happened; direction is read from here. */
  ox: number;
  oy: number;
  /** "held": the pointer is still down. "sticky": opened by right-click or keyboard. */
  mode: "held" | "sticky";
  keyboard: boolean;
  focusIndex: number;
};

const ITEM = 46;
const MOVE_SLOP = 10;

function clamp(v: number, lo: number, hi: number) {
  if (hi < lo) return (lo + hi) / 2;
  return Math.min(hi, Math.max(lo, v));
}

/** A long press ends in a click on the target; the ring already used it. */
function swallowNextClick() {
  const stop = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  document.addEventListener("click", stop, { capture: true, once: true });
  window.setTimeout(() => document.removeEventListener("click", stop, true), 120);
}

function itemAngle(i: number, n: number) {
  return -90 + (i * 360) / n;
}

/**
 * RADIAL MENU: a ring of actions around the pointer.
 *
 * Press and hold (or long-press, or right-click) a target and a ring of 4 to 8
 * actions blooms around the press point. Move toward an action to highlight
 * it (selection is by angle, with a dead zone at the centre), then release to
 * choose; release in the dead zone, press Escape, or scroll to cancel. A
 * focused target opens with Enter or Space and the ring then behaves as a
 * normal `role="menu"`: arrows cycle, Enter chooses, Escape returns focus.
 */
export function RadialMenu({
  items,
  onSelect,
  radius = 84,
  holdDelay = 350,
  trigger = "both",
  children,
  label = "Actions",
  targetLabel,
  focusable = true,
  onOpenChange,
  className,
}: RadialMenuProps) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [charge, setCharge] = useState<{ x: number; y: number } | null>(null);
  const [activeId, setActiveIdState] = useState<string | null>(null);

  const n = items.length;
  const hintId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<Menu | null>(null);
  const activeRef = useRef<string | null>(null);
  const pressRef = useRef<{ id: number; x: number; y: number; type: string } | null>(null);
  const timerRef = useRef<number | null>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const itemsRef = useRef(items);
  const selectRef = useRef(onSelect);
  const openChangeRef = useRef(onOpenChange);
  const radiusRef = useRef(radius);

  useEffect(() => {
    itemsRef.current = items;
    selectRef.current = onSelect;
    openChangeRef.current = onOpenChange;
    radiusRef.current = radius;
  });

  const setActive = useCallback((id: string | null) => {
    activeRef.current = id;
    setActiveIdState(id);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const closeMenu = useCallback(
    (restoreFocus = true) => {
      clearTimer();
      const press = pressRef.current;
      if (press) {
        try {
          wrapRef.current?.releasePointerCapture(press.id);
        } catch {
          /* pointer already gone */
        }
      }
      pressRef.current = null;
      setCharge(null);
      setActive(null);
      if (menuRef.current) {
        menuRef.current = null;
        setMenu(null);
        openChangeRef.current?.(false);
        if (restoreFocus && restoreRef.current?.isConnected) {
          restoreRef.current.focus({ preventScroll: true });
        }
      }
    },
    [clearTimer, setActive],
  );

  const openMenu = useCallback(
    (ox: number, oy: number, mode: Menu["mode"], keyboard: boolean) => {
      const list = itemsRef.current;
      const r = radiusRef.current;
      const edge = r + ITEM / 2 + 10;
      /* Clamp to what is actually visible, which is smaller than the layout
         viewport when the page is pinch-zoomed or wider than the screen. */
      const vv = window.visualViewport;
      const left = vv?.offsetLeft ?? 0;
      const top = vv?.offsetTop ?? 0;
      const vw = vv?.width ?? window.innerWidth;
      const vh = vv?.height ?? window.innerHeight;
      const firstEnabled = list.findIndex((it) => !it.disabled);
      const next: Menu = {
        cx: clamp(ox, left + edge, left + vw - edge),
        cy: clamp(oy, top + edge, top + vh - edge - 30),
        ox,
        oy,
        mode,
        keyboard,
        focusIndex: keyboard ? firstEnabled : -1,
      };
      restoreRef.current =
        document.activeElement instanceof HTMLElement && document.activeElement !== document.body
          ? document.activeElement
          : null;
      menuRef.current = next;
      setActive(keyboard && firstEnabled >= 0 ? list[firstEnabled].id : null);
      setMenu(next);
      openChangeRef.current?.(true);
    },
    [setActive],
  );

  const choose = useCallback(
    (item: RadialMenuItem | undefined) => {
      if (!item || item.disabled) {
        closeMenu();
        return;
      }
      closeMenu();
      selectRef.current?.(item);
    },
    [closeMenu],
  );

  /** Angular hit test from the press point, with a dead zone. */
  const hit = useCallback((dx: number, dy: number): string | null => {
    const list = itemsRef.current;
    const count = list.length;
    const dead = Math.max(22, radiusRef.current * 0.34);
    if (Math.hypot(dx, dy) < dead || count === 0) return null;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    let best = -1;
    let bestDiff = 360;
    for (let i = 0; i < count; i += 1) {
      const diff = Math.abs((((angle - itemAngle(i, count)) % 360) + 540) % 360 - 180);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    }
    const found = list[best];
    return found && !found.disabled ? found.id : null;
  }, []);

  /* While open: track the pointer, commit on release, cancel on anything odd. */
  const isOpen = menu !== null;
  useEffect(() => {
    if (!isOpen) return;

    const onMove = (event: PointerEvent) => {
      const m = menuRef.current;
      if (!m || m.keyboard) return;
      if (m.mode === "held" && pressRef.current && event.pointerId !== pressRef.current.id) return;
      setActive(hit(event.clientX - m.ox, event.clientY - m.oy));
    };
    const onUp = (event: PointerEvent) => {
      const m = menuRef.current;
      if (!m || m.mode !== "held") return;
      if (pressRef.current && event.pointerId !== pressRef.current.id) return;
      const id = hit(event.clientX - m.ox, event.clientY - m.oy);
      swallowNextClick();
      choose(itemsRef.current.find((it) => it.id === id));
    };
    const onDown = (event: PointerEvent) => {
      const m = menuRef.current;
      if (!m || m.mode !== "sticky") return;
      if (ringRef.current?.contains(event.target as Node)) return;
      closeMenu(false);
    };
    const onCancel = () => closeMenu(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
      }
    };
    const onTouchMove = (event: TouchEvent) => {
      if (menuRef.current?.mode === "held" && event.cancelable) event.preventDefault();
    };
    const onContext = (event: Event) => event.preventDefault();

    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointercancel", onCancel);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("contextmenu", onContext);
    window.addEventListener("scroll", onCancel, true);
    window.addEventListener("resize", onCancel);
    window.addEventListener("blur", onCancel);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("contextmenu", onContext);
      window.removeEventListener("scroll", onCancel, true);
      window.removeEventListener("resize", onCancel);
      window.removeEventListener("blur", onCancel);
    };
  }, [isOpen, hit, choose, closeMenu, setActive]);

  /* Move focus into the ring so keyboard and screen-reader users land in it. */
  useEffect(() => {
    if (!menu) return;
    const ring = ringRef.current;
    if (!ring) return;
    const target =
      menu.focusIndex >= 0
        ? ring.querySelectorAll<HTMLElement>('[role="menuitem"]')[menu.focusIndex]
        : ring;
    target?.focus({ preventScroll: true });
  }, [menu]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  /* ---- Target handlers ------------------------------------------- */

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (trigger === "contextmenu" || menuRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!event.isPrimary) return;
    clearTimer();
    const { clientX: x, clientY: y, pointerId, pointerType } = event;
    pressRef.current = { id: pointerId, x, y, type: pointerType };
    setCharge({ x, y });
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setCharge(null);
      try {
        wrapRef.current?.setPointerCapture(pointerId);
      } catch {
        /* capture is best effort */
      }
      if (pointerType === "touch" && typeof navigator.vibrate === "function") navigator.vibrate(8);
      openMenu(x, y, "held", false);
    }, holdDelay);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const press = pressRef.current;
    if (!press || menuRef.current || event.pointerId !== press.id) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > MOVE_SLOP) {
      closeMenu(false);
    }
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const press = pressRef.current;
    if (press && !menuRef.current && event.pointerId === press.id) closeMenu(false);
  };

  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (menuRef.current || pressRef.current) {
      event.preventDefault();
      return;
    }
    if (trigger === "hold") return;
    event.preventDefault();
    openMenu(event.clientX, event.clientY, "sticky", false);
  };

  const onTargetKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || menuRef.current) return;
    const open =
      event.key === "Enter" ||
      event.key === " " ||
      event.key === "ContextMenu" ||
      (event.key === "F10" && event.shiftKey);
    if (!open) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    openMenu(rect.left + rect.width / 2, rect.top + rect.height / 2, "sticky", true);
  };

  /* ---- Ring handlers --------------------------------------------- */

  const step = (dir: 1 | -1, from: number | "edge") => {
    const list = itemsRef.current;
    const total = list.length;
    let idx = from === "edge" ? (dir === 1 ? -1 : total) : from;
    for (let k = 0; k < total; k += 1) {
      idx = (idx + dir + total) % total;
      if (!list[idx].disabled) return idx;
    }
    return -1;
  };

  const moveTo = (index: number) => {
    if (index < 0) return;
    setActive(itemsRef.current[index].id);
    ringRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[index]?.focus({ preventScroll: true });
  };

  const onRingKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const cur = items.findIndex((it) => it.id === activeRef.current);
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        moveTo(step(1, cur < 0 ? "edge" : cur));
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        moveTo(step(-1, cur < 0 ? "edge" : cur));
        break;
      case "Home":
        event.preventDefault();
        moveTo(step(1, "edge"));
        break;
      case "End":
        event.preventDefault();
        moveTo(step(-1, "edge"));
        break;
      case "Tab":
        event.preventDefault();
        closeMenu();
        break;
      case "Enter":
      case " ":
        if (event.target === event.currentTarget) {
          event.preventDefault();
          choose(items.find((it) => it.id === activeRef.current));
        }
        break;
    }
  };

  const activeItem = items.find((it) => it.id === activeId);
  const dead = Math.max(22, radius * 0.34);

  const ring =
    menu && typeof document !== "undefined"
      ? createPortal(
          <div
            className="rm-layer"
            data-mode={menu.mode}
            style={{ "--rm-radius": `${radius}px`, "--rm-item": `${ITEM}px`, "--rm-dead": `${dead}px` } as CSSProperties}
          >
            <div
              ref={ringRef}
              className="rm-ring"
              role="menu"
              aria-label={label}
              tabIndex={-1}
              style={{ left: menu.cx, top: menu.cy }}
              onKeyDown={onRingKeyDown}
            >
              <span className="rm-track" aria-hidden="true" />
              <span className="rm-hub" aria-hidden="true">
                <svg viewBox="0 0 12 12" width="12" height="12" focusable="false">
                  <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </span>
              {Math.hypot(menu.cx - menu.ox, menu.cy - menu.oy) > 8 ? (
                <span
                  className="rm-origin"
                  aria-hidden="true"
                  style={{ left: menu.ox - menu.cx, top: menu.oy - menu.cy }}
                />
              ) : null}
              {items.map((item, i) => {
                const a = (itemAngle(i, n) * Math.PI) / 180;
                const style = {
                  "--rm-x": `${(Math.cos(a) * radius).toFixed(1)}px`,
                  "--rm-y": `${(Math.sin(a) * radius).toFixed(1)}px`,
                  "--rm-i": i,
                } as CSSProperties;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className="rm-item"
                    style={style}
                    data-active={item.id === activeId ? "true" : undefined}
                    aria-disabled={item.disabled || undefined}
                    aria-label={item.label}
                    tabIndex={item.id === activeId ? 0 : -1}
                    onClick={() => choose(item)}
                  >
                    <span className="rm-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                  </button>
                );
              })}
              <span className="rm-label" aria-hidden="true" data-on={activeItem ? "true" : undefined}>
                {activeItem ? activeItem.label : "Release to cancel"}
              </span>
            </div>
          </div>,
          document.body,
        )
      : null;

  const chargeNode =
    charge && !menu && typeof document !== "undefined"
      ? createPortal(
          <span
            className="rm-charge"
            aria-hidden="true"
            style={{ left: charge.x, top: charge.y, "--rm-hold": `${holdDelay}ms` } as CSSProperties}
          >
            <svg viewBox="0 0 44 44" width="44" height="44" focusable="false">
              <circle className="rm-charge-track" cx="22" cy="22" r="17" />
              <circle className="rm-charge-arc" cx="22" cy="22" r="17" pathLength="100" />
            </svg>
          </span>,
          document.body,
        )
      : null;

  return (
    <div
      ref={wrapRef}
      className={`rm-target${className ? ` ${className}` : ""}`}
      data-busy={charge || menu ? "true" : undefined}
      role="group"
      aria-label={targetLabel}
      aria-describedby={focusable ? hintId : undefined}
      tabIndex={focusable ? 0 : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onContextMenu={onContextMenu}
      onKeyDown={onTargetKeyDown}
    >
      {children}
      {focusable ? (
        <span id={hintId} className="rm-sr">
          Press Enter or Space for actions.
        </span>
      ) : null}
      {ring}
      {chargeNode}
    </div>
  );
}
