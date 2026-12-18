"use client";

import { useEffect, useRef, useState } from "react";
import {
  SCRAMBLE_CHARSETS,
  ScrambleText,
  type ScrambleTextHandle,
  type ScrambleTrigger,
} from "@/components/lab/scramble-text/scramble-text";
import "./scramble-text-demo.css";
import type { DemoProps } from "./demo-host";

/**
 * SAMPLE — an editorial hero.
 *
 * The headline decodes on the trigger chosen in the controls. Below it a
 * list of phrases drives a second, larger line: picking one (or letting the
 * cycle run) changes `text`, which replays the decode.
 */

const PHRASES = [
  "Small details.",
  "Lasting marks.",
  "Made to move.",
  "Nothing wasted.",
];

const TRIGGERS: ScrambleTrigger[] = ["mount", "inview", "hover", "manual"];

const TRIGGER_HINT: Record<ScrambleTrigger, string> = {
  mount: "Decodes when the page loads. Use Decode again to replay.",
  inview: "Decodes the first time it scrolls into view. Use Decode again to replay.",
  hover: "Hover or focus the headline to decode it.",
  manual: "Nothing starts by itself. Use Decode again, or pick a phrase.",
};

export default function ScrambleTextDemo({ values }: DemoProps) {
  const duration = Number(values.duration ?? 900);
  const charsetKey = String(values.charset ?? "letters");
  const charset =
    charsetKey in SCRAMBLE_CHARSETS
      ? SCRAMBLE_CHARSETS[charsetKey as keyof typeof SCRAMBLE_CHARSETS]
      : SCRAMBLE_CHARSETS.letters;
  const requested = String(values.trigger ?? "mount") as ScrambleTrigger;
  const trigger = TRIGGERS.includes(requested) ? requested : "mount";

  const headlineRef = useRef<ScrambleTextHandle>(null);
  const [phrase, setPhrase] = useState(0);
  const [cycling, setCycling] = useState(false);
  const [done, setDone] = useState("Waiting for the first decode.");

  useEffect(() => {
    if (!cycling) return;
    const id = window.setInterval(
      () => setPhrase((current) => (current + 1) % PHRASES.length),
      Math.max(1600, duration + 1300),
    );
    return () => window.clearInterval(id);
  }, [cycling, duration]);

  const stamp = (what: string) =>
    setDone(
      `${what} decoded at ${new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })}`,
    );

  return (
    <div className="dm-st-root">
      <article className="dm-st-hero" aria-label="Editorial hero">
        <header className="dm-st-top">
          <span>Issue 07 · Type &amp; motion</span>
          <span className="dm-st-chip">Spring edit</span>
        </header>

        <ScrambleText
          key={`${trigger}`}
          ref={headlineRef}
          as="h2"
          className="dm-st-headline"
          text="Set in type. Built to move."
          duration={duration}
          charset={charset}
          trigger={trigger}
          onDone={() => stamp("Headline")}
          {...(trigger === "hover" ? { tabIndex: 0 } : {})}
        />

        <div className="dm-st-row">
          <button
            type="button"
            className="dm-st-btn"
            onClick={() => headlineRef.current?.play()}
          >
            Decode again
          </button>
          <p className="dm-st-hint">{TRIGGER_HINT[trigger]}</p>
        </div>

        <div className="dm-st-rule" />

        <div className="dm-st-phrases">
          <div className="dm-st-list-head">
            <span>Phrases</span>
            <button
              type="button"
              className="dm-st-btn dm-st-btn--ghost"
              aria-pressed={cycling}
              onClick={() => setCycling((on) => !on)}
            >
              {cycling ? "Stop cycling" : "Cycle"}
            </button>
          </div>

          <ul className="dm-st-list">
            {PHRASES.map((entry, index) => (
              <li key={entry}>
                <button
                  type="button"
                  className="dm-st-pick"
                  aria-pressed={index === phrase}
                  onClick={() => {
                    setCycling(false);
                    setPhrase(index);
                  }}
                >
                  <span className="dm-st-num">0{index + 1}</span>
                  {entry}
                </button>
              </li>
            ))}
          </ul>

          <ScrambleText
            as="p"
            className="dm-st-big"
            text={PHRASES[phrase]}
            duration={duration}
            charset={charset}
            trigger="manual"
          />
        </div>

        <footer className="dm-st-foot" role="status" aria-live="polite">
          {done}
        </footer>
      </article>
    </div>
  );
}
