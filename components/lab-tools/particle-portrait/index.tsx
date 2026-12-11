"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  Button,
  ColorField,
  Dropzone,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Slider,
  copyText,
  downloadBlob,
  downloadCanvasPng,
  recordCanvas,
  useToast,
} from "@/components/lab-kit";
import { EngineError, ParticleEngine, type EngineErrorCode } from "./engine";
import { buildParticleData, type ParticleData } from "./morph";
import {
  COLOR_MODES,
  DEFAULT_PARAMS,
  LIMITS,
  MODES,
  MODE_NOTES,
  SOFTWARE_COUNT,
  clampParams,
  hexLuma,
  parseRecipe,
  serializeRecipe,
  softwareDefaults,
  type Mode,
  type PortraitParams,
} from "./params";
import { drawSample } from "./portrait";
import { rasterSize, type Raster } from "./sampling";
import "./particle-portrait.css";

type Status = "boot" | "ready" | "lost" | EngineErrorCode;
type Side = "A" | "B";

interface Source {
  name: string;
  custom: boolean;
  canvas: HTMLCanvasElement;
  raster: Raster;
}

const RASTER_MAX = 720;
const MAX_FILE_BYTES = 40 * 1024 * 1024;
const MAX_PIXELS = 120_000_000;
const REC_SECONDS = 6;
const SEED = 1;

const FAILURES: Record<EngineErrorCode, { title: string; body: string }> = {
  "no-webgl2": {
    title: "WebGL 2 is not available here.",
    body: "The particles are simulated on the graphics card. Turn on hardware acceleration, or open this page in a current Chrome, Edge, Firefox or Safari.",
  },
  shader: {
    title: "The particle engine failed to start.",
    body: "A shader did not compile on this graphics driver. Reloading the page sometimes helps.",
  },
};

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function rasterFromCanvas(canvas: HTMLCanvasElement): Raster {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is unavailable.");
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: img.width, height: img.height, data: img.data };
}

function builtIn(id: "dawn" | "dusk"): Source {
  const canvas = drawSample(id);
  return {
    name: id === "dawn" ? "Dawn, built in" : "Dusk, built in",
    custom: false,
    canvas,
    raster: rasterFromCanvas(canvas),
  };
}

function readImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file is not an image the browser can read."));
    };
    img.src = url;
  });
}

async function sourceFromFile(file: File): Promise<Source> {
  if (file.size > MAX_FILE_BYTES) throw new Error("That image is over 40 MB. Try a smaller export.");
  const img = await readImage(file);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) throw new Error("That image has no size the browser can read.");
  if (w * h > MAX_PIXELS) throw new Error("That image is too large to sample. Try one under 100 megapixels.");
  const { w: cw, h: ch } = rasterSize(w, h, RASTER_MAX);
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is unavailable.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, cw, ch);
  const name = file.name.length > 28 ? `${file.name.slice(0, 25)}...` : file.name || "Pasted image";
  return { name, custom: true, canvas, raster: rasterFromCanvas(canvas) };
}

