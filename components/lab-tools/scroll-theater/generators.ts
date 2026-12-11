/**
 * Scroll Theater — code generators.
 *
 * The React and HTML exports share the story CSS, the escaped scene markup and
 * the same rAF runtime. Pure string work: every export is testable in node.
 */

import {
  PRESETS,
  safeColor,
  sceneText,
  themeVars,
  type StoryScene,
  type StoryTheme,
  type WorldId,
} from "./model.ts";
import { escapeAttribute, escapeHtml, renderTrack } from "./markup.ts";
import { STORY_CSS } from "./story-css.ts";

export type StoryInput = {
  scenes: StoryScene[];
  world: WorldId;
  theme: StoryTheme;
  presetName: string;
  address: string;
};

/**
 * The shared runtime, without a signature so it can be dropped into plain JS
 * (HTML export) and into a typed arrow function (React export) unchanged.
 *
 * It reads scene durations and easings from the DOM, writes --p/--e on every
 * frame, ticks counters with a spring and updates the optional scene rail.
 */
export const STORY_RUNTIME_BODY = String.raw`
  var scenes = Array.prototype.slice.call(root.querySelectorAll(".st-scene"));
  var rail = Array.prototype.slice.call(scope.querySelectorAll("[data-rail]"));
  var readout = scope.querySelector("[data-scene-readout]");
  var counters = new Map();
  var raf = 0;
  var visible = true;
  var last = 0;
  var ambient = "";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var CURVES = {
    smooth: [0.42, 0, 0.58, 1],
    snappy: [0.16, 1, 0.3, 1],
    gentle: [0.65, 0, 0.35, 1],
  };

  function bezier(x1, y1, x2, y2, x) {
    var cx = 3 * x1;
    var bx = 3 * (x2 - x1) - cx;
    var ax = 1 - cx - bx;
    var cy = 3 * y1;
    var by = 3 * (y2 - y1) - cy;
    var ay = 1 - cy - by;
    var t = x;
    for (var i = 0; i < 8; i += 1) {
      var offset = ((ax * t + bx) * t + cx) * t - x;
      if (Math.abs(offset) < 1e-5) break;
      var slope = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(slope) < 1e-6) break;
      t -= offset / slope;
    }
    if (!isFinite(t)) t = x;
    t = Math.max(0, Math.min(1, t));
    return ((ay * t + by) * t + cy) * t;
  }

  function ease(id, x) {
    var curve = CURVES[id];
    if (!curve) return x;
    return bezier(curve[0], curve[1], curve[2], curve[3], x);
  }

  function counterFor(el) {
    var state = counters.get(el);
    if (!state) {
      state = {
        value: 0,
        speed: 0,
        to: parseFloat(el.getAttribute("data-count") || "0"),
        decimals: parseInt(el.getAttribute("data-decimals") || "0", 10),
        prefix: el.getAttribute("data-prefix") || "",
        suffix: el.getAttribute("data-suffix") || "",
      };
      counters.set(el, state);
    }
    return state;
  }

  function frame(now) {
    raf = 0;
    var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    var height = root.clientHeight || 1;
    var top = root.scrollTop;
    var max = Math.max(1, root.scrollHeight - height);
    var position = top / height;
    var before = 0;
    var active = 0;
    var i;
    for (i = 0; i < scenes.length; i += 1) {
      var scene = scenes[i];
      var duration = parseFloat(scene.getAttribute("data-dur") || "1");
      var raw = Math.max(0, Math.min(1, (position - before) / duration));
      var eased = ease(scene.getAttribute("data-ease") || "smooth", raw);
      scene.style.setProperty("--p", raw.toFixed(4));
      scene.style.setProperty("--e", eased.toFixed(4));
      if (position >= before) active = i;
      if (rail[i]) {
        rail[i].style.setProperty("--p", raw.toFixed(4));
      }
      var el = scene.querySelector("[data-count]");
      if (el) {
        var state = counterFor(el);
        var target = Math.max(0, Math.min(1, (eased - 0.08) / 0.72));
        if (reduced) {
          state.value = target;
          state.speed = 0;
        } else {
          state.speed += (target - state.value) * 140 * dt;
          state.speed *= Math.exp(-18 * dt);
          state.value += state.speed * dt;
          if (!isFinite(state.value)) {
            state.value = target;
            state.speed = 0;
          }
          if (state.value < 0) {
            state.value = 0;
            state.speed = 0;
          }
        }
        var shown = state.to * Math.max(0, Math.min(1, state.value));
        var text =
          state.prefix +
          shown.toLocaleString("en-US", {
            minimumFractionDigits: state.decimals,
            maximumFractionDigits: state.decimals,
          }) +
          state.suffix;
        if (el.textContent !== text) el.textContent = text;
      }
      before += duration;
    }
    var accent = scenes[active]
      ? scenes[active].style.getPropertyValue("--st-accent")
      : "";
    if (accent && accent !== ambient) {
      ambient = accent;
      scope.style.setProperty("--st-ambient", accent);
    }
    for (i = 0; i < rail.length; i += 1) {
      var current = i === active;
      rail[i].setAttribute("aria-current", current ? "true" : "false");
      rail[i].setAttribute("data-active", current ? "true" : "false");
    }
    if (readout) {
      var nextReadout = String(active + 1).padStart(2, "0");
      if (readout.textContent !== nextReadout) {
        readout.textContent = nextReadout;
      }
    }
    var global = top / max;
    root.style.setProperty("--st-gp", global.toFixed(4));
    scope.style.setProperty("--st-gp", global.toFixed(4));
    schedule();
  }

  function schedule() {
    if (!raf && visible && !document.hidden) {
      raf = requestAnimationFrame(frame);
    }
  }

  function sync() {
    if (visible && !document.hidden) {
      schedule();
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  var observer = null;
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(
      function (entries) {
        visible = entries[0].isIntersecting;
        sync();
      },
      { threshold: 0 }
    );
    observer.observe(root);
  }

  function onVisibility() {
    sync();
  }
  document.addEventListener("visibilitychange", onVisibility);
  schedule();

  return function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (observer) observer.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
  };
`;

