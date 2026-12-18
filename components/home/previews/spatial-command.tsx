/**
 * CATALOG PREVIEW — Spatial Command Menu.
 *
 * The real command menu (the narrow layout: search row, results, preview pane
 * under the list) running by itself on a flat ground. 6 s loop: the query types
 * "copy" letter by letter, the results filter and re-rank (a keyword match
 * slides in), the highlight steps down the list while the preview pane swaps,
 * Enter pulses the chosen row and the menu closes, then it opens again empty —
 * exactly as the component behaves. CSS only.
 */
type RowId = "a" | "b" | "c" | "d" | "g";

const ROWS: { id: RowId; label: string; desc: string; kbd?: string }[] = [
  { id: "a", label: "New document", desc: "Start a blank document", kbd: "⌘N" },
  { id: "b", label: "Apply copy edits", desc: "Run the style pass" },
  { id: "c", label: "Open Coastline survey", desc: "Jump to your last draft", kbd: "⌘1" },
  { id: "d", label: "Copy share link", desc: "Read-only link" },
  { id: "g", label: "Duplicate document", desc: "Make a private copy", kbd: "⌘D" },
];

export default function SpatialCommandPreview() {
  return (
    <div className="scv-root" aria-hidden="true">
      <style>{CSS}</style>

      <div className="scv-pal">
        {/* search */}
        <div className="scv-search">
          <svg className="scv-mag" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <circle cx="6.8" cy="6.8" r="4.4" />
            <path d="M10.2 10.2 14 14" />
          </svg>
          <span className="scv-q">
            <span className="scv-ph">Type a command or search…</span>
            {["c", "o", "p", "y"].map((ch, i) => (
              <span key={ch} className={`scv-l scv-l${i}`}>
                {ch}
              </span>
            ))}
            <span className="scv-caret" />
          </span>
          <span className="scv-close">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </span>
        </div>

        {/* results */}
        <div className="scv-list">
          <span className="scv-bar" />
          {ROWS.map((r) => (
            <div key={r.id} className={`scv-row scv-row-${r.id}`}>
              <span className="scv-lab">{r.label}</span>
              <span className="scv-desc">{r.desc}</span>
              {r.kbd ? <span className="scv-kbd">{r.kbd}</span> : null}
            </div>
          ))}
        </div>

        {/* preview pane (the narrow layout puts it under the list) */}
        <div className="scv-pane">
          <div className="scv-pv scv-pv-a">
            <PvHead title="New document" kbd="⌘N" />
            <div className="scv-tpl">
              <span className="scv-tpl-tile">
                <b>Fn</b>
              </span>
              <span className="scv-tpl-copy">
                <strong>Field-note template</strong>
                <em>Site · Date · Observer</em>
              </span>
            </div>
          </div>
          <div className="scv-pv scv-pv-b">
            <PvHead title="Apply copy edits" />
            <p className="scv-diff scv-diff-1">+ 4 punctuation fixes</p>
            <p className="scv-diff scv-diff-2">− 1 repeated sentence</p>
            <p className="scv-diff scv-diff-3">± 2 word choices</p>
          </div>
          <div className="scv-pv scv-pv-d">
            <PvHead title="Copy share link" />
            <p className="scv-url">
              <i /> harbour.app/s/coastline-8f2k
            </p>
            <p className="scv-note">Anyone with the link can read · expires in 14 days</p>
          </div>
          <div className="scv-pv scv-pv-g">
            <PvHead title="Duplicate document" kbd="⌘D" />
            <p className="scv-note scv-note-lg">Make a private copy of Coastline survey — appendix.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function PvHead({ title, kbd }: { title: string; kbd?: string }) {
  return (
    <div className="scv-pvh">
      <span>{title}</span>
      {kbd ? <span className="scv-kbd">{kbd}</span> : null}
    </div>
  );
}

/* ---- generated keyframes ------------------------------------------------ */
type Pt = [number, string];
const kf = (name: string, pts: Pt[]) =>
  `@keyframes ${name}{${pts.map(([p, v]) => `${p}%{${v}}`).join("")}}`;

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const slot = (s: number, extra = "") =>
  `transform:translateY(calc(var(--rh) * ${s}))${extra ? " " + extra : ""}`;

// [percent, slot, opacity]
const TL: Record<RowId, [number, number, number][]> = {
  a: [[0, 0, 1], [10.5, 0, 1], [15, 0, 0], [80, 0, 0], [83, 0, 1], [100, 0, 1]],
  b: [[0, 1, 1], [11, 1, 1], [15.5, 0, 1], [19, 0, 1], [24, 1, 1], [100, 1, 1]],
  c: [[0, 2, 1], [11, 2, 1], [15.5, 1, 1], [18, 1, 1], [21, 1, 0], [78, 1, 0], [80, 2, 0], [83, 2, 1], [100, 2, 1]],
  d: [[0, 3, 1], [11, 3, 1], [15.5, 2, 1], [19, 2, 1], [24.5, 0, 1], [76, 0, 1], [80, 3, 1], [100, 3, 1]],
  g: [[0, 3, 0], [20, 3, 0], [25.5, 2, 1], [74, 2, 1], [76, 2, 0], [100, 3, 0]],
};
const rowFrames = (Object.entries(TL) as [RowId, [number, number, number][]][])
  .map(([id, pts]) => {
    const body = pts
      .map(([p, s, o], i) => `${p}%{${slot(s)};opacity:${o}${i < pts.length - 1 ? `;animation-timing-function:${EASE}` : ""}}`)
      .join("");
    return `@keyframes scv-r-${id}{${body}}.scv-row-${id}{animation:scv-r-${id} 6s linear infinite}`;
  })
  .join("\n");

// the highlight: steps down the list, pulses on Enter, returns while the menu is closed
const TINT = "rgba(79,39,224,0.08)";
const TINT_HI = "rgba(79,39,224,0.2)";
const barFrames = kf("scv-bar", [
  [0, `${slot(0, "scale(1)")};background:${TINT};animation-timing-function:${EASE}`],
  [36, `${slot(0, "scale(1)")};animation-timing-function:${EASE}`],
  [40, `${slot(1, "scale(1)")}`],
  [50, `${slot(1, "scale(1)")};animation-timing-function:${EASE}`],
  [54, `${slot(2, "scale(1)")};background:${TINT}`],
  [62, `${slot(2, "scale(1)")};background:${TINT};animation-timing-function:ease-out`],
  [64, `${slot(2, "scale(0.965, 0.88)")};background:${TINT_HI};animation-timing-function:cubic-bezier(.2,1.6,.4,1)`],
  [67.5, `${slot(2, "scale(1.02, 1.04)")};background:${TINT_HI};animation-timing-function:ease-out`],
  [71, `${slot(2, "scale(1)")};background:${TINT}`],
  [76, `${slot(2, "scale(1)")};background:${TINT};animation-timing-function:${EASE}`],
  [80, `${slot(0, "scale(1)")};background:${TINT}`],
  [100, `${slot(0, "scale(1)")};background:${TINT}`],
]);

// typed letters; all gone while the menu is closed
const typedAt = [4, 11, 18, 25];
const letterFrames = typedAt
  .map(
    (t, i) =>
      kf(`scv-l${i}`, [
        [0, "opacity:0;max-width:0;transform:translateY(1cqw)"],
        [t - 0.01, "opacity:0;max-width:0;transform:translateY(1cqw);animation-timing-function:cubic-bezier(.2,1.4,.4,1)"],
        [t + 1.2, "opacity:1;max-width:2em;transform:none"],
        [74, "opacity:1;max-width:2em;transform:none"],
        [76, "opacity:0;max-width:0;transform:none"],
        [100, "opacity:0;max-width:0;transform:translateY(1cqw)"],
      ]) + `.scv-l${i}{animation:scv-l${i} 6s linear infinite}`,
  )
  .join("\n");

// preview panes: visible windows, cross-faded
const pane = (cls: string, wins: [number, number][]) => {
  const HID = "opacity:0;transform:translateY(1.4cqw)";
  const SHOW = "opacity:1;transform:none";
  const f = 1.6;
  const pts: Pt[] = [];
  const first = wins[0][0] === 0;
  pts.push([0, first ? SHOW : HID]);
  wins.forEach(([a, b]) => {
    if (a > 0) {
      pts.push([a - f, HID]);
      pts.push([a, SHOW]);
    }
    if (b < 100) {
      pts.push([b, SHOW]);
      pts.push([b + f, HID]);
    }
  });
  pts.push([100, wins[wins.length - 1][1] === 100 ? SHOW : HID]);
  pts.sort((x, y) => x[0] - y[0]);
  return kf(`scv-p-${cls}`, pts) + `.scv-pv-${cls}{animation:scv-p-${cls} 6s ease-out infinite}`;
};
const paneFrames = [
  pane("a", [[0, 11], [80, 100]]),
  pane("b", [[15, 20.5], [41.5, 51]]),
  pane("d", [[23, 38]]),
  pane("g", [[54, 76]]),
].join("\n");

const CSS = `
.scv-root {
  --rh: 10.2cqw;
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: #dcd4f1;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.scv-root *, .scv-root *::before, .scv-root *::after { box-sizing: border-box; }

/* the panel — the menu opens, runs, closes and opens again */
.scv-pal {
  width: 92cqw;
  background: #fff;
  border: 1px solid rgba(20, 20, 24, 0.1);
  border-radius: 4.1cqw;
  box-shadow: 0 24px 64px -24px rgba(20, 20, 24, 0.35), 0 4px 14px -6px rgba(20, 20, 24, 0.18);
  overflow: hidden;
  animation: scv-pal 6s linear infinite;
}
@keyframes scv-pal {
  0%, 71% { opacity: 1; transform: none; animation-timing-function: ease-in; }
  75% { opacity: 0; transform: translateY(1.2cqw) scale(0.985); }
  82% { opacity: 0; transform: translateY(1.2cqw) scale(0.985); animation-timing-function: ${EASE}; }
  87%, 100% { opacity: 1; transform: none; }
}

.scv-search {
  display: flex;
  align-items: center;
  gap: 3cqw;
  height: 13.2cqw;
  padding: 0 3.5cqw;
  border-bottom: 1px solid rgba(20, 20, 24, 0.06);
  border-radius: 4.1cqw 4.1cqw 0 0;
  box-shadow: inset 0 0 0 2px #4f27e0;
}
.scv-mag { flex: none; width: 5cqw; height: 5cqw; color: #606068; }
.scv-q {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  font-size: max(12px, 4.5cqw);
  letter-spacing: -0.005em;
}
.scv-ph { position: absolute; left: 0; color: #606068; white-space: nowrap; animation: scv-ph 6s linear infinite; }
@keyframes scv-ph { 0%, 3.5% { opacity: 1; } 5%, 76% { opacity: 0; } 79%, 100% { opacity: 1; } }
.scv-l { display: inline-block; max-width: 0; overflow: hidden; white-space: pre; opacity: 0; }
.scv-caret {
  display: inline-block;
  width: 0.5cqw;
  height: 5.4cqw;
  margin-left: 0.3cqw;
  background: #4f27e0;
  animation: scv-blink 1s steps(1, end) infinite;
}
@keyframes scv-blink { 0%, 55% { opacity: 1; } 56%, 100% { opacity: 0; } }
.scv-ph + .scv-l { }
.scv-close {
  flex: none;
  display: grid;
  place-items: center;
  width: 8.2cqw;
  height: 8.2cqw;
  border-radius: 2.4cqw;
  color: #5f5f68;
}
.scv-close svg { width: 4.4cqw; height: 4.4cqw; }

/* results */
.scv-list { position: relative; height: calc(var(--rh) * 4 + 2.4cqw); }
.scv-bar {
  position: absolute;
  left: 1.8cqw;
  right: 1.8cqw;
  top: 1.2cqw;
  height: var(--rh);
  border-radius: 2.7cqw;
  background: ${TINT};
  box-shadow: inset 0.6cqw 0 0 #4f27e0;
  animation: scv-bar 6s linear infinite;
}
.scv-row {
  position: absolute;
  left: 1.8cqw;
  right: 1.8cqw;
  top: 1.2cqw;
  height: var(--rh);
  display: flex;
  align-items: center;
  gap: 2.4cqw;
  padding: 0 2.4cqw;
  white-space: nowrap;
}
.scv-lab { flex: none; font-size: max(11px, 4.1cqw); font-weight: 500; letter-spacing: -0.005em; }
.scv-desc {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: max(9px, 3.4cqw);
  color: #5f5f68;
}
.scv-kbd {
  flex: none;
  padding: 0.6cqw 1.8cqw;
  border: 1px solid rgba(20, 20, 24, 0.06);
  border-radius: 1.5cqw;
  background: #f7f7f6;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 3.1cqw);
  color: #5f5f68;
}

/* preview pane */
.scv-pane { position: relative; height: 33cqw; border-top: 1px solid rgba(20, 20, 24, 0.06); }
.scv-pv { position: absolute; inset: 0; padding: 3cqw 4cqw; opacity: 0; }
.scv-pv-a { opacity: 1; }
.scv-pvh {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2cqw;
  padding-bottom: 2.2cqw;
  border-bottom: 1px solid rgba(20, 20, 24, 0.06);
  font-size: max(10px, 3.5cqw);
  font-weight: 600;
  letter-spacing: 0.01em;
}
.scv-tpl { display: flex; align-items: center; gap: 3cqw; margin-top: 2.6cqw; }
.scv-tpl-tile {
  flex: none;
  display: grid;
  place-items: center;
  width: 11cqw;
  height: 11cqw;
  border-radius: 2cqw;
  background: rgba(79, 39, 224, 0.13);
  color: #32119c;
  font-size: max(11px, 4cqw);
}
.scv-tpl-tile b { font-weight: 800; letter-spacing: -0.04em; }
.scv-tpl-copy { display: grid; gap: 0.8cqw; min-width: 0; }
.scv-tpl-copy strong { font-size: max(10px, 3.6cqw); font-weight: 600; }
.scv-tpl-copy em {
  font-style: normal;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 3cqw);
  letter-spacing: 0.04em;
  color: #606068;
  text-transform: uppercase;
}
.scv-diff {
  margin: 0.8cqw 0 0;
  padding: 0.6cqw 2cqw;
  border-radius: 1.2cqw;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 3cqw);
  line-height: 1.4;
  white-space: nowrap;
}
.scv-pv-b .scv-pvh + .scv-diff { margin-top: 2.2cqw; }
.scv-diff-1 { background: #e9f4ee; color: #1f5b3c; }
.scv-diff-2 { background: #fbecec; color: #8a2f2f; }
.scv-diff-3 { background: #eef0f7; color: #3d4667; }
.scv-url {
  display: flex;
  align-items: center;
  gap: 1.8cqw;
  margin: 2.8cqw 0 0;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 3.2cqw);
  color: #5f5f68;
  white-space: nowrap;
}
.scv-url i { flex: none; width: 1.8cqw; height: 1.8cqw; border-radius: 50%; background: #2f7d52; }
.scv-note { margin: 2cqw 0 0; font-size: max(9px, 3.2cqw); line-height: 1.4; color: #606068; }
.scv-note-lg { margin-top: 2.8cqw; font-size: max(10px, 3.7cqw); line-height: 1.5; }

${barFrames}
${rowFrames}
${letterFrames}
${paneFrames}

/* pause off screen; honour reduced motion */
.scv-root, .scv-root * { animation-play-state: paused; }
[data-inview] .scv-root, [data-inview] .scv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) {
  .scv-root *, .scv-root { animation: none !important; }
  .scv-row-g { opacity: 0; }
  .scv-ph { opacity: 1; }
  .scv-caret { opacity: 1; }
  .scv-row-a { transform: translateY(calc(var(--rh) * 0)); }
  .scv-row-b { transform: translateY(calc(var(--rh) * 1)); }
  .scv-row-c { transform: translateY(calc(var(--rh) * 2)); }
  .scv-row-d { transform: translateY(calc(var(--rh) * 3)); }
}
`;
