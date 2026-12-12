"use client";

import { useId } from "react";
import {
  Button,
  CodeTabs,
  Dropzone,
  ExportBar,
  Group,
  Segmented,
  Select,
  Slider,
  Toggle,
} from "@/components/lab-kit";
import type { LoadedFont } from "./font-loader";
import {
  axisDisplayName,
  axisStepSize,
  CASE_OPTIONS,
  FEATURE_TOGGLES,
  formatAxisValue,
  MAX_SPECIMEN_LENGTH,
  type SpecimenCase,
} from "./model";
import {
  formatPx,
  formatRatio,
  RATIO_PRESETS,
  ratioPresetFor,
  type FluidScale,
  type ScaleConfig,
} from "./scale";

export type FontOption = {
  id: string;
  name: string;
};

type ExportText = {
  css: string;
  tailwind: string;
  tokens: string;
  font: string;
};

type TypePanelProps = {
  fontOptions: FontOption[];
  fontId: string;
  font: LoadedFont | null;
  loading: boolean;
  error: string | null;
  axes: Record<string, number>;
  weight: number;
  sweep: boolean;
  reducedMotion: boolean;
  text: string;
  tracking: number;
  leading: number;
  textCase: SpecimenCase;
  features: string[];
  grid: boolean;
  scaleConfig: ScaleConfig;
  builtScale: FluidScale;
  exports: ExportText;
  status: string;
  onFont: (id: string) => void;
  onFiles: (files: File[]) => void;
  onAxis: (tag: string, value: number) => void;
  onWeight: (weight: number) => void;
  onSweep: (value: boolean) => void;
  onText: (value: string) => void;
  onTracking: (value: number) => void;
  onLeading: (value: number) => void;
  onCase: (value: SpecimenCase) => void;
  onFeature: (tag: string) => void;
  onGrid: (value: boolean) => void;
  onScale: (patch: Partial<ScaleConfig>) => void;
  onDownloadCss: () => void;
  onDownloadTailwind: () => void;
  onDownloadTokens: () => void;
};

