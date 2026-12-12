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

export type WorldId = "roaster" | "studio" | "foundry";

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
    hint: "A headline and a short deck. The first thing anyone sees.",
    defaultDuration: 1.3,
    defaultTitle: "A new opening.",
    defaultBody:
      "Say what you make in one plain sentence, then let the scroll do the rest.",
  },
  feature: {
    label: "Pinned feature",
    kicker: "Process",
    hint: "Captions separated by | become up to four beats.",
    defaultDuration: 1.6,
    defaultTitle: "One idea, three beats.",
    defaultBody: "First beat.|Second beat.|Third beat.",
  },
  gallery: {
    label: "Horizontal gallery",
    kicker: "Range",
    hint: "Cards separated by | become the horizontal set. Add a note after a middle dot: Gedeb · Ethiopia.",
    defaultDuration: 1.8,
    defaultTitle: "Three things worth showing.",
    defaultBody: "One|Two|Three",
  },
  counter: {
    label: "Counter stat",
    kicker: "In numbers",
    hint: "Start the title with a number: 3.2×, 0.4s, 27.",
    defaultDuration: 1.3,
    defaultTitle: "10×",
    defaultBody: "What the number means, in one plain sentence.",
  },
  parallax: {
    label: "Parallax layers",
    kicker: "Detail",
    hint: "A giant word, a drawing and a small card move at different rates.",
    defaultDuration: 1.5,
    defaultTitle: "Depth without noise.",
    defaultBody:
      "Three layers drift at different speeds and hold one idea in place.",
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

/**
 * What each sample site calls itself. The masthead, the hero facts and the
 * gallery count read from here, so the three worlds feel like three real
 * businesses rather than one template with a different accent.
 */
export type WorldInfo = {
  brand: string;
  sub: string;
  nav: string[];
  action: string;
  facts: string[];
  noun: string;
};

export const WORLDS: Record<WorldId, WorldInfo> = {
  roaster: {
    brand: "Calder Street",
    sub: "Roasters",
    nav: ["Coffee", "Subscriptions", "Wholesale", "Journal"],
    action: "Basket (0)",
    facts: ["Leith, Edinburgh", "Roasted Tuesdays"],
    noun: "coffees",
  },
  studio: {
    brand: "Weir & Anselm",
    sub: "Architects",
    nav: ["Work", "Studio", "Journal", "Contact"],
    action: "Commission",
    facts: ["Bristol, UK", "Established 2014"],
    noun: "houses",
  },
  foundry: {
    brand: "Saltmarsh",
    sub: "Type",
    nav: ["Typefaces", "Trial fonts", "Licensing", "Journal"],
    action: "Cart (0)",
    facts: ["Edinburgh", "Independent since 2017"],
    noun: "families",
  },
};

const ROASTER_ACCENT = "#c4501b";
const STUDIO_ACCENT = "#2c6b58";
const FOUNDRY_ACCENT = "#dcaa3a";

const Roaster_SCENES: StoryScene[] = [
  {
    id: "roaster-hero",
    kind: "hero",
    title: "Roasted on Tuesday. Posted by Thursday.",
    body: "Calder Street is two people and a twelve-kilo drum in a former bakery in Leith. We roast only what we can post within the week.",
    accent: ROASTER_ACCENT,
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "roaster-feature",
    kind: "feature",
    title: "How a Tuesday roast reaches you.",
    body: "Monday. Green coffee comes off the pallet and is sorted by hand.|Tuesday. Roasted in twelve-kilo batches and dropped at 211 degrees.|Thursday. Rested for two days, bagged and posted first class.",
    accent: ROASTER_ACCENT,
    duration: 1.7,
    easing: "smooth",
  },
  {
    id: "roaster-gallery",
    kind: "gallery",
    title: "On the shelf this month.",
    body: "Gedeb · Ethiopia, washed|La Palma · Colombia, natural|House No. 4 · Brazil and Guatemala",
    accent: ROASTER_ACCENT,
    duration: 1.8,
    easing: "smooth",
  },
  {
    id: "roaster-counter",
    kind: "counter",
    title: "84",
    body: "Points on the cupping table: the lowest score we will buy. Anything under that goes back to the importer.",
    accent: ROASTER_ACCENT,
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "roaster-parallax",
    kind: "parallax",
    title: "Small batches get our full attention.",
    body: "Twelve kilos at a time, cooled on the tray and tasted every batch. If it is flat on the cupping table, it does not go in a bag.",
    accent: ROASTER_ACCENT,
    duration: 1.5,
    easing: "smooth",
  },
  {
    id: "roaster-quote",
    kind: "quote",
    title: "The only bag on my shelf I have never had to apologise for.",
    body: "Ines Marlowe, owner of Pantry Café",
    accent: ROASTER_ACCENT,
    duration: 1.4,
    easing: "smooth",
  },
];

const Studio_SCENES: StoryScene[] = [
  {
    id: "studio-hero",
    kind: "hero",
    title: "Small buildings, drawn to the last junction.",
    body: "Weir & Anselm is a six-person architecture studio in Bristol. We design houses, studios and the odd chapel, and we draw every detail ourselves.",
    accent: STUDIO_ACCENT,
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "studio-feature",
    kind: "feature",
    title: "How a house gets drawn.",
    body: "We visit the site and talk about how you actually live.|We model at 1:50 and redraw until the plan stops arguing with itself.|We issue drawings a builder can price, then visit site every fortnight.",
    accent: STUDIO_ACCENT,
    duration: 1.7,
    easing: "smooth",
  },
  {
    id: "studio-gallery",
    kind: "gallery",
    title: "Three recent houses.",
    body: "Longbarn House · Somerset, 2024|Quarry Rooms · Bath, 2023|Chapel Studio · Stroud, 2022",
    accent: STUDIO_ACCENT,
    duration: 1.8,
    easing: "smooth",
  },
  {
    id: "studio-counter",
    kind: "counter",
    title: "14",
    body: "Buildings completed since 2014. Eleven are still lived in by the people who first commissioned them.",
    accent: STUDIO_ACCENT,
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "studio-parallax",
    kind: "parallax",
    title: "Light is the first material.",
    body: "We model the sun in every room on the shortest day of the year, then decide where the walls go.",
    accent: STUDIO_ACCENT,
    duration: 1.5,
    easing: "smooth",
  },
  {
    id: "studio-quote",
    kind: "quote",
    title: "They talked us out of an extension and into a better kitchen.",
    body: "Hannah and Dev Rao, Longbarn House",
    accent: STUDIO_ACCENT,
    duration: 1.4,
    easing: "smooth",
  },
];

const Foundry_SCENES: StoryScene[] = [
  {
    id: "foundry-hero",
    kind: "hero",
    title: "Type for people who read the small print.",
    body: "Saltmarsh is an independent type foundry in Edinburgh. Eleven families, drawn slowly, tested in real books and licensed in plain English.",
    accent: FOUNDRY_ACCENT,
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "foundry-feature",
    kind: "feature",
    title: "One family, three jobs.",
    body: "Text. A sturdy serif for long reading, set at nine to twelve point.|Display. Tighter and sharper, cut for headlines.|Mono. A companion so code can sit beside prose without embarrassment.",
    accent: FOUNDRY_ACCENT,
    duration: 1.7,
    easing: "smooth",
  },
  {
    id: "foundry-gallery",
    kind: "gallery",
    title: "Three families, available now.",
    body: "Marram Text · Serif, six styles|Tideline Display · Serif, four styles|Samphire Mono · Monospace, eight styles",
    accent: FOUNDRY_ACCENT,
    duration: 1.8,
    easing: "smooth",
  },
  {
    id: "foundry-counter",
    kind: "counter",
    title: "1,240",
    body: "Glyphs in Marram Text, including small capitals, five numeral styles and every accent we could justify.",
    accent: FOUNDRY_ACCENT,
    duration: 1.3,
    easing: "smooth",
  },
  {
    id: "foundry-parallax",
    kind: "parallax",
    title: "Details you feel before you see.",
    body: "Ink traps, optical sizes, a lowercase g that took four months. Most readers will never notice, which is the point.",
    accent: FOUNDRY_ACCENT,
    duration: 1.5,
    easing: "smooth",
  },
  {
    id: "foundry-quote",
    kind: "quote",
    title:
      "We set a four-hundred-page novel in it and nobody noticed, which is the highest praise.",
    body: "Elena Voss, art director at Lantern Press",
    accent: FOUNDRY_ACCENT,
    duration: 1.4,
    easing: "smooth",
  },
];

export const PRESETS: Record<WorldId, Preset> = {
  roaster: {
    id: "roaster",
    label: "Coffee roaster",
    name: "Calder Street Roasters",
    address: "calderstreet.coffee",
    world: "roaster",
    theme: {
      bg: "#efe6d3",
      bgAlt: "#e6dbc4",
      ink: "#261b14",
      muted: "#6b5b4d",
      surface: "#f7f1e2",
      line: "rgba(38, 27, 20, 0.22)",
      accent: ROASTER_ACCENT,
      dark: false,
    },
    scenes: Roaster_SCENES,
  },
  studio: {
    id: "studio",
    label: "Architects",
    name: "Weir & Anselm Architects",
    address: "weiranselm.studio",
    world: "studio",
    theme: {
      bg: "#e5e3dc",
      bgAlt: "#dad8cf",
      ink: "#181b1c",
      muted: "#585d5c",
      surface: "#eeece6",
      line: "rgba(24, 27, 28, 0.24)",
      accent: STUDIO_ACCENT,
      dark: false,
    },
    scenes: Studio_SCENES,
  },
  foundry: {
    id: "foundry",
    label: "Type foundry",
    name: "Saltmarsh Type",
    address: "saltmarsh.type",
    world: "foundry",
    theme: {
      bg: "#15130f",
      bgAlt: "#1d1a15",
      ink: "#f1eadb",
      muted: "#a69e8d",
      surface: "#201d17",
      line: "rgba(241, 234, 219, 0.22)",
      accent: FOUNDRY_ACCENT,
      dark: true,
    },
    scenes: Foundry_SCENES,
  },
};

export const PRESET_ORDER: WorldId[] = ["roaster", "studio", "foundry"];

/** Gallery cards are authored as "Title · note"; the note is optional. */
export function splitCard(part: string): { title: string; note: string } {
  const [title, ...rest] = part.split("·").map((piece) => piece.trim());
  return { title: title || part.trim(), note: rest.join(" · ") };
}
