"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Button,
  ColorField,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Slider,
  Toggle,
  copyText,
  downloadBlob,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import { buildCssFallback, type PaneSize } from "./css-fallback";
import { GlassEngine } from "./engine";
import { CssGlassStage } from "./fallback";
import {
  DEFAULT_PARAMS,
  LIMITS,
  PRESETS,
  SCENES,
  SHAPES,
  clampParams,
  effectiveHalf,
  initialRect,
  isSceneKind,
  matchPreset,
  presetParams,
  superellipseExponent,
  type GlassParams,
  type NumericKey,
  type SceneKind,
  type ShapeKind,
} from "./params";
import { buildGlslExport } from "./shader";
import "./liquid-glass.css";

const subscribeNever = () => () => {};

const PRESET_OPTIONS = [
  ...PRESETS.map((p) => ({ value: p.id, label: p.label })),
  { value: "custom", label: "Custom" },
];

const CORNERS: readonly [number, number][] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

export default function LiquidGlassPiece() {
  const reduced = useReducedMotion();
  const [toast, say] = useToast(2200);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paneRef = useRef<HTMLDivElement | null>(null);
  const readoutRef = useRef<HTMLSpanElement | null>(null);
  const engineRef = useRef<GlassEngine | null>(null);
  const cssSizeRef = useRef<PaneSize>({ w: 340, h: 210 });
  const reducedRef = useRef(reduced);

  // `?lg=css` opens the CSS version directly, which is also how it is tested.
  const forcedCss = useSyncExternalStore(
    subscribeNever,
    () => new URLSearchParams(window.location.search).get("lg") === "css",
    () => false,
  );
  const [failure, setFailure] = useState<string | null>(null);
  const mode: "gl" | "css" = forcedCss || failure ? "css" : "gl";
  const reason = failure ?? "The CSS version was requested in the address.";
  const [params, setParams] = useState<GlassParams>(DEFAULT_PARAMS);
  const [scene, setScene] = useState<SceneKind>("poster");
  const [animate, setAnimate] = useState(true);
  const [touched, setTouched] = useState(false);
  const [lost, setLost] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    reducedRef.current = reduced;
    engineRef.current?.setReduced(reduced);
  }, [reduced]);

  // Build the engine once the canvas exists. Any failure drops to the CSS version.
  useEffect(() => {
    if (mode !== "gl") return;
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const pane = paneRef.current;
    if (!root || !canvas || !pane) return;
    let engine: GlassEngine;
    try {
      engine = new GlassEngine({
        root,
        canvas,
        pane,
        readout: readoutRef.current,
        reduced: reducedRef.current,
        onAnnounce: setStatus,
        onContext: setLost,
        onInteract: () => setTouched(true),
      });
    } catch (e) {
      const why =
        e instanceof Error && /webgl2/i.test(e.message)
          ? "This browser has no WebGL2."
          : "The shader could not start on this device.";
      queueMicrotask(() => setFailure(why));
      return;
    }
    engineRef.current = engine;
    return () => {
      engine.destroy();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [mode]);

  useEffect(() => {
    engineRef.current?.setParams(params);
  }, [params, mode]);
  useEffect(() => {
    engineRef.current?.setScene(scene);
  }, [scene, mode]);
  useEffect(() => {
    engineRef.current?.setAnimate(animate);
  }, [animate, mode]);

  const set = useCallback(
    <K extends NumericKey>(key: K) =>
      (v: number) =>
        setParams((p) => clampParams({ ...p, [key]: v })),
    [],
  );

  const preset = useMemo(() => matchPreset(params) ?? "custom", [params]);
  const onPreset = (id: string) => {
    const next = presetParams(id);
    if (next) setParams(next);
  };

  /* ───────── exports ───────── */

  const geometry = () => {
    const e = engineRef.current;
    if (e) return e.geometry();
    return {
      stageW: 1000,
      stageH: 640,
      scale: 1,
      rect: initialRect(1000, 640, params.shape),
    };
  };

  const copyGlsl = async () => {
    const text = buildGlslExport(params, geometry());
    const ok = await copyText(text);
    say(ok ? `Shader copied, ${text.split("\n").length} lines` : "Your browser blocked copying");
  };

  const copyCss = async () => {
    let size = cssSizeRef.current;
    if (mode === "gl") {
      const g = geometry();
      const half = effectiveHalf(g.rect, params.shape);
      size = { w: half.hx * 2, h: half.hy * 2 };
    }
    const text = buildCssFallback(params, size);
    const ok = await copyText(text);
    say(ok ? "CSS fallback copied" : "Your browser blocked copying");
  };

  const savePng = async () => {
    const e = engineRef.current;
    if (!e) return;
    try {
      downloadBlob(await e.snapshot(), "liquid-glass.png");
      say("Frame saved as a PNG");
    } catch {
      say("The frame could not be saved");
    }
  };

  const onCssSize = useCallback((s: PaneSize) => {
    cssSizeRef.current = s;
  }, []);

  const lens = params.shape === "lens";
  const sceneLabel = SCENES.find((s) => s.value === scene)?.label ?? "Poster";

  const stage =
    mode === "css" ? (
      <CssGlassStage params={params} reason={reason} onSize={onCssSize} />
    ) : (
      <div className="lg-root" ref={rootRef}>
        <canvas
          ref={canvasRef}
          className="lg-canvas"
          role="img"
          aria-label={`${sceneLabel} scene behind a draggable pane of refracting glass`}
        />
        <div
          ref={paneRef}
          className="lg-pane"
          role="group"
          tabIndex={0}
          aria-label="Glass pane. Drag to move it. Arrow keys move it, Shift with arrow keys resizes it."
        >
          {CORNERS.map(([x, y]) => (
            <span
              key={`${x},${y}`}
              className="lg-handle"
              data-corner={`${x},${y}`}
              aria-hidden="true"
            />
          ))}
        </div>
        <span className="lg-chip lg-hint" data-quiet={touched} aria-hidden="true">
          Drag the glass. Pull a corner to resize.
        </span>
        <span className="lg-chip lg-readout" aria-hidden="true">
          <span ref={readoutRef}>0, 0 / 0 x 0</span>
        </span>
        {lost ? (
          <div className="lg-chip lg-state" role="status">
            Graphics context lost. Restoring.
          </div>
        ) : null}
        <p className="lg-sr" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    );

  const panel = (
    <>
      <Group title="Look">
        <Segmented
          label="Preset"
          value={preset}
          options={PRESET_OPTIONS}
          onChange={onPreset}
        />
        <Segmented
          label="Scene behind the glass"
          value={scene}
          options={SCENES}
          onChange={(v) => isSceneKind(v) && setScene(v)}
        />
      </Group>

      <Group title="Glass">
        <Segmented<ShapeKind>
          label="Shape"
          value={params.shape}
          options={SHAPES}
          onChange={(v) => setParams((p) => clampParams({ ...p, shape: v }))}
        />
        <Slider
          label="Thickness"
          value={params.thickness}
          onChange={set("thickness")}
          {...LIMITS.thickness}
          unit=" px"
        />
        {lens ? null : (
          <Slider
            label="Corner roundness"
            value={params.roundness}
            onChange={set("roundness")}
            {...LIMITS.roundness}
            format={(v) => `n ${superellipseExponent(v).toFixed(1)}`}
          />
        )}
        <Slider
          label="Refraction index"
          value={params.ior}
          onChange={set("ior")}
          {...LIMITS.ior}
          format={(v) => v.toFixed(2)}
        />
        <Slider
          label="Dispersion"
          value={params.dispersion}
          onChange={set("dispersion")}
          {...LIMITS.dispersion}
          format={(v) => `${Math.round(v * 100)}%`}
        />
        <Slider
          label="Frost"
          value={params.blur}
          onChange={set("blur")}
          {...LIMITS.blur}
          unit=" px"
          format={(v) => v.toFixed(1)}
        />
      </Group>

      <Group title="Surface">
        <ColorField
          label="Tint"
          value={params.tint}
          onChange={(v) => setParams((p) => clampParams({ ...p, tint: v }))}
        />
        <Slider
          label="Tint opacity"
          value={params.tintOpacity}
          onChange={set("tintOpacity")}
          {...LIMITS.tintOpacity}
          format={(v) => `${Math.round(v * 100)}%`}
        />
        <Slider
          label="Saturation"
          value={params.saturation}
          onChange={set("saturation")}
          {...LIMITS.saturation}
          format={(v) => `${v.toFixed(2)}x`}
        />
        <Slider
          label="Light angle"
          value={params.lightAngle}
          onChange={set("lightAngle")}
          {...LIMITS.lightAngle}
          unit="°"
        />
        <Slider
          label="Rim light"
          value={params.rim}
          onChange={set("rim")}
          {...LIMITS.rim}
          format={(v) => v.toFixed(2)}
        />
      </Group>

      <Group title="Background">
        {reduced ? (
          <p className="lg-note">
            Background motion is off because your system asks for reduced motion. The glass
            still follows you.
          </p>
        ) : (
          <Toggle label="Animate background" checked={animate} onChange={setAnimate} />
        )}
      </Group>

      <Group title="Export" hint={mode === "css" ? "CSS only" : undefined}>
        <ExportBar>
          <Button onClick={copyGlsl}>Copy GLSL</Button>
          <Button variant="ghost" onClick={copyCss}>
            Copy CSS fallback
          </Button>
          <Button variant="ghost" onClick={savePng} disabled={mode === "css"}>
            Save PNG
          </Button>
        </ExportBar>
        <p className="lg-note">
          The GLSL is the exact shader running on the stage, with a vertex shader and the
          current uniform values in its header. The CSS version approximates it with a
          displacement filter.
        </p>
      </Group>
    </>
  );

  return (
    <LabFrame
      slug="liquid-glass"
      stage={stage}
      panel={panel}
      stageTone="light"
      toast={toast}
    />
  );
}
