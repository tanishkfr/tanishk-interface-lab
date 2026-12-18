/**
 * CATALOG PREVIEW — Edge Reveal.
 * One real portfolio card on a flat mint ground. A pointer enters from each
 * edge in turn (left, top, right, bottom) and the detail layer slides in from
 * that same edge while the artwork shifts under it. CSS keyframes only, 6 s.
 */

type Stop = [number, string];

const INK = "#252620";

const K = (name: string, stops: Stop[]) =>
  `@keyframes ${name}{${[...stops].sort((a, b) => a[0] - b[0]).map(([p, s]) => `${p}%{${s}}`).join("")}}`;

const CARD_W = 62;
const CARD_H = (CARD_W * 5) / 4;
const CARD_L = (100 - CARD_W) / 2;
const CARD_T = 16;

const IN = "cubic-bezier(.22,1,.36,1)";
const OUT = "cubic-bezier(.5,0,.75,0)";

type Edge = { hide: string; shift: string; from: [number, number]; to: [number, number] };
const EDGES: Edge[] = [
  { hide: "translate3d(-101%,0,0)", shift: "translate3d(3.2%,0,0) scale(1.06)", from: [-9, 36], to: [4, 36] },
  { hide: "translate3d(0,-101%,0)", shift: "translate3d(0,3.2%,0) scale(1.06)", from: [31, -9], to: [31, 5] },
  { hide: "translate3d(101%,0,0)", shift: "translate3d(-3.2%,0,0) scale(1.06)", from: [CARD_W + 9, 40], to: [CARD_W - 6, 40] },
  { hide: "translate3d(0,101%,0)", shift: "translate3d(0,-3.2%,0) scale(1.06)", from: [31, CARD_H + 9], to: [31, CARD_H - 6] },
];

const SPAN = 25;
const overlayStops: Stop[] = [];
const mediaStops: Stop[] = [];
const cursorStops: Stop[] = [];
const capStops: Stop[][] = EDGES.map(() => []);

EDGES.forEach((e, i) => {
  const s = i * SPAN;
  const next = EDGES[(i + 1) % EDGES.length];
  const [fx, fy] = e.from;
  const [tx, ty] = e.to;
  const c = (x: number, y: number, o: number) => `left:${x}cqw;top:${y}cqw;opacity:${o}`;
  // overlay
  overlayStops.push(
    [s, `transform:${e.hide};animation-timing-function:${IN}`],
    [s + 3, `transform:${e.hide};animation-timing-function:${IN}`],
    [s + 9, `transform:translate3d(0,0,0);animation-timing-function:${OUT}`],
    [s + 19, `transform:translate3d(0,0,0);animation-timing-function:${OUT}`],
    [s + 24, `transform:${e.hide}`],
    [s + 24.1, `transform:${next.hide}`],
  );
  // media shift under it
  mediaStops.push(
    [s + 3, `transform:translate3d(0,0,0) scale(1.001);animation-timing-function:${IN}`],
    [s + 9, `transform:${e.shift};animation-timing-function:${OUT}`],
    [s + 19, `transform:${e.shift};animation-timing-function:${OUT}`],
    [s + 24, `transform:translate3d(0,0,0) scale(1.001)`],
  );
  // pointer
  cursorStops.push(
    [s + 2, `${c(fx, fy, 0)};animation-timing-function:ease-out`],
    [s + 3, `${c(fx, fy, 1)};animation-timing-function:${IN}`],
    [s + 7, c(tx, ty, 1)],
    [s + 19, `${c(tx, ty, 1)};animation-timing-function:${OUT}`],
    [s + 23, c(fx, fy, 1)],
    [s + 24, c(fx, fy, 0)],
  );
  // caption label
  const label = capStops[i];
  label.push([0, "opacity:0"], [Math.max(0, s + 2), "opacity:0"], [s + 3, "opacity:1"], [s + 22, "opacity:1"], [s + 23.5, "opacity:0"], [100, "opacity:0"]);
});
overlayStops.push([0, `transform:${EDGES[0].hide}`], [100, `transform:${EDGES[0].hide}`]);
mediaStops.push([0, "transform:translate3d(0,0,0) scale(1.001)"], [100, "transform:translate3d(0,0,0) scale(1.001)"]);
cursorStops.push([0, "left:-9cqw;top:36cqw;opacity:0"], [100, "left:-9cqw;top:36cqw;opacity:0"]);

// de-duplicate stops at the same percentage (later wins)
const uniq = (stops: Stop[]) => {
  const m = new Map<number, string>();
  stops.forEach(([p, s]) => m.set(+p.toFixed(2), s));
  return [...m].map(([p, s]) => [p, s] as Stop);
};

const A = (n: string) => `${n} 6s linear infinite`;
const LABELS = ["Left", "Top", "Right", "Bottom"];

