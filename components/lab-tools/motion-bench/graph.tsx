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

const ACID = "#e5e94b";
const CORAL = "#ff795b";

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
  const H = Math.max(120, size.height || 190);
  const left = W < 420 ? 24 : 32;
  const right = 12;
  const top = 14;
  const bottom = 20;
  const plotW = Math.max(40, W - left - right);
  const plotH = Math.max(40, H - top - bottom);

  const low = Math.min(0, curveA.min, compare ? curveB.min : 0);
  const high = Math.max(1, curveA.max, compare ? curveB.max : 1);
  const padY = Math.max(0.04, (high - low) * 0.1);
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

  const nudge = (
    which: 1 | 2,
    key: string,
    shift: boolean,
  ) => {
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
  const velBase = top + plotH - 10;
  const velAmp = Math.min(24, plotH * 0.2);
  const velA = velocityPath(curveA, total, left, plotW, velBase, velAmp);
  const velB = compare ? velocityPath(curveB, total, left, plotW, velBase, velAmp) : "";
  const areaA = `${pathA}L${(left + (Math.min(curveA.durationMs, total) / total) * plotW).toFixed(1)} ${(top + plotH).toFixed(1)}L${left} ${(top + plotH).toFixed(1)}Z`;
  const areaB = compare
    ? `${pathB}L${(left + (Math.min(curveB.durationMs, total) / total) * plotW).toFixed(1)} ${(top + plotH).toFixed(1)}L${left} ${(top + plotH).toFixed(1)}Z`
    : "";

  const peaks = [{ curve: curveA, color: ACID, side: "A" }];

  return (
    <div className="mb-graph-card">
      <div className="mb-graph-head">
        <span className="mb-eyebrow">Response</span>
        <div className="mb-legend">
          <span className="mb-legend-item">
            <i style={{ background: ACID }} />
            A · {curveTitle(curveA.mode)}
            <em>{fmtMs(curveA.durationMs)}</em>
          </span>
          {compare ? (
            <span className="mb-legend-item">
              <i style={{ background: CORAL }} />
              B · {curveTitle(curveB.mode)}
              <em>{fmtMs(curveB.durationMs)}</em>
            </span>
          ) : null}
        </div>
      </div>
      <div className="mb-graph-canvas" ref={wrapRef}>
        <svg
          ref={svgRef}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="group"
          aria-label={`Curve graph. A ${curveTitle(curveA.mode)} curve, settles in ${fmtMs(curveA.durationMs)}, overshoot ${overshootLabel(curveA.overshoot)}.${compare ? ` B ${curveTitle(curveB.mode)} curve, settles in ${fmtMs(curveB.durationMs)}, overshoot ${overshootLabel(curveB.overshoot)}.` : ""} The solid line is progress, the dashed line is velocity.`}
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
              <stop offset="0%" stopColor={ACID} stopOpacity="0.16" />
              <stop offset="100%" stopColor={ACID} stopOpacity="0" />
            </linearGradient>
            <linearGradient id="mb-fill-b" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CORAL} stopOpacity="0.13" />
              <stop offset="100%" stopColor={CORAL} stopOpacity="0" />
            </linearGradient>
          </defs>

          <rect
            x={left}
            y={top}
            width={plotW}
            height={plotH}
            fill="rgba(255,255,255,0.015)"
            stroke="rgba(255,255,255,0.07)"
          />
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={left + plotW * f}
              x2={left + plotW * f}
              y1={top}
              y2={top + plotH}
              stroke="rgba(255,255,255,0.05)"
            />
          ))}
          {[0.25, 0.5, 0.75].map((v) => (
            <line
              key={`y${v}`}
              x1={left}
              x2={left + plotW}
              y1={sy(v)}
              y2={sy(v)}
              stroke="rgba(255,255,255,0.04)"
            />
          ))}
          <line x1={left} x2={left + plotW} y1={sy(0)} y2={sy(0)} stroke="rgba(255,255,255,0.12)" strokeDasharray="2 4" />
          <line x1={left} x2={left + plotW} y1={sy(1)} y2={sy(1)} stroke="rgba(255,255,255,0.2)" strokeDasharray="4 4" />
          <text x={left - 6} y={sy(1) + 3} textAnchor="end" className="mb-graph-tick">1</text>
          <text x={left + plotW - 2} y={sy(1) - 4} textAnchor="end" className="mb-graph-tick">target</text>
          <text x={left - 6} y={sy(0) + 3} textAnchor="end" className="mb-graph-tick">0</text>
          <text x={left} y={H - 5} className="mb-graph-tick">0</text>
          <text x={left + plotW} y={H - 5} textAnchor="end" className="mb-graph-tick">
            {fmtMs(total)}
          </text>

          {compare ? (
            <>
              <path d={areaB} fill="url(#mb-fill-b)" />
              <path
                d={pathB}
                fill="none"
                stroke={CORAL}
                strokeWidth="1.7"
                strokeDasharray="6 4"
                opacity="0.95"
              />
              <path d={velB} fill="none" stroke={CORAL} strokeWidth="1" strokeDasharray="2 4" opacity="0.45" />
              <line x1={sxTime(curveB.durationMs)} x2={sxTime(curveB.durationMs)} y1={top} y2={top + plotH} stroke={CORAL} opacity="0.25" />
            </>
          ) : null}

          <path d={areaA} fill="url(#mb-fill-a)" />
          <path d={pathA} fill="none" stroke={ACID} strokeWidth="2" strokeLinecap="round" />
          <path d={velA} fill="none" stroke={ACID} strokeWidth="1" strokeDasharray="2 4" opacity="0.55" />
          <text
            x={left + plotW - 2}
            y={velBase - 2}
            textAnchor="end"
            className="mb-graph-vel"
            fill={ACID}
          >
            velocity
          </text>
          <line x1={sxTime(curveA.durationMs)} x2={sxTime(curveA.durationMs)} y1={top} y2={top + plotH} stroke={ACID} opacity="0.25" />

          {peaks.map(({ curve, color, side }) => {
            if (curve.overshoot < 0.004) return null;
            const px = sxTime(curve.peakMs);
            const py = sy(curve.max);
            const anchor = px > left + plotW - 54 ? "end" : "start";
            return (
              <g key={side}>
                <circle cx={px} cy={py} r="2.6" fill={color} />
                <text
                  x={px + (anchor === "end" ? -6 : 6)}
                  y={Math.max(top + 10, py - 7)}
                  textAnchor={anchor}
                  className="mb-graph-note"
                  fill={color}
                >
                  {side} {overshootLabel(curve.overshoot)}
                </text>
              </g>
            );
          })}

          <line ref={lineA} x1={left} x2={left} y1={top} y2={top + plotH} stroke={ACID} strokeWidth="1" opacity="0.55" />
          <circle ref={dotA} cx={left} cy={sy(0)} r="3.6" fill={ACID} stroke="#121017" strokeWidth="1.5" />
          {compare ? (
            <>
              <line ref={lineB} x1={left} x2={left} y1={top} y2={top + plotH} stroke={CORAL} strokeWidth="1" opacity="0.55" />
              <circle ref={dotB} cx={left} cy={sy(0)} r="5.4" fill="none" stroke={CORAL} strokeWidth="1.8" />
            </>
          ) : null}

          {editable ? (
            <g>
              <line x1={left} y1={sy(0)} x2={hx(bezier.x1)} y2={hy(bezier.y1)} stroke="rgba(255,255,255,0.18)" />
              <line x1={hx(1)} y1={sy(1)} x2={hx(bezier.x2)} y2={hy(bezier.y2)} stroke="rgba(255,255,255,0.18)" />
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
                      r="16"
                      fill="transparent"
                      pointerEvents="all"
                      className="mb-handle-hit"
                    />
                    <circle
                      className="mb-handle"
                      cx={hx(x)}
                      cy={hy(y)}
                      r="7"
                      fill="#121017"
                      stroke={ACID}
                      strokeWidth="2"
                    />
                  </g>
                );
              })}
            </g>
          ) : null}
        </svg>
      </div>
      <div className="mb-graph-foot">
        <span>settle <b>{fmtMs(curveA.durationMs)}</b></span>
        <span>overshoot <b>{overshootLabel(curveA.overshoot)}</b></span>
        <span>peak <b>{fmtMs(curveA.peakMs)}</b></span>
        {curveA.spring ? (
          <span>ζ <b>{curveA.spring.zeta.toFixed(2)}</b></span>
        ) : (
          <span>
            x1 <b>{curveA.settings.bezier.x1.toFixed(2)}</b> · x2{" "}
            <b>{curveA.settings.bezier.x2.toFixed(2)}</b>
          </span>
        )}
        <span className="mb-graph-key">
          {editable ? "solid progress · dashed velocity · drag the points" : "solid progress · dashed velocity"}
        </span>
      </div>
    </div>
  );
}
