import type { CSSProperties, ReactNode } from "react";

/**
 * CATALOG PREVIEW — Spring Disclosure.
 * The real product accordion (Rove task lamp), running by itself: rows open
 * and close in turn with springy height, the plus turns into a minus, the
 * content fades in and the siblings reflow, while the product block above
 * stays put. CSS only, 6 s, seamless. Each row is driven by one registered
 * number (--sdv-o, 0 closed / 1 open) so height, icon and fade stay in step.
 */

const fx = (n: number) => Number(n.toFixed(3));

// Row k opens at OPEN[k] and closes at the next change; every change takes
// MOVE percent. The loop starts with row 0 fully open and ends the same way.
const MOVE = 9;
const CHANGES = [16, 41, 66, 91];
const SPRING = "cubic-bezier(.34,1.5,.5,1)";
const CLOSE = "cubic-bezier(.5,0,.2,1)";

function rowKf(k: number) {
  const n = 4;
  const opens = (CHANGES[(k + n - 1) % n]); // change that opens row k
  const closes = CHANGES[k]; // change that closes row k
  let kf = "";
  if (k === 0) {
    kf += `0%,${closes}%{--sdv-o:1;animation-timing-function:${CLOSE}}${closes + MOVE}%,${opens}%{--sdv-o:0;animation-timing-function:${SPRING}}100%{--sdv-o:1}`;
  } else {
    kf += `0%,${opens}%{--sdv-o:0;animation-timing-function:${SPRING}}${fx(opens + MOVE)}%,${closes}%{--sdv-o:1;animation-timing-function:${CLOSE}}${closes + MOVE}%,100%{--sdv-o:0}`;
  }
  return `@keyframes sdv-o${k}{${kf}}`;
}

const CSS = `
@property --sdv-o{syntax:'<number>';inherits:true;initial-value:0}
.sdv-root{container-type:inline-size;width:100%;height:100%;overflow:hidden;background:#f0eadf}
.sdv-stage{display:flex;height:100%;align-items:center;justify-content:center;font-family:var(--font-lab-sans),system-ui,sans-serif;color:#20261f}
.sdv-card{width:86cqw;height:84cqw;overflow:hidden;border:1px solid #20261f;border-radius:3.4cqw;background:#fffdf8;box-shadow:2cqw 2cqw 0 #20261f}
.sdv-prod{display:flex;align-items:center;gap:4cqw;padding:3.2cqw 4.4cqw 3.2cqw}
.sdv-art{position:relative;flex:none;width:18cqw;height:18cqw;overflow:hidden;border-radius:2cqw;background:#e9e1d1}
.sdv-art svg{display:block;width:100%;height:100%}
.sdv-eyebrow{margin:0;color:#2d5a43;font-family:var(--font-lab-mono),ui-monospace,monospace;font-size:max(9px,2.8cqw);font-weight:600;line-height:1;letter-spacing:.12em;text-transform:uppercase}
.sdv-name{margin:1.4cqw 0 0;font-size:9.6cqw;font-weight:700;line-height:1;letter-spacing:-.05em}
.sdv-price{margin:1.6cqw 0 0;font-size:3.9cqw;font-weight:600;line-height:1}
.sdv-price span{margin-left:1.4cqw;color:#6c716a;font-size:3.2cqw;font-weight:500}
.sdv-list{border-top:1px solid rgb(32 38 31 / .14)}
.sdv-item{border-bottom:1px solid rgb(32 38 31 / .14);background:rgb(45 90 67 / calc(var(--sdv-o) * .05))}
.sdv-item:last-child{border-bottom:0}
.sdv-trig{display:flex;height:9.2cqw;align-items:center;justify-content:space-between;padding:0 4.4cqw}
.sdv-title{font-size:max(9px,4.2cqw);font-weight:550;letter-spacing:-.008em}
.sdv-icon{position:relative;width:5cqw;height:5cqw;flex:none;transform:rotate(calc(var(--sdv-o) * 90deg))}
.sdv-icon i{position:absolute;left:.4cqw;top:2.1cqw;width:4.2cqw;height:.46cqw;border-radius:1cqw;background:currentColor}
.sdv-icon i:last-child{transform:rotate(calc(90deg - var(--sdv-o) * 90deg))}
.sdv-panel{height:max(0cqw,calc(var(--sdv-o) * var(--h)));overflow:hidden}
.sdv-content{padding:0 4.4cqw 3.2cqw;font-size:max(9px,3.7cqw);line-height:1.5;opacity:clamp(0,calc((var(--sdv-o) - .3) * 1.8),1);transform:translateY(calc((1 - var(--sdv-o)) * -1.4cqw))}
.sdv-content p{margin:0}
.sdv-lines{display:grid;gap:.8cqw;margin:0;padding:0;list-style:none}
.sdv-lines li{display:flex;gap:2.4cqw}
.sdv-lines em{color:#2d5a43;font-family:var(--font-lab-mono),ui-monospace,monospace;font-size:max(9px,2.9cqw);font-style:normal;letter-spacing:.06em}
.sdv-specs{display:grid;gap:.9cqw;margin:0}
.sdv-specs div{display:grid;grid-template-columns:16cqw 1fr;gap:2cqw}
.sdv-specs dt{margin:0;color:#6c716a;font-family:var(--font-lab-mono),ui-monospace,monospace;font-size:max(9px,2.9cqw);letter-spacing:.06em;text-transform:uppercase}
.sdv-specs dd{margin:0}
.sdv-r0{animation:sdv-o0 6s infinite}.sdv-r1{animation:sdv-o1 6s infinite}.sdv-r2{animation:sdv-o2 6s infinite}.sdv-r3{animation:sdv-o3 6s infinite}
${[0, 1, 2, 3].map(rowKf).join("\n")}
.sdv-root, .sdv-root * { animation-play-state: paused; }
[data-inview] .sdv-root, [data-inview] .sdv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .sdv-root *, .sdv-root { animation: none !important; } .sdv-r0{--sdv-o:1} }
`;

