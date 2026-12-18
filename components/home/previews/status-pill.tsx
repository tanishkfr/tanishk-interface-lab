/**
 * CATALOG PREVIEW — Status Pill.
 * A self-running loop: Save draft → Saving (ring fills, counter climbs) →
 * Saved (padlock closes) → Failed · Retry → back. One capsule, widths and
 * colours morphing between faces. CSS only, 6 s, seamless.
 */
export default function StatusPillPreview() {
  return (
    <div className="spv-root" aria-hidden="true">
      <style>{CSS}</style>

      <div className="spv-stage">

        <div className="spv-center">
          <div className="spv-pill">
            {/* idle */}
            <span className="spv-face spv-face-idle">
              <svg className="spv-ico" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.6" opacity="0.5" />
                <circle cx="8" cy="8" r="2" fill="currentColor" />
              </svg>
              <span>Save draft</span>
            </span>

            {/* working */}
            <span className="spv-face spv-face-work">
              <svg className="spv-ico" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.28" />
                <circle className="spv-arc" cx="8" cy="8" r="6" pathLength={100} />
              </svg>
              <span>Saving</span>
              <span className="spv-pct" />
            </span>

            {/* done */}
            <span className="spv-face spv-face-done">
              <svg className="spv-ico spv-lock" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  className="spv-shackle"
                  d="M5.3 7.4V5.2a2.7 2.7 0 0 1 5.4 0v2.2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <g className="spv-lock-body">
                  <rect x="3" y="7" width="10" height="7.6" rx="2.1" fill="currentColor" />
                  <circle cx="8" cy="10.2" r="1.2" className="spv-keyhole" />
                  <rect x="7.5" y="10.6" width="1" height="2.1" rx="0.5" className="spv-keyhole" />
                </g>
              </svg>
              <span>Saved</span>
            </span>

            {/* error */}
            <span className="spv-face spv-face-err">
              <svg className="spv-ico spv-alert" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="5.7" fill="none" stroke="currentColor" strokeWidth="1.7" />
                <path d="M8 4.9v3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="8" cy="11" r="1" fill="currentColor" />
              </svg>
              <span>
                Failed · <u>Retry</u>
              </span>
            </span>

            <svg className="spv-cursor" viewBox="0 0 20 24" aria-hidden="true">
              <path
                d="M3 2 3 18.5 7.4 14.6 10.2 21 13 19.8 10.3 13.5 16 13.2Z"
                fill="#252620"
                stroke="#f3f1e8"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

const CSS = `
@property --spv-n { syntax: '<integer>'; inherits: false; initial-value: 0; }

.spv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #d3e8df;
  color: #252620;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.spv-root *, .spv-root *::before, .spv-root *::after { box-sizing: border-box; }

.spv-stage {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 6.2cqw;
}

.spv-center {
  display: grid;
  place-items: center;
}


/* ---- the capsule ------------------------------------------------ */
.spv-pill {
  --w-idle: 8.4em;
  --w-work: 9.9em;
  --w-done: 6.7em;
  --w-err: 10.8em;
  position: relative;
  height: 2.7em;
  width: var(--w-idle);
  border: 1px solid #252620;
  border-radius: 999px;
  background: #252620;
  color: #f3f1e8;
  box-shadow: 0.14em 0.14em 0 #252620;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1;
  white-space: nowrap;
  animation: spv-pill 6s cubic-bezier(0.32, 1.1, 0.4, 1) infinite;
}

@keyframes spv-pill {
  0%, 11%   { width: var(--w-idle); transform: none; box-shadow: 0.14em 0.14em 0 #252620; }
  13.4%     { width: var(--w-idle); transform: translate(0.11em, 0.11em); box-shadow: 0.03em 0.03em 0 #252620; }
  16%       { width: var(--w-idle); transform: none; box-shadow: 0.14em 0.14em 0 #252620; }
  20%, 45%  { width: var(--w-work); }
  51%, 71%  { width: var(--w-done); }
  77%, 89%  { width: var(--w-err); transform: none; box-shadow: 0.14em 0.14em 0 #252620; }
  91.4%     { width: var(--w-err); transform: translate(0.11em, 0.11em); box-shadow: 0.03em 0.03em 0 #252620; }
  93.5%     { width: var(--w-err); transform: none; box-shadow: 0.14em 0.14em 0 #252620; }
  98%, 100% { width: var(--w-idle); transform: none; box-shadow: 0.14em 0.14em 0 #252620; }
}

.spv-face {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5em;
  opacity: 0;
  filter: blur(5px);
  transform: translateY(0.5em) scale(0.94);
}
.spv-face-idle { opacity: 1; filter: none; transform: none; animation: spv-f-idle 6s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
.spv-face-work { animation: spv-f-work 6s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
.spv-face-done { animation: spv-f-done 6s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
.spv-face-err  { animation: spv-f-err 6s cubic-bezier(0.22, 1, 0.36, 1) infinite; }

@keyframes spv-f-idle {
  0%, 13%   { opacity: 1; filter: blur(0); transform: none; }
  17%, 96%  { opacity: 0; filter: blur(5px); transform: translateY(-0.5em) scale(0.94); }
  96.1%     { opacity: 0; filter: blur(5px); transform: translateY(0.5em) scale(0.94); }
  100%      { opacity: 1; filter: blur(0); transform: none; }
}
@keyframes spv-f-work {
  0%, 15%   { opacity: 0; filter: blur(5px); transform: translateY(0.5em) scale(0.94); }
  20%, 44%  { opacity: 1; filter: blur(0); transform: none; }
  48%, 100% { opacity: 0; filter: blur(5px); transform: translateY(-0.5em) scale(0.94); }
}
@keyframes spv-f-done {
  0%, 46%   { opacity: 0; filter: blur(5px); transform: translateY(0.5em) scale(0.94); }
  51%, 70%  { opacity: 1; filter: blur(0); transform: none; }
  74%, 100% { opacity: 0; filter: blur(5px); transform: translateY(-0.5em) scale(0.94); }
}
@keyframes spv-f-err {
  0%, 72%   { opacity: 0; filter: blur(5px); transform: translateY(0.5em) scale(0.94); }
  77%, 93%  { opacity: 1; filter: blur(0); transform: none; }
  97%, 100% { opacity: 0; filter: blur(5px); transform: translateY(-0.5em) scale(0.94); }
}

.spv-ico { width: 1.25em; height: 1.25em; flex: none; overflow: visible; }

/* working: ring fills while a counter climbs */
.spv-arc {
  fill: none;
  stroke: #e5e94b;
  stroke-width: 2.3;
  stroke-linecap: round;
  stroke-dasharray: 100 100;
  stroke-dashoffset: 100;
  transform: rotate(-90deg);
  transform-origin: 8px 8px;
  animation: spv-ring 6s linear infinite;
}
@keyframes spv-ring {
  0%, 19% { stroke-dashoffset: 100; }
  44%, 100% { stroke-dashoffset: 0; }
}
.spv-pct {
  min-width: 3.1ch;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: 0.72em;
  font-weight: 600;
  letter-spacing: 0;
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
  counter-reset: spvn var(--spv-n);
  animation: spv-count 6s linear infinite;
}
.spv-pct::after { content: counter(spvn) "%"; }
@keyframes spv-count {
  0%, 19% { --spv-n: 0; }
  44%, 100% { --spv-n: 100; }
}

/* done: padlock closes with a small overshoot */
.spv-shackle {
  transform-box: view-box;
  transform-origin: 10.7px 7.4px;
  transform: translateY(-2.4px) rotate(24deg);
  animation: spv-shackle 6s linear infinite;
}
.spv-lock { color: #e5e94b; }
.spv-alert { color: #ff8a66; }
.spv-keyhole { fill: #252620; }
.spv-lock-body {
  transform-box: view-box;
  transform-origin: 8px 14px;
  animation: spv-thunk 6s linear infinite;
}
@keyframes spv-shackle {
  0%, 50%   { transform: translateY(-2.4px) rotate(24deg); animation-timing-function: cubic-bezier(0.3, 0.8, 0.3, 1); }
  54.4%     { transform: translateY(0.5px) rotate(-3deg); }
  56.5%     { transform: translateY(-0.2px) rotate(1deg); }
  58.5%, 100% { transform: none; }
}
@keyframes spv-thunk {
  0%, 53.6% { transform: scale(1); }
  55%       { transform: scale(1.08, 0.9); }
  57.5%, 100% { transform: scale(1); }
}

/* error: alert mark shakes once */
.spv-alert { animation: spv-shake 6s linear infinite; }

@keyframes spv-shake {
  0%, 78%   { transform: none; }
  79.5%     { transform: translateX(-0.07em) rotate(-9deg); }
  81.5%     { transform: translateX(0.07em) rotate(8deg); }
  83.5%     { transform: translateX(-0.03em) rotate(-3deg); }
  85%, 100% { transform: none; }
}
.spv-face-err u { text-decoration-thickness: 0.09em; text-underline-offset: 0.16em; }

/* a pointer that clicks Save, then Retry */
.spv-cursor {
  position: absolute;
  left: 54%;
  top: 44%;
  width: 1.1em;
  height: 1.3em;
  z-index: 3;
  overflow: visible;
  opacity: 0;
  filter: drop-shadow(0.05em 0.07em 0 rgba(37, 38, 32, 0.25));
  animation: spv-cursor 6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
@keyframes spv-cursor {
  0%    { opacity: 0; transform: translate(4em, 3.4em); }
  3%    { opacity: 1; transform: translate(3.6em, 3.1em); }
  11%   { opacity: 1; transform: translate(0, 0); }
  13.4% { opacity: 1; transform: translate(0.12em, 0.12em) scale(0.9); }
  16%   { opacity: 1; transform: translate(0, 0); }
  21%   { opacity: 0; transform: translate(1.8em, 1.6em); }
  80%   { opacity: 0; transform: translate(3em, 3em); }
  86%   { opacity: 1; transform: translate(1.6em, 0.5em); }
  89%   { opacity: 1; transform: translate(1.6em, 0.5em); }
  91.4% { opacity: 1; transform: translate(1.72em, 0.62em) scale(0.9); }
  93.5% { opacity: 1; transform: translate(1.6em, 0.5em); }
  97%   { opacity: 0; transform: translate(2.4em, 1.6em); }
  100%  { opacity: 0; transform: translate(4em, 3.4em); }
}

/* pause off screen; honour reduced motion */
.spv-root, .spv-root * { animation-play-state: paused; }
[data-inview] .spv-root, [data-inview] .spv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .spv-root *, .spv-root { animation: none !important; } }
`;
