import type { FontAxis, FontFormat } from "./font-file.ts";
import { DEFAULT_RATIO, type ScaleConfig } from "./scale.ts";

export type FontFaceSource = {
  url: string;
  weight?: string;
  stretch?: string;
  style?: string;
};

export type FontCatalogEntry = {
  id: string;
  name: string;
  note: string;
  family: string;
  sourceUrl: string;
  format: FontFormat;
  variable: boolean;
  mono: boolean;
  weights: number[];
  faces: FontFaceSource[];
  initialAxes: Record<string, number>;
  fallbackAxes: FontAxis[];
  featuresKnown: boolean;
  license: string;
};

const BRICOLAGE_AXES: FontAxis[] = [
  { tag: "opsz", name: "Optical size", min: 12, default: 96, max: 96, flags: 0 },
  { tag: "wght", name: "Weight", min: 200, default: 800, max: 800, flags: 0 },
  { tag: "wdth", name: "Width", min: 75, default: 100, max: 100, flags: 0 },
];

const INSTRUMENT_AXES: FontAxis[] = [
  { tag: "wdth", name: "Width", min: 75, default: 100, max: 100, flags: 0 },
  { tag: "wght", name: "Weight", min: 400, default: 400, max: 700, flags: 0 },
];

export const BUILTIN_FONTS: FontCatalogEntry[] = [
  {
    id: "bricolage",
    name: "Bricolage Grotesque",
    note: "Variable grotesque with optical size, width and weight.",
    family: "Bricolage Grotesque",
    sourceUrl: "/fonts/bricolage.ttf",
    format: "truetype",
    variable: true,
    mono: false,
    weights: [],
    faces: [
      {
        url: "/fonts/bricolage.ttf",
        weight: "200 800",
        stretch: "75% 100%",
      },
    ],
    initialAxes: { wght: 560, wdth: 92, opsz: 64 },
    fallbackAxes: BRICOLAGE_AXES,
    featuresKnown: true,
    license: "OFL 1.1",
  },
  {
    id: "instrument",
    name: "Instrument Sans",
    note: "Two-axis sans with twelve stylistic sets.",
    family: "Instrument Sans",
    sourceUrl: "/fonts/instrument.ttf",
    format: "truetype",
    variable: true,
    mono: false,
    weights: [],
    faces: [
      {
        url: "/fonts/instrument.ttf",
        weight: "400 700",
        stretch: "75% 100%",
      },
    ],
    initialAxes: { wght: 520, wdth: 96 },
    fallbackAxes: INSTRUMENT_AXES,
    featuresKnown: true,
    license: "OFL 1.1",
  },
  {
    id: "apfel",
    name: "Apfel Grotezk",
    note: "Static grotesque in four weights.",
    family: "Apfel Grotezk",
    sourceUrl: "/fonts/apfel-regular.woff2",
    format: "woff2",
    variable: false,
    mono: false,
    weights: [400, 500, 700, 900],
    faces: [
      { url: "/fonts/apfel-regular.woff2", weight: "400" },
      { url: "/fonts/apfel-mittel.woff2", weight: "500" },
      { url: "/fonts/apfel-fett.woff2", weight: "700" },
      { url: "/fonts/apfel-satt.woff2", weight: "900" },
    ],
    initialAxes: {},
    fallbackAxes: [],
    featuresKnown: false,
    license: "OFL 1.1",
  },
  {
    id: "plex",
    name: "IBM Plex Mono",
    note: "Static monospace for metadata and figures.",
    family: "IBM Plex Mono",
    sourceUrl: "/fonts/plex.ttf",
    format: "truetype",
    variable: false,
    mono: true,
    weights: [400],
    faces: [{ url: "/fonts/plex.ttf", weight: "400" }],
    initialAxes: {},
    fallbackAxes: [],
    featuresKnown: true,
    license: "OFL 1.1",
  },
];

export const MAX_SPECIMEN_LENGTH = 20;
export const DEFAULT_SPECIMEN_TEXT = "Handgloves";

