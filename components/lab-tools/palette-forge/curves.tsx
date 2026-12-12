"use client";
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Oklch } from "./color.ts";
import {
  chromaSamples,
  lightnessSamples,
  type ChromaCurve,
  type LightnessCurve,
} from "./ramp.ts";

const W = 280;
const H = 96;
const LEFT = 14;
const RIGHT = W - 14;
const TOP = 12;
const BOTTOM = 78;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Rounded so server and client markup agree despite float differences in Math.
const round2 = (n: number) => Math.round(n * 100) / 100;
function plotX(t: number): number {
  return round2(LEFT + clamp01(t) * (RIGHT - LEFT));
}
function plotY(v: number): number {
  return round2(BOTTOM - clamp01(v) * (BOTTOM - TOP));
}

function fromPointer(
  event: ReactPointerEvent<SVGSVGElement>,
): { t: number; v: number } {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * W;
  const y = ((event.clientY - rect.top) / rect.height) * H;
  return {
    t: clamp01((x - LEFT) / (RIGHT - LEFT)),
    v: clamp01((BOTTOM - y) / (BOTTOM - TOP)),
  };
}

function handleKeys(
  value: number,
  event: React.KeyboardEvent<SVGGElement>,
  onChange: (v: number) => void,
) {
  const step = event.shiftKey ? 0.05 : 0.01;
  let next: number | null = null;
  if (event.key === "ArrowUp" || event.key === "ArrowRight") next = value + step;
  if (event.key === "ArrowDown" || event.key === "ArrowLeft") next = value - step;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = 1;
  if (next === null) return;
  event.preventDefault();
  onChange(clamp01(next));
}

function Handles({
  items,
  drag,
  onStart,
}: {
  items: {
    id: string;
    x: number;
    y: number;
    label: string;
    value: number;
    onChange: (v: number) => void;
    text: string;
  }[];
  drag: string | null;
  onStart: (id: string) => void;
}) {
  return (
    <>
      {items.map((item) => (
        <g
          key={item.id}
          role="slider"
          tabIndex={0}
          aria-label={item.label}
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={Math.round(item.value * 1000) / 1000}
          aria-valuetext={item.text}
          className={`pf-handle${drag === item.id ? " is-dragging" : ""}`}
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.ownerSVGElement?.setPointerCapture(
              event.pointerId,
            );
            onStart(item.id);
          }}
          onKeyDown={(event) => handleKeys(item.value, event, item.onChange)}
        >
          <circle cx={item.x} cy={item.y} r={12} className="pf-handle-hit" />
          <circle cx={item.x} cy={item.y} r={5.2} className="pf-handle-dot" />
        </g>
      ))}
    </>
  );
}

export function LightnessCurveEditor({
  value,
  onChange,
}: {
  value: LightnessCurve;
  onChange: (next: LightnessCurve) => void;
}) {
  const [drag, setDrag] = useState<string | null>(null);
  const dragRef = useRef<string | null>(null);
  const samples = lightnessSamples(toCurve(value), 48);
  const path = samples
    .map(
      (sample, i) =>
        `${i === 0 ? "M" : "L"}${plotX(sample.t).toFixed(2)} ${plotY(sample.l).toFixed(2)}`,
    )
    .join(" ");

  const dragHandle = (event: ReactPointerEvent<SVGSVGElement>) => {
    const active = dragRef.current;
    if (!active) return;
    const { v } = fromPointer(event);
    onChange(
      active === "light"
        ? { ...value, light: v }
        : active === "mid"
          ? { ...value, mid: v }
          : { ...value, dark: v },
    );
  };

  return (
    <svg
      className="pf-curve"
      viewBox={`0 0 ${W} ${H}`}
      role="group"
      aria-label="Lightness curve editor"
      onPointerMove={(event) => {
        if (dragRef.current) dragHandle(event);
      }}
      onPointerUp={() => {
        dragRef.current = null;
        setDrag(null);
      }}
      onPointerCancel={() => {
        dragRef.current = null;
        setDrag(null);
      }}
    >
      <Grid />
      <path d={path} className="pf-curve-line" />
      <Handles
        drag={drag}
        onStart={(id) => {
          dragRef.current = id;
          setDrag(id);
        }}
        items={[
          {
            id: "light",
            x: plotX(0),
            y: plotY(value.light),
            label: "Lightest step lightness",
            value: value.light,
            onChange: (light) => onChange({ ...value, light }),
            text: `${Math.round(value.light * 100)} percent lightness`,
          },
          {
            id: "mid",
            x: plotX(0.5),
            y: plotY(value.mid),
            label: "Middle step lightness",
            value: value.mid,
            onChange: (mid) => onChange({ ...value, mid }),
            text: `${Math.round(value.mid * 100)} percent lightness`,
          },
          {
            id: "dark",
            x: plotX(1),
            y: plotY(value.dark),
            label: "Darkest step lightness",
            value: value.dark,
            onChange: (dark) => onChange({ ...value, dark }),
            text: `${Math.round(value.dark * 100)} percent lightness`,
          },
        ]}
      />
      <text x={LEFT} y={H - 4} className="pf-curve-axis">
        LIGHT
      </text>
      <text x={RIGHT} y={H - 4} textAnchor="end" className="pf-curve-axis">
        DARK
      </text>
    </svg>
  );
}

