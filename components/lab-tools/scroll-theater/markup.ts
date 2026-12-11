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
  splitParts,
  SCENE_KINDS,
  type StoryScene,
  type WorldId,
} from "./model.ts";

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

function bars(values: number[], mode: MarkupMode): string {
  return values
    .map(
      (value) =>
        `<span ${style(mode, { "--h": `${value}%` } as Record<string, string>)}></span>`,
    )
    .join("");
}

function heroArt(world: WorldId, mode: MarkupMode): string {
  if (world === "hardware") {
    return `<div class="st-art st-art--hero st-art--hardware" aria-hidden="true">
  <span class="st-glow"></span>
  <span class="st-lamp">
    <span class="st-lamp-beam"></span>
    <span class="st-lamp-stem"></span>
    <span class="st-lamp-arm"></span>
    <span class="st-lamp-joint"></span>
    <span class="st-lamp-shade"></span>
    <span class="st-lamp-base"></span>
  </span>
  <span class="st-spec st-spec--a">Arc One</span>
  <span class="st-spec st-spec--b">Anodised aluminium</span>
</div>`;
  }

  if (world === "portfolio") {
    return `<div class="st-art st-art--hero st-art--portfolio" aria-hidden="true">
  <span class="st-glow"></span>
  <span class="st-asterisk"></span>
  <div class="st-sheet st-sheet--a">
    <span class="st-sheet-no">Field notes / 01</span>
    <p class="st-sheet-title">Make it<br />mean something.</p>
    <div class="st-sheet-lines"><span></span><span></span><span></span></div>
  </div>
  <div class="st-sheet st-sheet--b">
    <span class="st-sheet-no">Palette</span>
    <span class="st-sheet-swatch"></span>
    <div class="st-sheet-lines"><span></span><span></span></div>
  </div>
</div>`;
  }

  return `<div class="st-art st-art--hero st-art--saas" aria-hidden="true">
  <span class="st-glow"></span>
  <span class="st-orbit"></span>
  <span class="st-orbit st-orbit--2"></span>
  <div class="st-window st-window--a">
    <span class="st-win-top"><span></span><span></span><span></span></span>
    <span class="st-win-row"><i class="st-win-dot"></i><i class="st-win-line"></i></span>
    <span class="st-win-row"><i class="st-win-line short"></i><i class="st-win-line accent"></i></span>
    <span class="st-win-bars">${bars([34, 62, 46, 84, 58], mode)}</span>
  </div>
  <div class="st-window st-window--b">
    <span class="st-win-top"><span></span><span></span></span>
    <span class="st-win-row"><i class="st-win-line"></i></span>
    <span class="st-win-row"><i class="st-win-line short"></i></span>
    <span class="st-win-bars">${bars([44, 72, 52, 88], mode)}</span>
  </div>
  <span class="st-chip"><i></i>Live plan</span>
</div>`;
}

function featureArt(world: WorldId, phase: number, mode: MarkupMode): string {
  if (world === "hardware") {
    return `<div class="st-lamp-feature">
  <span class="st-lamp-beam"></span>
  <span class="st-lamp-stem"></span>
  <span class="st-lamp-arm"></span>
  <span class="st-lamp-joint"></span>
  <span class="st-lamp-shade"></span>
  <span class="st-lamp-focus"></span>
  <span class="st-lamp-base"></span>
</div>`;
  }

  if (world === "portfolio") {
    const title =
      phase === 0 ? "One thing,<br />said plainly." : phase === 1 ? "Remove<br />the rest." : "What<br />remains.";
    const body =
      phase === 0
        ? `<span class="st-spread-block"></span>`
        : phase === 1
          ? `<span class="st-spread-bars">${bars([58, 32, 86, 44, 70, 24], mode)}</span>`
          : `<span class="st-spread-grid"><span></span><span></span><span></span><span></span></span>`;
    return `<div class="st-spread">
  <span class="st-spread-no">Field notes / ${String(phase + 1).padStart(2, "0")}</span>
  <span class="st-spread-title">${title}</span>
  ${body}
  <span class="st-spread-rule"></span>
  <span class="st-spread-foot"><span>Atlas</span><span>2026</span></span>
</div>`;
  }

  if (phase === 1) {
    return `<div class="st-app st-app--review">
  <div class="st-app-side"><i></i><i></i><i></i><i></i></div>
  <div class="st-app-main">
    <div class="st-app-head"><b>Review</b><span>3 notes</span></div>
    <div class="st-app-row"><i></i><span></span><em></em></div>
    <div class="st-app-row done"><i></i><span></span><em></em></div>
    <div class="st-app-row"><i></i><span></span><em></em></div>
    <div class="st-app-row"><i></i><span></span><em></em></div>
    <div class="st-app-row done"><i></i><span></span><em></em></div>
    <div class="st-app-note"><b></b>“The second line lands better.”</div>
  </div>
</div>`;
  }

  if (phase === 2) {
    return `<div class="st-app st-app--ship">
  <div class="st-app-side"><i></i><i></i><i></i><i></i></div>
  <div class="st-app-main">
    <span class="st-ship-mark"></span>
    <p class="st-ship-title">Shipped to everyone</p>
    <p class="st-ship-sub">Release 4.2 / Tuesday</p>
    <span class="st-ship-bars"><span></span><span></span><span></span><span></span></span>
  </div>
</div>`;
  }

  return `<div class="st-app st-app--plan">
  <div class="st-app-side"><i></i><i></i><i></i><i></i></div>
  <div class="st-app-main">
    <div class="st-app-head"><b>Plan</b><span>Week 32</span></div>
    <div class="st-app-cols">
      <div class="st-app-col"><span></span><span></span><span></span><span></span></div>
      <div class="st-app-col"><span></span><span></span><span></span></div>
      <div class="st-app-col"><span></span><span></span></div>
    </div>
    <div class="st-app-row"><i></i><span></span><em></em></div>
    <div class="st-app-row done"><i></i><span></span><em></em></div>
    <div class="st-app-note"><b></b>One plan, no side threads.</div>
  </div>
</div>`;
}

