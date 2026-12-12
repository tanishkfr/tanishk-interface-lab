/**
 * Scroll Theater — scene markup.
 *
 * One builder emits both the live stage's HTML and the JSX used by the React
 * export, so the two can never drift. All user text is escaped at the boundary:
 * HTML gets entities, JSX gets JSON string expressions.
 */

import {
  backgroundWord,
  parseStat,
  safeColor,
  sceneKicker,
  sceneText,
  splitCard,
  splitParts,
  SCENE_KINDS,
  WORLDS,
  type StoryScene,
  type WorldId,
} from "./model.ts";
import {
  featureArt,
  galleryArt,
  heroArt,
  parallaxMid,
  parallaxNote,
} from "./art.ts";

export type MarkupMode = "html" | "jsx";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/\n/g, " ");
}

/** A dynamic text node: HTML-escaped, or a JSX expression with a JSON string. */
function txt(mode: MarkupMode, value: string): string {
  return mode === "html" ? escapeHtml(value) : `{${JSON.stringify(value)}}`;
}

/** A dynamic string attribute. */
function attr(mode: MarkupMode, name: string, value: string): string {
  return mode === "html"
    ? `${name}="${escapeAttribute(value)}"`
    : `${name}={${JSON.stringify(value)}}`;
}

type StyleValue = string | number;

function style(mode: MarkupMode, vars: Record<string, StyleValue>): string {
  const entries = Object.entries(vars);
  if (mode === "html") {
    return `style="${entries.map(([key, value]) => `${key}:${value}`).join(";")}"`;
  }
  return `style={{ ${entries
    .map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`)
    .join(", ")} } as CSSProperties}`;
}

function sceneAttrs(scene: StoryScene, kind: string, mode: MarkupMode): string {
  return `class="st-scene st-scene--${kind}" data-kind="${kind}" data-dur="${scene.duration.toFixed(1)}" data-ease="${scene.easing}" ${style(mode, { "--st-dur": scene.duration, "--st-accent": safeColor(scene.accent) })}`;
}

/** The site's own header, repeated inside every scene so each wipe carries it. */
function masthead(world: WorldId, mode: MarkupMode): string {
  const info = WORLDS[world];
  const nav = info.nav
    .map((item) => `<span>${txt(mode, item)}</span>`)
    .join("");
  return `<header class="st-masthead" aria-hidden="true">
      <span class="st-brand">${txt(mode, info.brand)}<small>${txt(mode, info.sub)}</small></span>
      <span class="st-nav">${nav}<span class="st-nav-action">${txt(mode, info.action)}</span></span>
    </header>`;
}

function counterMarkup(
  scene: StoryScene,
  index: number,
  world: WorldId,
  mode: MarkupMode,
): string {
  const { title, body } = sceneText(scene);
  const stat = parseStat(title);
  const attrs = stat
    ? `data-count="${stat.value}" data-decimals="${stat.decimals}" ${attr(
        mode,
        "data-prefix",
        stat.prefix,
      )} ${attr(mode, "data-suffix", stat.suffix)}`
    : "";
  return `<section ${sceneAttrs(scene, "counter", mode)}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    ${masthead(world, mode)}
    <div class="st-content st-counter">
      <p class="st-kicker">${txt(mode, sceneKicker(index, "counter"))}</p>
      <h2 class="st-count" ${attr(mode, "aria-label", title)}>
        <span class="st-count-value" aria-hidden="true" ${attrs}>${txt(mode, title)}</span>
      </h2>
      <div class="st-counter-foot">
        <span class="st-counter-rule" aria-hidden="true"></span>
        <p class="st-deck">${txt(mode, body)}</p>
      </div>
    </div>
  </div>
