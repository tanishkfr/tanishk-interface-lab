/**
 * CARD PREVIEW — Progressive Command Button.
 *
 * The real control at natural size on a flat mint ground, driven by a
 * scripted pointer: Generate summary → running (rail fills, Cancel appears)
 * → Ready for review (inline panel opens) → Accept → done → Run again → ready.
 * Markup, labels and proportions follow the shipped component and its demo.
 * CSS keyframes only, 6 s, seamless.
 */
export default function ProgressiveActionPreview() {
  return (
    <div className="pap-root">
      <style>{CSS}</style>

      <div className="pap-scale">
        <div className="pap-ctl">
          <div className="pap-row">
            <span className="pap-slot">
              <span className="pap-main">
                <span className="pap-face pap-f-ready">Generate summary</span>
                <span className="pap-face pap-f-run">Summarising…</span>
                <span className="pap-face pap-f-review">Summary ready to check</span>
                <span className="pap-face pap-f-done">
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
                    <path d="M3 8.5 6.2 11.6 13 4.7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Summary ready
                </span>
              </span>
              <span className="pap-rail">
                <span className="pap-rail-fill" />
              </span>
            </span>

            <span className="pap-act">
              <span className="pap-btn pap-cancel">Cancel</span>
              <span className="pap-btn pap-go pap-again">Run again</span>
            </span>
          </div>

          <div className="pap-review-wrap">
            <div className="pap-review">
              <span className="pap-summary">12 pages · 3 min read</span>
              <span className="pap-actions">
                <span className="pap-btn">Run again</span>
                <span className="pap-btn pap-go pap-accept">Accept</span>
              </span>
            </div>
          </div>

          <svg className="pap-cursor" viewBox="0 0 20 24" aria-hidden="true">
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
  );
}

const p = (n: number) => `calc(${n} * var(--u))`;
const mono = "var(--font-lab-mono, ui-monospace, monospace)";

