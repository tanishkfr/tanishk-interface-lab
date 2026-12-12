"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Button,
  CodeTabs,
  Dropzone,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Slider,
  Toggle,
  downloadBlob,
  downloadCanvasPng,
  recordCanvas,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import { loadGltfProduct } from "./gltf";
import { buildEmbedHtml, clamp } from "./math";
import { ExplodedViewEngine } from "./scene";
import type {
  BuiltinProductId,
  ExplodeParams,
  PartSnapshot,
  ProductId,
} from "./types";
import "./exploded-view.css";

const DEFAULT_PARAMS: ExplodeParams = {
  distance: 1.0,
  stagger: 0.48,
  spinSpeed: 0.22,
  showLabels: true,
  showLeaders: true,
  autoRotate: true,
  envIntensity: 1.15,
};

function hasWebGLSupport(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function ExplodedViewPiece() {
  const reducedMotion = useReducedMotion();
  const [toast, say] = useToast(2000);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ExplodedViewEngine | null>(null);
  const lastCustomFileRef = useRef<File | null>(null);

  const [webglReady, setWebglReady] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const [product, setProduct] = useState<ProductId>("chronograph");
  const [customModelName, setCustomModelName] = useState<string | null>(null);
  const [productName, setProductName] = useState("Chronograph");
  const [parts, setParts] = useState<PartSnapshot[]>([]);
  const [isolatedPart, setIsolatedPart] = useState<PartSnapshot | null>(null);
  const [explodePct, setExplodePct] = useState(58);
  const [autoPlay, setAutoPlay] = useState(false);
  const [stageDragOver, setStageDragOver] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingModel, setLoadingModel] = useState(false);
  const [recordingPct, setRecordingPct] = useState<number | null>(null);

  const [params, setParams] = useState<ExplodeParams>(DEFAULT_PARAMS);

  // Sync reduced-motion preference into engine
  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  // Mount Three.js engine
  useEffect(() => {
    const markUnavailable = () => queueMicrotask(() => setWebglReady(false));
    if (!hasWebGLSupport()) {
      markUnavailable();
      return;
    }
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    let engine: ExplodedViewEngine;
    try {
      engine = new ExplodedViewEngine(canvas, stage, DEFAULT_PARAMS, reducedMotion, {
        onPartsChanged: (nextParts, name) => {
          setParts(nextParts);
          setProductName(name);
        },
        onExplodeReadout: (t) => {
          setExplodePct(Math.round(clamp(t, 0, 1) * 100));
        },
        onHoverChanged: () => {},
        onIsolateChanged: (part) => {
          setIsolatedPart(part);
        },
        onContextLost: (lost) => {
          setContextLost(lost);
        },
      });
    } catch {
      markUnavailable();
      return;
    }

    engineRef.current = engine;
    engine.loadBuiltin("chronograph");
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push params into engine without remounting
  useEffect(() => {
    engineRef.current?.setParams(params);
  }, [params]);

  // Escape key clears isolated part
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && isolatedPart) {
        engineRef.current?.isolatePart(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isolatedPart]);

  const handleModelFiles = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;
      setLoadError(null);
      setLoadingModel(true);
      try {
        const loaded = await loadGltfProduct(file);
        lastCustomFileRef.current = file;
        engineRef.current?.loadCustom(loaded);
        setCustomModelName(loaded.name);
        setProduct("custom");
        say(`Loaded ${loaded.name} (${loaded.parts.length} parts)`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not load that 3D model.";
        setLoadError(msg);
        say(msg);
      } finally {
        setLoadingModel(false);
      }
    },
    [say],
  );

  const handleProductChange = useCallback(
    (next: ProductId) => {
      if (next === "custom") {
        if (lastCustomFileRef.current) {
          void handleModelFiles([lastCustomFileRef.current]);
        }
        return;
      }
      setLoadError(null);
      setProduct(next);
      engineRef.current?.loadBuiltin(next as BuiltinProductId);
    },
    [handleModelFiles],
  );

  const handleStageDragOver = (e: DragEvent) => {
    e.preventDefault();
    if (!stageDragOver) setStageDragOver(true);
  };

  const handleStageDragLeave = (e: DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setStageDragOver(false);
  };

  const handleStageDrop = (e: DragEvent) => {
    e.preventDefault();
    setStageDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) void handleModelFiles(files);
  };

  // Vertical scrubber pointer handling
  const updateScrubberFromClientY = useCallback((clientY: number) => {
    const el = scrubberRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 24;
    const usable = Math.max(1, rect.height - pad * 2);
    const ratio = clamp(1 - (clientY - (rect.top + pad)) / usable, 0, 1);
    setAutoPlay(false);
    engineRef.current?.setTargetT(ratio);
  }, []);

  const onScrubberPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateScrubberFromClientY(e.clientY);
  };

  const onScrubberPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.buttons & 1) === 0) return;
    e.stopPropagation();
    updateScrubberFromClientY(e.clientY);
  };

  const onScrubberKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const current = engineRef.current?.getTargetT() ?? explodePct / 100;
    let next: number | null = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") next = clamp(current + 0.05, 0, 1);
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") next = clamp(current - 0.05, 0, 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 1;
    if (next !== null) {
      e.preventDefault();
      setAutoPlay(false);
      engineRef.current?.setTargetT(next);
    }
  };

  const effectiveAutoPlay = autoPlay && !reducedMotion;

  const toggleAutoPlay = () => {
    const next = !effectiveAutoPlay;
    setAutoPlay(next);
    engineRef.current?.setAutoPlay(next);
  };

  const handleResetView = () => {
    setAutoPlay(false);
    engineRef.current?.resetView();
  };

  const handleExportPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      engineRef.current?.renderOnce();
      const slug = productName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      await downloadCanvasPng(canvas, `exploded-${slug}.png`);
      say("Saved PNG");
    } catch {
      say("Could not export PNG");
    }
  };

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine || recordingPct !== null) return;
    setRecordingPct(0);
    setAutoPlay(false);
    engine.startRecordingCycle(6);
    try {
      const { blob, ext } = await recordCanvas(canvas, 6, {
        fps: 30,
        bitrate: 8_000_000,
        onProgress: (p) => setRecordingPct(Math.round(p * 100)),
      });
      const slug = productName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      downloadBlob(blob, `exploded-${slug}.${ext}`);
      say(`Saved 6s ${ext.toUpperCase()} turntable`);
    } catch (err) {
      say(err instanceof Error ? err.message : "Recording failed");
    } finally {
      engine.stopRecordingCycle();
      setRecordingPct(null);
    }
  };

  const productOptions = useMemo(() => {
    const base: Array<{ value: ProductId; label: string }> = [
      { value: "chronograph", label: "Watch" },
      { value: "switch", label: "Switch" },
      { value: "lamp", label: "Lamp" },
    ];
    if (customModelName) {
      base.push({ value: "custom", label: "Yours" });
    }
    return base;
  }, [customModelName]);

  const embedCode = useMemo(
    () =>
      buildEmbedHtml(productName, parts, {
        distance: params.distance,
        stagger: params.stagger,
        envIntensity: params.envIntensity,
      }),
    [productName, parts, params.distance, params.stagger, params.envIntensity],
  );

  // Register label & leader DOM refs imperatively for zero per-frame React renders
  const bindLabelNode = useCallback(
    (id: string, key: "pill" | "line" | "dot", el: HTMLElement | SVGElement | null) => {
      const engine = engineRef.current;
      if (!engine) return;
      const prev = domCacheRef.current.get(id) ?? { pill: null, line: null, dot: null };
      if (key === "pill") prev.pill = el as HTMLButtonElement | null;
      if (key === "line") prev.line = el as SVGPolylineElement | null;
      if (key === "dot") prev.dot = el as SVGCircleElement | null;
      domCacheRef.current.set(id, prev);
      if (!prev.pill && !prev.line && !prev.dot) {
        domCacheRef.current.delete(id);
        engine.registerLabelDom(id, null);
      } else {
        engine.registerLabelDom(id, prev);
      }
    },
    [],
  );

  const domCacheRef = useRef(
    new Map<
      string,
      {
        pill: HTMLButtonElement | null;
        line: SVGPolylineElement | null;
        dot: SVGCircleElement | null;
      }
    >(),
  );

  const stage = (
    <div
      ref={stageRef}
      className="ev-stage-wrap"
      onDragOver={handleStageDragOver}
      onDragLeave={handleStageDragLeave}
      onDrop={handleStageDrop}
    >
      <canvas
        ref={canvasRef}
        className="ev-canvas"
        aria-label={`Interactive 3D exploded view of ${productName}. Scroll to explode, drag to orbit, click a part to isolate.`}
      />

      {/* SVG Leader Lines */}
      <svg className="ev-leaders" aria-hidden="true">
        {parts.map((part) => (
          <g key={part.id}>
            <polyline
              className="ev-leader-line"
              ref={(el) => bindLabelNode(part.id, "line", el)}
            />
            <circle
              className="ev-leader-dot"
              r={3}
              ref={(el) => bindLabelNode(part.id, "dot", el)}
            />
          </g>
        ))}
      </svg>

      {/* Projected HTML Part Labels */}
      <div className="ev-labels">
        {parts.map((part, idx) => (
          <button
            key={part.id}
            type="button"
            className="ev-label"
            ref={(el) => bindLabelNode(part.id, "pill", el)}
            onClick={() => engineRef.current?.isolatePart(part.id)}
          >
            <span className="ev-label-index">{String(idx + 1).padStart(2, "0")}</span>
            <span className="ev-label-text">{part.label}</span>
          </button>
        ))}
      </div>

      {/* Top HUD & Playback */}
      <div className="ev-topbar">
        <div className="ev-badge">
          <span className="ev-badge-dot" aria-hidden="true" />
          <span>{productName}</span>
          <span className="ev-hide-sm">·</span>
          <span className="ev-hide-sm">{parts.length} parts</span>
          <span>·</span>
          <span>{explodePct}%</span>
        </div>

        <div className="ev-stage-actions">
          <button
            type="button"
            className="ev-icon-btn"
            aria-pressed={effectiveAutoPlay}
            onClick={toggleAutoPlay}
          >
            {effectiveAutoPlay ? "Pause" : "Auto-play"}
          </button>
          <button
            type="button"
            className="ev-icon-btn"
            onClick={handleResetView}
          >
            Reset
          </button>
        </div>
      </div>

      {/* Vertical Explode Scrubber */}
      <div
        ref={scrubberRef}
        className="ev-scrubber"
        role="slider"
        tabIndex={0}
        aria-label="Explode progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={explodePct}
        onPointerDown={onScrubberPointerDown}
        onPointerMove={onScrubberPointerMove}
        onKeyDown={onScrubberKeyDown}
      >
        <span className="ev-scrubber-end">100</span>
        <div className="ev-scrubber-track">
          <div className="ev-scrubber-fill" style={{ height: `${explodePct}%` }} />
          <div className="ev-scrubber-thumb" style={{ bottom: `${explodePct}%` }} />
        </div>
        <span className="ev-scrubber-end">0</span>
      </div>

      {/* Isolate Card or Subtle Interaction Hint */}
      {isolatedPart ? (
        <div className="ev-isolate-card" role="region" aria-label="Selected part details">
          <div className="ev-isolate-head">
            <span className="ev-isolate-kicker">Isolated component</span>
            <button
              type="button"
              className="ev-isolate-close"
              onClick={() => engineRef.current?.isolatePart(null)}
            >
              Show all
            </button>
          </div>
          <h2 className="ev-isolate-title">{isolatedPart.label}</h2>
          <p className="ev-isolate-detail">{isolatedPart.detail}</p>
          <div className="ev-isolate-meta">
            <span>{isolatedPart.material}</span>
            <span>Layer {isolatedPart.order}</span>
          </div>
        </div>
      ) : (
        <div className="ev-hint">
          Scroll to explode · Drag to orbit · Click a part · Drop .glb
        </div>
      )}

      {/* Drag-over overlay for .glb / .gltf */}
      {stageDragOver ? (
        <div className="ev-drop-overlay">
          <div>
            <strong>Drop your 3D model</strong>
            <span>Accepts .glb or .gltf · Parts separate automatically</span>
          </div>
        </div>
      ) : null}

      {/* WebGL unavailable / context lost fallback */}
      {!webglReady || contextLost ? (
        <div className="ev-fallback" role="alert">
          <div className="ev-fallback-box">
            <h2>{contextLost ? "Graphics context paused" : "WebGL is unavailable"}</h2>
            <p>
              {contextLost
                ? "The browser paused the 3D context. Reload the page if it does not resume automatically."
                : "This experiment renders procedural 3D hardware in WebGL. Enable hardware acceleration or open it in a WebGL-capable browser."}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );

  const panel = (
    <>
      <Group title="Product" hint={loadingModel ? "Loading…" : `${parts.length} parts`}>
        <Segmented
          label="Assembly"
          value={product}
          options={productOptions}
          onChange={handleProductChange}
        />
        <Dropzone
          accept=".glb,.gltf"
          onFiles={handleModelFiles}
          title={customModelName ? `Loaded: ${customModelName}` : "Drop a .glb or .gltf"}
          hint="Auto-centers and splits top-level parts"
          compact
        />
        {loadError ? <div className="ev-error-banner">{loadError}</div> : null}
      </Group>

      <Group title="Explode">
        <Slider
          label="Distance"
          value={params.distance}
          min={0.3}
          max={2.0}
          step={0.05}
          format={(v) => `${v.toFixed(2)}×`}
          onChange={(v) => setParams((p) => ({ ...p, distance: v }))}
        />
        <Slider
          label="Stagger"
          value={params.stagger}
          min={0}
          max={0.9}
          step={0.05}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => setParams((p) => ({ ...p, stagger: v }))}
        />
        <Slider
          label="Spin speed"
          value={params.spinSpeed}
          min={0}
          max={1.0}
          step={0.02}
          format={(v) => `${v.toFixed(2)}`}
          onChange={(v) => setParams((p) => ({ ...p, spinSpeed: v }))}
        />
      </Group>

      <Group title="Annotations">
        <Toggle
          label="Part labels"
          checked={params.showLabels}
          onChange={(v) => setParams((p) => ({ ...p, showLabels: v }))}
        />
        <Toggle
          label="Leader lines"
          checked={params.showLeaders}
          onChange={(v) => setParams((p) => ({ ...p, showLeaders: v }))}
        />
        <Toggle
          label="Auto-rotate"
          checked={params.autoRotate}
          onChange={(v) => setParams((p) => ({ ...p, autoRotate: v }))}
        />
      </Group>

      <Group title="Light">
        <Slider
          label="Environment intensity"
          value={params.envIntensity}
          min={0.3}
          max={2.2}
          step={0.05}
          format={(v) => v.toFixed(2)}
          onChange={(v) => setParams((p) => ({ ...p, envIntensity: v }))}
        />
      </Group>

      <Group title="Export">
        <ExportBar>
          <Button variant="primary" onClick={handleExportPng} disabled={!webglReady}>
            PNG
          </Button>
          <Button
            variant="ghost"
            onClick={handleExportVideo}
            disabled={!webglReady || recordingPct !== null}
          >
            {recordingPct !== null ? `Recording ${recordingPct}%` : "WebM (6s)"}
          </Button>
        </ExportBar>
        <CodeTabs
          tabs={[
            {
              id: "embed",
              label: "Embed HTML",
              code: embedCode,
            },
          ]}
        />
      </Group>
    </>
  );

  return (
    <LabFrame
      slug="exploded-view"
      stageTone="dark"
      stage={stage}
      panel={panel}
      toast={toast}
    />
  );
}
