"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

/* Eleven finishes for the same letterforms. Every one has its own entrance,
   then a quiet, fully legible hold. The font never changes; the material does. */
export const editions = [
  "riso",
  "terminal",
  "sticker",
  "aurora",
  "slice",
  "extrude",
  "topo",
  "melt",
  "marquee",
  "stitch",
  "foil",
] as const;
export type Edition = (typeof editions)[number];

/** Which style this page load opens on; chosen by the inline gate script. */
const noop = () => () => {};
export const useStartEdition = () =>
  useSyncExternalStore(
    noop,
    () => Number(document.documentElement.dataset.labEd ?? 0) % editions.length,
    () => 0,
  );

const WORD = "LAB/".split("");
const at = (i: number) => 70 + i * 270;
const len = (l: string) => (l === "/" ? 180 : 250);

/** One <text> per letter. `render` can return several stacked layers. */
function letters(
  render: (letter: string, i: number) => ReactNode,
  group?: string,
) {
  return WORD.map((l, i) =>
    group ? (
      <g
        key={i}
        className={group}
        style={{ "--letter": i } as CSSProperties}
      >
        {render(l, i)}
      </g>
    ) : (
      <g key={i}>{render(l, i)}</g>
    ),
  );
}
function T({
  l,
  i,
  className,
  style,
}: {
  l: string;
  i: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <text
      x={at(i)}
      y="355"
      textLength={len(l)}
      lengthAdjust="spacingAndGlyphs"
      className={className}
      style={{ "--letter": i, ...style } as CSSProperties}
    >
      {l}
    </text>
  );
}
function plain(cls?: string) {
  return function renderLetter(l: string, i: number) {
    return <T l={l} i={i} className={cls} />;
  };
}

const flat = () => WORD.map((l, i) => <T key={i} l={l} i={i} />);

