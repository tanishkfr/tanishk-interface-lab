import test from "node:test";
import assert from "node:assert/strict";
import {
  PRESETS,
  PRESET_ORDER,
  backgroundWord,
  clampDuration,
  parseStat,
  safeColor,
  sceneName,
  sceneText,
  splitCard,
  splitParts,
  themeVars,
  WORLDS,
  type StoryScene,
} from "../components/lab-tools/scroll-theater/model.ts";
import {
  activeSceneIndex,
  clamp01,
  counterProgress,
  easeProgress,
  formatCount,
  globalProgress,
  sceneProgress,
  sceneRanges,
  springStep,
  totalDuration,
} from "../components/lab-tools/scroll-theater/progress.ts";
import {
  escapeHtml,
  renderTrack,
} from "../components/lab-tools/scroll-theater/markup.ts";
import {
  generateHtmlStory,
  generateReactStory,
  presetInput,
  sanityCheckHtml,
} from "../components/lab-tools/scroll-theater/generators.ts";

const close = (actual: number, expected: number, epsilon = 1e-6) =>
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${actual} is not within ${epsilon} of ${expected}`,
  );

test("every preset is a complete six-scene story on one accent", () => {
  assert.deepEqual(PRESET_ORDER, ["roaster", "studio", "foundry"]);
  for (const id of PRESET_ORDER) {
    const preset = PRESETS[id];
    assert.equal(preset.id, id);
    assert.equal(preset.world, id);
    assert.equal(preset.scenes.length, 6, `${id} scene count`);
    assert.equal(preset.scenes[0].kind, "hero");
    assert.equal(preset.scenes[5].kind, "quote");
    assert.equal(new Set(preset.scenes.map((scene) => scene.id)).size, 6);
    for (const scene of preset.scenes) {
      assert.equal(scene.accent, preset.theme.accent);
      assert.match(scene.accent, /^#[0-9a-f]{6}$/);
      assert.ok(scene.duration >= 0.8 && scene.duration <= 3);
      assert.ok(scene.title.trim().length > 0);
      assert.ok(scene.body.trim().length > 0);
      assert.ok(["smooth", "snappy", "gentle", "linear"].includes(scene.easing));
    }
  }
});

test("scene ranges, progress and the last scene's reachable end", () => {
  const ranges = sceneRanges([1, 2, 1.5]);
  assert.equal(totalDuration([1, 2, 1.5]), 4.5);
  assert.deepEqual(
    ranges.map((range) => [range.start, range.end]),
    [
      [0, 1],
      [1, 3],
      [3, 4.5],
    ],
  );
  close(sceneProgress(ranges[1], 150, 100), 0.25);
  close(sceneProgress(ranges[1], 0, 100), 0);
  close(sceneProgress(ranges[1], 400, 100), 1);
  close(globalProgress(50, 450, 100), 0.5 / 3.5);
  assert.equal(activeSceneIndex(ranges, 0, 100), 0);
  assert.equal(activeSceneIndex(ranges, 120, 100), 1);
  assert.equal(activeSceneIndex(ranges, 400, 100), 2);
});

test("the final scene reaches full progress at the bottom of the track", () => {
  const durations = [1.3, 1.4];
  const ranges = sceneRanges(durations);
  const total = totalDuration(durations);
  // The track adds one viewport of tail, so the scrollable distance is total.
  close(sceneProgress(ranges[1], ranges[1].start * 100, 100), 0);
  close(sceneProgress(ranges[1], total * 100, 100), 1);
  assert.equal(clamp01(-2), 0);
  assert.equal(clamp01(4), 1);
});

test("easing curves keep their endpoints and stay monotonic", () => {
  for (const id of ["smooth", "snappy", "gentle", "linear"] as const) {
    close(easeProgress(id, 0), 0);
    close(easeProgress(id, 1), 1);
    let previous = -1;
    for (let i = 0; i <= 40; i += 1) {
      const value = easeProgress(id, i / 40);
      assert.ok(value >= previous - 1e-9, `${id} went backwards at ${i}`);
      assert.ok(value >= 0 && value <= 1);
      previous = value;
    }
  }
  assert.ok(easeProgress("snappy", 0.2) > 0.2);
  assert.ok(easeProgress("gentle", 0.2) < 0.2);
  close(easeProgress("smooth", 0.5), 0.5, 0.03);
  close(easeProgress("linear", 0.37), 0.37);
});

test("the counter spring settles on target without exploding", () => {
  let state = { value: 0, velocity: 0 };
  for (let i = 0; i < 240; i += 1) {
    state = springStep(state, 1, 1 / 60);
  }
  close(state.value, 1, 0.002);
  assert.ok(Math.abs(state.velocity) < 0.01);
  assert.ok(state.value <= 1.05 && state.value >= 0);
  assert.ok(counterProgress(0) === 0);
  assert.ok(counterProgress(0.5) > 0 && counterProgress(0.5) < 1);
  assert.equal(counterProgress(1), 1);
});

test("stat titles split into prefix, number, decimals and suffix", () => {
  assert.deepEqual(parseStat("3.2×"), {
    prefix: "",
    value: 3.2,
    suffix: "×",
    decimals: 1,
  });
  assert.deepEqual(parseStat("0.4s"), {
    prefix: "",
    value: 0.4,
    suffix: "s",
    decimals: 1,
  });
  assert.deepEqual(parseStat("27"), {
    prefix: "",
    value: 27,
    suffix: "",
    decimals: 0,
  });
  assert.deepEqual(parseStat("1,200 shipped"), {
    prefix: "",
    value: 1200,
    suffix: " shipped",
    decimals: 0,
  });
  assert.deepEqual(parseStat("$40m"), {
    prefix: "$",
    value: 40,
    suffix: "m",
    decimals: 0,
  });
  assert.equal(parseStat("No number here"), null);
  assert.equal(formatCount(1200, 0), "1,200");
  assert.equal(formatCount(3.2, 1), "3.2");
  assert.equal(formatCount(0, 2), "0.00");
});

test("scene text helpers keep the UI honest", () => {
  assert.deepEqual(splitParts("One | Two|  |Three "), ["One", "Two", "Three"]);
  assert.equal(clampDuration(9), 3);
  assert.equal(clampDuration(0.1), 0.8);
  assert.equal(clampDuration(Number.NaN), 1.3);
  assert.equal(safeColor("#ABCDEF"), "#abcdef");
  assert.equal(safeColor("red"), "#5a36d6");
  assert.equal(backgroundWord("Small batches get our full attention."), "ATTENTION");
  assert.ok(backgroundWord("Extraordinarily long headline").length <= 12);
  const scene: StoryScene = {
    ...PRESETS.roaster.scenes[0],
    title: "",
    body: "",
  };
  assert.equal(sceneText(scene).title, "A new opening.");
  assert.ok(sceneName(scene).length > 0);
  assert.equal(Object.keys(themeVars(PRESETS.roaster.theme)).length, 7);
});

test("every preset renders all scenes, escaped, as balanced HTML", () => {
  for (const id of PRESET_ORDER) {
    const input = presetInput(id);
    const html = generateHtmlStory(input);
    assert.deepEqual(sanityCheckHtml(html), [], `${id} sanity`);
    assert.match(html, /^<!doctype html>/);
    assert.ok(html.includes(`data-world="${id}"`));
    assert.ok(html.includes("startScrollStory"));
    assert.equal((html.match(/<section /g) ?? []).length, 6);
    for (const scene of input.scenes) {
      if (scene.kind === "quote") {
        for (const word of scene.title.split(/\s+/).filter(Boolean)) {
          assert.ok(
            html.includes(escapeHtml(word)),
            `${id} quote is missing “${word}”`,
          );
        }
      } else {
        assert.ok(
          html.includes(escapeHtml(scene.title)),
          `${id} is missing “${scene.title}”`,
        );
      }
      for (const part of splitParts(scene.body)) {
        if (scene.kind === "gallery") {
          const card = splitCard(part);
          assert.ok(html.includes(escapeHtml(card.title)), `${id} missing ${card.title}`);
          if (card.note) {
            assert.ok(html.includes(escapeHtml(card.note)), `${id} missing ${card.note}`);
          }
        } else {
          assert.ok(html.includes(escapeHtml(part)), `${id} missing ${part}`);
        }
      }
    }
    if (id === "roaster") {
      assert.ok(html.includes('data-count="84"'));
    }
    if (id === "foundry") {
      assert.ok(html.includes('data-count="1240"'));
    }
  }
});

test("generated HTML survives hostile scene copy", () => {
  const input = presetInput("studio");
  const hostile: StoryScene = {
    ...input.scenes[0],
    id: "hostile",
    title: '</script><script>alert("x")</script>',
    body: 'A & B < C "quoted"',
  };
  const html = generateHtmlStory({
    ...input,
    scenes: [hostile, ...input.scenes.slice(1)],
  });
  assert.ok(!html.includes("</script><script>alert"));
  assert.ok(html.includes("&lt;/script&gt;"));
  assert.ok(html.includes("A &amp; B &lt; C &quot;quoted&quot;"));
  assert.deepEqual(sanityCheckHtml(html), []);
});

test("the React export is a self-contained typed component", () => {
  for (const id of PRESET_ORDER) {
    const input = presetInput(id);
    const code = generateReactStory(input);
    assert.ok(code.includes('from "react"'));
    assert.ok(code.includes("export default function ScrollStory()"));
    assert.ok(code.includes("function useScrollProgress"));
    assert.ok(code.includes("const startScrollStory ="));
    assert.ok(code.includes("const CSS = `"));
    assert.ok(code.includes("className=\"st-story\""));
    assert.ok(code.includes(`data-world="${id}"`));
    assert.ok(code.includes("as CSSProperties"));
    assert.ok(!code.includes(' class="'));
    assert.ok(code.includes("className=\"st-track\""));
    for (const scene of input.scenes) {
      if (scene.kind === "quote") {
        for (const word of scene.title.split(/\s+/).filter(Boolean)) {
          assert.ok(
            code.includes(JSON.stringify(word)),
            `${id} React quote missing “${word}”`,
          );
        }
      } else {
        assert.ok(
          code.includes(JSON.stringify(scene.title)),
          `${id} React missing “${scene.title}”`,
        );
      }
    }
    assert.ok(!code.includes("undefined"));
    assert.ok(!code.includes("[object Object]"));
  }
});

