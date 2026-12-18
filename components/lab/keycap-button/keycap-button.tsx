"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import "./keycap-button.css";

export type KeycapTone = "acid" | "ink" | "paper" | "coral";
export type KeycapSize = "sm" | "md" | "lg";

export type KeycapButtonProps = {
  /** Idle label, e.g. "Send invoice". */
  label: string;
  /** Shown with a check once `onPress` has resolved. */
  doneLabel?: string;
  /** Shown with a spinner while `onPress` is pending. */
  workingLabel?: string;
  /** Shown after `onPress` rejects; pressing again retries. */
  errorLabel?: string;
  /**
   * Runs on release. Return a promise and the key stays sunk and shows the
   * working state until it settles; reject it to show the error state.
   */
  onPress?: () => void | Promise<void>;
  tone?: KeycapTone;
  size?: KeycapSize;
  /**
   * A key hint drawn on the cap, e.g. "⌘ ↵", "Ctrl+Enter" or "Mod+S".
   * `Mod` means ⌘ on Apple platforms and Ctrl elsewhere.
   */
  shortcut?: string;
  /** Also listen for `shortcut` on the whole window and press the key. */
  bindShortcut?: boolean;
  /** Milliseconds the done state stays before the label returns. 0 keeps it. */
  resetAfter?: number;
  disabled?: boolean;
  className?: string;
};

type Phase = "idle" | "working" | "done" | "error";

/** A promise that settles instantly would flash the working state; floor it. */
const MIN_WORKING_MS = 450;
const SHORTCUT_FLASH_MS = 150;

/* ------------------------------------------------------------------ */
/* Shortcut parsing                                                    */
/* ------------------------------------------------------------------ */

type Mods = { meta: boolean; ctrl: boolean; alt: boolean; shift: boolean };
type KeyToken = { glyph: string; name: string };
type Parsed = { mods: Mods; key: string; tokens: KeyToken[]; mod: boolean };

const MOD_WORDS: Record<string, "meta" | "ctrl" | "alt" | "shift" | "mod"> = {
  "⌘": "meta",
  cmd: "meta",
  command: "meta",
  meta: "meta",
  "⌃": "ctrl",
  ctrl: "ctrl",
  control: "ctrl",
  "⌥": "alt",
  alt: "alt",
  option: "alt",
  opt: "alt",
  "⇧": "shift",
  shift: "shift",
  mod: "mod",
};

const KEY_WORDS: Record<string, string> = {
  "↵": "enter",
  return: "enter",
  enter: "enter",
  esc: "escape",
  escape: "escape",
  space: "space",
  "␣": "space",
  del: "delete",
  backspace: "backspace",
  tab: "tab",
};

function parseShortcut(input: string | undefined): Parsed | null {
  if (!input) return null;
  const words = input
    .replace(/[⌘⌃⌥⇧↵␣]/g, " $& ")
    .split(/[\s+]+/)
    .filter(Boolean);
  if (words.length === 0) return null;

  const mods: Mods = { meta: false, ctrl: false, alt: false, shift: false };
  let mod = false;
  const tokens: KeyToken[] = [];
  let key = "";

  words.forEach((word, index) => {
    const lower = word.toLowerCase();
    const isLast = index === words.length - 1;
    const asMod = MOD_WORDS[word] ?? MOD_WORDS[lower];
    if (asMod && !(isLast && words.length === 1)) {
      if (asMod === "mod") mod = true;
      else mods[asMod] = true;
      tokens.push({ glyph: word, name: asMod });
      return;
    }
    const normal = KEY_WORDS[word] ?? KEY_WORDS[lower] ?? lower;
    key = normal;
    tokens.push({ glyph: word, name: normal });
  });

  return key ? { mods, key, tokens, mod } : null;
}

