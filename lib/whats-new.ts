/**
 * WHAT'S NEW — the Lab's release ledger.
 *
 * The strip above the masthead renders the newest batch in this list. Adding
 * something to the site means adding one entry here with today's date; the
 * strip updates itself. Never edit the banner component to announce a release.
 *
 * One entry per thing added:
 *
 *   {
 *     id: "undo-window",              // stable, lowercase, unique
 *     added: "2026-12-02",            // the day it shipped
 *     kind: "Component",              // Component | Tool | Experiment | Software | Skill
 *     name: "Undo Window",            // shown only when it is the sole addition
 *     href: "/experiments/undo-window",
 *     cta: "Open the component",
 *     version: "v0.2",                // optional, solo additions only
 *     note: "One line that earns the click.", // optional, solo additions only
 *   }
 *
 * Entries that share an `added` date are one batch. A single entry is
 * announced by name; two or more are counted by kind — "5 new components",
 * or "2 components + 1 tool" for two kinds. Three or more kinds collapse to
 * "14 new things" so the strip stays one line. The link goes to the strongest
 * kind's section; batch members are never listed one by one. Keep entries
 * newest first; the earlier entry wins a tie on the same date.
 */
export const ADDITION_KINDS = [
  "Component",
  "Tool",
  "Experiment",
  "Software",
  "Skill",
] as const;

export type AdditionKind = (typeof ADDITION_KINDS)[number];

export type LabAddition = {
  /** Stable key; also what a future "dismissed" record would remember. */
  id: string;
  /** ISO calendar date (YYYY-MM-DD). */
  added: string;
  kind: AdditionKind;
  name: string;
  href: string;
  cta: string;
  /** Version of a solo release, e.g. "v0.2.0 beta". */
  version?: string;
  /** One line that earns the click; solo releases only. */
  note?: string;
};

export type LabAnnouncement = {
  id: string;
  name: string;
  href: string;
  cta: string;
  version?: string;
  note?: string;
};

type KindCopy = {
  one: string;
  many: string;
  section: { href: string; cta: string };
};

const KIND_COPY: Record<AdditionKind, KindCopy> = {
  Component: {
    one: "component",
    many: "components",
    section: { href: "/components", cta: "Browse the components" },
  },
  Tool: {
    one: "tool",
    many: "tools",
    section: { href: "/tools", cta: "See the tools" },
  },
  Experiment: {
    one: "experiment",
    many: "experiments",
    section: { href: "/experiments", cta: "See the experiments" },
  },
  Skill: {
    one: "agent skill",
    many: "agent skills",
    section: { href: "/skills", cta: "Browse the skills" },
  },
  Software: {
    one: "software release",
    many: "software releases",
    section: { href: "/software", cta: "See the software" },
  },
};

