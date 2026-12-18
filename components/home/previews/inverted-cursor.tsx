/**
 * CATALOG PREVIEW — Inverted Cursor.
 *
 * The real thing in its real setting: a studio index page with a white
 * disc that is blended with `difference`, so wherever it lands the page
 * inverts under it: ink type turns light, paper turns dark, the violet
 * eyebrow turns acid. The disc glides a smooth path, then swells over a
 * link row and over the button, exactly like the hover growth.
 * CSS only, 6 s, seamless.
 */

type Row = { title: string; type: string; year: string };

const ROWS: Row[] = [
  { title: "Harbour Line type specimen", type: "Type design", year: "2026" },
  { title: "Museum of Quiet Machines", type: "Identity", year: "2025" },
  { title: "Field Notes on Colour", type: "Editorial system", year: "2025" },
  { title: "Backlot scheduling tool", type: "Product interface", year: "2024" },
];

/** Waypoints of the pointer, centre in cqw, with disc scale. Closed loop. */
const WAYPOINTS: [number, number, number][] = [
  [24, 15.5, 1],
  [62, 31, 1],
  [36, 44, 1],
  [50, 57.5, 2.7],
  [72, 58, 2.7],
  [64, 70.5, 1],
  [34, 86, 2.4],
  [14, 56, 1],
];
const DISC = 9; // cqw

function catmull(p0: number, p1: number, p2: number, p3: number, u: number) {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}
function smoothstep(u: number) {
  return u * u * (3 - 2 * u);
}

function frames(steps = 120): string {
  const n = WAYPOINTS.length;
  let out = "";
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const f = (t === 1 ? 0 : t) * n;
    const k = Math.floor(f);
    const u = f - k;
    const at = (j: number) => WAYPOINTS[(j + n) % n];
    const x = catmull(at(k - 1)[0], at(k)[0], at(k + 1)[0], at(k + 2)[0], u);
    const y = catmull(at(k - 1)[1], at(k)[1], at(k + 1)[1], at(k + 2)[1], u);
    const s = at(k)[2] + (at(k + 1)[2] - at(k)[2]) * smoothstep(u);
    out += `${(t * 100).toFixed(2)}%{transform:translate(${(x - DISC / 2).toFixed(2)}cqw,${(y - DISC / 2).toFixed(2)}cqw) scale(${s.toFixed(3)})}`;
  }
  return out;
}

const PANEL_W = 84;
const PANEL_H = 88;

const CSS = `
.icv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  isolation: isolate;
  background: #f3f1e8;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.icv-root *, .icv-root *::before, .icv-root *::after { box-sizing: border-box; }

.icv-panel {
  position: absolute;
  left: ${(100 - PANEL_W) / 2}cqw;
  top: 5.5cqw;
  width: ${PANEL_W}cqw;
  height: ${PANEL_H}cqw;
  display: flex;
  flex-direction: column;
  background: #fbfaf5;
  border: 1px solid #252620;
}
.icv-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 2cqw;
  padding: 4.2cqw 5cqw 3.4cqw;
  border-bottom: 1px solid #252620;
}
.icv-eyebrow {
  margin: 0;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.8cqw);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #62626a;
  white-space: nowrap;
}
.icv-name {
  margin: 1.2cqw 0 0;
  font-size: 6.2cqw;
  font-weight: 700;
  letter-spacing: -0.035em;
  line-height: 1;
}
.icv-rows { flex: 1; display: flex; flex-direction: column; }
.icv-row {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 0 5cqw;
  border-bottom: 1px solid rgba(37, 38, 32, 0.28);
}
.icv-title {
  margin: 0;
  font-size: 4.9cqw;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.1;
  white-space: nowrap;
}
.icv-meta {
  margin: 1.4cqw 0 0;
  display: flex;
  justify-content: space-between;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.8cqw);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #62626a;
}
.icv-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 5cqw;
  height: 17cqw;
}
.icv-btn {
  display: inline-block;
  padding: 2.6cqw 4.8cqw;
  background: #e5e94b;
  border: 1px solid #252620;
  border-radius: 99px;
  font-size: 3.7cqw;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1;
  white-space: nowrap;
}
.icv-count {
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.8cqw);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #62626a;
}

.icv-disc {
  position: absolute;
  left: 0; top: 0;
  z-index: 4;
  width: ${DISC}cqw; height: ${DISC}cqw;
  border-radius: 50%;
  background: #ffffff;
  mix-blend-mode: difference;
  pointer-events: none;
  animation: icv-disc 6s linear infinite;
  will-change: transform;
}

.icv-cap {
  position: absolute;
  left: ${(100 - PANEL_W) / 2}cqw;
  right: ${(100 - PANEL_W) / 2}cqw;
  bottom: 0;
  height: ${104 - 5.5 - PANEL_H}cqw;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 3cqw);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #252620;
}
.icv-cap b { font-weight: 700; }

@keyframes icv-disc { ${frames()} }

.icv-root, .icv-root * { animation-play-state: paused; }
[data-inview] .icv-root, [data-inview] .icv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .icv-root *, .icv-root { animation: none !important; } }
`;

export default function InvertedCursorPreview() {
  return (
    <div className="icv-root">
      <style>{CSS}</style>

      <div className="icv-panel">
        <header className="icv-head">
          <div>
            <p className="icv-eyebrow">Studio index · 2026</p>
            <h3 className="icv-name">Studio Vellum</h3>
          </div>
        </header>

        <div className="icv-rows">
          {ROWS.map((r) => (
            <div className="icv-row" key={r.title}>
              <h4 className="icv-title">{r.title}</h4>
              <p className="icv-meta">
                <span>{r.type}</span>
                <span>{r.year}</span>
              </p>
            </div>
          ))}
        </div>

        <div className="icv-foot">
          <span className="icv-btn">Request the full index</span>
          <span className="icv-count">04 / 31</span>
        </div>
      </div>

      <div className="icv-disc" aria-hidden="true" />

      <div className="icv-cap" aria-hidden="true">
        <span>
          <b>Difference</b> blend
        </span>
        <span>disc 22 px</span>
      </div>
    </div>
  );
}
