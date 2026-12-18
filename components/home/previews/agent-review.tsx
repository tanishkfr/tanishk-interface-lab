/**
 * CATALOG PREVIEW — Agent Review Surface.
 *
 * The real surface, deciding itself: a proposed schema rename with its
 * diff, a pointer that glides to "Accept change" and presses it, and the
 * surface settles into its accepted state (status chip, action bar) —
 * then recovers to pending for the next loop. CSS only, 6 s, seamless.
 */

type Kind = "ctx" | "add" | "rm";

const HUNKS: { kind: Kind; n: number; text: string }[] = [
  { kind: "ctx", n: 12, text: "CREATE TABLE orders (" },
  { kind: "rm", n: 14, text: "  total_cents integer NOT NULL," },
  { kind: "add", n: 14, text: "  amount_cents integer NOT NULL," },
  { kind: "ctx", n: 15, text: "  currency char(3) NOT NULL," },
  { kind: "rm", n: 16, text: "  total_updated_at timestamptz," },
  { kind: "add", n: 16, text: "  amount_updated_at timestamptz," },
];

const PANEL_W = 84;
const PANEL_H = 86;
const PANEL_TOP = 9;
const TARGET: [number, number] = [74, PANEL_TOP + PANEL_H - 6.5];
const START: [number, number] = [98, 104];
const EXIT: [number, number] = [106, 70];

function ease(u: number) {
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}
function lerp(a: number, b: number, u: number) {
  return a + (b - a) * u;
}

function cursorAt(t: number): { x: number; y: number; s: number } {
  const [sx, sy] = START;
  const [tx, ty] = TARGET;
  const [ex, ey] = EXIT;
  if (t < 0.1) return { x: sx, y: sy, s: 1 };
  if (t < 0.38) {
    const u = ease((t - 0.1) / 0.28);
    // a slight arc so the glide is not a ruler line
    const arc = Math.sin(u * Math.PI) * -7;
    return { x: lerp(sx, tx, u) + arc, y: lerp(sy, ty, u), s: 1 };
  }
  if (t < 0.4) return { x: tx, y: ty, s: lerp(1, 0.86, (t - 0.38) / 0.02) };
  if (t < 0.44) return { x: tx, y: ty, s: lerp(0.86, 1, (t - 0.4) / 0.04) };
  if (t < 0.54) return { x: tx, y: ty, s: 1 };
  if (t < 0.72) {
    const u = ease((t - 0.54) / 0.18);
    return { x: lerp(tx, ex, u), y: lerp(ty, ey, u), s: 1 };
  }
  return { x: ex, y: ey, s: 1 };
}

function cursorFrames(steps = 120): string {
  let out = "";
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = cursorAt(t);
    out += `${(t * 100).toFixed(2)}%{transform:translate(${c.x.toFixed(2)}cqw,${c.y.toFixed(2)}cqw) scale(${c.s.toFixed(3)})}`;
  }
  return out;
}

