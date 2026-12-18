import type { ReactNode } from "react";

/**
 * CATALOG PREVIEW: Fan Stack.
 *
 * A six second CSS loop on a flat lavender ground, the real component only (stack + its disclosure button): a pile of five files rests,
 * springs open into an arc with staggered rotation, a pointer settles on
 * one card (its neighbours part), the card lifts forward and straightens
 * while the rest tuck back, then everything gathers into the pile again.
 * Keyframes are generated per card so the geometry stays in one table.
 */

const N = 5;
const SPREAD = 52;
const STEP = SPREAD / (N - 1);
const PICK = 3;
const PIVOT = 33; // cqw below the card bottom
const CARD_H = 41.3; // cqw (card is 29cqw wide, 3:4)
const BOTTOM = 36; // cqw from the root bottom to the card bottom
const JIT = [-2.2, 1.6, -0.9, 2.4, 0.5];

const base = (i: number) => (i - (N - 1) / 2) * STEP;

type Pose = { rot: number; x: number; y: number; s: number; shade: number };

const closed = (i: number): Pose => ({
  rot: JIT[i],
  x: JIT[i] * 0.35,
  y: -(N - 1 - i) * 1.05,
  s: 1 - (N - 1 - i) * 0.012,
  shade: 0,
});
const fanned = (i: number, k = 1): Pose => ({ rot: base(i) * k, x: 0, y: 0, s: 1, shade: 0 });
const parted = (i: number): Pose => {
  if (i === PICK) return { rot: base(i), x: 0, y: -5.2, s: 1.06, shade: 0 };
  const d = i - PICK;
  return { rot: base(i) + (Math.sign(d) * STEP * 0.7) / Math.pow(Math.abs(d), 0.8), x: 0, y: 0, s: 1, shade: 0 };
};
const picked = (i: number, over = 0): Pose => {
  if (i === PICK) return { rot: 0, x: 0, y: -9 - over, s: 1.14 + over * 0.012, shade: 0 };
  const dir = Math.sign(i - PICK) || 1;
  return { rot: base(i) + dir * 2.5, x: 0, y: 3.2, s: 0.93, shade: 0.2 };
};

const OUT = "cubic-bezier(.16,.84,.3,1)";
const IN = "cubic-bezier(.55,0,.35,1)";

function frames(i: number) {
  const o = 9 + i * 1.6;
  const c = 76 + (N - 1 - i) * 1.4;
  const list: [number, Pose, string][] = [
    [0, closed(i), OUT],
    [o, closed(i), OUT],
    [o + 6, { ...fanned(i, 1.12), y: -0.9 }, OUT],
    [o + 10, fanned(i, 0.97), OUT],
    [o + 14, fanned(i), OUT],
    [34, fanned(i), OUT],
    [40, parted(i), OUT],
    [46, parted(i), OUT],
    [51, picked(i, 1), OUT],
    [55, picked(i), OUT],
    [c, picked(i), IN],
    [c + 8, closed(i), IN],
    [100, closed(i), IN],
  ];
  return list;
}