function glyphFor(token: KeyToken, mac: boolean) {
  /* A symbol typed by the author is shown as typed; words adapt to the platform. */
  if (/^[⌘⌃⌥⇧]$/.test(token.glyph)) return token.glyph;
  switch (token.name) {
    case "meta":
      return mac ? "⌘" : "Win";
    case "mod":
      return mac ? "⌘" : "Ctrl";
    case "ctrl":
      return mac ? "⌃" : "Ctrl";
    case "alt":
      return mac ? "⌥" : "Alt";
    case "shift":
      return mac ? "⇧" : "Shift";
    case "enter":
      return "↵";
    case "escape":
      return "Esc";
    case "space":
      return "Space";
    case "backspace":
      return "⌫";
    case "tab":
      return "Tab";
    default:
      return token.glyph.length === 1 ? token.glyph.toUpperCase() : token.glyph;
  }
}

function ariaShortcut(parsed: Parsed, mac: boolean) {
  const parts: string[] = [];
  if (parsed.mods.ctrl || (parsed.mod && !mac)) parts.push("Control");
  if (parsed.mods.meta || (parsed.mod && mac)) parts.push("Meta");
  if (parsed.mods.alt) parts.push("Alt");
  if (parsed.mods.shift) parts.push("Shift");
  const key =
    parsed.key === "enter"
      ? "Enter"
      : parsed.key === "escape"
        ? "Escape"
        : parsed.key === "space"
          ? "Space"
          : parsed.key.length === 1
            ? parsed.key.toUpperCase()
            : parsed.key;
  parts.push(key);
  return parts.join("+");
}

function matches(parsed: Parsed, event: KeyboardEvent, mac: boolean) {
  const wantMeta = parsed.mods.meta || (parsed.mod && mac);
  const wantCtrl = parsed.mods.ctrl || (parsed.mod && !mac);
  if (event.metaKey !== wantMeta || event.ctrlKey !== wantCtrl) return false;
  if (event.altKey !== parsed.mods.alt || event.shiftKey !== parsed.mods.shift) return false;
  const pressed = event.key === " " ? "space" : event.key.toLowerCase();
  return pressed === parsed.key;
}

function isEditable(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

/* Platform never changes; the server snapshot is false, so hydration is safe. */
const subscribeNever = () => () => {};
const readIsMac = () => /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent || "");

/**
 * KEYCAP BUTTON — a physical-feeling call to action.
 *
 * Pressing sinks the key and collapses its shadow. On release it runs
 * `onPress`; the legend morphs idle → working → done (or error, with a
 * retry), while the key stays down for as long as work is in flight. A
 * polite live region announces each change, the button stays focusable
 * while it works, and an optional shortcut can be bound to the window.
 */
