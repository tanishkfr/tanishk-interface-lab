/**
 * CATALOG PREVIEW — Liquid Segmented.
 * The real control on a flat violet ground: a pointer picks Spacious, Compact
 * and Comfortable in turn; the acid surface stretches through the gap and
 * settles while the reading list below changes density with a matching
 * springy give. CSS keyframes only, 6 s, seamless.
 */

type Stop = [number, string];

const INK = "#252620";
const MUTED = "#6b6a60";

const K = (name: string, stops: Stop[]) =>
  `@keyframes ${name}{${[...stops].sort((a, b) => a[0] - b[0]).map(([p, s]) => `${p}%{${s}}`).join("")}}`;

// ── control geometry (cqw, inside the control) ───────────────────────────────
const W = [24, 32, 26]; // Compact, Comfortable, Spacious
const GAP = 0.6;
const PAD = 0.9;
const LEFT = [PAD, PAD + W[0] + GAP, PAD + W[0] + GAP + W[1] + GAP];
const CTRL_W = PAD * 2 + W[0] + W[1] + W[2] + GAP * 2;
const CTR = LEFT.map((l, i) => l + W[i] / 2);

type Pill = { l: number; w: number; sy?: number };
const at = (i: number, extra: Partial<Pill> = {}): Pill => ({ l: LEFT[i], w: W[i], ...extra });
const pillCss = (p: Pill) =>
  `left:${p.l.toFixed(2)}cqw;width:${p.w.toFixed(2)}cqw;transform:scaleY(${p.sy ?? 1})`;

/** A liquid move from slot a to slot b between t0 and t1 (%). */
function move(a: number, b: number, t0: number, t1: number): Stop[] {
  const d = t1 - t0;
  const dir = b > a ? 1 : -1;
  const left = Math.min(LEFT[a], LEFT[b]);
  const right = Math.max(LEFT[a] + W[a], LEFT[b] + W[b]);
  const ease = "cubic-bezier(.5,0,.2,1)";
  return [
    [t0, `${pillCss(at(a))};animation-timing-function:${ease}`],
    // leading edge runs ahead, surface squashes
    [t0 + d * 0.42, `${pillCss({ l: left, w: right - left, sy: 0.9 })};animation-timing-function:cubic-bezier(.2,.9,.3,1)`],
    // tail catches up and overshoots a hair
    [t0 + d * 0.78, `${pillCss({ l: LEFT[b] - dir * 0.7, w: W[b] + 1.4, sy: 1.05 })};animation-timing-function:ease-out`],
    [t1, pillCss(at(b))],
  ];
}

const pillK = K("lsp-pill", [
  [0, pillCss(at(1))],
  ...move(1, 2, 10, 21),
  [40, pillCss(at(2))],
  ...move(2, 0, 40, 52),
  [74, pillCss(at(0))],
  ...move(0, 1, 74, 86),
  [100, pillCss(at(1))],
]);

// option label colour: active ink, others muted
const optK = [0, 1, 2].map((i) => {
  // which option is active when
  const on: [number, number][] =
    i === 1 ? [[0, 12], [80, 100]] : i === 2 ? [[14, 42]] : [[46, 76]];
  const stops: Stop[] = [];
  const m = new Map<number, string>();
  if (!on.some(([a]) => a === 0)) m.set(0, `color:${MUTED}`);
  if (!on.some(([, b]) => b === 100)) m.set(100, `color:${MUTED}`);
  for (const [a, b] of on) {
    if (a > 0) m.set(a - 3, `color:${MUTED}`);
    m.set(a, `color:${INK}`);
    m.set(b, `color:${INK}`);
    if (b < 100) m.set(b + 3, `color:${MUTED}`);
  }
  m.forEach((s, p) => stops.push([p, s]));
  return K(`lsp-o${i}`, stops);
});

