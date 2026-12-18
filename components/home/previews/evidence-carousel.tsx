/**
 * CATALOG PREVIEW — Evidence Carousel.
 *
 * The real carousel, running by itself on a flat ground: a strip of archive
 * plates with the neighbours peeking, a mouse pointer that grabs the strip and
 * drags it, the strip snapping to the next plate, the arrow buttons, caption,
 * rolling 0n/05 count and progress line updating with it. 6 s, seamless: the
 * strip carries a leading and trailing copy so the wrap is invisible. CSS only.
 */
const PLATES = [
  { src: "/archive/topographic-sheet.jpg", pos: "50% 50%", cap: "The traverse laid out on the topographic sheet", meta: "Plate 01" },
  { src: "/archive/north-face-camp.jpg", pos: "50% 64%", cap: "Reconnaissance camp below the north face, 1921", meta: "Plate 02" },
  { src: "/archive/field-book.jpg", pos: "50% 50%", cap: "Field-book pages describing the core samples", meta: "Plate 03" },
  { src: "/archive/street-survey-1912.jpg", pos: "50% 55%", cap: "Level and staff on a street survey, 1912", meta: "Plate 04" },
  { src: "/archive/formation-outcrop.jpg", pos: "50% 42%", cap: "Outcrop at the formation contact", meta: "Plate 05" },
];

// strip order: copy of the last plate, the five plates, copy of the first, copy of the second
const STRIP = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ i, plate: PLATES[(i + 4) % 5] }));

export default function EvidenceCarouselPreview() {
  return (
    <div className="ecv-root" aria-hidden="true">
      <style>{CSS}</style>

      <div className="ecv-stage">
        <div className="ecv-view">
          <ul className="ecv-track">
            {STRIP.map(({ i, plate }) => {
              const w = (i - 1 + 5) % 5; // which step this slide is active in
              const animated = i >= 1 && i <= 6;
              return (
                <li
                  key={i}
                  className={`ecv-slide${animated ? " ecv-slide-live" : ""}`}
                  style={animated ? { animationDelay: `-${(6 - 1.2 * w).toFixed(1)}s` } : undefined}
                >
                  <div className="ecv-media">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local archive scan, fixed frame */}
                    <img src={plate.src} alt="" style={{ objectPosition: plate.pos }} />
                  </div>
                </li>
              );
            })}
          </ul>

          {/* a mouse pointer grabs the strip and drags it */}
          <svg className="ecv-cursor" viewBox="0 0 20 24">
            <path
              d="M3 2 3 18.5 7.4 14.6 10.2 21 13 19.8 10.3 13.5 16 13.2Z"
              fill="#141418"
              stroke="#fbfbfa"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="ecv-bar">
          <div className="ecv-controls">
            <span className="ecv-btn">←</span>
            <span className="ecv-btn">→</span>
          </div>
          <p className="ecv-count">
            <span className="ecv-now">
              <span className="ecv-stack">
                {["01", "02", "03", "04", "05", "01"].map((n, i) => (
                  <span key={i}>{n}</span>
                ))}
              </span>
            </span>
            <span className="ecv-sep">/05</span>
          </p>
        </div>

        <div className="ecv-caps">
          {PLATES.map((plate, c) => (
            <p
              key={plate.meta}
              className="ecv-cap"
              style={{ animationDelay: `-${(6 - 1.2 * c).toFixed(1)}s` }}
            >
              <span className="ecv-cap-text">{plate.cap}</span>
              <span className="ecv-cap-meta">{plate.meta}</span>
            </p>
          ))}
        </div>

        <div className="ecv-progress">
          <span />
        </div>
      </div>
    </div>
  );
}

/* ---- generated keyframes ------------------------------------------------ */
const PITCH = 78; // slide 74cqw + 4cqw gap
const DRAG = 24; // cqw the strip follows the pointer before it snaps
const DRAG_EASE = "cubic-bezier(0.3, 0.1, 0.5, 1)";
const SNAP_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const trackFrames = (() => {
  const pts: string[] = ["0%{transform:translateX(0)}"];
  for (let k = 0; k < 5; k++) {
    const b = k * 20;
    pts.push(`${b + 3}%{transform:translateX(${-PITCH * k}cqw);animation-timing-function:${DRAG_EASE}}`);
    pts.push(`${b + 6}%{transform:translateX(${-(PITCH * k + DRAG)}cqw);animation-timing-function:${SNAP_EASE}}`);
    pts.push(`${b + 12}%{transform:translateX(${-PITCH * (k + 1)}cqw)}`);
  }
  pts.push(`100%{transform:translateX(${-PITCH * 5}cqw)}`);
  return pts.join("");
})();

const cursorFrames = (() => {
  const pts: string[] = [];
  for (let k = 0; k < 5; k++) {
    const b = k * 20;
    pts.push(`${b}%{opacity:0;transform:translate(4cqw,3cqw) scale(1);animation-timing-function:ease-out}`);
    pts.push(`${b + 2}%{opacity:1;transform:translate(0,0) scale(1);animation-timing-function:ease-in-out}`);
    pts.push(`${b + 3}%{opacity:1;transform:translate(0,0) scale(0.86);animation-timing-function:${DRAG_EASE}}`);
    pts.push(`${b + 6}%{opacity:1;transform:translate(-${DRAG}cqw,0) scale(0.86);animation-timing-function:ease-out}`);
    pts.push(`${b + 7}%{opacity:1;transform:translate(-${DRAG}cqw,0) scale(1);animation-timing-function:ease-in}`);
    pts.push(`${b + 9.5}%{opacity:0;transform:translate(-${DRAG + 3}cqw,1cqw) scale(1)}`);
  }
  pts.push("100%{opacity:0;transform:translate(4cqw,3cqw) scale(1)}");
  return pts.join("");
})();

