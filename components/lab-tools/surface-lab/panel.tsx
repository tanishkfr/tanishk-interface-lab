"use client";

import { useState } from "react";
import {
  Button,
  CodeTabs,
  ColorField,
  ExportBar,
  Group,
  Segmented,
  Slider,
  Toggle,
} from "@/components/lab-kit";
import { colorCss } from "./color";
import {
  BACKDROPS,
  BACKDROP_LABEL,
  ELEMENT_KINDS,
  KIND_LABEL,
  MAX_LAYERS,
  PRESETS,
  SIZE_BOUNDS,
  presetById,
  type BackdropKind,
  type ElementKind,
  type SurfaceSpec,
} from "./model";
import { clipPath } from "./serialize";
import { scaledShadow, shadowStackCss } from "./smooth-shadow";

export type PanelSection = "shadows" | "shape" | "glass" | "finish";

const SECTIONS: { value: PanelSection; label: string }[] = [
  { value: "shadows", label: "Shadows" },
  { value: "shape", label: "Shape" },
  { value: "glass", label: "Glass" },
  { value: "finish", label: "Finish" },
];

const percent = (value: number) => String(Math.round(value * 100));
const oneDecimalPercent = (value: number) => (value * 100).toFixed(1);
const oneDecimal = (value: number) => value.toFixed(1);

