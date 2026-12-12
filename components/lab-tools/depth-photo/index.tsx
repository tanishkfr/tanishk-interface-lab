"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  CodeTabs,
  ColorField,
  Dropzone,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Slider,
  Toggle,
  downloadBlob,
  downloadText,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import {
  createController,
  type Controller,
  type Live,
  type PictureMeta,
  type Tool,
} from "./controller.ts";
import { DEFAULT_ESTIMATE, type EstimateOptions } from "./depth.ts";
import { DEFAULT_VIEW, LIMITS, stageRatioFor, type ViewParams } from "./params.ts";
import { clipboardImage } from "./picture.ts";
import "./depth-photo.css";

const TOOLS: readonly { value: Tool; label: string }[] = [
  { value: "look", label: "Look" },
  { value: "near", label: "Near" },
  { value: "far", label: "Far" },
  { value: "smooth", label: "Soften" },
  { value: "erase", label: "Erase" },
];

const TOOL_HELP: Record<Tool, string> = {
  look: "Move to look around. Click a point to focus on it.",
  near: "Paint to pull an area toward you.",
  far: "Paint to push an area away.",
  smooth: "Paint to soften harsh steps in depth.",
  erase: "Paint to remove your edits and bring back the estimate.",
};

const ACCEPT = "image/png,image/jpeg,image/webp,image/avif,image/gif";

interface Status {
  text: string;
  tone: "info" | "error";
}

interface EmbedState {
  html: string;
  settings: string;
  bytes: number;
  key: string;
}

