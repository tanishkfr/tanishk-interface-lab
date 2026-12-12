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
  ColorField,
  Dropzone,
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
  downloadText,
  loadImageFile,
  recordCanvas,
  useElementSize,
  useRaf,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import {
  FONT_STACKS,
  MODES,
  RAMPS,
  clamp,
  hexToRgb,
  type ArtSettings,
  type Capture,
  type ColorMode,
  type DitherKind,
  type FontId,
  type Mode,
  type RampId,
} from "./core.ts";
import { AsciiEngine, type FrameSource } from "./renderer.ts";
import { createSample } from "./sample.ts";
import { svgFromCapture, textFromCapture } from "./svg.ts";
import { buildPalette, encodeGif } from "./gif.ts";
import "./ascii-maker.css";

type SourceKind = "sample" | "image" | "video" | "webcam";
type CameraState = "idle" | "starting" | "live" | "denied" | "unavailable";
type Busy = null | "gif" | "webm";

const SOURCE_LABEL: Record<SourceKind, string> = {
  sample: "Procedural sample",
  image: "Image",
  video: "Video",
  webcam: "Webcam",
};

const COLOR_MODES: readonly { value: ColorMode; label: string }[] = [
  { value: "mono", label: "Mono" },
  { value: "color", label: "Color" },
  { value: "duotone", label: "Duotone" },
];

