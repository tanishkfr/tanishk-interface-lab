"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useElementSize } from "@/components/lab-kit";
import {
  BACKDROP_LABEL,
  KIND_LABEL,
  type ElementKind,
  type SurfaceSpec,
} from "./model";

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4.6 11.4 11.4 4.6M5.8 4.6h5.6v5.6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="7" cy="7" r="4.2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="m10.2 10.2 3 3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The demo content inside each live element. Decorative, never interactive. */
function SurfaceContent({
  kind,
  spec,
}: {
  kind: ElementKind;
  spec: SurfaceSpec;
}) {
  if (kind === "button") {
    return (
      <div className="sl-content sl-button">
        <span>Publish surface</span>
        <ArrowIcon />
      </div>
    );
  }

  if (kind === "input") {
    return (
      <div className="sl-content sl-input">
        <SearchIcon />
        <span className="sl-placeholder">Search surfaces</span>
        <span className="sl-kbd">⌘K</span>
      </div>
    );
  }

  if (kind === "avatar") {
    return (
      <div className="sl-content sl-avatar">
        <span className="sl-monogram">AS</span>
        <span className="sl-status" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="sl-content sl-card">
      <div className="sl-card-head">
        <span className="sl-mark" aria-hidden="true" />
        <span className="sl-brand">Surface</span>
        <span className="sl-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
      <h2 className="sl-title">A quieter surface</h2>
      <p className="sl-copy">
        Three shadows, one corner, and grain you can barely see.
      </p>
      <div className="sl-spec" aria-hidden="true">
        <span>
          {spec.layers.length} layer{spec.layers.length === 1 ? "" : "s"}
        </span>
        <span>
          {spec.squircle
            ? `n ${spec.squircleN.toFixed(1)}`
            : `radius ${Math.round(spec.radius)}`}
        </span>
        <span>{Math.round(spec.grain * 100)}% grain</span>
      </div>
      <div className="sl-card-foot">
        <span className="sl-mini" aria-hidden="true">
          AS
        </span>
        <span className="sl-person">
          <strong>Ada Sørensen</strong>
          <span>Surface design</span>
        </span>
        <span className="sl-pill">
          View
          <ArrowIcon />
        </span>
      </div>
    </div>
  );
}

export function SurfaceStage({
  spec,
  liveCss,
  onResize,
  onResizeEnd,
}: {
  spec: SurfaceSpec;
  liveCss: string;
  onResize: (width: number, height: number) => void;
  onResizeEnd: () => void;
}) {
  const [frameRef, frame] = useElementSize<HTMLDivElement>();
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const scale =
    frame.width > 40 && frame.height > 40
      ? Math.max(
          0.2,
          Math.min(
            1,
            (frame.width - 44) / spec.width,
            (frame.height - 44) / spec.height,
          ),
        )
      : 1;
  const visualScale = Math.floor(scale * 1000) / 1000;

  const description = [
    `Live preview: a ${KIND_LABEL[spec.kind].toLowerCase()} ${Math.round(
      spec.width,
    )} by ${Math.round(spec.height)} pixels`,
    spec.squircle
      ? `true squircle, n ${spec.squircleN.toFixed(1)}`
      : `rounded by ${spec.radius} pixels`,
    `${spec.layers.length} shadow layers`,
    spec.glass ? `glass, ${spec.glassBlur} pixel blur` : "no glass",
    `${Math.round(spec.grain * 100)} percent grain`,
  ].join(", ");

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      width: spec.width,
      height: spec.height,
    };
    setDragging(true);
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    onResize(
      start.width + (event.clientX - start.x) / visualScale,
      start.height + (event.clientY - start.y) / visualScale,
    );
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    onResizeEnd();
  };

  return (
    <div
      className="sl-stage"
      role="img"
      aria-label={description}
      data-dragging={dragging ? "true" : "false"}
    >
      <style>{liveCss}</style>

      <div className="sl-top">
        <span className="sl-tagline">
          <strong>Surface Lab</strong>
        </span>
        <span>
          {KIND_LABEL[spec.kind]} · {Math.round(spec.width)} ×{" "}
          {Math.round(spec.height)}
        </span>
      </div>

      <div className="sl-frame" ref={frameRef}>
        <div
          className={`sl-backdrop sl-backdrop--${spec.backdrop}`}
          data-sl-backdrop
          aria-hidden="true"
        />
        <div className="sl-center">
          <div
            className="sl-shell"
            style={{
              width: spec.width,
              height: spec.height,
              ...(visualScale < 1
                ? { transform: `scale(${visualScale})` }
                : null),
            }}
          >
            <div className="sl-live" data-sl-surface>
              <SurfaceContent kind={spec.kind} spec={spec} />
            </div>

            {spec.compare ? (
              <div
                className="sl-compare"
                style={{ borderRadius: `${spec.radius}px` }}
                aria-hidden="true"
              >
                <span className="sl-compare-tag">
                  radius {Math.round(spec.radius)}
                </span>
              </div>
            ) : null}

            <div
              className="sl-resize"
              role="presentation"
              title="Drag to resize"
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            />
          </div>
        </div>
      </div>

      <div className="sl-foot">
        <span>Ground · {BACKDROP_LABEL[spec.backdrop]}</span>
        <span>
          {spec.squircle ? `n ${spec.squircleN.toFixed(1)}` : `r ${Math.round(spec.radius)}`}
          {" · "}
          {spec.layers.length} layer{spec.layers.length === 1 ? "" : "s"}
          {spec.glass ? " · glass" : ""}
        </span>
      </div>
    </div>
  );
}
