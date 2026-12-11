/**
 * Scroll Theater — the story model.
 *
 * A story is a list of scenes, each owning a range of scroll measured in
 * viewport heights. Everything here is pure data and pure functions so the
 * live stage, the React export and the HTML export all read the same model.
 */

export type SceneKind =
  | "hero"
  | "feature"
  | "gallery"
  | "counter"
  | "parallax"
  | "quote";

export type EasingId = "smooth" | "snappy" | "gentle" | "linear";

export type WorldId = "saas" | "hardware" | "portfolio";

export type StoryScene = {
  id: string;
  kind: SceneKind;
  title: string;
  body: string;
  /** One accent per scene; presets keep every scene on the same accent. */
  accent: string;
  /** Scene height in viewport heights, 0.8–3. */
  duration: number;
  easing: EasingId;
};

export type StoryTheme = {
  bg: string;
  bgAlt: string;
  ink: string;
  muted: string;
  surface: string;
  line: string;
  accent: string;
  dark: boolean;
};

export type Preset = {
  id: WorldId;
  label: string;
  name: string;
  address: string;
  world: WorldId;
  theme: StoryTheme;
  scenes: StoryScene[];
};

export type SceneKindInfo = {
  label: string;
  kicker: string;
  hint: string;
  defaultDuration: number;
  defaultTitle: string;
  defaultBody: string;
};

export const SCENE_KINDS: Record<SceneKind, SceneKindInfo> = {
  hero: {
    label: "Hero",
    kicker: "Opening",
    hint: "A headline and a deck. The first thing anyone sees.",
    defaultDuration: 1.3,
    defaultTitle: "A new opening.",
    defaultBody:
      "Say what the product is in one sentence, then let the scroll do the rest.",
  },
  feature: {
    label: "Pinned feature",
    kicker: "The product",
    hint: "Captions separated by | become up to four beats.",
    defaultDuration: 1.6,
    defaultTitle: "One idea, three beats.",
    defaultBody: "First beat.|Second beat.|Third beat.",
  },
  gallery: {
    label: "Horizontal gallery",
    kicker: "The range",
    hint: "Cards separated by | become the horizontal set.",
    defaultDuration: 1.8,
    defaultTitle: "Three things worth showing.",
    defaultBody: "One|Two|Three",
  },
  counter: {
    label: "Counter stat",
    kicker: "The proof",
    hint: "Start the title with a number: 3.2×, 0.4s, 27.",
    defaultDuration: 1.3,
    defaultTitle: "10×",
    defaultBody: "What the number means, in one plain sentence.",
  },
  parallax: {
    label: "Parallax layers",
    kicker: "The detail",
    hint: "Three layers move at different rates behind one idea.",
    defaultDuration: 1.5,
    defaultTitle: "Depth without noise.",
    defaultBody:
      "Three layers move at different speeds and hold the same idea in place.",
  },
  quote: {
    label: "Quote reveal",
    kicker: "In their words",
    hint: "The title is the quote; the body becomes the attribution.",
    defaultDuration: 1.3,
    defaultTitle: "A sentence a customer would actually say.",
    defaultBody: "Name, Role",
  },
};

export const SCENE_KIND_ORDER: SceneKind[] = [
  "hero",
  "feature",
  "gallery",
  "counter",
  "parallax",
  "quote",
];

export const EASING_OPTIONS: { value: EasingId; label: string }[] = [
  { value: "smooth", label: "Smooth" },
  { value: "snappy", label: "Snappy" },
  { value: "gentle", label: "Gentle" },
  { value: "linear", label: "Linear" },
];

export const DURATION_MIN = 0.8;
export const DURATION_MAX = 3;

export function clampDuration(value: number): number {
  if (!Number.isFinite(value)) return 1.3;
  return Math.round(Math.min(DURATION_MAX, Math.max(DURATION_MIN, value)) * 10) / 10;
}

export function isSceneKind(value: string): value is SceneKind {
  return SCENE_KIND_ORDER.includes(value as SceneKind);
}

export function isEasingId(value: string): value is EasingId {
  return EASING_OPTIONS.some((option) => option.value === value);
}

/** `<input type="color">` and the presets both produce this shape. */
export function safeColor(value: string, fallback = "#5a36d6"): string {
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
}

/** Captions and gallery cards are authored as one string, split on |. */
export function splitParts(body: string): string[] {
  return body
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);
}

