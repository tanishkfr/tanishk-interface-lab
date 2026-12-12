"use client";
import { useEffect, useMemo, useRef } from "react";
import { maxChromaInGamut, oklchToRgbRaw } from "./color.ts";
import type { RampStep } from "./ramp.ts";
import {
  PLANE_CMAX,
  gamutEdge,
  lerpHue,
  planePoint,
  type PlaneBox,
} from "./view.ts";

const BOX: PlaneBox = {
  width: 320,
  height: 262,
  padL: 30,
  padR: 12,
  padT: 12,
  padB: 34,
};
const CW = 176;
const CH = 128;
const L_TICKS = [0, 0.25, 0.5, 0.75, 1];
const C_TICKS = [0, 0.1, 0.2, 0.3];

function paintPlane(canvas: HTMLCanvasElement, hue: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.createImageData(CW, CH);
  const px = image.data;
  const cell = PLANE_CMAX / CW;
  for (let y = 0; y < CH; y++) {
    const l = 1 - (y + 0.5) / CH;
    const edge = maxChromaInGamut(l, hue, 1e-4);
    for (let x = 0; x < CW; x++) {
      const c = (x + 0.5) * cell;
      const alpha = Math.min(1, Math.max(0, (edge - c) / cell + 0.5));
      const i = (y * CW + x) * 4;
      if (alpha <= 0) {
        px[i + 3] = 0;
        continue;
      }
      const rgb = oklchToRgbRaw({ l, c, h: hue });
      px[i] = Math.max(0, Math.min(255, Math.round(rgb.r)));
      px[i + 1] = Math.max(0, Math.min(255, Math.round(rgb.g)));
      px[i + 2] = Math.max(0, Math.min(255, Math.round(rgb.b)));
      px[i + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
}

/**
 * Lightness × chroma at the ramp's hue. The coloured region is the sRGB gamut;
 * the line is the ramp walking through it, and hollow rings mark where a step
 * asked for more chroma than sRGB can hold.
 */
export function GamutPlane({
  hue,
  steps,
  baseIndex,
  activeIndex,
  onPick,
  reduced,
}: {
  hue: number;
  steps: RampStep[];
  baseIndex: number;
  activeIndex: number;
  onPick: (index: number) => void;
  reduced: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shownHue = useRef<number | null>(null);
  const frame = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = CW;
    canvas.height = CH;
    const from = shownHue.current;
    if (from === null || reduced) {
      shownHue.current = hue;
      paintPlane(canvas, hue);
      return;
    }
    const start = performance.now();
    const length = 520;
    cancelAnimationFrame(frame.current);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / length);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = lerpHue(from, hue, eased);
      shownHue.current = current;
      paintPlane(canvas, current);
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [hue, reduced]);

  const edge = useMemo(
    () =>
      gamutEdge(hue, 56)
        .map((p, i) => {
          const pt = planePoint(p.l, p.c, BOX);
          return `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
        })
        .join(" "),
    [hue],
  );

  const line = steps
    .map((s, i) => {
      const pt = planePoint(s.oklch.l, s.oklch.c, BOX);
      return `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    })
    .join(" ");

  const innerW = BOX.width - BOX.padL - BOX.padR;
  const innerH = BOX.height - BOX.padT - BOX.padB;

  return (
    <div
      className="pf-plane"
      style={{ aspectRatio: `${BOX.width} / ${BOX.height}` }}
    >
      <canvas
        ref={canvasRef}
        className="pf-plane-canvas"
        aria-hidden="true"
        style={{
          left: `${(BOX.padL / BOX.width) * 100}%`,
          top: `${(BOX.padT / BOX.height) * 100}%`,
          width: `${(innerW / BOX.width) * 100}%`,
          height: `${(innerH / BOX.height) * 100}%`,
        }}
      />
      <svg
        viewBox={`0 0 ${BOX.width} ${BOX.height}`}
        className="pf-plane-svg"
        role="img"
        aria-label={`Lightness and chroma at hue ${Math.round(hue)} degrees. The coloured area is the sRGB gamut and the line is the ramp.`}
      >
        {L_TICKS.map((l) => {
          const y = planePoint(l, 0, BOX).y;
          return (
            <g key={`l-${l}`}>
              <line
                x1={BOX.padL}
                x2={BOX.width - BOX.padR}
                y1={y}
                y2={y}
                className="pf-plane-grid"
              />
              <text x={BOX.padL - 7} y={y + 3} textAnchor="end" className="pf-plane-tick">
                {l === 0 ? "0" : l === 1 ? "1" : l.toFixed(2).replace(/0$/, "")}
              </text>
            </g>
          );
        })}
        {C_TICKS.map((c) => {
          const x = planePoint(0, c, BOX).x;
          return (
            <g key={`c-${c}`}>
              <line
                x1={x}
                x2={x}
                y1={BOX.padT}
                y2={BOX.height - BOX.padB}
                className="pf-plane-grid"
              />
              <text
                x={x}
                y={BOX.height - BOX.padB + 14}
                textAnchor="middle"
                className="pf-plane-tick"
              >
                {c === 0 ? "0" : c.toFixed(1)}
              </text>
            </g>
          );
        })}
        <text
          x={BOX.width - BOX.padR}
          y={BOX.height - 4}
          textAnchor="end"
          className="pf-plane-axis"
        >
          CHROMA →
        </text>
        <path d={edge} className="pf-plane-edge" />
        <path
          d={line}
          className="pf-plane-line"
          style={{ d: `path("${line}")` }}
        />
        {steps.map((s, i) => {
          const pt = planePoint(s.oklch.l, s.oklch.c, BOX);
          const ghost = s.clipped
            ? planePoint(s.oklch.l, Math.min(PLANE_CMAX, s.requestedChroma), BOX)
            : null;
          const active = i === activeIndex;
          return (
            <g key={s.step} aria-hidden="true">
              {ghost ? (
                <g
                  className="pf-plane-pos"
                  style={{ transform: `translate(${ghost.x}px, ${ghost.y}px)` }}
                >
                  <circle r={3} className="pf-plane-ghost" />
                </g>
              ) : null}
              <g
                className="pf-plane-pos"
                style={{ transform: `translate(${pt.x}px, ${pt.y}px)` }}
                onClick={() => onPick(i)}
              >
                <circle r={13} className="pf-plane-hit" />
                {active ? <circle r={9} className="pf-plane-active" /> : null}
                <circle
                  r={i === baseIndex ? 6 : 4.4}
                  fill={s.hex}
                  className="pf-plane-dot"
                />
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
