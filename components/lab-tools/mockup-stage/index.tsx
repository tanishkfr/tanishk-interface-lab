"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  CodeTabs,
  Dropzone,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Select,
  Slider,
  Toggle,
  downloadBlob,
  recordCanvas,
  useElementSize,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import { BACKGROUNDS, backgroundById, stageCss, type BackgroundId } from "./backgrounds.ts";
import {
  DEVICES,
  DEVICE_TILT,
  DUO_SECONDARY,
  MATERIALS,
  deviceById,
  type DeviceId,
  type MaterialId,
} from "./devices.ts";
import {
  CAMERA_PRESET_OPTIONS,
  DEFAULT_STAGE_SETTINGS,
  MockupEngine,
  ROTATION_LIMITS,
  TILT_LIMITS,
  type StageSettings,
} from "./engine.ts";
import { captureSize, type FitMode } from "./fit.ts";
import { embedCode, exportFilename } from "./embed.ts";
import {
  disposeMediaSource,
  imageSourceFromFile,
  isVideoFile,
  mediaError,
  videoSourceFromFile,
  type MediaSource,
} from "./media.ts";
import { sceneById, type CameraPresetId, type SceneId } from "./scenes.ts";
import "./mockup-stage.css";

const RECORD_SECONDS = 6;
const ACCEPT = "image/*,video/*,.png,.jpg,.jpeg,.webp,.avif,.mp4,.webm,.mov";

type Status = "boot" | "ready" | "lost" | "missing";
type ExportJob = "png" | "transparent" | "video" | null;
type SourceKind = "sample" | "image" | "video";