export function KeycapButton({
  label,
  doneLabel = "Done",
  workingLabel = "Working",
  errorLabel = "Try again",
  onPress,
  tone = "acid",
  size = "md",
  shortcut,
  bindShortcut = false,
  resetAfter = 1800,
  disabled = false,
  className,
}: KeycapButtonProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [down, setDown] = useState(false);
  const [flash, setFlash] = useState(false);
  const mac = useSyncExternalStore(subscribeNever, readIsMac, () => false);
  const [status, setStatus] = useState("");

  const phaseRef = useRef<Phase>("idle");
  const mountedRef = useRef(true);
  const timers = useRef<Set<number>>(new Set());
  const latest = useRef({ onPress, doneLabel, workingLabel, errorLabel, resetAfter, disabled });

  useEffect(() => {
    latest.current = { onPress, doneLabel, workingLabel, errorLabel, resetAfter, disabled };
  });

  useEffect(() => {
    mountedRef.current = true;
    const pending = timers.current;
    return () => {
      mountedRef.current = false;
      pending.forEach((id) => window.clearTimeout(id));
      pending.clear();
    };
  }, []);

  const wait = useCallback((ms: number) => {
    return new Promise<void>((resolve) => {
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        resolve();
      }, ms);
      timers.current.add(id);
    });
  }, []);

  /* Re-announces a repeated message by alternating an invisible char. */
  const announce = useCallback((text: string) => {
    setStatus((current) => (current === text ? `${text}\u200B` : text));
  }, []);

  const go = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const run = useCallback(async () => {
    const now = latest.current;
    if (now.disabled || phaseRef.current === "working") return;
    go("working");
    announce(`${now.workingLabel}…`);
    const started = Date.now();
    let failed = false;
    try {
      await now.onPress?.();
    } catch {
      failed = true;
    }
    const remaining = MIN_WORKING_MS - (Date.now() - started);
    if (remaining > 0) await wait(remaining);
    if (!mountedRef.current) return;

    const after = latest.current;
    if (failed) {
      go("error");
      announce(`Failed. ${after.errorLabel}.`);
      return;
    }
    go("done");
    announce(after.doneLabel);
    if (after.resetAfter > 0) {
      await wait(after.resetAfter);
      if (mountedRef.current && phaseRef.current === "done") go("idle");
    }
  }, [announce, go, wait]);

  const parsed = useMemo(() => parseShortcut(shortcut), [shortcut]);

  /* Global shortcut: sink the key briefly, then press it. */
  useEffect(() => {
    if (!bindShortcut || !parsed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || latest.current.disabled) return;
      if (phaseRef.current === "working") return;
      if (!matches(parsed, event, mac)) return;
      const hasCommandMod = event.metaKey || event.ctrlKey || event.altKey;
      if (!hasCommandMod && isEditable(event.target)) return;
      event.preventDefault();
      setFlash(true);
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        setFlash(false);
      }, SHORTCUT_FLASH_MS);
      timers.current.add(id);
      void run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bindShortcut, parsed, mac, run]);

  const working = phase === "working";

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!working) setDown(true);
  };
  const onPointerEnter = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" && event.buttons === 1 && !working) setDown(true);
  };
  const release = () => setDown(false);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if ((event.key === " " || event.key === "Enter") && !event.repeat && !working) setDown(true);
  };
  const onKeyUp = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === " " || event.key === "Enter") setDown(false);
  };

  const sunk = down || flash || working;

  return (
    <span
      className={`kc-root${className ? ` ${className}` : ""}`}
      data-tone={tone}
      data-size={size}
      data-phase={phase}
      data-sunk={sunk ? "true" : undefined}
      data-flash={flash ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
    >
      <button
        type="button"
        className="kc-btn"
        disabled={disabled}
        aria-disabled={working ? true : undefined}
        aria-keyshortcuts={parsed ? ariaShortcut(parsed, mac) : undefined}
        onClick={() => {
          if (!working) void run();
        }}
        onPointerDown={onPointerDown}
        onPointerEnter={onPointerEnter}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={release}
        onDragStart={(event) => event.preventDefault()}
      >
        <span className="kc-cap">
          <span className="kc-faces">
            <span className="kc-face kc-face--idle" aria-hidden={phase !== "idle"}>
              {label}
            </span>
            <span className="kc-face kc-face--working" aria-hidden={phase !== "working"}>
              <svg className="kc-spin" viewBox="0 0 20 20" width="1.05em" height="1.05em" aria-hidden="true" focusable="false">
                <circle className="kc-spin-track" cx="10" cy="10" r="7.5" />
                <circle className="kc-spin-arc" cx="10" cy="10" r="7.5" />
              </svg>
              {workingLabel}
            </span>
            <span className="kc-face kc-face--done" aria-hidden={phase !== "done"}>
              <svg className="kc-check" viewBox="0 0 20 20" width="1.05em" height="1.05em" aria-hidden="true" focusable="false">
                <path d="M4.5 10.5 8.3 14.2 15.6 6" />
              </svg>
              {doneLabel}
            </span>
            <span className="kc-face kc-face--error" aria-hidden={phase !== "error"}>
              <svg className="kc-warn" viewBox="0 0 20 20" width="1.05em" height="1.05em" aria-hidden="true" focusable="false">
                <path d="M10 5.2v6M10 14.6v.1" />
              </svg>
              {errorLabel}
            </span>
          </span>
          {parsed ? (
            <span className="kc-keys" aria-hidden="true">
              {parsed.tokens.map((token, index) => (
                <kbd className="kc-kbd" key={`${token.name}-${index}`}>
                  {glyphFor(token, mac)}
                </kbd>
              ))}
            </span>
          ) : null}
        </span>
      </button>
      <span className="kc-sr" role="status" aria-live="polite">
        {status}
      </span>
    </span>
  );
}
