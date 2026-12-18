"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ElementType,
} from "react";
import "./scramble-text.css";

export type ScrambleTrigger = "mount" | "inview" | "hover" | "manual";

export type ScrambleTextHandle = {
  /** Replay the decode from glyph soup. */
  play: () => void;
};

export type ScrambleTextProps = {
  /** The final string. This is what assistive tech reads, once. */
  text: string;
  /** Element to render, e.g. "h1" or "p". Defaults to "span". */
  as?: ElementType;
  /**
   * Total decode time in milliseconds: from the first glyph appearing to the
   * last character locking in.
   */
  duration?: number;
  /**
   * Gap in milliseconds between one character locking and the next. Leave it
   * out and the locks spread evenly over the last ~78% of `duration`. A fixed
   * value is compressed when the text is long, so `duration` is never exceeded.
   */
  stagger?: number;
  /** Glyphs drawn from while a character is still unresolved. */
  charset?: string;
  /**
   * When the decode starts. "mount" on first render, "inview" when it first
   * scrolls into view, "hover" on pointer enter or focus, "manual" only
   * through `play()` or `replayKey`.
   */
  trigger?: ScrambleTrigger;
  /** Change this value to replay the decode. Changing `text` replays too. */
  replayKey?: string | number;
  /** Called once every character has locked in. */
  onDone?: () => void;
  className?: string;
  style?: CSSProperties;
  /**
   * Make the element focusable. With `trigger="hover"`, pass 0 so keyboard
   * users can focus it to start the decode.
   */
  tabIndex?: number;
};

export const SCRAMBLE_CHARSETS = {
  letters: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  symbols: "!<>-_\\/[]{}—=+*^?#%&@~",
  binary: "01",
} as const;

const DEFAULT_CHARSET = SCRAMBLE_CHARSETS.letters;
/** How often unresolved characters swap their glyph. */
const SWAP_MS = 55;
/** The first character never locks sooner than this. */
const MIN_FIRST_LOCK_MS = 120;
/** With automatic spacing the first character locks at this share of the time. */
const AUTO_FIRST_LOCK = 0.22;

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Splits text into words and whitespace so the visual copy can still wrap. */
function tokenize(text: string) {
  return text.split(/(\s+)/).filter((part) => part.length > 0);
}

/**
 * SCRAMBLE TEXT — type that decodes from glyph soup into its real string.
 *
 * Every character is a fixed-width cell sized by its real glyph, so nothing
 * shifts while it scrambles; the random glyph is centred on top of that cell.
 * Characters lock in left to right and flash a highlight as they settle. The
 * real text is exposed once through a visually hidden copy while the
 * scrambling layer is aria-hidden. The server renders the final text, and
 * reduced motion skips straight to it.
 *
 * Limitation: cells are inline-blocks, so kerning pairs and ligatures between
 * letters are not applied. At display sizes this is rarely visible; wide
 * glyphs from the charset can overhang narrow cells (an "i", say) by a few
 * pixels, so a monospace charset such as binary looks cleanest.
 */
