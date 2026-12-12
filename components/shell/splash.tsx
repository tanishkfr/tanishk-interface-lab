"use client";
import { useEffect, useState, type CSSProperties } from "react";

export type SplashPiece = { slug: string; name: string };

const WORD = "LAB/".split("");
const FRAME_MS = 85;
const START_MS = 280;

/** Inline, runs before paint: decide whether the splash plays this session. */
export const splashGate = `try{var d=document.documentElement;if(sessionStorage.getItem("lab-splash")||matchMedia("(prefers-reduced-motion: reduce)").matches){d.dataset.splash="skip"}else{d.dataset.splash="on"}}catch(e){document.documentElement.dataset.splash="skip"}`;

/**
 * The letters are windows. They flick through every piece in the Lab (real
 * captures), the counter ticks in step, the slash lights up, and a shutter
 * closes to reveal the site. Plays once a session; a click skips it.
 */
export function Splash({ pieces }: { pieces: SplashPiece[] }) {
  const [gone, setGone] = useState(false);
  const [frame, setFrame] = useState(0);
  const total = pieces.length;

  useEffect(() => {
    if (document.documentElement.dataset.splash !== "on") return;
    try { sessionStorage.setItem("lab-splash", "1"); } catch {}
    let n = 0;
    let interval: ReturnType<typeof setInterval> | undefined;
    const begin = setTimeout(() => {
      interval = setInterval(() => {
        n += 1;
        setFrame(Math.min(n, total - 1));
        if (n >= total - 1) clearInterval(interval);
      }, FRAME_MS);
    }, START_MS);
    const done = setTimeout(() => {
      document.documentElement.dataset.splash = "skip";
      setGone(true);
    }, START_MS + total * FRAME_MS + 1500);
    return () => { clearTimeout(begin); clearInterval(interval); clearTimeout(done); };
  }, [total]);

  if (gone) return null;
  const skip = () => {
    document.documentElement.dataset.splash = "skip";
    setGone(true);
  };
  const exitDelay = `${(START_MS + total * FRAME_MS + 300) / 1000}s`;
  const current = pieces[frame];
  return (
    <div className="splash" aria-hidden="true" onClick={skip} style={{ "--exit": exitDelay, "--lit": `${(START_MS + total * FRAME_MS) / 1000}s` } as CSSProperties}>
      <div className="splash-top">
        <span>Interface Lab</span>
        <span>An internet playground</span>
      </div>
      <svg className="splash-svg" viewBox="0 0 1200 440">
        <defs>
          <clipPath id="splash-clip">
            {WORD.slice(0, 3).map((l, i) => (
              <text key={i} x={70 + i * 270} y="355" textLength="250" lengthAdjust="spacingAndGlyphs">{l}</text>
            ))}
          </clipPath>
        </defs>
        <g clipPath="url(#splash-clip)" className="splash-window">
          <rect width="1200" height="440" fill="#f3f1e8" />
          {pieces.map((p, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <image
              key={p.slug}
              href={`/previews/${p.slug}.jpg`}
              width="1200"
              height="440"
              preserveAspectRatio="xMidYMid slice"
              style={{ display: i === frame ? "inline" : "none" }}
            />
          ))}
        </g>
        <g className="splash-outline">
          {WORD.slice(0, 3).map((l, i) => (
            <text key={i} x={70 + i * 270} y="355" textLength="250" lengthAdjust="spacingAndGlyphs">{l}</text>
          ))}
        </g>
        <text className="splash-slash" x={70 + 3 * 270} y="355" textLength="180" lengthAdjust="spacingAndGlyphs">/</text>
      </svg>
      <div className="splash-bottom">
        <span className="splash-name">{current?.name}</span>
        <span className="splash-count">{String(frame + 1).padStart(2, "0")} / {total}</span>
      </div>
      <div className="splash-ticks">
        {pieces.map((p, i) => <i key={p.slug} className={i <= frame ? "on" : ""} />)}
      </div>
    </div>
  );
}