test("renderTrack marks every scene for the runtime", () => {
  const track = renderTrack(PRESETS.studio.scenes, "studio");
  assert.equal((track.match(/data-dur="/g) ?? []).length, 6);
  assert.equal((track.match(/data-ease="/g) ?? []).length, 6);
  assert.equal((track.match(/<section /g) ?? []).length, 6);
  assert.ok(track.includes("--st-accent:#2c6b58"));
  assert.ok(track.includes('data-count="14"'));
  assert.ok(track.includes("st-gallery-track"));
  assert.ok(track.includes("--st-count:3"));
  assert.ok(track.includes("st-pin-stack"));
  assert.ok(track.includes("--st-total:"));
});

test("the HTML sanity check catches broken documents", () => {
  assert.ok(sanityCheckHtml("<div>nope</div>").includes("missing doctype"));
  const broken =
    "<!doctype html><html><head><style></style></head><body><div></body></html>";
  const problems = sanityCheckHtml(broken);
  assert.ok(problems.some((problem) => problem.startsWith("div:")));
  assert.deepEqual(sanityCheckHtml("<!doctype html><html></html>"), []);
});

test("an empty story still generates a complete document", () => {
  const input = presetInput("roaster");
  const html = generateHtmlStory({ ...input, scenes: [] });
  assert.deepEqual(sanityCheckHtml(html), []);
  assert.ok(html.includes("A scroll-driven product story."));
  assert.equal((html.match(/<section /g) ?? []).length, 0);
});