function PresetChips({
  spec,
  activeId,
  onPreset,
}: {
  spec: SurfaceSpec;
  activeId: string | null;
  onPreset: (id: string) => void;
}) {
  return (
    <div className="sl-preset-block">
      <span className="lk-label" id="sl-preset-label">
        Presets
      </span>
      <div className="sl-presets" role="group" aria-labelledby="sl-preset-label">
        {PRESETS.map((preset) => {
          const layers = preset.values.layers ?? spec.layers;
          const glass = preset.values.glass ?? false;
          const fill = glass
            ? colorCss(
                preset.values.glassTint ?? spec.glassTint,
                preset.values.glassTintOpacity ?? spec.glassTintOpacity,
              )
            : (preset.values.background ?? spec.background);
          const ink = preset.values.ink ?? spec.ink;
          return (
            <button
              key={preset.id}
              type="button"
              className="sl-preset"
              aria-pressed={activeId === preset.id}
              onClick={() => onPreset(preset.id)}
            >
              <span className="sl-preset-scene">
                <span
                  className="sl-preset-fill"
                  style={{
                    background: fill,
                    boxShadow: shadowStackCss(
                      layers.map((layer) => scaledShadow(layer, 0.48)),
                    ),
                  }}
                >
                  <i style={{ background: ink }} />
                  <i style={{ background: ink }} />
                </span>
              </span>
              <span className="sl-preset-name">{preset.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LayerEditor({
  spec,
  onLayers,
}: {
  spec: SurfaceSpec;
  onLayers: (layers: SurfaceSpec["layers"]) => void;
}) {
  const [open, setOpen] = useState(0);
  const openIndex =
    open < 0 ? -1 : Math.min(open, spec.layers.length - 1);

  if (!spec.layers.length) {
    return (
      <Group title="Layers" hint="flat">
        <p className="sl-note">
          Elevation is at zero, so the surface sits flat. Raise it, or add a
          layer by hand.
        </p>
        <Button
          variant="ghost"
          onClick={() =>
            onLayers([
              {
                x: 0,
                y: 4,
                blur: 14,
                spread: -2,
                color: "#1b1d19",
                opacity: 0.1,
                inset: false,
              },
            ])
          }
        >
          Add a layer
        </Button>
      </Group>
    );
  }

  const update = (index: number, patch: Partial<SurfaceSpec["layers"][number]>) => {
    onLayers(
      spec.layers.map((layer, i) => (i === index ? { ...layer, ...patch } : layer)),
    );
  };

  const remove = (index: number) => {
    onLayers(spec.layers.filter((_, i) => i !== index));
    setOpen((current) =>
      current === index ? Math.max(0, index - 1) : current > index ? current - 1 : current,
    );
  };

  const add = () => {
    const last = spec.layers[spec.layers.length - 1];
    onLayers([
      ...spec.layers,
      {
        x: 0,
        y: 4,
        blur: 14,
        spread: -2,
        color: last.color,
        opacity: 0.08,
        inset: false,
      },
    ]);
    setOpen(spec.layers.length);
  };

  return (
    <Group
      title="Layers"
      hint={`${spec.layers.length} of ${MAX_LAYERS} · ${spec.smooth ? "generated" : "custom"}`}
    >
      <div className="sl-layers">
        {spec.layers.map((layer, index) => {
          const expanded = openIndex === index;
          return (
            <div className="sl-layer" key={index}>
              <button
                type="button"
                className="sl-layer-head"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? -1 : index)}
              >
                <span
                  className="sl-layer-dot"
                  style={{
                    background: colorCss(
                      layer.color,
                      Math.max(0.12, layer.opacity),
                    ),
                  }}
                  aria-hidden="true"
                />
                <span>Layer {index + 1}</span>
                {layer.inset ? (
                  <span className="sl-layer-inset">inner</span>
                ) : null}
                <span className="sl-layer-meta">
                  {layer.x} {layer.y} {layer.blur} {layer.spread}
                </span>
              </button>

              {expanded ? (
                <div className="sl-layer-body">
                  <Slider
                    label="X"
                    value={layer.x}
                    min={-48}
                    max={48}
                    unit="px"
                    onChange={(value) => update(index, { x: value })}
                  />
                  <Slider
                    label="Y"
                    value={layer.y}
                    min={-48}
                    max={48}
                    unit="px"
                    onChange={(value) => update(index, { y: value })}
                  />
                  <Slider
                    label="Blur"
                    value={layer.blur}
                    min={0}
                    max={80}
                    unit="px"
                    onChange={(value) => update(index, { blur: value })}
                  />
                  <Slider
                    label="Spread"
                    value={layer.spread}
                    min={-24}
                    max={24}
                    unit="px"
                    onChange={(value) => update(index, { spread: value })}
                  />
                  <Slider
                    label="Opacity"
                    value={layer.opacity}
                    min={0}
                    max={1}
                    step={0.01}
                    format={percent}
                    unit="%"
                    onChange={(value) => update(index, { opacity: value })}
                  />
                  <ColorField
                    label="Colour"
                    value={layer.color}
                    onChange={(value) => update(index, { color: value })}
                  />
                  <Toggle
                    label="Inner shadow"
                    checked={layer.inset}
                    onChange={(value) => update(index, { inset: value })}
                  />
                  <div className="sl-layer-tools">
                    <span className="sl-note">
                      {layer.inset ? "Painted inside the clip." : "Painted outside the box."}
                    </span>
                    <button
                      type="button"
                      className="sl-icon-button"
                      disabled={spec.layers.length <= 1}
                      onClick={() => remove(index)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <Button
        variant="ghost"
        disabled={spec.layers.length >= MAX_LAYERS}
        onClick={add}
      >
        Add a layer
      </Button>
    </Group>
  );
}

export function SurfacePanel({
  spec,
  section,
  presetId,
  css,
  tailwind,
  svg,
  onSection,
  onPreset,
  patch,
  onKind,
  onBackdrop,
  onElevation,
  onLayers,
  onDownloadCss,
  onDownloadSvg,
}: {
  spec: SurfaceSpec;
  section: PanelSection;
  presetId: string | null;
  css: string;
  tailwind: string;
  svg: string;
  onSection: (section: PanelSection) => void;
  onPreset: (id: string) => void;
  patch: (patch: Partial<SurfaceSpec>) => void;
  onKind: (kind: ElementKind) => void;
  onBackdrop: (backdrop: BackdropKind) => void;
  onElevation: (value: number) => void;
  onLayers: (layers: SurfaceSpec["layers"]) => void;
  onDownloadCss: () => void;
  onDownloadSvg: () => void;
}) {
  const bounds = SIZE_BOUNDS[spec.kind];
  const radiusMax = Math.min(120, Math.floor(Math.min(spec.width, spec.height) / 2));
  const pathLength = clipPath(spec).length;

  return (
    <div className="sl-panel-body">
      <PresetChips spec={spec} activeId={presetId} onPreset={onPreset} />

      <Group title="Subject">
        <Segmented
          label="Element"
          value={spec.kind}
          options={ELEMENT_KINDS.map((kind) => ({
            value: kind,
            label: KIND_LABEL[kind],
          }))}
          onChange={onKind}
        />
        <Segmented
          label="Backdrop"
          value={spec.backdrop}
          options={BACKDROPS.map((backdrop) => ({
            value: backdrop,
            label: BACKDROP_LABEL[backdrop],
          }))}
          onChange={(value: BackdropKind) => onBackdrop(value)}
        />
      </Group>

      <div className="sl-detail-tabs">
        <Segmented
          label="Detail"
          value={section}
          options={SECTIONS}
          onChange={onSection}
        />
      </div>
      {section === "shadows" ? (
        <>
          <Group title="Smooth shadow" hint="one slider">
            <Slider
              label="Elevation"
              value={spec.elevation}
              min={0}
              max={24}
              onChange={onElevation}
            />
            <Button variant="quiet" onClick={() => onElevation(spec.elevation)}>
              Rebuild from elevation
            </Button>
            <p className="sl-note">
              Six layers, each eased in at its own distance. Every metric grows
              with the number, so the stack never inverts.
            </p>
          </Group>
          <LayerEditor spec={spec} onLayers={onLayers} />
        </>
      ) : null}

      {section === "shape" ? (
        <>
          <Group title="Size" hint={`${Math.round(spec.width)} × ${Math.round(spec.height)}`}>
            <Slider
              label="Width"
              value={spec.width}
              min={bounds.minW}
              max={bounds.maxW}
              unit="px"
              onChange={(value) => patch({ width: value })}
            />
            <Slider
              label="Height"
              value={spec.height}
              min={bounds.minH}
              max={bounds.maxH}
              unit="px"
              onChange={(value) => patch({ height: value })}
            />
            <Slider
              label="Radius"
              value={spec.radius}
              min={0}
              max={radiusMax}
              unit="px"
              onChange={(value) => patch({ radius: value })}
            />
            <p className="sl-note">
              Drag the corner of the surface to resize it in place.
            </p>
          </Group>
          <Group title="Squircle" hint={spec.squircle ? `n ${oneDecimal(spec.squircleN)}` : "off"}>
            <Toggle
              label="True squircle"
              checked={spec.squircle}
              onChange={(value) => patch({ squircle: value })}
            />
            {spec.squircle ? (
              <Slider
                label="Exponent n"
                value={spec.squircleN}
                min={2}
                max={5}
                step={0.1}
                format={oneDecimal}
                onChange={(value) => patch({ squircleN: value })}
              />
            ) : null}
            <Toggle
              label="Compare with border-radius"
              checked={spec.compare}
              onChange={(value) => patch({ compare: value })}
            />
            <p className="sl-note">
              Superellipse corner, rebuilt at {Math.round(spec.width)} ×{" "}
              {Math.round(spec.height)} — a path of {pathLength} characters. n 2
              is a circular corner; higher n fills the corner out.
            </p>
          </Group>
        </>
      ) : null}

      {section === "glass" ? (
        <Group title="Glass" hint={spec.glass ? "on" : "off"}>
          <Toggle
            label="Glass layer"
            checked={spec.glass}
            onChange={(value) => patch({ glass: value })}
          />
          <Slider
            label="Backdrop blur"
            value={spec.glassBlur}
            min={0}
            max={40}
            unit="px"
            onChange={(value) => patch({ glassBlur: value })}
          />
          <Slider
            label="Saturation"
            value={spec.glassSat}
            min={100}
            max={220}
            unit="%"
            onChange={(value) => patch({ glassSat: value })}
          />
          <ColorField
            label="Tint"
            value={spec.glassTint}
            onChange={(value) => patch({ glassTint: value })}
          />
          <Slider
            label="Tint opacity"
            value={spec.glassTintOpacity}
            min={0}
            max={0.8}
            step={0.01}
            format={percent}
            unit="%"
            onChange={(value) => patch({ glassTintOpacity: value })}
          />
          <p className="sl-note">
            The blur sits on the clipped layer, so it stops exactly at the
            squircle edge. The backdrop is the demo ground, not part of the
            surface.
          </p>
        </Group>
      ) : null}

      {section === "finish" ? (
        <>
          <Group title="Surface & ink">
            <ColorField
              label="Surface"
              value={spec.background}
              onChange={(value) => patch({ background: value })}
            />
            <ColorField
              label="Ink"
              value={spec.ink}
              onChange={(value) => patch({ ink: value })}
            />
            <p className="sl-note">
              Glass reads the tint below; these two colours set the opaque
              surface and the text that sits on it.
            </p>
          </Group>
          <Group
            title="Border gradient"
            hint={spec.borderOn ? `${spec.borderWidth}px` : "off"}
          >
            <Toggle
              label="Gradient border"
              checked={spec.borderOn}
              onChange={(value) => patch({ borderOn: value })}
            />
            <Slider
              label="Width"
              value={spec.borderWidth}
              min={0.5}
              max={4}
              step={0.5}
              unit="px"
              onChange={(value) => patch({ borderWidth: value })}
            />
            <Slider
              label="Angle"
              value={spec.borderAngle}
              min={0}
              max={360}
              unit="°"
              onChange={(value) => patch({ borderAngle: value })}
            />
            <ColorField
              label="From"
              value={spec.borderFrom}
              onChange={(value) => patch({ borderFrom: value })}
            />
            <ColorField
              label="To"
              value={spec.borderTo}
              onChange={(value) => patch({ borderTo: value })}
            />
            <Slider
              label="Opacity"
              value={spec.borderOpacity}
              min={0}
              max={1}
              step={0.01}
              format={percent}
              unit="%"
              onChange={(value) => patch({ borderOpacity: value })}
            />
            <Slider
              label="Fade out"
              value={spec.borderFade}
              min={0}
              max={1}
              step={0.01}
              format={percent}
              unit="%"
              onChange={(value) => patch({ borderFade: value })}
            />
            <p className="sl-note">
              Stroked along an inner superellipse, so the ring keeps its weight
              around the corners instead of thickening.
            </p>
          </Group>
          <Group title="Highlight & grain">
            <Slider
              label="Inner highlight"
              value={spec.highlight}
              min={0}
              max={1}
              step={0.01}
              format={percent}
              unit="%"
              onChange={(value) => patch({ highlight: value })}
            />
            <Slider
              label="Grain"
              value={spec.grain}
              min={0}
              max={0.2}
              step={0.005}
              format={oneDecimalPercent}
              unit="%"
              onChange={(value) => patch({ grain: value })}
            />
            <p className="sl-note">
              Grain is one tiling feTurbulence tile at 180px, blended with
              overlay. The highlight is a 1px inner shadow.
            </p>
          </Group>
        </>
      ) : null}

      <Group
        title="Export"
        hint={presetId ? (presetById(presetId)?.name ?? "custom") : "custom"}
      >
        <div className="sl-export-block">
          <CodeTabs
            tabs={[
              { id: "css", label: "CSS", code: css },
              { id: "tailwind", label: "Tailwind", code: tailwind },
              { id: "svg", label: "Squircle SVG", code: svg },
            ]}
          />
          <ExportBar>
            <Button variant="ghost" onClick={onDownloadCss}>
              Download CSS
            </Button>
            <Button variant="ghost" onClick={onDownloadSvg}>
              Download SVG
            </Button>
          </ExportBar>
        </div>
      </Group>
    </div>
  );
}
