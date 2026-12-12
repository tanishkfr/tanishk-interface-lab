"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  LabFrame,
  downloadText,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import { buildExports, type ExportConfig, type ExportFont } from "./exporters";
import {
  BUILTIN_FONTS,
  DEFAULT_SCALE,
  DEFAULT_SPECIMEN_TEXT,
  resolveAxes,
  type SpecimenCase,
} from "./model";
import {
  buildScale,
  normalizeScale,
  type ScaleConfig,
} from "./scale";
import {
  loadBuiltinFont,
  loadUserFont,
  unloadFont,
  type LoadedFont,
} from "./font-loader";
import { TypeStage } from "./stage";
import { TypePanel } from "./panel";
import "./type-lab.css";

function messageOf(error: unknown): string {
  if (error instanceof DOMException && error.name === "AbortError") return "";
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong while loading the font.";
}

function fallbackFont(): ExportFont {
  const entry = BUILTIN_FONTS[0];
  return {
    name: entry.name,
    family: entry.family,
    sourceUrl: entry.sourceUrl,
    sources: entry.faces,
    format: entry.format,
    variable: entry.variable,
    mono: entry.mono,
    axes: entry.fallbackAxes,
    weights: entry.weights,
    weight: 560,
    weightClass: 800,
    isUser: false,
  };
}