const CSS = `
.edr-root{position:relative;width:100%;height:100%;container-type:size;overflow:hidden;background:#d3e8df;color:${INK};font-family:var(--font-lab-sans),system-ui,sans-serif}
.edr-root *{box-sizing:border-box}
.edr-cap{position:absolute;left:6cqw;right:6cqw;top:4.6cqw;display:flex;justify-content:space-between;padding-bottom:2.2cqw;border-bottom:1px solid ${INK};font:600 max(9px,2.5cqw)/1 var(--font-lab-mono),monospace;letter-spacing:.1em;text-transform:uppercase}
.edr-edge{position:relative;width:24cqw;height:2.5cqw;opacity:.55}
.edr-edge span{position:absolute;right:0;top:0;white-space:nowrap;opacity:0}
.edr-wrap{position:absolute;left:${CARD_L}cqw;top:${CARD_T}cqw;width:${CARD_W}cqw;height:${CARD_H}cqw}
.edr-card{position:absolute;inset:0;overflow:hidden;border:1px solid ${INK};border-radius:3.6cqw;background:#202226;box-shadow:.9cqw .9cqw 0 ${INK};isolation:isolate}
.edr-media{position:absolute;inset:0;transform:scale(1.001);animation:${A("edr-media")}}
.edr-media svg{display:block;width:100%;height:100%}
.edr-base{position:absolute;left:0;right:0;bottom:0;z-index:1;display:grid;gap:.8cqw;padding:5cqw}
.edr-cat{font:600 max(9px,2.4cqw)/1 var(--font-lab-mono),monospace;letter-spacing:.13em;text-transform:uppercase;color:rgba(255,255,255,.72)}
.edr-title{margin:0;font-weight:650;font-size:max(12px,6cqw);letter-spacing:-.018em;line-height:1.2;color:#fff}
.edr-over{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;justify-content:flex-end;padding:5cqw;background:#f2ecdf;color:#1e2024;transform:translate3d(-101%,0,0);animation:${A("edr-over")}}
.edr-over .edr-cat{color:#7a4b2a}
.edr-over .edr-title{color:#1e2024;margin-top:1cqw}
.edr-detail{margin:2.2cqw 0 0;font-size:max(9.5px,3.4cqw);line-height:1.5;color:rgba(30,32,36,.72)}
.edr-btn{align-self:flex-start;margin-top:3.6cqw;height:8cqw;padding:0 3.8cqw;display:grid;place-items:center;border-radius:99px;background:#1e2024;color:#f2ecdf;font-weight:600;font-size:max(9.5px,3.2cqw);letter-spacing:-.005em}
.edr-cursor{position:absolute;z-index:9;left:-9cqw;top:36cqw;width:5.8cqw;height:auto;opacity:0;pointer-events:none;filter:drop-shadow(.4cqw .5cqw 0 rgba(37,38,32,.3));animation:${A("edr-cur")}}
${K("edr-over", uniq(overlayStops))}
${K("edr-media", uniq(mediaStops))}
${K("edr-cur", uniq(cursorStops))}
${capStops.map((s, i) => K(`edr-l${i}`, uniq(s))).join("\n")}
${LABELS.map((_, i) => `.edr-l${i}{animation:${A(`edr-l${i}`)}}`).join("\n")}
.edr-root, .edr-root * { animation-play-state: paused; }
[data-inview] .edr-root, [data-inview] .edr-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .edr-root *, .edr-root { animation: none !important; } }
`;

export default function EdgeRevealPreview() {
  return (
    <div className="edr-root">
      <style>{CSS}</style>
      <div className="edr-cap">
        <span>Edge reveal</span>
        <span className="edr-edge" aria-hidden="true">
          {LABELS.map((l, i) => (
            <span key={l} className={`edr-l${i}`}>
              Enters {l.toLowerCase()}
            </span>
          ))}
        </span>
      </div>

      <div className="edr-wrap" aria-hidden="true">
        <div className="edr-card">
          <div className="edr-media">
            <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" focusable="false">
              <rect width="400" height="500" fill="#131a2b" />
              <circle cx="268" cy="178" r="112" fill="#ff7a45" />
              <circle cx="268" cy="178" r="68" fill="#ffd2a1" opacity="0.55" />
              {[0, 1, 2, 3, 4].map((line) => (
                <path key={line} d={`M0 ${330 + line * 26}h400`} stroke="#47506b" strokeWidth="1" opacity="0.6" />
              ))}
            </svg>
          </div>
          <div className="edr-base">
            <span className="edr-cat">Brand systems</span>
            <h3 className="edr-title">Lumen</h3>
          </div>
          <div className="edr-over">
            <span className="edr-cat">Brand systems</span>
            <h3 className="edr-title">Lumen</h3>
            <p className="edr-detail">A low-light identity for a repertory cinema, built from one warm aperture.</p>
            <span className="edr-btn">Save study</span>
          </div>
        </div>
        <svg className="edr-cursor" viewBox="0 0 20 24">
          <path d="M3 2 3 18.5 7.4 14.6 10.2 21 13 19.8 10.3 13.5 16 13.2Z" fill={INK} stroke="#f3f1e8" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}
