/**
 * CARD PREVIEW — Lens Reveal.
 *
 * The real audit surface at natural size on a flat pale-blue ground. A lens
 * glides along a scripted path (a clip-path circle over a second, registered
 * layer — the same mechanism as the component) and reveals the review
 * annotations beneath the pricing copy: numbered pins and margin notes.
 * Copy follows the component's demo. CSS keyframes only, 8 s, seamless.
 */
import type { ReactNode } from "react";

export default function LensRevealPreview() {
  return (
    <div className="plr-root">
      <style>{CSS}</style>

      <div className="plr-scale">
        <div className="plr-surface">
          <div className="plr-layer">
            <Sheet />
          </div>

          <div className="plr-overlay">
            <div className="plr-layer plr-lens-layer">
              <Sheet annotate />
            </div>
          </div>

          <span className="plr-ring" />

          <svg className="plr-cursor" viewBox="0 0 20 24" aria-hidden="true">
            <path
              d="M3 2 3 18.5 7.4 14.6 10.2 21 13 19.8 10.3 13.5 16 13.2Z"
              fill="#252620"
              stroke="#f3f1e8"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

const ROWS = [
  ["Studio", "€12", "up to 5"],
  ["Team", "€28", "up to 25"],
  ["Scale", "Custom", "unlimited"],
];

function Pin({ n }: { n: number }) {
  return (
    <span aria-hidden="true" className="plr-pin">
      {n}
    </span>
  );
}

function Phrase({ n, show, children }: { n: number; show: boolean; children: ReactNode }) {
  return (
    <span className="plr-phrase">
      {children}
      {show ? <Pin n={n} /> : null}
    </span>
  );
}

function Sheet({ annotate = false }: { annotate?: boolean }) {
  return (
    <div className={`plr-sheet${annotate ? " plr-sheet-a" : ""}`}>
      <div className="plr-cell">
        <p className="plr-eyebrow">/pricing · draft 03</p>
        <h3 className="plr-h">Plans that scale with your team</h3>
      </div>
      <div className="plr-rail">{annotate ? null : <p className="plr-margin">margin</p>}</div>

      <div className="plr-cell">
        <p className="plr-p">
          Start free, then move up when the workspace needs more seats.{" "}
          <Phrase n={1} show={annotate}>
            Prices are per editor
          </Phrase>
          .
        </p>
      </div>
      <div className="plr-rail">
        {annotate ? (
          <div className="plr-note">
            <span className="plr-note-n">1</span>
            <span className="plr-note-t">Name who pays: per editor, not per seat.</span>
          </div>
        ) : null}
      </div>

      <div className="plr-cell">
        <table className="plr-table">
          <thead>
            <tr>
              {["Plan", "Monthly", "Seats"].map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row, i) => (
              <tr key={row[0]}>
                {row.map((cell, j) => (
                  <td key={cell} className={j === 0 ? "plr-td-name" : "plr-td-mono"}>
                    {i === 1 && j === 0 && annotate ? (
                      <Phrase n={2} show>
                        {cell}
                      </Phrase>
                    ) : (
                      cell
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="plr-rail">
        {annotate ? (
          <div className="plr-note">
            <span className="plr-note-n">2</span>
            <span className="plr-note-t">Most teams land here; name the trigger.</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const p = (n: number) => `calc(${n} * var(--u))`;
const mono = 'var(--font-lab-mono, ui-monospace, "SF Mono", Consolas, monospace)';
const pt = (x: number, y: number) => `--plr-x: ${p(x)}; --plr-y: ${p(y)};`;

const CSS = `
@property --plr-x { syntax: '<length>'; inherits: true; initial-value: 0px; }
@property --plr-y { syntax: '<length>'; inherits: true; initial-value: 0px; }

.plr-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #cad9e8;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.plr-root *, .plr-root *::before, .plr-root *::after { box-sizing: border-box; }

/* --u is 1px on a 340 px card; every size scales with the card */
.plr-scale { --u: calc(100cqw / 340); position: absolute; inset: 0; display: grid; place-items: center; }

.plr-surface {
  --plr-r: ${p(74)};
  ${pt(96, 96)}
  position: relative;
  width: ${p(298)};
  height: ${p(280)};
  overflow: hidden;
  border: 1px solid rgba(20, 20, 24, 0.22);
  border-radius: ${p(12)};
  background: #fff;
  isolation: isolate;
  animation: plr-x 8s linear infinite;
}
.plr-layer { position: absolute; inset: 0; }
.plr-overlay {
  position: absolute;
  inset: 0;
  clip-path: circle(var(--plr-r) at var(--plr-x) var(--plr-y));
}
.plr-ring {
  position: absolute;
  left: 0;
  top: 0;
  width: calc(var(--plr-r) * 2);
  height: calc(var(--plr-r) * 2);
  transform: translate(calc(var(--plr-x) - var(--plr-r)), calc(var(--plr-y) - var(--plr-r)));
  border: 2px solid #fff;
  border-radius: 999px;
  box-shadow:
    0 0 0 1px rgba(20, 20, 24, 0.5),
    inset 0 0 ${p(16)} rgba(20, 20, 24, 0.12),
    0 ${p(16)} ${p(30)} ${p(-18)} rgba(20, 20, 24, 0.55);
  pointer-events: none;
}
.plr-cursor {
  position: absolute;
  left: 0;
  top: 0;
  width: ${p(17)};
  height: ${p(20)};
  filter: drop-shadow(0 1px 1px rgba(20, 20, 24, 0.3));
  transform: translate(calc(var(--plr-x) + ${p(6)}), calc(var(--plr-y) + ${p(6)}));
}

/* the audited sheet: identical skeleton for the base and the lens layer */
.plr-sheet {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) ${p(86)};
  grid-template-rows: auto auto 1fr;
  align-content: start;
  row-gap: ${p(14)};
  padding: ${p(16)} 0;
  background: #fff;
}
.plr-sheet-a { background: #f4f1ff; }
.plr-cell { position: relative; padding: 0 ${p(18)}; min-width: 0; }
.plr-rail { border-left: 1px solid rgba(20, 20, 24, 0.07); background: #fbfbfa; padding: 0 ${p(8)}; }
.plr-sheet-a .plr-rail { background: #fff; }
.plr-eyebrow, .plr-margin { margin: 0; font: 400 max(9px, ${p(9)})/1.4 ${mono}; letter-spacing: 0.14em; text-transform: uppercase; color: #606068; }
.plr-margin { color: #b8b8b4; }
.plr-h { margin: ${p(6)} 0 0; font-size: ${p(19)}; line-height: ${p(25)}; font-weight: 600; letter-spacing: -0.012em; }
.plr-p { margin: 0; font-size: ${p(11.5)}; line-height: ${p(18)}; color: #3f3f46; }
.plr-phrase { position: relative; }
.plr-pin {
  position: absolute;
  right: ${p(-10)};
  top: ${p(-8)};
  display: grid;
  place-items: center;
  width: ${p(15)};
  height: ${p(15)};
  border-radius: 999px;
  background: #4f27e0;
  box-shadow: 0 0 0 1px #fff;
  color: #fff;
  font: 600 max(9px, ${p(9)})/1 ${mono};
}
.plr-note { padding: ${p(5)} ${p(6)}; border: 1px solid rgba(79, 39, 224, 0.25); border-radius: ${p(4)}; background: #fff; }
.plr-note-n { font: 400 max(9px, ${p(9)})/1 ${mono}; color: #4f27e0; }
.plr-note-t { display: block; margin-top: ${p(2)}; font-size: max(9px, ${p(9)}); line-height: 1.35; color: #3f3f46; }
.plr-table { width: 100%; border-collapse: collapse; text-align: left; }
.plr-table th {
  padding: ${p(6)} ${p(8)} ${p(6)} 0;
  border-bottom: 1px solid rgba(20, 20, 24, 0.15);
  font: 500 max(9px, ${p(9)})/1.4 ${mono};
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #606068;
}
.plr-table td { padding: ${p(6)} ${p(8)} ${p(6)} 0; border-bottom: 1px solid rgba(20, 20, 24, 0.06); font-size: ${p(11)}; }
.plr-td-name { font-weight: 500; color: #141418; }
.plr-td-mono { font-family: ${mono}; font-size: max(9px, ${p(10)}) !important; color: #5f5f68; }

/* the lens travels a virtual path: dwell on each note, glide between */
@keyframes plr-x {
  0%, 7% { ${pt(96, 96)} animation-timing-function: cubic-bezier(.6,0,.25,1); }
  23%, 31% { ${pt(196, 100)} animation-timing-function: cubic-bezier(.6,0,.25,1); }
  47%, 55% { ${pt(204, 196)} animation-timing-function: cubic-bezier(.6,0,.25,1); }
  71%, 79% { ${pt(94, 196)} animation-timing-function: cubic-bezier(.6,0,.25,1); }
  100% { ${pt(96, 96)} }
}

/* pause off screen; honour reduced motion */
.plr-root, .plr-root * { animation-play-state: paused; }
[data-inview] .plr-root, [data-inview] .plr-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .plr-root *, .plr-root { animation: none !important; } }
`;
