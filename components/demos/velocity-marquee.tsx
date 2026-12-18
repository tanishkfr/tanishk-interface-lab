"use client";

import { useState } from "react";
import { VelocityMarquee } from "@/components/lab/velocity-marquee/velocity-marquee";
import "./velocity-marquee-demo.css";
import type { DemoProps } from "./demo-host";

/**
 * SAMPLE — a reading app's long-form page.
 *
 * Two rows hang from a sticky band and move in opposite directions.
 * Scroll the article: both speed up with the scroll, flip when you
 * scroll back up, and lean into the motion. A pause control is part of
 * the page, as moving content should always have one.
 */

const WORDS = ["Slow down", "Speed up", "Look closer", "Keep going"];

const CHIPS: { label: string; tone: string }[] = [
  { label: "Longform", tone: "#dcd4f1" },
  { label: "Field notes", tone: "#d3e8df" },
  { label: "Maps", tone: "#f1c7b9" },
  { label: "Interviews", tone: "#cad9e8" },
  { label: "Essays", tone: "#e1e7bb" },
  { label: "Letters", tone: "#f9c8b6" },
  { label: "Archive", tone: "#dcd4f1" },
];

function Star() {
  return (
    <svg className="dm-vm-star" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 1.5 14.6 9.4 22.5 12 14.6 14.6 12 22.5 9.4 14.6 1.5 12 9.4 9.4Z" />
    </svg>
  );
}

const WORD_ITEMS = WORDS.map((word) => ({
  id: word,
  content: (
    <span className="dm-vm-word">
      {word}
      <Star />
    </span>
  ),
}));

const CHIP_ITEMS = CHIPS.map((chip) => ({
  id: chip.label,
  content: (
    <span className="dm-vm-chip" style={{ background: chip.tone }}>
      {chip.label}
    </span>
  ),
}));

export default function VelocityMarqueeDemo({ values }: DemoProps) {
  const baseSpeed = Number(values.baseSpeed ?? 60);
  const velocityGain = Number(values.velocityGain ?? 1);
  const skew = values.skew === undefined ? true : Boolean(values.skew);
  const [paused, setPaused] = useState(false);

  return (
    <div className="dm-vm-root">
      <div className="dm-vm-band">
        <div className="dm-vm-rowhead">
          <span className="dm-vm-eyebrow">Tideline · scroll to push</span>
          <button
            type="button"
            className="dm-vm-pause"
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? "Resume motion" : "Pause motion"}
          </button>
        </div>
        <VelocityMarquee
          label="Reading modes"
          items={WORD_ITEMS}
          baseSpeed={baseSpeed}
          velocityGain={velocityGain}
          skew={skew}
          gap={44}
          paused={paused}
          direction={1}
        />
        <div className="dm-vm-gapline" />
        <VelocityMarquee
          label="Topics"
          items={CHIP_ITEMS}
          baseSpeed={baseSpeed * 0.7}
          velocityGain={velocityGain}
          skew={skew}
          gap={12}
          paused={paused}
          direction={-1}
          pauseOnHover
        />
      </div>

      <article className="dm-vm-article">
        <p className="dm-vm-kicker">Dispatch 14 · 9 min read</p>
        <h2 className="dm-vm-title">The speed of attention</h2>
        <p className="dm-vm-lede">
          Nobody reads at one speed. A page asks to be skimmed, then studied,
          then skimmed again, and the best interfaces let that rhythm show.
        </p>
        <p>
          When we started Tideline we timed forty readers on the same essay.
          The fastest finished in four minutes and remembered the argument; the
          slowest took thirty and remembered the sentences. Neither was wrong.
          What surprised us was how often one person was both, within a single
          page.
        </p>
        <h3>Fast is a gesture, not a setting</h3>
        <p>
          People flick when they are hunting and drag when they are reading. A
          flick is information: it says “not here, keep going”. Most screens
          throw that signal away and move at the same pace regardless. We keep
          it, and let the page answer in kind.
        </p>
        <p>
          Scroll hard and the headlines at the top of this page lean forward
          and run. Ease off and they settle back to a walking pace. Scroll the
          other way and they turn around with you, the way a crowd turns when
          one person stops and looks back.
        </p>
        <h3>Motion should be optional</h3>
        <p>
          Anything that moves on its own needs a way to stop. The pause control
          above is not decoration: it is the difference between an animation a
          reader can live with and one they have to leave. Hover stops a row,
          focus stops it, and a system preference for reduced motion replaces
          it with a still row you can scroll by hand.
        </p>
        <p>
          We measured the effect on completion, too. Readers who could feel the
          page respond to their own speed finished more essays and abandoned
          fewer halfway. It is a small thing: the page noticing you.
        </p>
        <h3>What we kept out</h3>
        <p>
          No parallax, no snapping, no hijacked scrollbars. The rows are the
          only thing that moves, and they move because you did. Everything
          below them is plain text that sits still and waits for you to catch
          up.
        </p>
        <p className="dm-vm-end">— End of dispatch. Scroll back up to watch the rows turn.</p>
      </article>
    </div>
  );
}
