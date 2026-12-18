/**
 * CATALOG PREVIEW — Adaptive Composer.
 * The real composer (capture field + structure card), typing a sentence by
 * itself: the intent chip appears, then the parsed rows spring in one by one
 * as each phrase is recognised. It files, clears and loops.
 * CSS only, 6 s, seamless.
 */

const SENTENCE = "review the deck with Ana on tue 2pm for 45m";
const CHARS = Array.from(SENTENCE);

const START = 7; // first character lands here (percent of the loop)
const PER = 0.85; // percent per character
const HIDE = 88; // everything clears from here
const fx = (n: number) => Number(n.toFixed(3));
const at = (i: number) => fx(START + i * PER);

function charKf() {
  let css = "";
  CHARS.forEach((_, i) => {
    const p = at(i);
    css += `@keyframes acv-c${i}{0%,${p}%{opacity:0}${fx(p + 0.01)}%,${HIDE}%{opacity:1}${HIDE + 0.5}%,100%{opacity:0}}`;
    const next = i === CHARS.length - 1 ? HIDE : at(i + 1);
    css += `@keyframes acv-k${i}{0%,${p}%{opacity:0}${fx(p + 0.01)}%,${next}%{opacity:1}${fx(next + 0.01)}%,100%{opacity:0}}`;
  });
  css += `@keyframes acv-k-start{0%,${START}%{opacity:1}${fx(START + 0.01)}%,100%{opacity:0}}`;
  return css;
}

const POP = "cubic-bezier(.3,1.6,.5,1)";

function popKf(name: string, t: number, rise: string) {
  return `@keyframes ${name}{0%,${t}%{opacity:0;transform:${rise} scale(.94);animation-timing-function:${POP}}${fx(t + 3.4)}%{opacity:1;transform:none}${HIDE}%{opacity:1;transform:none;animation-timing-function:ease-in}${HIDE + 4}%,100%{opacity:0;transform:translateY(-.6cqw)}}`;
}

// when each piece is recognised
const CHIP_AT = fx(START + 19 * PER); // "…with"
const ROW_AT = [fx(START + 14 * PER), fx(START + 35 * PER), fx(START + 40 * PER), fx(START + 43 * PER)];