function hasWebgl(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Wall and flat lay frame themselves; the other scenes lift the camera for the hardware. */
/**
 * Clips are large and the main thread is busy rendering, so the object URL has to outlive the
 * kit's 4 s window or slow machines save an empty file.
 */
function saveClip(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

function tiltFor(scene: SceneId, device: DeviceId): number {
  const preset = sceneById(scene);
  return scene === "flat" || scene === "wall"
    ? preset.tilt
    : Math.max(preset.tilt, DEVICE_TILT[device]);
}

function sourceKindLabel(kind: SourceKind): string {
  if (kind === "video") return "Recording";
  if (kind === "image") return "Screenshot";
  return "Sample";
}

export default function MockupStagePiece() {
  const reducedMotion = useReducedMotion();
  const [toast, say] = useToast(2400);
  const [stageEl, stageSize] = useElementSize<HTMLDivElement>();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MockupEngine | null>(null);
  const mediaRef = useRef<MediaSource | null>(null);

  const [settings, setSettings] = useState<StageSettings>(DEFAULT_STAGE_SETTINGS);
  const [status, setStatus] = useState<Status>("boot");
  const [sourceLabel, setSourceLabel] = useState("Procedural sample");
  const [sourceKind, setSourceKind] = useState<SourceKind>("sample");
  const [pngScale, setPngScale] = useState<1 | 2>(2);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>("sweep");
  const [job, setJob] = useState<ExportJob>(null);
  const [progress, setProgress] = useState(0);

  const device = deviceById(settings.device);
  const secondary = deviceById(DUO_SECONDARY[settings.device]);
  const ready = status === "ready";
  const canExport = ready && job === null;
  const stageStyle = useMemo(() => stageCss(settings.background), [settings.background]);
  const tone = backgroundById(settings.background).dark ? "dark" : "light";
  const wall = settings.scene === "wall";

  // Mount the renderer once. Everything else flows through imperative updates.
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageEl.current;
    if (!canvas || !stage) return;
    if (!hasWebgl()) {
      queueMicrotask(() => setStatus("missing"));
      return;
    }
    let engine: MockupEngine;
    try {
      engine = new MockupEngine(canvas, stage, DEFAULT_STAGE_SETTINGS, false, {
        onReady: () => setStatus("ready"),
        onView: (view) =>
          setSettings((current) => {
            if (
              Math.abs(current.rotation - view.rotation) < 0.05 &&
              Math.abs(current.tilt - view.tilt) < 0.05
            ) {
              return current;
            }
            return { ...current, rotation: view.rotation, tilt: view.tilt };
          }),
        onContextLost: (lost) => setStatus(lost ? "lost" : "ready"),
      });
    } catch {
      queueMicrotask(() => setStatus("missing"));
      return;
    }
    engineRef.current = engine;
    return () => {
      engine.dispose();
      disposeMediaSource(mediaRef.current);
      mediaRef.current = null;
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setSettings(settings);
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  const patch = useCallback((next: Partial<StageSettings>) => {
    setSettings((current) => ({ ...current, ...next }));
  }, []);

  const pickScene = useCallback(
    (scene: SceneId) => {
      const preset = sceneById(scene);
      setSettings((current) => ({
        ...current,
        scene,
        rotation: preset.rotation,
        tilt: tiltFor(scene, current.device),
      }));
    },
    [],
  );

  const pickDevice = useCallback((device: DeviceId) => {
    setSettings((current) => {
      // The wall is a fixed trio, so choosing hardware leaves it for the hero shot.
      if (current.scene === "wall") {
        const hero = sceneById("hero");
        return {
          ...current,
          device,
          scene: "hero",
          rotation: hero.rotation,
          tilt: tiltFor("hero", device),
        };
      }
      return {
        ...current,
        device,
        tilt: current.scene === "flat" ? current.tilt : tiltFor(current.scene, device),
      };
    });
  }, []);

  const handleFiles = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;
      const problem = mediaError(file);
      if (problem) {
        say(problem);
        return;
      }
      try {
        const source = isVideoFile(file)
          ? await videoSourceFromFile(file)
          : await imageSourceFromFile(file);
        const previous = mediaRef.current;
        mediaRef.current = source;
        engineRef.current?.setMedia(source);
        disposeMediaSource(previous);
        setSourceLabel(source.label);
        setSourceKind(source.kind);
        say(source.kind === "video" ? "Recording loaded and looping" : "Screenshot loaded");
      } catch (error) {
        say(error instanceof Error ? error.message : "That file could not be read.");
      }
    },
    [say],
  );

  const useSample = useCallback(() => {
    if (sourceKind === "sample") return;
    const previous = mediaRef.current;
    mediaRef.current = null;
    engineRef.current?.setMedia(null);
    disposeMediaSource(previous);
    setSourceLabel("Procedural sample");
    setSourceKind("sample");
    say("Sample screen restored");
  }, [say, sourceKind]);

  const savePng = useCallback(
    async (transparent: boolean) => {
      const engine = engineRef.current;
      if (!engine || job !== null) return;
      setJob(transparent ? "transparent" : "png");
      try {
        const blob = await engine.capturePng(pngScale, transparent);
        downloadBlob(blob, exportFilename(settings.device, "png", pngScale, transparent));
        say(transparent ? "Transparent PNG saved" : `PNG saved at ${pngScale}×`);
      } catch (error) {
        say(error instanceof Error ? error.message : "The PNG could not be saved.");
      } finally {
        setJob(null);
      }
    },
    [job, pngScale, say, settings.device],
  );

  const recordOrbit = useCallback(async () => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas || job !== null) return;
    setJob("video");
    setProgress(0);
    try {
      // A heavily loaded machine can starve the encoder and hand back an empty clip, so try twice.
      let clip: { blob: Blob; ext: "webm" | "mp4" } | null = null;
      for (let attempt = 0; attempt < 2 && !clip; attempt += 1) {
        engine.beginOrbitCapture(RECORD_SECONDS, cameraPreset);
        const result = await recordCanvas(canvas, RECORD_SECONDS, {
          fps: 30,
          bitrate: 8_000_000,
          onProgress: (value) => setProgress(value),
        });
        engine.endOrbitCapture();
        if (result.blob.size > 0) clip = result;
      }
      if (!clip) throw new Error("The browser produced an empty clip. Try again.");
      const { blob, ext } = clip;
      saveClip(blob, exportFilename(settings.device, ext, 1));
      say(ext === "mp4" ? "MP4 orbit saved" : "WebM orbit saved");
    } catch (error) {
      say(error instanceof Error ? error.message : "This browser could not record the stage.");
    } finally {
      engine.endOrbitCapture();
      setJob(null);
      setProgress(0);
    }
  }, [cameraPreset, job, say, settings.device]);

  const pixel = useMemo(
    () => captureSize(stageSize.width || 1440, stageSize.height || 900, pngScale),
    [pngScale, stageSize.height, stageSize.width],
  );

  const embed = useMemo(
    () =>
      embedCode({
        src: exportFilename(settings.device, "webm"),
        deviceLabel: device.label,
        width: stageSize.width || 1440,
        height: stageSize.height || 900,
      }),
    [device.label, settings.device, stageSize.height, stageSize.width],
  );

  const resetView = useCallback(() => {
    engineRef.current?.resetView();
    const preset = sceneById(settings.scene);
    patch({
      rotation: preset.rotation,
      tilt: tiltFor(settings.scene, settings.device),
    });
  }, [patch, settings.device, settings.scene]);

  const stage = (
    <div
      className="ms-stage"
      data-bg={settings.background}
      data-tone={tone}
      style={stageStyle}
      ref={stageEl}
    >
      <canvas
        ref={canvasRef}
        className="ms-canvas"
        data-ready={ready}
        tabIndex={0}
        role="img"
        aria-label={`${wall ? "Laptop and two phones" : `${device.label} mockup`} on a lit studio stage. Drag to orbit. Use arrow keys to rotate and tilt, Home to reset.`}
      />

      <div className="ms-hud ms-hud--top" aria-hidden="true">
        <span className="ms-kicker">{wall ? "Studio wall" : "Studio"}</span>
        <strong>{wall ? "Laptop + phones" : device.label}</strong>
        <span className="ms-meta">
          {wall ? "14 in · 6.7 in" : device.screenLabel} · {settings.fit === "fit" ? "Fit" : "Fill"}
        </span>
      </div>

      <div className="ms-hud ms-hud--bottom" aria-hidden="true">
        Drag to orbit · Arrow keys fine-tune
      </div>

      <button type="button" className="ms-reset" onClick={resetView}>
        Reset view
      </button>

      {status === "boot" ? (
        <div className="ms-loading" role="status">
          <span className="ms-loading-mark" aria-hidden="true" />
          Lighting the stage
        </div>
      ) : null}

      {status === "missing" ? (
        <div className="ms-fallback" role="alert">
          <strong>This stage needs WebGL.</strong>
          <p>
            Turn on hardware acceleration, or open the page in a current Chrome, Edge,
            Firefox or Safari. The controls stay here, but the renderer cannot start.
          </p>
        </div>
      ) : null}

      {status === "lost" ? (
        <div className="ms-fallback ms-fallback--soft" role="status">
          <strong>Restoring the renderer</strong>
          <p>The graphics context was interrupted. The stage will return in a moment.</p>
        </div>
      ) : null}

      {job === "video" ? (
        <div className="ms-recording" role="status">
          <span>Recording orbit</span>
          <span
            className="ms-record-track"
            role="progressbar"
            aria-label="Orbit recording progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <i style={{ width: `${Math.round(progress * 100)}%` }} />
          </span>
          <span className="ms-record-pct" aria-hidden="true">
            {Math.round(progress * 100)}%
          </span>
        </div>
      ) : null}
    </div>
  );

  const panel = (
    <>
      <Group title="Screen" hint={sourceKindLabel(sourceKind)}>
        <Dropzone
          accept={ACCEPT}
          onFiles={handleFiles}
          title="Drop a screenshot or recording"
          hint="PNG, JPG, WebM or MP4 · up to 120 MB"
          compact
        />
        <div className="ms-source">
          <span className="ms-source-dot" data-kind={sourceKind} aria-hidden="true" />
          <span className="ms-source-name" title={sourceLabel}>
            {sourceLabel}
          </span>
          <button
            type="button"
            className="ms-link"
            onClick={useSample}
            disabled={sourceKind === "sample"}
          >
            Use sample
          </button>
        </div>
        <Segmented
          label="Texture fit"
          value={settings.fit}
          options={[
            { value: "fit" as FitMode, label: "Fit" },
            { value: "fill" as FitMode, label: "Fill" },
          ]}
          onChange={(fit) => patch({ fit })}
        />
        <p className="ms-note">
          Fit keeps the whole frame with a slim matte. Fill covers the screen and crops the
          edges. Video loops muted and inline.
        </p>
      </Group>

      <Group title="Device">
        <Select
          label="Hardware"
          value={settings.device}
          options={DEVICES.map((item) => ({ value: item.id, label: item.label }))}
          onChange={(value) => pickDevice(value as DeviceId)}
        />
        <Segmented
          label="Finish"
          value={settings.material}
          options={MATERIALS.map((item) => ({ value: item.id, label: item.label }))}
          onChange={(value) => patch({ material: value as MaterialId })}
        />
        <p className="ms-note">
          {wall
            ? "The studio wall is a fixed set: a laptop and two phones. Choosing hardware here moves you to the Hero scene."
            : settings.scene === "duo"
              ? `Duo places a ${secondary.label.toLowerCase()} behind the ${device.label.toLowerCase()}, sharing the same screen.`
              : "The browser window includes a drawn chrome bar. The laptop lid opens on a spring."}
        </p>
      </Group>

      <Group title="Stage">
        <Segmented
          label="Scene"
          value={settings.scene}
          options={[
            { value: "wall" as SceneId, label: "Wall" },
            { value: "hero" as SceneId, label: "Hero" },
            { value: "flat" as SceneId, label: "Flat" },
            { value: "duo" as SceneId, label: "Duo" },
            { value: "orbit" as SceneId, label: "Orbit" },
          ]}
          onChange={pickScene}
        />
        <Select
          label="Background"
          value={settings.background}
          options={BACKGROUNDS.map((item) => ({ value: item.id, label: item.label }))}
          onChange={(value) => patch({ background: value as BackgroundId })}
        />
        <Slider
          label="Rotation"
          value={settings.rotation}
          min={ROTATION_LIMITS.min}
          max={ROTATION_LIMITS.max}
          step={1}
          format={(value) => `${Math.round(value)}°`}
          onChange={(rotation) => patch({ rotation })}
        />
        <Slider
          label="Tilt"
          value={settings.tilt}
          min={TILT_LIMITS.min}
          max={TILT_LIMITS.max}
          step={1}
          format={(value) => `${Math.round(value)}°`}
          onChange={(tilt) => patch({ tilt })}
        />
        <Slider
          label="Scale"
          value={Math.round(settings.scale * 100)}
          min={72}
          max={128}
          step={1}
          unit="%"
          onChange={(value) => patch({ scale: value / 100 })}
        />
        <Slider
          label="Shadow"
          value={settings.shadow}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(shadow) => patch({ shadow })}
        />
        <Toggle
          label="Animate"
          checked={settings.animate}
          onChange={(animate) => patch({ animate })}
        />
      </Group>

      <Group title="Export" hint={`${pixel.width} × ${pixel.height} px`}>
        <Segmented
          label="PNG size"
          value={String(pngScale)}
          options={[
            { value: "1", label: "1×" },
            { value: "2", label: "2×" },
          ]}
          onChange={(value) => setPngScale(value === "1" ? 1 : 2)}
        />
        <ExportBar>
          <Button onClick={() => void savePng(false)} disabled={!canExport}>
            {job === "png" ? "Rendering…" : "PNG"}
          </Button>
          <Button variant="ghost" onClick={() => void savePng(true)} disabled={!canExport}>
            {job === "transparent" ? "Rendering…" : "Transparent PNG"}
          </Button>
          <Button
            variant="ghost"
            onClick={() => void recordOrbit()}
            disabled={!canExport}
          >
            {job === "video" ? "Recording…" : "Record 6 s orbit"}
          </Button>
        </ExportBar>
        <Select
          label="Orbit move"
          value={cameraPreset}
          options={CAMERA_PRESET_OPTIONS}
          onChange={(value) => setCameraPreset(value as CameraPresetId)}
        />
        <p className="ms-note">
          Transparent PNG strips the studio and keeps the device, screen and glass. The orbit
          clip records the live canvas for {RECORD_SECONDS} seconds. Chrome and Edge save WebM;
          Safari may save MP4, so point the embed at that file.
        </p>
        <CodeTabs
          tabs={[
            { id: "html", label: "HTML", code: embed.html },
            { id: "react", label: "React", code: embed.react },
          ]}
        />
      </Group>
    </>
  );

  return (
    <LabFrame
      slug="mockup-stage"
      stage={stage}
      panel={panel}
      stageTone="light"
      stageRatio="16 / 10"
      toast={toast}
    />
  );
}
