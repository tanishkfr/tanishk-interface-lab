/**
 * CATALOG PREVIEW — Shared Moment Gallery.
 *
 * One real gallery at natural size on a flat cream ground, running by itself.
 * 7 s loop: a cursor travels to the wide study, presses it, the tile grows to
 * fill the gallery as a detail frame (caption slides up), holds, then settles
 * back into its slot. CSS only; pauses off screen; static for reduced motion.
 */
export default function SharedMomentGalleryPreview() {
  return (
    <div className="smv-root" aria-hidden="true">
      <style>{CSS}</style>

      <div className="smv-head">
        <span className="smv-kicker">Field studies / Vol. 02</span>
        <span className="smv-title">Six observations of light.</span>
      </div>

      <div className="smv-grid">
        <div className="smv-t smv-hero">
          <i className="smv-sun" />
          <i className="smv-ground" />
        </div>
        <div className="smv-t smv-tall">
          <i className="smv-moon" />
          <i className="smv-tree smv-tree1" />
          <i className="smv-tree smv-tree2" />
          <i className="smv-tree smv-tree3" />
        </div>
        <div className="smv-t smv-dune">
          <i />
        </div>
        <div className="smv-t smv-ring">
          <i className="smv-r1" />
          <i className="smv-r2" />
          <i className="smv-r3" />
        </div>
      </div>

      <div className="smv-open">
        <i className="smv-sun smv-sun-big" />
        <i className="smv-ground" />
        <div className="smv-cap">
          <div>
            <span className="smv-cap-k">Landscape / March 2025</span>
            <b>Salt Flat</b>
          </div>
          <span className="smv-close">Close</span>
        </div>
      </div>

      <span className="smv-foot">← Previous · Next →</span>

      <span className="smv-cursor" />
    </div>
  );
}