const CSS = `
.acv-root{container-type:inline-size;width:100%;height:100%;overflow:hidden;background:#dcd4f1}
.acv-stage{display:flex;height:100%;flex-direction:column;align-items:center;justify-content:center;gap:2.8cqw;font-family:var(--font-lab-sans),system-ui,sans-serif;color:#141418}
.acv-field{width:84cqw;padding:3.4cqw 4.6cqw 3cqw;border:1px solid #4f27e0;border-radius:4.2cqw;background:#fff;box-shadow:0 0 0 1cqw rgb(79 39 224 / .14),2cqw 2cqw 0 #252620}
.acv-head{display:flex;align-items:center;justify-content:space-between;min-height:5.6cqw}
.acv-mono{font-family:var(--font-lab-mono),ui-monospace,monospace;font-size:max(9px,2.9cqw);line-height:1;letter-spacing:.12em;text-transform:uppercase}
.acv-label{color:#606068}
.acv-intent{padding:1.2cqw 3cqw;border-radius:99px;background:rgb(79 39 224 / .1);color:#32119c;opacity:0;animation:acv-intent 6s infinite}
.acv-text{position:relative;margin:2cqw 0 0;height:13.8cqw;font-size:4.6cqw;font-weight:500;line-height:1.5;letter-spacing:-.012em}
.acv-ch{position:relative;opacity:0;animation-duration:6s;animation-iteration-count:infinite}
.acv-cr{position:absolute;right:-.34cqw;top:.9cqw;bottom:.9cqw;width:.55cqw;border-radius:1px;background:#4f27e0;opacity:0;animation-duration:6s;animation-iteration-count:infinite}
.acv-start{position:relative;display:inline-block;width:0;height:1em}
.acv-start .acv-cr{right:auto;left:0;top:-.2cqw;bottom:-.2cqw;animation-name:acv-k-start}
.acv-foot{display:flex;align-items:center;justify-content:space-between;margin-top:2.4cqw;color:#606068}
.acv-keys{letter-spacing:.06em;animation:acv-keys 6s infinite}
.acv-shell{width:84cqw;padding:3.2cqw 4.6cqw 3.4cqw;border:1px solid rgb(20 20 24 / .14);border-radius:3.6cqw;background:#f7f7f6;opacity:0;animation:acv-shell 6s infinite}
.acv-summary{margin:0 0 2.4cqw;color:#32119c}
.acv-grid{display:grid;gap:1.9cqw;margin:0}
.acv-row{display:grid;grid-template-columns:19cqw minmax(0,1fr);gap:2.4cqw;align-items:baseline;opacity:0}
.acv-row dt{margin:0;color:#606068}
.acv-row dd{margin:0;font-size:max(9px,3.9cqw);font-weight:500;letter-spacing:-.01em}
${charKf()}
@keyframes acv-intent{0%,${CHIP_AT}%{opacity:0;transform:scale(.7);animation-timing-function:${POP}}${fx(CHIP_AT + 3)}%{opacity:1;transform:none}${HIDE}%{opacity:1;animation-timing-function:ease-in}${HIDE + 4}%,100%{opacity:0;transform:scale(.9)}}
@keyframes acv-shell{0%,${fx(ROW_AT[0] - 2)}%{opacity:0;transform:translateY(2.4cqw)}${fx(ROW_AT[0] + 1.5)}%{opacity:1;transform:none}${HIDE}%{opacity:1;transform:none}${HIDE + 4}%,100%{opacity:0;transform:translateY(-.6cqw)}}
@keyframes acv-keys{0%,${HIDE - 12}%{color:#606068;transform:none}${HIDE - 10}%{color:#32119c;transform:scale(1.18)}${HIDE - 7}%,${HIDE}%{color:#32119c;transform:none}${HIDE + 4}%,100%{color:#606068}}
${ROW_AT.map((t, i) => popKf(`acv-r${i}`, t, "translateY(2.4cqw)")).join("\n")}
${ROW_AT.map((_, i) => `.acv-r${i}{animation:acv-r${i} 6s infinite}`).join("")}
.acv-root, .acv-root * { animation-play-state: paused; }
[data-inview] .acv-root, [data-inview] .acv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .acv-root *, .acv-root { animation: none !important; } .acv-ch,.acv-row,.acv-intent,.acv-shell{opacity:1} }
`;

export default function AdaptiveComposerPreview() {
  return (
    <div className="acv-root">
      <style>{CSS}</style>
      <div className="acv-stage">
        <div className="acv-field">
          <div className="acv-head">
            <span className="acv-mono acv-label">Capture</span>
            <span className="acv-mono acv-intent">Meeting</span>
          </div>
          <p className="acv-text" aria-hidden="true">
            <span className="acv-start">
              <i className="acv-cr" />
            </span>
            {CHARS.map((c, i) => (
              <span key={i} className="acv-ch" style={{ animationName: `acv-c${i}` }}>
                {c}
                <i className="acv-cr" style={{ animationName: `acv-k${i}` }} />
              </span>
            ))}
          </p>
          <div className="acv-foot acv-mono">
            <span className="acv-keys">↵ to file</span>
            <span>esc to clear</span>
          </div>
        </div>

        <div className="acv-shell" aria-hidden="true">
          <p className="acv-summary acv-mono">Read as a meeting</p>
          <dl className="acv-grid">
            <div className="acv-row acv-r0">
              <dt className="acv-mono">Title</dt>
              <dd>Review the deck with Ana</dd>
            </div>
            <div className="acv-row acv-r1">
              <dt className="acv-mono">Day</dt>
              <dd>Tuesday</dd>
            </div>
            <div className="acv-row acv-r2">
              <dt className="acv-mono">Time</dt>
              <dd>14:00</dd>
            </div>
            <div className="acv-row acv-r3">
              <dt className="acv-mono">Duration</dt>
              <dd>45 min</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
