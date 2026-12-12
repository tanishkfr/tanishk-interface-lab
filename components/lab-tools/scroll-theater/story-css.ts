/**
 * Scroll Theater — the story stylesheet, shared byte-for-byte by the live stage
 * and both exports. Every class is scoped under .st-story with an st- prefix.
 *
 * Layout: the pin stack is one sticky viewport. Every scene is stacked inside
 * it and wiped in from below as its progress (--p) leaves zero. Progress
 * arrives as --p (linear) and --e (eased, normalised) custom properties
 * written in rAF, so the browser never re-renders React on scroll.
 *
 * Design rules: one ground, one ink, one accent per world. Hairlines instead
 * of shadows, one display voice plus a text face, mono only for small labels.
 * Accent is for shapes and large type; small text stays ink or muted.
 */

export const STORY_CSS = `
.st-story {
  --st-font: var(--lab-font-sans, "Helvetica Neue", Arial, sans-serif);
  --st-mono: var(--lab-font-mono, ui-monospace, "SF Mono", Consolas, monospace);
  --st-serif: "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", "URW Palladio L", Georgia, serif;
  --st-display: var(--st-serif);
  --st-dw: 400;
  --st-dt: -0.028em;
  --st-dl: 0.96;
  --st-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --st-paper: var(--st-bg);
  --st-pen: var(--st-ink);
  --st-gx: clamp(20px, 4.4cqw, 68px);
  --st-mh: 46px;
  --st-pm: 1;
  --st-copy-w: 56cqw;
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
.st-story[data-world="studio"] {
  --st-display: var(--st-font);
  --st-dw: 400;
  --st-dt: -0.052em;
  --st-dl: 0.93;
  --st-copy-w: 40cqw;
}
.st-story[data-world="foundry"] {
  --st-copy-w: 46cqw;
  --st-dt: -0.03em;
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
  --st-acc: var(--st-accent);
  position: absolute;
  inset: 0;
  isolation: isolate;
}
.st-pin {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

/* The next scene is wiped up over the last one, like turning to the next sheet. */
.st-pin-stack > .st-scene:not(:first-child) {
  --w: clamp(0, calc(var(--p, 0) * 7), 1);
  clip-path: inset(calc((1 - var(--w) * (2 - var(--w))) * 100%) 0 0 0);
}

/* Counter scenes turn the page over: ink becomes the ground. */
.st-scene--counter {
  --st-bg: var(--st-pen);
  --st-ink: var(--st-paper);
  --st-muted: color-mix(in oklab, var(--st-paper) 64%, var(--st-pen));
  --st-line: color-mix(in oklab, var(--st-paper) 26%, transparent);
  --st-acc: color-mix(in oklab, var(--st-accent) 72%, var(--st-paper));
}
.st-scene--gallery,
.st-scene--quote {
  --st-bg: var(--st-bg-alt);
}

.st-bg {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: var(--st-bg);
}

/* ── the site's own header ───────────────────────────────────────── */
.st-masthead {
  position: absolute;
  z-index: 6;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: var(--st-mh);
  padding: 0 calc(var(--st-gx) + var(--st-rail, 0px)) 0 var(--st-gx);
  border-bottom: 1px solid var(--st-line);
  color: var(--st-ink);
}
.st-brand {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font: var(--st-dw) 1.14rem/1 var(--st-display);
  letter-spacing: var(--st-dt);
  white-space: nowrap;
}
.st-brand small {
  font: 500 8.5px/1 var(--st-mono);
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-nav {
  display: flex;
  align-items: center;
  gap: clamp(14px, 2.4cqw, 32px);
  font: 500 9.5px/1 var(--st-mono);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  white-space: nowrap;
}
.st-nav-action {
  padding: 7px 11px;
  border: 1px solid var(--st-ink);
}

/* ── shared type ─────────────────────────────────────────────────── */
.st-content {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: calc(var(--st-mh) + clamp(16px, 3.6cqh, 36px))
    calc(var(--st-gx) + var(--st-rail, 0px)) clamp(18px, 3.6cqh, 36px)
    var(--st-gx);
}
.st-kicker {
  margin: 0;
  font: 500 9.5px/1.2 var(--st-mono);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-h1,
.st-h2 {
  margin: 0;
  font-family: var(--st-display);
  font-weight: var(--st-dw);
  letter-spacing: var(--st-dt);
  text-wrap: balance;
}
.st-h1 {
  font-size: clamp(2.2rem, 6.4cqw, 5.3rem);
  line-height: var(--st-dl);
}
.st-h2 {
  font-size: clamp(1.8rem, 4.5cqw, 3.7rem);
  line-height: 1;
}
.st-deck {
  margin: clamp(14px, 2.6cqh, 26px) 0 0;
  max-width: 42ch;
  font: 400 clamp(0.84rem, 1.3cqw, 1rem) / 1.55 var(--st-font);
  color: var(--st-muted);
  text-wrap: pretty;
}

/* ── svg drawing kit ─────────────────────────────────────────────── */
.st-svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
:where(.st-svg *) {
  vector-effect: non-scaling-stroke;
}
:where(.st-svg path, .st-svg rect, .st-svg circle, .st-svg ellipse, .st-svg polygon) {
  fill: none;
}
.st-svg .st-scale,
.st-svg .st-draw {
  vector-effect: none;
}
.st-fi { fill: var(--st-ink); }
.st-fp { fill: var(--st-bg); }
.st-fa { fill: var(--st-acc); }
.st-fs { fill: var(--st-surface); }
.st-ft { fill: color-mix(in oklab, var(--st-ink) 11%, var(--st-bg)); }
.st-fat { fill: color-mix(in oklab, var(--st-acc) 24%, transparent); }
.st-shade { fill: var(--st-ink); opacity: 0.14; }
.st-light { opacity: 0.5; }
.st-si { stroke: var(--st-ink); }
.st-sp { stroke: var(--st-bg); }
.st-sa { stroke: var(--st-acc); }
.st-sm { stroke: color-mix(in oklab, var(--st-ink) 55%, var(--st-bg)); }
.st-sw1 { stroke-width: 1px; }
.st-sw2 { stroke-width: 1.6px; }
.st-sw3 { stroke-width: 2.4px; }
.st-sw5 { stroke-width: 6px; stroke-linecap: round; }
.st-faint { opacity: 0.45; }
.st-dim { opacity: 0.4; }
.st-dash { stroke-dasharray: 7 4 1 4; }
.st-crease {
  stroke: var(--st-bg);
  stroke-width: 11px;
  stroke-linecap: round;
  fill: none;
}
.st-draw {
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  stroke-dashoffset: calc(1 - var(--in, 1));
}
.st-tx {
  fill: var(--st-ink);
  font: 500 10px/1 var(--st-mono);
  letter-spacing: 0.08em;
}
.st-tx-small { font-size: 9px; }
.st-tx-disp {
  font-family: var(--st-display);
  font-weight: var(--st-dw);
  letter-spacing: -0.012em;
}
.st-tx-mid { font-size: 20px; }
.st-tx-big { font-size: 38px; }
.st-tx-huge { font-size: 58px; }
.st-tx-end { text-anchor: end; }
.st-tx-mid-anchor { text-anchor: middle; }
.st-tx.st-fa { fill: var(--st-acc); }
.st-tx-glyph {
  font: 400 330px/1 var(--st-serif);
  letter-spacing: -0.03em;
}
.st-tx-glyph--card { font-size: 232px; }
.st-tx-glyph--display { font-style: italic; font-weight: 700; }
.st-tx-glyph--mono { font: 500 214px/1 var(--st-mono); letter-spacing: -0.06em; }
.st-tx-amp {
  font: italic 400 440px/1 var(--st-serif);
}

/* ── hero ────────────────────────────────────────────────────────── */
.st-hero-copy {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: space-between;
  max-width: var(--st-copy-w);
  min-height: 0;
  translate: 0 calc(var(--e, 0) * -4cqh * var(--st-pm));
}
.st-hero-main {
  display: flex;
  flex-direction: column;
}
.st-hero .st-kicker {
  animation: st-rise 0.8s var(--st-ease-out) 0.05s both;
}
.st-hero .st-h1 {
  animation: st-rise 1s var(--st-ease-out) 0.12s both;
}
.st-hero .st-deck {
  animation: st-rise 1s var(--st-ease-out) 0.22s both;
}
.st-hero .st-meta {
  animation: st-rise 1s var(--st-ease-out) 0.3s both;
}
.st-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
  width: fit-content;
  max-width: 100%;
  margin: clamp(16px, 3.2cqh, 30px) 0 0;
  padding-top: 12px;
  border-top: 1px solid var(--st-line);
  font: 500 9.5px/1 var(--st-mono);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-art {
  position: absolute;
  z-index: 1;
  pointer-events: none;
  translate: 0 calc(var(--e, 0) * -6cqh * var(--st-pm));
  animation: st-fade 1.4s var(--st-ease-out) 0.18s both;
}
.st-art--roaster {
  right: 5cqw;
  bottom: 0;
  width: 34cqw;
  height: 90cqh;
}
.st-art--studio {
  right: 2.6cqw;
  bottom: 7cqh;
  width: 56cqw;
  height: 64cqh;
}
.st-art--foundry {
  right: 3.4cqw;
  bottom: 9cqh;
  width: 50cqw;
  height: 68cqh;
}

/* ── pinned feature ──────────────────────────────────────────────── */
.st-feature {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  gap: clamp(24px, 5cqw, 72px);
  align-items: stretch;
}
.st-feature-copy {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
}
.st-feature .st-h2 {
  margin-top: clamp(12px, 2.4cqh, 22px);
}
.st-feature-list {
  position: relative;
  list-style: none;
  display: grid;
  margin: clamp(20px, 4cqh, 38px) 0 0;
  padding: 0 0 0 clamp(14px, 1.8cqw, 22px);
  max-width: 44ch;
}
.st-feature-list::before,
.st-feature-list::after {
  content: "";
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--st-line);
}
.st-feature-list::after {
  width: 2px;
  left: -0.5px;
  background: var(--st-acc);
  transform-origin: top;
  transform: scaleY(var(--e, 0));
}
.st-feature-item {
  --at: 0;
  --in: clamp(0, calc((var(--e, 0) - var(--at) + var(--w, 0.3)) / var(--w, 0.3)), 1);
  --v: calc(
    var(--in) *
      clamp(0, calc((var(--at) + var(--w, 0.3) - var(--e, 0)) / var(--w, 0.3)), 1)
  );
  display: grid;
  grid-template-columns: 28px 1fr;
  gap: 10px;
  align-items: baseline;
  padding: clamp(7px, 1.4cqh, 12px) 0;
  color: color-mix(
    in oklab,
    var(--st-ink) calc(var(--v) * 100%),
    var(--st-muted)
  );
}
.st-feature-item + .st-feature-item {
  border-top: 1px solid var(--st-line);
}
.st-feature-num {
  font: 500 9.5px/1 var(--st-mono);
  letter-spacing: 0.1em;
}
.st-feature-item p {
  margin: 0;
  font: 400 clamp(0.84rem, 1.22cqw, 0.98rem) / 1.45 var(--st-font);
}
.st-feature-visual {
  position: relative;
  min-height: 0;
  border: 1px solid var(--st-line);
  background: var(--st-surface);
}
.st-feature-phase {
  --at: 0;
  --in: clamp(0, calc((var(--e, 0) - var(--at) + var(--w, 0.3)) / var(--w, 0.3)), 1);
  --v: calc(
    var(--in) *
      clamp(0, calc((var(--at) + var(--w, 0.3) - var(--e, 0)) / var(--w, 0.3)), 1)
  );
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: clamp(16px, 3cqw, 36px);
  opacity: clamp(0, calc(var(--v) * 1.6), 1);
  translate: 0 calc((1 - var(--v)) * 14px * var(--st-pm));
}
.st-feature-phase > * {
  width: 100%;
  max-height: 100%;
}
.st-feature-item:only-child,
.st-feature-phase:only-child {
  --v: 1;
  --in: 1;
}

.st-spec {
  display: flex;
  flex-direction: column;
  gap: clamp(10px, 1.8cqh, 16px);
  width: min(100%, 420px);
  height: auto;
  padding: clamp(14px, 2.2cqw, 26px);
  border: 1px solid var(--st-line);
  background: var(--st-bg);
}
.st-spec-cap {
  font: 500 9px/1 var(--st-mono);
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--st-muted);
}
.st-spec p {
  margin: 0;
  font: 400 clamp(0.8rem, 1.28cqw, 0.96rem) / 1.5 var(--st-serif);
  hyphens: auto;
}
.st-spec-word {
  font: italic 700 clamp(2.8rem, 8.4cqw, 6rem) / 0.92 var(--st-serif);
  letter-spacing: -0.03em;
  color: var(--st-acc);
}
.st-spec-sub {
  max-width: 30ch;
  font: 400 clamp(0.78rem, 1.15cqw, 0.9rem) / 1.5 var(--st-font);
  color: var(--st-muted);
}
.st-spec code {
  display: block;
  font: 500 clamp(0.68rem, 1.05cqw, 0.82rem) / 1.75 var(--st-mono);
  white-space: pre;
  overflow: hidden;
}
.st-spec-dim {
  display: inline-block;
  width: 2.2em;
  color: var(--st-muted);
}

/* ── horizontal gallery ──────────────────────────────────────────── */
.st-gallery {
  gap: clamp(14px, 3cqh, 28px);
}
.st-gallery-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
}
.st-gallery .st-h2 {
  margin-top: clamp(10px, 2cqh, 18px);
}
.st-gallery-count {
  margin: 0;
  font: 500 9.5px/1 var(--st-mono);
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--st-muted);
  white-space: nowrap;
}
.st-gallery-viewport {
  flex: 1;
  min-height: 0;
  margin-right: calc((var(--st-gx) + var(--st-rail, 0px)) * -1);
  overflow: hidden;
}
.st-gallery-track {
  display: flex;
  gap: clamp(12px, 1.8cqw, 24px);
  width: max-content;
  height: 100%;
  padding-right: calc(var(--st-gx) + var(--st-rail, 0px));
  translate: calc(
      var(--e, 0) * -1 * max(0px, 100% - 100cqw + var(--st-gx) + var(--st-gx) + var(--st-rail, 0px))
    )
    0;
}
.st-gallery-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: clamp(190px, 31cqw, 340px);
  height: 100%;
}
.st-gallery-art {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: clamp(10px, 1.6cqw, 20px) clamp(10px, 1.6cqw, 20px) 0;
  overflow: hidden;
  border: 1px solid var(--st-line);
  background: color-mix(in oklab, var(--st-ink) 7%, var(--st-bg));
}
.st-gallery-art .st-svg {
  position: relative;
  z-index: 1;
}
.st-gallery-num {
  position: absolute;
  z-index: 2;
  left: 12px;
  top: 10px;
  font: 500 9px/1 var(--st-mono);
  letter-spacing: 0.14em;
  color: var(--st-muted);
}
.st-gallery-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 2px;
}
.st-gallery-meta h3 {
  margin: 0;
  font: var(--st-dw) clamp(1rem, 1.75cqw, 1.35rem) / 1.1 var(--st-display);
  letter-spacing: var(--st-dt);
}
.st-gallery-meta span {
  font: 500 9px/1.3 var(--st-mono);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-align: right;
  color: var(--st-muted);
}
.st-gallery-progress {
  height: 1px;
  background: var(--st-line);
}
.st-gallery-progress span {
  display: block;
  height: 3px;
  margin-top: -1px;
  background: var(--st-acc);
  transform-origin: left;
  transform: scaleX(var(--e, 0));
}

/* ── counter ─────────────────────────────────────────────────────── */
.st-counter {
  justify-content: space-between;
}
.st-count {
  margin: 0;
  font: var(--st-dw) clamp(6rem, 31cqw, 24rem) / 0.78 var(--st-display);
  letter-spacing: -0.045em;
  font-variant-numeric: lining-nums tabular-nums;
  white-space: nowrap;
  color: var(--st-acc);
  translate: calc((1 - var(--e, 0)) * 5cqw * var(--st-pm)) 0;
}
.st-counter-foot {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 38ch);
  align-items: start;
  gap: clamp(16px, 4cqw, 64px);
  padding-top: 14px;
  position: relative;
}
.st-counter-foot::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 1px;
  background: var(--st-line);
}
.st-counter-rule {
  position: absolute;
  left: 0;
  right: 0;
  top: -1px;
  height: 3px;
  background: var(--st-acc);
  transform-origin: left;
  transform: scaleX(var(--e, 0));
}
.st-counter-foot .st-deck {
  grid-column: 2;
  margin: 0;
  color: var(--st-ink);
}

/* ── parallax layers ─────────────────────────────────────────────── */
.st-parallax {
  justify-content: flex-end;
}
.st-parallax-layers {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.st-layer {
  position: absolute;
}
.st-layer--far {
  left: 0;
  top: calc(var(--st-mh) + 3cqh);
  translate: calc((0.5 - var(--p, 0)) * 26cqw * var(--st-pm)) 0;
}
.st-layer-word {
  display: block;
  font: var(--st-dw) clamp(6rem, 25cqw, 21rem) / 0.9 var(--st-display);
  letter-spacing: -0.05em;
  white-space: nowrap;
  color: color-mix(in oklab, var(--st-ink) 8%, var(--st-bg));
}
.st-layer--mid {
  right: -3cqw;
  top: calc(var(--st-mh) + 8cqh);
  width: 52cqw;
  translate: 0 calc((0.5 - var(--p, 0)) * 14cqh * var(--st-pm));
}
.st-layer--near {
  right: 7cqw;
  bottom: 7cqh;
  width: clamp(190px, 25cqw, 300px);
  translate: 0 calc((0.5 - var(--p, 0)) * 36cqh * var(--st-pm));
}
.st-parallax-copy {
  position: relative;
  max-width: min(44cqw, 520px);
}
.st-parallax .st-h2 {
  margin-top: clamp(10px, 2cqh, 18px);
}
.st-note {
  display: flex;
  flex-direction: column;
  padding: 14px 16px 6px;
  border: 1px solid var(--st-ink);
  background: var(--st-surface);
  color: var(--st-ink);
}
.st-note-cap {
  padding-bottom: 10px;
  border-bottom: 1px solid var(--st-ink);
  font: 500 9px/1 var(--st-mono);
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
.st-note-score {
  padding: 10px 0 6px;
  font: var(--st-dw) 3.4rem / 1 var(--st-display);
  letter-spacing: -0.04em;
  font-variant-numeric: lining-nums tabular-nums;
  color: var(--st-acc);
}
.st-note-row {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  padding: 8px 0;
  font: 500 9.5px/1.3 var(--st-mono);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.st-note-row + .st-note-row,
.st-note-score + .st-note-row {
  border-top: 1px solid var(--st-line);
}
.st-note-row span {
  color: var(--st-muted);
}
.st-note-row b {
  font-weight: 500;
  text-align: right;
}

/* ── quote ───────────────────────────────────────────────────────── */
.st-quote {
  justify-content: space-between;
}
.st-quote-mark {
  position: absolute;
  right: calc(var(--st-gx) + var(--st-rail, 0px));
  top: calc(var(--st-mh) + 1cqh);
  font: 400 clamp(8rem, 28cqw, 20rem) / 0.8 var(--st-serif);
  color: var(--st-acc);
  translate: 0 calc((0.5 - var(--e, 0)) * 6cqh * var(--st-pm));
}
.st-quote-text {
  margin: 0;
  max-width: 74cqw;
}
.st-quote-text p {
  margin: 0;
  font: var(--st-dw) clamp(1.6rem, 5.1cqw, 4.2rem) / 1.08 var(--st-display);
  letter-spacing: var(--st-dt);
  text-wrap: balance;
}
.st-word {
  position: relative;
  display: inline-block;
}
.st-word-base {
  color: color-mix(in oklab, var(--st-ink) 24%, var(--st-bg));
}
.st-word-lit {
  position: absolute;
  inset: 0;
  color: var(--st-ink);
  opacity: clamp(
    0,
    calc((var(--e, 0) - 0.08) / 0.68 * var(--st-n, 8) - var(--i, 0)),
    1
  );
}
.st-attribution {
  margin: 0;
  padding-top: 12px;
  border-top: 1px solid var(--st-line);
  max-width: 74cqw;
  font: 500 9.5px/1.4 var(--st-mono);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--st-muted);
}

/* ── animation ───────────────────────────────────────────────────── */
@keyframes st-rise {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes st-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

/* ── narrow story ────────────────────────────────────────────────── */
@container st (max-width: 700px) {
  .st-story,
  .st-scene {
    --st-gx: 20px;
    --st-copy-w: 100%;
  }
  .st-nav > span:not(.st-nav-action) {
    display: none;
  }
  .st-brand small {
    display: none;
  }
  .st-h1 {
    font-size: clamp(1.85rem, 9cqw, 2.6rem);
  }
  .st-h2 {
    font-size: clamp(1.55rem, 7.2cqw, 2.2rem);
  }
  .st-deck {
    font-size: 0.82rem;
    margin-top: 12px;
  }
  .st-meta {
    display: none;
  }
  .st-hero-copy {
    justify-content: flex-end;
  }
  .st-hero .st-kicker {
    position: absolute;
    left: 0;
    top: 0;
  }
  .st-art--roaster {
    right: 3cqw;
    top: calc(var(--st-mh) + 22px);
    bottom: auto;
    width: 58cqw;
    height: 42cqh;
  }
  .st-art--studio {
    right: 2cqw;
    top: calc(var(--st-mh) + 34px);
    bottom: auto;
    width: 96cqw;
    height: 36cqh;
  }
  .st-art--foundry {
    right: 4cqw;
    top: calc(var(--st-mh) + 30px);
    bottom: auto;
    width: 80cqw;
    height: 38cqh;
  }
  .st-art--foundry text:not(.st-tx-glyph),
  .st-art--foundry .st-sa {
    display: none;
  }
  .st-feature {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    gap: 14px;
  }
  .st-feature-list {
    margin-top: 14px;
  }
  .st-feature-item {
    padding: 6px 0;
  }
  .st-feature-item p {
    font-size: 0.78rem;
    line-height: 1.35;
  }
  .st-feature-phase {
    padding: 12px;
  }
  .st-spec {
    padding: 12px;
  }
  .st-spec p {
    font-size: 0.7rem;
  }
  .st-gallery-card {
    width: 62cqw;
  }
  .st-gallery-count {
    display: none;
  }
  .st-count {
    font-size: clamp(5rem, 36cqw, 9rem);
  }
  .st-counter-foot {
    grid-template-columns: minmax(0, 1fr);
  }
  .st-counter-foot .st-deck {
    grid-column: 1;
  }
  .st-layer--mid {
    top: calc(var(--st-mh) + 3cqh);
    width: 64cqw;
    right: -8cqw;
  }
  .st-layer--near {
    translate: 0 calc((0.5 - var(--p, 0)) * 36cqh * var(--st-pm) * 0.3);
    right: 12px;
    bottom: auto;
    top: calc(var(--st-mh) + 30cqh);
    width: 58cqw;
  }
  .st-note {
    padding: 10px 12px 2px;
  }
  .st-note-score {
    font-size: 2.4rem;
  }
  .st-parallax-copy {
    max-width: 100%;
  }
  .st-quote-text {
    max-width: 100%;
  }
  .st-quote-text p {
    font-size: clamp(1.4rem, 7.4cqw, 2.1rem);
  }
  .st-quote-mark {
    font-size: 8rem;
  }
  .st-attribution {
    max-width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .st-story {
    --st-pm: 0;
  }
  .st-story *,
  .st-story *::before,
  .st-story *::after {
    animation: none !important;
    transition-duration: 0.01ms !important;
  }
  .st-pin-stack > .st-scene:not(:first-child) {
    --w: clamp(0, calc(var(--p, 0) * 400), 1);
  }
}
`;