const CSS = `
.smv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #f3f1e8;
  color: #252620;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.smv-root *, .smv-root *::before, .smv-root *::after { box-sizing: border-box; }

.smv-head {
  position: absolute;
  left: 6cqw; right: 6cqw; top: 5cqw;
  display: flex; flex-direction: column; gap: 1.2cqw;
}
.smv-kicker {
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(8px, 2.3cqw);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #4f27e0;
}
.smv-title {
  font-size: 5.4cqw; font-weight: 600; letter-spacing: -0.04em; line-height: 1;
}

/* grid: 88cqw wide, 70cqw tall, gap 3cqw */
.smv-grid {
  position: absolute;
  left: 6cqw; top: 22cqw;
  width: 88cqw; height: 66cqw;
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 3cqw;
}
.smv-t {
  position: relative;
  overflow: hidden;
  border: 1px solid #252620;
  border-radius: 2cqw;
}
.smv-t i, .smv-open i { position: absolute; display: block; }

.smv-hero { grid-column: 1 / span 2; grid-row: 1; background: linear-gradient(180deg,#f4c7b3 0%,#e5a189 52%,#9a5a48 100%); }
.smv-tall { grid-column: 3; grid-row: 1 / span 2; background: #0f241e; }
.smv-dune { grid-column: 1; grid-row: 2; background: #d9b98a; }
.smv-ring { grid-column: 2; grid-row: 2; background: #281412; display: grid; place-items: center; }

.smv-sun { right: 16%; top: 20%; width: 9cqw; height: 9cqw; border-radius: 50%; background: #f8e3c8; }
.smv-ground { left: 0; right: 0; bottom: 0; height: 50%; background: #6b3c32; }
.smv-moon { right: 12%; top: 8%; width: 7cqw; height: 7cqw; border-radius: 50%; background: #d8e4bd; }
.smv-tree { bottom: 0; width: 1.2cqw; background: #2f5a48; }
.smv-tree1 { left: 22%; height: 40%; }
.smv-tree2 { left: 46%; height: 54%; }
.smv-tree3 { left: 70%; height: 66%; }
.smv-dune i { left: -15%; right: -15%; top: 28%; bottom: -30%; border-radius: 50% 50% 0 0; background: #b88a57; }
.smv-ring i { border-radius: 50%; border: 1px solid #ff795b; }
.smv-r1 { width: 14cqw; height: 14cqw; opacity: 0.5; }
.smv-r2 { width: 9cqw; height: 9cqw; }
.smv-r3 { width: 3.2cqw; height: 3.2cqw; background: #ffc2a9; border: 0 !important; }

/* the detail frame: grows out of the hero's slot */
.smv-open {
  position: absolute;
  left: 6cqw; top: 22cqw;
  width: 57.7cqw; height: 31.5cqw;
  overflow: hidden;
  border: 1px solid #252620;
  border-radius: 2cqw;
  background: linear-gradient(180deg,#f4c7b3 0%,#e5a189 52%,#9a5a48 100%);
  box-shadow: 4px 4px 0 #252620;
  opacity: 0;
  animation: smv-open 7s linear infinite;
}
.smv-sun-big { right: 20%; top: 18%; width: 14cqw; height: 14cqw; border-radius: 50%; background: #f8e3c8; }
.smv-cap {
  position: absolute; left: 0; right: 0; bottom: 0;
  display: flex; align-items: flex-start; justify-content: space-between;
  padding: 2.6cqw 3cqw;
  background: #141418; color: #fff;
  transform: translateY(105%);
  animation: smv-cap 7s linear infinite;
}
.smv-cap-k {
  display: block;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(8px, 2.1cqw);
  letter-spacing: 0.1em; text-transform: uppercase; color: #e5e94b;
}
.smv-cap b { display: block; margin-top: 0.8cqw; font-size: 4.6cqw; font-weight: 600; letter-spacing: -0.03em; line-height: 1; }
.smv-close {
  border: 1px solid rgba(255,255,255,.35);
  border-radius: 99px; padding: 0.8cqw 2.4cqw;
  font-size: max(8px, 2.3cqw); color: rgba(255,255,255,.8);
}

.smv-foot {
  position: absolute; left: 0; right: 0; bottom: 4cqw;
  text-align: center;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(8px, 2.3cqw);
  letter-spacing: 0.08em; text-transform: uppercase; color: #8a8b80;
}

.smv-cursor {
  position: absolute; left: 0; top: 0;
  width: 5cqw; height: 5cqw; margin: -2.5cqw 0 0 -2.5cqw;
  border: 1.5px solid #252620; border-radius: 50%;
  background: rgba(229, 233, 75, 0.9);
  animation: smv-cursor 7s linear infinite;
}

@keyframes smv-open {
  0%, 22%   { opacity: 0; left: 6cqw; top: 22cqw; width: 57.7cqw; height: 31.5cqw; animation-timing-function: step-end; }
  23%       { opacity: 1; left: 6cqw; top: 22cqw; width: 57.7cqw; height: 31.5cqw; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  40%, 66%  { opacity: 1; left: 6cqw; top: 22cqw; width: 88cqw; height: 66cqw; animation-timing-function: cubic-bezier(.5,0,.3,1); }
  80%       { opacity: 1; left: 6cqw; top: 22cqw; width: 57.7cqw; height: 31.5cqw; }
  81%, 100% { opacity: 0; left: 6cqw; top: 22cqw; width: 57.7cqw; height: 31.5cqw; }
}
@keyframes smv-cap {
  0%, 40%   { transform: translateY(105%); animation-timing-function: cubic-bezier(.22,1,.36,1); }
  48%, 62%  { transform: translateY(0); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  70%, 100% { transform: translateY(105%); }
}
@keyframes smv-cursor {
  0%        { transform: translate(72cqw, 80cqw) scale(1); animation-timing-function: cubic-bezier(.4,0,.2,1); }
  18%       { transform: translate(30cqw, 40cqw) scale(1); animation-timing-function: ease-out; }
  22%       { transform: translate(30cqw, 40cqw) scale(0.75); }
  27%       { transform: translate(30cqw, 40cqw) scale(1); animation-timing-function: step-end; }
  62%       { transform: translate(30cqw, 40cqw) scale(1); animation-timing-function: cubic-bezier(.4,0,.2,1); }
  70%       { transform: translate(84cqw, 81cqw) scale(1); }
  72%       { transform: translate(84cqw, 81cqw) scale(0.75); }
  76%, 82%  { transform: translate(84cqw, 81cqw) scale(1); animation-timing-function: cubic-bezier(.4,0,.2,1); }
  100%      { transform: translate(72cqw, 80cqw) scale(1); }
}

/* pause off screen; honour reduced motion */
.smv-root, .smv-root * { animation-play-state: paused; }
[data-inview] .smv-root, [data-inview] .smv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) {
  .smv-root *, .smv-root { animation: none !important; }
  .smv-cursor { display: none; }
}
`;