export function Art({ name }: { name: Edition }) {
  switch (name) {
    case "riso":
      return (
        <>
          <defs>
            <filter id="wm-grain" x="0" y="0" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency=".9"
                numOctaves="2"
                seed="4"
              />
              <feColorMatrix values="0 0 0 0 .2  0 0 0 0 .15  0 0 0 0 .1  0 0 0 .9 -.25" />
            </filter>
          </defs>
          <g className="riso riso-blue">{letters(plain("riso-t"))}</g>
          <g className="riso riso-pink">{letters(plain("riso-t"))}</g>
          <rect
            width="1200"
            height="440"
            filter="url(#wm-grain)"
            className="riso-grain"
          />
        </>
      );

    case "terminal":
      return (
        <>
          <defs>
            <filter id="wm-glow" x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="9" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <pattern
              id="wm-scan"
              width="8"
              height="6"
              patternUnits="userSpaceOnUse"
            >
              <rect width="8" height="2" fill="#000" opacity=".28" />
            </pattern>
          </defs>
          <g filter="url(#wm-glow)">
            {letters(plain("term-t"), "term-g")}
            <rect className="term-cursor" x="70" y="90" width="46" height="265" />
          </g>
          <rect width="1200" height="440" fill="url(#wm-scan)" />
        </>
      );

    case "sticker":
      return (
        <>
          <defs>
            <pattern
              id="wm-confetti"
              width="60"
              height="60"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="10" cy="12" r="3" fill="#ff7aa8" />
              <circle cx="42" cy="38" r="3" fill="#ffb938" />
              <path d="M30 6l4 6-6 0z" fill="#58c2a5" />
              <path d="M8 44h9" stroke="#7a6cf0" strokeWidth="3" strokeLinecap="round" />
            </pattern>
          </defs>
          <rect width="1200" height="440" fill="url(#wm-confetti)" opacity=".65" />
          {letters(
            (l, i) => (
              <>
                <T l={l} i={i} className="stk-shadow" />
                <T l={l} i={i} className="stk-edge" />
                <T l={l} i={i} className="stk-face" />
              </>
            ),
            "stk",
          )}
        </>
      );

    case "aurora":
      return (
        <>
          <defs>
            <clipPath id="wm-aur-clip">{flat()}</clipPath>
            <filter id="wm-aur-blur" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="46" />
            </filter>
          </defs>
          <g clipPath="url(#wm-aur-clip)" className="aur">
            <rect width="1200" height="440" fill="#0a1022" />
            <g filter="url(#wm-aur-blur)">
              <circle className="aur-a" cx="200" cy="220" r="150" fill="#35e0c0" />
              <circle className="aur-b" cx="520" cy="140" r="170" fill="#8a6bff" />
              <circle className="aur-c" cx="800" cy="300" r="160" fill="#ff5fb0" />
              <circle className="aur-d" cx="1030" cy="170" r="150" fill="#4aa8ff" />
            </g>
          </g>
          {letters(plain("aur-line"))}
        </>
      );

    case "slice":
      return (
        <>
          <defs>
            {Array.from({ length: 5 }, (_, s) => (
              <clipPath key={s} id={`wm-slice-${s}`}>
                <rect x="0" y={62 + s * 59} width="1200" height="60" />
              </clipPath>
            ))}
          </defs>
          {Array.from({ length: 5 }, (_, s) => (
            <g key={s} clipPath={`url(#wm-slice-${s})`}>
              <g
                className={`slice slice-${s % 2 ? "b" : "a"}`}
                style={{ "--row": s } as CSSProperties}
              >
                {letters(plain())}
              </g>
            </g>
          ))}
        </>
      );

    case "extrude":
      return (
        <>
          {Array.from({ length: 22 }, (_, k) => 22 - k).map((k) => (
            <g
              key={k}
              className="ext"
              style={
                {
                  "--k": k,
                  "--dx": `${k * 2.8}px`,
                  "--dy": `${k * 2.8}px`,
                  "--shade": `hsl(${232 + k * 0.4} ${70 - k}% ${44 - k * 1.45}%)`,
                } as CSSProperties
              }
            >
              {letters(plain("ext-t"))}
            </g>
          ))}
          <g className="ext-face">{letters(plain("ext-top"))}</g>
        </>
      );

    case "topo":
      return (
        <>
          {[8, 7, 6, 5, 4, 3, 2, 1].map((k) => (
            <g
              key={k}
              className={`topo topo-${k % 2 ? "a" : "b"}`}
              style={
                { "--w": `${k * 9}px`, "--ring": 8 - k } as CSSProperties
              }
            >
              {letters(plain("topo-t"))}
            </g>
          ))}
          <g className="topo-core">{letters(plain("topo-t"))}</g>
        </>
      );

    case "melt":
      return (
        <>
          <defs>
            {["a", "b"].map((id, n) => (
              <filter
                key={id}
                id={`wm-melt-${id}`}
                x="-10%"
                y="-20%"
                width="120%"
                height="140%"
              >
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency={n ? ".01 .028" : ".013 .03"}
                  numOctaves="2"
                  seed={n ? 9 : 3}
                  result="n"
                />
                <feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G">
                  <animate
                    attributeName="scale"
                    values="190;0"
                    dur={n ? "1.9s" : "1.5s"}
                    fill="freeze"
                    calcMode="spline"
                    keyTimes="0;1"
                    keySplines=".16 .84 .3 1"
                  />
                </feDisplacementMap>
              </filter>
            ))}
          </defs>
          <g filter="url(#wm-melt-b)" className="melt-back">
            {letters(plain("melt-b"))}
          </g>
          <g filter="url(#wm-melt-a)" className="melt-front">
            {letters(plain("melt-f"))}
          </g>
        </>
      );

    case "marquee":
      return (
        <>
          <defs>
            <filter id="wm-bulb" x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="6" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {letters(plain("mq-body"))}
          <g filter="url(#wm-bulb)">
            {letters(plain("mq-bulb"), "mq-g")}
          </g>
        </>
      );

    case "stitch":
      return (
        <>
          <defs>
            <pattern
              id="wm-thread"
              width="9"
              height="9"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="9" height="9" fill="#2a3d6c" />
              <path d="M0 4.5H9" stroke="#f5ead2" strokeWidth="3.2" />
            </pattern>
            <pattern
              id="wm-weave"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
            >
              <path d="M0 0H6M0 3H6" stroke="#ffffff" strokeOpacity=".05" />
              <path d="M0 0V6M3 0V6" stroke="#000" strokeOpacity=".08" />
            </pattern>
          </defs>
          <rect width="1200" height="440" fill="url(#wm-weave)" />
          {letters(
            (l, i) => (
              <>
                <T l={l} i={i} className="st-fill" />
                <T l={l} i={i} className="st-seam" />
              </>
            ),
            "st",
          )}
        </>
      );

    case "foil":
      return (
        <>
          <defs>
            <clipPath id="wm-foil-clip">{flat()}</clipPath>
            <linearGradient
              id="wm-foil"
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2="420"
              y2="0"
              spreadMethod="repeat"
              gradientTransform="rotate(24)"
            >
              <stop offset="0" stopColor="#ff7bd5" />
              <stop offset=".2" stopColor="#ffe08a" />
              <stop offset=".4" stopColor="#7dffd2" />
              <stop offset=".6" stopColor="#6fb4ff" />
              <stop offset=".8" stopColor="#b585ff" />
              <stop offset="1" stopColor="#ff7bd5" />
            </linearGradient>
            <linearGradient id="wm-sheen" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset=".5" stopColor="#fff" stopOpacity=".85" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g clipPath="url(#wm-foil-clip)" className="foil">
            <g className="foil-bands">
              <rect x="-600" y="-200" width="2400" height="900" fill="url(#wm-foil)" />
            </g>
            <rect
              className="foil-sheen"
              x="-200"
              y="0"
              width="200"
              height="440"
              fill="url(#wm-sheen)"
              transform="skewX(-18)"
            />
          </g>
        </>
      );
  }
}

export function HeroPress() {
  const start = useStartEdition();
  const [offset, setOffset] = useState(0);
  const edition = (start + offset) % editions.length;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setInterval> | undefined;
    let visible = true;
    const update = () => {
      clearInterval(timer);
      const waiting = document.documentElement.dataset.splash === "on";
      if (visible && !document.hidden && !media.matches && !waiting)
        timer = setInterval(() => {
          if (!media.matches && visible && !document.hidden)
            setOffset((n) => n + 1);
        }, 3400);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    if (root.current) observer.observe(root.current);
    media.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("lab-splash-done", update);
    update();
    return () => {
      clearInterval(timer);
      observer.disconnect();
      media.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("lab-splash-done", update);
    };
  }, []);
  const name = editions[edition];
  return (
    <div ref={root} className={`living-wordmark wm-${name}`} data-edition={edition}>
      <h1 className="sr-only">LAB/ — An internet playground.</h1>
      <svg
        key={name}
        className="wm-svg"
        viewBox="0 0 1200 440"
        role="img"
        aria-label="LAB, a changing typographic edition"
      >
        <Art name={name} />
      </svg>
    </div>
  );
}
