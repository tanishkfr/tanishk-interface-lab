/**
 * CARD PREVIEW — Inline Diff Text.
 *
 * The real revision entry at natural size on a flat coral ground, driven by a
 * scripted pointer: Reason opens the explanation, Accept settles the change
 * (the struck word collapses, the added words lose their tint, the flag flips),
 * then the revision is re-proposed — the strike draws across the old word and
 * the new words sweep in. Markup, copy and proportions follow the component
 * and its demo. CSS keyframes only, 7 s, seamless.
 */
export default function InlineDiffPreview() {
  return (
    <div className="pid-root">
      <style>{CSS}</style>

      <div className="pid-scale">
        <div className="pid-sheet">
          <div className="pid-head">
            <p className="pid-rev">
              Rev 4<span aria-hidden="true"> · </span>Said what success is
            </p>
            <div className="pid-sub">
              <p className="pid-by">
                editor<span aria-hidden="true"> · </span>14:02
              </p>
              <span className="pid-flags">
                <span className="pid-flag pid-flag-review">awaiting review</span>
                <span className="pid-flag pid-flag-ok">accepted</span>
              </span>
            </div>
          </div>

          <p className="pid-sentence">
            Onboarding needs a shorter path to{" "}
            <ins className="pid-ins pid-ins-a">
              <span className="pid-tint pid-tint-a" />
              <span className="pid-t">the</span>
            </ins>{" "}
            first{" "}
            <del className="pid-del">
              <span className="pid-dtint" />
              <span className="pid-t">success</span>
              <span className="pid-strike" />
            </del>
            <ins className="pid-ins pid-ins-b">
              <span className="pid-tint pid-tint-b" />
              <span className="pid-t">saved project</span>
            </ins>
            .
          </p>

          <div className="pid-row">
            <span className="pid-accepted">
              <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" focusable="false">
                <path d="M3 8.5 6.4 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Accepted · reason kept
            </span>
            <span className="pid-reason">
              Reason
              <svg className="pid-chev" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" focusable="false">
                <path d="M4 6.25 8 10.25 12 6.25" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="pid-accept">Accept</span>
          </div>

          <div className="pid-panel">
            <div className="pid-panel-inner">
              <p className="pid-reason-text">Named the first success so the claim can be measured.</p>
              <p className="pid-byline">
                <span>editor</span>
                <span aria-hidden="true">·</span>
                <span>14:02</span>
              </p>
            </div>
          </div>

          <svg className="pid-cursor" viewBox="0 0 20 24" aria-hidden="true">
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
const D = "7s";

const CSS = `
.pid-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #f1c7b9;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.pid-root *, .pid-root *::before, .pid-root *::after { box-sizing: border-box; }

/* --u is 1px on a 340 px card; every size scales with the card */
.pid-scale {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  --u: calc(100cqw / 340);
}
.pid-sheet {
  position: relative;
  width: ${p(298)};
  padding: ${p(15)} ${p(16)} ${p(16)};
  border: 1px solid rgba(20, 20, 24, 0.22);
  border-radius: ${p(14)};
  background: #fff;
  font-size: ${p(15)};
  line-height: 1.6;
}

.pid-sub { display: flex; align-items: center; justify-content: space-between; gap: ${p(12)}; margin-top: ${p(3)}; }
.pid-rev { margin: 0; font-size: ${p(13)}; font-weight: 600; letter-spacing: -0.01em; line-height: 1.5; }
.pid-by { margin: 0; font: 400 max(9px, ${p(11)})/1.5 ${mono}; color: #8c8c94; }
.pid-flags { display: grid; flex: none; }
.pid-flag {
  grid-area: 1 / 1;
  align-self: start;
  justify-self: end;
  padding: ${p(2)} ${p(8)};
  border: 1px solid rgba(138, 83, 0, 0.3);
  border-radius: 999px;
  background: rgba(138, 83, 0, 0.06);
  font: 400 max(9px, ${p(10)})/1.5 ${mono};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #8a5300;
  white-space: nowrap;
}
.pid-flag-ok { border-color: rgba(19, 122, 78, 0.3); background: rgba(19, 122, 78, 0.07); color: #137a4e; opacity: 0; animation: pid-flag-ok ${D} linear infinite; }
.pid-flag-review { animation: pid-flag-review ${D} linear infinite; }

/* the sentence: Georgia, as in the component */
.pid-sentence {
  margin: ${p(10)} 0 0;
  min-height: ${p(17 * 1.65 * 2)};
  font-family: Georgia, "Iowan Old Style", "Times New Roman", ui-serif, serif;
  font-size: ${p(17)};
  line-height: 1.65;
  letter-spacing: -0.003em;
}
.pid-ins, .pid-del {
  position: relative;
  padding: 0 0.14em;
  border-radius: 3px;
  text-decoration: none;
}
.pid-t { position: relative; z-index: 1; }
.pid-tint, .pid-dtint { position: absolute; inset: 0; border-radius: 3px; transform-origin: left center; }
.pid-tint { background: rgba(19, 122, 78, 0.13); }
.pid-dtint { background: rgba(179, 38, 30, 0.1); }
.pid-tint-a { animation: pid-tint-a ${D} linear infinite; }
.pid-tint-b { animation: pid-tint-b ${D} linear infinite; }
.pid-del {
  display: inline-flex;
  max-width: ${p(70)};
  margin-right: 0.28em;
  overflow: hidden;
  white-space: nowrap;
  line-height: 1.25;
  animation: pid-del ${D} linear infinite;
}
.pid-dtint { animation: pid-dtint ${D} linear infinite; }
.pid-strike {
  position: absolute;
  left: 0.14em;
  right: 0.14em;
  top: 55%;
  height: 1px;
  background: rgba(179, 38, 30, 0.7);
  transform-origin: left center;
  z-index: 2;
  animation: pid-strike ${D} linear infinite;
}

/* the row: reason pill, accept pill, accepted tag */
.pid-row { display: flex; flex-wrap: nowrap; align-items: center; gap: ${p(8)} ${p(12)}; margin-top: ${p(9)}; }
.pid-reason, .pid-accept, .pid-accepted {
  display: inline-flex;
  align-items: center;
  gap: ${p(5)};
  margin: 0;
  padding: ${p(3)} ${p(10)};
  border: 1px solid rgba(20, 20, 24, 0.16);
  border-radius: 999px;
  background: #fff;
  color: #5f5f68;
  font: 400 max(9px, ${p(11)})/1.5 ${mono};
  letter-spacing: 0.03em;
  white-space: nowrap;
}
.pid-reason { animation: pid-reason ${D} linear infinite; }
.pid-chev { animation: pid-chev ${D} linear infinite; }
.pid-accept {
  border-color: #141418;
  background: #141418;
  color: #fff;
  max-width: ${p(90)};
  overflow: hidden;
  animation: pid-accept ${D} linear infinite;
}
.pid-accepted {
  padding: 0;
  border: 0;
  background: none;
  color: #137a4e;
  max-width: 0;
  margin-right: ${p(-12)};
  overflow: hidden;
  opacity: 0;
  animation: pid-accepted ${D} linear infinite;
}

/* the revealed reason */
.pid-panel { display: grid; grid-template-rows: 0fr; animation: pid-open ${D} linear infinite; }
.pid-panel-inner { min-height: 0; overflow: hidden; }
.pid-reason-text {
  margin: ${p(9)} 0 0;
  padding: ${p(9)} ${p(12)};
  border-left: 2px solid rgba(20, 20, 24, 0.1);
  border-radius: 0 ${p(8)} ${p(8)} 0;
  background: rgba(20, 20, 24, 0.06);
  font-size: ${p(13)};
  line-height: 1.55;
  color: #5f5f68;
}
.pid-byline {
  display: flex;
  gap: ${p(6)};
  margin: ${p(6)} 0 0;
  font: 400 max(9px, ${p(11)})/1.5 ${mono};
  color: #8c8c94;
}

.pid-cursor {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 3;
  width: ${p(17)};
  height: ${p(20)};
  filter: drop-shadow(0 1px 1px rgba(20, 20, 24, 0.25));
  transform: translate(${p(236)}, ${p(120)});
  animation: pid-cursor ${D} linear infinite;
}

/* flags */
@keyframes pid-flag-review { 0%, 50% { opacity: 1; } 53%, 82% { opacity: 0; } 85%, 100% { opacity: 1; } }
@keyframes pid-flag-ok { 0%, 50% { opacity: 0; } 53%, 82% { opacity: 1; } 85%, 100% { opacity: 0; } }

/* the changes: shown 0-49 %, settled 55-83 %, re-proposed with a sweep 84-96 % */
@keyframes pid-del {
  0%, 49% { max-width: ${p(70)}; margin-right: 0.28em; padding: 0 0.14em; opacity: 1; animation-timing-function: cubic-bezier(.5,0,.2,1); }
  54.5%, 83% { max-width: 0; margin-right: 0; padding: 0; opacity: 0; animation-timing-function: cubic-bezier(.3,0,.2,1); }
  87%, 100% { max-width: ${p(70)}; margin-right: 0.28em; padding: 0 0.14em; opacity: 1; }
}
@keyframes pid-dtint {
  0%, 49% { transform: scaleX(1); }
  54.6%, 86.5% { transform: scaleX(0); animation-timing-function: cubic-bezier(.4,0,.2,1); }
  92%, 100% { transform: scaleX(1); }
}
@keyframes pid-strike {
  0%, 49% { transform: scaleX(1); }
  54.6%, 85% { transform: scaleX(0); animation-timing-function: cubic-bezier(.5,0,.2,1); }
  90%, 100% { transform: scaleX(1); }
}
@keyframes pid-tint-a {
  0%, 50% { transform: scaleX(1); opacity: 1; }
  56%, 83% { transform: scaleX(1); opacity: 0; }
  83.1%, 86% { transform: scaleX(0); opacity: 1; animation-timing-function: cubic-bezier(.4,0,.2,1); }
  91%, 100% { transform: scaleX(1); opacity: 1; }
}
@keyframes pid-tint-b {
  0%, 50% { transform: scaleX(1); opacity: 1; }
  56%, 83% { transform: scaleX(1); opacity: 0; }
  83.1%, 89% { transform: scaleX(0); opacity: 1; animation-timing-function: cubic-bezier(.4,0,.2,1); }
  96%, 100% { transform: scaleX(1); opacity: 1; }
}

/* the row */
@keyframes pid-reason {
  0%, 8% { border-color: rgba(20, 20, 24, 0.16); color: #5f5f68; }
  10%, 20% { border-color: rgba(20, 20, 24, 0.22); color: #141418; }
  24%, 100% { border-color: rgba(20, 20, 24, 0.16); color: #5f5f68; }
}
@keyframes pid-chev {
  0%, 10.4% { transform: rotate(0); animation-timing-function: cubic-bezier(.22,1,.36,1); }
  15%, 77% { transform: rotate(180deg); animation-timing-function: cubic-bezier(.22,1,.36,1); }
  82%, 100% { transform: rotate(0); }
}
@keyframes pid-accept {
  0%, 49.4% { max-width: ${p(90)}; padding: ${p(3)} ${p(10)}; opacity: 1; background: #141418; animation-timing-function: ease-out; }
  50.4% { background: #000; }
  53.5%, 83.5% { max-width: 0; padding: ${p(3)} 0; opacity: 0; border-width: 0; animation-timing-function: cubic-bezier(.3,0,.2,1); }
  86%, 100% { max-width: ${p(90)}; padding: ${p(3)} ${p(10)}; opacity: 1; border-width: 1px; background: #141418; }
}
@keyframes pid-accepted {
  0%, 50.6% { max-width: 0; margin-right: ${p(-12)}; opacity: 0; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  55%, 80% { max-width: ${p(215)}; margin-right: 0; opacity: 1; animation-timing-function: ease-in; }
  83%, 100% { max-width: 0; margin-right: ${p(-12)}; opacity: 0; }
}
@keyframes pid-open {
  0%, 10.4% { grid-template-rows: 0fr; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  17%, 77% { grid-template-rows: 1fr; animation-timing-function: cubic-bezier(.22,1,.36,1); }
  83%, 100% { grid-template-rows: 0fr; }
}

@keyframes pid-cursor {
  0% { transform: translate(${p(240)}, ${p(130)}); animation-timing-function: cubic-bezier(.5,0,.2,1); }
  8% { transform: translate(${p(56)}, ${p(146)}); animation-timing-function: ease-out; }
  9.2% { transform: translate(${p(56)}, ${p(146)}) scale(.86); }
  10.8% { transform: translate(${p(56)}, ${p(146)}) scale(1); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  22%, 36% { transform: translate(${p(215)}, ${p(205)}); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  47% { transform: translate(${p(140)}, ${p(146)}); animation-timing-function: ease-out; }
  48.6% { transform: translate(${p(140)}, ${p(146)}) scale(1); }
  49.6% { transform: translate(${p(140)}, ${p(146)}) scale(.86); }
  51.2% { transform: translate(${p(140)}, ${p(146)}) scale(1); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  60%, 80% { transform: translate(${p(240)}, ${p(190)}); animation-timing-function: cubic-bezier(.5,0,.3,1); }
  94%, 100% { transform: translate(${p(240)}, ${p(130)}); }
}

/* pause off screen; honour reduced motion */
.pid-root, .pid-root * { animation-play-state: paused; }
[data-inview] .pid-root, [data-inview] .pid-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .pid-root *, .pid-root { animation: none !important; } }
`;