function drawThumb(target: HTMLCanvasElement | null, src: HTMLCanvasElement | null) {
  if (!target || !src) return;
  const ctx = target.getContext("2d");
  if (!ctx) return;
  const w = target.width;
  const h = target.height;
  ctx.clearRect(0, 0, w, h);
  const k = Math.min(w / src.width, h / src.height);
  const dw = src.width * k;
  const dh = src.height * k;
  ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function Slot({
  label,
  source,
  thumb,
  onFiles,
  onReset,
}: {
  label: string;
  source: string;
  thumb: RefObject<HTMLCanvasElement | null>;
  onFiles: (files: File[]) => void;
  onReset: (() => void) | null;
}) {
  return (
    <div className="pp-slot">
      <canvas ref={thumb} className="pp-thumb" width={96} height={120} aria-hidden="true" />
      <div className="pp-slot-main">
        <span className="pp-slot-label">{label}</span>
        <span className="pp-slot-name" title={source}>
          {source}
        </span>
        <div className="pp-slot-actions">
          <Dropzone
            compact
            accept="image/*,.json,application/json"
            onFiles={onFiles}
            title="Replace"
            hint="drop or choose"
          />
          {onReset ? (
            <button type="button" className="pp-link" onClick={onReset}>
              Use built-in
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function Piece() {
  const [params, setParams] = useState<PortraitParams>(DEFAULT_PARAMS);
  const [status, setStatus] = useState<Status>("boot");
  const [failure, setFailure] = useState("");
  const [side, setSide] = useState<Side>("A");
  const [scattered, setScattered] = useState(false);
  const [hint, setHint] = useState(true);
  const [recording, setRecording] = useState<number | null>(null);
  const [sources, setSources] = useState<{ a: string; b: string; aCustom: boolean; bCustom: boolean }>({
    a: "Dawn, built in",
    b: "Dusk, built in",
    aCustom: false,
    bCustom: false,
  });
  const [loadError, setLoadError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [toast, say] = useToast();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ParticleEngine | null>(null);
  const paramsRef = useRef<PortraitParams>(DEFAULT_PARAMS);
  const sideRef = useRef<Side>("A");
  const scatteredRef = useRef(false);
  const srcRef = useRef<{ a: Source; b: Source } | null>(null);
  const dataRef = useRef<(ParticleData & { lumA: Float32Array }) | null>(null);
  const hudRef = useRef<HTMLDivElement | null>(null);
  const kbdRef = useRef<HTMLSpanElement | null>(null);
  const kbdPos = useRef({ x: 0.5, y: 0.5 });
  const lastMove = useRef(0);
  const touchedCount = useRef(false);
  const builtCount = useRef(0);
  const thumbA = useRef<HTMLCanvasElement | null>(null);
  const thumbB = useRef<HTMLCanvasElement | null>(null);
  const dragDepth = useRef(0);
  const timers = useRef<number[]>([]);

  // The ref is written here as well as in the effect below, so a pointer event that lands
  // straight after a control change already sees the new mode.
  const patch = useCallback((p: Partial<PortraitParams>) => {
    const next = clampParams({ ...paramsRef.current, ...p }, paramsRef.current);
    paramsRef.current = next;
    engineRef.current?.setParams(next);
    setParams(next);
  }, []);

  useEffect(() => {
    paramsRef.current = params;
    engineRef.current?.setParams(params);
  }, [params]);

  /* ───────── data pipeline ───────── */

  const makeData = useCallback((count: number, keepLayout: boolean) => {
    const src = srcRef.current;
    if (!src) return null;
    const prev = dataRef.current;
    const data = buildParticleData(
      src.a.raster,
      src.b.raster,
      count,
      SEED,
      keepLayout && prev && prev.count === count
        ? { count, pos: prev.homeA, lum: prev.lumA }
        : null,
    );
    dataRef.current = data;
    builtCount.current = count;
    return data;
  }, []);

  const refreshThumbs = useCallback(() => {
    const s = srcRef.current;
    if (!s) return;
    drawThumb(thumbA.current, s.a.canvas);
    drawThumb(thumbB.current, s.b.canvas);
    setSources({ a: s.a.name, b: s.b.name, aCustom: s.a.custom, bCustom: s.b.custom });
  }, []);

  /* ───────── engine lifecycle ───────── */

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

    const build = () => {
      try {
        engineRef.current?.dispose();
        engineRef.current = null;
        const rect = canvas.getBoundingClientRect();
        let p = paramsRef.current;
        const engine = new ParticleEngine(canvas, p, { reducedMotion: reduce.matches });
        if (first && engine.stats.software && !touchedCount.current && p.count > SOFTWARE_COUNT) {
          p = softwareDefaults(p);
          paramsRef.current = p;
          engine.setParams(p);
          setParams(p);
        }
        engine.resize(rect.width, rect.height);
        if (!srcRef.current) srcRef.current = { a: builtIn("dawn"), b: builtIn("dusk") };
        const data = makeData(p.count, false);
        if (!data) throw new EngineError("shader", "No picture to sample.");
        if (sideRef.current === "B") engine.morphTo("B", undefined, true);
        engine.setData(data, first ? "cloud" : "home");
        if (!first && scatteredRef.current) engine.scatter();
        engineRef.current = engine;
        first = false;
        refreshThumbs();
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
      if (!engine || lost || !alive) return;
      engine.frame(now, visible && !document.hidden);
      if (now - hudAt > 500) {
        hudAt = now;
        const s = engine.stats;
        if (hudRef.current) {
          hudRef.current.textContent =
            `${s.count.toLocaleString("en-US")} particles · ${Math.round(s.fps)} fps` +
            (s.software ? " · software GL" : "");
        }
        canvas.dataset.ppFps = String(Math.round(s.fps));
        canvas.dataset.ppCount = String(s.count);
        canvas.dataset.ppSoftware = s.software ? "1" : "0";
      }
    };
    raf = requestAnimationFrame(loop);

    const ro = new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) engineRef.current?.resize(r.width, r.height);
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

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [makeData, refreshThumbs]);

  // Particle count: rebuild the table once the slider settles.
  useEffect(() => {
    if (status !== "ready") return;
    if (params.count === builtCount.current) return;
    const t = window.setTimeout(() => {
      const engine = engineRef.current;
      if (!engine) return;
      const data = makeData(paramsRef.current.count, false);
      if (data) engine.setData(data, "home");
    }, 160);
    return () => window.clearTimeout(t);
  }, [params.count, status, makeData]);

  /* ───────── images and recipes ───────── */

  const swapImage = useCallback(
    (slot: "a" | "b", next: Source) => {
      const s = srcRef.current;
      const engine = engineRef.current;
      if (!s || !engine) return;
      s[slot] = next;
      const data = makeData(paramsRef.current.count, true);
      if (data) engine.setData(data, "keep");
      refreshThumbs();
      setLoadError("");
    },
    [makeData, refreshThumbs],
  );

  const applyRecipeText = useCallback(
    (text: string) => {
      const r = parseRecipe(text, paramsRef.current);
      if (!r.ok) {
        setLoadError(r.error);
        say(r.error);
        return false;
      }
      setParams(r.params);
      paramsRef.current = r.params;
      engineRef.current?.setParams(r.params);
      if (r.side !== sideRef.current) {
        sideRef.current = r.side;
        setSide(r.side);
        engineRef.current?.morphTo(r.side);
      }
      setLoadError("");
      say("Recipe applied");
      setAnnounce("Recipe applied");
      return true;
    },
    [say],
  );

  const loadFile = useCallback(
    async (file: File, slot: "a" | "b") => {
      try {
        const isJson = file.type === "application/json" || /\.json$/i.test(file.name);
        if (isJson) {
          applyRecipeText(await file.text());
          return;
        }
        if (file.type && !file.type.startsWith("image/")) {
          throw new Error("Drop an image (PNG, JPG, WebP, GIF) or a recipe .json file.");
        }
        const next = await sourceFromFile(file);
        swapImage(slot, next);
        const msg = slot === "a" ? "Portrait replaced" : "Morph target replaced";
        say(msg);
        setAnnounce(msg);
      } catch (e) {
        const m = e instanceof Error ? e.message : "Could not read that file.";
        setLoadError(m);
        say(m);
      }
    },
    [applyRecipeText, say, swapImage],
  );

  const resetSlot = (slot: "a" | "b") => {
    swapImage(slot, builtIn(slot === "a" ? "dawn" : "dusk"));
    say("Back to the built-in picture");
  };

  // Paste an image (portrait) or a recipe (text).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      const img = files.find((f) => f.type.startsWith("image/"));
      if (img) {
        e.preventDefault();
        void loadFile(img, "a");
        return;
      }
      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (text.includes(`"particle-portrait"`)) {
        e.preventDefault();
        applyRecipeText(text);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadFile, applyRecipeText]);

  // Drag a file over the page and two targets appear on the stage.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current++;
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const end = () => {
      dragDepth.current = 0;
      setDragging(false);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", end);
    window.addEventListener("dragend", end);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", end);
      window.removeEventListener("dragend", end);
    };
  }, []);

  const onDropSlot = (e: ReactDragEvent, slot: "a" | "b") => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current = 0;
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void loadFile(f, slot);
  };

  /* ───────── pointer and keyboard ───────── */

  const toStage = (clientX: number, clientY: number): [number, number] => {
    const r = canvasRef.current!.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (clientX - r.left) / r.width)),
      Math.min(1, Math.max(0, 1 - (clientY - r.top) / r.height)),
    ];
  };

  const dismissHint = () => setHint((h) => (h ? false : h));

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const [x, y] = toStage(e.clientX, e.clientY);
    const dt = Math.max(1, e.timeStamp - (lastMove.current || e.timeStamp - 16)) / 1000;
    lastMove.current = e.timeStamp;
    engine.pointerMove(x, y, dt);
    dismissHint();
  };

  /** Send the portrait to the other picture; the change spreads outward from `from` when given. */
  const flipSide = (from?: { nx: number; ny: number }) => {
    const next: Side = sideRef.current === "A" ? "B" : "A";
    sideRef.current = next;
    setSide(next);
    if (scatteredRef.current) {
      scatteredRef.current = false;
      setScattered(false);
    }
    engineRef.current?.morphTo(next, from);
    setAnnounce(next === "B" ? "Morphing to the second image" : "Morphing back to the portrait");
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    const [x, y] = toStage(e.clientX, e.clientY);
    lastMove.current = e.timeStamp;
    engine.pointerMove(x, y, 1 / 60);
    if (paramsRef.current.mode === "morph") flipSide({ nx: x, ny: y });
    else engine.burst(x, y, 1);
    dismissHint();
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== "mouse") engineRef.current?.pointerLeave();
  };

  const onPointerLeave = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.buttons) return;
    lastMove.current = 0;
    engineRef.current?.pointerLeave();
  };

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
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const dir = arrows[e.key];
    if (dir) {
      e.preventDefault();
      k.x = Math.min(0.97, Math.max(0.03, k.x + dir[0]));
      k.y = Math.min(0.97, Math.max(0.03, k.y + dir[1]));
      placeKbd();
      engine.pointerMove(k.x, k.y, 1 / 18);
      dismissHint();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      engine.pointerMove(k.x, k.y, 1 / 18);
      engine.burst(k.x, k.y, 1);
      dismissHint();
    }
  };

  /* ───────── actions ───────── */

  const doScatter = () => {
    engineRef.current?.scatter();
    scatteredRef.current = true;
    setScattered(true);
    setAnnounce("Particles scattered");
  };
  const doGather = () => {
    engineRef.current?.gather();
    scatteredRef.current = false;
    setScattered(false);
    setAnnounce("Particles gathering");
  };
  const doMorph = () => flipSide();

  const chooseMode = (mode: Mode) => patch({ mode });

  const savePng = () => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    engine.render();
    downloadCanvasPng(canvas, `particle-portrait-${stamp()}.png`)
      .then(() => say("Saved the frame as PNG"))
      .catch(() => say("Could not save the image"));
  };

  const saveVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || recording !== null) return;
    setRecording(0);
    say(`Recording ${REC_SECONDS} seconds`);
    // A short choreography so the clip shows the whole range, not a still.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) {
      const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
      if (scatteredRef.current) doGather();
      at(500, doScatter);
      at(2000, doGather);
      at(3300, doMorph);
    }
    try {
      const { blob, ext } = await recordCanvas(canvas, REC_SECONDS, {
        fps: 60,
        bitrate: 10_000_000,
        onProgress: (p) => setRecording(p),
      });
      downloadBlob(blob, `particle-portrait-${stamp()}.${ext}`);
      say(`Saved ${ext.toUpperCase()} video`);
    } catch (e) {
      say(e instanceof Error ? e.message : "Recording failed");
    } finally {
      setRecording(null);
    }
  };

  const copyRecipe = async () => {
    const text = serializeRecipe(paramsRef.current, {
      imageA: srcRef.current?.a.custom ? "custom" : "sample",
      imageB: srcRef.current?.b.custom ? "custom" : "sample",
      side: sideRef.current,
    });
    say((await copyText(text)) ? "Recipe copied" : "Could not copy the recipe");
  };

  const live = status === "ready";
  const light = hexLuma(params.background) > 0.55;
  const remaining = recording === null ? 0 : Math.max(1, Math.ceil(REC_SECONDS * (1 - recording)));

  const stage = (
    <>
      <canvas
        ref={canvasRef}
        className={`pp-canvas${live ? " is-ready" : ""}`}
        role="application"
        aria-label="Particle portrait. Move the pointer to push the particles. Press for a shockwave. With the keyboard, arrow keys move a cursor and Enter makes a shockwave."
        tabIndex={live ? 0 : -1}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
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
          engineRef.current?.pointerLeave();
        }}
      />
      <div className="pp-overlay" data-light={light} aria-hidden="true">
        <span ref={kbdRef} className="pp-kbd" data-show="false" />
        <div className="pp-hint" data-show={live && hint}>
          <span className="pp-hint-mouse">Move to push · press for a shockwave</span>
          <span className="pp-hint-touch">Touch and drag to push</span>
        </div>
        <div ref={hudRef} className="pp-hud" />
      </div>
      <div className="pp-drop" data-show={dragging} aria-hidden={!dragging}>
        <div className="pp-drop-zone" onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDropSlot(e, "a")}>
          <strong>Portrait</strong>
          <span>Drop to replace the picture</span>
        </div>
        <div className="pp-drop-zone" onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDropSlot(e, "b")}>
          <strong>Morph target</strong>
          <span>Drop to replace image B</span>
        </div>
      </div>
      <p className="pp-sr" role="status" aria-live="polite">
        {announce}
      </p>
      {status === "lost" ? (
        <div className="pp-state" data-kind="lost" role="status">
          <div className="pp-state-card">
            <h2>Graphics context lost.</h2>
            <p>The browser reclaimed the GPU. The portrait rebuilds itself as soon as it is handed back.</p>
          </div>
        </div>
      ) : null}
      {status === "boot" ? (
        <div className="pp-state" data-kind="boot" aria-hidden="true">
          <div className="pp-state-card">
            <p>Counting particles</p>
          </div>
        </div>
      ) : null}
      {status !== "boot" && status !== "ready" && status !== "lost" ? (
        <div className="pp-state" data-kind="fail" role="alert">
          <div className="pp-state-card">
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
      <Group title="Images" hint="Drop, paste or choose">
        <Slot
          label="Portrait"
          source={sources.a}
          thumb={thumbA}
          onFiles={(f) => f[0] && void loadFile(f[0], "a")}
          onReset={sources.aCustom ? () => resetSlot("a") : null}
        />
        <Slot
          label="Morph target"
          source={sources.b}
          thumb={thumbB}
          onFiles={(f) => f[0] && void loadFile(f[0], "b")}
          onReset={sources.bCustom ? () => resetSlot("b") : null}
        />
        {loadError ? (
          <p className="pp-error" role="alert">
            {loadError}
          </p>
        ) : null}
      </Group>

      <Group title="Motion">
        <Segmented label="Mode" value={params.mode} options={MODES} onChange={chooseMode} />
        <p className="pp-note">{MODE_NOTES[params.mode]}</p>
        <div className="pp-actions">
          <Button variant="ghost" onClick={doScatter} disabled={!live}>
            Scatter
          </Button>
          <Button variant="ghost" onClick={doGather} disabled={!live || !scattered}>
            Gather
          </Button>
          <Button onClick={doMorph} disabled={!live}>
            {side === "A" ? "Morph to B" : "Morph to A"}
          </Button>
        </div>
      </Group>

      <Group title="Particles">
        <Slider
          label="Count"
          value={params.count}
          min={LIMITS.count.min}
          max={LIMITS.count.max}
          step={LIMITS.count.step}
          format={(n) => `${(n / 1000).toFixed(0)}k`}
          onChange={(count) => {
            touchedCount.current = true;
            patch({ count });
          }}
        />
        <Slider
          label="Size"
          value={params.size}
          min={LIMITS.size.min}
          max={LIMITS.size.max}
          step={LIMITS.size.step}
          format={(n) => n.toFixed(1)}
          onChange={(size) => patch({ size })}
        />
      </Group>

      <Group title="Physics">
        <Slider
          label="Return stiffness"
          value={params.stiffness}
          min={LIMITS.stiffness.min}
          max={LIMITS.stiffness.max}
          step={LIMITS.stiffness.step}
          format={(n) => n.toFixed(2)}
          onChange={(stiffness) => patch({ stiffness })}
        />
        <Slider
          label="Damping"
          value={params.damping}
          min={LIMITS.damping.min}
          max={LIMITS.damping.max}
          step={LIMITS.damping.step}
          format={(n) => n.toFixed(2)}
          onChange={(damping) => patch({ damping })}
        />
        <Slider
          label="Pointer radius"
          value={params.radius}
          min={LIMITS.radius.min}
          max={LIMITS.radius.max}
          step={LIMITS.radius.step}
          unit="%"
          format={(n) => String(Math.round((n / 2) * 100))}
          onChange={(radius) => patch({ radius })}
        />
        <Slider
          label="Pointer strength"
          value={params.strength}
          min={LIMITS.strength.min}
          max={LIMITS.strength.max}
          step={LIMITS.strength.step}
          format={(n) => n.toFixed(2)}
          onChange={(strength) => patch({ strength })}
        />
      </Group>

      <Group title="Colour">
        <Segmented
          label="Colour mode"
          value={params.colorMode}
          options={COLOR_MODES}
          onChange={(colorMode) => patch({ colorMode })}
        />
        {params.colorMode === "duotone" ? (
          <>
            <ColorField label="Shadows" value={params.duoShadow} onChange={(duoShadow) => patch({ duoShadow })} />
            <ColorField label="Highlights" value={params.duoLight} onChange={(duoLight) => patch({ duoLight })} />
          </>
        ) : null}
        <ColorField label="Background" value={params.background} onChange={(background) => patch({ background })} />
      </Group>

      <ExportBar>
        <Button onClick={savePng} disabled={!live}>
          PNG
        </Button>
        <Button variant="ghost" onClick={saveVideo} disabled={!live || recording !== null}>
          {recording === null ? `WebM ${REC_SECONDS}s` : `Recording ${remaining}s`}
        </Button>
        <Button variant="ghost" onClick={copyRecipe} disabled={!live}>
          Copy recipe
        </Button>
      </ExportBar>
      <p className="pp-note pp-note--tight">
        The clip plays a scatter, a gather and a morph. A recipe is the settings as JSON; drop it back on the page to
        restore them.
      </p>
    </>
  );

  return <LabFrame slug="particle-portrait" stage={stage} panel={panel} stageTone="dark" toast={toast} />;
}