const DITHERS: readonly { value: DitherKind; label: string }[] = [
  { value: "floyd", label: "Floyd–Steinberg" },
  { value: "bayer", label: "Bayer 4×4" },
  { value: "atkinson", label: "Atkinson" },
];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export default function Piece() {
  const reducedOS = useReducedMotion();
  const [toast, say] = useToast();
  const [stageRef, size] = useElementSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [mode, setMode] = useState<Mode>("ascii");
  const [colorMode, setColorMode] = useState<ColorMode>("duotone");
  const [rampId, setRampId] = useState<RampId>("fine");
  const [customRamp, setCustomRamp] = useState(" .:-=+*#%@");
  const [dither, setDither] = useState<DitherKind>("bayer");
  const [fontId, setFontId] = useState<FontId>("site");
  const [contrast, setContrast] = useState(1.12);
  const [gamma, setGamma] = useState(1.3);
  const [edge, setEdge] = useState(0.1);
  const [threshold, setThreshold] = useState(0.5);
  const [invert, setInvert] = useState(false);
  const [ink, setInk] = useState("#f6eedd");
  const [paper, setPaper] = useState("#0d0d10");
  const [accent, setAccent] = useState("#6a4c47");
  const [accentHighlights, setAccentHighlights] = useState(true);
  const [cellSize, setCellSize] = useState(5);
  const [lensOn, setLensOn] = useState(true);
  const [lensStrength, setLensStrength] = useState(0.55);
  const [paused, setPaused] = useState(false);

  const [sourceKind, setSourceKind] = useState<SourceKind>("sample");
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  const [video, setVideo] = useState<{ el: HTMLVideoElement; aspect: number } | null>(null);
  const [cam, setCam] = useState<{ el: HTMLVideoElement; aspect: number } | null>(null);
  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [sourceError, setSourceError] = useState<string | null>(null);

  const [fps, setFps] = useState(0);
  const [grid, setGrid] = useState({ cols: 0, rows: 0 });
  const [busy, setBusy] = useState<Busy>(null);
  const [progress, setProgress] = useState(0);
  const [dropOver, setDropOver] = useState(false);
  const [fatal, setFatal] = useState(false);
  const fatalRef = useRef(false);

  const imageInput = useRef<HTMLInputElement | null>(null);
  const videoInput = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // Bumped on every start/stop/unmount so a late camera permission can't resurrect a dead request.
  const camTokenRef = useRef(0);
  const videoUrlRef = useRef<string | null>(null);

  const engineRef = useRef<AsciiEngine | null>(null);
  const captureRef = useRef<Capture | null>(null);
  const rectRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const settingsRef = useRef<ArtSettings | null>(null);
  const stageSizeRef = useRef(size);
  const timeRef = useRef(0);
  const forceRef = useRef(true);
  const pausedRef = useRef(paused);
  const lensOnRef = useRef(lensOn);
  const lensStrengthRef = useRef(lensStrength);
  const sourceKindRef = useRef(sourceKind);
  const pointerRef = useRef({ x: 0.5, y: 0.5, inside: false });
  const lensRef = useRef({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 });
  const gridRef = useRef({ cols: 0, rows: 0 });
  const fpsRef = useRef({ frames: 0, since: 0 });

  const ramp = useMemo(
    () => (rampId === "custom" ? customRamp || " " : RAMPS.find((r) => r.value === rampId)?.ramp ?? " "),
    [rampId, customRamp],
  );
  const fontStack = FONT_STACKS.find((f) => f.value === fontId)?.stack ?? FONT_STACKS[0].stack;
  const settings: ArtSettings = {
    mode,
    ramp,
    dither,
    colorMode,
    invert,
    contrast,
    gamma,
    edge,
    threshold,
    ink: hexToRgb(ink),
    paper: hexToRgb(paper),
    accent: hexToRgb(accent),
    accentHighlights,
    cellSize,
    fontStack,
    lens: null,
  };

  const sampleFrame = useMemo<FrameSource>(() => {
    const sample = createSample();
    return { aspect: null, draw: (ctx, w, h, t) => sample.draw(ctx, w, h, t) };
  }, []);

  const frame = useMemo<FrameSource>(() => {
    if (sourceKind === "image" && imageEl) {
      const aspect = imageEl.naturalWidth / Math.max(1, imageEl.naturalHeight);
      return {
        aspect,
        draw: (ctx, w, h) => ctx.drawImage(imageEl, 0, 0, w, h),
      };
    }
    if (sourceKind === "video" && video) {
      return {
        aspect: video.aspect,
        draw: (ctx, w, h) => {
          if (video.el.readyState >= 2) ctx.drawImage(video.el, 0, 0, w, h);
        },
      };
    }
    if (sourceKind === "webcam" && cam) {
      return {
        aspect: cam.aspect,
        draw: (ctx, w, h) => {
          if (cam.el.readyState >= 2) {
            ctx.save();
            ctx.translate(w, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(cam.el, 0, 0, w, h);
            ctx.restore();
          }
        },
      };
    }
    return sampleFrame;
  }, [sourceKind, imageEl, video, cam, sampleFrame]);

  settingsRef.current = settings;
  stageSizeRef.current = size;
  pausedRef.current = paused;
  lensOnRef.current = lensOn;
  lensStrengthRef.current = lensStrength;
  sourceKindRef.current = sourceKind;

  const modeLabel = MODES.find((m) => m.value === mode)?.label ?? "ASCII";
  const sourceLabel = SOURCE_LABEL[sourceKind];

  /* ───────── media plumbing ───────── */

  const pauseVideo = useCallback(() => {
    videoRef.current?.pause();
  }, []);

  const stopCamera = useCallback(() => {
    camTokenRef.current += 1;
    const stream = streamRef.current;
    streamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());
    camRef.current?.pause();
    camRef.current = null;
    setCam(null);
    setCameraState("idle");
  }, []);

  const applyImage = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setSourceError("That file is not an image. Drop a PNG, JPEG, WebP or GIF.");
        return;
      }
      try {
        const img = await loadImageFile(file);
        if (img.naturalWidth * img.naturalHeight > 60_000_000) {
          setSourceError("That image is over 60 megapixels. Try a smaller one.");
          return;
        }
        stopCamera();
        pauseVideo();
        setImageEl(img);
        setSourceKind("image");
        setSourceError(null);
        forceRef.current = true;
        say("Image loaded");
      } catch (err) {
        setSourceError(err instanceof Error ? err.message : "That image could not be read.");
      }
    },
    [pauseVideo, say, stopCamera],
  );

  const applyVideo = useCallback(
    (file: File) => {
      if (!file.type.startsWith("video/")) {
        setSourceError("That file is not a video. Drop an MP4 or WebM.");
        return;
      }
      const url = URL.createObjectURL(file);
      const el = document.createElement("video");
      el.muted = true;
      el.loop = true;
      el.playsInline = true;
      el.preload = "auto";
      el.src = url;
      let settled = false;
      const fail = () => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        setSourceError("That video cannot be played in this browser. Try MP4 or WebM.");
      };
      el.onerror = fail;
      el.onloadeddata = () => {
        if (settled) return;
        settled = true;
        pauseVideo();
        if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
        videoUrlRef.current = url;
        videoRef.current = el;
        stopCamera();
        setVideo({ el, aspect: el.videoWidth / Math.max(1, el.videoHeight) || 16 / 9 });
        setSourceKind("video");
        setSourceError(null);
        forceRef.current = true;
        void el.play().catch(() => {});
        say("Video loaded");
      };
    },
    [pauseVideo, say, stopCamera],
  );

  const handleFiles = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (!file) return;
      if (file.type.startsWith("video/")) {
        applyVideo(file);
        return;
      }
      if (file.type.startsWith("image/")) {
        void applyImage(file);
        return;
      }
      setSourceError("That file is neither an image nor a video.");
    },
    [applyImage, applyVideo],
  );

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("unavailable");
      return;
    }
    setCameraState("starting");
    setSourceError(null);
    const token = ++camTokenRef.current;
    try {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (token !== camTokenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const el = document.createElement("video");
      el.muted = true;
      el.playsInline = true;
      el.srcObject = stream;
      await el.play().catch(() => {});
      if (token !== camTokenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      pauseVideo();
      streamRef.current = stream;
      camRef.current = el;
      setCam({ el, aspect: (el.videoWidth || 16) / (el.videoHeight || 9) });
      setSourceKind("webcam");
      setCameraState("live");
      forceRef.current = true;
      say("Camera live");
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      setCameraState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
    }
  }, [pauseVideo, say]);

  const pickSource = (next: SourceKind) => {
    if (next === "sample") {
      stopCamera();
      pauseVideo();
      setSourceKind("sample");
      return;
    }
    if (next === "image") {
      if (imageEl) {
        stopCamera();
        pauseVideo();
        setSourceKind("image");
      } else {
        imageInput.current?.click();
      }
      return;
    }
    if (next === "video") {
      if (video) {
        stopCamera();
        void video.el.play().catch(() => {});
        setSourceKind("video");
      } else {
        videoInput.current?.click();
      }
      return;
    }
    if (cam) {
      setSourceKind("webcam");
      setCameraState("live");
      void cam.el.play().catch(() => {});
    } else {
      void startCamera();
    }
  };

  useEffect(() => {
    const el = sourceKind === "video" ? video?.el : sourceKind === "webcam" ? cam?.el : null;
    if (!el) return;
    if (paused) el.pause();
    else void el.play().catch(() => {});
  }, [paused, sourceKind, video, cam]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (!item.type.startsWith("image/")) continue;
        const file = item.getAsFile();
        if (!file) continue;
        event.preventDefault();
        void applyImage(file);
        return;
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [applyImage]);

  useEffect(
    () => () => {
      camTokenRef.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      videoRef.current?.pause();
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    },
    [],
  );

  const reduceApplied = useRef(false);
  useEffect(() => {
    if (reducedOS && !reduceApplied.current) {
      reduceApplied.current = true;
      setPaused(true);
    }
  }, [reducedOS]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      setPaused((p) => !p);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const settingsKey = `${mode}|${rampId}|${customRamp}|${dither}|${colorMode}|${invert}|${contrast}|${gamma}|${edge}|${threshold}|${ink}|${paper}|${accent}|${accentHighlights}|${cellSize}|${fontId}|${lensOn}|${lensStrength}`;
  useEffect(() => {
    forceRef.current = true;
  }, [settingsKey]);

  useEffect(() => {
    forceRef.current = true;
  }, [size.width, size.height]);

  useEffect(() => {
    forceRef.current = true;
  }, [frame]);

  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.04,
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [stageRef]);

  /* ───────── the loop ───────── */

  useRaf(
    (dt) => {
      const el = canvasRef.current;
      const stageSize = stageSizeRef.current;
      const base = settingsRef.current;
      if (!el || !base || stageSize.width < 40 || stageSize.height < 40) return;

      const lp = lensRef.current;
      if (lensOnRef.current && pointerRef.current.inside) {
        const rect = rectRef.current;
        const px = pointerRef.current.x * stageSize.width;
        const py = pointerRef.current.y * stageSize.height;
        if (rect) {
          lp.tx = clamp((px - rect.x) / Math.max(1, rect.w), 0, 1);
          lp.ty = clamp((py - rect.y) / Math.max(1, rect.h), 0, 1);
        } else {
          lp.tx = pointerRef.current.x;
          lp.ty = pointerRef.current.y;
        }
      }
      const ease = 1 - Math.exp(-dt * 13);
      lp.x += (lp.tx - lp.x) * ease;
      lp.y += (lp.ty - lp.y) * ease;

      const kind = sourceKindRef.current;
      const animating = !pausedRef.current && kind !== "image";
      const lensMoving =
        lensOnRef.current &&
        pointerRef.current.inside &&
        (Math.abs(lp.x - lp.tx) > 0.0015 || Math.abs(lp.y - lp.ty) > 0.0015);
      if (!animating && !forceRef.current && !lensMoving) return;

      if (!pausedRef.current) timeRef.current += dt;

      if (!engineRef.current) engineRef.current = new AsciiEngine();
      const rect = rectRef.current;
      const live: ArtSettings =
        lensOnRef.current && pointerRef.current.inside && rect
          ? {
              ...base,
              lens: {
                x: lp.x,
                y: lp.y,
                radius: 0.15 + lensStrengthRef.current * 0.09,
                strength: 0.35 + lensStrengthRef.current * 0.55,
                aspect: rect.h / rect.w,
              },
            }
          : base;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const capture = engineRef.current.render(el, stageSize.width, stageSize.height, frame, live, timeRef.current, {
        scale: dpr,
        overlay: true,
        temporal: kind === "video" || kind === "webcam",
      });
      forceRef.current = false;
      if (!capture) {
        if (stageSize.width > 60 && stageSize.height > 60 && !fatalRef.current) {
          fatalRef.current = true;
          setFatal(true);
        }
        return;
      }
      if (fatalRef.current) {
        fatalRef.current = false;
        setFatal(false);
      }
      captureRef.current = capture;
      const nextRect = capture.rect;
      if (nextRect) rectRef.current = nextRect;
      if (capture.cols !== gridRef.current.cols || capture.rows !== gridRef.current.rows) {
        gridRef.current = { cols: capture.cols, rows: capture.rows };
        setGrid(gridRef.current);
      }
      if (animating) {
        const f = fpsRef.current;
        f.frames++;
        f.since += dt;
        if (f.since >= 0.7) {
          setFps(Math.max(1, Math.round(f.frames / f.since)));
          f.frames = 0;
          f.since = 0;
        }
      }
    },
    inView,
  );

  /* ───────── exports ───────── */

  const makeCapture = useCallback((): Capture | null => {
    const stageSize = stageSizeRef.current;
    const base = settingsRef.current;
    if (!base || stageSize.width < 40 || stageSize.height < 40) return null;
    const scratch = document.createElement("canvas");
    const engine = new AsciiEngine();
    return engine.render(
      scratch,
      stageSize.width,
      stageSize.height,
      frame,
      base,
      timeRef.current,
      { scale: 1, overlay: false },
    );
  }, [frame]);

  const exportPng = async () => {
    const stageSize = stageSizeRef.current;
    const base = settingsRef.current;
    if (!base || stageSize.width < 40 || stageSize.height < 40) {
      say("Nothing to export yet");
      return;
    }
    const canvas = document.createElement("canvas");
    const engine = new AsciiEngine();
    const capture = engine.render(canvas, stageSize.width, stageSize.height, frame, base, timeRef.current, {
      scale: 2,
      overlay: false,
    });
    if (!capture) {
      say("Canvas export is unavailable in this browser");
      return;
    }
    downloadBlob(await canvasToBlob(canvas), `ascii-maker-${mode}.png`);
    say("PNG saved at 2×");
  };

  const exportSvg = () => {
    const capture = makeCapture();
    const base = settingsRef.current;
    if (!capture || !base) {
      say("Nothing to export yet");
      return;
    }
    downloadText(svgFromCapture(capture, base, { cell: 12 }), `ascii-maker-${mode}.svg`, "image/svg+xml");
    say("SVG saved");
  };

  const exportTxt = () => {
    const capture = makeCapture();
    const base = settingsRef.current;
    if (!capture || !base) {
      say("Nothing to export yet");
      return;
    }
    downloadText(textFromCapture(capture, base), `ascii-maker-${mode}.txt`);
    say("Text saved");
  };

  const copyArt = async () => {
    const capture = makeCapture();
    const base = settingsRef.current;
    if (!capture || !base) return;
    if (await copyText(textFromCapture(capture, base))) say("Text copied");
    else say("Clipboard is blocked here");
  };

  const exportGif = async () => {
    if (busy) return;
    const base = settingsRef.current;
    if (!base) return;
    const aspect = captureRef.current?.aspect ?? 16 / 9;
    let width = 440;
    let height = Math.max(2, Math.round(width / Math.max(0.2, aspect)));
    if (height > 560) {
      height = 560;
      width = Math.max(2, Math.round(height * aspect));
    }
    const canvas = document.createElement("canvas");
    const engine = new AsciiEngine();
    const frames: Uint8Array[] = [];
    const total = 36;
    setBusy("gif");
    setProgress(0);
    try {
      for (let i = 0; i < total; i++) {
        const started = performance.now();
        engine.render(canvas, width, height, frame, base, timeRef.current, {
          scale: 1,
          overlay: false,
        });
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas is unavailable");
        const img = ctx.getImageData(0, 0, width, height);
        const rgb = new Uint8Array(width * height * 3);
        for (let p = 0, q = 0; p < img.data.length; p += 4, q += 3) {
          rgb[q] = img.data[p];
          rgb[q + 1] = img.data[p + 1];
          rgb[q + 2] = img.data[p + 2];
        }
        frames.push(rgb);
        setProgress((i + 1) / total);
        const wait = 1000 / 12 - (performance.now() - started);
        if (wait > 4) await sleep(wait);
      }
      const palette = buildPalette(frames);
      const data = encodeGif({ width, height, frames, palette, delayCs: 8 });
      downloadBlob(new Blob([data as BlobPart], { type: "image/gif" }), `ascii-maker-${mode}.gif`);
      say("GIF saved · 3s loop");
    } catch (err) {
      say(err instanceof Error ? err.message : "GIF export failed");
    } finally {
      setBusy(null);
      setProgress(0);
    }
  };

  const exportWebm = async () => {
    const el = canvasRef.current;
    if (!el || busy) return;
    setBusy("webm");
    setProgress(0);
    try {
      const { blob, ext } = await recordCanvas(el, 3, {
        fps: 30,
        onProgress: (p) => setProgress(p),
      });
      downloadBlob(blob, `ascii-maker-${mode}.${ext}`);
      say(ext === "webm" ? "WebM saved" : "MP4 saved");
    } catch (err) {
      say(err instanceof Error ? err.message : "Recording is unavailable in this browser");
    } finally {
      setBusy(null);
      setProgress(0);
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!pointerRef.current.inside) forceRef.current = true;
    pointerRef.current = {
      x: (event.clientX - rect.left) / Math.max(1, rect.width),
      y: (event.clientY - rect.top) / Math.max(1, rect.height),
      inside: true,
    };
  };

  const onPointerLeave = () => {
    if (!pointerRef.current.inside) return;
    pointerRef.current.inside = false;
    forceRef.current = true;
  };

  const cameraMessage: string | null =
    cameraState === "starting"
      ? "Waiting for camera permission…"
      : cameraState === "denied"
        ? "The camera is blocked. Allow it in the address bar, then try again."
        : cameraState === "unavailable"
          ? "No camera is available on this device."
          : null;

  const canvasLabel = `ASCII art: ${sourceLabel}, ${modeLabel} mode, ${grid.cols} by ${grid.rows} cells.`;
  const still = paused || sourceKind === "image";
  const paperRgb = hexToRgb(paper);
  const paperLight = 0.2126 * paperRgb[0] + 0.7152 * paperRgb[1] + 0.0722 * paperRgb[2] > 140;

  return (
    <LabFrame
      slug="ascii-maker"
      stageTone="dark"
      toast={toast}
      stage={
        <div
          className="am-stage"
          ref={stageRef}
          data-paper={paperLight ? "light" : "dark"}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
          onDragOver={(event) => {
            event.preventDefault();
            setDropOver(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropOver(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDropOver(false);
            handleFiles(Array.from(event.dataTransfer.files));
          }}
        >
          <canvas ref={canvasRef} className="am-canvas" role="img" aria-label={canvasLabel} />
          <div className="am-hud am-hud--tl">
            <span className="am-live" data-on={!still} aria-hidden="true" />
            <span>{still ? "Still" : "Live"}</span>
            <span className="am-dim">/</span>
            <span>{sourceLabel}</span>
          </div>
          <div className="am-hud am-hud--tr">
            <span>
              {grid.cols} × {grid.rows}
            </span>
            <span className="am-dim">/</span>
            <span>{still ? "still" : `${fps} fps`}</span>
          </div>
          <div className="am-hud am-hud--bl">
            <span className="am-key">Space</span> pause
            {lensOn ? (
              <>
                <span className="am-dim">/</span> move to magnify
              </>
            ) : null}
          </div>
          <div className="am-hud am-hud--br">{modeLabel}</div>
          {busy ? (
            <div className="am-rec" role="status">
              <span className="am-live" data-on aria-hidden="true" />
              {busy === "gif" ? "GIF" : "WebM"} {Math.round(progress * 100)}%
            </div>
          ) : null}
          {dropOver ? (
            <div className="am-drop">
              <span>Drop to load</span>
            </div>
          ) : null}
          {fatal ? (
            <div className="am-fatal" role="alert">
              <span>This browser cannot draw the art canvas. Try a recent Chrome, Edge, Firefox or Safari.</span>
            </div>
          ) : null}
          <p className="am-sr" aria-live="polite">
            {still ? "Still" : "Playing"}. {sourceLabel}, {modeLabel} mode, {grid.cols} by {grid.rows} cells.
          </p>
        </div>
      }
      panel={
        <>
          <Group title="Source" hint={sourceLabel}>
            <Segmented
              label="Input"
              value={sourceKind}
              options={[
                { value: "sample", label: "Sample" },
                { value: "image", label: "Image" },
                { value: "video", label: "Video" },
                { value: "webcam", label: "Webcam" },
              ]}
              onChange={pickSource}
            />
            <div className="am-row">
              <Button variant="ghost" disabled={sourceKind === "image"} onClick={() => setPaused((p) => !p)}>
                {paused ? "Play" : "Pause"}
              </Button>
              <span className="am-kbd">Space</span>
            </div>
            <Dropzone
              accept="image/*,video/*"
              title="Drop an image or video"
              hint="or click to choose · paste an image"
              onFiles={handleFiles}
            />
            {cameraState === "live" ? (
              <div className="am-row">
                <Button variant="quiet" onClick={() => { stopCamera(); setSourceKind("sample"); }}>
                  Stop camera
                </Button>
              </div>
            ) : null}
            {cameraMessage ? (
              <p className="am-note" role="status">
                {cameraMessage}
                {cameraState === "denied" || cameraState === "unavailable" ? (
                  <Button variant="ghost" onClick={() => void startCamera()}>
                    Try again
                  </Button>
                ) : null}
              </p>
            ) : null}
            {sourceError ? (
              <p className="am-error" role="alert">
                {sourceError}
              </p>
            ) : null}
            <input
              ref={imageInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void applyImage(file);
                event.target.value = "";
              }}
            />
            <input
              ref={videoInput}
              type="file"
              accept="video/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) applyVideo(file);
                event.target.value = "";
              }}
            />
          </Group>

          <Group title="Render" hint={`${grid.cols} × ${grid.rows}`}>
            <Segmented label="Mode" value={mode} options={MODES} onChange={setMode} />
            <Segmented label="Color" value={colorMode} options={COLOR_MODES} onChange={setColorMode} />
            <Slider
              label="Cell size"
              value={cellSize}
              min={4}
              max={14}
              step={1}
              unit="px"
              format={(v) => `${v}`}
              onChange={setCellSize}
            />
            {mode === "dither" ? (
              <Select label="Dither kernel" value={dither} options={DITHERS} onChange={setDither} />
            ) : null}
            {mode === "dither" || mode === "braille" ? (
              <Slider
                label="Threshold"
                value={threshold}
                min={0.15}
                max={0.85}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={setThreshold}
              />
            ) : null}
          </Group>

          {mode === "ascii" ? (
            <Group title="Characters" hint={`${ramp.length} levels`}>
              <Select
                label="Character ramp"
                value={rampId}
                options={[
                  ...RAMPS.map((r) => ({ value: r.value, label: r.label })),
                  { value: "custom" as RampId, label: "Custom" },
                ]}
                onChange={setRampId}
              />
              {rampId === "custom" ? (
                <label className="am-field">
                  <span>Custom ramp, light to dense</span>
                  <input
                    className="am-input"
                    value={customRamp}
                    maxLength={80}
                    spellCheck={false}
                    onChange={(event) => setCustomRamp(event.target.value)}
                  />
                </label>
              ) : null}
              <Select
                label="Font"
                value={fontId}
                options={FONT_STACKS.map((f) => ({ value: f.value, label: f.label }))}
                onChange={setFontId}
              />
            </Group>
          ) : null}

          <Group title="Tone">
            <Slider
              label="Contrast"
              value={contrast}
              min={0.4}
              max={2.2}
              step={0.02}
              format={(v) => `${v.toFixed(2)}×`}
              onChange={setContrast}
            />
            <Slider
              label="Gamma"
              value={gamma}
              min={0.5}
              max={2}
              step={0.02}
              format={(v) => v.toFixed(2)}
              onChange={setGamma}
            />
            <Slider
              label="Edge boost"
              value={edge}
              min={0}
              max={1}
              step={0.02}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={setEdge}
            />
            <Toggle label="Invert" checked={invert} onChange={setInvert} />
          </Group>

          <Group title="Magnifier">
            <Toggle label="Mouse magnifier" checked={lensOn} onChange={setLensOn} />
            {lensOn ? (
              <Slider
                label="Strength"
                value={lensStrength}
                min={0.1}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={setLensStrength}
              />
            ) : null}
          </Group>

          <Group title="Colors">
            <ColorField label="Ink" value={ink} onChange={setInk} />
            <ColorField label="Paper" value={paper} onChange={setPaper} />
            <ColorField label="Accent" value={accent} onChange={setAccent} />
            <Button
              variant="quiet"
              onClick={() => {
                const nextInk = paper;
                const nextPaper = ink;
                setInk(nextInk);
                setPaper(nextPaper);
              }}
            >
              Swap ink and paper
            </Button>
            {mode === "dot" || mode === "halftone" ? (
              <Toggle label="Accent highlights" checked={accentHighlights} onChange={setAccentHighlights} />
            ) : null}
          </Group>

          <Group title="Take it">
            <ExportBar>
              <Button onClick={() => void exportPng()}>PNG 2×</Button>
              <Button variant="ghost" onClick={exportSvg}>
                SVG
              </Button>
              <Button variant="ghost" onClick={exportTxt}>
                TXT
              </Button>
              <Button variant="ghost" onClick={() => void copyArt()}>
                Copy
              </Button>
              <Button variant="ghost" disabled={busy !== null} onClick={() => void exportGif()}>
                {busy === "gif" ? `GIF ${Math.round(progress * 100)}%` : "GIF"}
              </Button>
              <Button variant="ghost" disabled={busy !== null} onClick={() => void exportWebm()}>
                {busy === "webm" ? `WebM ${Math.round(progress * 100)}%` : "WebM"}
              </Button>
            </ExportBar>
            <p className="am-fine">
              PNG at 2×, vector SVG, plain text. GIF records three seconds at 12 fps; WebM records three
              seconds of the live canvas. Nothing leaves this page.
            </p>
          </Group>
        </>
      }
    />
  );
}
