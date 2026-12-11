/**
 * Scroll Theater — the story stylesheet, shared byte-for-byte by the live stage
 * and both exports. Every class is scoped under .st-story with an st- prefix.
 *
 * Layout: each scene is a tall wrapper (duration × viewport). Inside it, a
 * sticky pin holds one viewport of composition. Progress arrives as --p
 * (linear) and --e (eased, normalised) custom properties written in rAF, so the
 * browser never re-renders React on scroll.
 */

export const STORY_CSS = `
.st-story {
  --st-font: var(--lab-font-sans, "Helvetica Neue", Arial, sans-serif);
  --st-mono: var(--lab-font-mono, ui-monospace, "SF Mono", Consolas, monospace);
  --st-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  height: 100dvh;
  overflow-y: auto;
  overflow-x: hidden;
  scroll-behavior: auto;
  scrollbar-width: none;
  container: st / size;
  background: var(--st-bg);
  color: var(--st-ink);
  font-family: var(--st-font);
  font-synthesis-weight: none;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
.st-story::-webkit-scrollbar {
  display: none;
}
.st-story *,
.st-story *::before,
.st-story *::after {
  box-sizing: border-box;
}
.st-track {
  position: relative;
  height: calc(100cqh * var(--st-total, 2));
}
.st-pin-stack {
  position: sticky;
  top: 0;
  height: 100cqh;
  overflow: hidden;
}
.st-scene {
  position: absolute;
  inset: 0;
  isolation: isolate;
}
.st-pin-stack > .st-scene {
  opacity: clamp(0, calc(var(--p, 0) * 16), 1);
}
.st-pin-stack > .st-scene:first-child {
  opacity: 1;
}
.st-pin {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

/* ── ground ──────────────────────────────────────────────────────── */
.st-bg {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(
      80% 70% at 76% 16%,
      color-mix(in oklab, var(--st-accent) 17%, transparent),
      transparent 64%
    ),
    radial-gradient(
      65% 60% at 12% 92%,
      color-mix(in oklab, var(--st-accent) 7%, transparent),
      transparent 68%
    ),
    linear-gradient(158deg, var(--st-bg) 8%, var(--st-bg-alt) 100%);
}
.st-bg::before {
  content: "";
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(var(--st-line) 1px, transparent 1px),
    linear-gradient(90deg, var(--st-line) 1px, transparent 1px);
  background-size: 84px 84px;
  opacity: 0.34;
  -webkit-mask-image: radial-gradient(
    78% 70% at 70% 24%,
    #000 0%,
    transparent 78%
  );
  mask-image: radial-gradient(78% 70% at 70% 24%, #000 0%, transparent 78%);
}
.st-scene--counter .st-bg::before,
.st-scene--quote .st-bg::before {
  opacity: 0.18;
}
.st-story[data-world="hardware"] .st-bg::before {
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.06) 1px, transparent 1px);
  opacity: 0.5;
}
.st-story[data-world="portfolio"] .st-bg::before {
  background-image: linear-gradient(
    90deg,
    transparent 0,
    transparent calc(50% - 0.5px),
    var(--st-line) calc(50% - 0.5px),
    var(--st-line) calc(50% + 0.5px),
    transparent calc(50% + 0.5px)
  );
  background-size: 100% 100%;
  opacity: 0.4;
}

/* ── content shell ───────────────────────────────────────────────── */
.st-content {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 100%;
  padding: clamp(24px, 4.6cqw, 72px) clamp(22px, 5.6cqw, 92px);
  opacity: calc(1 - clamp(0, (var(--p, 0) - 0.86) * 7, 1));
}
.st-scene:last-child .st-content {
  opacity: 1;
}
.st-kicker {
  margin: 0 0 clamp(14px, 2.2cqh, 26px);
  font: 500 10.5px/1.2 var(--st-mono);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-h1 {
  margin: 0;
  font: 800 clamp(2.55rem, 9.6cqw, 7.4rem) / 0.9 var(--st-font);
  letter-spacing: -0.055em;
  text-wrap: balance;
}
.st-h2 {
  margin: 0;
  font: 800 clamp(2rem, 6.1cqw, 4.7rem) / 0.96 var(--st-font);
  letter-spacing: -0.048em;
  text-wrap: balance;
}
.st-deck {
  margin: clamp(18px, 3.2cqh, 34px) 0 0;
  max-width: 46ch;
  font: 450 clamp(0.94rem, 1.45cqw, 1.12rem) / 1.62 var(--st-font);
  letter-spacing: -0.008em;
  color: var(--st-muted);
  text-wrap: pretty;
}
.st-scene--hero .st-h1 {
  max-width: 12.5ch;
}
.st-scene--hero .st-deck {
  max-width: 38ch;
}

/* ── hero ────────────────────────────────────────────────────────── */
.st-hero {
  align-items: flex-start;
  justify-content: center;
  padding-right: 34cqw;
}
.st-hero-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  width: 100%;
  max-width: 100%;
  transform-origin: 12% 72%;
  transform: scale(calc(1 + var(--e, 0) * 0.035));
  translate: 0 calc(var(--e, 0) * -12px);
  filter: blur(calc(var(--e, 0) * 0.9px));
}
.st-hero .st-h1 {
  animation: st-rise 0.95s var(--st-ease-out) both;
}
.st-hero .st-deck {
  animation: st-rise 0.95s var(--st-ease-out) 0.08s both;
}
.st-hero .st-kicker,
.st-hero .st-meta {
  animation: st-rise 0.8s var(--st-ease-out) 0.14s both;
}
.st-meta {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: clamp(26px, 4.6cqh, 48px);
  padding-top: 14px;
  width: fit-content;
  max-width: 100%;
  border-top: 1px solid var(--st-line);
  font: 500 10px/1 var(--st-mono);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-meta span + span::before {
  content: "·";
  margin-right: 18px;
  color: var(--st-accent);
}
.st-cue {
  position: absolute;
  z-index: 3;
  left: clamp(22px, 5.6cqw, 92px);
  bottom: clamp(18px, 3cqh, 30px);
  display: flex;
  align-items: center;
  gap: 10px;
  font: 500 9.5px/1 var(--st-mono);
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--st-muted);
  opacity: clamp(0, calc(1 - var(--p, 0) * 14), 1);
}
.st-cue span {
  display: block;
  width: 30px;
  height: 1px;
  background: var(--st-accent);
  transform-origin: left;
  animation: st-cue 2.4s ease-in-out infinite;
}

.st-art {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}
.st-glow {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(
    circle at 50% 50%,
    color-mix(in oklab, var(--st-accent) 46%, transparent),
    color-mix(in oklab, var(--st-accent) 12%, transparent) 48%,
    transparent 72%
  );
  filter: blur(2px);
}
.st-orbit {
  position: absolute;
  border: 1px solid color-mix(in oklab, var(--st-accent) 34%, transparent);
  border-radius: 50%;
}
.st-orbit::before {
  content: "";
  position: absolute;
  top: -3px;
  left: 50%;
  width: 5px;
  height: 5px;
  margin-left: -2.5px;
  border-radius: 50%;
  background: var(--st-accent);
  box-shadow: 0 0 14px 2px color-mix(in oklab, var(--st-accent) 50%, transparent);
}

.st-art--saas .st-glow {
  width: 58cqw;
  height: 58cqw;
  right: -6cqw;
  top: 4cqh;
  opacity: 0.9;
}
.st-art--saas .st-orbit {
  width: 47cqw;
  height: 47cqw;
  right: 1cqw;
  top: 11cqh;
  animation: st-spin 46s linear infinite;
}
.st-art--saas .st-orbit--2 {
  width: 35cqw;
  height: 35cqw;
  right: 7cqw;
  top: 17cqh;
  opacity: 0.55;
  animation-duration: 34s;
  animation-direction: reverse;
}
.st-window {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 7px;
  width: 24cqw;
  min-width: 150px;
  padding: 12px;
  border: 1px solid color-mix(in oklab, var(--st-ink) 10%, transparent);
  border-radius: 14px;
  background: color-mix(in oklab, var(--st-surface) 82%, transparent);
  box-shadow: 0 26px 60px -34px rgba(20, 12, 52, 0.62);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  animation: st-float 9s ease-in-out infinite alternate;
}
.st-window--a {
  right: 11cqw;
  top: 26cqh;
  transform: rotate(-3deg);
}
.st-window--b {
  right: 26cqw;
  top: 47cqh;
  width: 20cqw;
  animation-delay: -3.5s;
}
.st-win-top {
  display: flex;
  gap: 4px;
  margin-bottom: 3px;
}
.st-win-top span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--st-ink) 22%, transparent);
}
.st-win-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.st-win-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--st-accent);
  opacity: 0.85;
  flex: none;
}
.st-win-line {
  height: 6px;
  border-radius: 99px;
  background: color-mix(in oklab, var(--st-ink) 11%, transparent);
  flex: 1;
}
.st-win-line.short {
  flex: 0 0 46%;
}
.st-win-line.accent {
  background: color-mix(in oklab, var(--st-accent) 40%, transparent);
}
.st-win-bars {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 34px;
  margin-top: 3px;
}
.st-win-bars span {
  flex: 1;
  height: var(--h, 40%);
  border-radius: 2px 2px 0 0;
  background: color-mix(in oklab, var(--st-accent) 26%, transparent);
}
.st-win-bars span:nth-child(2n) {
  background: var(--st-accent);
  opacity: 0.6;
}
.st-chip {
  position: absolute;
  right: 17cqw;
  top: 15cqh;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 11px;
  border-radius: 99px;
  border: 1px solid var(--st-line);
  background: color-mix(in oklab, var(--st-surface) 78%, transparent);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  font: 500 9.5px/1 var(--st-mono);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--st-muted);
  box-shadow: 0 14px 30px -22px rgba(20, 12, 52, 0.6);
}
.st-chip i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--st-accent);
}

.st-art--hardware .st-glow {
  width: 54cqw;
  height: 54cqw;
  right: 2cqw;
  top: 8cqh;
  opacity: 0.7;
}
.st-lamp {
  position: absolute;
  right: 11cqw;
  top: 18cqh;
  width: 34cqw;
  height: 58cqh;
}
.st-lamp-base {
  position: absolute;
  left: 4%;
  bottom: 4%;
  width: 42%;
  height: 12px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--st-ink) 24%, transparent);
  box-shadow: 0 10px 30px -12px rgba(0, 0, 0, 0.8);
}
.st-lamp-stem {
  position: absolute;
  left: 25%;
  bottom: 8%;
  width: 2px;
  height: 42%;
  background: color-mix(in oklab, var(--st-ink) 68%, transparent);
  transform: rotate(2deg);
  transform-origin: bottom center;
}
.st-lamp-arm {
  position: absolute;
  left: 25%;
  top: 50%;
  width: 52%;
  height: 2px;
  border-radius: 2px;
  background: color-mix(in oklab, var(--st-ink) 68%, transparent);
  transform-origin: left center;
  transform: rotate(-18deg);
}
.st-lamp-joint {
  position: absolute;
  left: 25%;
  top: 50%;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: var(--st-surface);
  border: 1px solid color-mix(in oklab, var(--st-ink) 60%, transparent);
}
.st-lamp-shade {
  position: absolute;
  right: 2%;
  top: 12%;
  width: 27%;
  aspect-ratio: 1;
  border-radius: 50%;
  background:
    radial-gradient(
      circle at 38% 32%,
      color-mix(in oklab, var(--st-accent) 96%, #fff),
      var(--st-accent) 56%,
      color-mix(in oklab, var(--st-accent) 55%, #000) 100%
    );
  box-shadow:
    0 0 0 1px color-mix(in oklab, var(--st-ink) 22%, transparent),
    0 0 60px 10px color-mix(in oklab, var(--st-accent) 34%, transparent);
}
.st-lamp-focus {
  position: absolute;
  right: -4%;
  top: 5%;
  width: 39%;
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px solid color-mix(in oklab, var(--st-accent) 42%, transparent);
  opacity: 0;
}
.st-lamp-focus::before {
  content: "";
  position: absolute;
  inset: 12%;
  border-radius: 50%;
  border: 1px dashed color-mix(in oklab, var(--st-accent) 24%, transparent);
}
.st-lamp-beam {
  position: absolute;
  right: -10%;
  top: 12%;
  width: 70%;
  height: 74%;
  border-radius: 50%;
  background: radial-gradient(
    50% 50% at 74% 26%,
    color-mix(in oklab, var(--st-accent) 36%, transparent),
    transparent 72%
  );
  filter: blur(20px);
  opacity: 0.85;
  pointer-events: none;
}
.st-spec {
  position: absolute;
  font: 500 9px/1 var(--st-mono);
  letter-spacing: 0.16em;
  color: color-mix(in oklab, var(--st-ink) 45%, transparent);
  text-transform: uppercase;
}
.st-spec--a {
  right: 47cqw;
  top: 30cqh;
}
.st-spec--b {
  right: 43cqw;
  bottom: 20cqh;
}
.st-spec::before {
  content: "";
  display: inline-block;
  width: 26px;
  height: 1px;
  margin-right: 8px;
  vertical-align: middle;
  background: currentColor;
}

.st-art--portfolio .st-glow {
  width: 46cqw;
  height: 46cqw;
  right: 4cqw;
  top: 12cqh;
  opacity: 0.55;
}
.st-asterisk {
  position: absolute;
  right: 8cqw;
  top: 8cqh;
  width: 38cqw;
  aspect-ratio: 1;
  background: repeating-conic-gradient(
    from 20deg,
    var(--st-accent) 0deg 1.5deg,
    transparent 1.5deg 11deg
  );
  -webkit-mask-image: radial-gradient(circle, #000 8%, transparent 72%);
  mask-image: radial-gradient(circle, #000 8%, transparent 72%);
  animation: st-spin 90s linear infinite;
  opacity: 0.9;
}
.st-sheet {
  position: absolute;
  right: 15cqw;
  top: 31cqh;
  width: 24cqw;
  min-width: 160px;
  padding: 16px;
  border: 1px solid var(--st-line);
  background: var(--st-surface);
  box-shadow: 0 28px 60px -38px rgba(50, 32, 12, 0.55);
  animation: st-float 8s ease-in-out infinite alternate;
}
.st-sheet--a {
  transform: rotate(-4deg);
}
.st-sheet--b {
  right: 27cqw;
  top: 49cqh;
  width: 19cqw;
  transform: rotate(3deg);
  animation-delay: -4s;
}
.st-sheet-no {
  font: 500 9px/1 var(--st-mono);
  letter-spacing: 0.16em;
  color: var(--st-muted);
}
.st-sheet-title {
  margin: 12px 0 14px;
  font: 800 1.5rem/0.94 var(--st-font);
  letter-spacing: -0.04em;
}
.st-sheet-lines span {
  display: block;
  height: 1px;
  margin-bottom: 6px;
  background: var(--st-line);
}
.st-sheet-lines span:last-child {
  width: 62%;
}
.st-sheet-swatch {
  height: 46px;
  margin-top: 14px;
  background: var(--st-accent);
}
/* ── pinned feature ──────────────────────────────────────────────── */
.st-feature {
  display: grid;
  grid-template-columns: minmax(0, 1.02fr) minmax(280px, 0.98fr);
  gap: clamp(28px, 5cqw, 76px);
  align-items: center;
}
.st-feature-copy {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
}
.st-feature-list {
  list-style: none;
  display: grid;
  gap: clamp(12px, 2.4cqh, 22px);
  margin: clamp(24px, 4cqh, 40px) 0 0;
  padding: 0;
  max-width: 44ch;
}
.st-feature-item {
  --at: 0;
  --v: calc(
    clamp(0, calc((var(--e, 0) - var(--at) + var(--w, 0.3)) / var(--w, 0.3)), 1) *
      clamp(0, calc((var(--at) + var(--w, 0.3) - var(--e, 0)) / var(--w, 0.3)), 1)
  );
  display: grid;
  grid-template-columns: 34px 1fr;
  gap: 12px;
  align-items: baseline;
  color: color-mix(
    in oklab,
    var(--st-ink) calc(var(--v) * 100%),
    var(--st-muted)
  );
  transform: translateX(calc((1 - var(--v)) * 10px));
}
.st-feature-num {
  font: 500 9.5px/1 var(--st-mono);
  letter-spacing: 0.12em;
  color: var(--st-accent);
}
.st-feature-item p {
  margin: 0;
  font: 500 clamp(0.95rem, 1.35cqw, 1.08rem) / 1.45 var(--st-font);
  letter-spacing: -0.01em;
}
.st-feature-visual {
  position: relative;
  height: min(60cqh, 480px);
  min-height: 240px;
}
.st-feature-phase {
  --at: 0;
  --v: calc(
    clamp(0, calc((var(--e, 0) - var(--at) + var(--w, 0.3)) / var(--w, 0.3)), 1) *
      clamp(0, calc((var(--at) + var(--w, 0.3) - var(--e, 0)) / var(--w, 0.3)), 1)
  );
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  opacity: var(--v);
  transform: translateY(calc((1 - var(--v)) * 22px))
    scale(calc(0.96 + var(--v) * 0.04));
}
.st-feature-phase > * {
  width: min(100%, 440px);
}
.st-feature-item:only-child,
.st-feature-phase:only-child {
  --v: 1;
}

/* SaaS app card */
.st-app {
  position: relative;
  display: grid;
  grid-template-columns: 54px 1fr;
  height: 100%;
  width: auto;
  aspect-ratio: 4 / 3.1;
  max-width: 100%;
  border-radius: 18px;
  border: 1px solid color-mix(in oklab, var(--st-ink) 10%, transparent);
  background: var(--st-surface);
  box-shadow:
    0 1px 0 #fff inset,
    0 34px 70px -38px rgba(20, 12, 52, 0.6);
  overflow: hidden;
}
.st-app-side {
  border-right: 1px solid var(--st-line);
  background: color-mix(in oklab, var(--st-bg-alt) 52%, var(--st-surface));
  padding: 14px 11px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.st-app-side i {
  height: 5px;
  border-radius: 99px;
  background: color-mix(in oklab, var(--st-ink) 12%, transparent);
}
.st-app-side i:first-child {
  width: 18px;
  height: 18px;
  border-radius: 6px;
  margin-bottom: 5px;
  background: var(--st-accent);
  opacity: 0.8;
}
.st-app-side i:nth-child(3) {
  background: color-mix(in oklab, var(--st-accent) 55%, transparent);
}
.st-app-main {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.st-app-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 2px;
}
.st-app-head b {
  font: 700 13px/1 var(--st-font);
  letter-spacing: -0.02em;
}
.st-app-head span {
  font: 500 7.5px/1 var(--st-mono);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--st-muted);
  padding: 4px 6px;
  border: 1px solid var(--st-line);
  border-radius: 99px;
}
.st-app-row {
  display: grid;
  grid-template-columns: 16px 1fr 42px;
  gap: 8px;
  align-items: center;
  padding: 7px 8px;
  border: 1px solid var(--st-line);
  border-radius: 8px;
}
.st-app-row i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid color-mix(in oklab, var(--st-accent) 60%, transparent);
}
.st-app-row.done i {
  background: var(--st-accent);
  border-color: var(--st-accent);
}
.st-app-row span {
  height: 5px;
  border-radius: 99px;
  background: color-mix(in oklab, var(--st-ink) 11%, transparent);
}
.st-app-row em {
  height: 5px;
  border-radius: 99px;
  background: color-mix(in oklab, var(--st-accent) 30%, transparent);
}
.st-app-cols {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
  margin-top: 2px;
}
.st-app-col {
  border: 1px solid var(--st-line);
  border-radius: 8px;
  padding: 7px;
  display: grid;
  gap: 5px;
}
.st-app-col span {
  height: 4px;
  border-radius: 99px;
  background: color-mix(in oklab, var(--st-ink) 10%, transparent);
}
.st-app-col span:nth-child(2n) {
  background: color-mix(in oklab, var(--st-accent) 26%, transparent);
}
.st-app-note {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 9px;
  border-radius: 9px;
  border: 1px solid color-mix(in oklab, var(--st-accent) 32%, transparent);
  background: color-mix(in oklab, var(--st-accent) 8%, transparent);
  font: 500 8.5px/1.2 var(--st-mono);
  letter-spacing: 0.04em;
  color: var(--st-muted);
}
.st-app-note b {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--st-accent);
}
.st-app--ship .st-app-main {
  justify-content: center;
  align-items: center;
  text-align: center;
  gap: 12px;
}
.st-ship-mark {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in oklab, var(--st-accent) 50%, transparent);
  background: color-mix(in oklab, var(--st-accent) 10%, transparent);
  position: relative;
}
.st-ship-mark::before {
  content: "";
  width: 24px;
  height: 12px;
  border-left: 2px solid var(--st-accent);
  border-bottom: 2px solid var(--st-accent);
  transform: rotate(-45deg) translate(2px, -2px);
}
.st-ship-mark::after {
  content: "";
  position: absolute;
  inset: -10px;
  border-radius: 50%;
  border: 1px solid color-mix(in oklab, var(--st-accent) 18%, transparent);
}
.st-ship-title {
  margin: 0;
  font: 800 1.05rem/1 var(--st-font);
  letter-spacing: -0.03em;
}
.st-ship-sub {
  margin: 0;
  font: 500 8.5px/1.4 var(--st-mono);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-ship-bars {
  display: flex;
  gap: 5px;
  margin-top: 2px;
}
.st-ship-bars span {
  width: 22px;
  height: 3px;
  border-radius: 99px;
  background: color-mix(in oklab, var(--st-accent) 35%, transparent);
}
.st-ship-bars span:first-child {
  background: var(--st-accent);
}

/* hardware feature lamp */
.st-lamp-feature {
  position: relative;
  width: 100%;
  height: 100%;
}
.st-lamp-feature .st-lamp-stem {
  left: 29%;
  bottom: 12%;
  height: 44%;
  width: 2px;
  transform: rotate(1deg);
}
.st-lamp-feature .st-lamp-arm {
  left: 29%;
  top: 44%;
  width: 46%;
  height: 2px;
}
.st-lamp-feature .st-lamp-joint {
  left: 29%;
  top: 44%;
}
.st-lamp-feature .st-lamp-base {
  left: 8%;
  bottom: 10%;
}
.st-lamp-feature .st-lamp-shade {
  right: 14%;
  top: 14%;
  width: 22%;
}
.st-lamp-feature .st-lamp-beam {
  right: 2%;
  top: 26%;
  width: 54%;
  height: 58%;
}
.st-feature-phase--0 .st-lamp-feature {
  transform: rotate(-8deg) scale(0.94);
  transform-origin: 50% 80%;
}
.st-feature-phase--1 .st-lamp-feature {
  transform: rotate(4deg);
}
.st-feature-phase--1 .st-lamp-focus {
  opacity: 0.65;
}
.st-feature-phase--2 .st-lamp-feature .st-lamp-shade {
  box-shadow:
    0 0 0 1px color-mix(in oklab, var(--st-ink) 22%, transparent),
    0 0 100px 22px color-mix(in oklab, var(--st-accent) 48%, transparent);
}
.st-feature-phase--2 .st-lamp-feature .st-lamp-beam {
  opacity: 1;
}

/* portfolio spread */
.st-spread {
  position: relative;
  height: 100%;
  width: auto;
  aspect-ratio: 4 / 3.2;
  max-width: 100%;
  padding: 22px;
  background: var(--st-surface);
  border: 1px solid var(--st-line);
  box-shadow: 0 36px 70px -42px rgba(50, 32, 12, 0.6);
  display: flex;
  flex-direction: column;
}
.st-spread::after {
  content: "";
  position: absolute;
  inset: 9px;
  border: 1px solid color-mix(in oklab, var(--st-ink) 9%, transparent);
  pointer-events: none;
}
.st-spread-no {
  font: 500 9px/1 var(--st-mono);
  letter-spacing: 0.18em;
  color: var(--st-muted);
}
.st-spread-title {
  margin: auto 0 10px;
  font: 800 clamp(1.8rem, 3.4cqw, 2.8rem) / 0.92 var(--st-font);
  letter-spacing: -0.05em;
  position: relative;
  z-index: 1;
}
.st-spread-rule {
  height: 1px;
  background: var(--st-line);
}
.st-spread-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 10px;
  font: 500 8px/1 var(--st-mono);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-spread-block {
  height: 38%;
  margin-top: 14px;
  background: var(--st-accent);
  position: relative;
  overflow: hidden;
}
.st-spread-block::before {
  content: "";
  position: absolute;
  inset: 0;
  background-image: repeating-linear-gradient(
    -45deg,
    rgba(255, 255, 255, 0.14) 0 1px,
    transparent 1px 9px
  );
}
.st-spread-bars {
  display: flex;
  gap: 4px;
  margin-top: auto;
  height: 34%;
  align-items: flex-end;
}
.st-spread-bars span {
  flex: 1;
  height: var(--h, 40%);
  background: color-mix(in oklab, var(--st-accent) 22%, transparent);
}
.st-spread-bars span:nth-child(3n) {
  background: var(--st-accent);
}
.st-spread-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px;
  margin-top: 14px;
  height: 40%;
  background: var(--st-line);
}
.st-spread-grid span {
  background: var(--st-surface);
}
.st-spread-grid span:nth-child(2) {
  background: var(--st-accent);
}
.st-spread-grid span:nth-child(3) {
  background: color-mix(in oklab, var(--st-accent) 18%, var(--st-surface));
}

/* ── horizontal gallery ──────────────────────────────────────────── */
.st-gallery {
  justify-content: space-between;
  padding: clamp(22px, 4.6cqw, 60px) 0 clamp(20px, 4.6cqh, 40px);
  gap: clamp(16px, 3cqh, 32px);
}
.st-gallery-head {
  padding: 0 clamp(22px, 5.6cqw, 92px);
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 28px;
}
.st-gallery-head .st-h2 {
  max-width: 17ch;
}
.st-gallery-head .st-kicker {
  margin-bottom: 0;
}
.st-gallery-viewport {
  overflow: hidden;
  width: 100%;
  padding-left: clamp(22px, 5.6cqw, 92px);
}
.st-gallery-track {
  --st-step: -78cqw;
  display: flex;
  width: max-content;
  transform: translate3d(
    calc(var(--e, 0) * (var(--st-count, 3) - 1) * var(--st-step)),
    0,
    0
  );
  will-change: transform;
}
.st-gallery-card {
  flex: none;
  width: 78cqw;
  min-width: 0;
  padding: 0 2cqw;
}
.st-gallery-art {
  position: relative;
  height: min(50cqh, 400px);
  min-height: 200px;
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid color-mix(in oklab, var(--st-ink) 10%, transparent);
  background:
    radial-gradient(
      80% 90% at 78% 4%,
      color-mix(in oklab, var(--st-accent) calc(12% + var(--i, 0) * 7%), transparent),
      transparent 62%
    ),
    linear-gradient(
      154deg,
      color-mix(in oklab, var(--st-accent) calc(6% + var(--i, 0) * 5%), var(--st-surface)),
      var(--st-surface) 58%,
      color-mix(in oklab, var(--st-bg-alt) 70%, var(--st-surface))
    );
  box-shadow: 0 22px 44px -34px rgba(20, 12, 52, 0.55);
}
.st-gallery-art::before {
  content: "";
  position: absolute;
  left: 42%;
  right: -18%;
  bottom: -42%;
  height: 82%;
  background: color-mix(in oklab, var(--st-accent) 18%, transparent);
  transform: rotate(-9deg);
  filter: blur(18px);
  opacity: 0.7;
  pointer-events: none;
}
.st-gallery-meta {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  padding: 12px 2px 0;
}
.st-gallery-meta h3 {
  margin: 0;
  font: 600 clamp(0.95rem, 1.35cqw, 1.1rem) / 1.2 var(--st-font);
  letter-spacing: -0.02em;
}
.st-gallery-meta span {
  font: 500 8.5px/1 var(--st-mono);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--st-muted);
  white-space: nowrap;
}
.st-gallery-num {
  position: absolute;
  left: 14px;
  bottom: 10px;
  font: 800 clamp(2.2rem, 5.4cqw, 4.2rem) / 0.8 var(--st-font);
  letter-spacing: -0.06em;
  color: color-mix(in oklab, var(--st-accent) 68%, var(--st-ink));
  z-index: 2;
}
.st-gallery-progress {
  width: min(180px, 26cqw);
  height: 2px;
  margin: 0 auto;
  background: var(--st-line);
  overflow: hidden;
}
.st-gallery-progress span {
  display: block;
  height: 100%;
  width: calc(100% / var(--st-count, 3));
  background: var(--st-accent);
  transform: translateX(calc(var(--e, 0) * (var(--st-count, 3) - 1) * 100%));
}
.st-card-window {
  position: absolute;
  left: 14%;
  right: 14%;
  top: 16%;
  bottom: 26%;
  border-radius: 10px;
  border: 1px solid var(--st-line);
  background: color-mix(in oklab, var(--st-surface) 86%, transparent);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: 0 18px 40px -28px rgba(20, 12, 52, 0.5);
  transform: rotate(calc((var(--i, 0) - 1) * 1.5deg));
}
.st-card-window-head {
  display: flex;
  gap: 4px;
  margin-bottom: 2px;
}
.st-card-window-head i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--st-ink) 18%, transparent);
}
.st-card-window-chart {
  flex: 1;
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding-top: 4px;
}
.st-card-window-chart span {
  flex: 1;
  height: var(--h, 40%);
  background: color-mix(in oklab, var(--st-accent) 32%, transparent);
  border-radius: 2px 2px 0 0;
}
.st-card-window-chart span:nth-child(3n) {
  background: var(--st-accent);
  opacity: 0.62;
}
.st-card-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid var(--st-line);
  border-radius: 8px;
}
.st-card-row.is-active {
  border-color: color-mix(in oklab, var(--st-accent) 38%, transparent);
  background: color-mix(in oklab, var(--st-accent) 7%, transparent);
}
.st-card-avatar {
  flex: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background:
    radial-gradient(
      circle at 35% 30%,
      color-mix(in oklab, var(--st-accent) 55%, #fff),
      color-mix(in oklab, var(--st-accent) 32%, transparent)
    );
}
.st-card-row:nth-child(3) .st-card-avatar {
  border-radius: 5px;
}
.st-card-row:nth-child(4) .st-card-avatar {
  background: color-mix(in oklab, var(--st-ink) 16%, transparent);
}
.st-card-stack {
  display: grid;
  gap: 4px;
  flex: 1;
}
.st-card-stack b {
  height: 5px;
  width: 72%;
  border-radius: 99px;
  background: color-mix(in oklab, var(--st-ink) 16%, transparent);
}
.st-card-stack b.short {
  width: 44%;
  background: color-mix(in oklab, var(--st-accent) 30%, transparent);
}
.st-card-row em {
  font: 500 7.5px/1 var(--st-mono);
  font-style: normal;
  letter-spacing: 0.04em;
  color: var(--st-muted);
}
.st-card-timeline {
  position: relative;
  display: grid;
  align-content: center;
  gap: 12px;
  flex: 1;
  padding: 6px 0 4px;
}
.st-card-timeline::before {
  content: "";
  position: absolute;
  left: 10px;
  top: 12px;
  bottom: 12px;
  width: 1px;
  background: var(--st-line);
}
.st-card-node {
  position: relative;
  display: grid;
  grid-template-columns: 18px 1fr auto;
  align-items: center;
  gap: 8px;
}
.st-card-node i {
  width: 7px;
  height: 7px;
  margin-left: 6px;
  border-radius: 50%;
  border: 1px solid color-mix(in oklab, var(--st-accent) 60%, transparent);
  background: var(--st-surface);
  z-index: 1;
}
.st-card-node.is-active i {
  background: var(--st-accent);
}
.st-card-node b {
  height: 10px;
  width: 70%;
  border-radius: 3px;
  background: color-mix(in oklab, var(--st-ink) 9%, transparent);
}
.st-card-node.is-active b {
  width: 88%;
  background: color-mix(in oklab, var(--st-accent) 26%, transparent);
}
.st-card-node em {
  font: 500 7px/1 var(--st-mono);
  font-style: normal;
  letter-spacing: 0.04em;
  color: var(--st-muted);
}
.st-card-stat {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 2px 2px 0;
}
.st-card-stat b {
  font: 800 clamp(1.1rem, 2.2cqw, 1.6rem) / 1 var(--st-font);
  letter-spacing: -0.05em;
}
.st-card-stat span {
  font: 500 7.5px/1 var(--st-mono);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-card-lamp {
  position: absolute;
  inset: 12% 18% 24%;
}
.st-card-lamp .st-lamp-base {
  left: 18%;
  bottom: 0;
  width: 58%;
  height: 8px;
}
.st-card-lamp .st-lamp-stem {
  left: 47%;
  bottom: 2%;
  height: 44%;
  width: 1.5px;
}
.st-card-lamp .st-lamp-arm {
  left: 47%;
  top: 46%;
  width: 40%;
  height: 1.5px;
  transform: rotate(-2deg);
}
.st-card-lamp .st-lamp-joint {
  left: 47%;
  top: 46%;
  width: 5px;
  height: 5px;
  border-width: 1px;
}
.st-card-lamp .st-lamp-shade {
  right: 2%;
  top: 13%;
  width: 24%;
}
.st-card-poster {
  position: absolute;
  inset: 12% 15% 24%;
  border: 1px solid var(--st-line);
  background: var(--st-surface);
  padding: 12px;
  display: flex;
  flex-direction: column;
  transform: rotate(calc((var(--i, 0) - 1) * 2deg));
}
.st-card-poster b {
  font: 800 clamp(1.4rem, 3.4cqw, 2.4rem) / 0.86 var(--st-font);
  letter-spacing: -0.06em;
  margin-top: auto;
  position: relative;
  z-index: 1;
}
.st-card-poster i {
  height: 34%;
  margin-top: 10px;
  background: var(--st-accent);
  display: block;
}
.st-card-poster i + i {
  height: 8px;
  margin-top: 6px;
  background: color-mix(in oklab, var(--st-accent) 24%, transparent);
}
.st-story[data-world="hardware"] .st-gallery-art {
  background:
    radial-gradient(
      70% 60% at 70% 24%,
      color-mix(in oklab, var(--st-accent) calc(12% + var(--i, 0) * 8%), transparent),
      transparent 70%
    ),
    linear-gradient(
      150deg,
      color-mix(in oklab, var(--st-surface) 92%, #000),
      color-mix(in oklab, var(--st-surface) 65%, #000)
    );
}
.st-story[data-world="hardware"] .st-gallery-card--0 {
  --st-ink: #e9e5de;
  --st-surface: #26242a;
  --st-line: rgba(233, 229, 222, 0.16);
}
.st-story[data-world="hardware"] .st-gallery-card--0 .st-gallery-art {
  background:
    radial-gradient(
      70% 60% at 70% 24%,
      rgba(255, 121, 91, 0.12),
      transparent 70%
    ),
    linear-gradient(150deg, #2b292f, #18171b);
}
.st-story[data-world="hardware"] .st-gallery-card--1 {
  --st-ink: #26231d;
  --st-surface: #f3ede2;
  --st-line: rgba(38, 35, 29, 0.16);
}
.st-story[data-world="hardware"] .st-gallery-card--1 .st-gallery-art {
  background:
    radial-gradient(
      70% 60% at 70% 24%,
      rgba(255, 224, 190, 0.35),
      transparent 70%
    ),
    linear-gradient(150deg, #f7f2e8, #e0d5c2);
}
.st-story[data-world="hardware"] .st-gallery-card--2 {
  --st-ink: #f4efe6;
  --st-surface: #2c1b17;
  --st-line: rgba(244, 239, 230, 0.16);
}
.st-story[data-world="hardware"] .st-gallery-card--2 .st-gallery-art {
  background:
    radial-gradient(
      70% 60% at 70% 24%,
      rgba(255, 121, 91, 0.22),
      transparent 70%
    ),
    linear-gradient(150deg, #3a211c, #1b1211);
}
.st-story[data-world="hardware"] .st-gallery-card--0 .st-lamp-shade {
  background: radial-gradient(
    circle at 38% 32%,
    #e6e2dd,
    #908d8a 52%,
    #3b393c 100%
  );
  box-shadow:
    0 0 0 1px rgba(233, 229, 222, 0.22),
    0 0 46px 6px rgba(200, 197, 192, 0.2),
    inset -10px -12px 18px rgba(0, 0, 0, 0.3);
}
.st-story[data-world="hardware"] .st-gallery-card--1 .st-lamp-shade {
  background: radial-gradient(
    circle at 38% 32%,
    #fffdf7,
    #f1e9da 52%,
    #c7bda9 100%
  );
  box-shadow:
    0 0 0 1px rgba(38, 35, 29, 0.2),
    0 0 60px 12px rgba(255, 246, 225, 0.38),
    inset -10px -12px 18px rgba(120, 105, 82, 0.22);
}
.st-story[data-world="hardware"] .st-gallery-card--2 .st-lamp-shade {
  background: radial-gradient(
    circle at 38% 32%,
    #ffb08f,
    var(--st-accent) 54%,
    #b73d2a 100%
  );
  box-shadow:
    0 0 0 1px rgba(244, 239, 230, 0.22),
    0 0 60px 12px rgba(255, 121, 91, 0.34),
    inset -10px -12px 18px rgba(70, 10, 0, 0.3);
}
.st-story[data-world="hardware"] .st-gallery-card--1 .st-lamp-beam {
  background: radial-gradient(
    50% 50% at 74% 26%,
    rgba(255, 248, 232, 0.55),
    transparent 72%
  );
  opacity: 0.8;
  filter: blur(20px);
}
.st-story[data-world="portfolio"] .st-gallery-art {
  background:
    linear-gradient(
      115deg,
      color-mix(in oklab, var(--st-accent) calc(4% + var(--i, 0) * 6%), var(--st-bg-alt)),
      var(--st-bg) 78%
    );
}

/* ── counter ─────────────────────────────────────────────────────── */
.st-counter {
  align-items: center;
  text-align: center;
  padding-top: clamp(24px, 5cqh, 56px);
}
.st-counter .st-kicker {
  margin-bottom: auto;
}
.st-counter-ring {
  position: absolute;
  top: 50%;
  left: 50%;
  width: min(48cqw, 42cqh, 420px);
  aspect-ratio: 1;
  transform: translate(-50%, -52%);
  border-radius: 50%;
  background: conic-gradient(
    var(--st-accent) calc(var(--e, 0) * 1turn),
    color-mix(in oklab, var(--st-ink) 12%, transparent) 0
  );
  -webkit-mask-image: radial-gradient(
    farthest-side,
    transparent calc(100% - 2px),
    #000 calc(100% - 1px)
  );
  mask-image: radial-gradient(
    farthest-side,
    transparent calc(100% - 2px),
    #000 calc(100% - 1px)
  );
  opacity: 0.9;
}
.st-counter-ticks {
  position: absolute;
  inset: -14px;
  border-radius: 50%;
  background: repeating-conic-gradient(
    from 0deg,
    color-mix(in oklab, var(--st-ink) 22%, transparent) 0deg 0.6deg,
    transparent 0.6deg 6deg
  );
  -webkit-mask-image: radial-gradient(
    farthest-side,
    transparent calc(100% - 6px),
    #000 calc(100% - 5px)
  );
  mask-image: radial-gradient(
    farthest-side,
    transparent calc(100% - 6px),
    #000 calc(100% - 5px)
  );
  opacity: calc(0.2 + var(--e, 0) * 0.55);
}
.st-count {
  position: relative;
  z-index: 1;
  margin: clamp(14px, 3cqh, 32px) 0 0;
  font: 800 clamp(4.2rem, 17.5cqw, 11rem) / 0.78 var(--st-font);
  letter-spacing: -0.07em;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum" 1;
}
.st-count-value {
  display: inline-block;
  transform: translateY(calc((1 - var(--e, 0)) * 16px));
}
.st-counter .st-deck {
  position: relative;
  z-index: 1;
  margin-top: clamp(18px, 3.4cqh, 32px);
  max-width: 40ch;
}
.st-counter-foot {
  margin-top: auto;
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
  width: 100%;
  font: 500 9px/1 var(--st-mono);
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-counter-foot span {
  display: block;
  height: 1px;
  width: clamp(30px, 8cqw, 90px);
  background: var(--st-line);
}
.st-counter-foot span:nth-child(2) {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--st-accent);
}

/* ── parallax ────────────────────────────────────────────────────── */
.st-parallax {
  justify-content: center;
  padding-top: 12cqh;
}
.st-parallax-copy {
  position: relative;
  z-index: 3;
  max-width: 30ch;
  margin-top: auto;
  padding-bottom: clamp(10px, 4cqh, 48px);
}
.st-parallax-layers {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  overflow: hidden;
}
.st-layer {
  position: absolute;
  inset: 0;
}
.st-layer--far {
  transform: translate3d(0, calc(var(--e, 0) * -22px), 0);
}
.st-layer--mid {
  transform: translate3d(0, calc(var(--e, 0) * -54px), 0);
}
.st-layer--near {
  transform: translate3d(0, calc(var(--e, 0) * -104px), 0);
}
.st-layer-word {
  position: absolute;
  left: -2cqw;
  top: 12cqh;
  font: 800 clamp(6rem, 23cqw, 20rem) / 0.8 var(--st-font);
  letter-spacing: -0.08em;
  color: transparent;
  -webkit-text-stroke: 1px color-mix(in oklab, var(--st-accent) 34%, transparent);
  white-space: nowrap;
  opacity: 0.8;
}
.st-ring {
  position: absolute;
  right: 6cqw;
  top: 12cqh;
  width: 42cqw;
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px solid color-mix(in oklab, var(--st-accent) 40%, transparent);
}
.st-ring::before {
  content: "";
  position: absolute;
  inset: 12%;
  border-radius: 50%;
  border: 1px solid color-mix(in oklab, var(--st-accent) 20%, transparent);
}
.st-ring--small {
  width: 24cqw;
  right: 19cqw;
  top: 28cqh;
  border-color: color-mix(in oklab, var(--st-ink) 18%, transparent);
}
.st-note {
  position: absolute;
  right: 13cqw;
  top: 42cqh;
  width: min(250px, 25cqw);
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--st-line);
  background: color-mix(in oklab, var(--st-surface) 82%, transparent);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  box-shadow: 0 24px 50px -34px rgba(20, 12, 52, 0.5);
}
.st-note-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font: 500 8px/1 var(--st-mono);
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-note-top i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--st-accent);
}
.st-note-line {
  height: 5px;
  margin-top: 8px;
  border-radius: 99px;
  background: color-mix(in oklab, var(--st-ink) 12%, transparent);
}
.st-note-line.short {
  width: 58%;
}
.st-note-chart {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 44px;
  margin-top: 12px;
}
.st-note-chart span {
  flex: 1;
  height: var(--h, 40%);
  background: color-mix(in oklab, var(--st-accent) 28%, transparent);
  border-radius: 1px 1px 0 0;
}
.st-note-chart span:nth-child(4n) {
  background: var(--st-accent);
  opacity: 0.65;
}
.st-story[data-world="hardware"] .st-layer-word {
  -webkit-text-stroke-color: color-mix(in oklab, var(--st-ink) 16%, transparent);
}
.st-story[data-world="portfolio"] .st-layer-word {
  -webkit-text-stroke: 1px color-mix(in oklab, var(--st-ink) 22%, transparent);
  opacity: 0.55;
}

/* ── quote ───────────────────────────────────────────────────────── */
.st-quote {
  justify-content: center;
}
.st-quote-mark {
  position: absolute;
  left: clamp(16px, 4.6cqw, 70px);
  top: 14cqh;
  font: 800 clamp(5rem, 12cqw, 11rem) / 0.6 var(--st-font);
  color: var(--st-accent);
  opacity: 0.18;
  pointer-events: none;
}
.st-quote-text {
  position: relative;
  z-index: 2;
  margin: 0;
  max-width: 25ch;
  font: 800 clamp(1.65rem, 5.2cqw, 4.2rem) / 1.04 var(--st-font);
  letter-spacing: -0.045em;
  text-wrap: pretty;
}
.st-quote-text p {
  margin: 0;
}
.st-word {
  position: relative;
  display: inline-block;
}
.st-word-base {
  color: var(--st-muted);
}
.st-word-lit {
  position: absolute;
  inset: 0;
  color: var(--st-ink);
  opacity: clamp(
    0,
    calc((var(--e, 0) * (var(--st-n, 1) + 1.5) - var(--i, 0)) / 1.6),
    1
  );
}
.st-attribution {
  position: relative;
  z-index: 2;
  margin: clamp(26px, 5cqh, 44px) 0 0;
  padding-top: 14px;
  max-width: 38ch;
  border-top: 1px solid var(--st-line);
  font: 500 10px/1.5 var(--st-mono);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-attribution::before {
  content: "";
  display: inline-block;
  width: 22px;
  height: 1px;
  margin-right: 10px;
  vertical-align: middle;
  background: var(--st-accent);
}
.st-scene--quote .st-bg {
  background:
    radial-gradient(
      60% 70% at 18% 22%,
      color-mix(in oklab, var(--st-accent) 22%, transparent),
      transparent 66%
    ),
    linear-gradient(160deg, var(--st-bg), var(--st-bg-alt));
}

/* ── animation ───────────────────────────────────────────────────── */
@keyframes st-rise {
  from {
    opacity: 0;
    transform: translateY(22px);
    filter: blur(9px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
    filter: blur(0);
  }
}
@keyframes st-float {
  from {
    translate: 0 -6px;
  }
  to {
    translate: 0 8px;
  }
}
@keyframes st-spin {
  to {
    transform: rotate(1turn);
  }
}
@keyframes st-cue {
  0%,
  100% {
    transform: scaleX(0.4);
    opacity: 0.5;
  }
  50% {
    transform: scaleX(1);
    opacity: 1;
  }
}

/* ── narrow story ────────────────────────────────────────────────── */
@container st (max-width: 700px) {
  .st-content {
    padding: 20px 22px 24px;
  }
  .st-cue {
    display: none;
  }
  .st-hero {
    padding-right: 22px;
    justify-content: flex-end;
    padding-bottom: clamp(54px, 9cqh, 84px);
  }
  .st-hero .st-h1 {
    max-width: 10.5ch;
  }
  .st-art--saas .st-glow {
    width: 82cqw;
    height: 82cqw;
    right: -22cqw;
    top: 2cqh;
    opacity: 0.7;
  }
  .st-art--saas .st-orbit {
    width: 64cqw;
    height: 64cqw;
    right: -4cqw;
    top: 6cqh;
  }
  .st-art--saas .st-orbit--2 {
    display: none;
  }
  .st-window {
    width: 40cqw;
    min-width: 120px;
    padding: 8px;
    gap: 5px;
    opacity: 0.8;
  }
  .st-window--a {
    right: 8cqw;
    top: 12cqh;
  }
  .st-window--b {
    display: none;
  }
  .st-win-bars {
    height: 22px;
  }
  .st-chip {
    top: 7cqh;
    right: 10cqw;
  }
  .st-art--hardware .st-glow {
    width: 78cqw;
    height: 78cqw;
    right: -14cqw;
    top: 4cqh;
  }
  .st-lamp {
    right: 4cqw;
    top: 8cqh;
    width: 56cqw;
    height: 46cqh;
    opacity: 0.9;
  }
  .st-spec {
    display: none;
  }
  .st-art--portfolio .st-asterisk {
    width: 62cqw;
    right: -12cqw;
    top: 3cqh;
  }
  .st-sheet {
    display: none;
  }
  .st-feature {
    grid-template-columns: 1fr;
    gap: 18px;
    align-content: center;
  }
  .st-feature-copy {
    justify-content: flex-start;
  }
  .st-feature-list {
    margin-top: 18px;
    gap: 9px;
    max-width: none;
  }
  .st-feature-item {
    grid-template-columns: 26px 1fr;
    gap: 8px;
  }
  .st-feature-item p {
    font-size: 0.86rem;
  }
  .st-feature-visual {
    height: 34cqh;
    min-height: 150px;
  }
  .st-feature-phase > * {
    max-width: 250px;
  }
  .st-app {
    aspect-ratio: 4 / 2.6;
    grid-template-columns: 32px 1fr;
  }
  .st-app-side {
    padding: 8px 5px;
    gap: 5px;
  }
  .st-app-side i:first-child {
    width: 12px;
    height: 12px;
  }
  .st-app-main {
    padding: 8px 9px;
    gap: 5px;
  }
  .st-app-row {
    padding: 4px 5px;
    grid-template-columns: 10px 1fr 26px;
    gap: 5px;
  }
  .st-app-note,
  .st-app-cols {
    display: none;
  }
  .st-app-head b {
    font-size: 10px;
  }
  .st-ship-mark {
    width: 42px;
    height: 42px;
  }
  .st-ship-mark::before {
    width: 16px;
    height: 8px;
  }
  .st-ship-title {
    font-size: 0.85rem;
  }
  .st-spread {
    height: 100%;
    width: auto;
    max-width: 100%;
    padding: 12px;
  }
  .st-spread-title {
    font-size: 1.15rem;
  }
  .st-spread-foot {
    display: none;
  }
  .st-gallery {
    padding: 18px 0 20px;
    justify-content: center;
    gap: 14px;
  }
  .st-gallery-head {
    display: block;
    padding: 0 22px;
  }
  .st-gallery-head .st-h2 {
    margin-top: 8px;
    max-width: 15ch;
    font-size: clamp(1.55rem, 8.2cqw, 2.1rem);
  }
  .st-gallery-viewport {
    padding-left: 22px;
    -webkit-mask-image: linear-gradient(
      90deg,
      #000 calc(100% - 26px),
      transparent 100%
    );
    mask-image: linear-gradient(90deg, #000 calc(100% - 26px), transparent 100%);
  }
  .st-gallery-art {
    height: 36cqh;
    min-height: 170px;
  }
  .st-gallery-card {
    width: 78cqw;
    padding: 0 6px;
  }
  .st-gallery-meta {
    padding-top: 8px;
  }
  .st-gallery-meta span {
    display: none;
  }
  .st-gallery-num {
    font-size: 2rem;
    left: 10px;
    bottom: 8px;
  }
  .st-count {
    font-size: clamp(4rem, 22cqw, 6.2rem);
  }
  .st-counter-ring {
    width: min(74cqw, 34cqh);
  }
  .st-counter .st-deck {
    font-size: 0.88rem;
    max-width: 32ch;
  }
  .st-parallax {
    padding-top: 18cqh;
  }
  .st-parallax-copy {
    max-width: 24ch;
    padding-bottom: 6cqh;
  }
  .st-layer-word {
    font-size: 34cqw;
    top: 8cqh;
  }
  .st-ring {
    width: 62cqw;
    right: -10cqw;
    top: 10cqh;
  }
  .st-ring--small {
    width: 38cqw;
    right: 6cqw;
    top: 22cqh;
  }
  .st-note {
    width: 54cqw;
    right: 4cqw;
    top: 36cqh;
    padding: 10px;
  }
  .st-quote-mark {
    top: 11cqh;
    left: 14px;
  }
  .st-quote-text {
    max-width: 22ch;
    font-size: clamp(1.5rem, 6.8cqw, 2.3rem);
  }
  .st-attribution {
    margin-top: 24px;
    font-size: 9px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .st-story *,
  .st-story *::before,
  .st-story *::after {
    animation: none !important;
    transition-duration: 0.01ms !important;
  }
  .st-hero-copy {
    transform: none;
    translate: 0;
    filter: none;
  }
}
`;