function buildCss() {
  let css = "";
  for (let i = 0; i < N; i += 1) {
    const f = frames(i);
    css += `@keyframes fsp-slot-${i}{${f
      .map(([t, p, e]) => `${t.toFixed(1)}%{transform:translate(${p.x.toFixed(2)}cqw,${p.y.toFixed(2)}cqw) rotate(${p.rot.toFixed(2)}deg);animation-timing-function:${e}}`)
      .join("")}}`;
    css += `@keyframes fsp-card-${i}{${f
      .map(([t, p, e]) => `${t.toFixed(1)}%{transform:scale(${p.s.toFixed(3)});animation-timing-function:${e}}`)
      .join("")}}`;
    css += `@keyframes fsp-shade-${i}{${f
      .map(([t, p, e]) => `${t.toFixed(1)}%{opacity:${p.shade};animation-timing-function:${e}}`)
      .join("")}}`;
    css += `.fsp-slot-${i}{animation:fsp-slot-${i} 6s infinite both}`;
    css += `.fsp-slot-${i} .fsp-card{animation:fsp-card-${i} 6s infinite both}`;
    css += `.fsp-slot-${i} .fsp-shade{animation:fsp-shade-${i} 6s infinite both}`;
  }

  // Pointer: waits off-card, glides onto the chosen card, clicks, leaves.
  const d = PIVOT + CARD_H / 2;
  const pivotAbove = BOTTOM - PIVOT;
  const at = (deg: number, lift = 0) => {
    const r = (deg * Math.PI) / 180;
    return { x: 50 + d * Math.sin(r) + 5, y: pivotAbove + d * Math.cos(r) + lift - 4 };
  };
  const rest = at(base(PICK), -5.2);
  const hold = at(0, 9);
  const away = { x: 82, y: 10 };
  const start = { x: 92, y: 6 };
  const pos = (p: { x: number; y: number }, s = 1, o = 1) =>
    `transform:translate(${p.x.toFixed(2)}cqw,${(-p.y).toFixed(2)}cqw) scale(${s});opacity:${o}`;
  css += `@keyframes fsp-pointer{
    0%,24%{${pos(start, 1, 0)}}
    28%{${pos(start, 1, 1)};animation-timing-function:${OUT}}
    37%{${pos(rest)}}
    45%{${pos(rest)};animation-timing-function:${IN}}
    47%{${pos(rest, 0.82)};animation-timing-function:${OUT}}
    52%{${pos(rest, 1)}}
    58%{${pos(hold, 1, 1)};animation-timing-function:${IN}}
    70%{${pos(away, 1, 1)}}
    74%,100%{${pos(away, 1, 0)}}
  }`;
  css += `@keyframes fsp-ping{0%,46%{opacity:0;transform:scale(.3)}47%{opacity:.9;transform:scale(.3)}58%{opacity:0;transform:scale(1.5)}100%{opacity:0;transform:scale(1.5)}}`;
  css += `@keyframes fsp-tog{0%,9%{background:#f3f1e8}15%,76%{background:#e5e94b}84%,100%{background:#f3f1e8}}`;
  css += `@keyframes fsp-chev{0%,9%{transform:rotate(0)}18%,76%{transform:rotate(180deg)}86%,100%{transform:rotate(0)}}`;
  return css;
}

const STATIC_FAN = Array.from({ length: N }, (_, i) => `.fsp-slot-${i}{transform:rotate(${base(i).toFixed(1)}deg)}`).join("");

const CSS = `
.fsp-root{position:relative;width:100%;height:100%;overflow:hidden;container-type:inline-size;background:#dcd4f1;color:#252620;font-family:var(--font-lab-sans,ui-sans-serif,system-ui,sans-serif)}
.fsp-slot{position:absolute;left:50%;bottom:${BOTTOM}cqw;width:31cqw;height:${CARD_H}cqw;margin-left:-15.5cqw;transform-origin:50% calc(100% + ${PIVOT}cqw);will-change:transform}
.fsp-card{position:relative;display:flex;flex-direction:column;width:100%;height:100%;overflow:hidden;border:1px solid #252620;border-radius:max(4px,1.6cqw);background:#fbfaf4;box-shadow:max(2px,.9cqw) max(2px,.9cqw) 0 #252620}
.fsp-head{flex:none;display:flex;flex-direction:column;gap:.3cqw;padding:2cqw 2.4cqw 1.7cqw;border-bottom:1px solid #252620;background:#f3f1e8}
.fsp-title{font-size:max(9px,3.2cqw);font-weight:800;line-height:1.05;letter-spacing:-.03em;white-space:nowrap;overflow:hidden}
.fsp-meta{font-family:var(--font-lab-mono,ui-monospace,monospace);font-size:max(9px,2.4cqw);line-height:1.1;letter-spacing:.02em;text-transform:uppercase;color:#6d6e63;white-space:nowrap;overflow:hidden}
.fsp-face{position:relative;flex:1 1 auto;min-height:0}
.fsp-face svg{position:absolute;inset:0;display:block;width:100%;height:100%}
.fsp-shade{position:absolute;inset:0;background:#252620;opacity:0}
.fsp-toggle{position:absolute;left:50%;bottom:13cqw;transform:translateX(-50%);display:inline-flex;align-items:center;gap:max(6px,2.2cqw);padding:0 3.4cqw 0 3cqw;height:max(32px,9.6cqw);border:1px solid #252620;border-radius:999px;background:#f3f1e8;box-shadow:max(2px,.7cqw) max(2px,.7cqw) 0 #252620;white-space:nowrap;font-size:max(11px,3.5cqw);font-weight:700;letter-spacing:-.015em;animation:fsp-tog 6s infinite both}
.fsp-toggle-count{font-family:var(--font-lab-mono,ui-monospace,monospace);font-size:max(9px,2.7cqw);font-weight:500;letter-spacing:.04em;color:#252620}
.fsp-chev{animation:fsp-chev 6s infinite both}
.fsp-pointer{position:absolute;left:0;bottom:0;width:7cqw;height:7cqw;margin:0;animation:fsp-pointer 6s infinite both;z-index:300;filter:drop-shadow(.4cqw .4cqw 0 #252620)}
.fsp-pointer svg{display:block;width:100%;height:100%}
.fsp-ping{position:absolute;left:-2.3cqw;top:-2.8cqw;width:7cqw;height:7cqw;border:1.5px solid #4f27e0;border-radius:50%;opacity:0;animation:fsp-ping 6s infinite both}
.fsp-root,.fsp-root *{animation-play-state:paused}
[data-inview] .fsp-root,[data-inview] .fsp-root *{animation-play-state:running}
@media (prefers-reduced-motion:reduce){.fsp-root *,.fsp-root{animation:none!important}.fsp-pointer{opacity:0}${STATIC_FAN}}
${buildCss()}
`;

