/**
 * CATALOG PREVIEW — Reflow Grid.
 * The real archive on a flat cream ground: a pointer taps the filter chips and
 * the objects glide to their new slots while the rest shrink away; then the
 * whole shelf re-seats. CSS keyframes only, 6 s, seamless.
 */
import type { CSSProperties } from "react";

type Stop = [number, string];
type Range = [number, number];
type Box = { l: string; t: string; w: string; h: string; o?: number; s?: number; z?: number };

const INK = "#252620";

const K = (name: string, stops: Stop[]) =>
  `@keyframes ${name}{${[...stops].sort((a, b) => a[0] - b[0]).map(([p, s]) => `${p}%{${s}}`).join("")}}`;

/** Two-state keyframes: A inside the ranges, I elsewhere. */
const toggle = (name: string, ranges: Range[], A: string, I: string) => {
  const m = new Map<number, string>();
  if (!ranges.some(([a]) => a === 0)) m.set(0, I);
  if (!ranges.some(([, b]) => b === 100)) m.set(100, I);
  for (const [a, b] of ranges) {
    if (a > 0) m.set(Math.max(0, a - 0.6), I);
    m.set(a, A);
    m.set(b, A);
    if (b < 100) m.set(Math.min(100, b + 0.6), I);
  }
  return K(name, [...m].map(([p, s]) => [p, s] as Stop));
};

// ── geometry (percent of the grid, plus one shared gap) ──────────────────────
const G = "var(--g)";
const CW = `(100% - 2 * ${G}) / 3`;
const RH = `(100% - ${G}) / 2`;
const slot = (c: number, r: number): Box => ({
  l: `calc((${CW}) * ${c} + ${G} * ${c})`,
  t: r ? `calc(${RH} + ${G})` : "0px",
  w: `calc(${CW})`,
  h: `calc(${RH})`,
});
const hide = (b: Box): Box => ({ ...b, o: 0, s: 0.55, z: 1 });

// Home order: 0 Halo(L) 1 Taper(S) 2 Fold(T) / 3 Beam(L) 4 Dune(S) 5 Arc(T)
const HOME = [slot(0, 0), slot(1, 0), slot(2, 0), slot(0, 1), slot(1, 1), slot(2, 1)];
const pick = (a: number, b: number): Box[] =>
  HOME.map((h, i) => (i === a ? slot(0, 0) : i === b ? slot(1, 0) : hide(h)));
const LIGHT = pick(0, 3);
const SEAT = pick(1, 4);
const TABLE = pick(2, 5);

const EASE = "cubic-bezier(.55,0,.12,1.12)";
const frame = (b: Box, ease = true) =>
  `left:${b.l};top:${b.t};width:${b.w};height:${b.h};opacity:${b.o ?? 1};transform:scale(${b.s ?? 1});z-index:${b.z ?? 2}${ease ? `;animation-timing-function:${EASE}` : ""}`;

const tileCss = HOME.map((_, i) => {
  const d = i * 0.7;
  const t = (n: number) => +(n + d).toFixed(1);
  return `.rgp-t${i}{${frame(HOME[i], false)};animation:rgp-t${i} 6s linear infinite}
${K(`rgp-t${i}`, [
    [0, frame(HOME[i])],
    [t(6), frame(HOME[i])],
    [t(13), frame(LIGHT[i])],
    [t(27), frame(LIGHT[i])],
    [t(34), frame(SEAT[i])],
    [t(48), frame(SEAT[i])],
    [t(55), frame(TABLE[i])],
    [t(69), frame(TABLE[i])],
    [t(77), frame(HOME[i])],
    [100, frame(HOME[i])],
  ])}`;
}).join("\n");

// chips: All / Lighting / Seating / Tabletop
const CHIP_W = [13, 23, 21, 23];
const CHIP_ON: Range[][] = [
  [[0, 5], [69, 100]],
  [[6, 26]],
  [[27, 47]],
  [[48, 68]],
];
const ON = `background:${INK};color:#f3f1e8;border-color:${INK}`;
const OFF = `background:transparent;color:${INK};border-color:${INK}`;
const chipCss = CHIP_ON.map(
  (r, i) =>
    `${toggle(`rgp-c${i}`, r, ON, OFF)}\n.rgp-c${i}{width:${CHIP_W[i]}cqw;animation:rgp-c${i} 6s linear infinite}`,
).join("\n");