type Row = { title: string; h: number; body: ReactNode };

const ROWS: Row[] = [
  {
    title: "Overview",
    h: 15.4,
    body: <p>A quiet desk lamp with a hand-tilted shade and a weighted base. Made to be repaired.</p>,
  },
  {
    title: "In the box",
    h: 20.5,
    body: (
      <ul className="sdv-lines">
        <li><em>01</em>Rove task lamp, assembled</li>
        <li><em>02</em>Linen shade, natural</li>
        <li><em>03</em>2.4 m braided cable</li>
      </ul>
    ),
  },
  {
    title: "Specifications",
    h: 20.5,
    body: (
      <dl className="sdv-specs">
        <div><dt>Height</dt><dd>42 cm, up to 54 cm</dd></div>
        <div><dt>Light</dt><dd>2700 K, 480 lm</dd></div>
        <div><dt>Power</dt><dd>USB-C, 18 W adapter</dd></div>
      </dl>
    ),
  },
  {
    title: "Care and repair",
    h: 15.4,
    body: <p>Repairs go to independent workshops. Enter a postcode to find the nearest.</p>,
  },
];

export default function SpringDisclosurePreview() {
  return (
    <div className="sdv-root">
      <style>{CSS}</style>
      <div className="sdv-stage">
        <article className="sdv-card" aria-hidden="true">
          <div className="sdv-prod">
            <div className="sdv-art">
              <svg viewBox="70 96 180 240" role="presentation" focusable="false">
                <rect x="70" y="96" width="180" height="240" fill="#e9e1d1" />
                <ellipse cx="160" cy="322" rx="62" ry="8" fill="#2b3d32" opacity="0.14" />
                <path d="M132 124h56l-9 62h-38Z" fill="#f2ecdc" stroke="#2b3d32" strokeWidth="3" />
                <path d="M160 186v92" stroke="#2b3d32" strokeWidth="6" />
                <path d="M130 278h60" stroke="#2b3d32" strokeWidth="6" strokeLinecap="round" />
                <circle cx="160" cy="216" r="11" fill="#2b3d32" />
                <circle cx="160" cy="216" r="4" fill="#f2ecdc" />
                <path d="M124 124h72" stroke="#2b3d32" strokeWidth="3" />
              </svg>
            </div>
            <div>
              <p className="sdv-eyebrow">Task light / 2025</p>
              <p className="sdv-name">Rove</p>
              <p className="sdv-price">
                £148<span>incl. VAT</span>
              </p>
            </div>
          </div>

          <div className="sdv-list">
            {ROWS.map((r, i) => (
              <div key={r.title} className={`sdv-item sdv-r${i}`}>
                <div className="sdv-trig">
                  <span className="sdv-title">{r.title}</span>
                  <span className="sdv-icon">
                    <i />
                    <i />
                  </span>
                </div>
                <div className="sdv-panel" style={{ "--h": `${r.h}cqw` } as CSSProperties}>
                  <div className="sdv-content">{r.body}</div>
                </div>
              </div>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}