export const DEFAULT_SCALE: ScaleConfig = {
  baseMin: 16,
  baseMax: 18,
  ratio: DEFAULT_RATIO,
  viewportMin: 360,
  viewportMax: 1440,
  bodyLeading: 1.55,
};

export type SpecimenCase = "none" | "upper" | "lower" | "capitalize";

export const CASE_OPTIONS: { value: SpecimenCase; label: string }[] = [
  { value: "none", label: "Normal" },
  { value: "upper", label: "Upper" },
  { value: "lower", label: "Lower" },
  { value: "capitalize", label: "Title" },
];

export type FeatureInfo = {
  tag: string;
  label: string;
  note: string;
};

export const FEATURE_TOGGLES: FeatureInfo[] = [
  { tag: "kern", label: "Kerning", note: "Optical spacing between glyph pairs." },
  { tag: "liga", label: "Ligatures", note: "Standard fusions such as fi and fl." },
  { tag: "tnum", label: "Tabular", note: "Fixed-width figures for columns and tables." },
  { tag: "pnum", label: "Proportional", note: "Figures sized to their neighbours." },
  { tag: "onum", label: "Oldstyle", note: "Figures with ascenders and descenders." },
  { tag: "frac", label: "Fractions", note: "Sets fractions as a single glyph." },
  { tag: "sups", label: "Superscript", note: "Raised figures and letters." },
  { tag: "case", label: "Case forms", note: "Punctuation drawn for capitals." },
  { tag: "zero", label: "Slashed zero", note: "Separates zero from the letter O." },
  { tag: "smcp", label: "Small caps", note: "Capitals at lowercase height." },
  { tag: "ss01", label: "Stylistic 01", note: "The first stylistic set in the font." },
];

export const ARTICLE_ROLE_STEP = {
  heading: 3,
  standfirst: 1,
  body: 0,
  caption: -1,
} as const;

export type ArticleRole = keyof typeof ARTICLE_ROLE_STEP;

export const ARTICLE_COPY = {
  heading: "A scale that keeps its composure",
  standfirst:
    "Nine steps move on one curve from phone to desk. No breakpoints, no jumps.",
  body: "Each size is a clamp between two endpoints. Set a base, pick a ratio, and the rhythm follows.",
  caption:
    "Body copy sits on the selected line-height; every gap is a multiple of it.",
} as const;

export function axisDisplayName(axis: FontAxis): string {
  return axis.name || axis.tag.toUpperCase();
}

export function axisStepSize(axis: FontAxis): number {
  const range = Math.abs(axis.max - axis.min);
  if (range <= 2) return 0.01;
  if (range <= 12) return 0.1;
  if (range <= 40) return 0.5;
  return 1;
}

export function formatAxisValue(axis: FontAxis, value: number): string {
  if (axisStepSize(axis) < 1) return value.toFixed(1);
  return String(Math.round(value));
}

export function clampAxis(axis: FontAxis, value: number): number {
  if (!Number.isFinite(value)) return axis.default;
  return Math.min(axis.max, Math.max(axis.min, value));
}

export function resolveAxes(
  axes: FontAxis[],
  preferred: Record<string, number> = {},
): Record<string, number> {
  const values: Record<string, number> = {};
  for (const axis of axes) {
    const wanted = preferred[axis.tag];
    values[axis.tag] = clampAxis(axis, wanted ?? axis.default);
  }
  return values;
}

export function featureSettings(tags: string[]): string {
  if (tags.length === 0) return "normal";
  return tags.map((tag) => `"${tag}" 1`).join(", ");
}

export function fontStack(family: string, mono: boolean): string {
  const quoted = `"${family}"`;
  return mono
    ? `${quoted}, ui-monospace, "SF Mono", "Cascadia Mono", Consolas, monospace`
    : `${quoted}, ui-sans-serif, system-ui, -apple-system, sans-serif`;
}
