import "@/components/lab/keycap-button/keycap-button.css";

/**
 * CATALOG PREVIEW — Keycap Button.
 * The real keycap, alone on a flat plate, pressing itself. It reuses the
 * component's own stylesheet and markup, and scripts the interaction with
 * CSS keyframes: the ⌘ ↵ legend lights, the key sinks and its wall
 * collapses, the legend rolls Send → spinner → ✓ Sent, the key springs back
 * and the label resets. Pure CSS: no timers, no listeners.
 */

const SINK = "translateY(var(--kc-d))";
const SHADOW_REST =
  "inset 0 2px 0 rgba(255,255,255,.5), inset 0 -3px 0 rgba(37,38,32,.1), 0 var(--kc-d) 0 var(--kc-wall)";
const SHADOW_SUNK =
  "inset 0 2px 0 rgba(255,255,255,.28), inset 0 -2px 0 rgba(37,38,32,.12), 0 0 0 var(--kc-wall)";

const STYLE = `
.kcpv-root{position:relative;width:100%;height:100%;overflow:hidden;background:#dcd4f1;container-type:inline-size;display:grid;place-items:center}
.kcpv-root .kc-root{--kc-h:23cqw;--kc-fs:7.8cqw;--kc-d:2.8cqw;--kc-r:6cqw}
.kcpv-root .kc-face{visibility:visible}
.kcpv-btn{display:inline-block;padding-bottom:var(--kc-d)}
.kcpv-root .kc-cap{animation:kcpv-cap 5s linear infinite}
.kcpv-root .kc-face--idle{animation:kcpv-idle 5s linear infinite}
.kcpv-root .kc-face--working{animation:kcpv-working 5s linear infinite}
.kcpv-root .kc-face--done{animation:kcpv-done 5s linear infinite}
.kcpv-root .kc-check{animation:kcpv-draw 5s linear infinite}
.kcpv-root .kc-kbd{animation:kcpv-kbd 5s linear infinite}
.kcpv-root .kc-kbd:nth-child(2){animation-name:kcpv-kbd2}
@keyframes kcpv-cap{
  0%,10%{transform:none;box-shadow:${SHADOW_REST}}
  14%,57%{transform:${SINK};box-shadow:${SHADOW_SUNK}}
  61%{transform:translateY(-.9cqw);box-shadow:${SHADOW_REST}}
  67%,100%{transform:none;box-shadow:${SHADOW_REST}}
}
@keyframes kcpv-idle{
  0%,15%{opacity:1;transform:none;filter:none}
  19%,88%{opacity:0;transform:translateY(-55%);filter:blur(3px)}
  89%{opacity:0;transform:translateY(55%);filter:blur(3px)}
  94%,100%{opacity:1;transform:none;filter:none}
}
@keyframes kcpv-working{
  0%,16%{opacity:0;transform:translateY(55%);filter:blur(3px)}
  21%,53%{opacity:1;transform:none;filter:none}
  58%,100%{opacity:0;transform:translateY(-55%);filter:blur(3px)}
}
@keyframes kcpv-done{
  0%,56%{opacity:0;transform:translateY(55%);filter:blur(3px)}
  62%,85%{opacity:1;transform:none;filter:none}
  90%,100%{opacity:0;transform:translateY(-55%);filter:blur(3px)}
}
@keyframes kcpv-draw{
  0%,60%{stroke-dashoffset:18}
  67%,86%{stroke-dashoffset:0}
  87%,100%{stroke-dashoffset:18}
}
@keyframes kcpv-kbd{
  0%,7%{background:color-mix(in srgb,var(--kc-text) 8%,transparent);color:var(--kc-text);border-color:color-mix(in srgb,var(--kc-text) 38%,transparent);box-shadow:0 1.5px 0 color-mix(in srgb,var(--kc-text) 38%,transparent);transform:none}
  9%,19%{background:var(--kc-text);color:var(--kc-face);border-color:var(--kc-text);box-shadow:0 0 0 var(--kc-text);transform:translateY(1.5px)}
  23%,100%{background:color-mix(in srgb,var(--kc-text) 8%,transparent);color:var(--kc-text);border-color:color-mix(in srgb,var(--kc-text) 38%,transparent);box-shadow:0 1.5px 0 color-mix(in srgb,var(--kc-text) 38%,transparent);transform:none}
}
@keyframes kcpv-kbd2{
  0%,9%{background:color-mix(in srgb,var(--kc-text) 8%,transparent);color:var(--kc-text);border-color:color-mix(in srgb,var(--kc-text) 38%,transparent);box-shadow:0 1.5px 0 color-mix(in srgb,var(--kc-text) 38%,transparent);transform:none}
  11%,19%{background:var(--kc-text);color:var(--kc-face);border-color:var(--kc-text);box-shadow:0 0 0 var(--kc-text);transform:translateY(1.5px)}
  23%,100%{background:color-mix(in srgb,var(--kc-text) 8%,transparent);color:var(--kc-text);border-color:color-mix(in srgb,var(--kc-text) 38%,transparent);box-shadow:0 1.5px 0 color-mix(in srgb,var(--kc-text) 38%,transparent);transform:none}
}
.kcpv-root, .kcpv-root * { animation-play-state: paused; }
[data-inview] .kcpv-root, [data-inview] .kcpv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .kcpv-root *, .kcpv-root { animation: none !important; } }
`;

export default function KeycapButtonPreview() {
  return (
    <div className="kcpv-root" aria-hidden="true">
      <style>{STYLE}</style>
      <span className="kc-root" data-tone="acid" data-phase="idle">
        <span className="kcpv-btn">
          <span className="kc-cap">
            <span className="kc-faces">
              <span className="kc-face kc-face--idle">Send</span>
              <span className="kc-face kc-face--working">
                <svg className="kc-spin" viewBox="0 0 20 20" width="1.05em" height="1.05em">
                  <circle className="kc-spin-track" cx="10" cy="10" r="7.5" />
                  <circle className="kc-spin-arc" cx="10" cy="10" r="7.5" />
                </svg>
              </span>
              <span className="kc-face kc-face--done">
                <svg className="kc-check" viewBox="0 0 20 20" width="1.05em" height="1.05em">
                  <path d="M4.5 10.5 8.3 14.2 15.6 6" />
                </svg>
                Sent
              </span>
            </span>
            <span className="kc-keys">
              <kbd className="kc-kbd">⌘</kbd>
              <kbd className="kc-kbd">↵</kbd>
            </span>
          </span>
        </span>
      </span>
    </div>
  );
}