const SAMPLE_META: PictureMeta = {
  kind: "sample",
  sampleId: "forest",
  depthNote: "Depth modelled by hand",
  credit: "Photo: Forest road Slavné 2017, Wikimedia Commons, public domain.",
  name: "Forest road in snow",
  w: 1600,
  h: 1066,
  srcW: 1600,
  srcH: 1066,
};

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export default function DepthPhoto() {
  const reduced = useReducedMotion();
  const [toast, say] = useToast(2200);

  const [view, setView] = useState<ViewParams>(DEFAULT_VIEW);
  const [estimate, setEstimate] = useState<EstimateOptions>(DEFAULT_ESTIMATE);
  const [tool, setTool] = useState<Tool>("look");
  const [size, setSize] = useState(0.34);
  const [strength, setStrength] = useState(0.62);
  const [overlay, setOverlay] = useState(false);
  const [picture, setPicture] = useState<PictureMeta>(SAMPLE_META);
  const [status, setStatus] = useState<Status>({ text: "", tone: "info" });
  const [fallback, setFallback] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [history, setHistory] = useState({ undo: false, redo: false });
  const [historyTick, setHistoryTick] = useState(0);
  const [busy, setBusy] = useState<null | "png" | "video" | "embed">(null);
  const [progress, setProgress] = useState(0);
  const [embed, setEmbed] = useState<EmbedState | null>(null);
  const [canRecord, setCanRecord] = useState(true);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const pingRef = useRef<HTMLDivElement | null>(null);
  const focusRef = useRef<HTMLSpanElement | null>(null);
  const scaleRef = useRef<HTMLSpanElement | null>(null);
  const hintRef = useRef<HTMLDivElement | null>(null);
  const ctl = useRef<Controller | null>(null);
  const estimateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef<Live>({
    view: DEFAULT_VIEW,
    tool: "look",
    size: 0.34,
    strength: 0.62,
    overlay: false,
    estimate: DEFAULT_ESTIMATE,
    reduced: false,
  });

  // Hand the controller the latest settings after every render, then nudge it.
  useEffect(() => {
    live.current = { view, tool, size, strength, overlay, estimate, reduced };
    ctl.current?.kick();
    ctl.current?.syncCursor();
  }, [view, tool, size, strength, overlay, estimate, reduced]);

  // Mount the stage controller once.
  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    const c = createController(
      {
        canvas,
        root,
        cursor: cursorRef.current,
        ping: pingRef.current,
        focusReadout: focusRef.current,
        scaleReadout: scaleRef.current,
        hint: hintRef.current,
      },
      () => live.current,
      {
        onPicture: (meta, fog, focus) => {
          setPicture(meta);
          setView((v) => ({ ...v, fogColor: fog, focus }));
          setEmbed(null);
        },
        onHistory: (undo, redo) => {
          setHistory({ undo, redo });
          setHistoryTick((n) => n + 1);
        },
        onFocus: (focus) => setView((v) => ({ ...v, focus })),
        onStatus: (text, tone = "info") => setStatus({ text, tone }),
        onFallback: (reason) => setFallback(reason),
        onReady: () => setReady(true),
        onDrop: setDropping,
      },
    );
    ctl.current = c;
    // Deferred so React never sees state set synchronously inside the effect body.
    const t = window.setTimeout(() => setCanRecord(c.canRecord()), 0);
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(input|textarea|select)$/i.test(target.tagName)) return;
      const f = clipboardImage(e);
      if (f) {
        e.preventDefault();
        void c.loadFile(f);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("paste", onPaste);
      c.dispose();
      ctl.current = null;
    };
  }, []);

  useEffect(
    () => () => {
      if (estimateTimer.current) clearTimeout(estimateTimer.current);
    },
    [],
  );

  const patchView = useCallback((patch: Partial<ViewParams>) => setView((v) => ({ ...v, ...patch })), []);

  const patchEstimate = (patch: Partial<EstimateOptions>) => {
    setEstimate((e) => ({ ...e, ...patch }));
    if (estimateTimer.current) clearTimeout(estimateTimer.current);
    estimateTimer.current = setTimeout(() => ctl.current?.reestimate(), 90);
  };

  const onFiles = (files: File[]) => {
    const f = files.find((x) => x.type.startsWith("image/")) ?? files[0];
    if (f) void ctl.current?.loadFile(f);
  };

  const exportPng = async () => {
    if (!ctl.current || busy) return;
    setBusy("png");
    try {
      const blob = await ctl.current.exportPng();
      downloadBlob(blob, "depth-photo.png");
      say("PNG saved");
    } catch {
      setStatus({ text: "The PNG could not be made. Try again.", tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const exportVideo = async () => {
    if (!ctl.current || busy) return;
    setBusy("video");
    setProgress(0);
    setStatus({ text: "Recording a 6 second orbit. Keep this tab in view.", tone: "info" });
    try {
      const { blob, ext } = await ctl.current.recordOrbit(setProgress);
      downloadBlob(blob, `depth-photo-orbit.${ext}`);
      setStatus({ text: "Orbit saved. It loops cleanly.", tone: "info" });
      say(`${ext.toUpperCase()} saved`);
    } catch (err) {
      setStatus({
        text: err instanceof Error ? err.message : "Recording failed.",
        tone: "error",
      });
    } finally {
      setBusy(null);
    }
  };

  const stateKey = `${JSON.stringify(view)}|${JSON.stringify(estimate)}|${picture.name}|${historyTick}`;
  const buildEmbed = () => {
    if (!ctl.current || busy) return;
    setBusy("embed");
    // Let the button paint its busy state before the encoding work starts.
    window.setTimeout(() => {
      try {
        const out = ctl.current!.buildEmbed();
        setEmbed({ ...out, key: stateKey });
        setStatus({ text: `Embed built: ${kb(out.bytes)}, one file, works offline.`, tone: "info" });
      } catch (err) {
        setStatus({
          text: err instanceof Error ? err.message : "The embed could not be built.",
          tone: "error",
        });
      } finally {
        setBusy(null);
      }
    }, 30);
  };
  const embedStale = !!embed && embed.key !== stateKey;

  const isPhoto = picture.kind === "photo";

  const stage = (
    <div
      ref={rootRef}
      className="dp-root"
      data-tool={tool}
      data-ready={ready}
      data-drop={dropping}
      tabIndex={0}
      role="group"
      aria-label="Depth photo. Move the pointer over the picture to look around inside it. Arrow keys also move the view."
      aria-describedby="dp-help"
    >
      <canvas ref={canvasRef} className="dp-canvas" aria-hidden="true" />

      <div className="dp-chips dp-chips--tl">
        <span className="dp-chip dp-chip--name">{picture.name}</span>
        <span className="dp-chip dp-chip--note" data-kind={picture.kind}>
          {isPhoto ? "Depth estimated, approximate" : (picture.depthNote ?? "Depth built in code")}
        </span>
      </div>

      {picture.credit ? <p className="dp-credit">{picture.credit}</p> : null}

      <div className="dp-chips dp-chips--br" aria-hidden="true">
        <span className="dp-chip dp-chip--quiet" ref={scaleRef} />
        <span className="dp-chip dp-chip--quiet">
          Focus <span ref={focusRef} className="dp-num">0.58</span>
        </span>
      </div>

      <div className="dp-hint" ref={hintRef} id="dp-help" hidden={!!fallback}>
        <span className="dp-hint-fine">Move to look around. Click to focus.</span>
        <span className="dp-hint-coarse">Drag to look around. Tap to focus.</span>
      </div>

      <div ref={cursorRef} className="dp-cursor" aria-hidden="true" data-tool={tool} />
      <div ref={pingRef} className="dp-ping" aria-hidden="true" />

      <div className="dp-veil" aria-hidden={ready}>
        <span>Opening the picture</span>
      </div>
      <div className="dp-dropmask" aria-hidden="true">
        <strong>Drop to look inside</strong>
        <span>The depth is estimated, then yours to paint</span>
      </div>
      {fallback ? (
        <div className="dp-fallback" role="status">
          <strong>3D view is not running here</strong>
          {fallback} The picture is shown flat. Opening a photo and the HTML embed export still work; the
          embed needs WebGL2 on the viewer&rsquo;s side.
        </div>
      ) : null}
    </div>
  );

  const panel = (
    <>
      <Group title="Picture" hint={`${picture.w} × ${picture.h}`}>
        <Dropzone
          compact
          accept={ACCEPT}
          onFiles={onFiles}
          title="Drop or paste a photo"
          hint="JPG, PNG or WebP. Large files are scaled to 1600 px."
        />
        {isPhoto || picture.sampleId === "lake" ? (
          <Button variant="quiet" onClick={() => ctl.current?.loadSample("forest")}>
            Back to the forest road
          </Button>
        ) : null}
        {isPhoto || picture.sampleId === "forest" ? (
          <Button variant="quiet" onClick={() => ctl.current?.loadSample("lake")}>
            Try the lake, painted in code
          </Button>
        ) : null}
        <p
          className="dp-status"
          data-tone={status.tone}
          role={status.tone === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          {status.text || "The depth of this sample is modelled by hand. Paint over it with the brush."}
        </p>
      </Group>

      {isPhoto ? (
        <Group title="Depth estimate" hint="a guess">
          <p className="dp-note">
            This depth is a guess from brightness, height in the frame and local detail. It is an
            approximation, not measured depth. Paint over it wherever it is wrong.
          </p>
          <Slider
            label="Lower is nearer"
            value={estimate.vertical}
            min={0}
            max={1}
            step={0.01}
            format={(n) => n.toFixed(2)}
            onChange={(n) => patchEstimate({ vertical: n })}
          />
          <Slider
            label="Brightness"
            value={estimate.luma}
            min={-1}
            max={1}
            step={0.01}
            format={(n) => (Math.abs(n) < 0.03 ? "off" : n > 0 ? "light is near" : "dark is near")}
            onChange={(n) => patchEstimate({ luma: n })}
          />
          <Slider
            label="Sharp detail"
            value={estimate.detail}
            min={0}
            max={1}
            step={0.01}
            format={(n) => n.toFixed(2)}
            onChange={(n) => patchEstimate({ detail: n })}
          />
          <Slider
            label="Smoothness"
            value={estimate.smooth}
            min={0}
            max={1}
            step={0.01}
            format={(n) => n.toFixed(2)}
            onChange={(n) => patchEstimate({ smooth: n })}
          />
          <Toggle label="Flip near and far" checked={estimate.invert} onChange={(v) => patchEstimate({ invert: v })} />
        </Group>
      ) : null}

      <Group title="Look">
        <Slider
          label="Parallax"
          value={view.parallax}
          {...LIMITS.parallax}
          format={(n) => `${Math.round(n * 100)}%`}
          onChange={(n) => patchView({ parallax: n })}
        />
        <Slider
          label="Depth scale"
          value={view.depthScale}
          {...LIMITS.depthScale}
          format={(n) => `${n.toFixed(2)}×`}
          onChange={(n) => patchView({ depthScale: n })}
        />
        <Toggle label="Auto-orbit" checked={view.autoOrbit} onChange={(v) => patchView({ autoOrbit: v })} />
        <Toggle label="Light sweep" checked={view.lightSweep} onChange={(v) => patchView({ lightSweep: v })} />
      </Group>

      <Group title="Atmosphere">
        <Slider
          label="Focus plane"
          value={view.focus}
          {...LIMITS.focus}
          format={(n) => n.toFixed(2)}
          onChange={(n) => patchView({ focus: n })}
        />
        <Slider
          label="Depth of field"
          value={view.dof}
          {...LIMITS.dof}
          format={(n) => `${Math.round(n * 100)}%`}
          onChange={(n) => patchView({ dof: n })}
        />
        <Slider
          label="Fog"
          value={view.fog}
          {...LIMITS.fog}
          format={(n) => `${Math.round(n * 100)}%`}
          onChange={(n) => patchView({ fog: n })}
        />
        <ColorField label="Fog colour" value={view.fogColor} onChange={(v) => patchView({ fogColor: v })} />
      </Group>

      <Group title="Paint depth" hint={tool === "look" ? "pick a brush" : tool}>
        <div className="dp-tools">
          <Segmented<Tool> label="Tool" value={tool} options={TOOLS} onChange={setTool} />
        </div>
        <p className="dp-note">{TOOL_HELP[tool]}</p>
        <Slider
          label="Size"
          value={size}
          min={0}
          max={1}
          step={0.01}
          format={(n) => `${Math.round(n * 100)}`}
          onChange={setSize}
        />
        <Slider
          label="Strength"
          value={strength}
          min={0.05}
          max={1}
          step={0.01}
          format={(n) => `${Math.round(n * 100)}%`}
          onChange={setStrength}
        />
        <Toggle label="Show depth overlay" checked={overlay} onChange={setOverlay} />
        <div className="dp-row">
          <Button variant="quiet" disabled={!history.undo} onClick={() => ctl.current?.undo()}>
            Undo
          </Button>
          <Button variant="quiet" disabled={!history.redo} onClick={() => ctl.current?.redo()}>
            Redo
          </Button>
          <Button variant="ghost" disabled={!history.undo && !history.redo} onClick={() => ctl.current?.clearEdits()}>
            Clear
          </Button>
        </div>
      </Group>

      <Group title="Export">
        <ExportBar>
          <Button variant="primary" disabled={!!busy} onClick={exportPng}>
            {busy === "png" ? "Saving…" : "PNG"}
          </Button>
          <Button variant="primary" disabled={!!busy || !canRecord} onClick={exportVideo}>
            {busy === "video" ? `${Math.round(progress * 6 * 10) / 10} / 6 s` : "WebM · 6 s"}
          </Button>
          <Button variant="primary" disabled={!!busy} onClick={buildEmbed}>
            {busy === "embed" ? "Building…" : embed ? "Rebuild embed" : "HTML embed"}
          </Button>
        </ExportBar>
        {!canRecord ? <p className="dp-note">This browser cannot record video. PNG and the embed still work.</p> : null}
        {embed ? (
          <div className="dp-embed">
            <p className="dp-note" data-stale={embedStale}>
              {embedStale
                ? "Settings changed since this was built. Rebuild to include them."
                : `${kb(embed.bytes)}. One file, no network, picture and depth inside.`}
            </p>
            <CodeTabs
              tabs={[
                { id: "html", label: "embed.html", code: embed.html },
                { id: "json", label: "settings.json", code: embed.settings },
              ]}
            />
            <Button
              variant="ghost"
              onClick={() => {
                downloadText(embed.html, "depth-photo-embed.html", "text/html");
                say("Embed saved");
              }}
            >
              Download embed.html
            </Button>
          </div>
        ) : null}
      </Group>
    </>
  );

  return (
    <LabFrame
      slug="depth-photo"
      stage={stage}
      panel={panel}
      stageRatio={stageRatioFor(picture.w, picture.h)}
      toast={toast}
      footer={
        <div className="dp-how">
          <p>
            <strong>Depth map.</strong> Each pixel gets a distance from 0 to 255. The forest road&rsquo;s map
            is a model of the place: a ground plane, walls of trees and a few shapes placed by hand.
            For your own photo, the map is estimated and then yours to correct with the brush.
          </p>
          <p>
            <strong>Parallax.</strong> A ray steps through the depth map until it meets the surface, so
            near things slide further than far things. Edges are softened to avoid streaks.
          </p>
          <p>
            <strong>Honest limits.</strong> A single photo has no hidden sides. Large head turns stretch
            what the camera never saw, so the travel is kept small.
          </p>
        </div>
      }
    />
  );
}
