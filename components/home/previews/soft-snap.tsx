/**
 * CATALOG PREVIEW — Soft Snap.
 *
 * The real lane, running by itself: field-journal cards in a scrolling
 * column that settle, one after another, with their top edge on the
 * settle line. Each settle carries a little overshoot and spring, the
 * way proximity snapping feels with a decent trackpad flick.
 * CSS only, 6 s, three settles, seamless.
 */

type Note = {
  id: string;
  title: string;
  meta: string;
  line: string;
  tone: string;
};

const NOTES: Record<"a" | "b" | "c", Note> = {
  a: {
    id: "012",
    title: "Wayfinding in dense tables",
    meta: "Field note · 6 min",
    line: "What survived a week of real use.",
    tone: "#f9c8b6",
  },
  b: {
    id: "011",
    title: "The shape of a review step",
    meta: "Field note · 9 min",
    line: "Why accept is the least interesting part.",
    tone: "#dcd4f1",
  },
  c: {
    id: "010",
    title: "Quiet motion in editorial",
    meta: "Field note · 4 min",
    line: "Ambient fields and the discipline of stillness.",
    tone: "#d3e8df",
  },
};

/* Lane order. Starts on A with C above and B below, and ends the same
   way three settles later, so the loop has no visible seam. */
const STRIP: Note[] = [NOTES.c, NOTES.a, NOTES.b, NOTES.c, NOTES.a, NOTES.b];

const CARD_H = 43; // cqw
const GAP = 6; // cqw
const STEP = CARD_H + GAP;
const SETTLE = 9; // cqw, from the lane top

/** Under-damped spring from rest to 1, with overshoot. x in 0..1. */
function spring(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const w = 15;
  const z = 0.6;
  const wd = w * Math.sqrt(1 - z * z);
  const k = (z * w) / wd;
  return (
    1 -
    Math.exp(-z * w * x) * (Math.cos(wd * x) + k * Math.sin(wd * x))
  );
}

function stripY(t: number): number {
  // three settles, each in its own third of the loop
  const seg = t * 3;
  const k = Math.min(2, Math.floor(seg));
  const u = seg - k;
  const x = (u - 0.2) / 0.5;
  return -STEP * (k + spring(x));
}

function frames(steps = 150): string {
  let out = "";
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = stripY(t === 1 ? 1 - 1e-9 : t);
    out += `${(t * 100).toFixed(2)}%{transform:translateY(${y.toFixed(2)}cqw)}`;
  }
  return out;
}

const LANE_W = 84; // cqw
const LANE_H = 88; // cqw

const CSS = `
.ssv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #f3f1e8;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.ssv-root *, .ssv-root *::before, .ssv-root *::after { box-sizing: border-box; }

.ssv-lane {
  position: absolute;
  left: ${(100 - LANE_W) / 2}cqw;
  top: 5.5cqw;
  width: ${LANE_W}cqw;
  height: ${LANE_H}cqw;
  overflow: hidden;
  background: #fbfaf5;
  border: 1px solid #252620;
}
.ssv-strip {
  position: absolute;
  left: 4cqw;
  top: ${SETTLE - STEP}cqw;
  width: ${LANE_W - 8}cqw;
  animation: ssv-strip 6s linear infinite;
  will-change: transform;
}
.ssv-card {
  display: grid;
  grid-template-columns: 29cqw 1fr;
  gap: 3.6cqw;
  height: ${CARD_H}cqw;
  margin-bottom: ${GAP}cqw;
  padding: 3.2cqw;
  background: #ffffff;
  border: 1px solid #252620;
  border-radius: 2.4cqw;
}
.ssv-poster {
  position: relative;
  border: 1px solid #252620;
  border-radius: 1.6cqw;
  overflow: hidden;
}
.ssv-poster::before {
  content: "";
  position: absolute;
  inset: 2.4cqw;
  border: 1px solid rgba(20, 20, 24, 0.28);
  border-radius: 1cqw;
}
.ssv-index {
  position: absolute;
  left: 4.2cqw;
  bottom: 3.6cqw;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: 6.4cqw;
  font-weight: 500;
  letter-spacing: -0.03em;
  line-height: 1;
}
.ssv-body { min-width: 0; padding-top: 0.4cqw; }
.ssv-meta {
  margin: 0;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.8cqw);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #6a6a70;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ssv-title {
  margin: 1.8cqw 0 0;
  font-size: 5.1cqw;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.08;
}
.ssv-line {
  margin: 2cqw 0 0;
  font-size: max(9px, 3.5cqw);
  line-height: 1.4;
  color: #5c5c64;
}

.ssv-settle {
  position: absolute;
  left: 0; right: 0;
  top: ${SETTLE}cqw;
  z-index: 3;
  height: 0;
  border-top: 1px dashed #252620;
  pointer-events: none;
}
.ssv-chip {
  position: absolute;
  right: 2.6cqw;
  bottom: 0.7cqw;
  padding: 0.9cqw 1.9cqw;
  background: #e5e94b;
  border: 1px solid #252620;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.8cqw);
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  line-height: 1;
}

.ssv-cap {
  position: absolute;
  left: ${(100 - LANE_W) / 2}cqw;
  right: ${(100 - LANE_W) / 2}cqw;
  bottom: 0;
  height: ${104 - 5.5 - LANE_H}cqw;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 3cqw);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #252620;
}
.ssv-cap b { font-weight: 700; }

@keyframes ssv-strip { ${frames()} }

.ssv-root, .ssv-root * { animation-play-state: paused; }
[data-inview] .ssv-root, [data-inview] .ssv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .ssv-root *, .ssv-root { animation: none !important; } }
`;

export default function SoftSnapPreview() {
  return (
    <div className="ssv-root">
      <style>{CSS}</style>

      <div className="ssv-lane">
        <div className="ssv-strip">
          {STRIP.map((n, i) => (
            <article className="ssv-card" key={i}>
              <div className="ssv-poster" style={{ background: n.tone }}>
                <span className="ssv-index">{n.id}</span>
              </div>
              <div className="ssv-body">
                <p className="ssv-meta">{n.meta}</p>
                <h3 className="ssv-title">{n.title}</h3>
                <p className="ssv-line">{n.line}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="ssv-settle" aria-hidden="true">
          <span className="ssv-chip">settle</span>
        </div>
      </div>

      <div className="ssv-cap" aria-hidden="true">
        <span>
          <b>Field</b> journal
        </span>
        <span>proximity</span>
      </div>
    </div>
  );
}