function galleryArt(
  world: WorldId,
  index: number,
  label: string,
  mode: MarkupMode,
): string {
  if (world === "hardware") {
    return `<span class="st-card-lamp" aria-hidden="true">
  <span class="st-lamp-beam"></span>
  <span class="st-lamp-stem"></span>
  <span class="st-lamp-arm"></span>
  <span class="st-lamp-joint"></span>
  <span class="st-lamp-shade"></span>
  <span class="st-lamp-base"></span>
</span>`;
  }

  if (world === "portfolio") {
    const initial = (label.trim().charAt(0) || "A").toUpperCase();
    return `<span class="st-card-poster" aria-hidden="true">
  <span class="st-sheet-no">Case study / ${String(index + 1).padStart(2, "0")}</span>
  <b>${txt(mode, initial)}</b>
  <i></i><i></i>
</span>`;
  }

  if (index === 0) {
    return `<span class="st-card-window st-card-window--rows" aria-hidden="true">
  <span class="st-card-window-head"><i></i><i></i><i></i></span>
  <span class="st-card-row"><i class="st-card-avatar"></i><span class="st-card-stack"><b></b><b class="short"></b></span><em>2m</em></span>
  <span class="st-card-row is-active"><i class="st-card-avatar"></i><span class="st-card-stack"><b></b><b class="short"></b></span><em>9m</em></span>
  <span class="st-card-row"><i class="st-card-avatar"></i><span class="st-card-stack"><b></b><b class="short"></b></span><em>1h</em></span>
</span>`;
  }

  if (index === 1) {
    return `<span class="st-card-window st-card-window--timeline" aria-hidden="true">
  <span class="st-card-window-head"><i></i><i></i><i></i></span>
  <span class="st-card-timeline">
    <span class="st-card-node"><i></i><b></b><em>09:00</em></span>
    <span class="st-card-node is-active"><i></i><b></b><em>11:30</em></span>
    <span class="st-card-node"><i></i><b></b><em>14:00</em></span>
  </span>
</span>`;
  }

  return `<span class="st-card-window st-card-window--chart" aria-hidden="true">
  <span class="st-card-window-head"><i></i><i></i><i></i></span>
  <span class="st-card-stat"><b>84%</b><span>Weekly focus</span></span>
  <span class="st-card-window-chart">${bars([38, 66, 48, 88, 58, 74, 52], mode)}</span>
</span>`;
}

