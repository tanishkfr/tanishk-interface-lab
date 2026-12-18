/**
 * CARD PREVIEW — Spotlight Cards.
 *
 * The real component's look at its natural proportions: two feature
 * cards stacked on a flat ground, one acid light crossing both of them
 * and the gap between, led by a small pointer. Each card reads the light
 * relative to itself, exactly as the component does, so the hairline
 * borders darken and the surfaces warm as it passes. Pure CSS: two
 * registered numbers (--ssp-lx / --ssp-ly, % of the stack) animated at
 * 6 s and 3 s, so the loop closes seamlessly.
 */

const CSS = `
@property --ssp-lx { syntax: "<number>"; inherits: true; initial-value: 34; }
@property --ssp-ly { syntax: "<number>"; inherits: true; initial-value: 30; }

.ssp-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  container-type: inline-size;
  display: grid;
  place-items: center;
  background: #dcd4f1;
  color: #252620;
  font-family: var(--font-lab-sans, ui-sans-serif, system-ui, sans-serif);
}

.ssp-stack {
  position: relative;
  width: 80cqw;
  display: grid;
  grid-template-rows: 1fr 1fr;
  row-gap: 4cqw;
  animation:
    ssp-x 6s cubic-bezier(0.37, 0, 0.63, 1) infinite,
    ssp-y 3s cubic-bezier(0.37, 0, 0.63, 1) -0.75s infinite;
}

@keyframes ssp-x {
  0%, 100% { --ssp-lx: 12; }
  50% { --ssp-lx: 88; }
}

@keyframes ssp-y {
  0%, 100% { --ssp-ly: 8; }
  50% { --ssp-ly: 92; }
}

/* Light in card space: each card is the full width and ~48% of the height. */
.ssp-card {
  --cx: calc(var(--ssp-lx) * 1%);
  --cy: calc((var(--ssp-ly) - var(--oy)) * 2.0833%);
  position: relative;
  border-radius: 5.2cqw;
  background: #faf9f3;
  box-shadow: inset 0 0 0 1px rgba(37, 38, 32, 0.2);
}

.ssp-card:nth-child(1) { --oy: 0; }
.ssp-card:nth-child(2) { --oy: 52; }

.ssp-sheen,
.ssp-ring {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
}

.ssp-sheen {
  background: radial-gradient(
    42cqw circle at var(--cx) var(--cy),
    rgba(229, 233, 75, 0.95),
    rgba(229, 233, 75, 0) 100%
  );
}

.ssp-ring {
  z-index: 2;
  box-sizing: border-box;
  padding: max(1.5px, 0.5cqw);
  background: radial-gradient(
    36cqw circle at var(--cx) var(--cy),
    #252620 0%,
    rgba(37, 38, 32, 0.45) 42%,
    rgba(37, 38, 32, 0) 100%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
}

/* The pool in the gap between the cards: the strip catches the light too. */
.ssp-pool {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 4cqw;
  transform: translateY(-50%);
  background: radial-gradient(
    30cqw circle at calc(var(--ssp-lx) * 1%) calc(2cqw + (var(--ssp-ly) - 50) * 0.8cqw),
    #e5e94b 0%,
    rgba(229, 233, 75, 0) 100%
  );
}

.ssp-body {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  padding: 4.8cqw 5cqw 5cqw;
}

.ssp-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 3cqw;
}

.ssp-icon {
  display: grid;
  place-items: center;
  width: 9.6cqw;
  height: 9.6cqw;
  border-radius: 2.9cqw;
  background: color-mix(in srgb, #e5e94b 34%, #faf9f3);
  box-shadow: inset 0 0 0 1px rgba(37, 38, 32, 0.2);
}

.ssp-icon svg {
  width: 5.4cqw;
  height: 5.4cqw;
  display: block;
}

.ssp-tag {
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.9cqw);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #5b5c50;
  line-height: 1;
}

.ssp-title {
  display: block;
  font-size: 4.9cqw;
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.ssp-text {
  display: block;
  margin-top: 1.3cqw;
  font-size: max(9px, 3.7cqw);
  line-height: 1.45;
  color: #5b5c50;
}

/* A small pointer leads the light. */
.ssp-cursor {
  position: absolute;
  z-index: 5;
  left: calc(var(--ssp-lx) * 1%);
  top: calc(var(--ssp-ly) * 1%);
  width: 5.4cqw;
  height: 5.4cqw;
  margin: -0.6cqw 0 0 -0.6cqw;
  filter: drop-shadow(0 1px 1px rgba(37, 38, 32, 0.35));
}

.ssp-root, .ssp-root * { animation-play-state: paused; }
[data-inview] .ssp-root, [data-inview] .ssp-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) {
  .ssp-root *, .ssp-root { animation: none !important; }
}
`;

const svg = {
  viewBox: "0 0 20 20",
  fill: "none",
  stroke: "#252620",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};

const CARDS = [
  {
    tag: "Sync",
    title: "Offline first",
    body: "Edit on a plane. Changes merge cleanly the moment you reconnect.",
    icon: (
      <svg {...svg}>
        <path d="M4.5 9.5a5.5 5.5 0 0 1 10-2" />
        <path d="M15.5 4v3.5H12" />
        <path d="M15.5 10.5a5.5 5.5 0 0 1-10 2" />
        <path d="M4.5 16v-3.5H8" />
      </svg>
    ),
  },
  {
    tag: "History",
    title: "Every version, kept",
    body: "Scrub back through ninety days of snapshots and restore a paragraph.",
    icon: (
      <svg {...svg}>
        <circle cx="10" cy="10" r="6.5" />
        <path d="M10 6.2V10l2.6 1.6" />
      </svg>
    ),
  },
];

export default function SpotlightCardsPreview() {
  return (
    <div className="ssp-root">
      <style>{CSS}</style>
      <div className="ssp-stack">
        <span className="ssp-pool" aria-hidden="true" />
        {CARDS.map((card) => (
          <div className="ssp-card" key={card.tag}>
            <span className="ssp-sheen" aria-hidden="true" />
            <div className="ssp-body">
              <div className="ssp-top">
                <span className="ssp-icon">{card.icon}</span>
                <span className="ssp-tag">{card.tag}</span>
              </div>
              <span className="ssp-title">{card.title}</span>
              <span className="ssp-text">{card.body}</span>
            </div>
            <span className="ssp-ring" aria-hidden="true" />
          </div>
        ))}
        <svg className="ssp-cursor" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path
            d="M3 2 16.5 9.2 10.2 11 8 17.5Z"
            fill="#252620"
            stroke="#faf9f3"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