export const ScrambleText = forwardRef<ScrambleTextHandle, ScrambleTextProps>(
  function ScrambleText(
    {
      text,
      as = "span",
      duration = 900,
      stagger,
      charset = DEFAULT_CHARSET,
      trigger = "mount",
      replayKey,
      onDone,
      className,
      style,
      tabIndex,
    },
    ref,
  ) {
    const Tag = as as ElementType;
    const rootRef = useRef<HTMLElement>(null);
    const rafRef = useRef<number | null>(null);
    const lastRef = useRef({ text, replayKey });
    const cfgRef = useRef({ duration, stagger, charset, onDone });

    useEffect(() => {
      cfgRef.current = { duration, stagger, charset, onDone };
    });

    const cells = useCallback((): HTMLElement[] => {
      const root = rootRef.current;
      return root ? Array.from(root.querySelectorAll<HTMLElement>(".st-c")) : [];
    }, []);

    const stop = useCallback(() => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    }, []);

    const settle = useCallback(() => {
      cells().forEach((cell) => {
        cell.dataset.s = "done";
      });
      if (rootRef.current) rootRef.current.dataset.st = "idle";
    }, [cells]);

    const play = useCallback(() => {
      const root = rootRef.current;
      if (!root) return;
      stop();
      const list = cells();
      const glyphs = Array.from(cfgRef.current.charset);

      if (prefersReducedMotion() || list.length === 0 || glyphs.length === 0) {
        settle();
        cfgRef.current.onDone?.();
        return;
      }

      const pick = (previous?: string) => {
        let next = glyphs[Math.floor(Math.random() * glyphs.length)];
        if (glyphs.length > 1 && next === previous) {
          next = glyphs[(glyphs.indexOf(next) + 1) % glyphs.length];
        }
        return next;
      };

      const total = Math.max(200, cfgRef.current.duration);
      const n = list.length;
      let gap: number;
      let firstLock: number;
      if (cfgRef.current.stagger === undefined) {
        firstLock = Math.max(MIN_FIRST_LOCK_MS, total * AUTO_FIRST_LOCK);
        gap = n > 1 ? (total - firstLock) / (n - 1) : 0;
      } else {
        const maxGap = n > 1 ? (total - MIN_FIRST_LOCK_MS) / (n - 1) : 0;
        gap = Math.max(0, Math.min(cfgRef.current.stagger, maxGap));
        firstLock = total - gap * (n - 1);
      }

      root.dataset.st = "playing";
      list.forEach((cell) => {
        cell.dataset.s = "scramble";
        cell.dataset.g = pick();
      });

      const started = performance.now();
      let lastSwap = started;

      const step = (now: number) => {
        const elapsed = now - started;
        const swap = now - lastSwap >= SWAP_MS;
        if (swap) lastSwap = now;
        let pending = 0;

        list.forEach((cell, index) => {
          if (cell.dataset.s === "locked") return;
          if (elapsed >= firstLock + gap * index) {
            cell.dataset.s = "locked";
            return;
          }
          pending += 1;
          if (swap) cell.dataset.g = pick(cell.dataset.g);
        });

        if (pending === 0) {
          rafRef.current = null;
          root.dataset.st = "idle";
          cfgRef.current.onDone?.();
          return;
        }
        rafRef.current = window.requestAnimationFrame(step);
      };
      rafRef.current = window.requestAnimationFrame(step);
    }, [cells, settle, stop]);

    useImperativeHandle(ref, () => ({ play }), [play]);

    /**
     * Before the first paint, "mount" and "inview" text starts as frozen glyph
     * soup so it never flashes its final form first. (The server markup stays
     * final text, so it also reads without JavaScript.)
     */
    useIsoLayoutEffect(() => {
      if (trigger !== "mount" && trigger !== "inview") return;
      if (prefersReducedMotion()) return;
      const glyphs = Array.from(cfgRef.current.charset);
      if (glyphs.length === 0) return;
      cells().forEach((cell) => {
        cell.dataset.s = "scramble";
        cell.dataset.g = glyphs[Math.floor(Math.random() * glyphs.length)];
      });
    }, [trigger, cells]);

    /* The trigger decides when the first decode starts. */
    useEffect(() => {
      if (trigger === "mount") {
        play();
        return stop;
      }
      if (trigger === "inview") {
        const root = rootRef.current;
        if (!root || typeof IntersectionObserver === "undefined") {
          play();
          return stop;
        }
        const io = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              io.disconnect();
              play();
            }
          },
          { threshold: 0.35 },
        );
        io.observe(root);
        return () => {
          io.disconnect();
          stop();
        };
      }
      return stop;
    }, [trigger, play, stop]);

    /* New text or a new replayKey is an explicit request to decode again. */
    useEffect(() => {
      /* Compare with what last played, so React Strict Mode's double effect
         run on mount never counts as a change. */
      if (lastRef.current.text === text && lastRef.current.replayKey === replayKey) {
        return;
      }
      lastRef.current = { text, replayKey };
      play();
    }, [text, replayKey, play]);

    const hoverProps =
      trigger === "hover"
        ? {
            onPointerEnter: () => {
              if (rootRef.current?.dataset.st !== "playing") play();
            },
            onFocus: () => {
              if (rootRef.current?.dataset.st !== "playing") play();
            },
          }
        : {};

    return (
      <Tag
        ref={rootRef}
        className={`st-root${className ? ` ${className}` : ""}`}
        data-st="idle"
        style={style}
        tabIndex={tabIndex}
        {...hoverProps}
      >
        <span className="st-sr">{text}</span>
        <span className="st-visual" aria-hidden="true">
          {tokenize(text).map((token, wordIndex) => {
            if (/^\s+$/.test(token)) {
              return token.includes("\n") ? (
                <br key={`b${wordIndex}`} />
              ) : (
                " "
              );
            }
            return (
              <span className="st-w" key={`w${wordIndex}`}>
                {Array.from(token).map((char, charIndex) => (
                  <span className="st-c" data-s="done" key={charIndex}>
                    <span className="st-r">{char}</span>
                  </span>
                ))}
              </span>
            );
          })}
        </span>
      </Tag>
    );
  },
);
