import type { ReactNode } from "react";

/**
 * CATALOG PREVIEW — Magnetic Dock.
 * The dock itself, alone on a flat ground. A pointer sweeps along it and
 * back; every tile has its own keyframed scale and slide, sampled from the
 * same cosine falloff the real component uses, so neighbours push apart and
 * the row stays centred, and the label chip follows the peak. Pure CSS: no
 * timers, no listeners.
 */

/* Design units are px at a 340px card; everything is emitted in em. */
const S = 31;
const G = 5;
const PAD_X = 9;
const PAD_Y = 8;
const DOT = 8;
const MAG = 1.8;
const RANGE = 74;
const STEPS = 32;
const DURATION = 5;

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

type App = {
  label: string;
  tint: string;
  glyph: ReactNode;
};

const APPS: App[] = [
  {
    label: "Notes",
    tint: "#f9e98a",
    glyph: (
      <>
        <path d="M6 3.5h9.5L19 7v13.5H6z" />
        <path d="M15 3.5V7.5h4M9 12h7M9 15.5h7M9 8.5h3" />
      </>
    ),
  },
  {
    label: "Sketch",
    tint: "#f1c7b9",
    glyph: (
      <>
        <path d="M4 20l1.2-4.4L16.4 4.4a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.4 18.8z" />
        <path d="M14.4 6.4l3.2 3.2M5.2 15.6l3.2 3.2" />
      </>
    ),
  },
  {
    label: "Mail",
    tint: "#cad9e8",
    glyph: (
      <>
        <rect x="3.5" y="5.5" width="17" height="13" rx="2.2" />
        <path d="M4.5 7.5l7.5 6 7.5-6" />
      </>
    ),
  },
  {
    label: "Calendar",
    tint: "#dcd4f1",
    glyph: (
      <>
        <rect x="3.5" y="5" width="17" height="15" rx="2.2" />
        <path d="M3.5 10h17M8 3.5v3M16 3.5v3M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" />
      </>
    ),
  },
  {
    label: "Tracks",
    tint: "#e5e94b",
    glyph: <path d="M5 10v4M9 6.5v11M13 9v6M17 4.5v15M20.5 11v2" />,
  },
  {
    label: "Atlas",
    tint: "#d3e8df",
    glyph: (
      <>
        <path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" />
        <path d="M9 4.5v13M15 6.5v13" />
      </>
    ),
  },
  {
    label: "Tune",
    tint: "#f9c8b6",
    glyph: (
      <>
        <path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h3M11 12h9" />
        <circle cx="15" cy="7" r="2" />
        <circle cx="9" cy="17" r="2" />
        <circle cx="9" cy="12" r="2" />
      </>
    ),
  },
];

const N = APPS.length;
const W = N * S + (N - 1) * G;
const H = S + PAD_Y * 2 + DOT;
const ACTIVE = 3;
const em = (px: number) => `${+(px / 10).toFixed(3)}em`;
const pct = (i: number) => `${+((i / STEPS) * 100).toFixed(3)}%`;

/** The pointer: eased sweep from just off the left edge to just off the right and back. */
function pointerAt(step: number) {
  const p = step / STEPS;
  const q = p < 0.5 ? p * 2 : (1 - p) * 2;
  const eased = 0.5 - 0.5 * Math.cos(Math.PI * q);
  return -0.08 * W + eased * 1.16 * W;
}

function buildKeyframes() {
  const scales: number[][] = [];
  const xs: number[][] = [];
  const totals: number[] = [];
  const starts: number[] = [];
  const peaks: number[] = [];
  const pointer: number[] = [];

  for (let step = 0; step <= STEPS; step += 1) {
    const u = pointerAt(step);
    const row: number[] = [];
    let best = 0;
    for (let i = 0; i < N; i += 1) {
      const centre = i * (S + G) + S / 2;
      const d = Math.abs(centre - u);
      const f = d >= RANGE ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * d) / RANGE);
      row.push(1 + (MAG - 1) * f);
      if (row[i] > row[best]) best = i;
    }
    let total = (N - 1) * G;
    for (const s of row) total += S * s;
    const start = (W - total) / 2;
    const left: number[] = [];
    let x = start;
    for (let i = 0; i < N; i += 1) {
      left.push(x);
      x += S * row[i] + G;
    }
    scales.push(row);
    xs.push(left);
    totals.push(total);
    starts.push(start);
    peaks.push(best);
    const pitch = S + G;
    const k = Math.min(N - 1, Math.max(0, Math.floor(u / pitch)));
    const frac = u - k * pitch;
    pointer.push(
      frac <= S ? left[k] + frac * row[k] : left[k] + S * row[k] + (frac - S),
    );
  }

  const out: string[] = [];
  const frames = (name: string, body: (step: number) => string) => {
    let css = `@keyframes ${name}{`;
    for (let step = 0; step <= STEPS; step += 1) css += `${pct(step)}{${body(step)}}`;
    out.push(`${css}}`);
  };

  /* Opacity holds each value, then switches quickly, so two labels never ghost. */
  const holdFrames = (name: string, on: (step: number) => number) => {
    let css = `@keyframes ${name}{`;
    for (let step = 0; step <= STEPS; step += 1) {
      css += `${pct(step)}{opacity:${on(step)}}`;
      if (step < STEPS && on(step + 1) !== on(step)) {
        css += `${+(((step + 1) / STEPS) * 100 - 1.4).toFixed(3)}%{opacity:${on(step)}}`;
      }
    }
    out.push(`${css}}`);
  };

  for (let i = 0; i < N; i += 1) {
    const baseLeft = i * (S + G);
    frames(`mdpv-t${i}`, (s) => `transform:translateX(${em(xs[s][i] - baseLeft)}) scale(${scales[s][i].toFixed(4)})`);
    frames(`mdpv-c${i}`, (s) => `transform:translate(-50%,0) scale(${(1 / scales[s][i]).toFixed(4)})`);
    holdFrames(`mdpv-o${i}`, (s) => (peaks[s] === i ? 1 : 0));
  }
  frames(
    "mdpv-pill",
    (s) => `left:${em(starts[s] - PAD_X)};width:${em(totals[s] + PAD_X * 2)}`,
  );
  frames(
    "mdpv-dot",
    (s) => `transform:translateX(${em(xs[s][ACTIVE] + (S * scales[s][ACTIVE]) / 2 - 2 - (ACTIVE * (S + G)))})`,
  );
  frames("mdpv-ptr", (s) => `transform:translateX(${em(pointer[s])})`);

  let rules = "";
  for (let i = 0; i < N; i += 1) {
    rules += `.mdpv-slot-${i}{animation:mdpv-t${i} ${DURATION}s linear infinite}`;
    rules += `.mdpv-slot-${i} .mdpv-chip{animation:mdpv-c${i} ${DURATION}s linear infinite,mdpv-o${i} ${DURATION}s linear infinite}`;
  }
  return out.join("") + rules;
}

