/**
 * CATALOG PREVIEW — Chapter Rail.
 *
 * The real rail beside the real "quiet interface" research note, running by
 * itself on a flat paper ground. 6 s loop: the article scrolls chapter to
 * chapter, the marker travels down the rail with its progress line, the active
 * label takes the ink and the brick-red number, and each chart grows as its
 * chapter arrives; then the page glides back to the top. CSS only.
 */
const CHAPTERS = ["The pause", "Attention", "Waiting", "Language", "Keeping"];

export default function ChapterRailPreview() {
  return (
    <div className="crv-root" aria-hidden="true">
      <style>{CSS}</style>

      <div className="crv-grid">
        <aside className="crv-aside">
          <div className="crv-rail">
            <div className="crv-track">
              <span className="crv-line" />
              <span className="crv-line crv-prog" />
              <span className="crv-marker" />
            </div>
            <ul className="crv-list">
              {CHAPTERS.map((label, i) => (
                <li key={label} className={`crv-li crv-li${i}`}>
                  <span className="crv-no">0{i + 1}</span>
                  <span className="crv-lab">{label}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="crv-foot">
            Field Office
            <br />
            Research note 014
          </p>
        </aside>

        <div className="crv-page">
          <div className="crv-art">
            <header className="crv-mast">
              <p className="crv-kick">Research note 014</p>
              <h1>
                The quiet
                <br />
                interface
              </h1>
              <p className="crv-by">By Mira Chen · 18 min read</p>
            </header>

            <section className="crv-sec">
              <p className="crv-ch">01 · The shape of a pause</p>
              <h2>Most interfaces are afraid of silence.</h2>
              <p>We fill the space between actions with reassurance: spinners, badges, a small green tick.</p>
            </section>

            <section className="crv-sec">
              <p className="crv-ch">02 · Attention has a grain</p>
              <h2>Attention has a grain.</h2>
              <p>Some moments want to be left alone.</p>
              <div className="crv-spec">
                <span style={{ height: "64%" }} />
                <span className="crv-hot" style={{ height: "86%" }} />
                <span style={{ height: "48%" }} />
              </div>
              <p className="crv-cap">Fig. 2 · Three readings, one pause</p>
            </section>

            <section className="crv-sec">
              <p className="crv-ch">03 · Tools that wait</p>
              <h2>Tools that wait for you.</h2>
              <blockquote>The pause is a design material. It has a shape, a weight and a cost.</blockquote>
            </section>

            <section className="crv-sec">
              <p className="crv-ch">04 · A vocabulary for quiet</p>
              <h2>A vocabulary for quiet.</h2>
              <p>Words, weights and gaps that say nothing loudly.</p>
              <div className="crv-strip">
                {[34, 58, 41, 76, 63, 88, 54, 70, 46, 82, 60, 72].map((h, i) => (
                  <i key={i} style={{ height: `${h}%`, animationDelay: `${(i * 0.03).toFixed(2)}s` }} />
                ))}
              </div>
            </section>

            <section className="crv-sec">
              <p className="crv-ch">05 · What we keep</p>
              <h2>What we keep.</h2>
              <ul className="crv-keep">
                <li>A pause that can be left alone</li>
                <li>A cursor that waits</li>
                <li>Small shapes of silence</li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---- generated keyframes ------------------------------------------------ */
const EASE = "cubic-bezier(0.65, 0, 0.2, 1)";
const SEC = 60; // cqw per chapter section
const MAST = 38; // cqw masthead
const PITCH = 10.6; // cqw per rail row

// scroll stops: [start-of-hold, end-of-hold, chapter index]
const stops: [number, number, number][] = [
  [0, 10, 0],
  [17, 30, 1],
  [37, 50, 2],
  [57, 70, 3],
  [77, 88, 4],
  [96, 100, 0],
];
const scrollY = (k: number) => (k === 0 ? 0 : -(MAST + SEC * (k - 1)));
const mk = (value: (k: number) => string) =>
  stops.map(([a, b, k]) => `${a}%,${b}%{${value(k)};animation-timing-function:${EASE}}`).join("");

const scrollFrames = `@keyframes crv-scroll{${mk((k) => `transform:translateY(${scrollY(k)}cqw)`)}}`;
const markerFrames = `@keyframes crv-marker{${mk((k) => `transform:translateY(${(PITCH * k).toFixed(1)}cqw)`)}}`;
const progFrames = `@keyframes crv-prog{${mk((k) => `height:${(1.5 + PITCH * k).toFixed(1)}cqw`)}}`;

const MUTED = "#7b7568";
const INK = "#27231b";
const ACC = "#8a2f27";
// label k is current between these percentages (switch at the middle of each move)
const wins: [number, number][][] = [
  [[0, 13.5], [92, 100]],
  [[13.5, 33.5]],
  [[33.5, 53.5]],
  [[53.5, 73.5]],
  [[73.5, 92]],
];
const labelFrames = wins
  .map((w, k) => {
    const lab: string[] = [];
    const num: string[] = [];
    const on = (c1: string, c2: string, t: string) => ({ l: `color:${c1};transform:${t}`, n: `color:${c2}` });
    const OFF = on(MUTED, MUTED, "none");
    const ON = on(INK, ACC, "translateX(0.6cqw)");
    const pts: [number, typeof ON][] = [];
    // build sorted change points
    const edges: [number, boolean][] = [];
    w.forEach(([a, b]) => {
      edges.push([a, true], [b, false]);
    });
    const first = w[0][0] === 0;
    pts.push([0, first ? ON : OFF]);
    edges
      .sort((x, y) => x[0] - y[0])
      .forEach(([p, st]) => {
        if (p === 0 || p === 100) return;
        pts.push([p - 0.01, st ? OFF : ON]);
        pts.push([p + 1.5, st ? ON : OFF]);
      });
    pts.push([100, w[w.length - 1][1] === 100 ? ON : OFF]);
    pts.forEach(([p, v]) => {
      lab.push(`${p.toFixed(2)}%{${v.l}}`);
      num.push(`${p.toFixed(2)}%{${v.n}}`);
    });
    return (
      `@keyframes crv-l${k}{${lab.join("")}}@keyframes crv-n${k}{${num.join("")}}` +
      `.crv-li${k} .crv-lab{animation:crv-l${k} 6s ease-out infinite}.crv-li${k} .crv-no{animation:crv-n${k} 6s ease-out infinite}`
    );
  })
  .join("\n");

const CSS = `
.crv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: #f4efe3;
  color: ${INK};
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.crv-root *, .crv-root *::before, .crv-root *::after { box-sizing: border-box; }

.crv-grid {
  display: grid;
  grid-template-columns: 31cqw minmax(0, 1fr);
  gap: 5cqw;
  width: 88cqw;
  height: 78cqw;
}

/* the rail */
.crv-aside { display: flex; flex-direction: column; justify-content: space-between; }
.crv-rail { display: grid; grid-template-columns: 5cqw minmax(0, 1fr); column-gap: 1cqw; }
.crv-track { position: relative; width: 5cqw; }
.crv-line { position: absolute; top: 3.5cqw; bottom: 3.5cqw; left: 2.3cqw; width: 1px; background: rgba(35, 32, 24, 0.18); }
.crv-prog { bottom: auto; height: 1.5cqw; background: ${ACC}; animation: crv-prog 6s linear infinite; }
.crv-marker {
  position: absolute;
  top: 5cqw;
  left: 0.8cqw;
  width: 3.3cqw;
  height: 3.3cqw;
  margin-top: -1.65cqw;
  border: 1px solid ${ACC};
  border-radius: 50%;
  background: #f4f0e6;
  box-shadow: 0 0 0 1.2cqw rgba(138, 47, 39, 0.12);
  animation: crv-marker 6s linear infinite;
}
.crv-list { display: grid; gap: 0.6cqw; margin: 0; padding: 0; list-style: none; }
.crv-li { display: flex; align-items: baseline; gap: 2.2cqw; height: 10cqw; padding: 3cqw 1.6cqw 0; line-height: 1.35; }
.crv-no { flex: none; font-family: var(--font-lab-mono, ui-monospace, monospace); font-size: max(9px, 2.6cqw); letter-spacing: 0.06em; color: ${MUTED}; }
.crv-lab { min-width: 0; font-size: max(11px, 3.9cqw); color: ${MUTED}; }
${labelFrames}
.crv-li0 .crv-lab { color: ${INK}; }
.crv-foot {
  margin: 0;
  padding-top: 3cqw;
  border-top: 1px solid rgba(39, 35, 27, 0.14);
  color: #857d6b;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.6cqw);
  letter-spacing: 0.1em;
  line-height: 1.7;
  text-transform: uppercase;
}
${scrollFrames}
${markerFrames}
${progFrames}

/* the reading page */
.crv-page {
  position: relative;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, #000 0, #000 calc(100% - 7cqw), transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0, #000 calc(100% - 7cqw), transparent 100%);
}
.crv-art { animation: crv-scroll 6s linear infinite; will-change: transform; }
.crv-mast { height: ${MAST}cqw; padding-bottom: 5cqw; border-bottom: 1px solid rgba(39, 35, 27, 0.24); }
.crv-kick { margin: 0 0 3.4cqw; color: ${ACC}; font-family: var(--font-lab-mono, ui-monospace, monospace); font-size: max(9px, 2.6cqw); letter-spacing: 0.16em; text-transform: uppercase; }
.crv-mast h1 {
  margin: 0;
  font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
  font-size: 9.4cqw;
  font-weight: 500;
  letter-spacing: -0.055em;
  line-height: 0.92;
}
.crv-by { margin: 4cqw 0 0; color: #807867; font-family: var(--font-lab-mono, ui-monospace, monospace); font-size: max(9px, 2.6cqw); letter-spacing: 0.08em; text-transform: uppercase; }
.crv-sec { height: ${SEC}cqw; padding-top: 6cqw; }
.crv-ch { margin: 0 0 3cqw; color: ${ACC}; font-family: var(--font-lab-mono, ui-monospace, monospace); font-size: max(9px, 2.6cqw); letter-spacing: 0.1em; text-transform: uppercase; }
.crv-sec h2 {
  margin: 0 0 3.4cqw;
  font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
  font-size: 6.2cqw;
  font-weight: 500;
  letter-spacing: -0.035em;
  line-height: 1.06;
}
.crv-sec p:not(.crv-ch):not(.crv-cap) { margin: 0 0 4cqw; color: #3d382d; font-size: max(10px, 3.5cqw); line-height: 1.55; }
.crv-sec blockquote {
  margin: 4cqw 0 0;
  padding: 0.6cqw 0 0.6cqw 3.4cqw;
  border-left: 2px solid ${ACC};
  font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
  font-size: 4.6cqw;
  font-style: italic;
  line-height: 1.35;
}
.crv-spec {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2cqw;
  height: 22cqw;
  padding: 3cqw;
  border: 1px solid rgba(39, 35, 27, 0.16);
  background: #ece5d5;
}
.crv-spec span {
  align-self: end;
  border: 1px solid rgba(39, 35, 27, 0.2);
  background: #f7f2e7;
  transform-origin: bottom;
  transform: scaleY(0);
  animation: crv-spec 6s linear infinite;
}
.crv-spec .crv-hot { background: ${ACC}; animation-delay: 0.08s; }
.crv-spec span:last-child { animation-delay: 0.16s; }
@keyframes crv-spec { 0%, 17% { transform: scaleY(0); animation-timing-function: cubic-bezier(.2,1.1,.3,1); } 24%, 38% { transform: scaleY(1); } 38.01%, 100% { transform: scaleY(0); } }
.crv-cap { margin: 2cqw 0 0 !important; color: #857d6b !important; font-family: var(--font-lab-mono, ui-monospace, monospace); font-size: max(9px, 2.6cqw) !important; letter-spacing: 0.05em; }
.crv-strip {
  display: flex;
  align-items: flex-end;
  gap: 1.1cqw;
  height: 19cqw;
  padding: 3cqw;
  border: 1px solid rgba(39, 35, 27, 0.16);
  background: #ece5d5;
}
.crv-strip i {
  flex: 1;
  min-width: 2px;
  background: ${ACC};
  opacity: 0.78;
  transform-origin: bottom;
  transform: scaleY(0);
  animation: crv-bars 6s linear infinite;
}
.crv-strip i:nth-child(3n) { background: ${INK}; opacity: 0.4; }
@keyframes crv-bars { 0%, 57% { transform: scaleY(0); animation-timing-function: cubic-bezier(.2,1.1,.3,1); } 64%, 78% { transform: scaleY(1); } 78.01%, 100% { transform: scaleY(0); } }
.crv-keep { margin: 4cqw 0 0; padding: 0; list-style: none; border-top: 1px solid rgba(39, 35, 27, 0.16); }
.crv-keep li { position: relative; padding: 2.6cqw 0 2.6cqw 6cqw; border-bottom: 1px solid rgba(39, 35, 27, 0.12); color: #4c4538; font-size: max(10px, 3.4cqw); line-height: 1.4; }
.crv-keep li::before { content: "—"; position: absolute; left: 0; color: ${ACC}; }

/* pause off screen; honour reduced motion */
.crv-root, .crv-root * { animation-play-state: paused; }
[data-inview] .crv-root, [data-inview] .crv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) {
  .crv-root *, .crv-root { animation: none !important; }
  .crv-li0 .crv-no { color: ${ACC}; }
  .crv-spec span, .crv-strip i { transform: none; }
}
`;
