"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  Button,
  CodeTabs,
  ColorField,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Select,
  Slider,
  copyText,
  downloadText,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import "./scroll-theater.css";
import {
  EASING_OPTIONS,
  PRESET_ORDER,
  PRESETS,
  SCENE_KINDS,
  SCENE_KIND_ORDER,
  clampDuration,
  cloneScenes,
  isSceneKind,
  makeScene,
  sceneName,
  type EasingId,
  type SceneKind,
  type StoryScene,
  type WorldId,
} from "./model.ts";
import { StoryStage } from "./stage.tsx";
import { generateHtmlStory, generateReactStory } from "./generators.ts";

function pad(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export default function ScrollTheater() {
  const [presetId, setPresetId] = useState<WorldId>("roaster");
  const [scenes, setScenes] = useState<StoryScene[]>(() =>
    cloneScenes(PRESETS.roaster.scenes),
  );
  const [selectedId, setSelectedId] = useState("roaster-hero");
  const [addKind, setAddKind] = useState<SceneKind>("feature");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [exportScenes, setExportScenes] = useState<StoryScene[]>(scenes);
  const sequence = useRef(100);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [toast, say] = useToast();
  const reduced = useReducedMotion();

  useEffect(() => {
    const timer = setTimeout(() => setExportScenes(scenes), 220);
    return () => clearTimeout(timer);
  }, [scenes]);

  const preset = PRESETS[presetId];
  const selected = scenes.find((scene) => scene.id === selectedId) ?? scenes[0];
  const selectedIndex = selected
    ? scenes.findIndex((scene) => scene.id === selected.id)
    : 0;

  const loadPreset = useCallback(
    (nextId: WorldId) => {
      if (nextId === presetId) return;
      const next = PRESETS[nextId];
      const nextScenes = cloneScenes(next.scenes);
      setPresetId(nextId);
      setScenes(nextScenes);
      setExportScenes(nextScenes);
      setSelectedId(nextScenes[0].id);
      scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
      say(`${next.label} loaded`);
    },
    [presetId, say],
  );

  const updateScene = useCallback(
    (id: string, patch: Partial<StoryScene>) => {
      setScenes((prev) =>
        prev.map((scene) => (scene.id === id ? { ...scene, ...patch } : scene)),
      );
    },
    [],
  );

  const addScene = useCallback(() => {
    const scene = makeScene(addKind, preset.theme.accent, ++sequence.current);
    const start = scenes.reduce((sum, item) => sum + item.duration, 0);
    setScenes((prev) => [...prev, scene]);
    setSelectedId(scene.id);
    say(`${SCENE_KINDS[addKind].label} added`);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const root = scrollRef.current;
        if (!root) return;
        root.scrollTo({
          top: (start + scene.duration * 0.08) * root.clientHeight,
          behavior: reduced ? "auto" : "smooth",
        });
      }),
    );
  }, [addKind, preset.theme.accent, reduced, say, scenes]);

  const removeScene = useCallback(
    (id: string) => {
      if (scenes.length <= 1) return;
      const index = scenes.findIndex((scene) => scene.id === id);
      if (index < 0) return;
      const next = scenes.filter((scene) => scene.id !== id);
      setScenes(next);
      if (selectedId === id) {
        setSelectedId(next[Math.max(0, index - 1)].id);
      }
      say("Scene removed");
    },
    [say, scenes, selectedId],
  );

  const moveScene = useCallback((id: string, delta: number) => {
    setScenes((prev) => {
      const index = prev.findIndex((scene) => scene.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }, []);

  const reorder = useCallback((from: number, to: number) => {
    setScenes((prev) => {
      if (
        from === to ||
        from < 0 ||
        to < 0 ||
        from >= prev.length ||
        to >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }, []);

  const onDragStart = useCallback(
    (event: DragEvent<HTMLSpanElement>, index: number) => {
      setDragIndex(index);
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(index));
    },
    [],
  );

  const onDrop = useCallback(
    (event: DragEvent<HTMLLIElement>, index: number) => {
      event.preventDefault();
      if (dragIndex !== null) reorder(dragIndex, index);
      setDragIndex(null);
      setDropIndex(null);
    },
    [dragIndex, reorder],
  );

  const onRowKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
      if (!event.altKey) return;
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      moveScene(scenes[index].id, event.key === "ArrowUp" ? -1 : 1);
      setSelectedId(scenes[index].id);
    },
    [moveScene, scenes],
  );

  const reactCode = useMemo(
    () =>
      generateReactStory({
        scenes: exportScenes,
        world: preset.world,
        theme: preset.theme,
        presetName: preset.name,
        address: preset.address,
      }),
    [exportScenes, preset],
  );

  const htmlCode = useMemo(
    () =>
      generateHtmlStory({
        scenes: exportScenes,
        world: preset.world,
        theme: preset.theme,
        presetName: preset.name,
        address: preset.address,
      }),
    [exportScenes, preset],
  );

  if (!selected) return null;

  const editorHint = SCENE_KINDS[selected.kind].hint;

  const panel = (
    <>
      <Group title="Story preset" hint={preset.name}>
        <div className="stx-preset">
          <Segmented<WorldId>
            label="Preset"
            value={presetId}
            options={PRESET_ORDER.map((id) => ({
              value: id,
              label: PRESETS[id].label,
            }))}
            onChange={loadPreset}
          />
        </div>
        <p className="stx-note">
          Switching a preset replaces the scene list. Edit every scene after
          that, including its accent.
        </p>
      </Group>

      <Group title="Scenes" hint={`${scenes.length} in order`}>
        <ol className="stx-scenes">
          {scenes.map((scene, index) => (
            <li
              key={scene.id}
              className="stx-scene-row"
              data-selected={scene.id === selected.id ? "true" : "false"}
              data-drop={dropIndex === index && dragIndex !== index ? "true" : "false"}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDropIndex(index);
              }}
              onDrop={(event) => onDrop(event, index)}
            >
              <span
                className="stx-drag"
                aria-hidden="true"
                draggable
                onDragStart={(event) => onDragStart(event, index)}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDropIndex(null);
                }}
              >
                <i />
                <i />
                <i />
              </span>
              <button
                type="button"
                className="stx-scene-select"
                aria-pressed={scene.id === selected.id}
                onClick={() => setSelectedId(scene.id)}
                onKeyDown={(event) => onRowKeyDown(event, index)}
              >
                <span className="stx-scene-index">{pad(index)}</span>
                <span className="stx-scene-label">
                  <span>{SCENE_KINDS[scene.kind].label}</span>
                  <strong>{sceneName(scene)}</strong>
                </span>
              </button>
              <span className="stx-scene-actions">
                <button
                  type="button"
                  className="stx-icon-btn"
                  aria-label={`Move ${sceneName(scene)} up`}
                  disabled={index === 0}
                  onClick={() => {
                    moveScene(scene.id, -1);
                    setSelectedId(scene.id);
                  }}
                >
                  <span aria-hidden="true">↑</span>
                </button>
                <button
                  type="button"
                  className="stx-icon-btn"
                  aria-label={`Move ${sceneName(scene)} down`}
                  disabled={index === scenes.length - 1}
                  onClick={() => {
                    moveScene(scene.id, 1);
                    setSelectedId(scene.id);
                  }}
                >
                  <span aria-hidden="true">↓</span>
                </button>
                <button
                  type="button"
                  className="stx-icon-btn stx-icon-btn--remove"
                  aria-label={`Remove ${sceneName(scene)}`}
                  disabled={scenes.length <= 1}
                  onClick={() => removeScene(scene.id)}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </span>
            </li>
          ))}
        </ol>
        <div className="stx-add">
          <Select<SceneKind>
            label="Add a scene"
            value={addKind}
            options={SCENE_KIND_ORDER.map((kind) => ({
              value: kind,
              label: SCENE_KINDS[kind].label,
            }))}
            onChange={(value) => {
              if (isSceneKind(value)) setAddKind(value);
            }}
          />
          <Button variant="ghost" onClick={addScene}>
            Add scene
          </Button>
        </div>
        <p className="stx-note">
          Drag the grip to reorder, or use the arrow buttons. Focus a scene and
          press Alt with an arrow key to move it from the keyboard.
        </p>
      </Group>

      <Group
        title={`Scene ${pad(selectedIndex)} · ${SCENE_KINDS[selected.kind].label}`}
        hint="live"
      >
        <label className="stx-field" htmlFor="stx-scene-title">
          <span>Title</span>
          <input
            id="stx-scene-title"
            value={selected.title}
            maxLength={120}
            onChange={(event) =>
              updateScene(selected.id, { title: event.target.value })
            }
            spellCheck={false}
          />
        </label>
        <label className="stx-field" htmlFor="stx-scene-body">
          <span>Text</span>
          <textarea
            id="stx-scene-body"
            rows={3}
            value={selected.body}
            maxLength={400}
            onChange={(event) =>
              updateScene(selected.id, { body: event.target.value })
            }
            spellCheck={false}
          />
        </label>
        <p className="stx-hint">{editorHint}</p>
        <ColorField
          label="Accent"
          value={selected.accent}
          onChange={(accent) => updateScene(selected.id, { accent })}
        />
        <Select<EasingId>
          label="Easing"
          value={selected.easing}
          options={EASING_OPTIONS}
          onChange={(easing) => updateScene(selected.id, { easing })}
        />
        <Slider
          label="Scene length"
          value={selected.duration}
          min={0.8}
          max={3}
          step={0.1}
          unit="× viewport"
          format={(value) => value.toFixed(1)}
          onChange={(duration) =>
            updateScene(selected.id, { duration: clampDuration(duration) })
          }
        />
      </Group>

      <Group title="Export" hint="self-contained">
        <CodeTabs
          tabs={[
            { id: "react", label: "React", code: reactCode },
            { id: "html", label: "HTML", code: htmlCode },
          ]}
        />
        <ExportBar>
          <Button
            onClick={() =>
              downloadText(
                htmlCode,
                `${presetId}-scroll-story.html`,
                "text/html",
              )
            }
          >
            Download .html
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              if (await copyText(reactCode)) say("React component copied");
              else say("Copy was blocked by the browser");
            }}
          >
            Copy React
          </Button>
          <Button
            variant="quiet"
            onClick={async () => {
              if (await copyText(htmlCode)) say("HTML copied");
              else say("Copy was blocked by the browser");
            }}
          >
            Copy HTML
          </Button>
        </ExportBar>
        <p className="stx-note">
          The React file needs only React. The HTML file opens on its own in a
          browser. Both use the same CSS and scroll runtime as the stage.
        </p>
      </Group>
    </>
  );

  return (
    <LabFrame
      slug="scroll-theater"
      stageTone="light"
      stage={
        <StoryStage
          scenes={scenes}
          world={preset.world}
          theme={preset.theme}
          presetName={preset.name}
          address={preset.address}
          reduced={reduced}
          scrollRef={scrollRef}
          say={say}
        />
      }
      panel={panel}
      toast={toast}
    />
  );
}