const stackFrames = (() => {
  const pts: string[] = ["0%{transform:translateY(0)}"];
  for (let k = 0; k < 5; k++) {
    const b = k * 20;
    pts.push(`${b + 6}%{transform:translateY(${(-1.3 * k).toFixed(1)}em);animation-timing-function:${SNAP_EASE}}`);
    pts.push(`${b + 12}%{transform:translateY(${(-1.3 * (k + 1)).toFixed(1)}em)}`);
  }
  pts.push(`100%{transform:translateY(${(-1.3 * 5).toFixed(1)}em)}`);
  return pts.join("");
})();

const progressFrames = (() => {
  const val = (k: number) => (k < 5 ? (k + 1) / 5 : 0.2);
  const pts: string[] = [`0%{transform:scaleX(0.2)}`];
  for (let k = 0; k < 5; k++) {
    const b = k * 20;
    pts.push(`${b + 6}%{transform:scaleX(${val(k)});animation-timing-function:${SNAP_EASE}}`);
    pts.push(`${b + 12}%{transform:scaleX(${val(k + 1)})}`);
  }
  pts.push("100%{transform:scaleX(0.2)}");
  return pts.join("");
})();

const CSS = `
.ecv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #fbfbfa;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.ecv-root *, .ecv-root *::before, .ecv-root *::after { box-sizing: border-box; }

.ecv-stage {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

/* the strip: a leading and trailing copy keep the wrap invisible */
.ecv-view { position: relative; }
.ecv-track {
  display: flex;
  gap: 4cqw;
  width: max-content;
  margin: 0 0 0 -65cqw;
  padding: 0;
  list-style: none;
  animation: ecv-track 6s linear infinite;
  will-change: transform;
}
@keyframes ecv-track { ${trackFrames} }

.ecv-slide { flex: 0 0 74cqw; width: 74cqw; opacity: 0.45; }
.ecv-slide-live { animation: ecv-op 6s ease-in-out infinite; }
@keyframes ecv-op {
  0%, 3% { opacity: 1; }
  9%, 86% { opacity: 0.45; }
  92%, 100% { opacity: 1; }
}
.ecv-media {
  aspect-ratio: 3 / 2;
  overflow: hidden;
  border-radius: 3.6cqw;
  border: 1px solid rgba(20, 20, 24, 0.07);
  background: #ededeb;
}
.ecv-media img { display: block; width: 100%; height: 100%; max-width: none; object-fit: cover; }

.ecv-cursor {
  position: absolute;
  left: 58cqw;
  top: 21cqw;
  width: 7cqw;
  height: 8.4cqw;
  overflow: visible;
  opacity: 0;
  filter: drop-shadow(0.3cqw 0.5cqw 0 rgba(20, 20, 24, 0.22));
  animation: ecv-cursor 6s linear infinite;
}
@keyframes ecv-cursor { ${cursorFrames} }

/* controls, count, caption, progress — aligned to the active plate */
.ecv-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 5cqw 13cqw 0;
}
.ecv-controls { display: flex; gap: 1.8cqw; }
.ecv-btn {
  display: grid;
  place-items: center;
  width: 10cqw;
  height: 10cqw;
  border: 1px solid rgba(20, 20, 24, 0.14);
  border-radius: 50%;
  background: #fff;
  font-size: max(11px, 3.6cqw);
  line-height: 1;
}
.ecv-count {
  display: flex;
  align-items: baseline;
  gap: 0.9cqw;
  margin: 0;
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(10px, 3.5cqw);
  letter-spacing: 0.05em;
  color: #62626a;
}
.ecv-now { display: block; height: 1.3em; overflow: hidden; color: #141418; }
.ecv-stack { display: block; animation: ecv-stack 6s linear infinite; }
.ecv-stack span { display: block; height: 1.3em; line-height: 1.3em; }
@keyframes ecv-stack { ${stackFrames} }
.ecv-sep { opacity: 0.7; }

.ecv-caps { position: relative; height: 16cqw; margin: 3.4cqw 13cqw 0; }
.ecv-cap {
  position: absolute;
  inset: 0 0 auto;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 1.1cqw;
  opacity: 0;
  animation: ecv-cap 6s ease-in-out infinite;
}
.ecv-cap-text { font-size: max(11px, 4.1cqw); line-height: 1.28; letter-spacing: -0.01em; color: #141418; }
.ecv-cap-meta {
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.9cqw);
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #62626a;
}
@keyframes ecv-cap {
  0%, 3% { opacity: 1; transform: none; }
  7% { opacity: 0; transform: translateY(-1.8cqw); }
  7.01%, 89% { opacity: 0; transform: translateY(1.8cqw); }
  95%, 100% { opacity: 1; transform: none; }
}

.ecv-progress {
  height: 2px;
  margin: 3cqw 13cqw 0;
  border-radius: 2px;
  background: rgba(20, 20, 24, 0.07);
  overflow: hidden;
}
.ecv-progress span {
  display: block;
  height: 100%;
  background: #141418;
  transform-origin: left center;
  transform: scaleX(0.2);
  animation: ecv-progress 6s linear infinite;
}
@keyframes ecv-progress { ${progressFrames} }

/* pause off screen; honour reduced motion */
.ecv-root, .ecv-root * { animation-play-state: paused; }
[data-inview] .ecv-root, [data-inview] .ecv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) {
  .ecv-root *, .ecv-root { animation: none !important; }
  .ecv-cap:first-child { opacity: 1; }
  .ecv-slide:nth-child(2) { opacity: 1; }
}
`;
