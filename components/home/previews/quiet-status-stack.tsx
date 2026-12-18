/**
 * CATALOG PREVIEW — Quiet Status Stack.
 * The real job stack on a flat pale-blue ground: a failed job is retried by a
 * pointer, bars fill, finished rows settle with a check and slide away while
 * the rest close ranks, then a fresh batch arrives. CSS only, 6 s, seamless.
 */

type Stop = [number, string];
type Range = [number, number];

const INK = "#252620";
const OK = "#1d6b4c";
const BAD = "#a12f2a";
const WARN = "#9a4b1c";

const K = (name: string, stops: Stop[]) =>
  `@keyframes ${name}{${[...stops].sort((a, b) => a[0] - b[0]).map(([p, s]) => `${p}%{${s}}`).join("")}}`;

/** Opacity 1 inside the ranges (1% crossfade), 0 elsewhere. */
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

/** Two-state keyframes: A inside the ranges, I elsewhere. */
function toggle(name: string, ranges: Range[], A: string, I: string) {
  const m = new Map<number, string>();
  if (!ranges.some(([a]) => a === 0)) m.set(0, I);
  if (!ranges.some(([, b]) => b === 100)) m.set(100, I);
  for (const [a, b] of ranges) {
    if (a > 0) m.set(Math.max(0, a - 0.8), I);
    m.set(a, A);
    m.set(b, A);
    if (b < 100) m.set(Math.min(100, b + 0.8), I);
  }
  return K(name, [...m].map(([p, s]) => [p, s] as Stop));
}

// ── geometry (cqw) ───────────────────────────────────────────────────────────
const TOP = 17.5;
const STEP = 24.2;
const y = (slot: number) => `${(TOP + slot * STEP).toFixed(1)}cqw`;
const SPRING = "cubic-bezier(.3,1.35,.5,1)";
const SOFT = "cubic-bezier(.6,0,.2,1)";

type Card = {
  id: string;
  title: string;
  /** [pct, slot] keyframes for the vertical slot while present */
  slots: [number, number][];
  leave: Range;
  back: Range;
  backSlot: number;
  startSlot: number;
  details: [string, Range[], boolean?][];
  icon: { spin?: Range[]; ok?: Range[]; bad?: Range[]; wait?: Range[] };
  bar?: Stop[];
  barVis?: Range[];
  actions: { retry?: Range[]; open?: Range[]; x?: Range[] };
  failTone?: Range[];
  press?: number;
};

const CARDS: Card[] = [
  {
    id: "a",
    title: "archive-notes.txt",
    startSlot: 0,
    slots: [],
    leave: [62, 68],
    back: [84, 90],
    backSlot: 0,
    details: [
      ["Checksum did not match", [[0, 13]], true],
      ["Retrying with a fresh connection", [[14, 51]]],
      ["Ready to download", [[52, 100]]],
    ],
    icon: { bad: [[0, 13]], spin: [[14, 51]], ok: [[52, 100]] },
    bar: [[0, "0"], [13.9, "0"], [14, ".12"], [50, "1"], [100, "1"]],
    barVis: [[14, 51]],
    actions: { retry: [[0, 13]], open: [[52, 100]], x: [[0, 13], [52, 100]] },
    failTone: [[0, 13]],
    press: 12.5,
  },
  {
    id: "b",
    title: "brand-guidelines.pdf",
    startSlot: 1,
    slots: [],
    leave: [40, 46],
    back: [87, 93],
    backSlot: 1,
    details: [
      ["Compressing 42 pages", [[0, 30]]],
      ["Ready to download", [[31, 100]]],
    ],
    icon: { spin: [[0, 30]], ok: [[31, 100]] },
    bar: [[0, ".38"], [30, "1"], [100, "1"]],
    barVis: [[0, 30]],
    actions: { open: [[31, 100]], x: [[31, 100]] },
  },
  {
    id: "c",
    title: "hero-shoot.zip",
    startSlot: 2,
    slots: [[0, 2], [44, 2], [50, 1], [64, 1], [70, 0], [100, 0]],
    leave: [78, 84],
    back: [90, 96],
    backSlot: 2,
    details: [
      ["Waiting for upload", [[0, 34]]],
      ["Uploading · 84 MB", [[35, 66]]],
      ["Ready to download", [[67, 100]]],
    ],
    icon: { wait: [[0, 34]], spin: [[35, 66]], ok: [[67, 100]] },
    bar: [[0, "0"], [34.9, "0"], [35, ".08"], [66, "1"], [100, "1"]],
    barVis: [[35, 66]],
    actions: { x: [[0, 34], [67, 100]], open: [[67, 100]] },
  },
];

