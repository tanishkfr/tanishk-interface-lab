/**
 * CARD PREVIEW — Trace Trail.
 *
 * The real provenance line at natural size on a flat pale-lime ground. A
 * scripted pointer opens it, the rail then lights up step by step with a
 * travelling line, and a second click folds it back to one line. Markup,
 * step copy and proportions follow the shipped component and its demo.
 * CSS keyframes only, 7 s, seamless.
 */
const STEPS = [
  { actor: "You", action: "Asked for a summary", time: "09:12", status: "none" },
  { actor: "retriever", action: "Pulled 4 passages", time: "09:12", status: "none", source: "notes/incident-412.md" },
  { actor: "draft-1", action: "Wrote the summary", time: "09:13", status: "ok" },
  { actor: "reviewer", action: "Approved the summary", time: "09:14", status: "ok" },
] as const;

const BREADCRUMB = STEPS.map((s) => s.action).join(" → ");

export default function TraceTrailPreview() {
  return (
    <div className="ptt-root">
      <style>{CSS}</style>

      <div className="ptt-scale">
        <div className="ptt-ctl">
          <div className="ptt-trail">
            <div className="ptt-toggle">
              <span className="ptt-dot" />
              <span className="ptt-summary">{BREADCRUMB}</span>
              <span className="ptt-count">{STEPS.length} steps</span>
              <svg className="ptt-chevron" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
                <path d="M4 6.25 8 10.25 12 6.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>

            <div className="ptt-panel">
              <div className="ptt-panel-inner">
                <ol className="ptt-steps">
                  {STEPS.map((step, i) => (
                    <li className={`ptt-step ptt-s${i + 1}`} key={step.actor} data-status={step.status}>
                      <span className="ptt-marker" />
                      <div className="ptt-body">
                        <div className="ptt-line">
                          <span className="ptt-actor">{step.actor}</span>{" "}
                          <span className="ptt-action">{step.action}</span>
                        </div>
                        <p className="ptt-meta">
                          <span className="ptt-time">{step.time}</span>
                          {"source" in step ? <span className="ptt-source">{step.source}</span> : null}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>

          <svg className="ptt-cursor" viewBox="0 0 20 24" aria-hidden="true">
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
const mono = 'var(--font-lab-mono, ui-monospace, "SF Mono", Consolas, monospace)';

/** marker lit-up percentages (7 s loop); each rail grows to the next marker */
const LIT = [23, 35, 47, 59];
const OK = ["#4f27e0", "#4f27e0", "#137a4e", "#137a4e"];

const stepKf = LIT.map((t, i) => {
  const c = OK[i];
  const halo = i === 2 || i === 3 ? "rgba(19,122,78,.22)" : "rgba(79,39,224,.22)";
  const rail =
    i < LIT.length - 1
      ? `
@keyframes ptt-r${i + 1} {
  0%, ${t + 1}% { transform: scaleY(0); animation-timing-function: cubic-bezier(.45,0,.25,1); }
  ${LIT[i + 1] - 1}%, 82% { transform: scaleY(1); }
  82.1%, 100% { transform: scaleY(0); }
}
.ptt-s${i + 1}::after { animation: ptt-r${i + 1} 7s linear infinite; }`
      : "";
  return `
@keyframes ptt-m${i + 1} {
  0%, ${t - 1}% { background: rgba(20,20,24,.28); border-color: rgba(20,20,24,.18); transform: scale(1); box-shadow: 0 0 0 ${p(2.5)} #fff; animation-timing-function: cubic-bezier(.3,1.6,.5,1); }
  ${t + 1.2}% { background: ${c}; border-color: ${c}; transform: scale(1.6); box-shadow: 0 0 0 ${p(2.5)} #fff, 0 0 0 ${p(6)} ${halo}; animation-timing-function: ease-out; }
  ${t + 4}%, 82% { background: ${c}; border-color: ${c}; transform: scale(1); box-shadow: 0 0 0 ${p(2.5)} #fff; }
  82.1%, 100% { background: rgba(20,20,24,.28); border-color: rgba(20,20,24,.18); transform: scale(1); box-shadow: 0 0 0 ${p(2.5)} #fff; }
}
@keyframes ptt-t${i + 1} {
  0%, ${t - 1.5}% { opacity: .38; transform: translateX(${p(-3)}); animation-timing-function: ease-out; }
  ${t + 2}%, 82% { opacity: 1; transform: none; }
  82.1%, 100% { opacity: .38; transform: translateX(${p(-3)}); }
}
.ptt-s${i + 1} .ptt-marker { animation: ptt-m${i + 1} 7s linear infinite; }
.ptt-s${i + 1} .ptt-body { animation: ptt-t${i + 1} 7s linear infinite; }${rail}`;
}).join("\n");

const CSS = `
.ptt-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #e1e7bb;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.ptt-root *, .ptt-root *::before, .ptt-root *::after { box-sizing: border-box; }

/* --u is 1px on a 340 px card; every size scales with the card */
.ptt-scale {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  --u: calc(100cqw / 340);
}
.ptt-ctl { position: relative; width: ${p(298)}; font-size: ${p(13)}; line-height: 1.5; }

.ptt-trail {
  border: 1px solid rgba(20, 20, 24, 0.22);
  border-radius: ${p(12)};
  background: #fff;
}

.ptt-toggle {
  display: flex;
  align-items: center;
  gap: ${p(8)};
  padding: ${p(9)} ${p(11)};
  border-radius: ${p(11)};
  animation: ptt-toggle 7s linear infinite;
}
.ptt-dot {
  flex: none;
  width: ${p(8)};
  height: ${p(8)};
  border-radius: 999px;
  background: #137a4e;
  box-shadow: 0 0 0 ${p(3)} rgba(19, 122, 78, 0.12);
}
.ptt-summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ptt-count {
  flex: none;
  font: 400 max(9px, ${p(11)})/1.5 ${mono};
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  color: #62626a;
  white-space: nowrap;
}
.ptt-chevron { flex: none; color: #62626a; animation: ptt-chev 7s linear infinite; }

.ptt-panel { display: grid; grid-template-rows: 0fr; animation: ptt-open 7s linear infinite; }
.ptt-panel-inner { min-height: 0; overflow: hidden; border-top: 1px solid transparent; animation: ptt-border 7s linear infinite; }
.ptt-steps { margin: 0; padding: ${p(6)} ${p(12)} ${p(10)} ${p(10)}; list-style: none; }
.ptt-step {
  position: relative;
  display: grid;
  grid-template-columns: ${p(16)} minmax(0, 1fr);
  gap: ${p(10)};
  padding: ${p(8)} 0 ${p(10)};
}
/* the rail joining each marker to the next; the lit part travels down it */
.ptt-step::before, .ptt-step::after {
  content: "";
  position: absolute;
  left: ${p(8)};
  top: ${p(21)};
  bottom: ${p(-3)};
  width: 1px;
}
.ptt-step::before { background: rgba(20, 20, 24, 0.18); }
.ptt-step::after {
  left: ${p(7.5)};
  width: 2px;
  background: #4f27e0;
  transform: scaleY(0);
  transform-origin: top center;
  z-index: 1;
}
.ptt-step:last-child::before, .ptt-step:last-child::after { display: none; }
.ptt-marker {
  position: relative;
  z-index: 2;
  justify-self: center;
  align-self: start;
  width: ${p(9)};
  height: ${p(9)};
  margin-top: ${p(5)};
  border: 1px solid rgba(20, 20, 24, 0.18);
  border-radius: 999px;
  background: rgba(20, 20, 24, 0.28);
  box-shadow: 0 0 0 ${p(2.5)} #fff;
}
.ptt-body { min-width: 0; opacity: 0.38; }
.ptt-actor { font-weight: 600; }
.ptt-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: ${p(3)} ${p(10)}; margin: ${p(4)} 0 0; }
.ptt-time, .ptt-source { font: 400 max(9px, ${p(11)})/1.5 ${mono}; }
.ptt-time { font-variant-numeric: tabular-nums; color: #62626a; }
.ptt-source { color: #5f5f68; }

.ptt-cursor {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 3;
  width: ${p(17)};
  height: ${p(20)};
  filter: drop-shadow(0 1px 1px rgba(20, 20, 24, 0.25));
  transform: translate(${p(236)}, ${p(70)});
  animation: ptt-cursor 7s linear infinite;
}

@keyframes ptt-toggle {
  0%, 9% { background: transparent; }
  10%, 13% { background: rgba(20, 20, 24, 0.035); }
  16%, 70% { background: transparent; }
  73%, 77% { background: rgba(20, 20, 24, 0.035); }
  80%, 100% { background: transparent; }
}
@keyframes ptt-chev {
  0%, 10.4% { transform: rotate(0); animation-timing-function: cubic-bezier(.22,1,.36,1); }
  15%, 75.4% { transform: rotate(180deg); animation-timing-function: cubic-bezier(.22,1,.36,1); }
  80.5%, 100% { transform: rotate(0); }
}
@keyframes ptt-open {
  0%, 10.4% { grid-template-rows: 0fr; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  18%, 75.4% { grid-template-rows: 1fr; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  82%, 100% { grid-template-rows: 0fr; }
}
@keyframes ptt-border {
  0%, 10.4% { border-top-color: transparent; }
  12%, 80% { border-top-color: rgba(20, 20, 24, 0.06); }
  81%, 100% { border-top-color: transparent; }
}
${stepKf}

@keyframes ptt-cursor {
  0% { transform: translate(${p(240)}, ${p(74)}); animation-timing-function: cubic-bezier(.5,0,.2,1); }
  8% { transform: translate(${p(170)}, ${p(18)}); animation-timing-function: ease-out; }
  9.2% { transform: translate(${p(170)}, ${p(18)}) scale(.86); }
  10.6% { transform: translate(${p(170)}, ${p(18)}) scale(1); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  21%, 60% { transform: translate(${p(244)}, ${p(52)}); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  70% { transform: translate(${p(170)}, ${p(18)}) scale(1); animation-timing-function: ease-out; }
  72.4% { transform: translate(${p(170)}, ${p(18)}) scale(1); }
  73.4% { transform: translate(${p(170)}, ${p(18)}) scale(.86); }
  75% { transform: translate(${p(170)}, ${p(18)}) scale(1); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  88%, 100% { transform: translate(${p(240)}, ${p(74)}); }
}

/* pause off screen; honour reduced motion */
.ptt-root, .ptt-root *, .ptt-root *::before, .ptt-root *::after { animation-play-state: paused; }
[data-inview] .ptt-root, [data-inview] .ptt-root *, [data-inview] .ptt-root *::before, [data-inview] .ptt-root *::after { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .ptt-root *, .ptt-root, .ptt-root *::before, .ptt-root *::after { animation: none !important; } }
`;
