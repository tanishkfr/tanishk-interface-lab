/**
 * CATALOG PREVIEW — Continuity Tabs.
 *
 * The real Northstar settings card running by itself on a flat ground. 6 s
 * loop: the selection surface glides Overview → Activity → Prefs → Access and
 * back, each panel slides and cross-fades in as the one before leaves, the
 * stat numbers count up on arrival and a switch flips in Prefs. CSS only.
 */
const TABS = ["Overview", "Activity", "Prefs", "Access"];

export default function ContinuityTabsPreview() {
  return (
    <div className="ctv-root" aria-hidden="true">
      <style>{CSS}</style>

      <div className="ctv-shell">
        <div className="ctv-head">
          <span className="ctv-mark">N</span>
          <div>
            <p className="ctv-kick">Northstar Studio</p>
            <p className="ctv-title">Settings</p>
          </div>
          <span className="ctv-badge">Team</span>
        </div>

        <div className="ctv-tabs">
          <span className="ctv-ind" />
          {TABS.map((t, i) => (
            <span key={t} className={`ctv-tab ctv-tab${i}`}>
              {t}
            </span>
          ))}
        </div>

        <div className="ctv-view">
          {/* Overview */}
          <div className="ctv-panel ctv-p0">
            <div className="ctv-stats">
              <div>
                <span>Projects</span>
                <strong className="ctv-num ctv-n-a" />
                <small>3 in review</small>
              </div>
              <div>
                <span>Members</span>
                <strong className="ctv-num ctv-n-b" />
                <small>2 guests</small>
              </div>
              <div>
                <span>Storage</span>
                <strong className="ctv-num ctv-n-c ctv-pct" />
                <small>124 GB of 200</small>
              </div>
            </div>
            <p className="ctv-lede">
              Northstar is the shared studio for the Harbor identity and the Atlas research programme.
            </p>
          </div>

          {/* Activity */}
          <div className="ctv-panel ctv-p1">
            <div className="ctv-ph">
              <h3>Recent activity</h3>
              <span className="ctv-count ctv-num ctv-n-d" />
            </div>
            <ol className="ctv-feed">
              {[
                ["M", "Mira Chen", "moved Atlas to Review", "12m", ""],
                ["Y", "You", "changed the workspace icon", "48m", "ink"],
                ["J", "Jon Bell", "invited 2 collaborators", "1d", "clay"],
              ].map(([ini, who, what, when, tone], i) => (
                <li key={who} className="ctv-ra" style={{ animationDelay: `${i * 0.09}s` }}>
                  <span className="ctv-av" data-tone={tone}>
                    {ini}
                  </span>
                  <p>
                    <strong>{who}</strong> {what}
                  </p>
                  <time>{when}</time>
                </li>
              ))}
            </ol>
          </div>

          {/* Prefs */}
          <div className="ctv-panel ctv-p2">
            <div className="ctv-ph ctv-ph-col">
              <h3>Workspace preferences</h3>
              <p>Small defaults, applied to everyone.</p>
            </div>
            <div className="ctv-rows">
              <div className="ctv-row ctv-rp" style={{ animationDelay: "0s" }}>
                <span>
                  <strong>Friday digest</strong>
                  <small>A short summary, sent at 16:00.</small>
                </span>
                <span className="ctv-sw ctv-sw-on" />
              </div>
              <div className="ctv-row ctv-rp" style={{ animationDelay: "0.09s" }}>
                <span>
                  <strong>Mention alerts</strong>
                  <small>Tell me when my name is written.</small>
                </span>
                <span className="ctv-sw ctv-sw-flip" />
              </div>
            </div>
          </div>

          {/* Access */}
          <div className="ctv-panel ctv-p3">
            <div className="ctv-ph">
              <h3>Members</h3>
              <span className="ctv-count ctv-num ctv-n-e" />
            </div>
            <ul className="ctv-feed ctv-people">
              {[
                ["M", "Mira Chen", "Owner", ""],
                ["J", "Jon Bell", "Editor", "clay"],
                ["A", "Ari Soto", "Viewer", "moss"],
              ].map(([ini, who, role, tone], i) => (
                <li key={who} className="ctv-rx" style={{ animationDelay: `${i * 0.09}s` }}>
                  <span className="ctv-av" data-tone={tone}>
                    {ini}
                  </span>
                  <p>
                    <strong>{who}</strong>
                  </p>
                  <span className="ctv-role">{role} ▾</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---- generated keyframes ------------------------------------------------ */
const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const G = 0.6; // gap between tabs, cqw
const at = (k: number) => `transform:translateX(calc(${k * 100}% + ${(k * G).toFixed(1)}cqw))`;

const indFrames = `@keyframes ctv-ind{
0%,20%{${at(0)};animation-timing-function:${EASE}}
25%,44%{${at(1)};animation-timing-function:${EASE}}
49%,68%{${at(2)};animation-timing-function:${EASE}}
73%,92%{${at(3)};animation-timing-function:${EASE}}
98%,100%{${at(0)}}
}`;

const INK = "#1d2026";
const MUTED = "#6b6f78";
const labelFrames = [
  ["ctv-t0", `0%,21%{color:${INK}}23%,93%{color:${MUTED}}96%,100%{color:${INK}}`],
  ["ctv-t1", `0%,21%{color:${MUTED}}24%,45%{color:${INK}}47%,100%{color:${MUTED}}`],
  ["ctv-t2", `0%,45%{color:${MUTED}}48%,69%{color:${INK}}71%,100%{color:${MUTED}}`],
  ["ctv-t3", `0%,69%{color:${MUTED}}72%,92%{color:${INK}}94%,100%{color:${MUTED}}`],
]
  .map(([n, b]) => `@keyframes ${n}{${b}}.${n.replace("ctv-t", "ctv-tab")}{animation:${n} 6s linear infinite}`)
  .join("\n");

const HID_L = "opacity:0;transform:translateX(-5cqw)";
const HID_R = "opacity:0;transform:translateX(5cqw)";
const SHOW = "opacity:1;transform:none";
const panelFrames = `
@keyframes ctv-p0{0%,18%{${SHOW};animation-timing-function:${EASE}}22%{${HID_L}}94%{${HID_L};animation-timing-function:${EASE}}98%,100%{${SHOW}}}
@keyframes ctv-p1{0%,22%{${HID_R};animation-timing-function:${EASE}}26%,42%{${SHOW};animation-timing-function:${EASE}}46%{${HID_L}}46.01%,100%{${HID_R}}}
@keyframes ctv-p2{0%,46%{${HID_R};animation-timing-function:${EASE}}50%,66%{${SHOW};animation-timing-function:${EASE}}70%{${HID_L}}70.01%,100%{${HID_R}}}
@keyframes ctv-p3{0%,70%{${HID_R};animation-timing-function:${EASE}}74%,90%{${SHOW};animation-timing-function:${EASE}}94%,100%{${HID_R}}}
.ctv-p0{animation:ctv-p0 6s linear infinite}.ctv-p1{animation:ctv-p1 6s linear infinite}
.ctv-p2{animation:ctv-p2 6s linear infinite}.ctv-p3{animation:ctv-p3 6s linear infinite}
`;

// rows rise in after their panel lands
const rise = (name: string, a: number, b: number) =>
  `@keyframes ${name}{0%,${a - 0.01}%{opacity:0;transform:translateY(2.4cqw)}${a + 4}%,${b}%{opacity:1;transform:none}${b + 4}%,100%{opacity:0;transform:translateY(0)}}`;
const riseFrames = [rise("ctv-ra", 22, 42), rise("ctv-rp", 46, 66), rise("ctv-rx", 70, 90)].join("\n");

// count-up numbers
const count = (name: string, target: number, up: [number, number], reset: number) =>
  `@keyframes ${name}{0%,${up[0]}%{--ctv-n:0}${up[1]}%,${reset}%{--ctv-n:${target}}${reset + 0.01}%,100%{--ctv-n:0}}`;
const countFrames = [
  // Overview counts up as it returns, holds, then resets while hidden
  `@keyframes ctv-ca{0%,21%{--ctv-n:14}21.01%,94%{--ctv-n:0}98%,100%{--ctv-n:14}}`,
  `@keyframes ctv-cb{0%,21%{--ctv-n:8}21.01%,94%{--ctv-n:0}98%,100%{--ctv-n:8}}`,
  `@keyframes ctv-cc{0%,21%{--ctv-n:62}21.01%,94%{--ctv-n:0}98%,100%{--ctv-n:62}}`,
  count("ctv-cd", 5, [25, 30], 45),
  count("ctv-ce", 8, [73, 78], 93),
].join("\n");

const CSS = `
@property --ctv-n { syntax: '<integer>'; inherits: false; initial-value: 0; }

.ctv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: #cad9e8;
  color: ${INK};
  font-family: var(--font-lab-sans, system-ui, sans-serif);
}
.ctv-root *, .ctv-root *::before, .ctv-root *::after { box-sizing: border-box; }

.ctv-shell {
  width: 90cqw;
  padding: 5cqw;
  border: 1px solid rgba(29, 32, 38, 0.1);
  border-radius: 4.7cqw;
  background: #fff;
  box-shadow: 0 1px 2px rgba(29, 32, 38, 0.04), 0 24px 60px -34px rgba(29, 32, 38, 0.45);
}

.ctv-head {
  display: flex;
  align-items: center;
  gap: 3.2cqw;
  margin-bottom: 4cqw;
  padding-bottom: 3.4cqw;
  border-bottom: 1px solid rgba(29, 32, 38, 0.1);
}
.ctv-mark {
  display: grid;
  place-items: center;
  width: 10.6cqw;
  height: 10.6cqw;
  border-radius: 3cqw;
  background: #3c36c9;
  color: #fff;
  font-size: 4.9cqw;
  font-weight: 650;
  letter-spacing: -0.03em;
}
.ctv-head p { margin: 0; }
.ctv-kick {
  color: ${MUTED};
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.7cqw);
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.ctv-title { margin-top: 0.6cqw !important; font-size: 5.9cqw; font-weight: 600; letter-spacing: -0.025em; line-height: 1.1; }
.ctv-badge {
  margin-left: auto;
  padding: 1.3cqw 2.6cqw;
  border: 1px solid rgba(29, 32, 38, 0.12);
  border-radius: 999px;
  color: ${MUTED};
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 2.7cqw);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* the tab list and its gliding selection surface */
.ctv-tabs {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: ${G}cqw;
  padding: 0.9cqw;
  border: 1px solid rgba(29, 32, 38, 0.12);
  border-radius: 3.2cqw;
  background: #f4f4f1;
}
.ctv-ind {
  position: absolute;
  top: 0.9cqw;
  bottom: 0.9cqw;
  left: 0.9cqw;
  width: calc((100% - 1.8cqw - ${3 * G}cqw) / 4);
  border: 1px solid rgba(29, 32, 38, 0.08);
  border-radius: 2.4cqw;
  background: #fff;
  box-shadow: 0 1px 2px rgba(29, 32, 38, 0.07), 0 6px 18px -12px rgba(29, 32, 38, 0.3);
  animation: ctv-ind 6s linear infinite;
}
${indFrames}
.ctv-tab {
  position: relative;
  z-index: 1;
  padding: 3.2cqw 0;
  text-align: center;
  font-size: max(11px, 3.6cqw);
  font-weight: 500;
  letter-spacing: -0.006em;
  color: ${MUTED};
}
${labelFrames}

/* panels stay mounted; they slide and cross-fade */
.ctv-view { position: relative; height: 48cqw; margin-top: 4cqw; overflow: hidden; }
.ctv-panel { position: absolute; inset: 0 0 auto; opacity: 0; }
.ctv-p0 { opacity: 1; }
${panelFrames}

.ctv-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1px;
  overflow: hidden;
  border: 1px solid rgba(29, 32, 38, 0.1);
  border-radius: 3cqw;
  background: rgba(29, 32, 38, 0.1);
}
.ctv-stats > div { display: grid; gap: 0.6cqw; padding: 3.2cqw 3.4cqw; background: #fafaf8; }
.ctv-stats span { color: ${MUTED}; font-size: max(10px, 3.2cqw); }
.ctv-stats strong { font-size: 6.8cqw; font-weight: 600; letter-spacing: -0.04em; line-height: 1.1; font-variant-numeric: tabular-nums; }
.ctv-stats small { color: #666a73; font-size: max(9px, 2.9cqw); }
.ctv-lede { margin: 4cqw 0 0; color: #454952; font-size: max(11px, 3.8cqw); line-height: 1.55; }

.ctv-num { counter-reset: ctvn var(--ctv-n); }
.ctv-num::after { content: counter(ctvn); }
.ctv-pct::after { content: counter(ctvn) "%"; }
.ctv-n-a { animation: ctv-ca 6s linear infinite; }
.ctv-n-b { animation: ctv-cb 6s linear infinite; }
.ctv-n-c { animation: ctv-cc 6s linear infinite; }
.ctv-n-d { animation: ctv-cd 6s linear infinite; }
.ctv-n-e { animation: ctv-ce 6s linear infinite; }
${countFrames}

.ctv-ph { display: flex; align-items: center; justify-content: space-between; gap: 3cqw; padding-bottom: 3cqw; }
.ctv-ph-col { display: block; padding-bottom: 2cqw; }
.ctv-ph h3 { margin: 0; font-size: max(11px, 4.4cqw); font-weight: 600; letter-spacing: -0.012em; }
.ctv-ph p { margin: 0.8cqw 0 0; color: ${MUTED}; font-size: max(10px, 3.5cqw); line-height: 1.4; }
.ctv-count {
  padding: 0.9cqw 2.4cqw;
  border-radius: 999px;
  background: #f0f1f4;
  color: ${MUTED};
  font-family: var(--font-lab-mono, ui-monospace, monospace);
  font-size: max(9px, 3cqw);
}

.ctv-feed { margin: 0; padding: 0; list-style: none; border-top: 1px solid rgba(29, 32, 38, 0.08); }
.ctv-feed li {
  display: flex;
  align-items: center;
  gap: 3cqw;
  padding: 2.2cqw 0;
  border-bottom: 1px solid rgba(29, 32, 38, 0.07);
  opacity: 0;
}
.ctv-ra { animation: ctv-ra 6s linear infinite; }
.ctv-rx { animation: ctv-rx 6s linear infinite; }
${riseFrames}
.ctv-feed p { flex: 1; min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #4c5058; font-size: max(10px, 3.5cqw); line-height: 1.4; }
.ctv-feed p strong { color: ${INK}; font-weight: 600; }
.ctv-feed time { flex: none; color: #666a73; font-family: var(--font-lab-mono, ui-monospace, monospace); font-size: max(9px, 2.8cqw); letter-spacing: 0.03em; }
.ctv-av {
  flex: none;
  display: grid;
  place-items: center;
  width: 6.8cqw;
  height: 6.8cqw;
  border-radius: 50%;
  background: #e8e6f8;
  color: #3c36c9;
  font-size: max(10px, 3.2cqw);
  font-weight: 650;
}
.ctv-av[data-tone="clay"] { background: #f7e7dc; color: #9a4b1c; }
.ctv-av[data-tone="moss"] { background: #e4efe7; color: #2d6a49; }
.ctv-av[data-tone="ink"] { background: #e4e5e8; color: #23262d; }
.ctv-role {
  flex: none;
  padding: 1.3cqw 2.4cqw;
  border: 1px solid rgba(29, 32, 38, 0.14);
  border-radius: 2cqw;
  font-size: max(10px, 3.3cqw);
}

.ctv-rows { border-top: 1px solid rgba(29, 32, 38, 0.08); }
.ctv-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4cqw;
  padding: 2.6cqw 0;
  border-bottom: 1px solid rgba(29, 32, 38, 0.07);
  opacity: 0;
  animation: ctv-rp 6s linear infinite;
}
.ctv-row > span:first-child { display: grid; gap: 0.6cqw; }
.ctv-row strong { font-size: max(11px, 3.9cqw); font-weight: 600; }
.ctv-row small { color: ${MUTED}; font-size: max(9px, 3.1cqw); line-height: 1.4; }
.ctv-sw {
  position: relative;
  flex: none;
  width: 10cqw;
  height: 5.9cqw;
  border-radius: 999px;
  background: #d6d8dd;
}
.ctv-sw::after {
  content: "";
  position: absolute;
  top: 0.9cqw;
  left: 0.9cqw;
  width: 4.1cqw;
  height: 4.1cqw;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(29, 32, 38, 0.2);
}
.ctv-sw-on { background: #3c36c9; }
.ctv-sw-on::after { transform: translateX(4.1cqw); }
.ctv-sw-flip { animation: ctv-swbg 6s linear infinite; }
.ctv-sw-flip::after { animation: ctv-swknob 6s linear infinite; }
@keyframes ctv-swbg { 0%,55.5% { background: #d6d8dd; } 57.5%,69% { background: #3c36c9; } 70%,100% { background: #d6d8dd; } }
@keyframes ctv-swknob {
  0%,55.5% { transform: none; animation-timing-function: ${EASE}; }
  58%,69% { transform: translateX(4.1cqw); }
  70%,100% { transform: none; }
}

/* pause off screen; honour reduced motion */
.ctv-root, .ctv-root * { animation-play-state: paused; }
[data-inview] .ctv-root, [data-inview] .ctv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) {
  .ctv-root *, .ctv-root { animation: none !important; }
  .ctv-ind { transform: none; }
  .ctv-tab0 { color: ${INK}; }
  .ctv-n-a { --ctv-n: 14; }
  .ctv-n-b { --ctv-n: 8; }
  .ctv-n-c { --ctv-n: 62; }
}
`;