</section>`;
}

function heroMarkup(
  scene: StoryScene,
  index: number,
  count: number,
  world: WorldId,
  mode: MarkupMode,
): string {
  const { title, body } = sceneText(scene);
  const facts = WORLDS[world].facts
    .map((fact) => `<span>${txt(mode, fact)}</span>`)
    .join("");
  void count;
  return `<section ${sceneAttrs(scene, "hero", mode)}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    ${masthead(world, mode)}
    ${heroArt(world, mode)}
    <div class="st-content st-hero">
      <div class="st-hero-copy">
        <p class="st-kicker">${txt(mode, sceneKicker(index, "hero"))}</p>
        <div class="st-hero-main">
          <h1 class="st-h1">${txt(mode, title)}</h1>
          <p class="st-deck">${txt(mode, body)}</p>
          <p class="st-meta">${facts}</p>
        </div>
      </div>
    </div>
  </div>
</section>`;
}

function featureMarkup(
  scene: StoryScene,
  index: number,
  world: WorldId,
  mode: MarkupMode,
): string {
  const { title, body } = sceneText(scene);
  const captions = (splitParts(body).length ? splitParts(body) : [body]).slice(
    0,
    4,
  );
  const count = Math.max(1, captions.length);
  const centers =
    count === 1
      ? [0.5]
      : count === 2
        ? [0.2, 0.8]
        : captions.map((_, i) => i / (count - 1));
  const window = count === 2 ? 0.5 : 0.3;
  const items = captions
    .map(
      (caption, i) => `<li class="st-feature-item" ${style(mode, {
        "--i": i,
        "--n": count,
        "--at": centers[i],
        "--w": window,
      })}>
        <span class="st-feature-num">${String(i + 1).padStart(2, "0")}</span>
        <p>${txt(mode, caption)}</p>
      </li>`,
    )
    .join("");
  const phases = captions
    .map(
      (_, i) => `<div class="st-feature-phase st-feature-phase--${world} st-feature-phase--${i}" ${style(
        mode,
        { "--i": i, "--n": count, "--at": centers[i], "--w": window },
      )}>${featureArt(world, i, mode)}</div>`,
    )
    .join("");
  return `<section ${sceneAttrs(scene, "feature", mode)}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    ${masthead(world, mode)}
    <div class="st-content st-feature">
      <div class="st-feature-copy">
        <p class="st-kicker">${txt(mode, sceneKicker(index, "feature"))}</p>
        <h2 class="st-h2">${txt(mode, title)}</h2>
        <ol class="st-feature-list">${items}</ol>
      </div>
      <div class="st-feature-visual" aria-hidden="true">${phases}</div>
    </div>
  </div>
</section>`;
}

function galleryMarkup(
  scene: StoryScene,
  index: number,
  world: WorldId,
  mode: MarkupMode,
): string {
  const { title, body } = sceneText(scene);
  const labels = splitParts(body).length ? splitParts(body) : [title];
  const count = Math.max(1, labels.length);
  const cards = labels
    .map((label, i) => {
      const card = splitCard(label);
      return `<article class="st-gallery-card" ${style(mode, { "--i": i })}>
        <div class="st-gallery-art">
          ${galleryArt(world, i, card.title, mode)}
          <span class="st-gallery-num">${String(i + 1).padStart(2, "0")}</span>
        </div>
        <div class="st-gallery-meta">
          <h3>${txt(mode, card.title)}</h3>
          <span>${txt(mode, card.note || `No. ${String(i + 1).padStart(2, "0")}`)}</span>
        </div>
      </article>`;
    })
    .join("");
  const noun = `${count} ${WORLDS[world].noun}`;
  return `<section ${sceneAttrs(scene, "gallery", mode)}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    ${masthead(world, mode)}
    <div class="st-content st-gallery">
      <div class="st-gallery-head">
        <div>
          <p class="st-kicker">${txt(mode, sceneKicker(index, "gallery"))}</p>
          <h2 class="st-h2">${txt(mode, title)}</h2>
        </div>
        <p class="st-gallery-count" aria-hidden="true">${txt(mode, noun)}</p>
      </div>
      <div class="st-gallery-viewport">
        <div class="st-gallery-track" ${style(mode, {
          "--st-count": count,
        })}>${cards}</div>
      </div>
      <div class="st-gallery-progress" aria-hidden="true"><span></span></div>
    </div>
  </div>
