/**
 * CATALOG PREVIEW — Scramble Text.
 * The component's own headline look, running by itself: three phrases decode
 * from glyph soup left to right, and each character flashes the acid
 * highlight as it locks in. Pure CSS: every character is a cell with its own
 * staggered delay on a shared 6 s timeline, and the soup is a stepped strip
 * of glyphs.
 */

const PHRASES = [
  ["Small", "details."],
  ["Lasting", "marks."],
  ["Made to", "move."],
];

const SOUP = "#/<>[]{}*+=?01ABXZ$%&@~^";
const WINDOW = 2; // seconds per phrase
const FIRST_LOCK = 0.3; // seconds into a phrase before the first lock
const GAP = 0.07; // seconds between locks
const LOCK_AT = 0.6; // where the lock sits on a cell's own 6 s timeline

function soupFor(seed: number) {
  const out: string[] = [];
  for (let j = 0; j < 8; j += 1) {
    out.push(SOUP[(seed * 7 + j * 5 + (seed % 3) * j) % SOUP.length]);
  }
  return out;
}

export default function ScrambleTextPreview() {
  return (
    <div className="scv-root" aria-hidden="true">
      <style>{CSS}</style>

      <div className="scv-stage">
        {PHRASES.map((lines, k) => {
          let index = 0;
          const base = k * WINDOW;
          return (
            <p
              key={k}
              className={`scv-phrase scv-p${k}`}
              style={{ "--d": `${base}s` } as React.CSSProperties}
            >
              {lines.map((line, lineIndex) => (
                <span className="scv-line" key={lineIndex}>
                  {line.split(" ").map((word, wordIndex, words) => (
                    <span className="scv-word" key={wordIndex}>
                      {Array.from(word).map((char, charIndex) => {
                        const i = index++;
                        const delay = base - LOCK_AT + FIRST_LOCK + i * GAP;
                        return (
                          <span
                            className="scv-c"
                            key={charIndex}
                            style={
                              {
                                "--dl": `${delay.toFixed(2)}s`,
                                "--ro": `${-(i * 37)}ms`,
                              } as React.CSSProperties
                            }
                          >
                            <span className="scv-fl" />
                            <span className="scv-r">{char}</span>
                            <span className="scv-soup">
                              <span className="scv-strip">
                                {soupFor(i + k * 5).map((glyph, g) => (
                                  <b key={g}>{glyph}</b>
                                ))}
                              </span>
                            </span>
                          </span>
                        );
                      })}
                      {wordIndex < words.length - 1 ? (
                        <span className="scv-sp"> </span>
                      ) : null}
                    </span>
                  ))}
                </span>
              ))}
            </p>
          );
        })}
      </div>
    </div>
  );
}

const CSS = `
.scv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #dcd4f1;
  color: #252620;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.scv-root *, .scv-root *::before, .scv-root *::after { box-sizing: border-box; }

.scv-stage {
  position: absolute;
  inset: 0;
}

.scv-phrase {
  position: absolute;
  inset: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 0 8cqw;
  font-size: 21cqw;
  font-weight: 800;
  line-height: 0.95;
  letter-spacing: -0.055em;
  opacity: 0;
  animation: scv-block 6s linear infinite;
  animation-delay: var(--d);
  animation-fill-mode: both;
}
.scv-p0 { opacity: 1; animation-name: scv-block0; }

@keyframes scv-block0 {
  0%, 32.5% { opacity: 1; }
  33.3%, 100% { opacity: 0; }
}
@keyframes scv-block {
  0% { opacity: 0; }
  0.6%, 32.5% { opacity: 1; }
  33.3%, 100% { opacity: 0; }
}

.scv-line { display: block; white-space: nowrap; }
.scv-word { display: inline-block; white-space: nowrap; }
.scv-sp { display: inline-block; width: 0.22em; }

/* a character cell: the real glyph reserves the width, the soup overlays */
.scv-c {
  position: relative;
  display: inline-block;
  height: 0.95em;
  line-height: 0.95;
}
.scv-r {
  display: inline-block;
  position: relative;
  z-index: 1;
  animation: scv-real 6s linear infinite;
  animation-delay: var(--dl);
  animation-fill-mode: both;
}
.scv-fl {
  position: absolute;
  left: -0.02em; right: -0.02em; top: 0.06em; bottom: 0;
  background: #e5e94b;
  opacity: 0;
  animation: scv-flash 6s linear infinite;
  animation-delay: var(--dl);
  animation-fill-mode: both;
}
.scv-soup {
  position: absolute;
  top: 0; bottom: 0; left: -0.25em; right: -0.25em;
  overflow: hidden;
  color: rgba(37, 38, 32, 0.42);
  font-weight: 700;
  animation: scv-soup 6s linear infinite;
  animation-delay: var(--dl);
  animation-fill-mode: both;
}
.scv-strip {
  display: block;
  animation: scv-roll 0.56s steps(8, end) infinite;
  animation-delay: var(--ro);
}
.scv-strip b {
  display: block;
  height: 0.95em;
  line-height: 0.95;
  text-align: center;
  font-weight: inherit;
}

@keyframes scv-roll { to { transform: translateY(-100%); } }

/* shared cell timeline: soup until 0.6 s, locked + flash, hold, soup again */
@keyframes scv-real {
  0%, 9.9% { opacity: 0; }
  10%, 39.5% { opacity: 1; }
  40%, 100% { opacity: 0; }
}
@keyframes scv-flash {
  0%, 9.9% { opacity: 0; }
  10%, 14.5% { opacity: 1; }
  18%, 100% { opacity: 0; }
}
@keyframes scv-soup {
  0%, 9.9% { opacity: 1; }
  10%, 39.5% { opacity: 0; }
  40%, 100% { opacity: 1; }
}

/* pause off screen; honour reduced motion */
.scv-root, .scv-root * { animation-play-state: paused; }
[data-inview] .scv-root, [data-inview] .scv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .scv-root *, .scv-root { animation: none !important; } }
`;
