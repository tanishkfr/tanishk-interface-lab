import type { ReactNode } from "react";

/**
 * CATALOG PREVIEW: Radial Menu.
 *
 * The real component, running by itself on a flat peach ground: a pointer
 * presses a moodboard card, the hold ring fills, the ring blooms with six
 * actions on a stagger, the highlight follows the pointer round to Colour,
 * a ping confirms the pick, the ring collapses and the card takes its new
 * tint. Six second CSS loop; keyframes are generated from one table.
 */

const R = 34; // cqw, ring radius
const N = 6;
const ANG = (i: number) => -90 + (i * 360) / N;
const POS = (i: number) => ({
  x: Math.cos((ANG(i) * Math.PI) / 180) * R,
  y: Math.sin((ANG(i) * Math.PI) / 180) * R,
});

// Sweep order Move(5) -> Pin(0) -> Duplicate(1) -> Colour(2); times in % of the loop.
const ACT: Record<number, [number, number]> = {
  5: [37, 39.5],
  0: [39.5, 44.5],
  1: [44.5, 49.5],
  2: [49.5, 62],
};

const OUT = "cubic-bezier(.16,.84,.3,1)";
const IN = "cubic-bezier(.55,0,.35,1)";

type Frame = { t: number; tx: number; ty: number; s: number; o: number; lit: boolean; e: string };

function itemFrames(i: number): Frame[] {
  const { x, y } = POS(i);
  const P = 23 + i * 1.2;
  const C = 65 + (N - 1 - i) * 0.8;
  const hidden = { tx: 0, ty: 0, s: 0.3, o: 0, lit: false };
  const rest = { tx: x, ty: y, s: 1, o: 1, lit: false };
  const f: Frame[] = [
    { t: 0, ...hidden, e: OUT },
    { t: P, ...hidden, e: OUT },
    { t: P + 3, ...rest, s: 1.12, e: OUT },
    { t: P + 5.5, ...rest, e: OUT },
  ];
  const a = ACT[i];
  if (a) {
    f.push({ t: a[0], ...rest, e: OUT });
    f.push({ t: a[0] + 0.8, ...rest, s: 1.16, lit: true, e: OUT });
    f.push({ t: a[1], ...rest, s: 1.16, lit: true, e: OUT });
    if (i === 2) {
      f.push({ t: 62.8, ...rest, s: 1.34, lit: true, e: OUT });
      f.push({ t: 64.5, ...rest, s: 1.16, lit: true, e: IN });
      f.push({ t: C, ...rest, s: 1.16, lit: true, e: IN });
    } else {
      f.push({ t: a[1] + 0.8, ...rest, e: IN });
    }
  }
  f.push({ t: C, ...(i === 2 ? { ...rest, s: 1.16, lit: true } : rest), e: IN });
  f.push({ t: C + 4, ...hidden, e: IN });
  f.push({ t: 100, ...hidden, e: IN });
  // de-duplicate times, keep order
  const out: Frame[] = [];
  for (const fr of f.sort((p, q) => p.t - q.t)) {
    if (out.length && Math.abs(out[out.length - 1].t - fr.t) < 0.01) out[out.length - 1] = fr;
    else out.push(fr);
  }
  return out;
}