/** The title is the scene's display name in the panel; trim hard for the list. */
export function sceneName(scene: StoryScene): string {
  const title = scene.title.trim();
  if (!title) return SCENE_KINDS[scene.kind].defaultTitle;
  return title.length > 52 ? `${title.slice(0, 51)}…` : title;
}

export function sceneKicker(index: number, kind: SceneKind): string {
  return `${String(index + 1).padStart(2, "0")} / ${SCENE_KINDS[kind].kicker}`;
}

export function sceneText(scene: StoryScene): { title: string; body: string } {
  return {
    title: scene.title.trim() || SCENE_KINDS[scene.kind].defaultTitle,
    body: scene.body.trim() || SCENE_KINDS[scene.kind].defaultBody,
  };
}

/**
 * Pull the countable part out of a stat title: "3.2×" counts 0 → 3.2 and keeps
 * the ×, "1,200 shipped" keeps its comma formatting and suffix.
 */
export type StatParts = {
  prefix: string;
  value: number;
  suffix: string;
  decimals: number;
};

export function parseStat(title: string): StatParts | null {
  const match = /^([^\d]*?)(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/.exec(title.trim());
  if (!match) return null;
  const numeric = match[2].replace(/,/g, "");
  const value = Number(numeric);
  if (!Number.isFinite(value)) return null;
  const dot = match[2].indexOf(".");
  return {
    prefix: match[1],
    value,
    suffix: match[3],
    decimals: dot >= 0 ? match[2].length - dot - 1 : 0,
  };
}

/** The longest word in a headline, used as the giant parallax layer. */
export function backgroundWord(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const word = (words[0] ?? "Story").toUpperCase();
  return word.slice(0, 12);
}

export function makeScene(
  kind: SceneKind,
  accent: string,
  sequence: number,
): StoryScene {
  const info = SCENE_KINDS[kind];
  return {
    id: `scene-${sequence}`,
    kind,
    title: info.defaultTitle,
    body: info.defaultBody,
    accent: safeColor(accent),
    duration: info.defaultDuration,
    easing: "smooth",
  };
}

export function cloneScenes(scenes: StoryScene[]): StoryScene[] {
  return scenes.map((scene) => ({ ...scene }));
}

export function themeVars(theme: StoryTheme): Record<string, string> {
  return {
    "--st-bg": theme.bg,
    "--st-bg-alt": theme.bgAlt,
    "--st-ink": theme.ink,
    "--st-muted": theme.muted,
    "--st-surface": theme.surface,
    "--st-line": theme.line,
    "--st-accent": theme.accent,
  };
}

const SaaS_SCENES: StoryScene[] = [
  {
    id: "saas-hero",
    kind: "hero",
    title: "Work, finally in focus.",
    body: "Lumen brings the brief, the build and the launch into one calm surface. Scroll to see how it moves.",
    accent: "#5a36d6",
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "saas-feature",
    kind: "feature",
    title: "One surface, every team.",
    body: "Briefs land in the plan.|Reviews happen in place.|Shipping writes itself.",
    accent: "#5a36d6",
    duration: 1.7,
    easing: "smooth",
  },
  {
    id: "saas-gallery",
    kind: "gallery",
    title: "A quieter kind of busy.",
    body: "Inbox|Timeline|Insights",
    accent: "#5a36d6",
    duration: 1.8,
    easing: "smooth",
  },
  {
    id: "saas-counter",
    kind: "counter",
    title: "3.2×",
    body: "Faster from first brief to shipped release, measured across 80 product teams.",
    accent: "#5a36d6",
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "saas-parallax",
    kind: "parallax",
    title: "Momentum, kept in view.",
    body: "Three layers of context follow the work: what is planned, what is moving and what is done.",
    accent: "#5a36d6",
    duration: 1.5,
    easing: "smooth",
  },
  {
    id: "saas-quote",
    kind: "quote",
    title:
      "It feels less like software and more like a room we all work in.",
    body: "Mara Chen, Head of Product at Northwind",
    accent: "#5a36d6",
    duration: 1.4,
    easing: "smooth",
  },
];

const Hardware_SCENES: StoryScene[] = [
  {
    id: "hardware-hero",
    kind: "hero",
    title: "A single line of light.",
    body: "Arc One is a desk lamp with one moving part and no visible switch. Scroll to fold it open.",
    accent: "#ff795b",
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "hardware-feature",
    kind: "feature",
    title: "Built around one gesture.",
    body: "Lift to wake.|Turn to focus.|Set it down to rest.",
    accent: "#ff795b",
    duration: 1.7,
    easing: "smooth",
  },
  {
    id: "hardware-gallery",
    kind: "gallery",
    title: "Three finishes. One silhouette.",
    body: "Graphite|Chalk|Ember",
    accent: "#ff795b",
    duration: 1.8,
    easing: "smooth",
  },
  {
    id: "hardware-counter",
    kind: "counter",
    title: "0.4s",
    body: "From resting to full brightness. No warm-up, no flicker, no menus.",
    accent: "#ff795b",
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "hardware-parallax",
    kind: "parallax",
    title: "Light that holds its place.",
    body: "A weighted base, a machined hinge and a shade that stays exactly where you leave it.",
    accent: "#ff795b",
    duration: 1.5,
    easing: "smooth",
  },
  {
    id: "hardware-quote",
    kind: "quote",
    title:
      "The first lamp I have owned that disappears when I stop thinking about it.",
    body: "Jonas Reed, Industrial Design Review",
    accent: "#ff795b",
    duration: 1.4,
    easing: "smooth",
  },
];

const Portfolio_SCENES: StoryScene[] = [
  {
    id: "portfolio-hero",
    kind: "hero",
    title: "Stories with weight.",
    body: "Field Notes is a small studio for products that need a point of view. Selected work, 2022 to 2026.",
    accent: "#b6422a",
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "portfolio-feature",
    kind: "feature",
    title: "Every project starts as a question.",
    body: "What is the one thing?|What can disappear?|What remains?",
    accent: "#b6422a",
    duration: 1.7,
    easing: "smooth",
  },
  {
    id: "portfolio-gallery",
    kind: "gallery",
    title: "Selected work, in three parts.",
    body: "Atlas|Kiln|Tide",
    accent: "#b6422a",
    duration: 1.8,
    easing: "smooth",
  },
  {
    id: "portfolio-counter",
    kind: "counter",
    title: "27",
    body: "Products shipped alongside founders who care about the details.",
    accent: "#b6422a",
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "portfolio-parallax",
    kind: "parallax",
    title: "Built slowly, on purpose.",
    body: "Research, writing and design in one room. No hand-offs, no theatre.",
    accent: "#b6422a",
    duration: 1.5,
    easing: "smooth",
  },
  {
    id: "portfolio-quote",
    kind: "quote",
    title:
      "They found the sentence we had been trying to write for two years.",
    body: "Ada Okafor, Founder of Kiln",
    accent: "#b6422a",
    duration: 1.4,
    easing: "smooth",
  },
];

export const PRESETS: Record<WorldId, Preset> = {
  saas: {
    id: "saas",
    label: "SaaS launch",
    name: "Lumen",
    address: "lumen.app/launch",
    world: "saas",
    theme: {
      bg: "#f3f0fb",
      bgAlt: "#e9e3f7",
      ink: "#191428",
      muted: "#655f79",
      surface: "#ffffff",
      line: "rgba(25, 20, 40, 0.14)",
      accent: "#5a36d6",
      dark: false,
    },
    scenes: SaaS_SCENES,
  },
  hardware: {
    id: "hardware",
    label: "Hardware product",
    name: "Arc One",
    address: "arcone.co",
    world: "hardware",
    theme: {
      bg: "#131116",
      bgAlt: "#1c1821",
      ink: "#f4efe6",
      muted: "#a8a197",
      surface: "#211d25",
      line: "rgba(244, 239, 230, 0.16)",
      accent: "#ff795b",
      dark: true,
    },
    scenes: Hardware_SCENES,
  },
  portfolio: {
    id: "portfolio",
    label: "Portfolio",
    name: "Field Notes",
    address: "fieldnotes.studio/work",
    world: "portfolio",
    theme: {
      bg: "#f1ece1",
      bgAlt: "#e7dfd0",
      ink: "#24231d",
      muted: "#71695b",
      surface: "#faf6ec",
      line: "rgba(36, 35, 29, 0.16)",
      accent: "#b6422a",
      dark: false,
    },
    scenes: Portfolio_SCENES,
  },
};

export const PRESET_ORDER: WorldId[] = ["saas", "hardware", "portfolio"];
