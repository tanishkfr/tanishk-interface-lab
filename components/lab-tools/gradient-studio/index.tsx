"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Button,
  CodeTabs,
  ColorField,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Select,
  Slider,
  Toggle,
  canvasToBlob,
  copyText,
  downloadBlob,
  recordCanvas,
  useElementSize,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import { GradientEngine, GradientError, type GradientErrorCode } from "./engine.ts";
import {
  PNG_MODES,
  canvasExport,
  cssExport,
  glslExport,
  pngSize,
  thumbStyle,
  type PngMode,
} from "./exporters.ts";
import {
  ASPECT_OPTIONS,
  DEFAULT_PARAMS,
  LIMITS,
  MAX_POINTS,
  MIN_POINTS,
  PRESETS,
  clampParams,
  frameSize,
  paramsFromPreset,
  presetName,
  randomizeParams,
  type AspectId,
  type GradientParams,
  type Point,
  type PresetId,
} from "./presets.ts";
import { decodeHash, encodeHash } from "./share.ts";
import "./gradient-studio.css";

type Status = "boot" | "ready" | "lost" | GradientErrorCode;

const REC_SECONDS = 6;

const FAILURES: Record<GradientErrorCode, { title: string; body: string }> = {
  "no-webgl2": {
    title: "This browser cannot run the live mesh.",
    body: "WebGL 2 is switched off or unsupported. The CSS version of this palette is still on the stage, and every export in the panel works without it.",
  },
  shader: {
    title: "The shader did not start.",
    body: "The graphics driver refused the program. Reloading the page usually fixes it.",
  },
};

const COUNT_OPTIONS = Array.from({ length: MAX_POINTS - MIN_POINTS + 1 }, (_, index) => {
  const value = String(MIN_POINTS + index);
  return { value, label: value };
});

const PERCENT = (n: number) => String(Math.round(n * 100));

const PRESET_THUMBS = PRESETS.map((preset) => ({
  id: preset.id,
  name: preset.name,
  style: thumbStyle({ ...DEFAULT_PARAMS, count: preset.count, points: preset.points }),
}));