/** Keep each state until the card has left, and bring the opening state back for the re-entry. */
function norm(c: Card): Card {
  const [, l1] = c.leave;
  const [b0] = c.back;
  const fix = (r?: Range[]) =>
    r && [
      ...r.map(([a, b]) => [a, b >= 100 ? l1 : b] as Range),
      ...(r.some(([a]) => a === 0) ? ([[b0 - 0.5, 100]] as Range[]) : []),
    ];
  return {
    ...c,
    details: c.details.map(([t, r, bad]) => [t, fix(r)!, bad] as [string, Range[], boolean?]),
    icon: { spin: fix(c.icon.spin), ok: fix(c.icon.ok), bad: fix(c.icon.bad), wait: fix(c.icon.wait) },
    barVis: fix(c.barVis),
    bar: c.bar && [
      ...c.bar.filter(([p]) => p < 100),
      [l1, "1"],
      [l1 + 0.5, c.bar[0][1]],
      [100, c.bar[0][1]],
    ],
    actions: { retry: fix(c.actions.retry), open: fix(c.actions.open), x: fix(c.actions.x) },
    failTone: fix(c.failTone),
  };
}

function cardCss(raw: Card) {
  const c = norm(raw);
  const [l0, l1] = c.leave;
  const [b0, b1] = c.back;
  const id = c.id;
  const hiddenOut = `opacity:0;transform:translate(6cqw,0)`;
  const reentry = `opacity:0;transform:translate(0,3cqw)`;
  const shown = `opacity:1;transform:translate(0,0)`;

  const slotStops: Stop[] = c.slots.length
    ? c.slots.map(([p, s]) => [p, `top:${y(s)}`])
    : [[0, `top:${y(c.startSlot)}`], [100, `top:${y(c.startSlot)}`]];
  // after leaving, jump to the re-entry slot while invisible
  const topK: Stop[] = [
    ...slotStops.filter(([p]) => p < l1),
    [l1, `top:${y(c.slots.length ? 0 : c.startSlot)};animation-timing-function:step-end`],
    [b0 - 0.2, `top:${y(c.backSlot)}`],
    [100, `top:${y(c.backSlot)}`],
  ];
  // ease each slot change with a springy settle
  const topKeys = topK.map(([p, s]) => [p, s.includes("timing") ? s : `${s};animation-timing-function:${SPRING}`] as Stop);

  const lifeK = K(`qss-l-${id}`, [
    [0, shown],
    [l0, `${shown};animation-timing-function:${SOFT}`],
    [l1, hiddenOut],
    [b0 - 0.1, hiddenOut],
    [b0, `${reentry};animation-timing-function:${SPRING}`],
    [b1, shown],
    [100, shown],
  ]);

  const out = [K(`qss-y-${id}`, topKeys), lifeK];

  // icon layers
  const iconTints: [Range[] | undefined, string][] = [
    [c.icon.bad, `background:rgba(161,47,42,.12);color:${BAD}`],
    [c.icon.spin, `background:rgba(154,75,28,.12);color:${WARN}`],
    [c.icon.ok, `background:rgba(29,107,76,.12);color:${OK}`],
    [c.icon.wait, `background:#efede4;color:#6b6a60`],
  ];
  const tintStops: Stop[] = [];
  for (const [r, css] of iconTints) if (r) for (const [a, b] of r) tintStops.push([a, css], [b, css]);
  out.push(K(`qss-ic-${id}`, tintStops.length ? tintStops : [[0, ""]]));
  (["bad", "spin", "ok", "wait"] as const).forEach((k) => {
    const r = c.icon[k];
    if (r) out.push(vis(`qss-i${k}-${id}`, r));
  });

  // detail layers
  c.details.forEach(([, r], i) => out.push(vis(`qss-d${i}-${id}`, r)));

  // progress
  if (c.bar && c.barVis) {
    out.push(
      K(`qss-p-${id}`, c.bar.map(([p, v]) => [p, `transform:scaleX(${v})`] as Stop)),
      vis(`qss-pv-${id}`, c.barVis),
    );
  }

  // actions
  if (c.actions.retry) out.push(vis(`qss-ar-${id}`, c.actions.retry));
  if (c.actions.open) out.push(vis(`qss-ao-${id}`, c.actions.open));
  if (c.actions.x) out.push(vis(`qss-ax-${id}`, c.actions.x));
  if (c.failTone)
    out.push(
      toggle(
        `qss-ft-${id}`,
        c.failTone,
        `border-color:${BAD};background:#fbeeea`,
        `border-color:${INK};background:#fffefa`,
      ),
    );
  if (c.press) {
    const p = c.press;
    out.push(
      K(`qss-pr-${id}`, [
        [0, `transform:scale(1);background:#fffefa`],
        [p - 0.6, `transform:scale(1);background:#fffefa`],
        [p, `transform:scale(.92);background:#e5e94b`],
        [p + 1.6, `transform:scale(1);background:#e5e94b`],
        [b0 - 0.3, `transform:scale(1);background:#e5e94b`],
        [b0 - 0.2, `transform:scale(1);background:#fffefa`],
        [100, `transform:scale(1);background:#fffefa`],
      ]),
      K(`qss-cur-${id}`, [
        [0, `left:84cqw;top:20cqw;opacity:0;transform:scale(1)`],
        [5, `opacity:1`],
        [p - 1.2, `left:69cqw;top:8.4cqw;opacity:1;transform:scale(1)`],
        [p, `left:69cqw;top:8.4cqw;transform:scale(.8)`],
        [p + 1.6, `left:69cqw;top:8.4cqw;transform:scale(1)`],
        [p + 5, `left:79cqw;top:15cqw;opacity:0`],
        [100, `left:84cqw;top:20cqw;opacity:0;transform:scale(1)`],
      ]),
    );
  }

  const A = (n: string) => `${n} 6s linear infinite`;
  const rules: string[] = [
    `.qss-c-${id}{top:${y(c.startSlot)};animation:${A(`qss-y-${id}`)}}`,
    `.qss-c-${id} .qss-life{animation:${A(`qss-l-${id}`)}}`,
    `.qss-c-${id} .qss-ico{animation:${A(`qss-ic-${id}`)}}`,
  ];
  (["bad", "spin", "ok", "wait"] as const).forEach((k) => {
    if (c.icon[k]) rules.push(`.qss-c-${id} .qss-i-${k}{animation:${A(`qss-i${k}-${id}`)}}`);
  });
  c.details.forEach((_, i) => rules.push(`.qss-c-${id} .qss-d${i}{animation:${A(`qss-d${i}-${id}`)}}`));
  if (c.bar && c.barVis) {
    rules.push(`.qss-c-${id} .qss-fill{animation:${A(`qss-p-${id}`)}}`);
    rules.push(`.qss-c-${id} .qss-track{animation:${A(`qss-pv-${id}`)}}`);
  }
  if (c.actions.retry) rules.push(`.qss-c-${id} .qss-retry{animation:${A(`qss-ar-${id}`)}${c.press ? `,${A(`qss-pr-${id}`)}` : ""}}`);
  if (c.actions.open) rules.push(`.qss-c-${id} .qss-open{animation:${A(`qss-ao-${id}`)}}`);
  if (c.actions.x) rules.push(`.qss-c-${id} .qss-x{animation:${A(`qss-ax-${id}`)}}`);
  if (c.failTone) rules.push(`.qss-c-${id} .qss-card{animation:${A(`qss-ft-${id}`)}}`);
  if (c.press) rules.push(`.qss-c-${id} .qss-cursor{animation:${A(`qss-cur-${id}`)}}`);
  return out.join("\n") + "\n" + rules.join("\n");
}