const centers = CHIP_W.map((w, i) => CHIP_W.slice(0, i).reduce((a, b) => a + b + 1.8, 0) + w / 2);
const cur = (x: number, press = 1) => `left:${x.toFixed(1)}cqw;top:4.2cqw;transform:scale(${press})`;
const cursorCss = K("rgp-cur", [
  [0, `left:36cqw;top:13cqw;opacity:0;transform:scale(1)`],
  [2, `opacity:1`],
  [5.4, cur(centers[1])],
  [6.4, cur(centers[1], 0.78)],
  [8.2, cur(centers[1])],
  [25.4, cur(centers[1])],
  [26.4, cur(centers[2])],
  [27.4, cur(centers[2], 0.78)],
  [29.2, cur(centers[2])],
  [46.4, cur(centers[2])],
  [47.4, cur(centers[3])],
  [48.4, cur(centers[3], 0.78)],
  [50.2, cur(centers[3])],
  [67.4, cur(centers[3])],
  [68.4, cur(centers[0])],
  [69.4, cur(centers[0], 0.78)],
  [71.2, cur(centers[0])],
  [77, `left:${centers[0].toFixed(1)}cqw;top:4.2cqw;opacity:1`],
  [82, `left:24cqw;top:13cqw;opacity:0;transform:scale(1)`],
  [100, `left:36cqw;top:13cqw;opacity:0;transform:scale(1)`],
]);

const CSS = `
.rgp-root{position:relative;width:100%;height:100%;container-type:size;overflow:hidden;background:#f3f1e8;color:${INK};font-family:var(--font-lab-sans),system-ui,sans-serif}
.rgp-root *{box-sizing:border-box}
.rgp-stage{position:absolute;inset:0;padding:4.6cqw 6cqw 5cqw;display:flex;flex-direction:column}
.rgp-cap{display:flex;justify-content:space-between;padding-bottom:2.2cqw;border-bottom:1px solid ${INK};font:600 max(9px,2.5cqw)/1 var(--font-lab-mono),monospace;letter-spacing:.1em;text-transform:uppercase}
.rgp-cap span:last-child{opacity:.55}
.rgp-chips{position:relative;display:flex;gap:1.8cqw;margin-top:4.8cqw}
.rgp-chip{height:8cqw;display:flex;align-items:center;justify-content:center;gap:1.4cqw;border:1px solid ${INK};border-radius:99px;font-weight:600;font-size:max(9.5px,3.2cqw);letter-spacing:-.01em;background:transparent;color:${INK}}
.rgp-chip small{font-size:max(9px,2.6cqw);font-weight:600;opacity:.6}
.rgp-cursor{position:absolute;z-index:9;left:36cqw;top:13cqw;width:5.4cqw;height:auto;opacity:0;pointer-events:none;filter:drop-shadow(.4cqw .5cqw 0 rgba(37,38,32,.3));animation:rgp-cur 6s linear infinite}
.rgp-res{position:relative;height:4cqw;margin-top:2.6cqw;display:flex;justify-content:space-between;align-items:center;font:600 max(9px,2.6cqw)/1 var(--font-lab-mono),monospace;letter-spacing:.06em;text-transform:uppercase}
.rgp-res>span:last-child{opacity:.5}
.rgp-cnt{position:relative;width:30cqw;height:100%}
.rgp-cnt span{position:absolute;left:0;top:50%;margin-top:-1.4cqw;white-space:nowrap;line-height:1}
.rgp-n6{animation:rgp-n6 6s linear infinite}
.rgp-n2{opacity:0;animation:rgp-n2 6s linear infinite}
.rgp-grid{--g:2.4cqw;position:relative;margin-top:3cqw;height:66cqw;flex:none}
.rgp-tile{position:absolute;display:flex;flex-direction:column;overflow:hidden;border:1px solid ${INK};border-radius:2cqw;background:#fffefa;will-change:left,top,width,height,transform}
.rgp-art{flex:1;min-height:0;width:100%;display:block;border-bottom:1px solid ${INK}}
.rgp-copy{flex:none;padding:1.7cqw 2.2cqw 2cqw;line-height:1.15}
.rgp-copy b{display:block;font-weight:700;font-size:max(9.5px,3.2cqw);letter-spacing:-.02em;white-space:nowrap}
.rgp-copy i{display:block;margin-top:.7cqw;font-style:normal;font-size:max(9px,2.7cqw);color:#6b6a60;white-space:nowrap}
${chipCss}
${cursorCss}
${vis("rgp-n6", [[0, 5], [69, 100]])}
${vis("rgp-n2", [[6, 68]])}
${tileCss}
.rgp-root, .rgp-root * { animation-play-state: paused; }
[data-inview] .rgp-root, [data-inview] .rgp-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .rgp-root *, .rgp-root { animation: none !important; } }
`;

/** Opacity keyframes: 1 inside the ranges (1% crossfade), 0 elsewhere. */
function vis(name: string, ranges: Range[]) {
  const m = new Map<number, number>();
  const set = (p: number, v: number) => m.set(p, Math.max(m.get(p) ?? 0, v));
  if (!ranges.some(([a]) => a === 0)) set(0, 0);
  if (!ranges.some(([, b]) => b === 100)) set(100, 0);
  for (const [a, b] of ranges) {
    if (a > 0) set(Math.max(0, a - 1), 0);
    set(a, 1);
    set(b, 1);
    if (b < 100) set(Math.min(100, b + 1), 0);
  }
  return K(name, [...m].map(([p, v]) => [p, `opacity:${v}`] as Stop));
}

