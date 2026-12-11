"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Button,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Select,
  Slider,
  Toggle,
  canvasToBlob,
  downloadBlob,
  recordCanvas,
  useElementSize,
  useRaf,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import { KineticEngine } from "./engine.ts";
import { encodeFramesAsGif } from "./gif.ts";
import { MAX_BODIES, isBlank, segmentText } from "./layout.ts";
import {
  BEHAVIORS,
  DEFAULT_CONFIG,
  FACE_OPTIONS,
  LIMITS,
  THEME_LIST,
  behaviorHint,
  behaviorLabel,
  type Behavior,
  type FaceId,
  type SceneConfig,
  type ThemeId,
} from "./themes.ts";
import "./kinetic-type.css";

const GIF_FPS = 12;
const GIF_SECONDS = 3;
const GIF_WIDTH = 420;
const VIDEO_SECONDS = 5;

const stamp = () => {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
};

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

const percent = (value: number) => `${Math.round(value)}%`;

export default function KineticType() {
  const [config, setConfig] = useState<SceneConfig>(DEFAULT_CONFIG);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(true);
  const [gifProgress, setGifProgress] = useState<number | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [toast, say] = useToast();

  const reducedMotion = useReducedMotion();
  const [stageRef, stageSize] = useElementSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<KineticEngine | null>(null);
  const initialConfig = useRef(config);

  const patch = useCallback((update: Partial<SceneConfig>) => {
    setConfig((previous) => ({ ...previous, ...update }));
  }, []);

  const count = useMemo(() => {
    const total = segmentText(config.text)
      .flat()
      .filter((glyph) => !isBlank(glyph)).length;
    return { visible: Math.min(total, MAX_BODIES), total };
  }, [config.text]);

  /* ───────── engine lifecycle ───────── */

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      if (!canvas.getContext("2d")) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- canvas support is only knowable after mount
        setFailed(true);
        return;
      }
      const engine = new KineticEngine(canvas, initialConfig.current);
      engine.onFirstPaint = () => setReady(true);
      engineRef.current = engine;
      return () => {
        engine.dispose();
        if (engineRef.current === engine) engineRef.current = null;
      };
    } catch {
      setFailed(true);
      return;
    }
  }, []);

  useEffect(() => {
    if (!stageSize.width || !stageSize.height) return;
    engineRef.current?.resize(
      stageSize.width,
      stageSize.height,
      Math.min(2, window.devicePixelRatio || 1),
    );
  }, [stageSize.width, stageSize.height]);

  useEffect(() => {
    engineRef.current?.setConfig(config);
  }, [config]);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  // Reduced motion starts calm: the composition is composed and still until
  // the visitor presses Play.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- motion preference is an external system read after mount
    if (reducedMotion) setPaused(true);
  }, [reducedMotion]);

  useEffect(() => {
    const element = stageRef.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setVisible(entry.isIntersecting);
      },
      { rootMargin: "140px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [stageRef]);

  useRaf(
    (dt) => {
      engineRef.current?.frame(dt);
    },
    !paused && visible,
  );

  /* ───────── pointer ───────── */

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (
      engineRef.current?.pointerDown(
        event.clientX - rect.left,
        event.clientY - rect.top,
        event.pointerId,
      )
    ) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointers and old browsers may refuse; dragging still works.
      }
      event.preventDefault();
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    engineRef.current?.pointerMove(
      event.clientX - rect.left,
      event.clientY - rect.top,
      event.pointerId,
    );
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    engineRef.current?.pointerUp(event.pointerId);
  };

  /* ───────── actions ───────── */

  const replay = () => {
    engineRef.current?.replay();
    if (paused) setPaused(false);
  };

  const savePng = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    const canvas = engine.poster(2);
    if (!canvas) {
      say("The stage is still getting ready");
      return;
    }
    try {
      const blob = await canvasToBlob(canvas);
      downloadBlob(blob, `kinetic-type-${config.behavior}-${stamp()}.png`);
      say(`PNG saved · ${canvas.width} × ${canvas.height}`);
    } catch {
      say("Could not save the PNG");
    }
  };

  const saveGif = async () => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas || gifProgress !== null || videoProgress !== null) return;
    const wasPaused = paused;
    if (wasPaused) setPaused(false);
    engine.replay();
    setGifProgress(0);
    say(`Recording ${GIF_SECONDS}s at ${GIF_FPS}fps…`);
    try {
      await wait(80);
      const width = GIF_WIDTH;
      const height = Math.max(2, Math.round((width * canvas.height) / canvas.width));
      const offscreen = document.createElement("canvas");
      offscreen.width = width;
      offscreen.height = height;
      const context = offscreen.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Canvas is unavailable in this browser");
      const total = GIF_SECONDS * GIF_FPS;
      const frames: Uint8ClampedArray[] = [];
      for (let index = 0; index < total; index++) {
        await wait(1000 / GIF_FPS);
        context.drawImage(canvas, 0, 0, width, height);
        frames.push(context.getImageData(0, 0, width, height).data);
        setGifProgress(((index + 1) / total) * 0.55);
      }
      setGifProgress(0.6);
      await wait(40);
      const gif = encodeFramesAsGif(frames, width, height, Math.round(100 / GIF_FPS), 96);
      setGifProgress(0.97);
      await wait(30);
      downloadBlob(new Blob([gif as BlobPart], { type: "image/gif" }), `kinetic-type-${stamp()}.gif`);
      say(`GIF saved · ${frames.length} frames · ${Math.max(1, Math.round(gif.length / 1024))} KB`);
    } catch (error) {
      say(error instanceof Error ? error.message : "GIF export failed");
    } finally {
      setGifProgress(null);
      if (wasPaused) setPaused(true);
    }
  };

  const saveVideo = async () => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas || gifProgress !== null || videoProgress !== null) return;
    const wasPaused = paused;
    if (wasPaused) setPaused(false);
    engine.replay();
    setVideoProgress(0);
    say(`Recording ${VIDEO_SECONDS}s of the loop`);
    try {
      await wait(80);
      const { blob, ext } = await recordCanvas(canvas, VIDEO_SECONDS, {
        fps: 60,
        bitrate: 14_000_000,
        onProgress: (value) => setVideoProgress(value),
      });
      downloadBlob(blob, `kinetic-type-${config.behavior}-${stamp()}.${ext}`);
      say(`${ext.toUpperCase()} saved`);
    } catch (error) {
      say(error instanceof Error ? error.message : "Recording failed");
    } finally {
      setVideoProgress(null);
      if (wasPaused) setPaused(true);
    }
  };

  /* ───────── view ───────── */

  const busy = gifProgress !== null || videoProgress !== null;
  const gifLabel =
    gifProgress === null ? "GIF 3s" : `GIF ${Math.min(99, Math.round(gifProgress * 100))}%`;
  const videoLabel =
    videoProgress === null
      ? "Video 5s"
      : `Video ${Math.max(0, Math.ceil(VIDEO_SECONDS * (1 - videoProgress)))}s`;

  const stage = (
    <div ref={stageRef} className="kt-stage" data-paused={paused ? "true" : "false"}>
      <canvas
        ref={canvasRef}
        className="kt-canvas"
        role="img"
        aria-label={`Kinetic type stage. ${count.visible} glyphs from “${config.text.replace(/\n/g, " ")}” in the ${behaviorLabel(config.behavior)} behaviour. Drag a letter to grab it and let go to throw it.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => engineRef.current?.pointerCancel()}
        onPointerLeave={() => engineRef.current?.pointerLeave()}
      />
      {!ready && !failed ? (
        <div className="kt-boot" role="status">
          <span>Setting the type</span>
        </div>
      ) : null}
      {failed ? (
        <div className="kt-fail" role="alert">
          <strong>This browser cannot draw the stage.</strong>
          <span>The canvas is unavailable, so the text cannot move. Every control still works.</span>
        </div>
      ) : null}
      <p className="kt-sr" role="status" aria-live="polite">
        {behaviorLabel(config.behavior)}. {count.visible} glyphs.
        {paused ? " Motion is paused." : ""}
      </p>
    </div>
  );

  const panel = (
    <div className="kt-panel">
      <Group title="Words" hint={`${count.visible} of ${MAX_BODIES} glyphs`}>
        <div className="kt-field">
          <label htmlFor="kt-text">Text</label>
          <textarea
            id="kt-text"
            value={config.text}
            rows={3}
            maxLength={160}
            spellCheck={false}
            autoCapitalize="off"
            onChange={(event) => patch({ text: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                replay();
              }
            }}
          />
        </div>
        {count.total > MAX_BODIES ? (
          <p className="kt-note kt-note--warn">
            The first {MAX_BODIES} letters get bodies. Shorten the line to keep all of it.
          </p>
        ) : null}
        <div className="kt-split">
          <Button variant="ghost" onClick={replay}>
            Replay
          </Button>
          <Button variant="quiet" onClick={() => setPaused((value) => !value)}>
            {paused ? "Play" : "Pause"}
          </Button>
        </div>
        <p className="kt-note">
          Ctrl or Cmd + Enter replays. Enter starts a new line. Drag any letter on the stage to grab
          it, then release to throw.
        </p>
      </Group>

      <Group title="Behaviour" hint={behaviorHint(config.behavior)}>
        <Segmented
          label="Motion"
          value={config.behavior}
          options={BEHAVIORS.map((entry) => ({ value: entry.value, label: entry.label }))}
          onChange={(behavior: Behavior) => patch({ behavior })}
        />
        <p className="kt-note">
          {config.behavior === "drop"
            ? "The layout is the plan; gravity disagrees. Letters pile on the floor and can be thrown again."
            : config.behavior === "spring"
              ? "Each glyph is pulled back to its typeset position by its own spring. Push the line with the pointer."
              : config.behavior === "wind"
                ? "A travelling gust field runs across the stage. Stiffness sets how hard the letters hold their place."
                : config.behavior === "orbit"
                  ? "The line curls into a turning ring. Stiffness controls how tightly the ring holds."
                  : "Four entrance moves cycle down the line: slide, scale, blur and rotate, each with its own stagger."}
        </p>
      </Group>

      <Group title="Physics">
        <Slider
          label="Gravity"
          value={config.gravity}
          min={LIMITS.gravity.min}
          max={LIMITS.gravity.max}
          step={LIMITS.gravity.step}
          unit="%"
          format={percent}
          onChange={(gravity) => patch({ gravity })}
        />
        <Slider
          label="Bounce"
          value={config.bounce}
          min={LIMITS.bounce.min}
          max={LIMITS.bounce.max}
          step={LIMITS.bounce.step}
          unit="%"
          format={percent}
          onChange={(bounce) => patch({ bounce })}
        />
        <Slider
          label="Stiffness"
          value={config.stiffness}
          min={LIMITS.stiffness.min}
          max={LIMITS.stiffness.max}
          step={LIMITS.stiffness.step}
          onChange={(stiffness) => patch({ stiffness })}
        />
        <Slider
          label="Damping"
          value={config.damping}
          min={LIMITS.damping.min}
          max={LIMITS.damping.max}
          step={LIMITS.damping.step}
          unit="%"
          format={percent}
          onChange={(damping) => patch({ damping })}
        />
        <Slider
          label="Wind"
          value={config.wind}
          min={LIMITS.wind.min}
          max={LIMITS.wind.max}
          step={LIMITS.wind.step}
          unit="%"
          format={percent}
          onChange={(wind) => patch({ wind })}
        />
        <p className="kt-note">
          Gravity and bounce shape Drop and every throw. Stiffness and damping set how the spring,
          wind and orbit behaviours settle.
        </p>
      </Group>

      <Group title="Type">
        <Slider
          label="Size"
          value={config.size}
          min={LIMITS.size.min}
          max={LIMITS.size.max}
          step={LIMITS.size.step}
          unit=" px"
          onChange={(size) => patch({ size })}
        />
        <Slider
          label="Tracking"
          value={config.tracking}
          min={LIMITS.tracking.min}
          max={LIMITS.tracking.max}
          step={LIMITS.tracking.step}
          unit="%"
          onChange={(tracking) => patch({ tracking })}
        />
        <Select
          label="Face"
          value={config.face}
          options={FACE_OPTIONS}
          onChange={(face: FaceId) => patch({ face })}
        />
        <Segmented
          label="Theme"
          value={config.theme}
          options={THEME_LIST.map((theme) => ({ value: theme.id, label: theme.name }))}
          onChange={(theme: ThemeId) => patch({ theme })}
        />
        <Toggle
          label="Transparent PNG"
          checked={config.transparent}
          onChange={(transparent) => patch({ transparent })}
        />
        <p className="kt-note">
          Transparency applies to the poster. Video and GIF keep the stage colour so they play
          anywhere.
        </p>
      </Group>

      <Group title="Export" hint="Rendered on this device">
        <ExportBar>
          <Button onClick={savePng} disabled={!ready || busy}>
            PNG 2x
          </Button>
          <Button variant="ghost" onClick={saveGif} disabled={!ready || busy}>
            {gifLabel}
          </Button>
          <Button variant="quiet" onClick={saveVideo} disabled={!ready || busy}>
            {videoLabel}
          </Button>
        </ExportBar>
        <p className="kt-note">
          PNG is {config.transparent ? "transparent and" : "opaque and"} twice the stage. GIF runs{" "}
          {GIF_SECONDS} seconds at {GIF_FPS}fps.
        </p>
      </Group>
    </div>
  );

  return (
    <LabFrame
      slug="kinetic-type"
      stage={stage}
      panel={panel}
      stageTone="light"
      toast={toast}
      footer={
        <p className="kt-foot">
          <span>Verlet bodies, no physics library.</span>
          <span>
            {behaviorLabel(config.behavior)} · {count.visible} glyphs ·{" "}
            {Math.max(1, config.text.split("\n").length)} lines
          </span>
        </p>
      }
    />
  );
}