const CSS = `
.qss-root{position:relative;width:100%;height:100%;container-type:size;overflow:hidden;background:#cad9e8;color:${INK};font-family:var(--font-lab-sans),system-ui,sans-serif}
.qss-root *{box-sizing:border-box}
.qss-cap{position:absolute;left:6cqw;right:6cqw;top:4.6cqw;display:flex;justify-content:space-between;padding-bottom:2.2cqw;border-bottom:1px solid ${INK};font:600 max(9px,2.5cqw)/1 var(--font-lab-mono),monospace;letter-spacing:.1em;text-transform:uppercase}
.qss-cap span:last-child{opacity:.55}
.qss-c{position:absolute;left:6cqw;width:88cqw;height:21.6cqw}
.qss-life{position:absolute;inset:0}
.qss-card{position:absolute;inset:0;display:flex;align-items:flex-start;gap:3.2cqw;padding:3.5cqw 3.6cqw 0 3.6cqw;border:1px solid ${INK};border-radius:3.2cqw;background:#fffefa;box-shadow:.8cqw .8cqw 0 ${INK}}
.qss-ico{position:relative;flex:none;width:7cqw;height:7cqw;margin-top:.3cqw;border-radius:50%;background:#efede4;color:#6b6a60}
.qss-ico svg{position:absolute;inset:1.1cqw;width:4.8cqw;height:4.8cqw}
.qss-ico svg:not(:first-child){opacity:0}
.qss-spinwrap{animation:qss-rot 1.1s linear infinite;transform-origin:50% 50%}
@keyframes qss-rot{to{transform:rotate(360deg)}}
.qss-copy{flex:1;min-width:0}
.qss-title{display:block;font-weight:650;font-size:max(9.5px,3.7cqw);letter-spacing:-.012em;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qss-detail{position:relative;display:block;height:4.8cqw;margin-top:.6cqw}
.qss-detail span{position:absolute;left:0;top:0;font-size:max(9.5px,3.35cqw);line-height:1.42;color:#5d5c53;white-space:nowrap;opacity:0}
.qss-detail span.qss-d0{opacity:1}
.qss-detail span.bad{color:${BAD}}
.qss-track{position:absolute;left:3.6cqw;right:3.6cqw;bottom:3.4cqw;height:1.5cqw;border:1px solid ${INK};border-radius:99px;overflow:hidden;background:#efede4;opacity:0}
.qss-fill{display:block;width:100%;height:100%;background:#e5e94b;transform-origin:left;transform:scaleX(0);border-right:1px solid ${INK}}
.qss-acts{position:relative;flex:none;width:21cqw;height:7.4cqw;margin-top:-.4cqw}
.qss-acts>*{position:absolute;top:0;display:grid;place-items:center;opacity:0}
.qss-btn{right:7.6cqw;height:7.4cqw;padding:0 2.6cqw;border:1px solid ${INK};border-radius:1.8cqw;background:#fffefa;font-weight:650;font-size:max(9px,3.1cqw);letter-spacing:-.005em;white-space:nowrap}
.qss-x{right:0;width:7cqw;height:7.4cqw;color:#5d5c53}
.qss-x svg{width:3.4cqw;height:3.4cqw}
.qss-cursor{position:absolute;z-index:9;left:84cqw;top:20cqw;width:5.4cqw;height:auto;opacity:0;pointer-events:none;filter:drop-shadow(.4cqw .5cqw 0 rgba(37,38,32,.3))}
${CARDS.map(cardCss).join("\n")}
.qss-root, .qss-root * { animation-play-state: paused; }
[data-inview] .qss-root, [data-inview] .qss-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .qss-root *, .qss-root { animation: none !important; } }
`;

