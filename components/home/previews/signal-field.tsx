/**
 * CATALOG PREVIEW — Signal Field.
 *
 * The real thing at rest, running by itself: a field of ink glyphs whose
 * density drifts (two compositions cross-fading), with the dense cells
 * burning violet, and a pointer that glides across it leaving a quiet
 * clearing behind it, as the component does under a real pointer.
 * Compositor-only motion, CSS only, 6 s, seamless.
 */

const COLS = 20;
const ROWS = 21;
const TAU = Math.PI * 2;

function flowA(x: number, y: number): number {
  const a =
    Math.sin(x * 0.5 + y * 0.29) +
    Math.sin(y * 0.66 - x * 0.21 + 1.7) +
    Math.sin((x + y) * 0.19 + 3.1);
  return (a + 3) / 6;
}
function flowB(x: number, y: number): number {
  const a =
    Math.sin(x * 0.43 - y * 0.34 + 2.2) +
    Math.sin(y * 0.58 + x * 0.27 + 0.4) +
    Math.sin((x - y) * 0.23 + 5.1);
  return (a + 3) / 6;
}

const RAMP = ["·", "·", ":", "+", "×", "#", "@"];

function cells(fn: (x: number, y: number) => number) {
  return Array.from({ length: COLS * ROWS }, (_, i) => {
    const v = fn(i % COLS, Math.floor(i / COLS));
    const band = Math.min(RAMP.length - 1, Math.floor(v * RAMP.length));
    return { ch: RAMP[band], band };
  });
}
const FIELD_A = cells(flowA);
const FIELD_B = cells(flowB);

/** Pointer path, centre as a fraction of the tile. Periodic in t. */
function path(t: number): [number, number] {
  return [
    0.5 + 0.3 * Math.sin(TAU * t),
    0.5 + 0.27 * Math.sin(2 * TAU * t + 0.6),
  ];
}
const TILE_W = 84; // cqw
const TILE_H = 88; // cqw
const HOLE = 40; // cqw, diameter of the clearing
const ARROW = 8; // cqw

function frames(offset: number, steps = 60): string {
  let out = "";
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [fx, fy] = path(t);
    const x = fx * TILE_W - offset;
    const y = fy * TILE_H - offset;
    out += `${(t * 100).toFixed(2)}%{transform:translate(${x.toFixed(2)}cqw,${y.toFixed(2)}cqw)}`;
  }
  return out;
}

const CSS = `
.sfv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #f3f1e8;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.sfv-root *, .sfv-root *::before, .sfv-root *::after { box-sizing: border-box; }

.sfv-tile {
  position: absolute;
  left: ${(100 - TILE_W) / 2}cqw;
  top: 5.5cqw;
  width: ${TILE_W}cqw;
  height: ${TILE_H}cqw;
  overflow: hidden;
  background: #fbfaf5;
  border: 1px solid #252620;
}

.sfv-layer {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(${COLS}, 1fr);
  grid-template-rows: repeat(${ROWS}, 1fr);
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: 3.8cqw;
  font-weight: 700;
  user-select: none;
}
.sfv-layer i {
  display: grid;
  place-items: center;
  font-style: normal;
  line-height: 1;
}
.sfv-b0 { opacity: 0.16; }
.sfv-b1 { opacity: 0.2; }
.sfv-b2 { opacity: 0.32; }
.sfv-b3 { opacity: 0.5; }
.sfv-b4 { opacity: 0.72; }
.sfv-b5 { opacity: 0.92; }
.sfv-b6 { opacity: 1; color: #4f27e0; }

.sfv-a { animation: sfv-fade-a 6s ease-in-out infinite; }
.sfv-bb { animation: sfv-fade-b 6s ease-in-out infinite; }
@keyframes sfv-fade-a { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
@keyframes sfv-fade-b { 0%, 100% { opacity: 0; } 50% { opacity: 1; } }

.sfv-hole {
  position: absolute;
  left: 0; top: 0;
  width: ${HOLE}cqw; height: ${HOLE}cqw;
  border-radius: 50%;
  background: radial-gradient(circle closest-side, #fbfaf5 0%, #fbfaf5 52%, rgba(251,250,245,0) 100%);
  animation: sfv-hole 6s linear infinite;
  will-change: transform;
}
.sfv-cursor {
  position: absolute;
  left: 0; top: 0;
  width: ${ARROW}cqw; height: ${ARROW}cqw;
  animation: sfv-cursor 6s linear infinite;
  will-change: transform;
}
.sfv-cursor svg { display: block; width: 100%; height: 100%; overflow: visible; }

.sfv-cap {
  position: absolute;
  left: ${(100 - TILE_W) / 2}cqw;
  right: ${(100 - TILE_W) / 2}cqw;
  bottom: 0;
  height: ${104 - 5.5 - TILE_H}cqw;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 3cqw);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #252620;
}
.sfv-cap b { font-weight: 700; }

@keyframes sfv-hole { ${frames(HOLE / 2)} }
@keyframes sfv-cursor { ${frames(0)} }

.sfv-root, .sfv-root * { animation-play-state: paused; }
[data-inview] .sfv-root, [data-inview] .sfv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .sfv-root *, .sfv-root { animation: none !important; } }
`;

function Layer({
  field,
  className,
}: {
  field: { ch: string; band: number }[];
  className: string;
}) {
  return (
    <div className={`sfv-layer ${className}`} aria-hidden="true">
      {field.map((c, i) => (
        <i key={i} className={`sfv-b${c.band}`}>
          {c.ch}
        </i>
      ))}
    </div>
  );
}

export default function SignalFieldPreview() {
  return (
    <div className="sfv-root">
      <style>{CSS}</style>

      <div className="sfv-tile">
        <Layer field={FIELD_A} className="sfv-a" />
        <Layer field={FIELD_B} className="sfv-bb" />
        <div className="sfv-hole" aria-hidden="true" />
        <div className="sfv-cursor" aria-hidden="true">
          <svg viewBox="0 0 20 20">
            <path
              d="M2 1.5 17.5 8.4 10.2 10.4 7.6 17.8Z"
              fill="#252620"
              stroke="#fbfaf5"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      <div className="sfv-cap" aria-hidden="true">
        <span>
          <b>Glyph</b> field
        </span>
        <span>pointer quiets</span>
      </div>
    </div>
  );
}