export default function TypeLab() {
  const reduced = useReducedMotion();
  const [toast, say] = useToast();

  const [fontId, setFontId] = useState("bricolage");
  const [font, setFont] = useState<LoadedFont | null>(null);
  const [userFonts, setUserFonts] = useState<LoadedFont[]>([]);
  const [loading, setLoading] = useState(true);
  const [fontError, setFontError] = useState<string | null>(null);
  const [status, setStatus] = useState("Loading Bricolage Grotesque");

  const [axes, setAxes] = useState<Record<string, number>>({
    wght: 560,
    wdth: 92,
    opsz: 64,
  });
  const [weight, setWeight] = useState(560);
  const [text, setText] = useState(DEFAULT_SPECIMEN_TEXT);
  const [tracking, setTracking] = useState(-0.02);
  const [leading, setLeading] = useState(0.95);
  const [textCase, setTextCase] = useState<SpecimenCase>("none");
  const [features, setFeatures] = useState<string[]>(["kern"]);
  const [grid, setGrid] = useState(true);
  const [sweepOn, setSweepOn] = useState(true);
  const [scaleConfig, setScaleConfig] = useState<ScaleConfig>(DEFAULT_SCALE);
  const [viewport, setViewport] = useState(1440);

  const fontCache = useRef<Map<string, LoadedFont>>(new Map());
  const requestToken = useRef(0);
  const userFontSeq = useRef(0);

  const builtScale = useMemo(() => buildScale(scaleConfig), [scaleConfig]);
  const sweep = sweepOn && !reduced;

  const applyLoaded = useCallback((loaded: LoadedFont) => {
    const values = resolveAxes(loaded.axes, loaded.preferredAxes);
    setFont(loaded);
    setFontId(loaded.id);
    setAxes(values);
    const weightAxis = loaded.axes.find((axis) => axis.tag === "wght");
    setWeight(
      weightAxis
        ? Math.round(values.wght ?? weightAxis.default)
        : loaded.weightClass ?? 400,
    );
    setFeatures((previous) => {
      if (!loaded.featuresKnown) return [];
      const stillSupported = previous.filter((tag) =>
        loaded.features.includes(tag),
      );
      if (stillSupported.length === 0 && loaded.features.includes("kern")) {
        return ["kern"];
      }
      return stillSupported;
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    loadBuiltinFont(BUILTIN_FONTS[0], controller.signal)
      .then((loaded) => {
        if (!alive) {
          unloadFont(loaded);
          return;
        }
        fontCache.current.set(loaded.id, loaded);
        applyLoaded(loaded);
        setLoading(false);
        setStatus(
          `${loaded.name} loaded · ${loaded.axes.length} axes · ${loaded.features.length} features`,
        );
      })
      .catch((error: unknown) => {
        if (!alive) return;
        const message = messageOf(error);
        if (!message) return;
        setLoading(false);
        setFontError(message);
        setStatus("The bundled font could not be loaded");
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [applyLoaded]);

  useEffect(() => {
    const cache = fontCache.current;
    return () => {
      requestToken.current += 1;
      for (const loaded of cache.values()) unloadFont(loaded);
      cache.clear();
    };
  }, []);

  useEffect(() => {
    const sync = () => setViewport(window.innerWidth);
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  const selectFont = useCallback(
    async (id: string) => {
      if (id === fontId && font) return;
      const cached = fontCache.current.get(id);
      if (cached) {
        applyLoaded(cached);
        setFontError(null);
        setLoading(false);
        setStatus(`${cached.name} selected`);
        return;
      }
      const entry = BUILTIN_FONTS.find((candidate) => candidate.id === id);
      if (!entry) return;
      const token = requestToken.current + 1;
      requestToken.current = token;
      setLoading(true);
      setFontError(null);
      try {
        const loaded = await loadBuiltinFont(entry);
        if (token !== requestToken.current) {
          unloadFont(loaded);
          return;
        }
        fontCache.current.set(loaded.id, loaded);
        applyLoaded(loaded);
        setStatus(`${loaded.name} loaded`);
      } catch (error) {
        if (token === requestToken.current) {
          const message = messageOf(error);
          if (message) {
            setFontError(message);
            setStatus("The font could not be loaded");
          }
        }
      } finally {
        if (token === requestToken.current) setLoading(false);
      }
    },
    [applyLoaded, font, fontId],
  );

  const handleFiles = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;
      const token = requestToken.current + 1;
      requestToken.current = token;
      setLoading(true);
      setFontError(null);
      setStatus(`Reading ${file.name}`);
      try {
        const sequence = userFontSeq.current + 1;
        userFontSeq.current = sequence;
        const loaded = await loadUserFont(
          file,
          `user-${sequence}`,
          `Type Lab Upload ${sequence}`,
        );
        if (token !== requestToken.current) {
          unloadFont(loaded);
          return;
        }
        fontCache.current.set(loaded.id, loaded);
        setUserFonts((previous) => [...previous, loaded]);
        applyLoaded(loaded);
        setStatus(`${loaded.name} loaded from ${file.name}`);
        say("Font loaded");
      } catch (error) {
        if (token === requestToken.current) {
          const message = messageOf(error);
          if (message) {
            setFontError(message);
            setStatus("That font could not be loaded");
          }
        }
      } finally {
        if (token === requestToken.current) setLoading(false);
      }
    },
    [applyLoaded, say],
  );

  const fontOptions = useMemo(
    () => [
      ...BUILTIN_FONTS.map((entry) => ({
        id: entry.id,
        name: entry.name,
      })),
      ...userFonts.map((entry) => ({
        id: entry.id,
        name: `${entry.name} (uploaded)`,
      })),
    ],
    [userFonts],
  );

  const exportFont = useMemo<ExportFont>(() => {
    if (!font) return fallbackFont();
    return {
      name: font.name,
      family: font.isUser ? font.name : font.family,
      sourceUrl: font.sourceUrl,
      sources: font.sources,
      format: font.format,
      variable: font.variable,
      mono: font.mono,
      axes: font.axes,
      weights: font.weights,
      weight,
      weightClass: font.weightClass,
      isUser: font.isUser,
    };
  }, [font, weight]);

  const exports = useMemo(() => {
    const config: ExportConfig = {
      font: exportFont,
      axes,
      features,
      tracking,
      leading,
      textCase,
      scale: scaleConfig,
    };
    return buildExports(config);
  }, [axes, exportFont, features, leading, scaleConfig, textCase, tracking]);

  const onScale = useCallback((patch: Partial<ScaleConfig>) => {
    setScaleConfig((previous) => normalizeScale({ ...previous, ...patch }));
  }, []);

  const onAxis = useCallback((tag: string, value: number) => {
    setSweepOn(false);
    setAxes((previous) => ({ ...previous, [tag]: value }));
  }, []);

  const onFeature = useCallback((tag: string) => {
    setFeatures((previous) =>
      previous.includes(tag)
        ? previous.filter((entry) => entry !== tag)
        : [...previous, tag],
    );
  }, []);

  const downloadCss = useCallback(() => {
    downloadText(exports.css, "type-lab.css", "text/css");
    say("CSS downloaded");
  }, [exports.css, say]);

  const downloadTailwind = useCallback(() => {
    downloadText(exports.tailwind, "type-lab.tailwind.css", "text/css");
    say("Tailwind theme downloaded");
  }, [exports.tailwind, say]);

  const downloadTokens = useCallback(() => {
    downloadText(
      exports.tokens,
      "type-lab.tokens.json",
      "application/json",
    );
    say("Tokens downloaded");
  }, [exports.tokens, say]);

  return (
    <LabFrame
      slug="type-lab"
      stageTone="light"
      stage={
        <TypeStage
          font={font}
          axes={axes}
          weight={weight}
          text={text}
          tracking={tracking}
          leading={leading}
          textCase={textCase}
          features={features}
          grid={grid}
          scale={builtScale}
          sweep={sweep}
          reducedMotion={reduced}
          loading={loading}
          error={font ? null : fontError}
          viewport={viewport}
          onText={setText}
          onToggleSweep={() => setSweepOn((value) => !value)}
        />
      }
      panel={
        <TypePanel
          fontOptions={fontOptions}
          fontId={fontId}
          font={font}
          loading={loading}
          error={fontError}
          axes={axes}
          weight={weight}
          sweep={sweep}
          reducedMotion={reduced}
          text={text}
          tracking={tracking}
          leading={leading}
          textCase={textCase}
          features={features}
          grid={grid}
          scaleConfig={scaleConfig}
          builtScale={builtScale}
          exports={exports}
          status={status}
          onFont={selectFont}
          onFiles={handleFiles}
          onAxis={onAxis}
          onWeight={(value) => {
            setWeight(value);
            setSweepOn(false);
          }}
          onSweep={setSweepOn}
          onText={setText}
          onTracking={setTracking}
          onLeading={setLeading}
          onCase={setTextCase}
          onFeature={onFeature}
          onGrid={setGrid}
          onScale={onScale}
          onDownloadCss={downloadCss}
          onDownloadTailwind={downloadTailwind}
          onDownloadTokens={downloadTokens}
        />
      }
      toast={toast}
    />
  );
}
