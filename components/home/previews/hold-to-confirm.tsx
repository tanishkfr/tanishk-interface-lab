/**
 * CATALOG PREVIEW — Hold to Confirm.
 *
 * The real control, held by a virtual pointer: the pill takes the press,
 * its deeper fill sweeps left to right, and at the end the label gives
 * way to a check and the status line records the release. Then it
 * resets. CSS only, 6 s, seamless.
 */

const BTN_LEFT = 12;
const BTN_W = 76;
const BTN_TOP = 47;
const BTN_H = 15;
const TARGET: [number, number] = [BTN_LEFT + BTN_W * 0.66, BTN_TOP + BTN_H * 0.62];
const START: [number, number] = [98, 106];
const EXIT: [number, number] = [104, 84];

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
  if (t < 0.05) return { x: sx, y: sy, s: 1 };
  if (t < 0.19) {
    const u = ease((t - 0.05) / 0.14);
    return { x: lerp(sx, tx, u) + Math.sin(u * Math.PI) * -6, y: lerp(sy, ty, u), s: 1 };
  }
  if (t < 0.215) return { x: tx, y: ty, s: lerp(1, 0.84, (t - 0.19) / 0.025) };
  if (t < 0.68) return { x: tx, y: ty, s: 0.84 };
  if (t < 0.72) return { x: tx, y: ty, s: lerp(0.84, 1, (t - 0.68) / 0.04) };
  if (t < 0.74) return { x: tx, y: ty, s: 1 };
  if (t < 0.9) {
    const u = ease((t - 0.74) / 0.16);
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
.hcv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #f3f1e8;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.hcv-root *, .hcv-root *::before, .hcv-root *::after { box-sizing: border-box; }

.hcv-head {
  position: absolute;
  left: ${BTN_LEFT}cqw;
  width: ${BTN_W}cqw;
  top: 29cqw;
}
.hcv-eyebrow {
  margin: 0;
  white-space: nowrap;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.8cqw);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #62626a;
}
.hcv-title {
  margin: 2cqw 0 0;
  font-size: 7.6cqw;
  font-weight: 700;
  letter-spacing: -0.04em;
  line-height: 1;
}

.hcv-btn {
  position: absolute;
  left: ${BTN_LEFT}cqw;
  top: ${BTN_TOP}cqw;
  width: ${BTN_W}cqw;
  height: ${BTN_H}cqw;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  isolation: isolate;
  border: 1px solid #252620;
  border-radius: 99px;
  background: #4f27e0;
  color: #ffffff;
  box-shadow: 1.4cqw 1.4cqw 0 #252620;
  animation: hcv-press 6s linear infinite;
}
.hcv-fill {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  background: #32119c;
  transform-origin: 0 50%;
  transform: scaleX(0);
  animation: hcv-fill 6s linear infinite;
}
.hcv-face {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2.4cqw;
  font-size: 5cqw;
  font-weight: 600;
  letter-spacing: -0.015em;
  line-height: 1;
  white-space: nowrap;
}
.hcv-face-idle { animation: hcv-idle 6s linear infinite; }
.hcv-face-done { opacity: 0; animation: hcv-done 6s linear infinite; }
.hcv-face svg { width: 5.6cqw; height: 5.6cqw; flex: none; }

.hcv-hint {
  position: absolute;
  left: ${BTN_LEFT}cqw;
  width: ${BTN_W}cqw;
  top: ${BTN_TOP + BTN_H + 5}cqw;
  margin: 0;
  font-size: max(9px, 3.3cqw);
  line-height: 1.4;
  white-space: nowrap;
  color: #5c5c64;
}
.hcv-status {
  position: absolute;
  left: ${BTN_LEFT}cqw;
  width: ${BTN_W}cqw;
  top: ${BTN_TOP + BTN_H + 12.5}cqw;
  height: 5cqw;
  margin: 0;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.9cqw);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #252620;
}
.hcv-st {
  position: absolute;
  left: 0; top: 0;
  display: flex;
  align-items: center;
  gap: 1.8cqw;
  white-space: nowrap;
}
.hcv-st i { width: 2cqw; height: 2cqw; border-radius: 50%; background: #8c8c94; }
.hcv-st-idle { animation: hcv-idle 6s linear infinite; }
.hcv-st-done { opacity: 0; animation: hcv-done 6s linear infinite; }
.hcv-st-done i { background: #137a4e; }

.hcv-cursor {
  position: absolute;
  left: 0; top: 0;
  width: 8cqw; height: 8cqw;
  z-index: 5;
  pointer-events: none;
  transform-origin: 0 0;
  animation: hcv-cursor 6s linear infinite;
  will-change: transform;
}
.hcv-cursor svg { display: block; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0.3cqw 0.4cqw 0 rgba(37,38,32,0.25)); }

/* press, pulse of completion, reset */
@keyframes hcv-press {
  0%, 19%   { transform: none; }
  22%, 66%  { transform: translate(0.5cqw, 0.5cqw); box-shadow: 0.9cqw 0.9cqw 0 #252620; }
  69%       { transform: scale(1.025); box-shadow: 1.9cqw 1.9cqw 0 #252620; }
  73%, 100% { transform: none; box-shadow: 1.4cqw 1.4cqw 0 #252620; }
}
@keyframes hcv-fill {
  0%, 22%  { transform: scaleX(0); opacity: 1; animation-timing-function: cubic-bezier(0.45, 0.05, 0.6, 1); }
  66%      { transform: scaleX(1); opacity: 1; }
  91%      { transform: scaleX(1); opacity: 1; }
  96%      { transform: scaleX(1); opacity: 0; }
  96.1%    { transform: scaleX(0); opacity: 0; }
  100%     { transform: scaleX(0); opacity: 1; }
}
@keyframes hcv-idle {
  0%, 62%  { opacity: 1; }
  65%, 93% { opacity: 0; }
  97%, 100% { opacity: 1; }
}
@keyframes hcv-done {
  0%, 65%  { opacity: 0; transform: translateY(1cqw); }
  70%, 89% { opacity: 1; transform: none; }
  93%, 100% { opacity: 0; transform: translateY(1cqw); }
}
@keyframes hcv-cursor { ${cursorFrames()} }

.hcv-root, .hcv-root * { animation-play-state: paused; }
[data-inview] .hcv-root, [data-inview] .hcv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .hcv-root *, .hcv-root { animation: none !important; } }
`;

export default function HoldToConfirmPreview() {
  return (
    <div className="hcv-root">
      <style>{CSS}</style>

      <header className="hcv-head">
        <p className="hcv-eyebrow">
          <span>Kestrel · release console</span>
        </p>
        <h3 className="hcv-title">Ship release</h3>
      </header>

      <div className="hcv-btn" aria-hidden="true">
        <span className="hcv-fill" />
        <span className="hcv-face hcv-face-idle">Publish release v2.4.0</span>
        <span className="hcv-face hcv-face-done">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M3 8.5 6.2 11.6 13 4.7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Published
        </span>
      </div>

      <p className="hcv-hint">Press and hold to commit.</p>
      <p className="hcv-status" aria-hidden="true">
        <span className="hcv-st hcv-st-idle">
          <i />
          Nothing has shipped yet
        </span>
        <span className="hcv-st hcv-st-done">
          <i />
          Release published
        </span>
      </p>

      <div className="hcv-cursor" aria-hidden="true">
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