function Face({ bg, children }: { bg: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 150 156" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="150" height="156" fill={bg} />
      {children}
    </svg>
  );
}

const SANS = "var(--font-lab-sans, ui-sans-serif, system-ui, sans-serif)";

const FACES: { title: string; meta: string; face: ReactNode }[] = [
  {
    title: "Lamp v3",
    meta: "SVG · 48K",
    face: (
      <Face bg="#fbfaf4">
        {Array.from({ length: 6 }).map((_, r) =>
          Array.from({ length: 6 }).map((__, c) => (
            <circle key={`${r}${c}`} cx={13 + c * 25} cy={13 + r * 26} r="1.3" fill="#252620" fillOpacity="0.3" />
          )),
        )}
        <g fill="none" stroke="#252620" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M40 136 H104" />
          <path d="M72 136 V92" />
          <path d="M72 92 L48 56" />
          <path d="M48 56 L100 38" />
          <path d="M86 28 L114 50 L98 62 L82 42Z" fill="#e5e94b" />
          <circle cx="72" cy="92" r="4.6" fill="#fbfaf4" />
          <circle cx="48" cy="56" r="4.6" fill="#fbfaf4" />
        </g>
        <path d="M94 70 q16 6 20 26" fill="none" stroke="#4f27e0" strokeWidth="2.6" strokeDasharray="5 5" strokeLinecap="round" />
      </Face>
    ),
  },
  {
    title: "Q3 regions",
    meta: "XLSX · 184K",
    face: (
      <Face bg="#fbfaf4">
        <rect width="150" height="22" fill="#252620" />
        {[10, 60, 108].map((x) => (
          <rect key={x} x={x} y="8" width="30" height="6" rx="3" fill="#f3f1e8" />
        ))}
        {[0, 1, 2, 3].map((r) => (
          <g key={r}>
            <rect y={22 + r * 22} width="150" height="22" fill={r === 3 ? "#e5e94b" : "none"} />
            <line x1="0" x2="150" y1={44 + r * 22} y2={44 + r * 22} stroke="#252620" strokeOpacity="0.4" strokeWidth="1.5" />
            <rect x="10" y={30 + r * 22} width={r === 3 ? 38 : 28} height="6" rx="3" fill="#252620" />
            <rect x="60" y={30 + r * 22} width={[24, 30, 20, 34][r]} height="6" rx="3" fill="#252620" fillOpacity="0.7" />
            <rect x="108" y={30 + r * 22} width={[26, 20, 32, 30][r]} height="6" rx="3" fill="#4f27e0" />
          </g>
        ))}
        {[22, 34, 26, 44, 32, 52].map((h, i) => (
          <rect key={i} x={10 + i * 23} y={152 - h} width="16" height={h} fill={i === 5 ? "#4f27e0" : "#dcd4f1"} stroke="#252620" strokeWidth="1.5" />
        ))}
      </Face>
    ),
  },
  {
    title: "Open Studio",
    meta: "PDF · 6 MB",
    face: (
      <Face bg="#e5e94b">
        <circle cx="100" cy="58" r="42" fill="#252620" />
        <circle cx="100" cy="58" r="22" fill="#e5e94b" />
        <path d="M0 132 L56 74 L96 120 L150 66 V156 H0Z" fill="#4f27e0" />
        <text x="9" y="34" fontFamily={SANS} fontWeight="800" fontSize="30" letterSpacing="-1.6" fill="#252620">
          OPEN
        </text>
        <text x="9" y="62" fontFamily={SANS} fontWeight="800" fontSize="24" letterSpacing="-1.4" fill="#252620">
          STUDIO
        </text>
      </Face>
    ),
  },
  {
    title: "Serra at dusk",
    meta: "JPG · 4 MB",
    face: (
      <Face bg="#cad9e8">
        <circle cx="108" cy="46" r="18" fill="#f9c8b6" stroke="#252620" strokeWidth="1.5" />
        <path d="M-4 96 L34 52 L62 82 L92 40 L154 98 V110 H-4Z" fill="#dcd4f1" stroke="#252620" strokeWidth="1.5" />
        <path d="M92 40 L103 54 L96 52 L92 58 L86 51 L81 54Z" fill="#fbfaf4" />
        <path d="M-4 108 C28 90 54 96 82 106 S128 110 154 100 V156 H-4Z" fill="#d3e8df" stroke="#252620" strokeWidth="1.5" />
        <path d="M-4 128 C30 118 60 126 90 122 S130 120 154 126 V156 H-4Z" fill="#4f7a64" stroke="#252620" strokeWidth="1.5" />
        <g fill="#252620">
          <path d="M28 132 l7 -24 l7 24z" />
          <path d="M42 134 l6 -17 l6 17z" />
          <path d="M116 132 l7 -26 l7 26z" />
        </g>
      </Face>
    ),
  },
  {
    title: "Pan & Co.",
    meta: "PNG · 412K",
    face: (
      <Face bg="#f9c8b6">
        <path
          d="M24 8 H126 V142 l-7 -7 -7 7 -7 -7 -7 7 -7 -7 -7 7 -7 -7 -7 7 -7 -7 -7 7 -7 -7 -7 7 -7 -7 -7 7 Z"
          fill="#fbfaf4"
          stroke="#252620"
          strokeWidth="1.5"
        />
        <text x="75" y="31" textAnchor="middle" fontFamily={SANS} fontWeight="800" fontSize="17" letterSpacing="-0.8" fill="#252620">
          Pan &amp; Co.
        </text>
        <line x1="34" x2="116" y1="42" y2="42" stroke="#252620" strokeWidth="1.5" strokeDasharray="3 3" />
        {[0, 1, 2, 3].map((r) => (
          <g key={r}>
            <rect x="34" y={54 + r * 15} width={[40, 52, 34, 28][r]} height="6" rx="3" fill="#252620" fillOpacity="0.75" />
            <rect x="96" y={54 + r * 15} width="20" height="6" rx="3" fill="#252620" />
          </g>
        ))}
        <line x1="34" x2="116" y1="118" y2="118" stroke="#252620" strokeWidth="1.5" strokeDasharray="3 3" />
        <text x="34" y="134" fontFamily={SANS} fontWeight="800" fontSize="13" fill="#252620">
          Total
        </text>
        <text x="116" y="134" textAnchor="end" fontFamily={SANS} fontWeight="800" fontSize="13" fill="#4f27e0">
          €15
        </text>
      </Face>
    ),
  },
];

