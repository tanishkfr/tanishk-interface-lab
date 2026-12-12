"use client";
import { useEffect, useRef, useState } from "react";

const WORD = "LAB/".split("");
/** Inline, runs before paint: decide whether the splash plays this session. */
export const splashGate = `try{var d=document.documentElement;if(sessionStorage.getItem("lab-splash")||matchMedia("(prefers-reduced-motion: reduce)").matches){d.dataset.splash="skip"}else{d.dataset.splash="on"}}catch(e){document.documentElement.dataset.splash="skip"}`;

export function Splash({ total }: { total: number }) {
  const [gone, setGone] = useState(false);
  const counter = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (document.documentElement.dataset.splash !== "on") return;
    try { sessionStorage.setItem("lab-splash", "1"); } catch {}
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1500);
      const eased = 1 - Math.pow(1 - t, 3);
      if (counter.current) counter.current.textContent = String(Math.round(eased * total)).padStart(2, "0");
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const done = setTimeout(() => {
      document.documentElement.dataset.splash = "skip";
      setGone(true);
    }, 2300);
    return () => { cancelAnimationFrame(raf); clearTimeout(done); };
  }, [total]);
  if (gone) return null;
  const skip = () => {
    document.documentElement.dataset.splash = "skip";
    setGone(true);
  };
  return (
    <div className="splash" aria-hidden="true" onClick={skip}>
      <div className="splash-top">
        <span>Interface Lab</span>
        <span>An internet playground</span>
      </div>
      <svg className="splash-svg" viewBox="0 0 1200 440">
        {WORD.map((l, i) => (
          <g key={i} className="splash-letter" style={{ "--i": i } as React.CSSProperties}>
            <text x={70 + i * 270} y="355" textLength={l === "/" ? 180 : 250} lengthAdjust="spacingAndGlyphs">{l}</text>
          </g>
        ))}
      </svg>
      <div className="splash-bottom">
        <span>Setting up the lab</span>
        <span className="splash-count"><span ref={counter}>00</span> / {total}</span>
      </div>
      <div className="splash-bar"><i /></div>
    </div>
  );
}
