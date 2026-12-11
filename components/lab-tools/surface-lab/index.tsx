"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LabFrame,
  downloadText,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import {
  createDefaultSpec,
  lerpSpec,
  mergePreset,
  normalizeSpec,
  presetById,
  specForKind,
  type ElementKind,
  type BackdropKind,
  type SurfaceSpec,
} from "./model";
import { smoothShadow } from "./smooth-shadow";
import { surfaceCss, squircleSvg, tailwindCss } from "./serialize";
import { SurfaceStage } from "./stage";
import { SurfacePanel, type PanelSection } from "./panel";
import "./surface-lab.css";

const MORPH_MS = 520;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4.2);

export default function SurfaceLab() {
  const [spec, setSpec] = useState<SurfaceSpec>(createDefaultSpec);
  const [presetId, setPresetId] = useState<string | null>("floating");
  const [section, setSection] = useState<PanelSection>("shadows");
  const [status, setStatus] = useState("");
  const [toast, say] = useToast();
  const reduced = useReducedMotion();

  const specRef = useRef(spec);
  const morph = useRef<number | null>(null);

  useEffect(() => {
    specRef.current = spec;
  }, [spec]);

  const stopMorph = useCallback(() => {
    if (morph.current !== null) {
      cancelAnimationFrame(morph.current);
      morph.current = null;
    }
  }, []);

  useEffect(() => stopMorph, [stopMorph]);

  const morphTo = useCallback(
    (target: SurfaceSpec) => {
      stopMorph();
      if (reduced) {
        setSpec(target);
        return;
      }
      const from = specRef.current;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / MORPH_MS);
        if (t >= 1) {
          setSpec(target);
          morph.current = null;
          return;
        }
        setSpec(lerpSpec(from, target, easeOut(t)));
        morph.current = requestAnimationFrame(step);
      };
      morph.current = requestAnimationFrame(step);
    },
    [reduced, stopMorph],
  );

  const patch = useCallback(
    (next: Partial<SurfaceSpec>) => {
      stopMorph();
      setSpec((current) => normalizeSpec({ ...current, ...next }));
      setPresetId(null);
    },
    [stopMorph],
  );

  const onKind = useCallback(
    (kind: ElementKind) => {
      stopMorph();
      setSpec((current) => specForKind(current, kind));
      setPresetId(null);
      setStatus(`${kind} selected`);
    },
    [stopMorph],
  );

  const onPreset = useCallback(
    (id: string) => {
      const preset = presetById(id);
      const target = mergePreset(specRef.current, id);
      setPresetId(id);
      morphTo(target);
      if (preset) setStatus(`${preset.name} preset applied`);
    },
    [morphTo],
  );

  const onElevation = useCallback(
    (value: number) => {
      stopMorph();
      setSpec((current) =>
        normalizeSpec({
          ...current,
          elevation: value,
          layers: smoothShadow(
            value,
            current.layers[0]?.color ?? "#1b1d19",
          ),
          smooth: true,
        }),
      );
      setPresetId(null);
    },
    [stopMorph],
  );

  const onLayers = useCallback(
    (layers: SurfaceSpec["layers"]) => {
      stopMorph();
      setSpec((current) =>
        normalizeSpec({ ...current, layers, smooth: false }),
      );
      setPresetId(null);
    },
    [stopMorph],
  );

  const onBackdrop = useCallback(
    (backdrop: BackdropKind) => {
      stopMorph();
      setSpec((current) => normalizeSpec({ ...current, backdrop }));
    },
    [stopMorph],
  );

  const onResize = useCallback(
    (width: number, height: number) => {
      stopMorph();
      setSpec((current) => normalizeSpec({ ...current, width, height }));
    },
    [stopMorph],
  );

  const onResizeEnd = useCallback(() => {
    setStatus(
      `Surface resized to ${Math.round(specRef.current.width)} by ${Math.round(
        specRef.current.height,
      )} pixels`,
    );
  }, []);

  const css = useMemo(() => surfaceCss(spec), [spec]);
  const tailwind = useMemo(() => tailwindCss(spec), [spec]);
  const svg = useMemo(() => squircleSvg(spec), [spec]);
  const liveCss = useMemo(
    () => surfaceCss(spec, ".sl-stage .sl-live", false),
    [spec],
  );

  const downloadCss = useCallback(() => {
    downloadText(css, "surface-lab.css", "text/css");
    say("CSS downloaded");
  }, [css, say]);

  const downloadSvg = useCallback(() => {
    downloadText(svg, "surface-lab-squircle.svg", "image/svg+xml");
    say("SVG downloaded");
  }, [svg, say]);

  return (
    <LabFrame
      slug="surface-lab"
      stageTone="light"
      stage={
        <SurfaceStage
          spec={spec}
          liveCss={liveCss}
          onResize={onResize}
          onResizeEnd={onResizeEnd}
        />
      }
      panel={
        <>
          <span className="sl-sr" role="status" aria-live="polite">
            {status}
          </span>
          <SurfacePanel
            spec={spec}
            section={section}
            presetId={presetId}
            css={css}
            tailwind={tailwind}
            svg={svg}
            onSection={setSection}
            onPreset={onPreset}
            patch={patch}
            onKind={onKind}
            onBackdrop={onBackdrop}
            onElevation={onElevation}
            onLayers={onLayers}
            onDownloadCss={downloadCss}
            onDownloadSvg={downloadSvg}
          />
        </>
      }
      toast={toast}
    />
  );
}