function stamp() {
  const date = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

const clampPoint = (value: number) => Math.min(0.96, Math.max(0.04, value));

export default function Piece() {
  const [params, setParams] = useState<GradientParams>(DEFAULT_PARAMS);
  const [status, setStatus] = useState<Status>("boot");
  const [failure, setFailure] = useState("");
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState(true);
  const [pngMode, setPngMode] = useState<PngMode>("2x");
  const [recording, setRecording] = useState<number | null>(null);
  const [liveText, setLiveText] = useState("");
  const [toast, say] = useToast();

  const reducedMotion = useReducedMotion();
  const [stageSizeRef, stageSize] = useElementSize<HTMLDivElement>();

  const paramsRef = useRef(params);
  const engineRef = useRef<GradientEngine | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const handleRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dragRef = useRef<{
    index: number;
    pointerId: number;
    rect: DOMRect;
    moved: boolean;
  } | null>(null);
  const morphPending = useRef(false);
  const readyRef = useRef(false);
  const hashRestored = useRef(false);

  /* ───────── shared state ───────── */

  const patch = useCallback((update: Partial<GradientParams>) => {
    setParams((prev) => clampParams({ ...prev, ...update }, prev));
  }, []);

  // A hash wins over the default preset on the first load. Reading the URL is an
  // external-system sync with no render-time equivalent; it runs once after hydration.
  useEffect(() => {
    const saved = decodeHash(window.location.hash);
    if (!saved) return;
    hashRestored.current = true;
    paramsRef.current = saved;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time URL restore after hydration
    setParams(saved);
  }, []);

  // Motion is opt-in for visitors who asked their OS for less of it.
  useEffect(() => {
    if (!reducedMotion) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time accessibility default
    setParams((prev) => (prev.animate ? { ...prev, animate: false } : prev));
  }, [reducedMotion]);

  // Keep the renderer and the URL in step with the controls.
  useEffect(() => {
    if (hashRestored.current) {
      // The URL restore scheduled a render; do not clobber its ref with the stale
      // first-render state. The renderer is built from that ref right after this.
      hashRestored.current = false;
      return;
    }
    paramsRef.current = params;
    const engine = engineRef.current;
    if (engine) {
      if (morphPending.current) {
        engine.morphTo(params);
        engine.renderNow();
      } else {
        engine.setParams(params);
        engine.renderNow();
      }
    }
    morphPending.current = false;
  }, [params]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const hash = encodeHash(params);
      if (window.location.hash.slice(1) !== hash) {
        window.history.replaceState(null, "", `#${hash}`);
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [params]);

  /* ───────── renderer lifecycle ───────── */

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let visible = true;
    let lost = false;
    let raf = 0;

    const fit = () => {
      const engine = engineRef.current;
      if (!engine || lost) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) return;
      engine.resize(rect.width, rect.height);
      engine.renderNow();
      if (!readyRef.current) {
        readyRef.current = true;
        setReady(true);
      }
    };

    const build = () => {
      try {
        engineRef.current?.dispose();
        engineRef.current = null;
        const engine = new GradientEngine(canvas, paramsRef.current);
        engineRef.current = engine;
        setFailure("");
        setStatus("ready");
        fit();
      } catch (error) {
        engineRef.current = null;
        readyRef.current = false;
        setReady(false);
        if (error instanceof GradientError) {
          setFailure(error.message);
          setStatus(error.code);
        } else {
          setFailure(error instanceof Error ? error.message : "Unknown error");
          setStatus("shader");
        }
      }
    };

    build();

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      engineRef.current?.frame(now, visible && !document.hidden);
    };
    raf = requestAnimationFrame(loop);

    const observer = new ResizeObserver(fit);
    observer.observe(canvas);

    const intersection = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      { threshold: 0.02 },
    );
    intersection.observe(canvas);

    const onLost = (event: Event) => {
      event.preventDefault();
      lost = true;
      setStatus("lost");
    };
    const onRestored = () => {
      lost = false;
      build();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      intersection.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  /* ───────── points ───────── */

  const commitPoints = (points: Point[], message: string) => {
    const next: GradientParams = { ...paramsRef.current, points, presetId: "custom" };
    paramsRef.current = next;
    const engine = engineRef.current;
    engine?.setParams(next);
    engine?.renderNow();
    setParams(next);
    setLiveText(message);
    setHint(false);
  };

  const pointAt = (clientX: number, clientY: number, rect: DOMRect) => ({
    x: clampPoint((clientX - rect.left) / Math.max(1, rect.width)),
    y: clampPoint((clientY - rect.top) / Math.max(1, rect.height)),
  });

  const updatePoint = (index: number, x: number, y: number) => {
    const current = paramsRef.current;
    const point = current.points[index];
    if (Math.abs(point.x - x) < 0.0005 && Math.abs(point.y - y) < 0.0005) return;
    const points = current.points.slice();
    points[index] = { ...point, x, y };
    const next = { ...current, points };
    paramsRef.current = next;
    if (dragRef.current) dragRef.current.moved = true;
    engineRef.current?.setParams(next);
    engineRef.current?.renderNow();
    const node = handleRefs.current[index];
    if (node) {
      node.style.left = `${x * 100}%`;
      node.style.top = `${y * 100}%`;
    }
  };

  const finishDrag = (announce: boolean) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    handleRefs.current[drag.index]?.classList.remove("is-dragging");
    if (!announce || !drag.moved) return;
    const point = paramsRef.current.points[drag.index];
    commitPoints(
      paramsRef.current.points.slice(),
      `Point ${drag.index + 1} at ${Math.round(point.x * 100)} percent across, ${Math.round(point.y * 100)} percent down`,
    );
  };

  const onHandlePointerDown =
    (index: number) => (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const frame = frameRef.current;
      if (!frame) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.classList.add("is-dragging");
      dragRef.current = {
        index,
        pointerId: event.pointerId,
        rect: frame.getBoundingClientRect(),
        moved: false,
      };
      setHint(false);
    };

  const onHandlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const { x, y } = pointAt(event.clientX, event.clientY, drag.rect);
    updatePoint(drag.index, x, y);
  };

  const onHandlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    finishDrag(true);
  };

  const onHandleKeyDown =
    (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
      const moves: Record<string, readonly [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const move = moves[event.key];
      if (!move) return;
      event.preventDefault();
      const step = event.shiftKey ? 0.05 : 0.01;
      const point = paramsRef.current.points[index];
      const x = clampPoint(point.x + move[0] * step);
      const y = clampPoint(point.y + move[1] * step);
      if (x === point.x && y === point.y) return;
      const points = paramsRef.current.points.slice();
      points[index] = { ...point, x, y };
      commitPoints(
        points,
        `Point ${index + 1} at ${Math.round(x * 100)} percent across, ${Math.round(y * 100)} percent down`,
      );
    };

  /* ───────── controls ───────── */

  const applyPreset = (id: PresetId) => {
    morphPending.current = true;
    const next = paramsFromPreset(id, paramsRef.current);
    setParams(next);
    setLiveText(`${presetName(id)} preset`);
  };

  const randomize = () => {
    morphPending.current = true;
    const next = randomizeParams(paramsRef.current, Math.random);
    setParams(next);
    setLiveText("New palette");
  };

  const setColor = (index: number, color: string) => {
    setParams((prev) => {
      const points = prev.points.slice();
      points[index] = { ...points[index], color };
      return { ...prev, points, presetId: "custom" };
    });
    setHint(false);
  };

  const setCount = (value: string) => {
    const count = Number(value);
    if (!Number.isFinite(count)) return;
    setParams((prev) => ({
      ...prev,
      count: Math.min(MAX_POINTS, Math.max(MIN_POINTS, Math.round(count))),
      presetId: "custom",
    }));
    setHint(false);
  };

  /* ───────── exports ───────── */

  const share = async () => {
    const hash = encodeHash(paramsRef.current);
    const url = `${window.location.origin}${window.location.pathname}#${hash}`;
    window.history.replaceState(null, "", `#${hash}`);
    const copied = await copyText(url);
    say(copied ? "Share link copied" : "Could not copy the link");
  };

  const savePng = async () => {
    const engine = engineRef.current;
    if (!engine) {
      say("The live renderer is not available");
      return;
    }
    const size = pngSize(
      { width: frame.width, height: frame.height },
      pngMode,
    );
    try {
      const pixels = engine.snapshot(size.width, size.height);
      const exportCanvas = document.createElement("canvas");
      exportCanvas.width = size.width;
      exportCanvas.height = size.height;
      const context = exportCanvas.getContext("2d");
      if (!context) throw new Error("Could not prepare the image");
      context.putImageData(new ImageData(pixels, size.width, size.height), 0, 0);
      const blob = await canvasToBlob(exportCanvas);
      downloadBlob(blob, `gradient-${params.presetId}-${stamp()}.png`);
      say(`PNG saved · ${size.width} × ${size.height}`);
    } catch (error) {
      say(error instanceof Error ? error.message : "Could not save the PNG");
    }
  };

  const saveVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || recording !== null) return;
    const engine = engineRef.current;
    engine?.beginLoopCapture(performance.now());
    setRecording(0);
    say(`Recording ${REC_SECONDS} seconds`);
    try {
      const { blob, ext } = await recordCanvas(canvas, REC_SECONDS, {
        fps: 30,
        bitrate: 8_000_000,
        onProgress: (progress) => setRecording(progress),
      });
      downloadBlob(blob, `gradient-${params.presetId}-${stamp()}.${ext}`);
      say(`${ext.toUpperCase()} saved`);
    } catch (error) {
      say(error instanceof Error ? error.message : "Recording failed");
    } finally {
      engine?.endLoopCapture();
      setRecording(null);
    }
  };

  /* ───────── derived ───────── */

  const frame = frameSize(stageSize.width, stageSize.height, params.aspect);

  const fallback = useMemo(() => thumbStyle(params), [params]);

  const frameStyle = useMemo<CSSProperties>(() => {
    if (frame.width > 0 && frame.height > 0) {
      return {
        ...fallback,
        width: frame.width,
        height: frame.height,
      };
    }
    return { ...fallback, width: "100%", height: "100%" };
  }, [fallback, frame.width, frame.height]);

  const codeTabs = useMemo(() => {
    const box = { width: frame.width, height: frame.height };
    return [
      { id: "css", label: "CSS", code: cssExport(params, box) },
      { id: "canvas", label: "Canvas JS", code: canvasExport(params, box) },
      { id: "glsl", label: "GLSL", code: glslExport(params) },
    ];
  }, [params, frame.width, frame.height]);

  const remaining =
    recording === null ? 0 : Math.max(1, Math.ceil(REC_SECONDS * (1 - recording)));
  const live = ready && status === "ready";
  const name = presetName(params.presetId);

  /* ───────── view ───────── */

  const stage = (
    <div
      ref={stageSizeRef}
      className="gs-stage"
      data-ready={ready ? "true" : "false"}
      role="group"
      aria-label="Mesh gradient stage"
    >
      <div
        ref={frameRef}
        className="gs-frame"
        data-free={params.aspect === "free" ? "true" : "false"}
        style={frameStyle}
      >
        <canvas
          ref={canvasRef}
          className={`gs-canvas${live ? " is-ready" : ""}`}
          role="img"
          aria-label={`Mesh gradient with ${params.count} colour points, blended in OKLab. Use the point buttons to reshape it.`}
        />
        {params.points.slice(0, params.count).map((point, index) => (
          <button
            key={index}
            ref={(node) => {
              handleRefs.current[index] = node;
            }}
            type="button"
            className="gs-handle"
            style={
              {
                left: `${point.x * 100}%`,
                top: `${point.y * 100}%`,
                "--gs-c": point.color,
                "--gs-i": index,
              } as CSSProperties
            }
            aria-label={`Point ${index + 1}, ${point.color.toUpperCase()}, ${Math.round(point.x * 100)} percent across and ${Math.round(point.y * 100)} percent down`}
            onPointerDown={onHandlePointerDown(index)}
            onPointerMove={onHandlePointerMove}
            onPointerUp={onHandlePointerUp}
            onPointerCancel={() => finishDrag(true)}
            onLostPointerCapture={() => finishDrag(true)}
            onKeyDown={onHandleKeyDown(index)}
          >
            <span className="gs-handle-dot" aria-hidden="true" />
            <span className="gs-handle-tag" aria-hidden="true">
              {index + 1}
            </span>
          </button>
        ))}
        {status === "lost" ? (
          <div className="gs-state" data-kind="lost" role="status">
            <div className="gs-state-card">
              <h2>Graphics context lost.</h2>
              <p>The browser reclaimed the GPU. The mesh restarts as soon as it is handed back.</p>
            </div>
          </div>
        ) : null}
        {status === "no-webgl2" || status === "shader" ? (
          <div className="gs-state" data-kind="fail" role="alert">
            <div className="gs-state-card">
              <h2>{FAILURES[status].title}</h2>
              <p>{FAILURES[status].body}</p>
              {status === "shader" && failure ? <p>{failure.slice(0, 220)}</p> : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="gs-hud">
        <div className="gs-hud-row">
          <span className="gs-chip">
            <span
              className="gs-swatch"
              style={
                {
                  "--gs-swatch": `linear-gradient(135deg, ${params.points[0].color}, ${params.points[params.count - 1].color})`,
                } as CSSProperties
              }
              aria-hidden="true"
            />
            {name}
          </span>
          <span className="gs-chip gs-chip--quiet gs-hint" data-show={hint && live}>
            Drag the points
          </span>
        </div>
        <div className="gs-hud-row gs-hud-row--bottom">
          <span className="gs-chip gs-chip--quiet">
            OKLab mesh · {params.count} points
          </span>
          <span className="gs-chip gs-chip--quiet gs-hud-meta">
            {frame.width > 0 ? `${Math.round(frame.width)} × ${Math.round(frame.height)}` : "Live"}
          </span>
        </div>
      </div>

      <p className="gs-sr" role="status" aria-live="polite">
        {liveText}
      </p>
    </div>
  );

  const panel = (
    <div className="gs-panel">
      <Group title="Mood" hint={`${PRESETS.length} presets`}>
        <div className="gs-presets" role="group" aria-label="Preset moods">
          {PRESET_THUMBS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="gs-preset"
              aria-pressed={params.presetId === preset.id}
              onClick={() => applyPreset(preset.id)}
            >
              <span className="gs-preset-art" style={preset.style} aria-hidden="true">
                <span className="gs-preset-grain" />
              </span>
              <span className="gs-preset-name">{preset.name}</span>
            </button>
          ))}
        </div>
        <div className="gs-wide">
          <Button variant="ghost" onClick={randomize}>
            Randomize palette
          </Button>
        </div>
      </Group>

      <Group title="Points" hint={`${params.count} of ${MAX_POINTS}`}>
        <Segmented
          label="Point count"
          value={String(params.count)}
          options={COUNT_OPTIONS}
          onChange={setCount}
        />
        <div className="gs-colors">
          {params.points.slice(0, params.count).map((point, index) => (
            <ColorField
              key={index}
              label={`Point ${index + 1}`}
              value={point.color}
              onChange={(color) => setColor(index, color)}
            />
          ))}
        </div>
        <p className="gs-note">
          Drag the dots on the stage, or focus one and use the arrow keys. Shift moves faster.
        </p>
      </Group>

      <Group title="Field">
        <Slider
          label="Warp"
          value={params.warp}
          min={LIMITS.warp.min}
          max={LIMITS.warp.max}
          step={LIMITS.warp.step}
          unit="%"
          format={PERCENT}
          onChange={(warp) => patch({ warp })}
        />
        <Slider
          label="Drift speed"
          value={params.drift}
          min={LIMITS.drift.min}
          max={LIMITS.drift.max}
          step={LIMITS.drift.step}
          format={(n) => n.toFixed(2)}
          onChange={(drift) => patch({ drift })}
        />
        <Slider
          label="Softness"
          value={params.softness}
          min={LIMITS.softness.min}
          max={LIMITS.softness.max}
          step={LIMITS.softness.step}
          unit="%"
          format={PERCENT}
          onChange={(softness) => patch({ softness })}
        />
        <Toggle
          label="Animate"
          checked={params.animate}
          onChange={(animate) => patch({ animate })}
        />
      </Group>

      <Group title="Film">
        <Slider
          label="Grain"
          value={params.grain}
          min={LIMITS.grain.min}
          max={LIMITS.grain.max}
          step={LIMITS.grain.step}
          unit="%"
          format={PERCENT}
          onChange={(grain) => patch({ grain })}
        />
        <Slider
          label="Grain size"
          value={params.grainSize}
          min={LIMITS.grainSize.min}
          max={LIMITS.grainSize.max}
          step={LIMITS.grainSize.step}
          unit=" px"
          format={(n) => n.toFixed(1)}
          onChange={(grainSize) => patch({ grainSize })}
        />
        <Slider
          label="Vignette"
          value={params.vignette}
          min={LIMITS.vignette.min}
          max={LIMITS.vignette.max}
          step={LIMITS.vignette.step}
          unit="%"
          format={PERCENT}
          onChange={(vignette) => patch({ vignette })}
        />
        <Slider
          label="Bloom"
          value={params.bloom}
          min={LIMITS.bloom.min}
          max={LIMITS.bloom.max}
          step={LIMITS.bloom.step}
          unit="%"
          format={PERCENT}
          onChange={(bloom) => patch({ bloom })}
        />
      </Group>

      <Group title="Frame" hint="Export shape">
        <Segmented
          label="Aspect"
          value={params.aspect}
          options={ASPECT_OPTIONS}
          onChange={(aspect: AspectId) => patch({ aspect })}
        />
        <p className="gs-note">
          Free fills the stage. Fixed ratios frame the artwork on a studio mat and set the
          export shape.
        </p>
      </Group>

      <Group title="Export" hint={`Video runs ${REC_SECONDS}s`}>
        <Select label="PNG size" value={pngMode} options={PNG_MODES} onChange={setPngMode} />
        <ExportBar>
          <Button onClick={savePng} disabled={!live}>
            PNG
          </Button>
          <Button
            variant="ghost"
            onClick={saveVideo}
            disabled={!live || recording !== null}
          >
            {recording === null ? "Video 6s" : `Recording ${remaining}s`}
          </Button>
          <Button variant="quiet" onClick={share}>
            Share link
          </Button>
        </ExportBar>
        <div className="gs-export-code">
          <CodeTabs tabs={codeTabs} />
        </div>
      </Group>
    </div>
  );

  return (
    <LabFrame
      slug="gradient-studio"
      stage={stage}
      panel={panel}
      stageTone="dark"
      toast={toast}
    />
  );
}
