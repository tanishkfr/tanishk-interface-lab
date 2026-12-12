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
  type MouseEvent as ReactMouseEvent,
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
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import "./palette-forge.css";
import {
  clamp,
  formatOklch,
  hexToOklch,
  normalizeHex,
  oklchToHex,
  pickTextOn,
} from "./color.ts";
import { GamutPlane } from "./plane.tsx";
import { ThemedPreview, demoTheme, type NamedRamp } from "./preview.tsx";
import {
  LEVEL_LABEL,
  LEVEL_SHORT,
  clippedCount,
  formatLc,
  formatRatio,
  hueOfHex,
  lchText,
  levelOf,
} from "./view.ts";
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
  type ChromaCurve,
  type LightnessCurve,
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
type PreviewView = "split" | "light" | "dark";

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
    // Favour vivid, mid-light colours: they make the most useful default ramp.
    const value = entry.oklch.c * (1.1 - Math.abs(entry.oklch.l - 0.68)) + entry.share * 0.08;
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
    const raster = createSampleImage(SAMPLE_WIDTH, SAMPLE_HEIGHT, "alpenglow");
    return { raster, extraction: extractPalette(raster, 7) };
  }, []);

  const [image, setImage] = useState<RasterImage>(initial.raster);
  const [imageLabel, setImageLabel] = useState("Alpenglow sample");
  const [sampleId, setSampleId] = useState<SampleId>("alpenglow");
  const [extracted, setExtracted] = useState<PaletteEntry[]>(
    initial.extraction.colors,
  );
  const [mode, setMode] = useState<SourceMode>("image");
  const [baseHex, setBaseHex] = useState("#5834d7");
  const [rule, setRule] = useState<HarmonyRule>("analogous");
  const [swatchCount, setSwatchCount] = useState(7);
  const [selected, setSelected] = useState(() =>
    defaultSelection("image", initial.extraction.colors),
  );
  const [accent, setAccent] = useState(5);
  const [lightness, setLightness] = useState<LightnessCurve>(DEFAULT_LIGHTNESS);
  const [chroma, setChroma] = useState<ChromaCurve>(DEFAULT_CHROMA);
  const [invert, setInvert] = useState(false);
  const [background, setBackground] = useState("#ffffff");
  const [inspectOpen, setInspectOpen] = useState(false);
  const [previewView, setPreviewView] = useState<PreviewView>("split");
  const reduced = useReducedMotion();
  const [toast, say] = useToast();
  const seedRef = useRef(2);
  const sourceRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<number | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const loupeRef = useRef<HTMLCanvasElement | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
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
    offscreenRef.current = offscreen;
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

  // Magnifier: redraw a 15-pixel window around the dragged point, unsmoothed so
  // the individual source pixels read as a crisp grid.
  const dragEntry = dragging !== null ? palette[dragging] : undefined;
  useEffect(() => {
    const canvas = loupeRef.current;
    const source = offscreenRef.current;
    if (!canvas || !source || !dragEntry) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const span = 15;
    const px = dragEntry.x * image.width;
    const py = dragEntry.y * image.height;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#08080b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      source,
      px - span / 2,
      py - span / 2,
      span,
      span,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }, [dragEntry, image]);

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

  const sourceLabel =
    mode === "image"
      ? imageLabel
      : mode === "colour"
        ? "Single colour"
        : `Harmony · ${ruleLabel}`;
  const statLabel =
    mode === "image"
      ? `OKLab k-means · ${palette.length} swatches`
      : mode === "colour"
        ? "One hue · 11 steps"
        : `${palette.length} hues · 11 steps each`;
  const bgLevel = levelOf(accentCell.onBg.levels);
  const clipped = clippedCount(ramp.steps);
  const planeHue = hueOfHex(ramp.baseHex, ramp.baseOklch.h);

  const pickFromRow = (
    event: ReactMouseEvent<HTMLButtonElement>,
    index: number,
  ) => {
    setSelected(index);
    if (event.detail === 0) return;
    const cells = event.currentTarget.querySelector(".pf-row-cells");
    if (!cells) return;
    const rect = cells.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right) return;
    const step = Math.floor(((event.clientX - rect.left) / rect.width) * 11);
    setAccent(clamp(step, 0, 10));
  };

  const copyHex = async (hex: string) => {
    if (await copyText(hex.toUpperCase())) say(`Copied ${hex.toUpperCase()}`);
    else say("Copy was blocked by the browser");
  };

  const selX = selectedEntry
    ? clamp(view.x + selectedEntry.x * view.w, 0.03, 0.97)
    : 0.5;
  const selY = selectedEntry
    ? clamp(view.y + selectedEntry.y * view.h, 0.04, 0.96)
    : 0.5;
  const loupeSide = selY > 0.5 ? "above" : "below";
  const chipSide =
    dragging !== null
      ? loupeSide === "above"
        ? "below"
        : "above"
      : selY > 0.22
        ? "above"
        : "below";
  const chipAlign = selX < 0.3 ? "start" : selX > 0.7 ? "end" : "center";

  const stage = (
    <div
      className="pf-stage"
      data-reduced={reduced}
      style={{ ["--pf-tint" as string]: selectedEntry?.hex ?? ramp.baseHex }}
    >
      <header className="pf-bar">
        <div className="pf-bar-id">
          <span className="pf-bar-mark" aria-hidden="true" />
          <span className="pf-bar-title" title={sourceLabel}>
            {sourceLabel}
          </span>
        </div>
        <div className="pf-bar-end">
          <span className="pf-bar-stat" suppressHydrationWarning>
            {statLabel}
          </span>
          <button type="button" className="pf-regen" onClick={generate}>
            <svg viewBox="0 0 16 16" aria-hidden="true" width="14" height="14">
              <path
                d="M13.2 8A5.2 5.2 0 1 1 11.6 4.3M13.4 2.2v3.2H10.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Generate
          </button>
        </div>
      </header>

      <section className="pf-hero" aria-label={`${ramp.name} ramp`}>
        <div className="pf-hero-head">
          <div className="pf-hero-id">
            <h2 className="pf-hero-name" key={ramp.name}>
              {ramp.name}
            </h2>
            <button
              type="button"
              className="pf-hexchip"
              onClick={() => void copyHex(ramp.baseHex)}
              aria-label={`Copy base colour ${ramp.baseHex.toUpperCase()}`}
            >
              <i style={{ background: ramp.baseHex }} aria-hidden="true" />
              {ramp.baseHex.toUpperCase()}
            </button>
            <code className="pf-hero-oklch">{formatOklch(ramp.baseOklch)}</code>
          </div>
          <div className="pf-chips" role="group" aria-label="Palette colours">
            {palette.map((entry, index) => (
              <button
                key={`chip-${entry.name}-${index}`}
                type="button"
                className="pf-chip"
                aria-pressed={index === selectedIndex}
                aria-label={`Colour ${index + 1}, ${entry.name} ${entry.hex.toUpperCase()}`}
                title={entry.name}
                onClick={() => setSelected(index)}
                style={{ background: entry.hex, color: pickTextOn(entry.hex) }}
              >
                {index + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="pf-cols" role="group" aria-label="Ramp steps">
          {ramp.steps.map((step, index) => {
            const cell = matrix[index];
            const level = levelOf(cell.onBg.levels);
            const lch = lchText(step.oklch);
            return (
              <button
                key={step.step}
                type="button"
                className="pf-col"
                style={
                  {
                    background: step.hex,
                    color: pickTextOn(step.hex),
                    "--i": index,
                    "--col": step.hex,
                    "--ink": pickTextOn(step.hex),
                  } as CSSProperties
                }
                data-active={index === accentStepIndex}
                data-base={index === ramp.baseIndex}
                aria-pressed={index === accentStepIndex}
                aria-label={`Step ${step.step}, ${step.hex.toUpperCase()}, lightness ${lch.l}, chroma ${lch.c}, hue ${lch.h}. ${cell.onBg.ratio.toFixed(2)} to 1 on ${background.toUpperCase()}, ${LEVEL_LABEL[level]}.`}
                onClick={() => setAccent(index)}
              >
                <span className="pf-col-top">
                  <span className="pf-col-num">{step.step}</span>
                  {index === ramp.baseIndex ? (
                    <span className="pf-col-base" title="Base colour sits here">
                      <svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true">
                        <path d="M5 .6 9.4 5 5 9.4.6 5Z" fill="currentColor" />
                      </svg>
                      <span className="pf-sr">Base colour</span>
                    </span>
                  ) : null}
                </span>
                <span className="pf-col-aa" aria-hidden="true">
                  Aa
                </span>
                <span className="pf-col-data">
                  <span className="pf-col-hex">{step.hex.slice(1)}</span>
                  <span className="pf-col-lch">
                    <span>
                      <em>L</em> {lch.l}
                    </span>
                    <span>
                      <em>C</em> {lch.c}
                      {step.clipped ? "*" : ""}
                    </span>
                    <span>
                      <em>H</em> {lch.h}
                    </span>
                  </span>
                  <span className="pf-col-ratio">
                    <b>{formatRatio(cell.onBg.ratio)}</b>
                    <span className="pf-pill" data-level={level}>
                      {LEVEL_SHORT[level]}
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="pf-hero-foot">
          <span className="pf-hero-read">
            <strong>Step {accentStep.step}</strong>
            <code>{accentStep.hex.toUpperCase()}</code>
            <span>
              {accentCell.onBg.ratio.toFixed(2)}:1 · {LEVEL_LABEL[bgLevel]} · Lc{" "}
              {formatLc(accentCell.onBg.lc)}
            </span>
            <span className="pf-hero-base">
              <svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true">
                <path d="M5 .6 9.4 5 5 9.4.6 5Z" fill="currentColor" />
              </svg>{" "}
              Base at {ramp.steps[ramp.baseIndex].step}
            </span>
          </span>
          <span className="pf-hero-key">
            <span className="pf-hero-bg">
            <span>Contrast on</span>
            <i style={{ background: background }} aria-hidden="true" />
            <code>{background.toUpperCase()}</code>
            </span>
            <span>
              {clipped > 0
                ? `* chroma reduced to fit sRGB on ${clipped} ${clipped === 1 ? "step" : "steps"}`
                : "Every step sits inside sRGB"}
            </span>
          </span>
        </div>
      </section>

      <div className="pf-poster" data-view={previewView}>
        <section
          className="pf-card pf-source-card"
          aria-label={mode === "image" ? "Source image" : "Seed colour"}
        >
          <div className="pf-card-head">
            <span>{mode === "image" ? "Source" : "Seed"}</span>
            <span title={mode === "image" ? imageLabel : undefined}>
              {mode === "image"
                ? imageLabel
                : mode === "colour"
                  ? "One hue"
                  : `${ruleLabel}`}
            </span>
          </div>
          {mode === "image" ? (
            <>
              <div
                className="pf-source"
                ref={sourceRef}
                data-dragging={dragging !== null}
              >
                <canvas
                  ref={canvasRef}
                  role="img"
                  aria-label={`Source image: ${imageLabel}`}
                />
                <span className="pf-source-glaze" aria-hidden="true" />
                {palette.map((entry, index) => (
                  <button
                    key={`${entry.name}-${index}`}
                    type="button"
                    className="pf-marker"
                    data-active={index === selectedIndex}
                    data-dragging={index === dragging}
                    style={{
                      left: `${clamp(view.x + entry.x * view.w, 0.03, 0.97) * 100}%`,
                      top: `${clamp(view.y + entry.y * view.h, 0.04, 0.96) * 100}%`,
                    }}
                    aria-label={`Colour ${index + 1}, ${entry.name} ${entry.hex}. Drag or use arrow keys to re-sample.`}
                    aria-pressed={index === selectedIndex}
                    onClick={() => setSelected(index)}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      event.currentTarget.setPointerCapture(event.pointerId);
                      dragRef.current = index;
                      setDragging(index);
                      setSelected(index);
                    }}
                    onPointerMove={(event) => markerMove(event, index)}
                    onPointerUp={(event) => {
                      if (dragRef.current === index) {
                        dragRef.current = null;
                        setDragging(null);
                        event.currentTarget.releasePointerCapture(event.pointerId);
                      }
                    }}
                    onLostPointerCapture={() => {
                      if (dragRef.current === index) {
                        dragRef.current = null;
                        setDragging(null);
                      }
                    }}
                    onKeyDown={(event) => markerKey(event, index)}
                  >
                    <span
                      className="pf-ring"
                      style={{ ["--pf-sample" as string]: entry.hex }}
                    >
                      <i />
                    </span>
                    <span className="pf-marker-n" aria-hidden="true">
                      {index + 1}
                    </span>
                  </button>
                ))}
                {selectedEntry ? (
                  <div
                    className="pf-readout-chip"
                    data-side={chipSide}
                    data-align={chipAlign}
                    style={{ left: `${selX * 100}%`, top: `${selY * 100}%` }}
                    aria-hidden="true"
                  >
                    <i style={{ background: selectedEntry.hex }} />
                    <b>{selectedEntry.hex.toUpperCase()}</b>
                    <span>
                      L {(selectedEntry.oklch.l * 100).toFixed(0)} · C{" "}
                      {selectedEntry.oklch.c.toFixed(2)} · H{" "}
                      {selectedEntry.oklch.h.toFixed(0)}
                    </span>
                  </div>
                ) : null}
                {dragging !== null && selectedEntry ? (
                  <div
                    className="pf-loupe"
                    data-side={loupeSide}
                    style={
                      {
                        "--lx": `${selX * 100}%`,
                        top: `${selY * 100}%`,
                      } as CSSProperties
                    }
                    aria-hidden="true"
                  >
                    <span className="pf-loupe-lens">
                      <canvas ref={loupeRef} width={176} height={176} />
                      <span className="pf-loupe-cross" />
                    </span>
                    <span className="pf-loupe-tag">
                      <i style={{ background: selectedEntry.hex }} />
                      <b>{selectedEntry.hex.toUpperCase()}</b>
                    </span>
                  </div>
                ) : null}
              </div>
              <p className="pf-source-hint">
                <span className="pf-source-key" aria-hidden="true" />
                Drag a ring to re-sample. Arrow keys nudge it.
              </p>
            </>
          ) : (
            <div className="pf-seed">
              <div
                className="pf-seed-main"
                style={{ background: baseHex, color: pickTextOn(baseHex) }}
              >
                <strong>{baseHex.toUpperCase()}</strong>
                <span className="pf-seed-lch">
                  L {(hexToOklch(baseHex).l * 100).toFixed(1)} · C{" "}
                  {hexToOklch(baseHex).c.toFixed(3)} · H{" "}
                  {hexToOklch(baseHex).h.toFixed(0)}
                </span>
              </div>
              <div className="pf-seed-wheelrow">
                <svg
                  className="pf-wheel"
                  viewBox="0 0 100 100"
                  role="img"
                  aria-label={`${ruleLabel} palette shown on a hue circle`}
                >
                  <circle cx="50" cy="50" r="40" className="pf-wheel-ring" />
                  {Array.from({ length: 36 }, (_, i) => {
                    const hue = i * 10;
                    const angle = (hue * Math.PI) / 180;
                    return (
                      <line
                        key={`tick-${hue}`}
                        x1={50 + Math.cos(angle) * 30}
                        y1={50 + Math.sin(angle) * 30}
                        x2={50 + Math.cos(angle) * 35}
                        y2={50 + Math.sin(angle) * 35}
                        stroke={oklchToHex({ l: 0.74, c: 0.13, h: hue })}
                        strokeWidth={2.2}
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
                        r={index === selectedIndex ? 5.6 : 3.6}
                        fill={entry.hex}
                        className="pf-wheel-dot"
                      />
                    );
                  })}
                  <circle cx="50" cy="50" r="4" fill={baseHex} />
                </svg>
                <p className="pf-seed-note">
                  Dots sit at their OKLCH hue angle.{" "}
                  {mode === "colour"
                    ? "One hue, eleven steps."
                    : "Lightness stays even across the set."}
                </p>
              </div>
            </div>
          )}
        </section>

        {previewView !== "dark" ? (
          <figure className="pf-pvwrap" data-solo={previewView !== "split"}>
            <figcaption>
              <span>Light</span>
              <span>Surface {demoTheme(ramp, "light", accentStepIndex).surface.toUpperCase()}</span>
            </figcaption>
            <ThemedPreview ramp={ramp} mode="light" accentIndex={accentStepIndex} />
          </figure>
        ) : null}
        {previewView !== "light" ? (
          <figure className="pf-pvwrap" data-solo={previewView !== "split"}>
            <figcaption>
              <span>Dark</span>
              <span>Surface {demoTheme(ramp, "dark", accentStepIndex).surface.toUpperCase()}</span>
            </figcaption>
            <ThemedPreview ramp={ramp} mode="dark" accentIndex={accentStepIndex} />
          </figure>
        ) : null}
      </div>

      <section className="pf-inspect" data-open={inspectOpen}>
        <button
          type="button"
          className="pf-inspect-toggle"
          aria-expanded={inspectOpen}
          aria-controls="pf-inspect-body"
          onClick={() => setInspectOpen((open) => !open)}
        >
          <span className="pf-inspect-title">Inspect</span>
          <span className="pf-inspect-sum">
            All scales · gamut plane · contrast matrix
          </span>
          <span className="pf-inspect-state">{inspectOpen ? "Hide" : "Show"}</span>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className="pf-inspect-chev">
            <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="pf-inspect-body" id="pf-inspect-body" inert={!inspectOpen}>
          <div className="pf-inspect-inner">
            <div className="pf-mid">
        <section className="pf-card pf-scales" aria-label="All scales">
          <div className="pf-card-head">
            <span>All scales</span>
            <span>
              {ramps.length} × 11
            </span>
          </div>
          <div className="pf-scales-list">
            {ramps.map((entry, index) => (
              <button
                key={`${entry.name}-${index}`}
                type="button"
                className="pf-row"
                style={{ "--r": index } as CSSProperties}
                aria-pressed={index === selectedIndex}
                aria-label={`${entry.name}, base ${entry.baseHex.toUpperCase()}. Select ramp.`}
                onClick={(event) => pickFromRow(event, index)}
              >
                <span className="pf-row-name">{entry.name}</span>
                <span className="pf-row-cells" aria-hidden="true">
                  {entry.steps.map((step, j) => (
                    <i
                      key={step.step}
                      style={{ background: step.hex, "--j": j } as CSSProperties}
                      data-active={index === selectedIndex && j === accentStepIndex}
                      data-base={j === entry.baseIndex}
                    />
                  ))}
                </span>
              </button>
            ))}
          </div>
          {ramps.length === 1 ? (
            <div className="pf-empty">
              <p>One seed, one scale. Add a harmony to compare hues side by side.</p>
              <button
                type="button"
                className="pf-inline-link"
                onClick={() => switchMode("harmony")}
              >
                Build a harmony →
              </button>
            </div>
          ) : null}
        </section>

        <section className="pf-card pf-planecard" aria-label="Lightness and chroma plane">
          <div className="pf-card-head">
            <span>Gamut at hue {Math.round(planeHue)}°</span>
            <span>L × C</span>
          </div>
          <GamutPlane
            hue={planeHue}
            steps={ramp.steps}
            baseIndex={ramp.baseIndex}
            activeIndex={accentStepIndex}
            onPick={setAccent}
            reduced={reduced}
          />
        </section>
            </div>
            <section className="pf-card pf-contrast" aria-label="Contrast check">
              <div className="pf-card-head">
                <span>Contrast matrix</span>
                <span>WCAG 2.2 ratio · APCA Lc · AA 4.5 · AAA 7</span>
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
                          <i style={{ background: step.hex }} aria-hidden="true" />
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
                        {row.cells.map((cell, index) => {
                          const level = levelOf(cell.levels);
                          return (
                            <td
                              key={`${row.id}-${index}`}
                              data-level={level}
                              data-active={index === accentStepIndex}
                            >
                              <span className="pf-ratio">{formatRatio(cell.ratio)}</span>
                              <span className="pf-lc">{formatLc(cell.lc)}</span>
                              <span className="pf-sr">
                                {`Step ${ramp.steps[index].step} on ${row.label}: ${cell.ratio.toFixed(2)} to 1, ${level === "large" ? "AA for large text only" : level === "fail" ? "fails AA" : LEVEL_LABEL[level]}, APCA ${cell.lc.toFixed(0)}`}
                              </span>
                            </td>
                          );
                        })}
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
                <span className="pf-check-ratio">{accentCell.onBg.ratio.toFixed(2)}:1</span>
                <span className="pf-pill" data-level={bgLevel}>
                  {LEVEL_LABEL[bgLevel]}
                </span>
                <span className="pf-check-lc">Lc {formatLc(accentCell.onBg.lc)}</span>
                {!accentCell.onBg.levels.aa &&
                suggestion &&
                suggestion.index !== accentStepIndex ? (
                  <button
                    type="button"
                    className="pf-suggest"
                    onClick={() => setAccent(suggestion.index)}
                  >
                    Nearest AA → {suggestion.step} ({suggestion.ratio.toFixed(1)}:1)
                  </button>
                ) : (
                  <span className="pf-check-note">
                    Chosen background is {background.toUpperCase()}
                  </span>
                )}
              </div>
            </section>
          </div>
        </div>
      </section>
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

      <Group title="Preview" hint={previewView === "split" ? "light + dark" : previewView}>
        <Segmented<PreviewView>
          label="Surface"
          value={previewView}
          options={[
            { value: "split", label: "Both" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          onChange={setPreviewView}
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
