"use client";
import {
  useCallback,
  useEffect,
  useId,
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
  Dropzone,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Select,
  Toggle,
  copyText,
  downloadText,
  loadImageFile,
  useToast,
} from "@/components/lab-kit";
import "./palette-forge.css";
import {
  clamp,
  contrastRatio,
  formatLchParts,
  formatOklch,
  hexToOklch,
  normalizeHex,
  oklchToHex,
  pickTextOn,
} from "./color.ts";
import {
  HARMONY_RULES,
  extractPalette,
  harmonyPalette,
  renamePalette,
  sampleImagePoint,
  seedColor,
  singleColor,
  type HarmonyRule,
  type PaletteEntry,
  type RasterImage,
} from "./palette.ts";
import {
  DEFAULT_CHROMA,
  DEFAULT_LIGHTNESS,
  contrastRows,
  generateRamp,
  nearestAccessibleStep,
  profilePositionForLightness,
  readableStep,
  type ChromaCurve,
  type LightnessCurve,
  type Ramp,
} from "./ramp.ts";
import { SAMPLE_IMAGES, createSampleImage, type SampleId } from "./sample.ts";
import {
  cssVariables,
  swatchesSvg,
  tailwindTheme,
  tokensJson,
  type RampExport,
} from "./exporters.ts";
import { ChromaCurveEditor, LightnessCurveEditor } from "./curves.tsx";

type SourceMode = "image" | "colour" | "harmony";
type PreviewMode = "light" | "dark";
type NamedRamp = Ramp & { name: string };

const SAMPLE_WIDTH = 512;
const SAMPLE_HEIGHT = 384;
const SOURCE_ASPECT = SAMPLE_WIDTH / SAMPLE_HEIGHT;

/** Where a 4:3 source box shows an image of any aspect, without cropping. */
function containRect(
  imageWidth: number,
  imageHeight: number,
): { x: number; y: number; w: number; h: number } {
  const imageAspect = imageWidth / Math.max(1, imageHeight);
  if (imageAspect > SOURCE_ASPECT) {
    const h = SOURCE_ASPECT / imageAspect;
    return { x: 0, y: (1 - h) / 2, w: 1, h };
  }
  const w = imageAspect / SOURCE_ASPECT;
  return { x: (1 - w) / 2, y: 0, w, h: 1 };
}

function mostChromatic(entries: PaletteEntry[]): number {
  let best = 0;
  let score = -1;
  entries.forEach((entry, i) => {
    const value = entry.oklch.c * 0.7 + entry.share * 0.3;
    if (value > score) {
      score = value;
      best = i;
    }
  });
  return best;
}

function defaultSelection(mode: SourceMode, entries: PaletteEntry[]): number {
  if (!entries.length) return 0;
  if (mode === "harmony") return Math.min(3, entries.length - 1);
  if (mode === "colour") return 0;
  return mostChromatic(entries);
}

type DemoTheme = {
  surface: string;
  card: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
  badgeBg: string;
  badgeInk: string;
  line: string;
  bars: string[];
  artFrom: string;
  artTo: string;
};

function demoTheme(
  ramp: NamedRamp,
  mode: PreviewMode,
  accentIndex: number,
): DemoTheme {
  const sorted = [...ramp.steps].sort((a, b) => a.oklch.l - b.oklch.l);
  const accent = ramp.steps[Math.min(accentIndex, ramp.steps.length - 1)];
  const onAccent = pickTextOn(accent.hex);
  const bars = [sorted[3], sorted[5], sorted[7], sorted[9]].map((s) => s.hex);
  const artFrom = sorted[6].hex;
  const artTo = sorted[3].hex;

  if (mode === "light") {
    const card = "#ffffff";
    const surface = sorted[10].hex;
    const ink = readableStep(ramp, surface, 14).step.hex;
    const muted = readableStep(ramp, surface, 5.4).step.hex;
    const badgeBg = sorted[9].hex;
    return {
      surface,
      card,
      ink,
      muted,
      accent: accent.hex,
      onAccent,
      badgeBg,
      badgeInk: pickTextOn(badgeBg),
      line: sorted[8].hex,
      bars,
      artFrom,
      artTo,
    };
  }
  const card = sorted[1].hex;
  const surface = sorted[0].hex;
  const ink = readableStep(ramp, card, 14).step.hex;
  const muted = readableStep(ramp, card, 5.4).step.hex;
  const badgeBg = sorted[2].hex;
  return {
    surface,
    card,
    ink,
    muted,
    accent: accent.hex,
    onAccent,
    badgeBg,
    badgeInk: pickTextOn(badgeBg),
    line: sorted[2].hex,
    bars: [sorted[4], sorted[6], sorted[8], sorted[10]].map((s) => s.hex),
    artFrom,
    artTo,
  };
}

