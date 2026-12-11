"use client";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import {
  Button,
  Dropzone,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Slider,
  downloadBlob,
  recordCanvas,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import { AudioRig, RigError } from "./rig.ts";
import { EngineError, TerrainEngine, type EngineErrorCode } from "./scene.ts";
import {
  DEFAULT_PARAMS,
  LIMITS,
  THEMES,
  THEME_OPTIONS,
  clampParams,
  fileProblem,
  type SourceId,
  type TerrainParams,
} from "./themes.ts";
import { CHORDS, BPM } from "./sequence.ts";
import "./audio-terrain.css";

type Status = "boot" | "ready" | "lost" | EngineErrorCode;

const REC_SECONDS = 8;

const SOURCE_OPTIONS = [
  { value: "synth", label: "Synth" },
  { value: "mic", label: "Mic" },
  { value: "file", label: "File" },
] as const;

const FAILURES: Record<EngineErrorCode, { title: string; body: string }> = {
  "no-webgl": {
    title: "WebGL is not available here.",
    body: "The landscape is drawn on the graphics card. Turn on hardware acceleration, or open this page in a current Chrome, Edge, Firefox or Safari.",
  },
  shader: {
    title: "The landscape failed to start.",
    body: "A shader did not compile on this graphics driver. Reloading the page sometimes helps.",
  },
};

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function shortName(name: string) {
  return name.length > 30 ? `${name.slice(0, 27)}...` : name;
}

export default function Piece() {
  const [params, setParams] = useState<TerrainParams>(DEFAULT_PARAMS);
  const [source, setSource] = useState<SourceId>("synth");
  const [playing, setPlaying] = useState<SourceId | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(null);
  const [status, setStatus] = useState<Status>("boot");
  const [epoch, setEpoch] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [recording, setRecording] = useState<number | null>(null);
  const [live, setLive] = useState("");
  const [toast, say] = useToast();
  const reduced = useReducedMotion();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stripRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TerrainEngine | null>(null);
  const rigRef = useRef<AudioRig | null>(null);
  const fileRef = useRef<File | null>(null);
  const pickRef = useRef<HTMLInputElement | null>(null);
  const bpmRef = useRef<HTMLSpanElement | null>(null);
  const dotRef = useRef<HTMLSpanElement | null>(null);
  const paramsRef = useRef(params);
  const reducedRef = useRef(reduced);
  const dragDepth = useRef(0);
  const playingRef = useRef<SourceId | null>(null);

  const patch = useCallback((p: Partial<TerrainParams>) => {
    setParams((prev) => clampParams({ ...prev, ...p }, prev));
  }, []);

  // The audio rig lives for the whole page and is released on unmount.
  useEffect(() => {
    const rig = new AudioRig();
    rigRef.current = rig;
    rig.onEnded = (message) => {
      setPlaying(null);
      setNotice({ title: message, body: "Press Play to start again." });
    };
    return () => {
      rig.dispose();
      rigRef.current = null;
    };
  }, []);

  useEffect(() => {
    paramsRef.current = params;
    engineRef.current?.setParams(params);
    rigRef.current?.setVolume(params.volume);
  }, [params]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    reducedRef.current = reduced;
    engineRef.current?.setReducedMotion(reduced);
  }, [reduced]);

  // Engine lifecycle: build, size, run only while visible, survive context loss, clean up.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let engine: TerrainEngine | null = null;
    let ro: ResizeObserver | null = null;
    let io: IntersectionObserver | null = null;
    let lastBpm = "";
    let alive = true;
    const report = (st: Status) => queueMicrotask(() => alive && setStatus(st));
    try {
      engine = new TerrainEngine(canvas, paramsRef.current, { reducedMotion: reducedRef.current });
    } catch (err) {
      report(err instanceof EngineError ? err.code : "shader");
      return;
    }
    engineRef.current = engine;
    const eng = engine;
    eng.onLost = () => setStatus("lost");
    eng.onRestored = () => setEpoch((e) => e + 1);
    eng.setReader(() => {
      const rig = rigRef.current;
      const data = rig?.read();
      return rig && data ? { data, sampleRate: rig.sampleRate } : null;
    });
    eng.setStrip(stripRef.current);
    eng.onFrame = (s) => {
      if (dotRef.current) dotRef.current.style.opacity = String(0.25 + 0.75 * Math.min(1, s.pulse * 1.4));
      const known = playingRef.current === "synth" ? BPM : s.bpm;
      const bpm = known ? String(known) : "--";
      if (bpm !== lastBpm && bpmRef.current) {
        lastBpm = bpm;
        bpmRef.current.textContent = bpm;
      }
    };
    const fit = () => {
      const r = canvas.getBoundingClientRect();
      eng.resize(r.width, r.height);
    };
    fit();
    ro = new ResizeObserver(fit);
    ro.observe(canvas);
    io = new IntersectionObserver(([entry]) => eng.setVisible(entry.isIntersecting), { threshold: 0.02 });
    io.observe(canvas);
    eng.start();
    report("ready");
    return () => {
      alive = false;
      ro?.disconnect();
      io?.disconnect();
      eng.dispose();
      if (engineRef.current === eng) engineRef.current = null;
    };
  }, [epoch]);

  const stop = useCallback(() => {
    rigRef.current?.stop();
    setPlaying(null);
    setLive("Stopped. The landscape is running on its own spectrum.");
  }, []);

  const start = useCallback(
    async (which: SourceId, file?: File | null) => {
      const rig = rigRef.current;
      if (!rig) return;
      setNotice(null);
      if (which === "file" && !file) {
        pickRef.current?.click();
        return;
      }
      setBusy(true);
      setPlaying(null);
      try {
        if (which === "synth") await rig.startSynth(paramsRef.current.volume);
        else if (which === "mic") await rig.startMic();
        else if (file) await rig.startFile(file, paramsRef.current.volume);
        setPlaying(rig.source);
        if (rig.source) {
          setLive(
            rig.source === "synth"
              ? "Synth playing."
              : rig.source === "mic"
                ? "Listening to the microphone."
                : `Playing ${rig.fileName}.`,
          );
        }
      } catch (err) {
        const e =
          err instanceof RigError
            ? err
            : new RigError("That source could not start.", "Try again, or pick another source.");
        setNotice({ title: e.title, body: e.body });
        setLive(e.title);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const toggle = useCallback(() => {
    if (busy) return;
    if (playing) stop();
    else void start(source, fileRef.current);
  }, [busy, playing, source, start, stop]);

  const chooseSource = useCallback(
    (next: SourceId) => {
      if (next === source) return;
      rigRef.current?.stop();
      setPlaying(null);
      setNotice(null);
      setSource(next);
    },
    [source],
  );

  const takeFile = useCallback(
    (files: File[]) => {
      const f = files[0];
      if (!f) return;
      const problem = fileProblem(f);
      if (problem) {
        setNotice({ title: "That file cannot be played.", body: problem });
        return;
      }
      fileRef.current = f;
      setFileName(f.name);
      setSource("file");
      void start("file", f);
    },
    [start],
  );

  const onDrag = (e: DragEvent, kind: "enter" | "leave" | "drop") => {
    e.preventDefault();
    if (kind === "enter") {
      dragDepth.current++;
      setDragging(true);
    } else {
      dragDepth.current = kind === "drop" ? 0 : Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
      if (kind === "drop") takeFile(Array.from(e.dataTransfer.files));
    }
  };

  const savePng = useCallback(async () => {
    const eng = engineRef.current;
    if (!eng) return;
    try {
      downloadBlob(await eng.capture(), `audio-terrain-${paramsRef.current.theme}-${stamp()}.png`);
      say("PNG saved");
    } catch {
      say("Could not save the image");
    }
  }, [say]);

  const saveVideo = useCallback(async () => {
    const eng = engineRef.current;
    if (!eng || recording !== null) return;
    setRecording(0);
    try {
      const { blob, ext } = await recordCanvas(eng.canvas, REC_SECONDS, {
        fps: 60,
        bitrate: 10_000_000,
        onProgress: (p) => setRecording(p),
      });
      downloadBlob(blob, `audio-terrain-${paramsRef.current.theme}-${stamp()}.${ext}`);
      say(`${ext.toUpperCase()} saved`);
    } catch (err) {
      say(err instanceof Error ? err.message : "Recording failed");
    } finally {
      setRecording(null);
    }
  }, [recording, say]);

  const theme = THEMES[params.theme];
  const failure = status === "no-webgl" || status === "shader" ? FAILURES[status] : null;
  const ctaLabel = busy
    ? "Starting"
    : playing
      ? "Stop"
      : source === "synth"
        ? "Play the synth"
        : source === "mic"
          ? "Open the mic"
          : fileName
            ? "Play the file"
            : "Choose a file";
  const sourceLine = playing
    ? playing === "synth"
      ? `Synth / ${CHORDS.map((c) => c.name).join(" ")}`
      : playing === "mic"
        ? "Listening / microphone"
        : `File / ${shortName(fileName)}`
    : "Silent / synthetic spectrum";

  const stage = (
    <div
      className="lk-fill at-root"
      style={{ ["--at-accent" as string]: theme.accent }}
      onDragEnter={(e) => onDrag(e, "enter")}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => onDrag(e, "leave")}
      onDrop={(e) => onDrag(e, "drop")}
    >
      <canvas
        ref={canvasRef}
        className={`at-canvas${status === "ready" ? " is-ready" : ""}`}
        role="img"
        aria-label="A neon landscape flown over at speed, its hills and ridges shaped by the sound that is playing"
      />
      {failure ? (
        <div className="at-fallback" role="alert">
          <strong>{failure.title}</strong>
          <p>{failure.body}</p>
        </div>
      ) : null}
      {status === "lost" ? (
        <div className="at-fallback" role="alert">
          <strong>The graphics context was lost.</strong>
          <p>It usually comes back on its own. The scene restarts as soon as it does.</p>
        </div>
      ) : null}

      {!failure ? (
        <>
          <div className="at-hud at-hud--tl" aria-hidden="true">
            <span className="at-hud-dot" data-on={!!playing} />
            {sourceLine}
          </div>
          <div className="at-hud at-hud--tr" aria-hidden="true">
            <span ref={dotRef} className="at-beat" />
            <span className="at-hud-key">BPM</span>{" "}
            <span ref={bpmRef} className="at-hud-num">
              --
            </span>
          </div>

          {notice ? (
            <div className="at-notice" role="alert">
              <div>
                <strong>{notice.title}</strong>
                <p>{notice.body}</p>
              </div>
              <button type="button" className="at-notice-x" onClick={() => setNotice(null)} aria-label="Dismiss message">
                Dismiss
              </button>
            </div>
          ) : null}

          <div className="at-dock">
            <canvas ref={stripRef} className="at-strip" aria-hidden="true" />
            <button
              type="button"
              className="at-cta"
              data-playing={!!playing}
              onClick={toggle}
              disabled={busy}
              aria-label={playing ? "Stop the sound" : ctaLabel}
            >
              <span className="at-cta-icon" aria-hidden="true">
                {playing ? <i className="at-stop" /> : <i className="at-play" />}
              </span>
              <span>{ctaLabel}</span>
            </button>
          </div>

          <div className="at-drop" data-show={dragging} aria-hidden="true">
            <strong>Drop to fly it</strong>
            <span>mp3, wav, ogg, m4a, flac</span>
          </div>
        </>
      ) : null}
      <input
        ref={pickRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus"
        hidden
        onChange={(e) => {
          takeFile(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <div className="at-sr" role="status" aria-live="polite">
        {live}
      </div>
    </div>
  );

  const panel = (
    <>
      <Group title="Sound" hint={playing ? "live" : "silent"}>
        <Segmented
          label="Source"
          value={source}
          options={SOURCE_OPTIONS}
          onChange={chooseSource}
        />
        <Button onClick={toggle} disabled={busy} variant={playing ? "ghost" : "primary"}>
          {busy ? "Starting" : playing ? "Stop" : source === "mic" ? "Open the mic" : source === "file" ? (fileName ? "Play the file" : "Choose a file") : "Play the synth"}
        </Button>
        {source === "file" ? (
          <Dropzone
            compact
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus"
            title={fileName ? shortName(fileName) : "Drop an audio file"}
            hint={fileName ? "Drop another to swap" : "or click to choose"}
            onFiles={takeFile}
          />
        ) : null}
        {source === "mic" ? (
          <p className="at-note">The mic is only listened to, never played back or recorded.</p>
        ) : (
          <Slider
            label="Volume"
            value={params.volume}
            min={LIMITS.volume.min}
            max={LIMITS.volume.max}
            step={LIMITS.volume.step}
            format={(n) => `${Math.round(n * 100)}`}
            unit="%"
            onChange={(volume) => patch({ volume })}
          />
        )}
      </Group>
      <Group title="Look">
        <Segmented label="Theme" value={params.theme} options={THEME_OPTIONS} onChange={(t) => patch({ theme: t })} />
        <Slider
          label="Height"
          value={params.height}
          min={LIMITS.height.min}
          max={LIMITS.height.max}
          step={LIMITS.height.step}
          format={(n) => n.toFixed(2)}
          unit="x"
          onChange={(height) => patch({ height })}
        />
        <Slider
          label="Wire to solid"
          value={params.solid}
          min={LIMITS.solid.min}
          max={LIMITS.solid.max}
          step={LIMITS.solid.step}
          format={(n) => `${Math.round(n * 100)}`}
          unit="%"
          onChange={(solid) => patch({ solid })}
        />
        <Slider
          label="Line width"
          value={params.lineWidth}
          min={LIMITS.lineWidth.min}
          max={LIMITS.lineWidth.max}
          step={LIMITS.lineWidth.step}
          format={(n) => n.toFixed(1)}
          unit="px"
          onChange={(lineWidth) => patch({ lineWidth })}
        />
        <Slider
          label="Fog"
          value={params.fog}
          min={LIMITS.fog.min}
          max={LIMITS.fog.max}
          step={LIMITS.fog.step}
          format={(n) => `${Math.round(n * 100)}`}
          unit="%"
          onChange={(fog) => patch({ fog })}
        />
      </Group>
      <Group title="Motion">
        <Slider
          label="Speed"
          value={params.speed}
          min={LIMITS.speed.min}
          max={LIMITS.speed.max}
          step={LIMITS.speed.step}
          format={(n) => n.toFixed(2)}
          unit="x"
          onChange={(speed) => patch({ speed })}
        />
        <Slider
          label="Smoothing"
          value={params.smoothing}
          min={LIMITS.smoothing.min}
          max={LIMITS.smoothing.max}
          step={LIMITS.smoothing.step}
          format={(n) => `${Math.round(n * 100)}`}
          unit="%"
          onChange={(smoothing) => patch({ smoothing })}
        />
        <Slider
          label="Reactivity"
          value={params.reactivity}
          min={LIMITS.reactivity.min}
          max={LIMITS.reactivity.max}
          step={LIMITS.reactivity.step}
          format={(n) => n.toFixed(2)}
          unit="x"
          onChange={(reactivity) => patch({ reactivity })}
        />
      </Group>
      <Group title="Export">
        <ExportBar>
          <Button onClick={savePng} disabled={status !== "ready"}>
            PNG
          </Button>
          <Button onClick={saveVideo} variant="ghost" disabled={status !== "ready" || recording !== null}>
            {recording === null ? `WebM ${REC_SECONDS}s` : `Recording ${Math.round(recording * REC_SECONDS)}s`}
          </Button>
        </ExportBar>
        <Button variant="quiet" onClick={() => setParams({ ...DEFAULT_PARAMS, theme: params.theme, volume: params.volume })}>
          Reset the look
        </Button>
      </Group>
    </>
  );

  return <LabFrame slug="audio-terrain" stage={stage} panel={panel} toast={toast} />;
}
