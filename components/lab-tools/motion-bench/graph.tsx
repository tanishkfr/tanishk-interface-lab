"use client";
import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useElementSize } from "@/components/lab-kit";
import { LIMITS, clamp, round, type Bezier } from "./model";
import type { Frame } from "./model";
import {
  curveTitle,
  fmtMs,
  overshootLabel,
  type MotionCurve,
} from "./curve";
import type { BenchRegister } from "./benches";

type Props = {
  curveA: MotionCurve;
  curveB: MotionCurve;
  compare: boolean;
  total: number;
  register: BenchRegister;
  onBezierChange?: (b: Bezier) => void;
};

function pathFor(
  curve: MotionCurve,
  total: number,
  left: number,
  plotW: number,
  sy: (value: number) => number,
  steps = 170,
) {
  const dur = Math.min(curve.durationMs, total);
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * dur;
    const x = left + (t / total) * plotW;
    const y = sy(curve.valueAt(t));
    d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d;
}

function velocityPath(
  curve: MotionCurve,
  total: number,
  left: number,
  plotW: number,
  baseY: number,
  amplitude: number,
  steps = 110,
) {
  const dur = Math.min(curve.durationMs, total);
  let max = 1e-6;
  for (let i = 0; i <= steps; i++) {
    max = Math.max(max, Math.abs(curve.velocityAt((i / steps) * dur)));
  }
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * dur;
    const x = left + (t / total) * plotW;
    const y = baseY - (curve.velocityAt(t) / max) * amplitude;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d;
}