export const additions: LabAddition[] = [
  {
    id: "magnetic-dock",
    added: "2026-12-18",
    kind: "Component",
    name: "Magnetic Dock",
    href: "/experiments/magnetic-dock",
    cta: "Open the component",
  },
  {
    id: "keycap-button",
    added: "2026-12-18",
    kind: "Component",
    name: "Keycap Button",
    href: "/experiments/keycap-button",
    cta: "Open the component",
  },
  {
    id: "status-pill",
    added: "2026-12-18",
    kind: "Component",
    name: "Status Pill",
    href: "/experiments/status-pill",
    cta: "Open the component",
  },
  {
    id: "scramble-text",
    added: "2026-12-18",
    kind: "Component",
    name: "Scramble Text",
    href: "/experiments/scramble-text",
    cta: "Open the component",
  },
  {
    id: "spotlight-cards",
    added: "2026-12-18",
    kind: "Component",
    name: "Spotlight Cards",
    href: "/experiments/spotlight-cards",
    cta: "Open the component",
  },
  {
    id: "velocity-marquee",
    added: "2026-12-18",
    kind: "Component",
    name: "Velocity Marquee",
    href: "/experiments/velocity-marquee",
    cta: "Open the component",
  },
  {
    id: "fan-stack",
    added: "2026-12-18",
    kind: "Component",
    name: "Fan Stack",
    href: "/experiments/fan-stack",
    cta: "Open the component",
  },
  {
    id: "radial-menu",
    added: "2026-12-18",
    kind: "Component",
    name: "Radial Menu",
    href: "/experiments/radial-menu",
    cta: "Open the component",
  },
  {
    id: "exploded-view-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Exploded View",
    href: "/play/exploded-view",
    cta: "Open the experiment",
  },
  {
    id: "ascii-maker-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "ASCII Maker",
    href: "/play/ascii-maker",
    cta: "Open the experiment",
  },
  {
    id: "thought-matrix-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Thought Matrix",
    href: "/play/thought-matrix",
    cta: "Open the experiment",
  },
  {
    id: "data-sculpt-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Data Sculpt",
    href: "/play/data-sculpt",
    cta: "Open the experiment",
  },
  {
    id: "liquid-glass-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Liquid Glass",
    href: "/play/liquid-glass",
    cta: "Open the experiment",
  },
  {
    id: "ink-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Ink",
    href: "/play/ink",
    cta: "Open the experiment",
  },
  {
    id: "particle-portrait-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Particle Portrait",
    href: "/play/particle-portrait",
    cta: "Open the experiment",
  },
  {
    id: "audio-terrain-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Audio Terrain",
    href: "/play/audio-terrain",
    cta: "Open the experiment",
  },
  {
    id: "kinetic-type-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Kinetic Type",
    href: "/play/kinetic-type",
    cta: "Open the experiment",
  },
  {
    id: "scroll-theater-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Scroll Theater",
    href: "/play/scroll-theater",
    cta: "Open the experiment",
  },
  {
    id: "depth-photo-1-0",
    added: "2026-12-12",
    kind: "Experiment",
    name: "Depth Photo",
    href: "/play/depth-photo",
    cta: "Open the experiment",
  },
  {
    id: "motion-bench-1-0",
    added: "2026-12-12",
    kind: "Tool",
    name: "Motion Bench",
    href: "/play/motion-bench",
    cta: "Open the tool",
  },
  {
    id: "gradient-studio-1-0",
    added: "2026-12-12",
    kind: "Tool",
    name: "Gradient Studio",
    href: "/play/gradient-studio",
    cta: "Open the tool",
  },
  {
    id: "type-lab-1-0",
    added: "2026-12-12",
    kind: "Tool",
    name: "Type Lab",
    href: "/play/type-lab",
    cta: "Open the tool",
  },
  {
    id: "palette-forge-1-0",
    added: "2026-12-12",
    kind: "Tool",
    name: "Palette Forge",
    href: "/play/palette-forge",
    cta: "Open the tool",
  },
  {
    id: "mockup-stage-1-0",
    added: "2026-12-12",
    kind: "Tool",
    name: "Mockup Stage",
    href: "/play/mockup-stage",
    cta: "Open the tool",
  },
  {
    id: "surface-lab-1-0",
    added: "2026-12-12",
    kind: "Tool",
    name: "Surface Lab",
    href: "/play/surface-lab",
    cta: "Open the tool",
  },
  {
    id: "lab-skills-1-0",
    added: "2026-12-12",
    kind: "Skill",
    name: "Lab Skills",
    href: "/skills",
    cta: "Browse the skills",
  },
  {
    id: "fix-storage-windows-0-2",
    added: "2026-11-25",
    kind: "Software",
    name: "fix-storage — Windows",
    version: "v0.2.0 beta",
    note: "Your disk called. It has notes.",
    href: "/software/fix-storage",
    cta: "Read the build notes",
  },
  {
    id: "continuity-tabs",
    added: "2026-11-21",
    kind: "Component",
    name: "Continuity Tabs",
    href: "/experiments/continuity-tabs",
    cta: "Open the component",
  },
  {
    id: "chapter-rail",
    added: "2026-11-21",
    kind: "Component",
    name: "Chapter Rail",
    href: "/experiments/chapter-rail",
    cta: "Open the component",
  },
  {
    id: "reflow-grid",
    added: "2026-11-21",
    kind: "Component",
    name: "Reflow Grid",
    href: "/experiments/reflow-grid",
    cta: "Open the component",
  },
  {
    id: "spring-disclosure",
    added: "2026-11-21",
    kind: "Component",
    name: "Spring Disclosure",
    href: "/experiments/spring-disclosure",
    cta: "Open the component",
  },
  {
    id: "quiet-status-stack",
    added: "2026-11-21",
    kind: "Component",
    name: "Quiet Status Stack",
    href: "/experiments/quiet-status-stack",
    cta: "Open the component",
  },
  {
    id: "liquid-segmented",
    added: "2026-11-21",
    kind: "Component",
    name: "Liquid Segmented Control",
    href: "/experiments/liquid-segmented",
    cta: "Open the component",
  },
  {
    id: "edge-reveal",
    added: "2026-11-21",
    kind: "Component",
    name: "Edge Reveal",
    href: "/experiments/edge-reveal",
    cta: "Open the component",
  },
  {
    id: "number-drift",
    added: "2026-11-21",
    kind: "Component",
    name: "Number Drift",
    href: "/experiments/number-drift",
    cta: "Open the component",
  },
  {
    id: "shared-moment-gallery",
    added: "2026-11-21",
    kind: "Component",
    name: "Shared Moment Gallery",
    href: "/experiments/shared-moment-gallery",
    cta: "Open the component",
  },
  {
    id: "lightfield-surface",
    added: "2026-11-21",
    kind: "Component",
    name: "Lightfield Surface",
    href: "/experiments/lightfield-surface",
    cta: "Open the component",
  },
  {
    id: "afterclick-0-1",
    added: "2026-11-21",
    kind: "Software",
    name: "AFTERCLICK",
    version: "v0.1.0",
    note: "An interface flight recorder, with a Studio to read it.",
    href: "/software/afterclick",
    cta: "Read the build notes",
  },
];

