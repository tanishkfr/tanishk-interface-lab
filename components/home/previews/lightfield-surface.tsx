/**
 * CATALOG PREVIEW — Lightfield Surface.
 *
 * The real "Vessel 04" product tile on a flat cream ground, lit by a small
 * moving light. 6 s loop: the light sweeps across the card; the highlight
 * slides over the vessel, the card surface takes the glow and the contact
 * shadow leans away from it. The finish steps Matte -> Satin -> Gloss and the
 * highlight tightens and brightens with it. CSS only (registered number
 * properties drive the light).
 */
export default function LightfieldSurfacePreview() {
  return (
    <div className="lfv-root" aria-hidden="true">
      <style>{CSS}</style>

      <div className="lfv-card">
        <div className="lfv-glow" />
        <span className="lfv-src" />

        <div className="lfv-stage">
          <span className="lfv-shadow" />
          <div className="lfv-vessel">
            <span className="lfv-spec" />
          </div>
          <span className="lfv-base" />
        </div>

        <div className="lfv-meta">
          <p className="lfv-kick">Ceramic</p>
          <p className="lfv-name">Vessel 04</p>
          <div className="lfv-row">
            <div className="lfv-finish">
              <span className="lfv-pill" />
              <b className="lfv-f1">Matte</b>
              <b className="lfv-f2">Satin</b>
              <b className="lfv-f3">Gloss</b>
            </div>
            <span className="lfv-view">View</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const CSS = `
@property --lfv-t { syntax: "<number>"; inherits: true; initial-value: 0.1; }
@property --lfv-u { syntax: "<number>"; inherits: true; initial-value: 0.2; }
@property --lfv-g { syntax: "<number>"; inherits: true; initial-value: 0; }

.lfv-root {
  container-type: inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: #f3f1e8;
  color: #141418;
  font-family: var(--font-lab-sans, system-ui, sans-serif);
  animation: lfv-light 6s linear infinite;
}
.lfv-root *, .lfv-root *::before, .lfv-root *::after { box-sizing: border-box; }

@keyframes lfv-light {
  0%   { --lfv-t: 0.08; --lfv-u: 0.16; --lfv-g: 0;   animation-timing-function: cubic-bezier(.45,0,.4,1); }
  33%  { --lfv-t: 0.92; --lfv-u: 0.5;  --lfv-g: 0;   animation-timing-function: cubic-bezier(.45,0,.4,1); }
  34%  { --lfv-g: 0.5; }
  66%  { --lfv-t: 0.18; --lfv-u: 0.22; --lfv-g: 0.5; animation-timing-function: cubic-bezier(.45,0,.4,1); }
  67%  { --lfv-g: 1; }
  100% { --lfv-t: 0.08; --lfv-u: 0.16; --lfv-g: 1; }
}

.lfv-card {
  position: relative;
  width: 84cqw;
  height: 94cqw;
  overflow: hidden;
  border: 1px solid #141418;
  border-radius: 4cqw;
  background: #f6f4ff;
  box-shadow: 1.6cqw 1.6cqw 0 #141418;
}
/* the surface takes the light */
.lfv-glow {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at calc(var(--lfv-t) * 100%) calc(var(--lfv-u) * 100%),
      rgba(255, 255, 255, calc(0.7 + var(--lfv-g) * 0.2)) 0,
      rgba(210, 196, 255, 0.5) calc(16% - var(--lfv-g) * 6%),
      transparent 58%);
}
.lfv-src {
  position: absolute;
  left: calc(var(--lfv-t) * 100%);
  top: calc(var(--lfv-u) * 100%);
  width: 3.4cqw; height: 3.4cqw;
  margin: -1.7cqw 0 0 -1.7cqw;
  border-radius: 50%;
  background: #fff;
  border: 1px solid #141418;
  box-shadow: 0 0 0 1.4cqw rgba(255, 255, 255, 0.55);
}

.lfv-stage {
  position: absolute;
  left: 0; right: 0; top: 8cqw;
  height: 50cqw;
}
.lfv-vessel {
  position: absolute;
  left: 50%; top: 0;
  width: 27cqw; height: 40cqw;
  margin-left: -13.5cqw;
  overflow: hidden;
  border-radius: 13.5cqw 13.5cqw 1.2cqw 1.2cqw;
  background: linear-gradient(150deg, #4b3a36, #141418 72%);
}
/* the highlight slides over the body, tighter and brighter as the finish gets glossier */
.lfv-spec {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse calc(26% - var(--lfv-g) * 12%) calc(34% - var(--lfv-g) * 14%)
      at calc(10% + var(--lfv-t) * 80%) calc(8% + var(--lfv-u) * 60%),
      rgba(255, 255, 255, calc(0.34 + var(--lfv-g) * 0.5)),
      transparent 100%);
}
.lfv-base {
  position: absolute;
  left: 50%; top: 40cqw;
  width: 29cqw; height: 0.7cqw;
  margin-left: -14.5cqw;
  border-radius: 1cqw;
  background: rgba(20, 20, 24, 0.42);
}
/* the contact shadow leans away from the light */
.lfv-shadow {
  position: absolute;
  left: 50%; top: 38cqw;
  width: 30cqw; height: 5.6cqw;
  margin-left: -15cqw;
  border-radius: 50%;
  background: rgba(20, 20, 24, 0.22);
  filter: blur(1.4cqw);
  transform: translateX(calc((0.5 - var(--lfv-t)) * 12cqw));
}

.lfv-meta { position: absolute; left: 5cqw; right: 5cqw; bottom: 4.6cqw; }
.lfv-kick { margin: 0; font-family: var(--font-lab-mono, ui-monospace, monospace); font-size: max(9px, 2.6cqw); letter-spacing: 0.12em; text-transform: uppercase; color: #4f27e0; }
.lfv-name { margin: 1.2cqw 0 0; font-size: 7.2cqw; font-weight: 600; line-height: 1; letter-spacing: -0.04em; }
.lfv-row { display: flex; align-items: center; justify-content: space-between; margin-top: 3cqw; }
.lfv-finish { position: relative; display: flex; padding: 0.7cqw; border: 1px solid rgba(20, 20, 24, 0.25); border-radius: 999px; background: rgba(255, 255, 255, 0.7); }
.lfv-finish b { position: relative; z-index: 1; padding: 1.5cqw 2.8cqw; font-family: var(--font-lab-mono, ui-monospace, monospace); font-size: max(9px, 2.6cqw); font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; color: #5f5f68; }
.lfv-pill { position: absolute; z-index: 0; left: 0.7cqw; top: 0.7cqw; bottom: 0.7cqw; width: 13.2cqw; border-radius: 999px; background: #141418; animation: lfv-pill 6s linear infinite; }
@keyframes lfv-pill {
  0%, 33%   { transform: translateX(0); animation-timing-function: cubic-bezier(.3,1.3,.4,1); }
  34%, 66%  { transform: translateX(11.4cqw); animation-timing-function: cubic-bezier(.3,1.3,.4,1); }
  67%, 99%  { transform: translateX(22.8cqw); }
  100%      { transform: translateX(0); }
}
.lfv-f1 { animation: lfv-on1 6s linear infinite; }
.lfv-f2 { animation: lfv-on2 6s linear infinite; }
.lfv-f3 { animation: lfv-on3 6s linear infinite; }
@keyframes lfv-on1 { 0%, 33% { color: #f3f1e8; } 34%, 99% { color: #5f5f68; } 100% { color: #f3f1e8; } }
@keyframes lfv-on2 { 0%, 33% { color: #5f5f68; } 34%, 66% { color: #f3f1e8; } 67%, 100% { color: #5f5f68; } }
@keyframes lfv-on3 { 0%, 66% { color: #5f5f68; } 67%, 99% { color: #f3f1e8; } 100% { color: #5f5f68; } }
.lfv-view { padding: 1.6cqw 3.4cqw; border: 1px solid rgba(79, 39, 224, 0.4); border-radius: 999px; font-size: max(10px, 3cqw); font-weight: 600; color: #32119c; }

/* pause off screen; honour reduced motion */
.lfv-root, .lfv-root * { animation-play-state: paused; }
[data-inview] .lfv-root, [data-inview] .lfv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) {
  .lfv-root *, .lfv-root { animation: none !important; }
}
`;
