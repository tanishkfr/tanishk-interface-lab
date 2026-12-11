"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { cssModel, filterMarkup, type PaneSize } from "./css-fallback";
import type { GlassParams } from "./params";

const FILTER_ID = "lg-fb-refract";

/**
 * Shown when WebGL2 is missing or the shader cannot run. The same glass, built from
 * backdrop-filter and an SVG displacement map over a DOM picture. It stays draggable.
 */
export function CssGlassStage({
  params,
  reason,
  onSize,
}: {
  params: GlassParams;
  reason: string;
  onSize: (size: PaneSize) => void;
}) {
  const root = useRef<HTMLDivElement | null>(null);
  const lens = params.shape === "lens";
  const size = useMemo<PaneSize>(
    () => (lens ? { w: 240, h: 240 } : { w: 340, h: 210 }),
    [lens],
  );
  const [pos, setPos] = useState({ x: 0.5, y: 0.42 });
  const [dragging, setDragging] = useState(false);
  const grab = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => onSize(size), [size, onSize]);

  const model = useMemo(() => cssModel(params, size), [params, size]);
  const markup = useMemo(() => filterMarkup(model, FILTER_ID), [model]);
  const blur = `blur(${model.blurPx}px) saturate(${model.saturate})`;

  const place = (clientX: number, clientY: number) => {
    const el = root.current;
    const g = grab.current;
    if (!el || !g) return;
    const r = el.getBoundingClientRect();
    const x = (clientX - r.left - g.dx) / Math.max(r.width, 1);
    const y = (clientY - r.top - g.dy) / Math.max(r.height, 1);
    setPos({ x: Math.min(Math.max(x, 0.05), 0.95), y: Math.min(Math.max(y, 0.05), 0.95) });
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = root.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    grab.current = {
      dx: e.clientX - r.left - pos.x * r.width,
      dy: e.clientY - r.top - pos.y * r.height,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d: Record<string, [number, number]> = {
      ArrowLeft: [-0.02, 0],
      ArrowRight: [0.02, 0],
      ArrowUp: [0, -0.02],
      ArrowDown: [0, 0.02],
    };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    setPos((p) => ({
      x: Math.min(Math.max(p.x + v[0], 0.05), 0.95),
      y: Math.min(Math.max(p.y + v[1], 0.05), 0.95),
    }));
  };

  return (
    <div className="lg-fb" ref={root} data-lg-mode="css">
      <svg
        width="0"
        height="0"
        style={{ position: "absolute" }}
        aria-hidden="true"
        focusable="false"
        dangerouslySetInnerHTML={{ __html: markup }}
      />
      <h2 className="lg-fb-head">
        Light bends toward the <span>curious.</span>
      </h2>
      <div className="lg-fb-cards" aria-hidden="true">
        <div className="lg-fb-card">
          LATENCY<strong>42 ms</strong>
        </div>
        <div className="lg-fb-card">
          FRAME RATE<strong>60 fps</strong>
        </div>
        <div className="lg-fb-card">
          INDEX<strong>1.52</strong>
        </div>
        <div className="lg-fb-card">
          SPREAD<strong>0.42</strong>
        </div>
      </div>
      <div
        className="lg-fb-pane"
        role="group"
        tabIndex={0}
        aria-label="Glass pane. Drag to move it, or use the arrow keys."
        data-drag={dragging}
        style={{
          width: size.w,
          height: size.h,
          borderRadius: model.radius,
          background: model.tint,
          boxShadow: model.boxShadow,
          WebkitBackdropFilter: blur,
          backdropFilter: `url(#${FILTER_ID}) ${blur}`,
          transform: `translate(calc(${pos.x * 100}cqw - ${size.w / 2}px), calc(${pos.y * 100}cqh - ${size.h / 2}px))`,
        }}
        onPointerDown={onDown}
        onPointerMove={(e) => dragging && place(e.clientX, e.clientY)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={onKey}
      />
      <div className="lg-fb-msg" role="status">
        <strong>The shader is not running here</strong>
        {reason} This is the CSS version of the glass. The panel controls still shape it.
      </div>
    </div>
  );
}