/** Everything added on the newest date; the announcement is their batch. */
export function newestBatch(
  entries: readonly LabAddition[],
): LabAddition[] {
  const newest = entries.reduce(
    (latest, entry) => (entry.added > latest ? entry.added : latest),
    "",
  );
  return entries.filter((entry) => entry.added === newest);
}

export type AdditionGroup = { kind: AdditionKind; count: number };

/** Counts by kind, strongest first; ties follow ADDITION_KINDS order. */
export function groupAdditions(
  batch: readonly LabAddition[],
): AdditionGroup[] {
  const counts = new Map<AdditionKind, number>();
  for (const entry of batch) {
    counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        ADDITION_KINDS.indexOf(a.kind) - ADDITION_KINDS.indexOf(b.kind),
    );
}

/**
 * "5 new components"; two kinds read "2 components + 1 tool"; three or more
 * kinds collapse to one total so the strip stays a single line.
 */
export function describeGroups(groups: readonly AdditionGroup[]): string {
  const singleKind = groups.length === 1;
  if (!singleKind && groups.length > 2) {
    const total = groups.reduce((sum, group) => sum + group.count, 0);
    return `${total} new things`;
  }
  return groups
    .map(({ kind, count }) => {
      const copy = KIND_COPY[kind];
      const label = count === 1 ? copy.one : copy.many;
      return singleKind ? `${count} new ${label}` : `${count} ${label}`;
    })
    .join(" + ");
}

/**
 * The one thing the strip should say: a solo addition by name, a batch by
 * count. Returns undefined only when the ledger is empty.
 */
export function announcementFor(
  entries: readonly LabAddition[],
): LabAnnouncement | undefined {
  const batch = newestBatch(entries);
  if (batch.length === 0) return undefined;

  if (batch.length === 1) {
    const [entry] = batch;
    return {
      id: entry.id,
      name: entry.name,
      href: entry.href,
      cta: entry.cta,
      version: entry.version,
      note: entry.note,
    };
  }

  const groups = groupAdditions(batch);
  const primary = groups[0];
  const section = KIND_COPY[primary.kind].section;
  return {
    id: `batch-${batch[0].added}`,
    name: describeGroups(groups),
    href: section.href,
    cta: section.cta,
  };
}

export const latestAnnouncement = announcementFor(additions);