export function CurveGraph({
  curveA,
  curveB,
  compare,
  total,
  register,
  onBezierChange,
}: Props) {
  const [wrapRef, size] = useElementSize<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const lineA = useRef<SVGLineElement>(null);
  const dotA = useRef<SVGCircleElement>(null);
  const lineB = useRef<SVGLineElement>(null);
  const dotB = useRef<SVGCircleElement>(null);
  const drag = useRef<1 | 2 | null>(null);

  const W = Math.max(240, size.width || 640);
  const H = Math.max(120, size.height || 240);
  const left = W < 420 ? 38 : 46;
  const right = 18;
  const top = 18;
  const bottom = 30;
  const plotW = Math.max(40, W - left - right);
  const plotH = Math.max(40, H - top - bottom);

  const low = Math.min(0, curveA.min, compare ? curveB.min : 0);
  const high = Math.max(1, curveA.max, compare ? curveB.max : 1);
  const padY = Math.max(0.1, (high - low) * 0.12);
  const yMin = low - padY;
  const yMax = high + padY;
  const sy = useCallback(
    (value: number) => top + ((yMax - value) / (yMax - yMin)) * plotH,
    [top, plotH, yMax, yMin],
  );
  const sxTime = useCallback(
    (ms: number) => left + (clamp(ms, 0, total) / total) * plotW,
    [left, plotW, total],
  );

  const editable = curveA.mode === "bezier" && !!onBezierChange;
  const bezier = curveA.settings.bezier;
  // Handles live in the A curve's own time domain, which can be shorter than
  // the comparison timeline. Everything else stays on the shared axis.
  const handleSpan = plotW * (Math.min(curveA.durationMs, total) / total);
  const hx = (x: number) => left + x * handleSpan;
  const hy = (y: number) => sy(y);

  const moveHandle = (which: 1 | 2, clientX: number, clientY: number) => {
    const el = svgRef.current;
    if (!el || !onBezierChange) return;
    const rect = el.getBoundingClientRect();
    const nx = clamp((clientX - rect.left - left) / Math.max(1, handleSpan), 0, 1);
    const ny = clamp(
      yMax - ((clientY - rect.top - top) / plotH) * (yMax - yMin),
      LIMITS.y.min,
      LIMITS.y.max,
    );
    const next: Bezier =
      which === 1
        ? { ...bezier, x1: round(nx, 3), y1: round(ny, 3) }
        : { ...bezier, x2: round(nx, 3), y2: round(ny, 3) };
    onBezierChange(next);
  };

  const nudge = (which: 1 | 2, key: string, shift: boolean) => {
    if (!onBezierChange) return;
    const step = shift ? 0.05 : 0.01;
    const next = { ...bezier };
    if (key === "ArrowLeft") {
      if (which === 1) next.x1 -= step;
      else next.x2 -= step;
    } else if (key === "ArrowRight") {
      if (which === 1) next.x1 += step;
      else next.x2 += step;
    } else if (key === "ArrowUp") {
      if (which === 1) next.y1 += step;
      else next.y2 += step;
    } else if (key === "ArrowDown") {
      if (which === 1) next.y1 -= step;
      else next.y2 -= step;
    } else {
      return;
    }
    onBezierChange({
      x1: round(clamp(next.x1, 0, 1), 3),
      y1: round(clamp(next.y1, LIMITS.y.min, LIMITS.y.max), 3),
      x2: round(clamp(next.x2, 0, 1), 3),
      y2: round(clamp(next.y2, LIMITS.y.min, LIMITS.y.max), 3),
    });
  };

  useEffect(
    () =>
      register((frame: Frame) => {
        const ta = Math.min(frame.a.t, curveA.durationMs);
        const xa = sxTime(ta);
        const ya = sy(curveA.valueAt(ta));
        if (lineA.current) {
          lineA.current.setAttribute("x1", String(xa));
          lineA.current.setAttribute("x2", String(xa));
        }
        if (dotA.current) {
          dotA.current.setAttribute("cx", String(xa));
          dotA.current.setAttribute("cy", String(ya));
        }
        if (compare) {
          const tb = Math.min(frame.b.t, curveB.durationMs);
          const xb = sxTime(tb);
          const yb = sy(curveB.valueAt(tb));
          if (lineB.current) {
            lineB.current.setAttribute("x1", String(xb));
            lineB.current.setAttribute("x2", String(xb));
          }
          if (dotB.current) {
            dotB.current.setAttribute("cx", String(xb));
            dotB.current.setAttribute("cy", String(yb));
          }
        }
      }),
    [register, curveA, curveB, compare, total, left, plotW, plotH, top, yMax, yMin, sxTime, sy],
  );

  const pathA = pathFor(curveA, total, left, plotW, sy);
  const pathB = compare ? pathFor(curveB, total, left, plotW, sy) : "";
  const velBase = top + plotH;
  const velAmp = Math.min(30, plotH * 0.14);
  const velA = velocityPath(curveA, total, left, plotW, velBase, velAmp);
  const areaA = `${pathA}L${(left + (Math.min(curveA.durationMs, total) / total) * plotW).toFixed(1)} ${sy(0).toFixed(1)}L${left} ${sy(0).toFixed(1)}Z`;

  const showPeak = curveA.overshoot >= 0.004;
  const peakX = sxTime(curveA.peakMs);
  const peakY = sy(curveA.max);
  const peakAnchor = peakX > left + plotW - 90 ? "end" : "start";

  // x ticks: a few round numbers under the plot
  const tickCount = plotW < 360 ? 3 : 5;
  const ticks = Array.from({ length: tickCount }, (_, i) => i / (tickCount - 1));

  return (
    <div className="mb-graph-wrap" ref={wrapRef}>
      <svg
        ref={svgRef}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="group"
        aria-label={`Curve graph. A ${curveTitle(curveA.mode)} curve, settles in ${fmtMs(curveA.durationMs)}, overshoot ${overshootLabel(curveA.overshoot)}.${compare ? ` B ${curveTitle(curveB.mode)} curve, settles in ${fmtMs(curveB.durationMs)}, overshoot ${overshootLabel(curveB.overshoot)}.` : ""} The solid line is progress, the faint line is velocity.`}
        className="mb-graph-svg"
        onPointerMove={(e: PointerEvent<SVGSVGElement>) => {
          if (!drag.current) return;
          moveHandle(drag.current, e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <defs>
          <linearGradient id="mb-fill-a" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" className="mb-stop-a" stopOpacity="0.2" />
            <stop offset="100%" className="mb-stop-a" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((f) => (
          <line
            key={`gx${f}`}
            className="mb-g-grid"
            x1={left + plotW * f}
            x2={left + plotW * f}
            y1={top}
            y2={top + plotH}
          />
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <line
            key={`gy${v}`}
            className="mb-g-grid"
            x1={left}
            x2={left + plotW}
            y1={sy(v)}
            y2={sy(v)}
          />
        ))}
        <line className="mb-g-base" x1={left} x2={left + plotW} y1={sy(0)} y2={sy(0)} />
        <line className="mb-g-target" x1={left} x2={left + plotW} y1={sy(1)} y2={sy(1)} />

        <text x={left - 10} y={sy(1) + 4} textAnchor="end" className="mb-g-tick">100%</text>
        <text x={left - 10} y={sy(0) + 4} textAnchor="end" className="mb-g-tick">0</text>
        {ticks.map((f, i) => (
          <text
            key={`tx${f}`}
            x={left + plotW * f}
            y={H - 8}
            textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}
            className="mb-g-tick"
          >
            {i === 0 ? "0" : fmtMs(total * f)}
          </text>
        ))}

        <path className="mb-g-vel" d={velA} />
        <text x={left + plotW - 2} y={velBase - 8} textAnchor="end" className="mb-g-vel-label">
          Velocity
        </text>

        {compare ? (
          <path className="mb-g-line-b" d={pathB} />
        ) : null}

        <path d={areaA} fill="url(#mb-fill-a)" />
        <path className="mb-g-line-a" d={pathA} />

        {showPeak ? (
          <g>
            <circle className="mb-g-peak" cx={peakX} cy={peakY} r="3.5" />
            <text
              x={peakX + (peakAnchor === "end" ? -10 : 10)}
              y={Math.max(top + 12, peakY - 8)}
              textAnchor={peakAnchor}
              className="mb-g-note"
            >
              {overshootLabel(curveA.overshoot)} overshoot
            </text>
          </g>
        ) : null}

        <line ref={lineA} className="mb-g-play-a" x1={left} x2={left} y1={top} y2={top + plotH} />
        {compare ? (
          <line ref={lineB} className="mb-g-play-b" x1={left} x2={left} y1={top} y2={top + plotH} />
        ) : null}

        {editable ? (
          <g>
            <line className="mb-g-tangent" x1={left} y1={sy(0)} x2={hx(bezier.x1)} y2={hy(bezier.y1)} />
            <line className="mb-g-tangent" x1={hx(1)} y1={sy(1)} x2={hx(bezier.x2)} y2={hy(bezier.y2)} />
            <circle className="mb-g-anchor" cx={left} cy={sy(0)} r="4.5" />
            <circle className="mb-g-anchor" cx={hx(1)} cy={sy(1)} r="4.5" />
            {([1, 2] as const).map((which) => {
              const x = which === 1 ? bezier.x1 : bezier.x2;
              const y = which === 1 ? bezier.y1 : bezier.y2;
              return (
                <g
                  key={which}
                  className="mb-handle-g"
                  tabIndex={0}
                  role="slider"
                  aria-label={`Control point ${which}. Use arrow keys to move, shift for larger steps.`}
                  aria-valuemin={0}
                  aria-valuemax={1}
                  aria-valuenow={x}
                  aria-valuetext={`x ${x.toFixed(2)}, y ${y.toFixed(2)}`}
                  onPointerDown={(e: PointerEvent<SVGGElement>) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = which;
                    moveHandle(which, e.clientX, e.clientY);
                  }}
                  onKeyDown={(e: KeyboardEvent<SVGGElement>) => {
                    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
                    if (!keys.includes(e.key)) return;
                    e.preventDefault();
                    nudge(which, e.key, e.shiftKey);
                  }}
                >
                  <circle
                    cx={hx(x)}
                    cy={hy(y)}
                    r="20"
                    fill="transparent"
                    pointerEvents="all"
                    className="mb-handle-hit"
                  />
                  <circle className="mb-handle-halo" cx={hx(x)} cy={hy(y)} r="15" />
                  <circle className="mb-handle" cx={hx(x)} cy={hy(y)} r="8" />
                </g>
              );
            })}
          </g>
        ) : null}

        <circle ref={dotA} className="mb-g-dot-a" cx={left} cy={sy(0)} r="5.5" />
        {compare ? <circle ref={dotB} className="mb-g-dot-b" cx={left} cy={sy(0)} r="5.5" /> : null}
      </svg>
    </div>
  );
}