export function TypePanel({
  fontOptions,
  fontId,
  font,
  loading,
  error,
  axes,
  weight,
  sweep,
  reducedMotion,
  text,
  tracking,
  leading,
  textCase,
  features,
  grid,
  scaleConfig,
  builtScale,
  exports,
  status,
  onFont,
  onFiles,
  onAxis,
  onWeight,
  onSweep,
  onText,
  onTracking,
  onLeading,
  onCase,
  onFeature,
  onGrid,
  onScale,
  onDownloadCss,
  onDownloadTailwind,
  onDownloadTokens,
}: TypePanelProps) {
  const textId = useId();
  const ratioId = ratioPresetFor(scaleConfig.ratio)?.id ?? "custom";
  const ratioOptions = [
    ...RATIO_PRESETS.map((preset) => ({
      value: preset.id,
      label: `${preset.name} · ${formatRatio(preset.value)}`,
    })),
    ...(ratioId === "custom"
      ? [{ value: "custom", label: `Custom · ${formatRatio(scaleConfig.ratio)}` }]
      : []),
  ];

  return (
    <>
      <span className="tl-sr" role="status" aria-live="polite">
        {status}
      </span>

      <Group title="Typeface" hint={font?.variable ? "variable" : "static"}>
        <Select
          label="Font"
          value={fontId}
          options={fontOptions.map((option) => ({
            value: option.id,
            label: option.name,
          }))}
          onChange={onFont}
        />

        {font ? (
          <div className="tl-type-spec">
            <span>{font.name}</span>
            <span>
              {font.variable
                ? `${font.axes.length} axes`
                : `${font.weights.length || 1} weight${font.weights.length === 1 ? "" : "s"}`}
              {font.featuresKnown ? ` · ${font.features.length} features` : ""}
            </span>
          </div>
        ) : null}

        <Dropzone
          compact
          accept=".woff2,.ttf,.otf,font/woff2,font/ttf,font/otf"
          title="Drop a font"
          hint="woff2, ttf or otf · nothing leaves this tab"
          onFiles={onFiles}
        />

        {loading ? (
          <p className="tl-loading-note" role="status">
            Reading the font file and its tables…
          </p>
        ) : null}
        {error ? (
          <p className="tl-error" role="alert">
            {error}
          </p>
        ) : null}
        <p className="tl-note">
          {font
            ? `${font.note} ${font.isUser ? font.license : "Bundled locally, no CDN."}`
            : "Bricolage, Instrument, Apfel and Plex Mono are bundled locally. No font is fetched from a CDN."}
        </p>
      </Group>

      <Group
        title="Axes"
        hint={
          font?.variable
            ? `${font.axes.length} live`
            : font
              ? "static"
              : "waiting"
        }
      >
        {font?.variable && font.axes.length > 0 ? (
          <>
            {font.axes.map((axis) => (
              <Slider
                key={axis.tag}
                label={axisDisplayName(axis)}
                value={axes[axis.tag] ?? axis.default}
                min={axis.min}
                max={axis.max}
                step={axisStepSize(axis)}
                onChange={(value) => onAxis(axis.tag, value)}
                format={(value) => formatAxisValue(axis, value)}
              />
            ))}
            {reducedMotion ? (
              <p className="tl-note">
                Your system asks for reduced motion, so the sweep stays still.
              </p>
            ) : (
              <>
                <Toggle
                  label="Play axes"
                  checked={sweep}
                  onChange={onSweep}
                />
                <p className="tl-note">
                  The sweep moves around the slider values. Touch a slider to
                  take over.
                </p>
              </>
            )}
          </>
        ) : font ? (
          <>
            {font.weights.length > 1 ? (
              <Segmented
                label="Weight"
                value={String(weight)}
                options={font.weights.map((value) => ({
                  value: String(value),
                  label: String(value),
                }))}
                onChange={(value) => onWeight(Number(value))}
              />
            ) : (
              <div className="tl-readout">
                <span>Weight</span>
                <strong>{weight}</strong>
                <span>
                  {font.isUser && font.format === "woff2"
                    ? "WOFF2 compresses its axis table. Drop a TTF or OTF to edit axes."
                    : "No continuous axes in this file."}
                </span>
              </div>
            )}
          </>
        ) : (
          <p className="tl-note">
            {loading ? "Reading the axis table…" : "No font is loaded yet."}
          </p>
        )}
      </Group>

      <Group title="Specimen" hint={`${text.length}/${MAX_SPECIMEN_LENGTH}`}>
        <div className="tl-field">
          <label className="lk-label" htmlFor={textId}>
            Text
          </label>
          <input
            id={textId}
            className="tl-input"
            value={text}
            maxLength={MAX_SPECIMEN_LENGTH}
            onChange={(event) => onText(event.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
        </div>
        <Slider
          label="Tracking"
          value={tracking}
          min={-0.06}
          max={0.12}
          step={0.005}
          unit="em"
          format={(value) => value.toFixed(3)}
          onChange={onTracking}
        />
        <Slider
          label="Line height"
          value={leading}
          min={0.8}
          max={1.5}
          step={0.01}
          format={(value) => value.toFixed(2)}
          onChange={onLeading}
        />
        <Select
          label="Case"
          value={textCase}
          options={CASE_OPTIONS}
          onChange={onCase}
        />

        <div className="tl-feature-block">
          <span className="lk-label">OpenType features</span>
          <div className="tl-features" role="group" aria-label="OpenType features">
            {FEATURE_TOGGLES.map((feature) => {
              const supported = Boolean(
                font?.featuresKnown && font.features.includes(feature.tag),
              );
              const on = features.includes(feature.tag);
              return (
                <button
                  key={feature.tag}
                  type="button"
                  className="tl-feature"
                  aria-pressed={on}
                  disabled={!supported}
                  data-supported={supported ? "true" : "false"}
                  title={
                    supported
                      ? feature.note
                      : `${feature.label} is not in this font`
                  }
                  onClick={() => onFeature(feature.tag)}
                >
                  <span>{feature.label}</span>
                  <code>{feature.tag}</code>
                </button>
              );
            })}
          </div>
          <p className="tl-note">
            {font?.featuresKnown
              ? "Disabled chips are absent from this font. The rest come from its GSUB and GPOS tables."
              : "This file does not expose a readable feature table here, so feature toggles stay off."}
          </p>
        </div>
      </Group>

      <Group
        title="Scale"
        hint={`${formatPx(scaleConfig.baseMin)} → ${formatPx(scaleConfig.baseMax)}px`}
      >
        <Select
          label="Ratio"
          value={ratioId}
          options={ratioOptions}
          onChange={(value) => {
            const preset = RATIO_PRESETS.find((entry) => entry.id === value);
            if (preset) onScale({ ratio: preset.value });
          }}
        />
        <Slider
          label="Base at small viewport"
          value={scaleConfig.baseMin}
          min={10}
          max={32}
          step={0.5}
          unit="px"
          format={(value) => formatPx(value)}
          onChange={(value) => onScale({ baseMin: value })}
        />
        <Slider
          label="Base at large viewport"
          value={scaleConfig.baseMax}
          min={10}
          max={48}
          step={0.5}
          unit="px"
          format={(value) => formatPx(value)}
          onChange={(value) => onScale({ baseMax: value })}
        />
        <Slider
          label="Small viewport"
          value={scaleConfig.viewportMin}
          min={320}
          max={768}
          step={10}
          unit="px"
          onChange={(value) => onScale({ viewportMin: value })}
        />
        <Slider
          label="Large viewport"
          value={scaleConfig.viewportMax}
          min={960}
          max={1920}
          step={10}
          unit="px"
          onChange={(value) => onScale({ viewportMax: value })}
        />
        <Slider
          label="Body line height"
          value={scaleConfig.bodyLeading}
          min={1.3}
          max={1.8}
          step={0.01}
          format={(value) => value.toFixed(2)}
          onChange={(value) => onScale({ bodyLeading: value })}
        />
        <Toggle
          label="Rhythm grid"
          checked={grid}
          onChange={onGrid}
        />
        <div className="tl-scale-readout">
          <span>
            Body rhythm{" "}
            <strong>{formatPx(builtScale.rhythmMin)}px</strong> →{" "}
            <strong>{formatPx(builtScale.rhythmMax)}px</strong>
          </span>
          <span>
            Nine steps · ratio {formatRatio(scaleConfig.ratio)} ·{" "}
            {scaleConfig.viewportMin}–{scaleConfig.viewportMax}px
          </span>
        </div>
      </Group>

      <Group title="Export" hint="live">
        <CodeTabs
          tabs={[
            { id: "css", label: "CSS", code: exports.css },
            { id: "tailwind", label: "Tailwind", code: exports.tailwind },
            { id: "tokens", label: "Tokens", code: exports.tokens },
            { id: "font", label: "Font", code: exports.font },
          ]}
        />
        <ExportBar>
          <Button onClick={onDownloadCss}>CSS file</Button>
          <Button variant="ghost" onClick={onDownloadTailwind}>
            Tailwind
          </Button>
          <Button variant="quiet" onClick={onDownloadTokens}>
            Tokens JSON
          </Button>
        </ExportBar>
        <p className="tl-note">
          The clamp bounds resolve to the table values at both viewports. Copy
          a tab or download the whole set.
        </p>
      </Group>
    </>
  );
}