function counterMarkup(scene: StoryScene, index: number, mode: MarkupMode): string {
  const { title, body } = sceneText(scene);
  const stat = parseStat(title);
  const attrs = stat
    ? `data-count="${stat.value}" data-decimals="${stat.decimals}" ${attr(
        mode,
        "data-prefix",
        stat.prefix,
      )} ${attr(mode, "data-suffix", stat.suffix)}`
    : "";
  return `<section class="st-scene st-scene--counter" data-kind="counter" data-dur="${scene.duration.toFixed(1)}" data-ease="${scene.easing}" ${style(mode, { "--st-dur": scene.duration, "--st-accent": safeColor(scene.accent) })}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    <div class="st-content st-counter">
      <p class="st-kicker">${txt(mode, sceneKicker(index, "counter"))}</p>
      <span class="st-counter-ring" aria-hidden="true"><span class="st-counter-ticks"></span></span>
      <h2 class="st-count" ${attr(mode, "aria-label", title)}>
        <span class="st-count-value" aria-hidden="true" ${attrs}>${txt(mode, title)}</span>
      </h2>
      <p class="st-deck">${txt(mode, body)}</p>
      <div class="st-counter-foot" aria-hidden="true"><span></span><span></span><span></span></div>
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
  return `<section class="st-scene st-scene--hero" data-kind="hero" data-dur="${scene.duration.toFixed(1)}" data-ease="${scene.easing}" ${style(mode, { "--st-dur": scene.duration, "--st-accent": safeColor(scene.accent) })}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    ${heroArt(world, mode)}
    <div class="st-content st-hero">
      <div class="st-hero-copy">
        <p class="st-kicker">${txt(mode, sceneKicker(index, "hero"))}</p>
        <h1 class="st-h1">${txt(mode, title)}</h1>
        <p class="st-deck">${txt(mode, body)}</p>
        <div class="st-meta"><span>A scroll story</span><span>${count} scenes</span></div>
      </div>
    </div>
    <div class="st-cue" aria-hidden="true"><span></span>Scroll</div>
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
  return `<section class="st-scene st-scene--feature" data-kind="feature" data-dur="${scene.duration.toFixed(1)}" data-ease="${scene.easing}" ${style(mode, { "--st-dur": scene.duration, "--st-accent": safeColor(scene.accent) })}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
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
    .map(
      (label, i) => `<article class="st-gallery-card st-gallery-card--${i}" ${style(mode, { "--i": i })}>
        <div class="st-gallery-art">
          ${galleryArt(world, i, label, mode)}
          <span class="st-gallery-num">${String(i + 1).padStart(2, "0")}</span>
        </div>
        <div class="st-gallery-meta">
          <h3>${txt(mode, label)}</h3>
          <span>No. ${String(i + 1).padStart(2, "0")}</span>
        </div>
      </article>`,
    )
    .join("");
  return `<section class="st-scene st-scene--gallery" data-kind="gallery" data-dur="${scene.duration.toFixed(1)}" data-ease="${scene.easing}" ${style(mode, { "--st-dur": scene.duration, "--st-accent": safeColor(scene.accent) })}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    <div class="st-content st-gallery">
      <div class="st-gallery-head">
        <div>
          <p class="st-kicker">${txt(mode, sceneKicker(index, "gallery"))}</p>
          <h2 class="st-h2">${txt(mode, title)}</h2>
        </div>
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
  mode: MarkupMode,
): string {
  const { title, body } = sceneText(scene);
  const word = backgroundWord(title);
  return `<section class="st-scene st-scene--parallax" data-kind="parallax" data-dur="${scene.duration.toFixed(1)}" data-ease="${scene.easing}" ${style(mode, { "--st-dur": scene.duration, "--st-accent": safeColor(scene.accent) })}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
    <div class="st-content st-parallax">
      <div class="st-parallax-layers" aria-hidden="true">
        <div class="st-layer st-layer--far"><span class="st-layer-word">${txt(mode, word)}</span></div>
        <div class="st-layer st-layer--mid"><span class="st-ring"></span><span class="st-ring st-ring--small"></span></div>
        <div class="st-layer st-layer--near">
          <div class="st-note">
            <span class="st-note-top"><span>Context / 03</span><i></i></span>
            <span class="st-note-line"></span>
            <span class="st-note-line short"></span>
            <span class="st-note-chart">${bars([34, 58, 42, 78, 52, 88, 64], mode)}</span>
          </div>
        </div>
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
  return `<section class="st-scene st-scene--quote" data-kind="quote" data-dur="${scene.duration.toFixed(1)}" data-ease="${scene.easing}" ${style(mode, { "--st-dur": scene.duration, "--st-accent": safeColor(scene.accent) })}>
  <div class="st-pin">
    <div class="st-bg" aria-hidden="true"></div>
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
      return counterMarkup(scene, index, mode);
    case "parallax":
      return parallaxMarkup(scene, index, mode);
    case "quote":
      return quoteMarkup(scene, index, mode);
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