// ── list density ─────────────────────────────────────────────────────────────
const H = { c: 9.8, m: 14, s: 17.8 };
const SPRING = "cubic-bezier(.3,1.3,.5,1)";
const rowK = (i: number) => {
  const d = i * 1.2;
  const t = (n: number) => +(n + d).toFixed(1);
  return K(`lsp-r${i}`, [
    [0, `height:${H.m}cqw;animation-timing-function:${SPRING}`],
    [t(10), `height:${H.m}cqw;animation-timing-function:${SPRING}`],
    [t(21), `height:${H.s}cqw`],
    [t(40), `height:${H.s}cqw;animation-timing-function:${SPRING}`],
    [t(52), `height:${H.c}cqw`],
    [t(74), `height:${H.c}cqw;animation-timing-function:${SPRING}`],
    [t(86), `height:${H.m}cqw`],
    [100, `height:${H.m}cqw`],
  ]);
};

const byK = K("lsp-by", [
  [0, "opacity:1"],
  [40, "opacity:1"],
  [46, "opacity:0"],
  [74, "opacity:0"],
  [80, "opacity:1"],
  [100, "opacity:1"],
]);
const noteK = K("lsp-note", [
  [0, "opacity:0"],
  [12, "opacity:0"],
  [18, "opacity:1"],
  [38, "opacity:1"],
  [44, "opacity:0"],
  [100, "opacity:0"],
]);

function vis(name: string, ranges: [number, number][]) {
  const m = new Map<number, number>();
  const set = (p: number, v: number) => m.set(p, Math.max(m.get(p) ?? 0, v));
  if (!ranges.some(([a]) => a === 0)) set(0, 0);
  if (!ranges.some(([, b]) => b === 100)) set(100, 0);
  for (const [a, b] of ranges) {
    if (a > 0) set(Math.max(0, a - 1.5), 0);
    set(a, 1);
    set(b, 1);
    if (b < 100) set(Math.min(100, b + 1.5), 0);
  }
  return K(name, [...m].map(([p, v]) => [p, `opacity:${v}`] as Stop));
}

const HINTS: [string, [number, number][]][] = [
  ["A balanced row: enough context, no clutter.", [[0, 10], [76, 100]]],
  ["Notes, tags and reading time have room to breathe.", [[12, 40]]],
  ["Titles only. Six entries fit without a scroll.", [[42, 74]]],
];

const cur = (x: number, press = 1) => `left:${x.toFixed(1)}cqw;top:5.9cqw;opacity:1;transform:scale(${press})`;
const cursorK = K("lsp-cur", [
  [0, "left:52cqw;top:17cqw;opacity:0;transform:scale(1)"],
  [4, "left:62cqw;top:12cqw;opacity:1"],
  [8.8, cur(CTR[2])],
  [9.8, cur(CTR[2], 0.8)],
  [11.8, cur(CTR[2])],
  [15, cur(CTR[2])],
  [19, "left:76cqw;top:16cqw;opacity:0;transform:scale(1)"],
  [34, "left:30cqw;top:16cqw;opacity:0;transform:scale(1)"],
  [37, "left:24cqw;top:10cqw;opacity:1"],
  [39.4, cur(CTR[0])],
  [40.4, cur(CTR[0], 0.8)],
  [42.2, cur(CTR[0])],
  [46, "left:20cqw;top:15cqw;opacity:0;transform:scale(1)"],
  [70, "left:30cqw;top:15cqw;opacity:0;transform:scale(1)"],
  [72, "left:36cqw;top:10cqw;opacity:1"],
  [73.4, cur(CTR[1])],
  [74.4, cur(CTR[1], 0.8)],
  [76.2, cur(CTR[1])],
  [80, "left:52cqw;top:17cqw;opacity:0;transform:scale(1)"],
  [100, "left:52cqw;top:17cqw;opacity:0;transform:scale(1)"],
]);

const A = (n: string) => `${n} 6s linear infinite`;
const MARGIN = (100 - CTRL_W) / 2;