type Kind = "pendant" | "chair" | "vessel" | "mirror" | "lamp";
type Obj = { name: string; maker: string; kind: Kind; bg: string; a: string; b: string };

const OBJECTS: Obj[] = [
  { name: "Halo pendant", maker: "Studio Ovo · 2024", kind: "pendant", bg: "#f1c7b9", a: "#e5e94b", b: "#fff7c4" },
  { name: "Taper stool", maker: "Marrow Works · 2023", kind: "chair", bg: "#d3e8df", a: "#4f27e0", b: "#e5e94b" },
  { name: "Fold vessel", maker: "Ceramic Field · 2025", kind: "vessel", bg: "#dcd4f1", a: "#4f27e0", b: "#e5e94b" },
  { name: "Beam sconce", maker: "Field & Sons · 2023", kind: "lamp", bg: "#cad9e8", a: "#e5e94b", b: INK },
  { name: "Dune chair", maker: "Marrow Works · 2024", kind: "chair", bg: "#e1e7bb", a: "#f1c7b9", b: "#4f27e0" },
  { name: "Arc mirror", maker: "Studio Ovo · 2023", kind: "mirror", bg: "#f3f1e8", a: "#cad9e8", b: "#cad9e8" },
];

function Art({ o }: { o: Obj }) {
  const L = INK;
  return (
    <svg className="rgp-art" viewBox="0 0 200 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ background: o.bg }}>
      <circle cx="100" cy="66" r="46" fill="#fff" opacity=".4" />
      {o.kind === "pendant" && (
        <>
          <path d="M100 0v32" stroke={L} strokeWidth="2" />
          <path d="M64 70c0-22 16-38 36-38s36 16 36 38H64Z" fill={o.a} stroke={L} strokeWidth="2" />
          <circle cx="100" cy="88" r="8" fill={o.b} stroke={L} strokeWidth="2" />
        </>
      )}
      {o.kind === "chair" && (
        <>
          <path d="M64 30h22v62H64Z" fill={o.a} stroke={L} strokeWidth="2" />
          <path d="M86 84h58v18H86Z" fill={o.b} stroke={L} strokeWidth="2" />
          <path d="M66 92v30M138 102v20M92 102v20" stroke={L} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {o.kind === "vessel" && (
        <>
          <path d="M84 30h32l-4 20c18 14 20 54 2 64H86c-18-10-16-50 2-64l-4-20Z" fill={o.a} stroke={L} strokeWidth="2" />
          <ellipse cx="100" cy="30" rx="16" ry="5" fill={o.b} stroke={L} strokeWidth="2" />
        </>
      )}
      {o.kind === "mirror" && (
        <>
          <circle cx="100" cy="60" r="40" fill={o.b} stroke={L} strokeWidth="2.5" />
          <path d="M76 36c-10 12-14 26-10 40" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M100 100v20M82 120h36" stroke={L} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {o.kind === "lamp" && (
        <>
          <path d="M76 36h48l-8 36H84Z" fill={o.a} stroke={L} strokeWidth="2" />
          <path d="M100 72v38" stroke={L} strokeWidth="3" />
          <path d="M78 112h44v7H78Z" fill={o.b} stroke={L} strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

const CURSOR = (
  <svg className="rgp-cursor" viewBox="0 0 20 24" aria-hidden="true">
    <path d="M3 2 3 18.5 7.4 14.6 10.2 21 13 19.8 10.3 13.5 16 13.2Z" fill={INK} stroke="#f3f1e8" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

const CHIPS = [
  ["All", 6],
  ["Lighting", 2],
  ["Seating", 2],
  ["Tabletop", 2],
] as const;

export default function ReflowGridPreview() {
  return (
    <div className="rgp-root">
      <style>{CSS}</style>
      <div className="rgp-stage">
        <div className="rgp-cap">
          <span>Reflow grid</span>
          <span>Object archive</span>
        </div>

        <div className="rgp-chips">
          {CHIPS.map(([name, n], i) => (
            <span key={name} className={`rgp-chip rgp-c${i}`}>
              {name}
              <small>{n}</small>
            </span>
          ))}
          {CURSOR}
        </div>

        <div className="rgp-res" aria-hidden="true">
          <div className="rgp-cnt">
            <span className="rgp-n6">6 objects</span>
            <span className="rgp-n2">2 objects</span>
          </div>
          <span>Newest first</span>
        </div>

        <div className="rgp-grid">
          {OBJECTS.map((o, i) => (
            <div key={o.name} className={`rgp-tile rgp-t${i}`} style={{ "--i": i } as CSSProperties}>
              <Art o={o} />
              <div className="rgp-copy">
                <b>{o.name}</b>
                <i>{o.maker}</i>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