export default function FanStackPreview() {
  return (
    <div className="fsp-root">
      <style>{CSS}</style>

      {FACES.map((f, i) => (
        <div key={f.title} className={`fsp-slot fsp-slot-${i}`} style={{ zIndex: i }}>
          <div className="fsp-card">
            <div className="fsp-head">
              <span className="fsp-title">{f.title}</span>
              <span className="fsp-meta">{f.meta}</span>
            </div>
            <div className="fsp-face">{f.face}</div>
            <div className="fsp-shade" />
          </div>
        </div>
      ))}

      <div className="fsp-toggle">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
          <rect x="2.2" y="5.4" width="8.6" height="8" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" transform="rotate(-8 6.5 9.4)" />
          <rect x="5.2" y="2.6" width="8.6" height="8" rx="1" fill="#f3f1e8" stroke="currentColor" strokeWidth="1.4" transform="rotate(6 9.5 6.6)" />
        </svg>
        <span>Recent files</span>
        <span className="fsp-toggle-count">05</span>
        <svg className="fsp-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      <div className="fsp-pointer" aria-hidden="true">
        <span className="fsp-ping" />
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="M4 2.5 L4 19 L8.4 14.8 L11.2 21.4 L14 20.2 L11.3 13.8 L17.4 13.4Z" fill="#fbfaf4" stroke="#252620" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}
