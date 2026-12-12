"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Art, editions, useStartEdition } from "@/components/playground/living-wordmark";

const INTRO_MS = 1300;
const FLY_MS = 650;
const noop = () => () => {};

/** Inline, runs before paint: decide whether the splash plays this session. */
export const splashGate = `try{var d=document.documentElement;d.dataset.labEd=String(Math.floor(Math.random()*${editions.length}));if(sessionStorage.getItem("lab-splash")||matchMedia("(prefers-reduced-motion: reduce)").matches){d.dataset.splash="skip"}else{d.dataset.splash="on"}}catch(e){document.documentElement.dataset.splash="skip"}`;

/**
 * Two inks register on paper, then the wordmark glides into the hero's own
 * slot while the paper dissolves. The hero underneath is already in the same
 * state, so the hand-off is not a cut: the splash simply becomes the page.
 */
export function Splash({ total }: { total: number }) {
  const [gone, setGone] = useState(false);
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const start = useStartEdition();
  const root = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (html.dataset.splash !== "on") return;
    try { sessionStorage.setItem("lab-splash", "1"); } catch {}
    let raf = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / (INTRO_MS - 150));
      const eased = 1 - Math.pow(1 - t, 3);
      if (counter.current) counter.current.textContent = String(Math.round(eased * total)).padStart(2, "0");
      if (bar.current) bar.current.style.transform = `scaleX(${eased})`;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const finish = () => {
      html.dataset.splash = "skip";
      window.dispatchEvent(new Event("lab-splash-done"));
      setGone(true);
    };

    timers.push(
      setTimeout(() => {
        const svg = art.current;
        const target = [...document.querySelectorAll<HTMLElement>(".living-wordmark")].find((el) => !root.current?.contains(el)) ?? null;
        const rootEl = root.current;
        if (!svg || !rootEl) return finish();
        const bg = rootEl.querySelector<HTMLElement>(".splash-bg");
        const chrome = rootEl.querySelectorAll<HTMLElement>(".splash-top, .splash-bottom, .splash-line");
        chrome.forEach((el) => el.animate([{ opacity: 0.8 }, { opacity: 0 }], { duration: 200, fill: "forwards", easing: "ease" }));
        if (!target) {
          // Not the home page: a plain, soft dissolve.
          rootEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: "forwards", easing: "ease" }).finished.then(finish);
          return;
        }
        const from = svg.getBoundingClientRect();
        const to = target.getBoundingClientRect();
        const sx = to.width / from.width;
        const sy = to.height / from.height;
        svg.style.transformOrigin = "0 0";
        svg.animate(
          [
            { transform: "translate(0px, 0px) scale(1, 1)" },
            { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${sx}, ${sy})` },
          ],
          { duration: FLY_MS, fill: "forwards", easing: "cubic-bezier(0.76, 0, 0.18, 1)" },
        );
        bg?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FLY_MS - 150, delay: 150, fill: "forwards", easing: "ease-in-out" });
        timers.push(
          setTimeout(() => {
            // Reveal the hero under the splash, let it paint, then retire the splash.
            html.dataset.splash = "landed";
            requestAnimationFrame(() => requestAnimationFrame(finish));
          }, FLY_MS + 30),
        );
      }, INTRO_MS),
    );
    return () => { cancelAnimationFrame(raf); timers.forEach(clearTimeout); };
  }, [total]);

  if (gone) return null;
  const skip = () => {
    document.documentElement.dataset.splash = "skip";
    window.dispatchEvent(new Event("lab-splash-done"));
    setGone(true);
  };
  return (
    <div className="splash" ref={root} aria-hidden="true" onClick={skip}>
      <div className="splash-bg" />
      <div className="splash-top">
        <span>Interface Lab</span>
        <span>An internet playground</span>
      </div>
      {mounted && (
        <div className={`living-wordmark splash-card wm-${editions[start]}`} ref={art}>
          <svg className="wm-svg" viewBox="0 0 1200 440" key={start}>
            <Art name={editions[start]} />
          </svg>
        </div>
      )}
      <div className="splash-bottom">
        <span>Setting up the lab</span>
        <span className="splash-count"><span ref={counter}>00</span> / {total}</span>
      </div>
      <i className="splash-line" ref={bar} />
    </div>
  );
}