function buildCss() {
  let css = "";
  for (let i = 0; i < N; i += 1) {
    css += `@keyframes rmp-item-${i}{${itemFrames(i)
      .map(
        (fr) =>
          `${fr.t.toFixed(2)}%{translate:${fr.tx.toFixed(2)}cqw ${fr.ty.toFixed(2)}cqw;scale:${fr.s};opacity:${fr.o};background:${fr.lit ? "#e5e94b" : "#f3f1e8"};box-shadow:${fr.lit ? "max(3px,1.2cqw) max(3px,1.2cqw)" : "max(2px,.6cqw) max(2px,.6cqw)"} 0 #252620;animation-timing-function:${fr.e}}`,
      )
      .join("")}}`;
    css += `.rmp-item-${i}{animation:rmp-item-${i} 6s infinite both}`;
  }

  // Pointer: arrives, presses, sweeps round at 16cqw from the press point, picks, leaves.
  const at = (deg: number, r = 16) => ({
    x: Math.cos((deg * Math.PI) / 180) * r,
    y: Math.sin((deg * Math.PI) / 180) * r,
  });
  const tr = (p: { x: number; y: number }, s = 1, o = 1) =>
    `transform:translate(${p.x.toFixed(2)}cqw,${p.y.toFixed(2)}cqw) scale(${s});opacity:${o}`;
  const start = { x: 30, y: 26 };
  const centre = { x: 0, y: 0 };
  const pts: [number, number][] = [
    [37, 210],
    [40.4, 240],
    [44, 270],
    [47.6, 300],
    [51.2, 330],
    [54.8, 360],
    [58.4, 390],
  ];
  css += `@keyframes rmp-cursor{
    0%,5%{${tr(start, 1, 0)}}
    7%{${tr(start, 1, 1)};animation-timing-function:${OUT}}
    14%{${tr(centre, 1, 1)};animation-timing-function:${IN}}
    15.4%{${tr(centre, 0.84, 1)};animation-timing-function:${OUT}}
    17%,32%{${tr(centre, 0.9, 1)};animation-timing-function:${OUT}}
    ${pts.map(([t, a], k) => `${t}%{${tr(at(a, k === 0 ? 16 : 16), 0.9, 1)};animation-timing-function:linear}`).join("")}
    62%{${tr(at(390), 0.9, 1)};animation-timing-function:${OUT}}
    62.8%{${tr(at(390), 0.78, 1)};animation-timing-function:${OUT}}
    64.5%{${tr(at(390), 1, 1)};animation-timing-function:${IN}}
    72%{${tr({ x: 22, y: 30 }, 1, 1)}}
    76%,100%{${tr({ x: 22, y: 30 }, 1, 0)}}
  }`;

  css += `@keyframes rmp-charge{0%,14%{opacity:0;scale:.8}15%{opacity:1;scale:1}23%{opacity:1;scale:1}23.6%,100%{opacity:0;scale:1.1}}`;
  css += `@keyframes rmp-arc{0%,15%{stroke-dashoffset:100}23%,100%{stroke-dashoffset:0}}`;
  css += `@keyframes rmp-track{0%,22.9%{scale:.4;opacity:0}24.5%{scale:1;opacity:1}66%{scale:1;opacity:1}70%,100%{scale:.7;opacity:0}}`;
  css += `@keyframes rmp-hub{0%,22.9%{scale:.6;opacity:0}24.5%{scale:1;opacity:1}66%{scale:1;opacity:1}70%,100%{scale:.6;opacity:0}}`;
  css += `@keyframes rmp-ping{0%,62.4%{opacity:0;scale:.5}63%{opacity:1;scale:.5}69%,100%{opacity:0;scale:2.2}}`;
  css += `@keyframes rmp-card{0%,63%{background:#f3f1e8}66%,91%{background:#e1e7bb}97%,100%{background:#f3f1e8}}`;
  css += `@keyframes rmp-l0{0%,33%{opacity:0}34.5%,36.4%{opacity:1}37%,100%{opacity:0}}`;
  css += `@keyframes rmp-l5{0%,36.6%{opacity:0}37%,39.2%{opacity:1}39.6%,100%{opacity:0}}`;
  css += `@keyframes rmp-l1{0%,39.2%{opacity:0}39.6%,44.2%{opacity:1}44.6%,100%{opacity:0}}`;
  css += `@keyframes rmp-l2{0%,44.2%{opacity:0}44.6%,49.2%{opacity:1}49.6%,100%{opacity:0}}`;
  css += `@keyframes rmp-l3{0%,49.2%{opacity:0}49.6%,63%{opacity:1}64%,100%{opacity:0}}`;
  css += `@keyframes rmp-l0b{0%,23.5%{opacity:0}24.5%,36.4%{opacity:1}37%,100%{opacity:0}}`;
  return css;
}

const CSS = `
.rmp-root{position:relative;width:100%;height:100%;overflow:hidden;container-type:inline-size;background:#f9c8b6;color:#252620;font-family:var(--font-lab-sans,ui-sans-serif,system-ui,sans-serif);--rmp-it:max(34px,12.5cqw)}
.rmp-ring{position:absolute;left:50%;top:50cqw;width:0;height:0}
.rmp-card{position:absolute;left:50%;top:50cqw;width:36cqw;translate:-50% -50%;rotate:-1.4deg;display:flex;flex-direction:column;gap:.9cqw;padding:2cqw 2cqw 2.4cqw;border:1px solid #252620;border-radius:max(4px,1.6cqw);background:#f3f1e8;box-shadow:max(3px,1.2cqw) max(3px,1.2cqw) 0 #252620;animation:rmp-card 6s infinite both}
.rmp-art{display:block;overflow:hidden;border:1px solid #252620;border-radius:max(2px,.8cqw);background:#fbfaf4;line-height:0}
.rmp-art svg{display:block;width:100%;height:auto;aspect-ratio:160/96}
.rmp-title{margin:1cqw .6cqw 0;font-size:max(11px,3.6cqw);font-weight:800;line-height:1.05;letter-spacing:-.035em}
.rmp-meta{margin:0 .6cqw;font-family:var(--font-lab-mono,ui-monospace,monospace);font-size:max(9px,2.5cqw);line-height:1.1;letter-spacing:.05em;text-transform:uppercase;color:#6d6e63}
.rmp-track{position:absolute;left:-${R}cqw;top:-${R}cqw;width:${R * 2}cqw;height:${R * 2}cqw;box-sizing:border-box;border:1px dashed rgba(37,38,32,.6);border-radius:50%;animation:rmp-track 6s infinite both}
.rmp-hub{position:absolute;left:-11.6cqw;top:-11.6cqw;width:23.2cqw;height:23.2cqw;box-sizing:border-box;display:grid;place-items:center;border:1px dashed rgba(37,38,32,.6);border-radius:50%;color:#252620;animation:rmp-hub 6s infinite both}
.rmp-item{position:absolute;left:calc(var(--rmp-it) / -2);top:calc(var(--rmp-it) / -2);width:var(--rmp-it);height:var(--rmp-it);box-sizing:border-box;display:grid;place-items:center;border:1px solid #252620;border-radius:50%;background:#f3f1e8;color:#252620;box-shadow:max(2px,.6cqw) max(2px,.6cqw) 0 #252620}
.rmp-item svg{display:block;width:max(18px,5.8cqw);height:max(18px,5.8cqw)}
.rmp-ping{position:absolute;left:calc(var(--rmp-it) / -2);top:calc(var(--rmp-it) / -2);width:var(--rmp-it);height:var(--rmp-it);box-sizing:border-box;border:2px solid #4f27e0;border-radius:50%;opacity:0;animation:rmp-ping 6s infinite both}
.rmp-labels{position:absolute;left:0;top:${R + 6.25 + 3.5}cqw;display:grid;place-items:center;translate:-50% 0;white-space:nowrap}
.rmp-labels span{grid-area:1/1;padding:.55em 1.1em;border:1px solid #252620;border-radius:999px;background:#252620;color:#f3f1e8;font-family:var(--font-lab-mono,ui-monospace,monospace);font-size:max(9px,2.7cqw);letter-spacing:.08em;line-height:1;text-transform:uppercase;opacity:0}
.rmp-labels .rmp-cancel{background:#f3f1e8;color:#6d6e63;opacity:1;animation:rmp-l0b 6s infinite both}
.rmp-labels .rmp-l5{animation:rmp-l5 6s infinite both}
.rmp-labels .rmp-l0{animation:rmp-l1 6s infinite both}
.rmp-labels .rmp-l1{animation:rmp-l2 6s infinite both}
.rmp-labels .rmp-l2{animation:rmp-l3 6s infinite both}
.rmp-charge{position:absolute;left:-1px;top:-1px;width:max(36px,12.5cqw);height:max(36px,12.5cqw);translate:-50% -50%;opacity:0;animation:rmp-charge 6s infinite both}
.rmp-charge svg{display:block;width:100%;height:100%;overflow:visible}
.rmp-charge circle{fill:none;stroke-width:3}
.rmp-arc{stroke:#252620;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100;transform:rotate(-90deg);transform-origin:22px 22px;animation:rmp-arc 6s linear infinite both}
.rmp-cursor{position:absolute;left:0;top:0;width:7cqw;height:7cqw;margin:-.7cqw 0 0 -1.1cqw;z-index:5;opacity:0;animation:rmp-cursor 6s infinite both;filter:drop-shadow(.4cqw .4cqw 0 #252620)}
.rmp-cursor svg{display:block;width:100%;height:100%}
.rmp-root,.rmp-root *{animation-play-state:paused}
[data-inview] .rmp-root,[data-inview] .rmp-root *{animation-play-state:running}
@media (prefers-reduced-motion:reduce){.rmp-root *,.rmp-root{animation:none!important}.rmp-labels .rmp-cancel{opacity:1}.rmp-labels span:not(.rmp-cancel){opacity:0}}
${buildCss()}
`;

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const ICONS: ReactNode[] = [
  // Pin
  <g key="pin" {...stroke}>
    <path d="m12.2 3.8 4 4-2.2.8-2.6 2.6.3 3.2-1.2 1.2-2.7-2.7L4 17.2M7.7 8.3 6.5 9.5 5.4 8.4l3.2-3.2 1.2 1.2" />
  </g>,
  // Duplicate
  <g key="dup" {...stroke}>
    <rect x="7" y="7" width="9.5" height="9.5" rx="1.6" />
    <path d="M13 4.5V4a1 1 0 0 0-1-1H4.5a1 1 0 0 0-1 1v7.5a1 1 0 0 0 1 1H7" />
  </g>,
  // Colour
  <g key="col" {...stroke}>
    <path d="M10 2.8s5.2 5 5.2 8.6a5.2 5.2 0 0 1-10.4 0C4.8 7.8 10 2.8 10 2.8Z" />
    <path d="M7.6 12.2a2.6 2.6 0 0 0 2 2.2" />
  </g>,
  // Share
  <g key="sha" {...stroke}>
    <path d="M10 12.5V3.5M6.7 6.6 10 3.3l3.3 3.3" />
    <path d="M4.5 10.5v5a1.2 1.2 0 0 0 1.2 1.2h8.6a1.2 1.2 0 0 0 1.2-1.2v-5" />
  </g>,
  // Delete
  <g key="del" {...stroke}>
    <path d="M4 5.5h12M8 5.5V3.8h4v1.7M5.6 5.5l.7 10.2a1 1 0 0 0 1 .9h5.4a1 1 0 0 0 1-.9l.7-10.2M8.4 9v4.5M11.6 9v4.5" />
  </g>,
  // Move
  <g key="mov" {...stroke}>
    <path d="M10 3v14M3 10h14M8.2 4.8 10 3l1.8 1.8M8.2 15.2 10 17l1.8-1.8M4.8 8.2 3 10l1.8 1.8M15.2 8.2 17 10l-1.8 1.8" />
  </g>,
];

const NAMES = ["Pin", "Duplicate", "Colour", "Share", "Delete", "Move"];

export default function RadialMenuPreview() {
  return (
    <div className="rmp-root">
      <style>{CSS}</style>

      <div className="rmp-card">
        <span className="rmp-art">
          <svg viewBox="0 0 160 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
            <rect width="160" height="96" fill="#cad9e8" />
            <circle cx="128" cy="24" r="12" fill="#f9c8b6" stroke="#252620" />
            <path d="M0 96 V70 H34 V56 H64 V42 H96 V28 H160 V96Z" fill="#f3f1e8" stroke="#252620" strokeWidth="1.4" />
            <path d="M34 70 H64 M64 56 H96 M96 42 H160" stroke="#252620" strokeWidth="1.4" />
            <path d="M0 96 V82 H34 V70" fill="#dcd4f1" stroke="#252620" strokeWidth="1.4" />
            <rect x="104" y="44" width="10" height="16" fill="#4f27e0" />
          </svg>
        </span>
        <p className="rmp-title">Stair, Porto</p>
        <p className="rmp-meta">Reference</p>
      </div>

      <div className="rmp-ring">
        <span className="rmp-track" />
        <span className="rmp-hub">
          <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true" focusable="false">
            <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </span>
        {ICONS.map((icon, i) => (
          <span key={NAMES[i]} className={`rmp-item rmp-item-${i}`}>
            <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              {icon}
            </svg>
          </span>
        ))}
        <span className="rmp-ping" style={{ translate: `${POS(2).x}cqw ${POS(2).y}cqw` }} />
        <span className="rmp-labels">
          <span className="rmp-cancel">Release to cancel</span>
          <span className="rmp-l5">Move</span>
          <span className="rmp-l0">Pin</span>
          <span className="rmp-l1">Duplicate</span>
          <span className="rmp-l2">Colour</span>
        </span>
        <span className="rmp-charge">
          <svg viewBox="0 0 44 44" aria-hidden="true" focusable="false">
            <circle cx="22" cy="22" r="17" stroke="rgba(37,38,32,.16)" />
            <circle className="rmp-arc" cx="22" cy="22" r="17" pathLength="100" />
          </svg>
        </span>
        <span className="rmp-cursor" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="M4 2.5 L4 19 L8.4 14.8 L11.2 21.4 L14 20.2 L11.3 13.8 L17.4 13.4Z" fill="#fbfaf4" stroke="#252620" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
    </div>
  );
}