const REACT_RUNTIME_BODY = STORY_RUNTIME_BODY.replace(
  "function bezier(x1, y1, x2, y2, x)",
  "function bezier(x1: number, y1: number, x2: number, y2: number, x: number): number",
)
  .replace(
    "function ease(id, x)",
    "function ease(id: string, x: number): number",
  )
  .replace("function counterFor(el)", "function counterFor(el: HTMLElement)")
  .replace("function frame(now)", "function frame(now: number)")
  .replace("var CURVES = {", "var CURVES: Record<string, number[]> = {")
  .replace(
    "var observer = null;",
    "var observer: IntersectionObserver | null = null;",
  );

const REACT_RUNTIME = `
const startScrollStory = (root: HTMLElement, scope: HTMLElement): (() => void) => {${REACT_RUNTIME_BODY}};

function useScrollProgress(ref: { current: HTMLElement | null }) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    return startScrollStory(root, root);
  }, [ref]);
}
`;

function indentBlock(value: string, spaces: number): string {
  const pad = " ".repeat(spaces);
  return value
    .trim()
    .split("\n")
    .map((line) => (line.trim() ? `${pad}${line}` : ""))
    .join("\n");
}

function themeObject(theme: StoryTheme): string {
  const vars = themeVars(theme);
  const lines = Object.entries(vars).map(
    ([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`,
  );
  return `{\n${lines.join("\n")}\n} as CSSProperties`;
}

export function generateReactStory(input: StoryInput): string {
  const { scenes, world, theme, presetName } = input;
  const track = renderTrack(scenes, world, "jsx");
  const label = `${presetName}: a scroll story`;
  return `// ${presetName} — a scroll-driven product story.
// Generated by Scroll Theater. React and CSS only; no other dependencies.
//
// Drop this file into a React project, render <ScrollStory />, and scroll.
import { useEffect, useRef, type CSSProperties } from "react";

const CSS = \`${STORY_CSS}\`;

const THEME = ${themeObject(theme)};
${REACT_RUNTIME}
export default function ScrollStory() {
  const scrollRef = useRef<HTMLElement>(null);
  useScrollProgress(scrollRef);

  return (
    <>
      <style>{CSS}</style>
      <main
        className="st-story"
        ref={scrollRef}
        data-world="${world}"
        tabIndex={0}
        aria-label={${JSON.stringify(label)}}
        style={THEME}
      >
        ${indentBlock(track, 8)}
      </main>
    </>
  );
}
`;
}

export function themeStyleAttribute(theme: StoryTheme): string {
  return Object.entries(themeVars(theme))
    .map(([key, value]) => `${key}:${value}`)
    .join(";");
}

export function generateHtmlStory(input: StoryInput): string {
  const { scenes, world, theme, presetName } = input;
  const track = renderTrack(scenes, world, "html");
  const hero = scenes.length
    ? sceneText(scenes[0])
    : { title: "", body: "A scroll-driven product story." };
  const label = `${presetName}: a scroll story`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(presetName)} — a scroll story</title>
<meta name="description" content="${escapeAttribute(hero.body)}" />
<style>
${STORY_CSS}
html, body {
  height: 100%;
  margin: 0;
  background: ${safeColor(theme.bg, "#f3f0fb")};
}
body {
  overflow: hidden;
}
.st-story {
  height: 100dvh;
}
</style>
</head>
<body>
<main
  class="st-story"
  data-world="${world}"
  tabindex="0"
  aria-label="${escapeAttribute(label)}"
  style="${escapeAttribute(themeStyleAttribute(theme))}"
>
${track}
</main>
<script>
function startScrollStory(root, scope) {${STORY_RUNTIME_BODY}}

startScrollStory(document.querySelector(".st-story"), document.querySelector(".st-story"));
</script>
</body>
</html>`;
}

/**
 * DOMParser-free sanity check for the generated HTML: balanced core tags,
 * complete document, no template leakage.
 */
export function sanityCheckHtml(html: string): string[] {
  const problems: string[] = [];
  if (!/^<!doctype html>/i.test(html.trim())) problems.push("missing doctype");
  for (const tag of ["html", "head", "body", "main", "div", "section", "style", "script"]) {
    const open = (html.match(new RegExp(`<${tag}(\\s|>)`, "gi")) ?? []).length;
    const close = (html.match(new RegExp(`</${tag}>`, "gi")) ?? []).length;
    if (open !== close) {
      problems.push(`${tag}: ${open} open, ${close} close`);
    }
  }
  if (!html.includes("</html>")) problems.push("missing closing html tag");
  if (/undefined|\[object Object\]/.test(html)) {
    problems.push("generated text contains undefined or [object Object]");
  }
  return problems;
}

export function presetInput(world: WorldId): StoryInput {
  const preset = PRESETS[world];
  return {
    scenes: preset.scenes,
    world: preset.world,
    theme: preset.theme,
    presetName: preset.name,
    address: preset.address,
  };
}