const CSS = `
.pap-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #d3e8df;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.pap-root *, .pap-root *::before, .pap-root *::after { box-sizing: border-box; }

/* --u is 1px on a 340 px card; every size scales with the card */
.pap-scale {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  --u: calc(100cqw / 340);
}

.pap-ctl {
  position: relative;
  width: ${p(298)};
  height: ${p(146)};
  align-self: center;
  transform: translateY(${p(14)});
  font-size: ${p(14)};
  line-height: 1.35;
}
.pap-row { display: flex; align-items: stretch; width: 100%; height: ${p(42)}; }
.pap-slot { position: relative; flex: 1 1 auto; min-width: 0; display: flex; }

.pap-main {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  border: 1px solid transparent;
  border-radius: ${p(10)};
  background: #4f27e0;
  font-weight: 600;
  animation: pap-main 6s linear infinite;
}
.pap-face {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: ${p(7)};
  white-space: nowrap;
  opacity: 0;
}
.pap-f-ready { color: #fff; opacity: 1; animation: pap-f-ready 6s linear infinite; }
.pap-f-run { color: #32119c; padding-bottom: ${p(4)}; animation: pap-f-run 6s linear infinite; }
.pap-f-review { color: #32119c; animation: pap-f-review 6s linear infinite; }
.pap-f-done { color: #0d5c3b; animation: pap-f-done 6s linear infinite; }
.pap-f-done svg { flex: none; }

.pap-rail {
  position: absolute;
  inset: auto ${p(12)} ${p(6)} ${p(12)};
  height: ${p(3)};
  border-radius: 999px;
  background: rgba(79, 39, 224, 0.16);
  overflow: hidden;
  opacity: 0;
  animation: pap-rail 6s linear infinite;
}
.pap-rail-fill {
  display: block;
  width: 100%;
  height: 100%;
  background: #4f27e0;
  transform: scaleX(0);
  transform-origin: left center;
  animation: pap-fill 6s linear infinite;
}

/* the secondary action beside the button: Cancel while running, Run again when done */
.pap-act {
  position: relative;
  flex: none;
  width: 0;
  overflow: hidden;
  animation: pap-act 6s linear infinite;
}
.pap-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: ${p(42)};
  padding: 0 ${p(14)};
  border: 1px solid rgba(20, 20, 24, 0.14);
  border-radius: ${p(10)};
  background: #fff;
  color: #141418;
  font-weight: 600;
  white-space: nowrap;
}
.pap-go { background: #4f27e0; border-color: transparent; color: #fff; }
.pap-act .pap-btn { position: absolute; top: 0; right: 0; }
.pap-cancel { animation: pap-cancel 6s linear infinite; }
.pap-again { opacity: 0; animation: pap-again 6s linear infinite; }

.pap-review-wrap {
  height: 0;
  overflow: hidden;
  animation: pap-open 6s linear infinite;
}
.pap-review {
  margin-top: ${p(8)};
  display: flex;
  flex-direction: column;
  gap: ${p(10)};
  padding: ${p(12)};
  border: 1px solid rgba(20, 20, 24, 0.14);
  border-radius: ${p(12)};
  background: #f8f8f6;
  font-size: ${p(13)};
}
.pap-summary { font: 400 ${p(12)}/1.35 ${mono}; letter-spacing: 0.02em; }
.pap-actions { display: flex; justify-content: flex-end; gap: ${p(8)}; font-size: ${p(14)}; }
.pap-accept { animation: pap-accept 6s linear infinite; }

.pap-cursor {
  position: absolute;
  left: 0;
  top: 0;
  width: ${p(17)};
  height: ${p(20)};
  filter: drop-shadow(0 1px 1px rgba(20, 20, 24, 0.25));
  transform: translate(${p(235)}, ${p(70)});
  animation: pap-cursor 6s linear infinite;
}

@keyframes pap-main {
  0%, 8% { background: #4f27e0; border-color: transparent; transform: none; animation-timing-function: ease-out; }
  9.4% { background: #32119c; border-color: transparent; transform: translateY(0.5px); }
  10.6% { background: #32119c; border-color: transparent; transform: translateY(0.5px); animation-timing-function: ease-out; }
  11.6%, 54% { background: rgba(79, 39, 224, 0.09); border-color: rgba(79, 39, 224, 0.22); transform: none; }
  55.4%, 87% { background: rgba(19, 122, 78, 0.1); border-color: rgba(19, 122, 78, 0.26); }
  88.4% { background: rgba(19, 122, 78, 0.1); border-color: rgba(19, 122, 78, 0.26); }
  91%, 100% { background: #4f27e0; border-color: transparent; transform: none; }
}
@keyframes pap-f-ready {
  0%, 10.6% { opacity: 1; }
  11.4%, 90% { opacity: 0; }
  91.5%, 100% { opacity: 1; }
}
@keyframes pap-f-run {
  0%, 10.8% { opacity: 0; }
  11.6%, 39.6% { opacity: 1; }
  40.4%, 100% { opacity: 0; }
}
@keyframes pap-f-review {
  0%, 40% { opacity: 0; }
  40.8%, 54.2% { opacity: 1; }
  55%, 100% { opacity: 0; }
}
@keyframes pap-f-done {
  0%, 54.6% { opacity: 0; }
  55.4%, 89% { opacity: 1; }
  90.4%, 100% { opacity: 0; }
}
@keyframes pap-rail {
  0%, 11% { opacity: 0; }
  12%, 39.6% { opacity: 1; }
  40.4%, 100% { opacity: 0; }
}
@keyframes pap-fill {
  0%, 11% { transform: scaleX(0); animation-timing-function: cubic-bezier(.3,.1,.4,1); }
  22% { transform: scaleX(.34); animation-timing-function: linear; }
  26% { transform: scaleX(.36); animation-timing-function: cubic-bezier(.3,.1,.4,1); }
  36% { transform: scaleX(.62); animation-timing-function: linear; }
  38% { transform: scaleX(.64); animation-timing-function: ease-out; }
  40% { transform: scaleX(.7); }
  100% { transform: scaleX(.7); }
}
@keyframes pap-act {
  0%, 10.8% { width: 0; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  14%, 38.4% { width: ${p(80)}; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  41% { width: 0; }
  54.2% { width: 0; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  57.4%, 86.6% { width: ${p(100)}; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  89.6%, 100% { width: 0; }
}
@keyframes pap-cancel {
  0%, 38.4% { opacity: 1; }
  38.5%, 100% { opacity: 0; }
}
@keyframes pap-again {
  0%, 54.2% { opacity: 0; }
  54.3%, 89.4% { opacity: 1; }
  89.5%, 100% { opacity: 0; }
}
@keyframes pap-open {
  0%, 40.4% { height: 0; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  44.4%, 52.6% { height: ${p(104)}; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  56.4%, 100% { height: 0; }
}
@keyframes pap-accept {
  0%, 52% { background: #4f27e0; }
  52.8%, 54.2% { background: #32119c; transform: translateY(0.5px); }
  54.3%, 100% { background: #4f27e0; transform: none; }
}
@keyframes pap-cursor {
  0% { transform: translate(${p(236)}, ${p(78)}); animation-timing-function: cubic-bezier(.5,0,.2,1); }
  8% { transform: translate(${p(170)}, ${p(21)}) scale(1); animation-timing-function: ease-out; }
  9.2% { transform: translate(${p(170)}, ${p(21)}) scale(.86); }
  10.8% { transform: translate(${p(170)}, ${p(21)}) scale(1); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  16%, 33% { transform: translate(${p(196)}, ${p(48)}); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  46.5% { transform: translate(${p(246)}, ${p(108)}) scale(1); animation-timing-function: ease-out; }
  52.4% { transform: translate(${p(246)}, ${p(108)}) scale(1); }
  53.4% { transform: translate(${p(246)}, ${p(108)}) scale(.86); }
  54.8% { transform: translate(${p(246)}, ${p(108)}) scale(1); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  62%, 76% { transform: translate(${p(214)}, ${p(70)}); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  84% { transform: translate(${p(250)}, ${p(22)}) scale(1); animation-timing-function: ease-out; }
  86.4% { transform: translate(${p(250)}, ${p(22)}) scale(1); }
  87.4% { transform: translate(${p(250)}, ${p(22)}) scale(.86); }
  88.8% { transform: translate(${p(250)}, ${p(22)}) scale(1); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  100% { transform: translate(${p(236)}, ${p(78)}); }
}

/* pause off screen; honour reduced motion */
.pap-root, .pap-root * { animation-play-state: paused; }
[data-inview] .pap-root, [data-inview] .pap-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .pap-root *, .pap-root { animation: none !important; } }
`;
