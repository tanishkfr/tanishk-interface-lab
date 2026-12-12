"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import {
  activeSceneIndex,
  clamp01,
  counterProgress,
  easeProgress,
  formatCount,
  globalProgress,
  sceneRanges,
  springStep,
} from "./progress.ts";
import {
  isEasingId,
  sceneName,
  themeVars,
  type StoryScene,
  type StoryTheme,
  type WorldId,
} from "./model.ts";
import { renderTrack } from "./markup.ts";
import { STORY_CSS } from "./story-css.ts";

type StageProps = {
  scenes: StoryScene[];
  world: WorldId;
  theme: StoryTheme;
  presetName: string;
  address: string;
  reduced: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  say: (message: string) => void;
};

type CounterState = {
  value: number;
  velocity: number;
  to: number;
  decimals: number;
  prefix: string;
  suffix: string;
};

function counterState(el: HTMLElement): CounterState {
  return {
    value: 0,
    velocity: 0,
    to: Number(el.dataset.count) || 0,
    decimals: Number(el.dataset.decimals) || 0,
    prefix: el.dataset.prefix ?? "",
    suffix: el.dataset.suffix ?? "",
  };
}

function padScene(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export function StoryStage({
  scenes,
  world,
  theme,
  presetName,
  address,
  reduced,
  scrollRef,
  say,
}: StageProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);
  const playRaf = useRef(0);
  const playingRef = useRef(false);
  const [playing, setPlaying] = useState(false);

  const trackHtml = useMemo(
    () =>
      // The page frame already owns the <h1>; exports keep theirs.
      renderTrack(scenes, world, "html").replace(/<h1(\s)/g, "<h2$1").replace(/<\/h1>/g, "</h2>"),
    [scenes, world],
  );

  const storyStyle = useMemo(
    () =>
      ({
        height: "100%",
      }) as CSSProperties,
    [],
  );

  const frameStyle = useMemo(
    () => themeVars(theme) as CSSProperties,
    [theme],
  );

  const stopPlayback = useCallback(() => {
    if (!playingRef.current && !playRaf.current) return;
    playingRef.current = false;
    setPlaying(false);
    if (playRaf.current) {
      cancelAnimationFrame(playRaf.current);
      playRaf.current = 0;
    }
  }, []);

  /** rAF loop: read scroll, write --p/--e, tick counters, update the rail. */
  useEffect(() => {
    const root = scrollRef.current;
    const frame = frameRef.current;
    const stage = stageRef.current;
    if (!root || !frame) return;

    let raf = 0;
    let visible = true;
    let last = performance.now();
    let ambient = "";
    const sceneEls = Array.from(root.querySelectorAll<HTMLElement>(".st-scene"));
    const ranges = sceneRanges(
      sceneEls.map((el) => Number(el.dataset.dur) || 1),
    );
    const railEls = Array.from(
      frame.querySelectorAll<HTMLElement>("[data-rail]"),
    );
    const readout = readoutRef.current;
    const counters = new Map<HTMLElement, CounterState>();

    const paint = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const height = root.clientHeight || 1;
      const top = root.scrollTop;
      const active = activeSceneIndex(ranges, top, height);
      const global = globalProgress(top, root.scrollHeight, height);

      sceneEls.forEach((scene, index) => {
        const range = ranges[index];
        if (!range) return;
        const raw = clamp01((top / height - range.start) / range.duration);
        const easing = scene.dataset.ease ?? "smooth";
        const eased = easeProgress(
          isEasingId(easing) ? easing : "smooth",
          raw,
        );
        scene.style.setProperty("--p", raw.toFixed(4));
        scene.style.setProperty("--e", eased.toFixed(4));

        const railButton = railEls[index];
        if (railButton) {
          railButton.style.setProperty("--p", raw.toFixed(4));
          railButton.dataset.active =
            index === active ? "true" : "false";
          railButton.setAttribute(
            "aria-current",
            index === active ? "true" : "false",
          );
        }

        const count = scene.querySelector<HTMLElement>("[data-count]");
        if (count) {
          let state = counters.get(count);
          if (!state) {
            state = counterState(count);
            counters.set(count, state);
          }
          const target = counterProgress(eased);
          if (reduced) {
            state.value = target;
            state.velocity = 0;
          } else {
            const next = springStep(state, target, dt);
            state.value = next.value;
            state.velocity = next.velocity;
          }
          const shown = state.to * Math.max(0, Math.min(1, state.value));
          const nextText = `${state.prefix}${formatCount(shown, state.decimals)}${state.suffix}`;
          if (count.textContent !== nextText) count.textContent = nextText;
        }

        if (index === active) {
          const accent = scene.style.getPropertyValue("--st-accent");
          if (accent && accent !== ambient) {
            ambient = accent;
            stage?.style.setProperty("--st-ambient", accent);
          }
        }
      });

      if (readout) {
        const nextReadout = padScene(active);
        if (readout.textContent !== nextReadout) {
          readout.textContent = nextReadout;
        }
      }
      root.style.setProperty("--st-gp", global.toFixed(4));
      frame.style.setProperty("--st-gp", global.toFixed(4));
      schedule();
    };

    const schedule = () => {
      if (!raf && visible && !document.hidden) {
        raf = requestAnimationFrame(paint);
      }
    };

    const sync = () => {
      if (visible && !document.hidden) {
        schedule();
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              visible = entries[0].isIntersecting;
              sync();
            },
            { threshold: 0 },
          );
    observer?.observe(root);

    const onVisibility = () => sync();
    document.addEventListener("visibilitychange", onVisibility);
    schedule();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [scrollRef, scenes, reduced]);

  /** Interrupt autoplay the moment the visitor takes over. */
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const interrupt = () => {
      if (playingRef.current) {
        stopPlayback();
        say("Story paused");
      }
    };
    root.addEventListener("wheel", interrupt, { passive: true });
    root.addEventListener("touchstart", interrupt, { passive: true });
    root.addEventListener("pointerdown", interrupt);
    root.addEventListener("keydown", interrupt);
    return () => {
      root.removeEventListener("wheel", interrupt);
      root.removeEventListener("touchstart", interrupt);
      root.removeEventListener("pointerdown", interrupt);
      root.removeEventListener("keydown", interrupt);
    };
  }, [scrollRef, say, stopPlayback]);

  useEffect(
    () => () => {
      playingRef.current = false;
      if (playRaf.current) cancelAnimationFrame(playRaf.current);
    },
    [],
  );

  const jumpTo = useCallback(
    (index: number) => {
      const root = scrollRef.current;
      if (!root) return;
      stopPlayback();
      const target = scenes[index];
      const start = scenes
        .slice(0, Math.max(0, index))
        .reduce((sum, scene) => sum + scene.duration, 0);
      const leadIn = target ? target.duration * 0.08 : 0;
      root.scrollTo({
        top: (start + leadIn) * root.clientHeight,
        behavior: reduced ? "auto" : "smooth",
      });
    },
    [reduced, scenes, scrollRef, stopPlayback],
  );

  const togglePlay = useCallback(() => {
    if (playingRef.current) {
      stopPlayback();
      say("Story paused");
      return;
    }
    const root = scrollRef.current;
    if (!root) return;
    const max = Math.max(0, root.scrollHeight - root.clientHeight);
    if (reduced) {
      const atEnd = root.scrollTop >= max - 4;
      root.scrollTop = atEnd ? 0 : max;
      say(atEnd ? "Back to the opening" : "Jumped to the end");
      return;
    }
    if (root.scrollTop >= max - 4) root.scrollTop = 0;
    const from = root.scrollTop;
    const distance = max - from;
    if (distance < 8) return;
    const duration = Math.min(
      14000,
      Math.max(3200, (distance / root.clientHeight) * 900),
    );
    const started = performance.now();
    playingRef.current = true;
    setPlaying(true);
    say("Playing the story");
    const step = (now: number) => {
      playRaf.current = 0;
      if (!playingRef.current) return;
      const t = Math.min(1, (now - started) / duration);
      const eased =
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      root.scrollTop = from + distance * eased;
      if (t < 1) {
        playRaf.current = requestAnimationFrame(step);
      } else {
        playingRef.current = false;
        setPlaying(false);
      }
    };
    playRaf.current = requestAnimationFrame(step);
  }, [reduced, scrollRef, say, stopPlayback]);

  return (
    <div className="stx-stage" ref={stageRef}>
      <style>{STORY_CSS}</style>
      <div
        className="stx-frame"
        ref={frameRef}
        data-theme={theme.dark ? "dark" : "light"}
        style={frameStyle}
      >
        <div className="stx-chrome">
          <span className="stx-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="stx-url">
            <span className="stx-lock" aria-hidden="true" />
            <span>{address}</span>
          </span>
          <span className="stx-count" aria-hidden="true">
            <span ref={readoutRef} data-scene-readout>
              01
            </span>
            <span className="stx-count-total">
              / {String(scenes.length).padStart(2, "0")}
            </span>
          </span>
          <button
            type="button"
            className="stx-play"
            onClick={togglePlay}
            aria-label={playing ? "Pause story" : "Play story"}
          >
            <span
              className={`stx-play-icon${playing ? " is-pause" : ""}`}
              aria-hidden="true"
            />
            <span>{playing ? "Pause" : "Play"}</span>
          </button>
        </div>
        <div className="stx-viewport">
          <div
            className="st-story stx-story"
            ref={scrollRef}
            data-world={world}
            style={storyStyle}
            tabIndex={0}
            role="region"
            aria-label={`${presetName} story preview. Scroll inside this frame to play it.`}
            dangerouslySetInnerHTML={{ __html: trackHtml }}
          />
          <nav className="stx-rail" aria-label="Jump to a scene">
            {scenes.map((scene, index) => (
              <button
                key={scene.id}
                type="button"
                data-rail={index}
                className="stx-rail-btn"
                style={{ flexGrow: Math.max(0.4, scene.duration) }}
                aria-label={`Scene ${index + 1}: ${sceneName(scene)}`}
                onClick={() => jumpTo(index)}
              >
                <span className="stx-rail-num" aria-hidden="true">
                  {padScene(index)}
                </span>
                <span className="stx-rail-track" aria-hidden="true">
                  <span className="stx-rail-fill" />
                </span>
              </button>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
}