const CSS = `
.lsp-root{position:relative;width:100%;height:100%;container-type:size;overflow:hidden;background:#dcd4f1;color:${INK};font-family:var(--font-lab-sans),system-ui,sans-serif}
.lsp-root *{box-sizing:border-box}
.lsp-cap{position:absolute;left:6cqw;right:6cqw;top:4.6cqw;display:flex;justify-content:space-between;padding-bottom:2.2cqw;border-bottom:1px solid ${INK};font:600 max(9px,2.5cqw)/1 var(--font-lab-mono),monospace;letter-spacing:.1em;text-transform:uppercase}
.lsp-cap span:last-child{opacity:.55}
.lsp-ctrl{position:absolute;left:${MARGIN}cqw;top:15cqw;width:${CTRL_W}cqw;height:11.8cqw;padding:${PAD}cqw;border:1px solid ${INK};border-radius:99px;background:#fffefa;box-shadow:.8cqw .8cqw 0 ${INK}}
.lsp-pill{position:absolute;top:${PAD}cqw;bottom:${PAD}cqw;left:${LEFT[1]}cqw;width:${W[1]}cqw;border-radius:99px;background:#e5e94b;border:1px solid ${INK};animation:${A("lsp-pill")}}
.lsp-opt{position:absolute;top:${PAD}cqw;bottom:${PAD}cqw;display:grid;place-items:center;font-weight:560;font-size:max(9.5px,3.8cqw);letter-spacing:-.004em;white-space:nowrap;color:${MUTED}}
.lsp-opt1{color:${INK}}
.lsp-cursor{position:absolute;z-index:9;left:52cqw;top:17cqw;width:5.4cqw;height:auto;opacity:0;pointer-events:none;filter:drop-shadow(.4cqw .5cqw 0 rgba(37,38,32,.3));animation:${A("lsp-cur")}}
.lsp-list{position:absolute;left:${MARGIN}cqw;top:30.6cqw;width:${CTRL_W}cqw;overflow:hidden;border:1px solid ${INK};border-radius:3.2cqw;background:#fffefa;box-shadow:.8cqw .8cqw 0 ${INK}}
.lsp-lh{display:flex;justify-content:space-between;align-items:center;height:6.4cqw;padding:0 3.6cqw;border-bottom:1px solid ${INK};background:#f3f1e8;font:600 max(9px,2.4cqw)/1 var(--font-lab-mono),monospace;letter-spacing:.1em;text-transform:uppercase}
.lsp-lh span:last-child{opacity:.55}
.lsp-row{position:relative;overflow:hidden;height:${H.m}cqw;border-bottom:1px solid rgba(37,38,32,.14)}
.lsp-row:last-child{border-bottom:0}
.lsp-row .lsp-av{position:absolute;left:3.4cqw;top:2.2cqw;width:5.6cqw;height:5.6cqw;border-radius:50%;display:grid;place-items:center;font:700 max(9px,2.6cqw)/1 var(--font-lab-mono),monospace;border:1px solid ${INK}}
.lsp-cp{position:absolute;left:12cqw;right:3.4cqw;top:2.2cqw}
.lsp-tl{display:flex;align-items:center;justify-content:space-between;gap:2cqw;height:5.2cqw}
.lsp-tl b{font-weight:650;font-size:max(9.5px,4cqw);letter-spacing:-.025em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lsp-st{flex:none;padding:.7cqw 1.9cqw;border-radius:99px;border:1px solid ${INK};font:600 max(9px,2.3cqw)/1 var(--font-lab-mono),monospace;letter-spacing:.06em;text-transform:uppercase}
.lsp-st.on{background:#e5e94b}
.lsp-by{margin-top:.8cqw;height:3.6cqw;font-size:max(9px,3.1cqw);line-height:1.15;color:${MUTED};white-space:nowrap}
.lsp-note{margin-top:.9cqw;height:3.9cqw;font-size:max(9px,3cqw);line-height:1.3;color:${MUTED};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:0}
.lsp-hint{position:absolute;left:6cqw;right:6cqw;bottom:3.8cqw;height:3.6cqw}
.lsp-hint span{position:absolute;left:0;top:0;font:600 max(9px,2.55cqw)/1.2 var(--font-lab-mono),monospace;letter-spacing:.02em;white-space:nowrap;opacity:0}
.lsp-hint span:first-child{opacity:1}
${pillK}
${optK.join("\n")}
${[0, 1, 2].map(rowK).join("\n")}
${byK}
${noteK}
${cursorK}
${HINTS.map(([, r], i) => vis(`lsp-h${i}`, r)).join("\n")}
.lsp-o0{animation:${A("lsp-o0")}}
.lsp-o1{animation:${A("lsp-o1")}}
.lsp-o2{animation:${A("lsp-o2")}}
.lsp-r0{animation:${A("lsp-r0")}}
.lsp-r1{animation:${A("lsp-r1")}}
.lsp-r2{animation:${A("lsp-r2")}}
.lsp-by{animation:${A("lsp-by")}}
.lsp-note{animation:${A("lsp-note")}}
${HINTS.map((_, i) => `.lsp-h${i}{animation:${A(`lsp-h${i}`)}}`).join("\n")}
.lsp-root, .lsp-root * { animation-play-state: paused; }
[data-inview] .lsp-root, [data-inview] .lsp-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .lsp-root *, .lsp-root { animation: none !important; } }
`;

