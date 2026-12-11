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
  Dropzone,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Select,
  Slider,
  Toggle,
  copyText,
  downloadBlob,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import {
  BACKGROUNDS,
  FORMS,
  FORM_LABEL,
  MATERIALS,
  SERIES_COLORS,
  type BackgroundId,
  type SculptForm,
  type SculptMaterial,
} from "./types";
import {
  SAMPLE_TABLES,
  SAMPLE_TABLE,
  parseTable,
  type Dataset,
  type ParseError,
} from "./parse";
import { datasetJson, datasetSummary, formatValue, normaliseDataset } from "./data";
import { SculptureEngine, type SculptureParams } from "./engine";
import type { RuntimeHit } from "./runtimes";
import "./data-sculpt.css";

type WebglState = "checking" | "missing";

const MAX_FILE_BYTES = 400_000;

const INITIAL_PARAMS: SculptureParams = {
  form: "towers",
  material: "clay",
  relief: 1,
  keyAngle: 42,
  softness: 52,
  background: "umber",
  turntable: true,
};

const initialParse = parseTable(SAMPLE_TABLE);
const INITIAL_DATASET: Dataset = initialParse.ok
  ? initialParse.dataset
  : {
      labelHeader: "Month",
      labels: ["Jan", "Feb"],
      series: [{ name: "Value", values: [1, 2] }],
      delimiter: ",",
      header: true,
      blankCells: 0,
    };