const CSS = `
.arv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #f3f1e8;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.arv-root *, .arv-root *::before, .arv-root *::after { box-sizing: border-box; }

.arv-card {
  position: absolute;
  left: ${(100 - PANEL_W) / 2}cqw;
  top: ${PANEL_TOP}cqw;
  width: ${PANEL_W}cqw;
  height: ${PANEL_H}cqw;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #ffffff;
  border: 1px solid #252620;
  box-shadow: 1.6cqw 1.6cqw 0 #252620;
}
.arv-head {
  position: relative;
  padding: 4cqw 4.6cqw 3.4cqw;
}
.arv-eyebrow {
  margin: 0;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.8cqw);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #62626a;
}
.arv-title {
  margin: 1.6cqw 0 0;
  font-size: 4.9cqw;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.16;
}
.arv-title code {
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: 0.88em;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.arv-status {
  position: absolute;
  right: 4.6cqw;
  top: 3.6cqw;
  height: 5.2cqw;
}
.arv-chip {
  position: absolute;
  right: 0; top: 0;
  display: inline-flex;
  align-items: center;
  gap: 1.2cqw;
  padding: 0 2.2cqw;
  height: 5.2cqw;
  border: 1px solid #252620;
  border-radius: 99px;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.7cqw);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  line-height: 1;
  white-space: nowrap;
}
.arv-chip i { width: 1.7cqw; height: 1.7cqw; border-radius: 50%; background: currentColor; }
.arv-chip-pend { background: #e5e94b; color: #141418; animation: arv-pend 6s linear infinite; }
.arv-chip-done { background: #d3e8df; color: #0f5c3c; animation: arv-done 6s linear infinite; }

.arv-diff {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-top: 1px solid #252620;
  background: #fbfaf5;
}
.arv-file {
  padding: 1.8cqw 4.6cqw;
  border-bottom: 1px solid rgba(37, 38, 32, 0.28);
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.9cqw);
  color: #5c5c64;
  white-space: nowrap;
}
.arv-lines { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 1cqw 0; }
.arv-line {
  display: flex;
  align-items: center;
  height: 5.1cqw;
  padding: 0 4.6cqw 0 0;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 3.15cqw);
  line-height: 1;
  white-space: pre;
  color: #3a3a42;
}
.arv-n { width: 8.6cqw; padding-right: 2cqw; text-align: right; color: #8c8c94; font-size: 0.9em; }
.arv-s { width: 3.2cqw; flex: none; }
.arv-add { background: rgba(19, 122, 78, 0.13); color: #0f5c3c; }
.arv-rm  { background: rgba(179, 38, 30, 0.1); color: #92201a; }
.arv-ctx .arv-s { color: transparent; }

.arv-bar {
  position: relative;
  height: 15cqw;
  border-top: 1px solid #252620;
  background: #ffffff;
}
.arv-bar-layer {
  position: absolute; inset: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2.4cqw;
  padding: 0 4.6cqw;
}
.arv-bar-pend { animation: arv-pend 6s linear infinite; }
.arv-bar-done { justify-content: space-between; animation: arv-done 6s linear infinite; }
.arv-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 8.4cqw;
  padding: 0 4.2cqw;
  border: 1px solid #252620;
  border-radius: 99px;
  font-size: max(9px, 3.5cqw);
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1;
  white-space: nowrap;
  background: #ffffff;
  color: #141418;
}
.arv-btn-primary {
  background: #141418;
  color: #f3f1e8;
  animation: arv-press 6s linear infinite;
}
.arv-ok {
  display: inline-flex;
  align-items: center;
  gap: 2cqw;
  font-size: max(9px, 3.7cqw);
  font-weight: 600;
  color: #0f5c3c;
}
.arv-ok svg { width: 5cqw; height: 5cqw; flex: none; }

.arv-cursor {
  position: absolute;
  left: 0; top: 0;
  width: 8cqw; height: 8cqw;
  z-index: 5;
  pointer-events: none;
  transform-origin: 0 0;
  animation: arv-cursor 6s linear infinite;
  will-change: transform;
}
.arv-cursor svg { display: block; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0.3cqw 0.4cqw 0 rgba(37,38,32,0.25)); }

@keyframes arv-pend {
  0%, 38% { opacity: 1; transform: none; }
  42%, 87% { opacity: 0; transform: none; }
  91%, 100% { opacity: 1; transform: none; }
}
@keyframes arv-done {
  0%, 44% { opacity: 0; transform: translateY(1.4cqw); }
  49%, 83% { opacity: 1; transform: none; }
  87%, 100% { opacity: 0; transform: translateY(1.4cqw); }
}
@keyframes arv-press {
  0%, 37% { transform: none; background: #141418; }
  40% { transform: translateY(0.35cqw) scale(0.96); background: #32119c; }
  45%, 100% { transform: none; background: #141418; }
}
@keyframes arv-cursor { ${cursorFrames()} }

.arv-root, .arv-root * { animation-play-state: paused; }
[data-inview] .arv-root, [data-inview] .arv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .arv-root *, .arv-root { animation: none !important; } }
`;

const SIGN: Record<Kind, string> = { ctx: " ", add: "+", rm: "−" };

export default function AgentReviewPreview() {
  return (
    <div className="arv-root">
      <style>{CSS}</style>

      <article className="arv-card">
        <header className="arv-head">
          <p className="arv-eyebrow">Proposed change</p>
          <h3 className="arv-title">
            Rename <code>total</code> columns to <code>amount</code> in orders.sql
          </h3>
          <div className="arv-status">
            <span className="arv-chip arv-chip-pend">
              <i />
              Pending
            </span>
            <span className="arv-chip arv-chip-done">
              <i />
              Accepted
            </span>
          </div>
        </header>

        <div className="arv-diff">
          <div className="arv-file">db/schema/orders.sql</div>
          <div className="arv-lines">
            {HUNKS.map((h) => (
              <div className={`arv-line arv-${h.kind}`} key={h.n + h.kind}>
                <span className="arv-n">{h.n}</span>
                <span className="arv-s">{SIGN[h.kind]}</span>
                <span>{h.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="arv-bar">
          <div className="arv-bar-layer arv-bar-pend">
            <span className="arv-btn">Reject</span>
            <span className="arv-btn arv-btn-primary">Accept change</span>
          </div>
          <div className="arv-bar-layer arv-bar-done">
            <span className="arv-ok">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="7.2" fill="#137a4e" />
                <path
                  d="M4.6 8.4 7 10.8 11.5 5.8"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Change accepted
            </span>
            <span className="arv-btn">Undo</span>
          </div>
        </div>
      </article>

      <div className="arv-cursor" aria-hidden="true">
        <svg viewBox="0 0 20 20">
          <path
            d="M2 1.5 17.5 8.4 10.2 10.4 7.6 17.8Z"
            fill="#252620"
            stroke="#ffffff"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