const ROWS = [
  { t: "The shape of a pause", by: "Mira Chen · Essay · 18 min", note: "On attention, quiet software and the interval between actions.", s: "Reading", on: true, a: "M", bg: "#f1c7b9" },
  { t: "A field guide to rooms", by: "Jon Bell · Photo essay · 11 min", note: "Twelve interiors photographed at the same hour of the morning.", s: "Queued", on: false, a: "J", bg: "#d3e8df" },
  { t: "Notes on notation", by: "Ari Soto · Interview · 24 min", note: "A conversation about drawing systems before building them.", s: "Reading", on: true, a: "A", bg: "#cad9e8" },
];

const OPTS = ["Compact", "Comfortable", "Spacious"];

export default function LiquidSegmentedPreview() {
  return (
    <div className="lsp-root">
      <style>{CSS}</style>
      <div className="lsp-cap">
        <span>Liquid segmented</span>
        <span>Layout density</span>
      </div>

      <div className="lsp-ctrl" aria-hidden="true">
        <span className="lsp-pill" />
        {OPTS.map((o, i) => (
          <span key={o} className={`lsp-opt lsp-opt${i} lsp-o${i}`} style={{ left: `${LEFT[i]}cqw`, width: `${W[i]}cqw` }}>
            {o}
          </span>
        ))}
        <svg className="lsp-cursor" viewBox="0 0 20 24">
          <path d="M3 2 3 18.5 7.4 14.6 10.2 21 13 19.8 10.3 13.5 16 13.2Z" fill={INK} stroke="#f3f1e8" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </div>

      <div className="lsp-list" aria-hidden="true">
        <div className="lsp-lh">
          <span>Reading list</span>
          <span>2 in progress</span>
        </div>
        {ROWS.map((r, i) => (
          <div key={r.t} className={`lsp-row lsp-r${i}`}>
            <span className="lsp-av" style={{ background: r.bg }}>
              {r.a}
            </span>
            <div className="lsp-cp">
              <div className="lsp-tl">
                <b>{r.t}</b>
                <span className={`lsp-st${r.on ? " on" : ""}`}>{r.s}</span>
              </div>
              <div className="lsp-by">{r.by}</div>
              <div className="lsp-note">{r.note}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="lsp-hint" aria-hidden="true">
        {HINTS.map(([text], i) => (
          <span key={text} className={`lsp-h${i}`}>
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}