const KEYFRAMES = buildKeyframes();

const STYLE = `
.mdpv-root{position:relative;width:100%;height:100%;overflow:hidden;background:#cad9e8;container-type:inline-size;color:#252620}
.mdpv-stage{position:absolute;inset:0;font-size:calc(100cqw / 34)}
.mdpv-dock{position:absolute;bottom:14.6em;left:50%;width:${em(W)};height:${em(H)};margin-left:${em(-W / 2)}}
.mdpv-pill{position:absolute;top:0;bottom:0;left:${em(-PAD_X)};width:${em(W + PAD_X * 2)};border:1px solid #252620;border-radius:${em(15)};background:#f3f1e8;box-shadow:.4em .4em 0 #252620;animation:mdpv-pill ${DURATION}s linear infinite}
.mdpv-slot{position:absolute;bottom:${em(PAD_Y + DOT)};width:${em(S)};height:${em(S)};transform-origin:0 100%}
.mdpv-tile{position:absolute;inset:0;display:grid;place-items:center;box-sizing:border-box;border:1px solid #252620;border-radius:28%}
.mdpv-tile svg{width:56%;height:56%;display:block}
.mdpv-chip{position:absolute;left:50%;bottom:calc(100% + .9em);padding:.35em .65em .3em;border:1px solid #252620;border-radius:.5em;background:#252620;color:#f3f1e8;box-shadow:.2em .2em 0 #e5e94b;white-space:nowrap;transform-origin:50% 100%;opacity:0;font-family:var(--font-lab-mono,ui-monospace,monospace);font-weight:600;font-size:max(9px,1.05em);letter-spacing:.02em;line-height:1.2}
.mdpv-dotwrap{position:absolute;left:0;bottom:${em(PAD_Y - 2)};width:${em(4)};height:${em(4)};animation:mdpv-dot ${DURATION}s linear infinite}
.mdpv-dotwrap::after{content:"";position:absolute;inset:0;border-radius:50%;background:#252620}
.mdpv-ptr{position:absolute;left:0;bottom:${em(PAD_Y + DOT + 9)};width:1.6em;height:1.6em;margin-left:-.2em;z-index:5;animation:mdpv-ptr ${DURATION}s linear infinite;pointer-events:none}
.mdpv-ptr svg{width:100%;height:100%;display:block;filter:drop-shadow(.1em .1em 0 rgba(37,38,32,.35))}
${KEYFRAMES}
.mdpv-root, .mdpv-root * { animation-play-state: paused; }
[data-inview] .mdpv-root, [data-inview] .mdpv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .mdpv-root *, .mdpv-root { animation: none !important; } }
`;

function Row() {
  return (
    <>
      <span className="mdpv-pill" />
      {APPS.map((app, i) => (
        <span
          key={app.label}
          className={`mdpv-slot mdpv-slot-${i}`}
          style={{ left: em(i * (S + G)) }}
        >
          <span className="mdpv-tile" style={{ background: app.tint }}>
            <svg viewBox="0 0 24 24" {...stroke}>
              {app.glyph}
            </svg>
          </span>
          <span className="mdpv-chip">{app.label}</span>
        </span>
      ))}
    </>
  );
}

export default function MagneticDockPreview() {
  return (
    <div className="mdpv-root" aria-hidden="true">
      <style>{STYLE}</style>
      <div className="mdpv-stage">
        <div className="mdpv-dock">
          <Row />
          <span className="mdpv-dotwrap" style={{ left: em(ACTIVE * (S + G)) }} />
          <span className="mdpv-ptr">
            <svg viewBox="0 0 16 16">
              <path d="M2 1.5l11 5.4-4.6 1.4L6.6 13z" fill="#252620" stroke="#f3f1e8" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      </div>
    </div>
  );
}
