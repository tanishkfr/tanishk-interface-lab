import type { CSSProperties } from "react";

/**
 * CATALOG PREVIEW — Number Drift.
 * The real metric card from the demo ("Net change"), running by itself:
 * the figure updates three times per loop and only the digits that changed
 * roll (vertical columns); the rest of the figure never moves. The delta chip
 * rolls and recolours, and the sparkline reshapes. CSS only, 6 s, seamless.
 */

// Update moments (percent of the 6 s loop) and the length of one roll.
const STEPS = [14, 40, 66];
const ROLL = 5;
const EASE = "cubic-bezier(.2,.9,.2,1)";
const fx = (n: number) => Number(n.toFixed(3));

/** Keyframes for a roll column: `pos[k]` is the cell shown in state k. */
function colKf(name: string, cells: number, pos: number[]) {
  const y = (k: number) => `translateY(${fx((-pos[k] * 100) / cells)}%)`;
  const edges = [0, ...STEPS.map((s) => s + ROLL), 100];
  const ends = [...STEPS, 100];
  let kf = "";
  pos.forEach((_, k) => {
    const from = k === 0 ? 0 : edges[k];
    kf += `${fx(from)}%,${fx(ends[k])}%{transform:${y(k)};animation-timing-function:${EASE}}`;
  });
  return `@keyframes ${name}{${kf}}`;
}

const CHIP_BG = ["#f9c8b6", "#e5e94b", "#e5e94b", "#f9c8b6"];

function chipBgKf() {
  const ends = [...STEPS, 100];
  let kf = "";
  CHIP_BG.forEach((bg, k) => {
    const from = k === 0 ? 0 : STEPS[k - 1] + ROLL;
    kf += `${fx(from)}%,${fx(ends[k])}%{background:${bg}}`;
  });
  return `@keyframes ndv-chipbg{${kf}}`;
}

const CSS = `
.ndv-root{container-type:inline-size;width:100%;height:100%;overflow:hidden;background:#ecebe2}
.ndv-stage{display:flex;height:100%;align-items:center;justify-content:center;font-family:var(--font-lab-sans),system-ui,sans-serif;color:#141418;font-variant-numeric:tabular-nums}
.ndv-card{width:84cqw;padding:5.2cqw 5.4cqw 5cqw;border:1px solid #252620;border-radius:3.2cqw;background:#fff;box-shadow:2cqw 2cqw 0 #252620}
.ndv-top{display:flex;align-items:flex-start;justify-content:space-between;gap:3cqw}
.ndv-label{margin:0;font-size:4.5cqw;font-weight:650;line-height:1.2;letter-spacing:-.015em}
.ndv-note{margin:.8cqw 0 0;color:#5f5f68;font-size:max(9px,3.3cqw);line-height:1.3}
.ndv-chip{display:block;flex:none;width:19cqw;height:6.4cqw;overflow:hidden;border-radius:99px;font-family:var(--font-lab-mono),ui-monospace,monospace;font-size:max(9px,3.2cqw);font-weight:700;line-height:6.4cqw;text-align:center;background:#f9c8b6;animation:ndv-chipbg 6s infinite}
.ndv-chip .ndv-stack{animation:ndv-chip 6s infinite}
.ndv-chip .ndv-stack i{height:6.4cqw;line-height:6.4cqw}
.ndv-fig{display:flex;align-items:flex-start;margin:6.5cqw 0 0;font-size:17.5cqw;font-weight:650;line-height:1;letter-spacing:-.05em;white-space:nowrap}
.ndv-col,.ndv-dg{display:inline-block;width:.6em;height:1em;overflow:hidden;vertical-align:top;text-align:center}
.ndv-stack{display:block;will-change:transform}
.ndv-stack i{display:block;height:1em;font-style:normal;line-height:1;text-align:center}
.ndv-sign{animation:ndv-sign 6s infinite}
.ndv-th{animation:ndv-th 6s infinite}
.ndv-hu{animation:ndv-hu 6s infinite}
.ndv-te{animation:ndv-te 6s infinite}
.ndv-bars{display:flex;height:13cqw;align-items:flex-end;gap:1.2cqw;margin-top:5.5cqw;padding-top:3cqw;border-top:1px solid rgb(20 20 24 / .14)}
.ndv-bars span{flex:1;height:calc(var(--h0) * 1%);border-radius:.5cqw .5cqw 0 0;background:rgb(79 39 224 / .2);animation:ndv-bar 6s infinite;animation-delay:calc(var(--i) * 12ms)}
.ndv-bars span:last-child{background:#4f27e0}
${colKf("ndv-sign", 3, [0, 0, 1, 2])}
${colKf("ndv-th", 4, [0, 1, 2, 3])}
${colKf("ndv-hu", 3, [0, 1, 1, 2])}
${colKf("ndv-te", 3, [0, 0, 1, 2])}
${colKf("ndv-chip", 4, [0, 1, 2, 3])}
${chipBgKf()}
@keyframes ndv-bar{0%,${STEPS[0]}%{height:calc(var(--h0) * 1%)}${STEPS[0] + ROLL}%,${STEPS[1]}%{height:calc(var(--h1) * 1%)}${STEPS[1] + ROLL}%,${STEPS[2]}%{height:calc(var(--h2) * 1%)}${STEPS[2] + ROLL}%,100%{height:calc(var(--h0) * 1%)}}
.ndv-root, .ndv-root * { animation-play-state: paused; }
[data-inview] .ndv-root, [data-inview] .ndv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .ndv-root *, .ndv-root { animation: none !important; } }
`;

function Col({ cells, cls }: { cells: string[]; cls: string }) {
  return (
    <span className="ndv-col" aria-hidden="true">
      <span className={`ndv-stack ${cls}`}>
        {cells.map((c, i) => (
          <i key={i}>{c}</i>
        ))}
      </span>
    </span>
  );
}

// Twelve bars, three states: each state shifts the series one step left.
const BARS: Array<[number, number, number]> = [
  [30, 28, 33],
  [28, 33, 27],
  [33, 27, 31],
  [27, 31, 26],
  [31, 26, 29],
  [26, 29, 24],
  [29, 24, 27],
  [24, 27, 22],
  [27, 22, 25],
  [22, 25, 21],
  [25, 21, 34],
  [21, 34, 62],
];

export default function NumberDriftPreview() {
  return (
    <div className="ndv-root">
      <style>{CSS}</style>
      <div className="ndv-stage">
        <article className="ndv-card">
          <div className="ndv-top">
            <div>
              <p className="ndv-label">Net change</p>
              <p className="ndv-note">Credits, refunds, adjustments</p>
            </div>
            <span className="ndv-chip" aria-hidden="true">
              <span className="ndv-stack">
                <i>−£840</i>
                <i>+£660</i>
                <i>+£2,160</i>
                <i>−£840</i>
              </span>
            </span>
          </div>

          <p className="ndv-fig">
            <Col cls="ndv-sign" cells={["−", "+", "−"]} />
            <span>£</span>
            <Col cls="ndv-th" cells={["3", "2", "1", "3"]} />
            <span>,</span>
            <Col cls="ndv-hu" cells={["7", "2", "7"]} />
            <Col cls="ndv-te" cells={["4", "6", "4"]} />
            <span className="ndv-dg">0</span>
          </p>

          <div className="ndv-bars" aria-hidden="true">
            {BARS.map(([h0, h1, h2], i) => (
              <span
                key={i}
                style={{ "--h0": h0, "--h1": h1, "--h2": h2, "--i": i } as CSSProperties}
              />
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}