const Svg = {
  spin: (
    <svg className="qss-i-spin" viewBox="0 0 16 16" aria-hidden="true">
      <g className="qss-spinwrap">
        <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.6" opacity=".25" />
        <path d="M8 2.4a5.6 5.6 0 0 1 5.6 5.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  ),
  ok: (
    <svg className="qss-i-ok" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.2 8.4 6.5 11.7 12.8 4.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  bad: (
    <svg className="qss-i-bad" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 3.6v5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="8" cy="11.6" r="1.1" fill="currentColor" />
    </svg>
  ),
  wait: (
    <svg className="qss-i-wait" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 5v3.2l2 1.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
};

const CURSOR = (
  <svg className="qss-cursor" viewBox="0 0 20 24" aria-hidden="true">
    <path d="M3 2 3 18.5 7.4 14.6 10.2 21 13 19.8 10.3 13.5 16 13.2Z" fill={INK} stroke="#f3f1e8" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

export default function QuietStatusStackPreview() {
  return (
    <div className="qss-root">
      <style>{CSS}</style>
      <div className="qss-cap">
        <span>Quiet status stack</span>
        <span>Processing desk</span>
      </div>

      {CARDS.map((c) => (
        <div key={c.id} className={`qss-c qss-c-${c.id}`}>
          <div className="qss-life">
            <div className="qss-card">
              <span className="qss-ico">
                {c.icon.bad && Svg.bad}
                {c.icon.wait && Svg.wait}
                {c.icon.spin && Svg.spin}
                {c.icon.ok && Svg.ok}
              </span>
              <div className="qss-copy">
                <span className="qss-title">{c.title}</span>
                <span className="qss-detail">
                  {c.details.map(([text, , bad], i) => (
                    <span key={text} className={`qss-d${i}${bad ? " bad" : ""}`}>
                      {text}
                    </span>
                  ))}
                </span>
              </div>
              <div className="qss-acts" aria-hidden="true">
                {c.actions.retry && <span className="qss-btn qss-retry">Retry</span>}
                {c.actions.open && <span className="qss-btn qss-open">Open</span>}
                {c.actions.x && (
                  <span className="qss-x">
                    <svg viewBox="0 0 12 12">
                      <path d="M2.5 2.5l7 7m0-7l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </span>
                )}
              </div>
              {c.bar && <span className="qss-track"><span className="qss-fill" /></span>}
            </div>
            {c.press && CURSOR}
          </div>
        </div>
      ))}
    </div>
  );
}