/** Identity guard so the graph always draws a valid curve. */
function toCurve(value: LightnessCurve): LightnessCurve {
  return {
    light: clamp01(value.light),
    mid: clamp01(value.mid),
    dark: clamp01(value.dark),
  };
}

export function ChromaCurveEditor({
  base,
  baseT,
  apex,
  value,
  onChange,
}: {
  base: Oklch;
  baseT: number;
  apex: number;
  value: ChromaCurve;
  onChange: (next: ChromaCurve) => void;
}) {
  const [drag, setDrag] = useState(false);
  const dragging = useRef(false);
  const peak = Math.min(0.4, Math.max(0, base.c * value.peak));
  const samples = chromaSamples(base, value, apex, 48);
  const path = samples
    .map(
      (sample, i) =>
        `${i === 0 ? "M" : "L"}${plotX(sample.t).toFixed(2)} ${plotY(sample.c / 0.4).toFixed(2)}`,
    )
    .join(" ");

  const dragHandle = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    const { t, v } = fromPointer(event);
    const nextApex = Math.min(0.96, Math.max(0.04, t));
    const nextPeak =
      base.c < 0.006 ? 0 : Math.min(1.5, Math.max(0.2, (v * 0.4) / base.c));
    onChange({ ...value, peak: nextPeak, shift: nextApex - baseT });
  };

  return (
    <svg
      className="pf-curve"
      viewBox={`0 0 ${W} ${H}`}
      role="group"
      aria-label="Chroma curve editor"
      onPointerMove={(event) => dragHandle(event)}
      onPointerUp={() => {
        dragging.current = false;
        setDrag(false);
      }}
      onPointerCancel={() => {
        dragging.current = false;
        setDrag(false);
      }}
    >
      <Grid chroma />
      <path d={path} className="pf-curve-line pf-curve-line--chroma" />
      <g
        role="slider"
        tabIndex={0}
        aria-label="Chroma peak strength and position"
        aria-valuemin={0}
        aria-valuemax={0.4}
        aria-valuenow={Math.round(peak * 1000) / 1000}
        aria-valuetext={`${Math.round(peak * 100)} percent chroma at ${Math.round(apex * 100)} percent lightness`}
        className={`pf-handle${drag ? " is-dragging" : ""}`}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
          dragging.current = true;
          setDrag(true);
        }}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 0.05 : 0.02;
          let nextPeak = value.peak;
          let nextShift = value.shift;
          if (event.key === "ArrowUp") nextPeak += step;
          else if (event.key === "ArrowDown") nextPeak -= step;
          else if (event.key === "ArrowRight") nextShift += step;
          else if (event.key === "ArrowLeft") nextShift -= step;
          else return;
          event.preventDefault();
          const nextApex = Math.min(
            0.96,
            Math.max(0.04, baseT + nextShift),
          );
          onChange({
            ...value,
            peak: Math.min(1.5, Math.max(0.2, nextPeak)),
            shift: nextApex - baseT,
          });
        }}
      >
        <circle
          cx={plotX(apex)}
          cy={plotY(peak / 0.4)}
          r={12}
          className="pf-handle-hit"
        />
        <circle
          cx={plotX(apex)}
          cy={plotY(peak / 0.4)}
          r={5.2}
          className="pf-handle-dot"
        />
      </g>
      <text x={LEFT} y={H - 4} className="pf-curve-axis">
        LIGHT
      </text>
      <text x={RIGHT} y={H - 4} textAnchor="end" className="pf-curve-axis">
        DARK
      </text>
      <text x={plotX(apex) + 9} y={plotY(peak / 0.4) - 8} className="pf-curve-tag">
        {Math.round(peak * 100)}%
      </text>
    </svg>
  );
}

function Grid({ chroma = false }: { chroma?: boolean }) {
  const rows = chroma ? [0.1, 0.2, 0.3] : [0.25, 0.5, 0.75];
  return (
    <g aria-hidden="true">
      <rect
        x={LEFT}
        y={TOP}
        width={RIGHT - LEFT}
        height={BOTTOM - TOP}
        className="pf-curve-frame"
      />
      {rows.map((row) => (
        <line
          key={row}
          x1={LEFT}
          x2={RIGHT}
          y1={plotY(chroma ? row / 0.4 : row)}
          y2={plotY(chroma ? row / 0.4 : row)}
          className="pf-curve-grid"
        />
      ))}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <line
          key={t}
          x1={plotX(t)}
          x2={plotX(t)}
          y1={TOP}
          y2={BOTTOM}
          className="pf-curve-grid"
        />
      ))}
    </g>
  );
}

