"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Button,
  ColorField,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Select,
  Slider,
  Toggle,
  downloadBlob,
  downloadCanvasPng,
  recordCanvas,
  useToast,
} from "@/components/lab-kit";
import { EngineError, FluidEngine, type EngineErrorCode } from "./engine";
import { PalettePicker } from "./palette-picker";
import {
  COLOR_MODES,
  DEFAULT_PARAMS,
  DYE_RES,
  LIMITS,
  PRESET_OPTIONS,
  SIM_RES,
  applyPreset,
  clampParams,
  type InkParams,
  type PresetId,
} from "./presets";
import "./ink.css";

type Status = "boot" | "ready" | "lost" | EngineErrorCode;

const REC_SECONDS = 8;
const SIM_OPTIONS = SIM_RES.map((n) => ({ value: String(n), label: `${n}` }));
const DYE_OPTIONS = DYE_RES.map((n) => ({ value: String(n), label: `${n}` }));

const FAILURES: Record<EngineErrorCode, { title: string; body: string }> = {
  "no-webgl2": {
    title: "WebGL 2 is not available here.",
    body: "The fluid solver runs on the graphics card. Turn on hardware acceleration, or open this page in a current Chrome, Edge, Firefox or Safari.",
  },
  "no-float": {
    title: "This device cannot render float textures.",
    body: "The solver stores velocity and pressure in floating-point textures, and neither half nor full precision is available on this GPU.",
  },
  shader: {
    title: "The solver failed to start.",
    body: "A shader did not compile on this graphics driver. Reloading the page sometimes helps.",
  },
};

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export default function Piece() {
  const [params, setParams] = useState<InkParams>(DEFAULT_PARAMS);
  const [status, setStatus] = useState<Status>("boot");
  const [failure, setFailure] = useState<string>("");
  const [hint, setHint] = useState(true);
  const [recording, setRecording] = useState<number | null>(null);
  const [toast, say] = useToast();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FluidEngine | null>(null);
  const paramsRef = useRef<InkParams>(DEFAULT_PARAMS);
  const hudRef = useRef<HTMLDivElement | null>(null);
  const kbdRef = useRef<HTMLSpanElement | null>(null);
  const kbdPos = useRef({ x: 0.5, y: 0.5 });
  const lastEvent = useRef(new Map<number, number>());
  const touched = useRef(false);

  const patch = useCallback((p: Partial<InkParams>) => {
    setParams((prev) => clampParams({ ...prev, ...p }, prev));
  }, []);

  // Keep the engine in step with the controls.
  useEffect(() => {
    paramsRef.current = params;
    engineRef.current?.setParams(params);
  }, [params]);

  // Engine lifecycle: build, size, run, survive context loss, clean up.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let alive = true;
    let lost = false;
    let visible = true;
    let raf = 0;
    let first = true;
    let hudAt = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      const soft = engineRef.current?.stats.software;
      const dpr = soft ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      return [Math.max(2, Math.round(rect.width * dpr)), Math.max(2, Math.round(rect.height * dpr))] as const;
    };

    const build = () => {
      try {
        engineRef.current?.dispose();
        engineRef.current = null;
        const [w, h] = fit();
        canvas.width = w;
        canvas.height = h;
        const engine = new FluidEngine(canvas, paramsRef.current, {
          reducedMotion: reduce.matches,
          lowerForSoftware: first && !touched.current,
        });
        first = false;
        engineRef.current = engine;
        const [w2, h2] = fit();
        engine.resize(w2, h2);
        if (engine.params !== paramsRef.current) {
          paramsRef.current = engine.params;
          setParams(engine.params);
        }
        if (reduce.matches) {
          // A calm still: let the opening gesture play out unseen, then hold the frame.
          engine.fastForward(2.4);
          const calm = clampParams({ ...engine.params, paused: true, ambient: false }, engine.params);
          paramsRef.current = calm;
          engine.setParams(calm);
          setParams(calm);
        }
        setStatus("ready");
      } catch (e) {
        engineRef.current = null;
        if (e instanceof EngineError) {
          setFailure(e.message);
          setStatus(e.code);
        } else {
          setFailure(e instanceof Error ? e.message : "Unknown error");
          setStatus("shader");
        }
      }
    };
    build();

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const engine = engineRef.current;
      if (!engine || lost) return;
      engine.frame(now, visible && !document.hidden);
      if (now - hudAt > 500) {
        hudAt = now;
        const s = engine.stats;
        if (hudRef.current) {
          hudRef.current.textContent =
            `Sim ${Math.min(s.simW, s.simH)} · Dye ${Math.min(s.dyeW, s.dyeH)} · ${Math.round(s.fps)} fps` +
            (s.software ? " · software GL" : "");
        }
        canvas.dataset.inkFps = String(Math.round(s.fps));
        canvas.dataset.inkResets = String(s.resets);
        canvas.dataset.inkMode = s.textureMode;
      }
    };
    raf = requestAnimationFrame(loop);

    const ro = new ResizeObserver(() => {
      if (!alive || lost) return;
      const [w, h] = fit();
      engineRef.current?.resize(w, h);
    });
    ro.observe(canvas);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(canvas);

    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      setStatus("lost");
    };
    const onRestored = () => {
      lost = false;
      build();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    const onMotion = () => {
      if (reduce.matches) setParams((p) => clampParams({ ...p, paused: true, ambient: false }, p));
    };
    reduce.addEventListener("change", onMotion);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      reduce.removeEventListener("change", onMotion);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  /* ───────── pointer ───────── */

  const toStage = (clientX: number, clientY: number): [number, number] => {
    const r = canvasRef.current!.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (clientX - r.left) / r.width)),
      Math.min(1, Math.max(0, 1 - (clientY - r.top) / r.height)),
    ];
  };

  const dismissHint = () => setHint((h) => (h ? false : h));

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = toStage(e.clientX, e.clientY);
    lastEvent.current.set(e.pointerId, e.timeStamp);
    engine.pointerDown(`p${e.pointerId}`, x, y);
    dismissHint();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const native = e.nativeEvent;
    const list =
      typeof native.getCoalescedEvents === "function" && native.getCoalescedEvents().length
        ? native.getCoalescedEvents()
        : [native];
    let prev = lastEvent.current.get(e.pointerId) ?? native.timeStamp - 16;
    for (const ev of list) {
      const dt = Math.max(1, ev.timeStamp - prev) / 1000;
      prev = ev.timeStamp;
      const [x, y] = toStage(ev.clientX, ev.clientY);
      engine.pointerMove(`p${e.pointerId}`, x, y, dt);
    }
    lastEvent.current.set(e.pointerId, prev);
    dismissHint();
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    engineRef.current?.pointerUp(`p${e.pointerId}`);
    if (e.type !== "pointerup") {
      engineRef.current?.pointerLeave(`p${e.pointerId}`);
      lastEvent.current.delete(e.pointerId);
    }
  };

  const onPointerLeave = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.buttons) return;
    engineRef.current?.pointerLeave(`p${e.pointerId}`);
    lastEvent.current.delete(e.pointerId);
  };

  /* ───────── keyboard: arrows steer a cursor, Enter bursts ───────── */

  const placeKbd = () => {
    const el = kbdRef.current;
    if (!el) return;
    el.style.left = `${kbdPos.current.x * 100}%`;
    el.style.top = `${(1 - kbdPos.current.y) * 100}%`;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const step = 0.045;
    const k = kbdPos.current;
    let moved = false;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const dir = arrows[e.key];
    if (dir) {
      k.x += dir[0];
      k.y += dir[1];
      moved = true;
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      engine.burst(k.x, k.y, 1);
      dismissHint();
      return;
    }
    if (!moved) return;
    e.preventDefault();
    k.x = Math.min(0.97, Math.max(0.03, k.x));
    k.y = Math.min(0.97, Math.max(0.03, k.y));
    placeKbd();
    engine.pointerMove("kbd", k.x, k.y, 1 / 18);
    dismissHint();
  };

  /* ───────── controls ───────── */

  const choosePreset = (id: PresetId) => {
    const prev = paramsRef.current;
    const next = applyPreset(prev, id);
    const flip = (prev.mode === "ink") !== (next.mode === "ink");
    setParams(next);
    engineRef.current?.reseed(flip ? 0.55 : 0.1);
  };

  const chooseMode = (mode: InkParams["mode"]) => {
    const prev = paramsRef.current;
    const flip = (prev.mode === "ink") !== (mode === "ink");
    patch({ mode });
    engineRef.current?.reseed(flip ? 0.55 : 0.1);
  };

  const clearAll = () => {
    engineRef.current?.clear();
    say("Cleared");
  };

  const savePng = () => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    engine.render(); // fresh frame, then read it in the same task
    downloadCanvasPng(canvas, `ink-${stamp()}.png`)
      .then(() => say("Saved the frame as PNG"))
      .catch(() => say("Could not save the image"));
  };

  const saveVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || recording !== null) return;
    setRecording(0);
    say(`Recording ${REC_SECONDS} seconds`);
    try {
      const { blob, ext } = await recordCanvas(canvas, REC_SECONDS, {
        fps: 60,
        bitrate: 10_000_000,
        onProgress: (p) => setRecording(p),
      });
      downloadBlob(blob, `ink-${stamp()}.${ext}`);
      say(`Saved ${ext.toUpperCase()} video`);
    } catch (e) {
      say(e instanceof Error ? e.message : "Recording failed");
    } finally {
      setRecording(null);
    }
  };

  const live = status === "ready";
  const mono = params.mode === "ink";
  const remaining = recording === null ? 0 : Math.max(1, Math.ceil(REC_SECONDS * (1 - recording)));

  const stage = (
    <>
      <canvas
        ref={canvasRef}
        className={`ink-canvas${live ? " is-ready" : ""}`}
        role="application"
        aria-label="Fluid simulation. Drag to stir. With the keyboard, arrow keys move a cursor and Enter makes a burst."
        tabIndex={live ? 0 : -1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={onPointerLeave}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) {
            placeKbd();
            kbdRef.current?.setAttribute("data-show", "true");
          }
        }}
        onBlur={() => {
          kbdRef.current?.setAttribute("data-show", "false");
          engineRef.current?.pointerLeave("kbd");
        }}
      />
      <span ref={kbdRef} className="ink-kbd" data-show="false" aria-hidden="true" />
      <div className="ink-hint" data-show={live && hint} aria-hidden="true">
        <span className="ink-hint-mouse">Drag to stir · click for a burst</span>
        <span className="ink-hint-touch">Touch and drag to stir</span>
      </div>
      <div ref={hudRef} className="ink-hud" aria-hidden="true" />
      {status === "lost" ? (
        <div className="ink-state" data-kind="lost" role="status">
          <div className="ink-state-card">
            <h2>Graphics context lost.</h2>
            <p>The browser reclaimed the GPU. Ink restarts on its own as soon as it is handed back.</p>
          </div>
        </div>
      ) : null}
      {status !== "boot" && status !== "ready" && status !== "lost" ? (
        <div className="ink-state" data-kind="fail" role="alert">
          <div className="ink-state-card">
            <h2>{FAILURES[status].title}</h2>
            <p>{FAILURES[status].body}</p>
            {failure && status === "shader" ? <p>{failure}</p> : null}
          </div>
        </div>
      ) : null}
    </>
  );

  const panel = (
    <>
      <Group title="Preset">
        <Segmented
          label="Preset"
          value={params.preset}
          options={PRESET_OPTIONS}
          onChange={choosePreset}
        />
      </Group>

      <Group title="Colour">
        <Segmented label="Mode" value={params.mode} options={COLOR_MODES} onChange={chooseMode} />
        {params.mode === "palette" ? (
          <PalettePicker
            value={params.palette}
            onChange={(palette) => {
              patch({ palette });
              engineRef.current?.reseed(0.05);
            }}
          />
        ) : null}
        {params.mode === "rainbow" ? (
          <p className="ink-note">Hue travels with the stroke, so every gesture is its own gradient.</p>
        ) : null}
        {mono ? (
          <>
            <ColorField label="Ink" value={params.inkColor} onChange={(inkColor) => patch({ inkColor })} />
            <p className="ink-note">Ink absorbs light from the paper, the way it does in water.</p>
          </>
        ) : null}
      </Group>

      <Group title="Fluid">
        <Slider
          label="Viscosity"
          value={params.viscosity}
          min={LIMITS.viscosity.min}
          max={LIMITS.viscosity.max}
          step={LIMITS.viscosity.step}
          format={(n) => n.toFixed(2)}
          onChange={(viscosity) => patch({ viscosity })}
        />
        <Slider
          label="Dye fade"
          value={params.dyeFade}
          min={LIMITS.dyeFade.min}
          max={LIMITS.dyeFade.max}
          step={LIMITS.dyeFade.step}
          unit="/s"
          format={(n) => n.toFixed(2)}
          onChange={(dyeFade) => patch({ dyeFade })}
        />
        <Slider
          label="Vorticity"
          value={params.vorticity}
          min={LIMITS.vorticity.min}
          max={LIMITS.vorticity.max}
          step={LIMITS.vorticity.step}
          onChange={(vorticity) => patch({ vorticity })}
        />
        <Slider
          label="Splat radius"
          value={params.splatRadius}
          min={LIMITS.splatRadius.min}
          max={LIMITS.splatRadius.max}
          step={LIMITS.splatRadius.step}
          unit="%"
          format={(n) => (n * 100).toFixed(1)}
          onChange={(splatRadius) => patch({ splatRadius })}
        />
      </Group>

      <Group title="Quality" hint="Higher costs more GPU">
        <Select
          label="Simulation resolution"
          value={String(params.simRes)}
          options={SIM_OPTIONS}
          onChange={(v) => {
            touched.current = true;
            patch({ simRes: Number(v) as InkParams["simRes"] });
          }}
        />
        <Select
          label="Dye resolution"
          value={String(params.dyeRes)}
          options={DYE_OPTIONS}
          onChange={(v) => {
            touched.current = true;
            patch({ dyeRes: Number(v) as InkParams["dyeRes"] });
          }}
        />
        <Slider
          label="Pressure iterations"
          value={params.iterations}
          min={LIMITS.iterations.min}
          max={LIMITS.iterations.max}
          step={LIMITS.iterations.step}
          onChange={(iterations) => patch({ iterations })}
        />
        <Slider
          label="Glow"
          value={params.glow}
          min={LIMITS.glow.min}
          max={LIMITS.glow.max}
          step={LIMITS.glow.step}
          format={(n) => n.toFixed(2)}
          onChange={(glow) => patch({ glow })}
        />
      </Group>

      <Group title="Playback">
        <Toggle label="Paused" checked={params.paused} onChange={(paused) => patch({ paused })} />
        <Toggle
          label="Ambient flow"
          checked={params.ambient}
          onChange={(ambient) => patch({ ambient })}
        />
        <Button variant="quiet" onClick={clearAll} disabled={!live}>
          Clear
        </Button>
      </Group>

      <Group title="Export" hint={`Video runs ${REC_SECONDS}s`}>
        <ExportBar>
          <Button onClick={savePng} disabled={!live}>
            PNG
          </Button>
          <Button variant="ghost" onClick={saveVideo} disabled={!live || recording !== null}>
            {recording === null ? "Video" : `Recording ${remaining}s`}
          </Button>
        </ExportBar>
      </Group>
    </>
  );

  return <LabFrame slug="ink" stage={stage} panel={panel} stageTone={mono ? "light" : "dark"} toast={toast} />;
}