</section>`;
}

function parallaxMarkup(
  scene: StoryScene,
  index: number,
  world: WorldId,
  mode: MarkupMode,
): string {
  const { title, body } = sceneText(scene);
  const word = backgroundWord(title);
  return `<section ${sceneAttrs(scene, "parallax", mode)}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    ${masthead(world, mode)}
    <div class="st-content st-parallax">
      <div class="st-parallax-layers" aria-hidden="true">
        <div class="st-layer st-layer--far"><span class="st-layer-word">${txt(mode, word)}</span></div>
        <div class="st-layer st-layer--mid">${parallaxMid(world)}</div>
        <div class="st-layer st-layer--near">${parallaxNote(world, mode)}</div>
      </div>
      <div class="st-parallax-copy">
        <p class="st-kicker">${txt(mode, sceneKicker(index, "parallax"))}</p>
        <h2 class="st-h2">${txt(mode, title)}</h2>
        <p class="st-deck">${txt(mode, body)}</p>
      </div>
    </div>
  </div>
</section>`;
}

function quoteMarkup(
  scene: StoryScene,
  index: number,
  world: WorldId,
  mode: MarkupMode,
): string {
  const { title, body } = sceneText(scene);
  const words = title.split(/\s+/).filter(Boolean);
  const separator = mode === "jsx" ? '{" "}' : " ";
  const wordMarkup = words
    .map(
      (word, i) => `<span class="st-word" ${style(mode, { "--i": i })}>
        <span class="st-word-base">${txt(mode, word)}</span>
        <span class="st-word-lit" aria-hidden="true">${txt(mode, word)}</span>
      </span>`,
    )
    .join(separator);
  const attribution = body.replace(/^[—–-]\s*/, "");
  return `<section ${sceneAttrs(scene, "quote", mode)}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    ${masthead(world, mode)}
    <div class="st-content st-quote">
      <p class="st-kicker">${txt(mode, sceneKicker(index, "quote"))}</p>
      <span class="st-quote-mark" aria-hidden="true">“</span>
      <blockquote class="st-quote-text">
        <p ${style(mode, { "--st-n": words.length })}>${wordMarkup}</p>
      </blockquote>
      <p class="st-attribution">${txt(mode, attribution)}</p>
    </div>
  </div>
</section>`;
}

export function renderScene(
  scene: StoryScene,
  index: number,
  count: number,
  world: WorldId,
  mode: MarkupMode,
): string {
  switch (scene.kind) {
    case "hero":
      return heroMarkup(scene, index, count, world, mode);
    case "feature":
      return featureMarkup(scene, index, world, mode);
    case "gallery":
      return galleryMarkup(scene, index, world, mode);
    case "counter":
      return counterMarkup(scene, index, world, mode);
    case "parallax":
      return parallaxMarkup(scene, index, world, mode);
    case "quote":
      return quoteMarkup(scene, index, world, mode);
    default: {
      const unknown = SCENE_KINDS.hero;
      return `<section class="st-scene" data-kind="hero"><div class="st-pin"><div class="st-content st-hero"><h1 class="st-h1">${txt(
        mode,
        unknown.defaultTitle,
      )}</h1></div></div></section>`;
    }
  }
}

/** Inner track only — the live stage injects this inside its own scroller. */
export function renderTrack(
  scenes: StoryScene[],
  world: WorldId,
  mode: MarkupMode = "html",
): string {
  const total =
    scenes.reduce(
      (sum, scene) => sum + Math.max(0.01, Number(scene.duration) || 1),
      0,
    ) + 1;
  const track = `<div class="st-track" ${style(mode, {
    "--st-total": total.toFixed(2),
  })}><div class="st-pin-stack">${scenes
    .map((scene, index) => renderScene(scene, index, scenes.length, world, mode))
    .join("")}</div></div>`;
  return mode === "jsx" ? track.replace(/\bclass="/g, 'className="') : track;
}