function HexField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: string;
  onCommit: (hex: string) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value.toUpperCase());
  const [error, setError] = useState(false);
  const commit = () => {
    const normalized = normalizeHex(draft);
    if (!normalized) {
      setError(true);
      return;
    }
    setError(false);
    setDraft(normalized.toUpperCase());
    onCommit(normalized);
  };
  return (
    <div className="pf-hexfield">
      <label htmlFor={id} className="lk-label">
        {label}
      </label>
      <input
        id={id}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setError(false);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
        }}
        aria-invalid={error}
        aria-describedby={error ? `${id}-error` : undefined}
        spellCheck={false}
        autoComplete="off"
        inputMode="text"
      />
      {error ? (
        <span className="pf-hex-error" id={`${id}-error`}>
          Use 3 or 6 hex digits
        </span>
      ) : null}
    </div>
  );
}

export default function PaletteForge() {
  const initial = useMemo(() => {
    const raster = createSampleImage(SAMPLE_WIDTH, SAMPLE_HEIGHT, "bloom");
    return { raster, extraction: extractPalette(raster, 7) };
  }, []);

  const [image, setImage] = useState<RasterImage>(initial.raster);
  const [imageLabel, setImageLabel] = useState("Bloom sample");
  const [sampleId, setSampleId] = useState<SampleId>("bloom");
  const [extracted, setExtracted] = useState<PaletteEntry[]>(
    initial.extraction.colors,
  );
  const [mode, setMode] = useState<SourceMode>("image");
  const [baseHex, setBaseHex] = useState("#5834d7");
  const [rule, setRule] = useState<HarmonyRule>("analogous");
  const [swatchCount, setSwatchCount] = useState(7);
  const [selected, setSelected] = useState(0);
  const [accent, setAccent] = useState(7);
  const [lightness, setLightness] = useState<LightnessCurve>(DEFAULT_LIGHTNESS);
  const [chroma, setChroma] = useState<ChromaCurve>(DEFAULT_CHROMA);
  const [invert, setInvert] = useState(false);
  const [background, setBackground] = useState("#5834d7");
  const [previewMode, setPreviewMode] = useState<PreviewMode>("light");
  const [toast, say] = useToast();
  const seedRef = useRef(2);
  const sourceRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<number | null>(null);
  const view = useMemo(
    () => containRect(image.width, image.height),
    [image],
  );

  const palette = useMemo(() => {
    if (mode === "image") return extracted;
    if (mode === "colour") return singleColor(baseHex);
    return harmonyPalette(baseHex, rule, swatchCount);
  }, [mode, extracted, baseHex, rule, swatchCount]);

  const selectedIndex = Math.min(selected, Math.max(0, palette.length - 1));
  const selectedEntry = palette[selectedIndex];

  const ramps: NamedRamp[] = useMemo(
    () =>
      palette.map((entry) => ({
        ...generateRamp(entry.hex, {
          curve: lightness,
          chroma,
          invert,
        }),
        name: entry.name,
      })),
    [palette, lightness, chroma, invert],
  );

  const ramp = ramps[selectedIndex] ?? ramps[0];
  const stepIndex = Math.min(accent, ramp.steps.length - 1);
  const accentStep = ramp.steps[stepIndex];
  const accentStepIndex = ramp.steps.indexOf(accentStep);
  const matrix = useMemo(() => contrastRows(ramp, background), [ramp, background]);
  const accentCell = matrix[accentStepIndex];
  const suggestion = nearestAccessibleStep(ramp, background, accentStepIndex);
  const baseT = profilePositionForLightness(lightness, ramp.baseOklch.l);
  const apex = clamp(baseT + chroma.shift, 0.04, 0.96);
  const demo = demoTheme(ramp, previewMode, accentStepIndex);

  const exportEntries: RampExport[] = ramps.map((entry) => ({
    name: entry.name,
    ramp: entry,
  }));
  const cssText = cssVariables(exportEntries);
  const tailwindText = tailwindTheme(exportEntries);
  const jsonText = tokensJson(exportEntries);
  const svgText = swatchesSvg(exportEntries);

  const ruleLabel =
    HARMONY_RULES.find((entry) => entry.id === rule)?.label ?? "Analogous";

  // Paint the source raster into a canvas that matches its box at up to 2× DPR.
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = sourceRef.current;
    if (!canvas || !host) return;
    const offscreen = document.createElement("canvas");
    offscreen.width = image.width;
    offscreen.height = image.height;
    const offscreenCtx = offscreen.getContext("2d");
    if (!offscreenCtx) return;
    const pixels = new Uint8ClampedArray(image.data.length);
    pixels.set(image.data);
    offscreenCtx.putImageData(
      new ImageData(pixels, image.width, image.height),
      0,
      0,
    );
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        offscreen,
        view.x * canvas.width,
        view.y * canvas.height,
        view.w * canvas.width,
        view.h * canvas.height,
      );
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(host);
    return () => observer.disconnect();
  }, [image, view]);

  const resampleMarker = useCallback(
    (index: number, u: number, v: number) => {
      const point = sampleImagePoint(image, u, v, 2);
      setExtracted((previous) =>
        renamePalette(
          previous.map((entry, i) =>
            i === index
              ? {
                  ...entry,
                  hex: point.hex,
                  oklch: point.oklch,
                  x: point.x,
                  y: point.y,
                }
              : entry,
          ),
        ),
      );
    },
    [image],
  );

  const extract = useCallback(
    (raster: RasterImage, count: number) => {
      const result = extractPalette(raster, count);
      setImage(raster);
      setExtracted(result.colors);
      setSelected(defaultSelection("image", result.colors));
      setMode("image");
      say(`Extracted ${result.colors.length} colours in ${Math.round(result.ms)} ms`);
    },
    [say],
  );

  const chooseSample = (id: SampleId) => {
    const sample = SAMPLE_IMAGES.find((entry) => entry.id === id);
    const raster = createSampleImage(SAMPLE_WIDTH, SAMPLE_HEIGHT, id);
    setSampleId(id);
    setImageLabel(`${sample?.label ?? "Sample"} sample`);
    extract(raster, swatchCount);
  };

  const ingestFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        say("That file is not an image.");
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        say("Images must be under 25 MB.");
        return;
      }
      try {
        const loaded = await loadImageFile(file);
        try {
          const max = 480;
          const scale = Math.min(
            1,
            max / Math.max(loaded.naturalWidth, loaded.naturalHeight),
          );
          const width = Math.max(1, Math.round(loaded.naturalWidth * scale));
          const height = Math.max(1, Math.round(loaded.naturalHeight * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas 2D is unavailable in this browser.");
          ctx.drawImage(loaded, 0, 0, width, height);
          const pixels = ctx.getImageData(0, 0, width, height);
          setImageLabel(file.name.length > 28 ? `${file.name.slice(0, 27)}…` : file.name);
          extract(
            { width, height, data: new Uint8ClampedArray(pixels.data) },
            swatchCount,
          );
        } finally {
          if (loaded.src.startsWith("blob:")) URL.revokeObjectURL(loaded.src);
        }
      } catch (error) {
        say(error instanceof Error ? error.message : "That image could not be read.");
      }
    },
    [extract, say, swatchCount],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      const items = event.clipboardData?.items;
      if (!items) return;
      const match = Array.from(items).find(
        (item) => item.kind === "file" && item.type.startsWith("image/"),
      );
      const file = match?.getAsFile();
      if (!file) return;
      event.preventDefault();
      void ingestFile(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [ingestFile]);

  const changeCount = (next: number) => {
    setSwatchCount(next);
    if (mode === "image") {
      const result = extractPalette(image, next);
      setExtracted(result.colors);
      setSelected(defaultSelection("image", result.colors));
    } else {
      setSelected(0);
    }
  };

  const switchMode = (next: SourceMode) => {
    if (next === "image") {
      extract(image, swatchCount);
      return;
    }
    const seed = mode === "image" ? palette[selectedIndex]?.hex : baseHex;
    if (seed) setBaseHex(seed);
    const entries =
      next === "colour"
        ? singleColor(seed ?? baseHex)
        : harmonyPalette(seed ?? baseHex, rule, swatchCount);
    setMode(next);
    setSelected(defaultSelection(next, entries));
  };

  const generate = () => {
    const next = seedColor(seedRef.current);
    seedRef.current += 1;
    setBaseHex(next);
    setMode("harmony");
    setSelected(defaultSelection("harmony", harmonyPalette(next, rule, swatchCount)));
    say("New harmony seed");
  };

  const applyBase = (hex: string) => {
    setBaseHex(hex);
    if (mode === "image") {
      setMode("colour");
      setSelected(0);
    }
  };

  const markerKey = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const entry = palette[index];
    if (!entry) return;
    let dx = 0;
    let dy = 0;
    if (event.key === "ArrowLeft") dx = -step;
    else if (event.key === "ArrowRight") dx = step;
    else if (event.key === "ArrowUp") dy = -step;
    else if (event.key === "ArrowDown") dy = step;
    else return;
    event.preventDefault();
    resampleMarker(index, clamp(entry.x + dx, 0, 1), clamp(entry.y + dy, 0, 1));
  };

  const markerMove = (
    event: ReactPointerEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (dragRef.current !== index) return;
    const host = sourceRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const u = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    const v = clamp((event.clientY - rect.top) / rect.height, 0, 1);
    resampleMarker(
      index,
      clamp((u - view.x) / view.w, 0, 1),
      clamp((v - view.y) / view.h, 0, 1),
    );
  };

  const demoStyle = {
    "--pf-demo-surface": demo.surface,
    "--pf-demo-card": demo.card,
    "--pf-demo-ink": demo.ink,
    "--pf-demo-muted": demo.muted,
    "--pf-demo-line": demo.line,
    "--pf-demo-accent": demo.accent,
    "--pf-demo-on-accent": demo.onAccent,
    "--pf-demo-badge": demo.badgeBg,
    "--pf-demo-on-badge": demo.badgeInk,
  } as CSSProperties;

  const stage = (
    <div
      className="pf-stage"
      style={{ ["--pf-tint" as string]: selectedEntry?.hex ?? ramp.baseHex }}
    >
      <div className="pf-rail">
        <span className="pf-rail-source" title={imageLabel}>
          {mode === "image"
            ? `${imageLabel} · drag a point to re-sample`
            : mode === "colour"
              ? "Single colour · one hue, eleven steps"
              : "Harmony · hue rotations in OKLCH"}
        </span>
        <span className="pf-rail-stat" suppressHydrationWarning>
          {mode === "image"
            ? `OKLab k-means · ${palette.length} swatches`
            : mode === "colour"
              ? "Single hue · 11 steps"
              : `${ruleLabel} · ${palette.length} colours`}
        </span>
      </div>

      <div className="pf-top">
        {mode === "image" ? (
          <div className="pf-source" ref={sourceRef}>
            <canvas ref={canvasRef} role="img" aria-label={`Source image: ${imageLabel}`} />
            {palette.map((entry, index) => (
              <button
                key={`${entry.name}-${index}`}
                type="button"
                className="pf-marker"
                data-active={index === selectedIndex}
                style={{
                  left: `${clamp(view.x + entry.x * view.w, 0.08, 0.92) * 100}%`,
                  top: `${clamp(view.y + entry.y * view.h, 0.11, 0.89) * 100}%`,
                }}
                aria-label={`Colour ${index + 1}, ${entry.name} ${entry.hex}. Drag or use arrow keys to re-sample.`}
                aria-pressed={index === selectedIndex}
                onClick={() => setSelected(index)}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  dragRef.current = index;
                  setSelected(index);
                }}
                onPointerMove={(event) => markerMove(event, index)}
                onPointerUp={(event) => {
                  if (dragRef.current === index) {
                    dragRef.current = null;
                    event.currentTarget.releasePointerCapture(event.pointerId);
                  }
                }}
                onLostPointerCapture={() => {
                  if (dragRef.current === index) dragRef.current = null;
                }}
                onKeyDown={(event) => markerKey(event, index)}
              >
                <span
                  className="pf-marker-dot"
                  style={{
                    background: entry.hex,
                    color: pickTextOn(entry.hex),
                  }}
                >
                  {index + 1}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="pf-seed">
            <div
              className="pf-seed-main"
              style={{ background: baseHex, color: pickTextOn(baseHex) }}
            >
              <span className="pf-seed-kicker">
                {mode === "colour" ? "One colour" : "Harmony seed"}
              </span>
              <strong>{baseHex.toUpperCase()}</strong>
              <span className="pf-seed-lch">
                {formatLchParts(hexToOklch(baseHex))}
              </span>
            </div>
            <div className="pf-seed-side">
              <svg
                className="pf-wheel"
                viewBox="0 0 100 100"
                role="img"
                aria-label={`${ruleLabel} palette shown on a hue circle`}
              >
                <circle cx="50" cy="50" r="40" className="pf-wheel-ring" />
                {Array.from({ length: 24 }, (_, i) => {
                  const hue = i * 15;
                  const angle = (hue * Math.PI) / 180;
                  const inner = 31;
                  const outer = 35;
                  return (
                    <line
                      key={`tick-${hue}`}
                      x1={50 + Math.cos(angle) * inner}
                      y1={50 + Math.sin(angle) * inner}
                      x2={50 + Math.cos(angle) * outer}
                      y2={50 + Math.sin(angle) * outer}
                      stroke={oklchToHex({ l: 0.72, c: 0.13, h: hue })}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  );
                })}
                {palette.map((entry, index) => {
                  const angle = (entry.oklch.h * Math.PI) / 180;
                  return (
                    <circle
                      key={`${entry.name}-${index}`}
                      cx={50 + Math.cos(angle) * 40}
                      cy={50 + Math.sin(angle) * 40}
                      r={index === selectedIndex ? 5.4 : 3.4}
                      fill={entry.hex}
                      className="pf-wheel-dot"
                    />
                  );
                })}
                <circle cx="50" cy="50" r="4" fill={baseHex} />
              </svg>
              <p className="pf-seed-note">
                {mode === "colour"
                  ? "One hue, eleven steps per scale."
                  : `${ruleLabel} hues, rotated in OKLCH.`}
              </p>
              <p className="pf-seed-hint">Dots sit at their OKLCH hue angle.</p>
            </div>
          </div>
        )}

        <div
          className="pf-palette"
          data-single={ramps.length === 1}
          aria-label="Palette"
        >
          {ramps.map((entry, index) => (
            <button
              key={`${entry.name}-${index}`}
              type="button"
              className="pf-swatch"
              aria-pressed={index === selectedIndex}
              aria-label={`${entry.name}, base ${entry.baseHex.toUpperCase()}, select ramp`}
              onClick={() => setSelected(index)}
            >
              <span className="pf-swatch-strip" aria-hidden="true">
                {entry.steps.map((step) => (
                  <span key={step.step} style={{ background: step.hex }} />
                ))}
              </span>
              <span className="pf-swatch-meta">
                <strong>{entry.name}</strong>
                <code>{entry.baseHex.toUpperCase()}</code>
              </span>
            </button>
          ))}
          {palette.length === 1 ? (
            <div className="pf-palette-note">
              <div className="pf-palette-note-body">
                <span className="pf-palette-note-kicker">One seed</span>
                <strong>{ramp.name} · 11 steps</strong>
                <p>
                  Every step is gamut-mapped from the same hue. Add a harmony to
                  build a set from this seed.
                </p>
                <button
                  type="button"
                  className="pf-inline-link"
                  onClick={() => switchMode("harmony")}
                >
                  Build a harmony →
                </button>
              </div>
              <div
                className="pf-palette-sample"
                style={{ background: baseHex, color: pickTextOn(baseHex) }}
                aria-hidden="true"
              >
                <span>Aa</span>
                <small>
                  {contrastRatio(baseHex, pickTextOn(baseHex)).toFixed(1)}:1
                </small>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <section className="pf-ramp" aria-label={`${ramp.name} ramp`}>
        <div className="pf-ramp-head">
          <div className="pf-ramp-title">
            <span className="pf-ramp-name">{ramp.name}</span>
            <code className="pf-ramp-hex">{ramp.baseHex.toUpperCase()}</code>
            <code className="pf-ramp-oklch">
              {formatOklch(ramp.baseOklch)}
            </code>
          </div>
          <div className="pf-ramp-meta">
            <span>Base at {ramp.steps[ramp.baseIndex].step}</span>
            <span className="pf-ramp-dot" aria-hidden="true" />
            <span>11 steps</span>
          </div>
        </div>
        <div className="pf-ramp-track">
          <span
            className="pf-base-tick"
            style={{ left: `${((ramp.baseIndex + 0.5) / 11) * 100}%` }}
            aria-hidden="true"
          >
            base
          </span>
          <div className="pf-steps" role="group" aria-label="Ramp steps">
            {ramp.steps.map((step, index) => {
              const cell = matrix[index];
              const ratio = cell?.onBg.ratio ?? 1;
              return (
                <button
                  key={step.step}
                  type="button"
                  className="pf-step"
                  style={{ background: step.hex, color: pickTextOn(step.hex) }}
                  aria-pressed={index === accentStepIndex}
                  aria-label={`Step ${step.step}, ${step.hex.toUpperCase()}. ${ratio.toFixed(2)} to 1 on the chosen background.`}
                  onClick={() => setAccent(index)}
                >
                  <span className="pf-step-num">{step.step}</span>
                  <span className="pf-step-hex">{step.hex.slice(1)}</span>
                  <span
                    className="pf-step-gauge"
                    data-pass={cell?.onBg.levels.aa ?? false}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="pf-bottom">
        <section className="pf-preview" aria-label="Live preview">
          <div className="pf-block-head">
            <span>Live preview</span>
            <span>{previewMode === "light" ? "Light surface" : "Dark surface"}</span>
          </div>
          <div className="pf-demo" style={demoStyle} data-mode={previewMode}>
            <div className="pf-demo-top">
              <span className="pf-demo-brand">
                <i aria-hidden="true" />
                Lumen
              </span>
              <span className="pf-demo-links">Shop · Journal</span>
            </div>
            <div className="pf-demo-body">
              <div
                className="pf-demo-art"
                aria-hidden="true"
                style={{
                  background: `radial-gradient(120% 120% at 32% 22%, ${demo.artFrom}, ${demo.artTo})`,
                }}
              >
                <span className="pf-demo-art-disc" />
                <span className="pf-demo-art-arc" />
              </div>
              <div className="pf-demo-copy">
                <span className="pf-demo-badge">New</span>
                <span className="pf-demo-title">Halo lamp</span>
                <span className="pf-demo-sub">Warm light, stepped dimmer.</span>
                <span className="pf-demo-buy">
                  <span className="pf-demo-price">$148</span>
                  <span className="pf-demo-cta">Add to cart</span>
                </span>
              </div>
            </div>
            <div className="pf-demo-foot">
              <span className="pf-demo-chart" aria-hidden="true">
                {demo.bars.map((hex, i) => (
                  <i
                    key={`${hex}-${i}`}
                    style={{
                      background: hex,
                      height: `${34 + i * 19}%`,
                    }}
                  />
                ))}
              </span>
              <span className="pf-demo-tags">
                <span>{ramp.name}</span>
                <span className="pf-demo-tag-aa">AA text</span>
              </span>
            </div>
          </div>
        </section>

        <section className="pf-contrast" aria-label="Contrast check">
          <div className="pf-block-head">
            <span>Contrast</span>
            <span>AA 4.5 · AAA 7 · Lc 75</span>
          </div>
          <div
            className="pf-matrix-scroll"
            role="region"
            aria-label="Contrast matrix. Scroll horizontally for every step."
            tabIndex={0}
          >
            <table className="pf-matrix">
              <caption className="pf-sr">
                WCAG 2.2 ratios and APCA Lc for every step on white, black and the
                chosen background
              </caption>
              <thead>
                <tr>
                  <th scope="col">Step</th>
                  {ramp.steps.map((step, index) => (
                    <th
                      key={step.step}
                      scope="col"
                      data-active={index === accentStepIndex}
                    >
                      {step.step}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  { id: "white", label: "On white", cells: matrix.map((r) => r.onWhite) },
                  { id: "black", label: "On black", cells: matrix.map((r) => r.onBlack) },
                  {
                    id: "bg",
                    label: `On ${background.slice(1).toUpperCase()}`,
                    cells: matrix.map((r) => r.onBg),
                  },
                ].map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.label}</th>
                    {row.cells.map((cell, index) => (
                      <td
                        key={`${row.id}-${index}`}
                        data-level={
                          cell.levels.aaa
                            ? "aaa"
                            : cell.levels.aa
                              ? "aa"
                              : cell.levels.aaLarge
                                ? "large"
                                : "fail"
                        }
                        data-active={index === accentStepIndex}
                      >
                        <span className="pf-ratio">{cell.ratio.toFixed(2)}</span>
                        <span className="pf-lc">
                          {cell.lc > 0 ? "+" : ""}
                          {cell.lc.toFixed(0)}
                        </span>
                        <span className="pf-sr">
                          {`Step ${ramp.steps[index].step} on ${row.label}: ${cell.ratio.toFixed(2)} to 1, ${cell.levels.aaa ? "AAA" : cell.levels.aa ? "AA" : cell.levels.aaLarge ? "AA for large text only" : "fails AA"}, APCA ${cell.lc.toFixed(0)}`}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pf-scroll-hint" aria-hidden="true">
            Swipe for all eleven steps →
          </p>
          <div className="pf-check">
            <span className="pf-check-main">
              <strong>{accentStep.step}</strong> on {background.toUpperCase()}
            </span>
            <span className="pf-check-ratio">
              {accentCell.onBg.ratio.toFixed(2)}:1
            </span>
            <span
              className="pf-check-badge"
              data-level={
                accentCell.onBg.levels.aaa
                  ? "aaa"
                  : accentCell.onBg.levels.aa
                    ? "aa"
                    : "fail"
              }
            >
              {accentCell.onBg.levels.aaa
                ? "AAA"
                : accentCell.onBg.levels.aa
                  ? "AA"
                  : accentCell.onBg.levels.aaLarge
                    ? "AA large"
                    : "Fails"}
            </span>
            <span className="pf-check-lc">
              Lc {accentCell.onBg.lc > 0 ? "+" : ""}
              {accentCell.onBg.lc.toFixed(0)}
            </span>
            {!accentCell.onBg.levels.aa && suggestion && suggestion.index !== accentStepIndex ? (
              <button
                type="button"
                className="pf-suggest"
                onClick={() => setAccent(suggestion.index)}
              >
                Nearest AA → {suggestion.step} ({suggestion.ratio.toFixed(1)}:1)
              </button>
            ) : (
              <span className="pf-check-note">Chosen background is {background.toUpperCase()}</span>
            )}
          </div>
        </section>
      </div>
    </div>
  );

  const panel = (
    <>
      <Group title="Source" hint={mode === "image" ? "k-means" : "OKLCH"}>
        <Segmented<SourceMode>
          label="Input"
          value={mode}
          options={[
            { value: "image", label: "Image" },
            { value: "colour", label: "Colour" },
            { value: "harmony", label: "Harmony" },
          ]}
          onChange={switchMode}
        />
        {mode === "image" ? (
          <>
            <Select<SampleId>
              label="Sample image"
              value={sampleId}
              options={SAMPLE_IMAGES.map((sample) => ({
                value: sample.id,
                label: sample.label,
              }))}
              onChange={chooseSample}
            />
            <Dropzone
              compact
              accept="image/*"
              title="Drop an image"
              hint="or paste from the clipboard"
              onFiles={(files) => {
                const file = files[0];
                if (file) void ingestFile(file);
              }}
            />
            <Segmented
              label="Swatches"
              value={String(swatchCount)}
              options={["5", "6", "7", "8"]}
              onChange={(next) => changeCount(Number(next))}
            />
          </>
        ) : (
          <>
            <ColorField
              label="Base colour"
              value={baseHex}
              onChange={(hex) => setBaseHex(hex)}
            />
            <HexField
              key={baseHex}
              label="Hex"
              value={baseHex}
              onCommit={applyBase}
            />
            {mode === "harmony" ? (
              <Select<HarmonyRule>
                label="Harmony"
                value={rule}
                options={HARMONY_RULES.map((entry) => ({
                  value: entry.id,
                  label: entry.label,
                }))}
                onChange={setRule}
              />
            ) : null}
            {mode === "harmony" ? (
              <Button variant="ghost" onClick={generate}>
                Generate another seed
              </Button>
            ) : null}
            <p className="pf-note">
              {mode === "colour"
                ? "One seed becomes a monochrome palette; every swatch gets its own 11-step ramp."
                : "Hue rotations happen in OKLCH, so lightness stays even across the set."}
            </p>
          </>
        )}
      </Group>

      <Group title="Ramp" hint="OKLCH · gamut mapped">
        <div className="pf-curve-block">
          <div className="pf-curve-head">
            <span>Lightness</span>
            <code>
              {(lightness.light * 100).toFixed(0)} → {(lightness.dark * 100).toFixed(0)}
            </code>
          </div>
          <LightnessCurveEditor value={lightness} onChange={setLightness} />
          <p className="pf-curve-hint">Drag a point. Arrow keys fine-tune.</p>
        </div>
        <div className="pf-curve-block">
          <div className="pf-curve-head">
            <span>Chroma</span>
            <code>
              peak {(chroma.peak * 100).toFixed(0)}% · floor{" "}
              {(chroma.floor * 100).toFixed(0)}%
            </code>
          </div>
          <ChromaCurveEditor
            base={ramp.baseOklch}
            baseT={baseT}
            apex={apex}
            value={chroma}
            onChange={setChroma}
          />
          <p className="pf-curve-hint">
            Chroma is clipped by binary search at each step to stay inside sRGB.
          </p>
        </div>
        <Toggle
          label="Invert for dark UI"
          checked={invert}
          onChange={setInvert}
        />
      </Group>

      <Group title="Contrast" hint="WCAG 2.2 · APCA">
        <ColorField
          label="Background"
          value={background}
          onChange={(hex) => setBackground(hex)}
        />
        <HexField
          key={background}
          label="Background hex"
          value={background}
          onCommit={(hex) => setBackground(hex)}
        />
        <div className="pf-readout">
          <div className="pf-readout-main">
            <span>
              Step <strong>{accentStep.step}</strong> on{" "}
              {background.toUpperCase()}
            </span>
            <span className="pf-readout-ratio">
              {accentCell.onBg.ratio.toFixed(2)}:1
            </span>
          </div>
          <div className="pf-readout-meta">
            <span
              className="pf-check-badge"
              data-level={
                accentCell.onBg.levels.aaa
                  ? "aaa"
                  : accentCell.onBg.levels.aa
                    ? "aa"
                    : "fail"
              }
            >
              {accentCell.onBg.levels.aaa
                ? "AAA"
                : accentCell.onBg.levels.aa
                  ? "AA"
                  : accentCell.onBg.levels.aaLarge
                    ? "AA large"
                    : "Fails AA"}
            </span>
            <span>
              APCA {accentCell.onBg.lc > 0 ? "+" : ""}
              {accentCell.onBg.lc.toFixed(0)} Lc
            </span>
          </div>
          {suggestion && suggestion.index !== accentStepIndex ? (
            <Button variant="quiet" onClick={() => setAccent(suggestion.index)}>
              Nearest AA · step {suggestion.step} ({suggestion.ratio.toFixed(1)}:1)
            </Button>
          ) : (
            <p className="pf-note">
              White gives {accentCell.onWhite.ratio.toFixed(2)}:1, black gives{" "}
              {accentCell.onBlack.ratio.toFixed(2)}:1.
            </p>
          )}
        </div>
      </Group>

      <Group title="Preview" hint={previewMode === "light" ? "light" : "dark"}>
        <Segmented<PreviewMode>
          label="Surface"
          value={previewMode}
          options={[
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          onChange={setPreviewMode}
        />
        <p className="pf-note">
          Text and buttons in the preview are picked from the ramp and checked
          against their own surface.
        </p>
      </Group>

      <Group title="Export" hint="copy or download">
        <CodeTabs
          tabs={[
            { id: "css", label: "CSS", code: cssText },
            { id: "tailwind", label: "Tailwind", code: tailwindText },
            { id: "json", label: "Tokens", code: jsonText },
            { id: "svg", label: "SVG", code: svgText },
          ]}
        />
        <ExportBar>
          <Button
            onClick={() => downloadText(cssText, "palette-forge.css", "text/css")}
          >
            CSS file
          </Button>
          <Button
            variant="ghost"
            onClick={() =>
              downloadText(jsonText, "palette-forge.tokens.json", "application/json")
            }
          >
            Tokens
          </Button>
          <Button
            variant="quiet"
            onClick={async () => {
              if (await copyText(svgText)) say("SVG swatches copied");
              else say("Copy was blocked by the browser");
            }}
          >
            Copy SVG
          </Button>
        </ExportBar>
        <p className="pf-note">
          Exports cover all {ramps.length} ramps. Hex is the fallback, OKLCH the
          upgrade.
        </p>
      </Group>
    </>
  );

  return (
    <LabFrame
      slug="palette-forge"
      stageTone="light"
      stage={stage}
      panel={panel}
      toast={toast}
    />
  );
}
