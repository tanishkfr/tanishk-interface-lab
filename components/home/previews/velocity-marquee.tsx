/**
 * CARD PREVIEW — Velocity Marquee.
 *
 * The component as the demo shows it: a band with a row of big words
 * and a row of topic chips, moving in opposite directions. Every 6 s a
 * scroll flick arrives (a slim scrollbar thumb appears and drops): both
 * rows surge and lean into the motion with a synchronised skew, then
 * settle. Pure CSS: translateX loops that travel exactly one list width,
 * so the wrap is invisible, on a speed curve whose slopes match the
 * resting pace, so the surge eases up and back down without a jolt.
 */

const CSS = `
.vmp-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: #f3f1e8;
  color: #252620;
  font-family: var(--font-lab-sans, ui-sans-serif, system-ui, sans-serif);
}

.vmp-band {
  padding: 5cqw 0 5.6cqw;
  border-block: 1px solid #252620;
  background: #f3f1e8;
}

.vmp-row { overflow: hidden; }
.vmp-row + .vmp-row { margin-top: 4cqw; }

.vmp-skew { will-change: transform; }

.vmp-track {
  display: flex;
  width: max-content;
  will-change: transform;
}

.vmp-list {
  display: flex;
  flex: none;
  align-items: center;
  margin: 0;
  padding: 0;
  list-style: none;
}

.vmp-list li { flex: none; }

.vmp-word {
  display: inline-flex;
  align-items: center;
  margin-right: 13cqw;
  padding-block: 0.6cqw;
  font-size: 18.5cqw;
  font-weight: 800;
  letter-spacing: -0.055em;
  line-height: 1.04;
  white-space: nowrap;
}

.vmp-star {
  width: 8.8cqw;
  height: 8.8cqw;
  margin-left: 6.5cqw;
  fill: #e5e94b;
  stroke: #252620;
  stroke-width: 1.6;
  stroke-linejoin: round;
}

.vmp-chip {
  display: block;
  margin-right: 3.4cqw;
  padding: 2.4cqw 5.4cqw 2.7cqw;
  border: 1px solid #252620;
  border-radius: 99px;
  box-shadow: 0.7cqw 0.7cqw 0 #252620;
  font-size: max(9px, 4.9cqw);
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.2;
  white-space: nowrap;
}

.vmp-row--chips { padding: 0 1cqw 1cqw 0; }

.vmp-row--words .vmp-skew { animation: vmp-skew-a 6s infinite; }
.vmp-row--words .vmp-track { animation: vmp-slide-a 6s infinite; }
.vmp-row--chips .vmp-skew { animation: vmp-skew-b 6s infinite; }
.vmp-row--chips .vmp-track { animation: vmp-slide-b 6s infinite; }

/* The cue: an overlay scrollbar thumb that appears while the flick lands. */
.vmp-thumb {
  position: absolute;
  right: 1.8cqw;
  top: 9cqw;
  width: 1.3cqw;
  height: 17cqw;
  border-radius: 99px;
  background: #252620;
  opacity: 0;
  animation: vmp-thumb 6s infinite;
}

/* One list width = 50% of the track. Slopes at the surge edges equal
   the resting slope, so speed eases up and back down with no jolt. */
@keyframes vmp-slide-a {
  0%   { transform: translateX(0); animation-timing-function: linear; }
  36%  { transform: translateX(-10.08%); animation-timing-function: cubic-bezier(0.42, 0.0919, 0.58, 0.9081); }
  58%  { transform: translateX(-38.24%); animation-timing-function: linear; }
  100% { transform: translateX(-50%); }
}

@keyframes vmp-slide-b {
  0%   { transform: translateX(-50%); animation-timing-function: linear; }
  36%  { transform: translateX(-39.92%); animation-timing-function: cubic-bezier(0.42, 0.0919, 0.58, 0.9081); }
  58%  { transform: translateX(-11.76%); animation-timing-function: linear; }
  100% { transform: translateX(0); }
}

@keyframes vmp-skew-a {
  0%, 34%   { transform: skewX(0deg); animation-timing-function: ease-in-out; }
  47%       { transform: skewX(10deg); animation-timing-function: ease-in-out; }
  62%, 100% { transform: skewX(0deg); }
}

@keyframes vmp-skew-b {
  0%, 34%   { transform: skewX(0deg); animation-timing-function: ease-in-out; }
  47%       { transform: skewX(-10deg); animation-timing-function: ease-in-out; }
  62%, 100% { transform: skewX(0deg); }
}

@keyframes vmp-thumb {
  0%, 28%   { opacity: 0; transform: translateY(0); animation-timing-function: ease-out; }
  34%       { opacity: 1; transform: translateY(0); animation-timing-function: ease-in-out; }
  52%       { opacity: 1; transform: translateY(58cqw); animation-timing-function: ease-out; }
  62%       { opacity: 0; transform: translateY(62cqw); }
  62.1%, 100% { opacity: 0; transform: translateY(0); }
}

.vmp-root, .vmp-root * { animation-play-state: paused; }
[data-inview] .vmp-root, [data-inview] .vmp-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) {
  .vmp-root *, .vmp-root { animation: none !important; }
}
`;

const WORDS = ["Slow down", "Speed up", "Look closer", "Keep going"];

const CHIPS = [
  { label: "Longform", tone: "#dcd4f1" },
  { label: "Field notes", tone: "#d3e8df" },
  { label: "Maps", tone: "#f1c7b9" },
  { label: "Interviews", tone: "#cad9e8" },
  { label: "Essays", tone: "#e1e7bb" },
  { label: "Letters", tone: "#f9c8b6" },
];

function Star() {
  return (
    <svg className="vmp-star" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 1.5 14.6 9.4 22.5 12 14.6 14.6 12 22.5 9.4 14.6 1.5 12 9.4 9.4Z" />
    </svg>
  );
}

export default function VelocityMarqueePreview() {
  return (
    <div className="vmp-root">
      <style>{CSS}</style>
      <div className="vmp-band" aria-hidden="true">
        <div className="vmp-row vmp-row--words">
          <div className="vmp-skew">
            <div className="vmp-track">
              {[0, 1].map((copy) => (
                <ul className="vmp-list" key={copy}>
                  {WORDS.map((word) => (
                    <li key={word}>
                      <span className="vmp-word">
                        {word}
                        <Star />
                      </span>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </div>
        <div className="vmp-row vmp-row--chips">
          <div className="vmp-skew">
            <div className="vmp-track">
              {[0, 1].map((copy) => (
                <ul className="vmp-list" key={copy}>
                  {CHIPS.map((chip) => (
                    <li key={chip.label}>
                      <span className="vmp-chip" style={{ background: chip.tone }}>
                        {chip.label}
                      </span>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </div>
      </div>
      <span className="vmp-thumb" aria-hidden="true" />
    </div>
  );
}