function hasWebgl(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function formHint(form: SculptForm): string {
  return FORMS.find((item) => item.id === form)?.hint ?? "";
}

export default function DataSculptPiece() {
  const reducedMotion = useReducedMotion();
  const [toast, say] = useToast(2200);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SculptureEngine | null>(null);
  const lastParsed = useRef(SAMPLE_TABLE);

  const [text, setText] = useState(SAMPLE_TABLE);
  const [dataset, setDataset] = useState<Dataset>(INITIAL_DATASET);
  const [parseError, setParseError] = useState<ParseError | null>(null);
  const [form, setForm] = useState<SculptForm>(INITIAL_PARAMS.form);
  const [material, setMaterial] = useState<SculptMaterial>(INITIAL_PARAMS.material);
  const [relief, setRelief] = useState(INITIAL_PARAMS.relief);
  const [keyAngle, setKeyAngle] = useState(INITIAL_PARAMS.keyAngle);
  const [softness, setSoftness] = useState(INITIAL_PARAMS.softness);
  const [background, setBackground] = useState<BackgroundId>(INITIAL_PARAMS.background);
  const [turntable, setTurntable] = useState(INITIAL_PARAMS.turntable);

  const [webgl, setWebgl] = useState<WebglState>("checking");
  const [contextLost, setContextLost] = useState(false);
  const [hover, setHover] = useState<RuntimeHit | null>(null);
  const [glbBusy, setGlbBusy] = useState(false);
  const [pngBusy, setPngBusy] = useState(false);

  const normalised = useMemo(() => normaliseDataset(dataset), [dataset]);
  const summary = useMemo(() => datasetSummary(dataset, normalised), [dataset, normalised]);
  const valueCount = dataset.labels.length * dataset.series.length;
  const params = useMemo<SculptureParams>(
    () => ({ form, material, relief, keyAngle, softness, background, turntable }),
    [form, material, relief, keyAngle, softness, background, turntable],
  );

  const applyParse = useCallback((source: string) => {
    const result = parseTable(source);
    if (result.ok) {
      setDataset(result.dataset);
      setParseError(null);
    } else {
      setParseError(result.error);
    }
  }, []);

  const loadTable = useCallback(
    (table: string) => {
      lastParsed.current = table;
      setText(table);
      applyParse(table);
    },
    [applyParse],
  );

  // Mount the renderer once. Data and settings flow in through the effects below.
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    if (!hasWebgl()) {
      queueMicrotask(() => setWebgl("missing"));
      return;
    }
    let engine: SculptureEngine;
    try {
      engine = new SculptureEngine(canvas, stage, INITIAL_PARAMS, reducedMotion, {
        onHover: (hit) => setHover(hit),
        onContextLost: (lost) => setContextLost(lost),
        onError: (message) => say(message),
      });
    } catch {
      queueMicrotask(() => setWebgl("missing"));
      return;
    }
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setDataset(dataset);
  }, [dataset]);

  useEffect(() => {
    engineRef.current?.setParams(params);
  }, [params]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  // Debounced live parsing. Valid tables replace the sculpture; bad ones never do.
  useEffect(() => {
    if (text === lastParsed.current) return;
    const timer = window.setTimeout(() => {
      lastParsed.current = text;
      applyParse(text);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [text, applyParse]);

  const handleFiles = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;
      if (file.size > MAX_FILE_BYTES) {
        say("That file is over 400 KB. Trim it first.");
        return;
      }
      try {
        const content = await file.text();
        loadTable(content);
        say(`Loaded ${file.name}`);
      } catch {
        say("That file could not be read as text.");
      }
    },
    [loadTable, say],
  );

  const handleStagePointer = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const tip = tipRef.current;
    const stage = stageRef.current;
    if (!tip || !stage) return;
    const rect = stage.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const width = tip.offsetWidth || 210;
    const height = tip.offsetHeight || 86;
    const left = Math.min(Math.max(10, x + 18), Math.max(10, rect.width - width - 10));
    const top = Math.min(Math.max(10, y - height - 16), Math.max(10, rect.height - height - 10));
    tip.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }, []);

  const handleGlb = useCallback(async () => {
    if (glbBusy) return;
    setGlbBusy(true);
    try {
      const buffer = await engineRef.current?.exportGlb();
      if (!buffer) throw new Error("The sculpture is not ready yet.");
      downloadBlob(new Blob([buffer], { type: "model/gltf-binary" }), `data-sculpt-${form}.glb`);
      say("GLB downloaded");
    } catch (error) {
      say(error instanceof Error ? error.message : "The GLB could not be exported.");
    } finally {
      setGlbBusy(false);
    }
  }, [form, glbBusy, say]);

  const handlePng = useCallback(async () => {
    if (pngBusy) return;
    setPngBusy(true);
    try {
      const blob = await engineRef.current?.capturePng();
      if (!blob) throw new Error("The renderer is not ready yet.");
      downloadBlob(blob, `data-sculpt-${form}@2x.png`);
      say("PNG downloaded");
    } catch (error) {
      say(error instanceof Error ? error.message : "The PNG could not be captured.");
    } finally {
      setPngBusy(false);
    }
  }, [form, pngBusy, say]);

  const handleJson = useCallback(async () => {
    const ok = await copyText(datasetJson(dataset, { form, material, relief }));
    say(ok ? "Table copied as JSON" : "Copy was blocked by the browser");
  }, [dataset, form, material, relief, say]);

  const palette = SERIES_COLORS[material];
  const canvasLabel = `${FORM_LABEL[form]} sculpture of ${dataset.labels.length} rows across ${dataset.series.length} series. Drag to orbit, arrow keys to orbit, plus and minus to zoom.`;

  const stage = (
    <div
      className="ds-stage"
      ref={stageRef}
      onPointerDown={handleStagePointer}
      onPointerMove={handleStagePointer}
    >
      <canvas
        ref={canvasRef}
        className="ds-canvas"
        tabIndex={0}
        role="img"
        aria-label={canvasLabel}
      />
      <div className="ds-vignette" aria-hidden="true" />

      <div className="ds-hud ds-hud--tl">
        <div className="ds-readout">
          <span className="ds-readout-kicker">Form</span>
          <strong className="ds-readout-value">{FORM_LABEL[form]}</strong>
          <span className="ds-readout-meta">
            {valueCount} {valueCount === 1 ? "value" : "values"} · {dataset.labels.length}{" "}
            {dataset.labels.length === 1 ? "row" : "rows"}
          </span>
          {parseError ? <span className="ds-stale">Last valid table</span> : null}
        </div>
        <ul className="ds-legend" aria-label="Series">
          {dataset.series.map((serie, index) => (
            <li key={`${serie.name}-${index}`}>
              <span
                className="ds-dot"
                style={{ background: palette[index % palette.length] }}
                aria-hidden="true"
              />
              <span className="ds-legend-name">{serie.name}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="ds-hud ds-hud--bl" aria-hidden="true">
        <span className="ds-hint-wide">Drag to orbit · scroll to zoom · hover for values</span>
        <span className="ds-hint-touch">Drag · tap a bar for its value</span>
      </div>

      <button
        type="button"
        className="ds-reset"
        onClick={() => engineRef.current?.resetView()}
        aria-label="Reset the camera view"
      >
        Reset view
      </button>

      <div
        ref={tipRef}
        className="ds-tip"
        data-show={hover ? "true" : "false"}
        role="presentation"
      >
        {hover ? (
          <>
            <span
              className="ds-tip-dot"
              style={{ background: palette[hover.seriesIndex % palette.length] }}
              aria-hidden="true"
            />
            <span className="ds-tip-label">{hover.label}</span>
            <strong className="ds-tip-value">{formatValue(hover.value)}</strong>
            <span className="ds-tip-series">{hover.seriesName}</span>
          </>
        ) : null}
      </div>

      {webgl === "missing" ? (
        <div className="ds-fallback" role="alert">
          <strong>This sculpture needs WebGL.</strong>
          <p>
            Turn on hardware acceleration or open the page in a current Chrome, Edge,
            Firefox or Safari to see the 3D form. The table in the panel still parses.
          </p>
        </div>
      ) : null}

      {webgl === "checking" && contextLost ? (
        <div className="ds-fallback ds-fallback--soft" role="status">
          <strong>Restoring the renderer…</strong>
          <p>The graphics context was interrupted. The sculpture will return in a moment.</p>
        </div>
      ) : null}

      <p className="ds-visually-hidden" role="status" aria-live="polite">
        {summary}. Showing {FORM_LABEL[form].toLowerCase()}.
      </p>
    </div>
  );

  const panel = (
    <>
      <Group title="Table" hint="CSV · TSV · pasted cells">
        <label className="ds-field">
          <span className="ds-visually-hidden">Data table</span>
          <textarea
            className="ds-editor"
            value={text}
            rows={9}
            spellCheck={false}
            aria-invalid={parseError ? "true" : "false"}
            aria-describedby="ds-table-status"
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <div className="ds-table-status" id="ds-table-status">
          <span className="ds-status-main">
            {parseError ? "Last valid · " : ""}
            {summary}
          </span>
          {dataset.blankCells > 0 ? (
            <span className="ds-status-note">
              {dataset.blankCells} blank {dataset.blankCells === 1 ? "cell" : "cells"} counted as 0
            </span>
          ) : null}
          {normalised.clamped > 0 ? (
            <span className="ds-status-note">
              {normalised.clamped} negative {normalised.clamped === 1 ? "value" : "values"} lifted to 0
            </span>
          ) : null}
        </div>

        {parseError ? (
          <div className="ds-error" role="alert">
            {parseError.line !== null ? (
              <span className="ds-error-line">Line {parseError.line}</span>
            ) : null}
            <span className="ds-error-text">{parseError.message}</span>
          </div>
        ) : null}

        <div className="ds-samples" role="group" aria-label="Sample tables">
          {SAMPLE_TABLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="ds-chip"
              aria-pressed={text === sample.table}
              onClick={() => loadTable(sample.table)}
            >
              {sample.label}
            </button>
          ))}
        </div>

        <Dropzone
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
          onFiles={handleFiles}
          title="Drop a table"
          hint="CSV, TSV or TXT · up to 400 KB"
          compact
        />
      </Group>

      <Group title="Form" hint={`${valueCount} values`}>
        <Segmented
          label="Sculpture form"
          value={form}
          options={FORMS.map((item) => ({ value: item.id, label: item.label }))}
          onChange={setForm}
        />
        <p className="ds-note">{formHint(form)}</p>
      </Group>

      <Group title="Material">
        <Segmented
          label="Material"
          value={material}
          options={MATERIALS.map((item) => ({ value: item.id, label: item.label }))}
          onChange={setMaterial}
        />
      </Group>

      <Group title="Light">
        <Slider
          label="Key angle"
          value={keyAngle}
          min={0}
          max={360}
          step={1}
          unit="°"
          onChange={setKeyAngle}
        />
        <Slider
          label="Softness"
          value={softness}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={setSoftness}
        />
        <Slider
          label="Relief"
          value={Math.round(relief * 100)}
          min={60}
          max={140}
          step={1}
          unit="%"
          onChange={(value) => setRelief(value / 100)}
        />
        <Select
          label="Background"
          value={background}
          options={BACKGROUNDS.map((item) => ({ value: item.id, label: item.label }))}
          onChange={setBackground}
        />
        <Toggle label="Turntable" checked={turntable} onChange={setTurntable} />
      </Group>

      <Group title="Take it">
        <ExportBar>
          <Button variant="primary" onClick={handleGlb} disabled={glbBusy}>
            {glbBusy ? "Packing…" : "GLB"}
          </Button>
          <Button variant="ghost" onClick={handlePng} disabled={pngBusy}>
            {pngBusy ? "Rendering…" : "PNG 2×"}
          </Button>
          <Button variant="ghost" onClick={handleJson}>
            Copy JSON
          </Button>
        </ExportBar>
        <p className="ds-note">
          The GLB opens in Blender with standard PBR materials. The PNG renders at twice
          the stage size.
        </p>
      </Group>
    </>
  );

  return (
    <LabFrame
      slug="data-sculpt"
      stage={stage}
      panel={panel}
      stageTone="dark"
      toast={toast}
    />
  );
}
