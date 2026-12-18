/**
 * CATALOG PREVIEW — Scrub Number.
 *
 * The real specimen and values panel on a flat lilac ground, running by
 * itself. 6 s loop: a hand cursor grabs the ↔ handle of Size and drags it
 * from 48 to 72 while the square grows, then grabs Corners and rounds it from
 * 12 to 24; both values count with the drag, then ease back. CSS only
 * (registered integer properties drive the readouts).
 */
export default function ScrubNumberPreview() {
  return (
    <div className="snv-root" aria-hidden="true">
      <style>{CSS}</style>

      <div className="snv-stage">
        <span className="snv-c snv-c1" />
        <span className="snv-c snv-c2" />
        <span className="snv-c snv-c3" />
        <span className="snv-c snv-c4" />
        <div className="snv-box" />
        <span className="snv-hint">↔ drag to scrub</span>
      </div>

      <div className="snv-panel">
        <div className="snv-head">
          <span>Values</span>
          <i />
        </div>
        <div className="snv-field snv-f1">
          <label>Size</label>
          <div className="snv-input">
            <b>↔</b>
            <span className="snv-num snv-num-sz" />
          </div>
        </div>
        <div className="snv-field snv-f2">
          <label>Corners</label>
          <div className="snv-input">
            <b>↔</b>
            <span className="snv-num snv-num-rd" />
          </div>
        </div>
      </div>

      <svg className="snv-hand" viewBox="0 0 24 24" width="24" height="24">
        <path
          d="M7 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V10m0-1a1.5 1.5 0 0 1 3 0v2m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-2.2a6 6 0 0 1-4.7-2.3L4.4 15.6a1.6 1.6 0 0 1 2.4-2.1L7 13.7"
          fill="#fff"
          stroke="#252620"
          strokeWidth="1.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

const CSS = `
@property --snv-sz { syntax: "<integer>"; inherits: true; initial-value: 48; }
@property --snv-rd { syntax: "<integer>"; inherits: true; initial-value: 12; }

.snv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #dcd5ed;
  color: #252620;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
  animation: snv-vals 6s linear infinite;
}
.snv-root *, .snv-root *::before, .snv-root *::after { box-sizing: border-box; }

@keyframes snv-vals {
  0%, 14%   { --snv-sz: 48; --snv-rd: 12; animation-timing-function: cubic-bezier(.3,.7,.2,1); }
  40%, 48%  { --snv-sz: 72; --snv-rd: 12; animation-timing-function: cubic-bezier(.3,.7,.2,1); }
  62%, 70%  { --snv-sz: 72; --snv-rd: 24; animation-timing-function: cubic-bezier(.5,0,.3,1); }
  92%, 100% { --snv-sz: 48; --snv-rd: 12; }
}

/* the specimen */
.snv-stage {
  position: absolute;
  left: 0; right: 0; top: 0;
  height: 50cqw;
  display: grid;
  place-items: center;
}
.snv-box {
  width: calc(var(--snv-sz) * 0.6cqw);
  aspect-ratio: 1;
  border: 1px solid #252620;
  border-radius: calc(var(--snv-rd) * 0.5cqw);
  background: #5834d7;
  box-shadow: 0 3cqw 7cqw rgba(55, 27, 135, 0.24);
}
.snv-c { position: absolute; width: 4cqw; height: 4cqw; border: 0 solid rgba(88, 52, 215, 0.4); }
.snv-c1 { left: 24cqw; top: 6cqw; border-left-width: 1px; border-top-width: 1px; }
.snv-c2 { right: 24cqw; top: 6cqw; border-right-width: 1px; border-top-width: 1px; }
.snv-c3 { left: 24cqw; bottom: 8cqw; border-left-width: 1px; border-bottom-width: 1px; }
.snv-c4 { right: 24cqw; bottom: 8cqw; border-right-width: 1px; border-bottom-width: 1px; }
.snv-hint {
  position: absolute;
  bottom: 1.5cqw;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.6cqw);
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #5d4c86;
}

/* the values panel */
.snv-panel {
  position: absolute;
  left: 12cqw; right: 12cqw; top: 51cqw;
  padding: 4cqw;
  border: 1px solid rgba(37, 38, 32, 0.18);
  border-radius: 3cqw;
  background: #f7f4eb;
  box-shadow: 0 3cqw 7cqw rgba(55, 27, 135, 0.12);
}
.snv-head {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 1.5cqw;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.6cqw);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #675f53;
}
.snv-head i { width: 1.8cqw; height: 1.8cqw; border-radius: 50%; background: #5834d7; }
.snv-field + .snv-field { margin-top: 2.6cqw; }
.snv-field label { display: block; margin-bottom: 1.2cqw; font-size: max(10px, 3.2cqw); line-height: 1; color: #4d473f; }
.snv-input {
  display: flex; align-items: stretch; height: 9cqw;
  overflow: hidden;
  border: 1px solid rgba(37, 38, 32, 0.2);
  border-radius: 1.2cqw;
  background: #fff;
}
.snv-input b {
  flex: none; display: grid; place-items: center; width: 9cqw;
  border-right: 1px solid rgba(37, 38, 32, 0.1);
  background: #eeeae0;
  font-weight: 400; font-size: max(11px, 3.6cqw);
}
.snv-num { flex: 1; display: flex; align-items: center; padding: 0 2.6cqw; font-family: var(--font-lab-mono, ui-monospace, monospace); font-size: max(11px, 4cqw); font-variant-numeric: tabular-nums; }
.snv-num-sz { counter-reset: v var(--snv-sz); }
.snv-num-rd { counter-reset: v var(--snv-rd); }
.snv-num::before { content: counter(v); }

/* the field being dragged takes the violet */
.snv-f1 .snv-input { animation: snv-on1 6s linear infinite; }
.snv-f2 .snv-input { animation: snv-on2 6s linear infinite; }
.snv-f1 .snv-input b { animation: snv-b1 6s linear infinite; }
.snv-f2 .snv-input b { animation: snv-b2 6s linear infinite; }
@keyframes snv-on1 { 0%, 10% { border-color: rgba(37,38,32,.2); } 14%, 46% { border-color: rgba(88,52,215,.6); } 50%, 100% { border-color: rgba(37,38,32,.2); } }
@keyframes snv-on2 { 0%, 50% { border-color: rgba(37,38,32,.2); } 54%, 72% { border-color: rgba(88,52,215,.6); } 76%, 100% { border-color: rgba(37,38,32,.2); } }
@keyframes snv-b1 { 0%, 10% { background: #eeeae0; } 14%, 46% { background: #e3d8ff; } 50%, 100% { background: #eeeae0; } }
@keyframes snv-b2 { 0%, 50% { background: #eeeae0; } 54%, 72% { background: #e3d8ff; } 76%, 100% { background: #eeeae0; } }

/* the hand: grabs Size, drags right; grabs Corners, drags right; lets go */
.snv-hand {
  position: absolute;
  left: 0; top: 0;
  width: 7cqw; height: 7cqw;
  filter: drop-shadow(0 1px 1px rgba(37, 38, 32, 0.3));
  animation: snv-hand 6s linear infinite;
}
@keyframes snv-hand {
  0%   { transform: translate(60cqw, 84cqw); opacity: 0; }
  6%   { transform: translate(24cqw, 64cqw); opacity: 1; animation-timing-function: ease-in-out; }
  14%  { transform: translate(24cqw, 64cqw) scale(.9); animation-timing-function: cubic-bezier(.3,.7,.2,1); }
  40%  { transform: translate(40cqw, 64cqw) scale(.9); }
  48%  { transform: translate(40cqw, 64cqw); animation-timing-function: ease-in-out; }
  54%  { transform: translate(24cqw, 77cqw) scale(.9); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  70%  { transform: translate(34cqw, 77cqw) scale(.9); }
  76%  { transform: translate(34cqw, 77cqw); animation-timing-function: ease-in-out; }
  84%  { transform: translate(62cqw, 86cqw); opacity: 1; }
  92%, 100% { transform: translate(66cqw, 90cqw); opacity: 0; }
}

/* pause off screen; honour reduced motion */
.snv-root, .snv-root * { animation-play-state: paused; }
[data-inview] .snv-root, [data-inview] .snv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) {
  .snv-root *, .snv-root { animation: none !important; }
  .snv-hand { display: none; }
}
`;
