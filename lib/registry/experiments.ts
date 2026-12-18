import type { Experiment, PreviewControl } from "./types.ts";
import { CATEGORIES } from "./types.ts";

/**
 * THE EXPERIMENT REGISTRY — the single source of truth.
 *
 * Every record here flows to three places: the home catalog, the
 * /experiments/[slug] page, and the shadcn-compatible registry item
 * served from /r/[slug].json. If an experiment exists, it exists
 * here first.
 */

export const experiments: Experiment[] = [
  {
    slug: "scrub-number",
    name: "Scrub Number",
    tagline: "Drag for a feeling. Type for precision.",
    summary:
      "A compact controlled number field with a horizontal drag handle, direct numeric input and keyboard adjustments. Useful for creative tools, layout inspectors and parameter panels.",
    category: "Input",
    tags: ["number", "drag", "precision", "keyboard"],
    status: "stable",
    tech: ["React", "Pointer Events", "CSS"],
    dependencies: [],
    files: [
      {
        path: "components/lab/scrub-number/scrub-number.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/scrub-number/scrub-number.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "step",
          label: "Size increment",
          options: [
            { value: "1", label: "One" },
            { value: "5", label: "Five" },
            { value: "10", label: "Ten" },
          ],
        },
      ],
      defaults: { step: "1" },
      hint: "Drag the arrow handles, type a number, or focus a handle and use arrow keys.",
    },
    props: [
      {
        name: "value",
        type: "number",
        description: "Controlled numeric value.",
      },
      {
        name: "onChange",
        type: "(value: number) => void",
        description: "Receives the finite, rounded and clamped value.",
      },
      {
        name: "label",
        type: "string",
        description: "Visible and accessible field label.",
      },
      {
        name: "min",
        type: "number",
        default: "0",
        description: "Lower bound.",
      },
      {
        name: "max",
        type: "number",
        default: "100",
        description: "Upper bound.",
      },
      {
        name: "step",
        type: "number",
        default: "1",
        description: "Positive increment; invalid increments fall back to one.",
      },
    ],
    accessibility: [
      "A native labeled number input provides direct entry and native numeric semantics.",
      "The drag handle is a focusable button: arrow keys adjust, Shift multiplies keyboard steps, and Home/End reach the bounds.",
      "Pointer capture ends on release or cancellation; horizontal touch dragging is limited to the handle.",
      "No animation is required for operation.",
    ],
    usage: `"use client";
import { useState } from "react";
import { ScrubNumber } from "@/components/lab/scrub-number/scrub-number";

export function SizeField() {
  const [value, setValue] = useState(48);
  return <ScrubNumber label="Size" value={value} onChange={setValue} min={12} max={120} />;
}`,
    demoNote:
      "The controls change the actual size, corner radius and rotation of a local specimen. No values are saved or sent.",
    designDecisions: [
      "Keep dragging on an explicit handle so text entry and scrolling remain predictable.",
      "Use native numeric input alongside the drag gesture so precision never depends on pointer dexterity.",
    ],
    order: 14,
  },
  {
    slug: "signal-field",
    name: "Signal Field",
    tagline: "An animated glyph background that softens around the pointer.",
    summary:
      "A low-resolution animated canvas rendered as glyphs, dithered dots or pixels. The field moves at rest and softens around the pointer. Use it as a background for a hero, empty state or section.",
    category: "Motion",
    tags: ["canvas", "ambient", "pointer", "background"],
    status: "stable",
    tech: ["React", "Canvas 2D", "IntersectionObserver"],
    dependencies: [],
    files: [
      {
        path: "components/lab/signal-field/signal-field.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/signal-field/signal-field.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "density",
          label: "Field density",
          min: 0.1,
          max: 1,
          step: 0.05,
          unit: "percent",
        },
        {
          kind: "slider",
          id: "intensity",
          label: "Field contrast",
          min: 0,
          max: 1,
          step: 0.05,
          unit: "percent",
        },
        {
          kind: "slider",
          id: "pointerRadius",
          label: "Pointer effect radius",
          min: 0,
          max: 18,
          step: 1,
          unit: "cells",
        },
        {
          kind: "slider",
          id: "speed",
          label: "Speed",
          min: 0,
          max: 2,
          step: 0.1,
          unit: "multiplier",
        },
        {
          kind: "choice",
          id: "mode",
          label: "Render as",
          options: [
            { value: "glyph", label: "Glyphs" },
            { value: "dither", label: "Halftone" },
            { value: "pixel", label: "Pixels" },
          ],
        },
      ],
      defaults: {
        density: 0.45,
        intensity: 0.55,
        pointerRadius: 10,
        speed: 1,
        mode: "glyph",
      },
      hint: "Move the pointer across the field",
    },
    props: [
      {
        name: "glyphs",
        type: "string",
        default: '"·:+*#"',
        description: "Character ramp, quietest first.",
      },
      {
        name: "cell",
        type: "number",
        default: "14",
        description: "Grid cell size in CSS pixels.",
      },
      {
        name: "density",
        type: "number",
        default: "0.4",
        description: "0–1 ambient resolve level at rest.",
      },
      {
        name: "intensity",
        type: "number",
        default: "0.5",
        description: "0–1 contrast curve; higher resolves more of the field.",
      },
      {
        name: "pointerRadius",
        type: "number",
        default: "9",
        description:
          "Suppression radius around the pointer, in cells. 0 disables.",
      },
      {
        name: "speed",
        type: "number",
        default: "1",
        description: "Time scale for the underlying noise. 0 freezes it.",
      },
      {
        name: "mode",
        type: '"glyph" | "dither" | "pixel"',
        default: '"glyph"',
        description:
          "How cells resolve: characters, halftone dots or solid fragments.",
      },
      {
        name: "accent",
        type: "string",
        default: "—",
        description:
          "Hex colour for the densest cells. Without it the field inherits currentColor at low opacity.",
      },
      {
        name: "seed",
        type: "number",
        default: "1",
        description:
          "Changes the noise field’s composition. Same seed, same field.",
      },
      {
        name: "paused",
        type: "boolean",
        default: "false",
        description:
          "Freeze the field externally; the last composed frame stays.",
      },
    ],
    accessibility: [
      "The canvas is aria-hidden decoration — never the only carrier of information.",
      "Offscreen, hidden tabs and prefers-reduced-motion stop the render loop entirely; reduced motion paints one composed static frame instead.",
      "Coarse pointers get no pointer field, so phones show the ambient state only.",
      "DPR is capped and the paint rate adapts to cell count, so it stays cheap on high-refresh displays.",
    ],
    usage: `import { SignalField } from "@/components/lab/signal-field/signal-field";

export function Hero() {
  return (
    <section className="relative min-h-[60vh]">
      <SignalField
        className="absolute inset-0 h-full w-full text-[#141418]"
        density={0.4}
        intensity={0.6}
        pointerRadius={10}
        accent="#4f27e0"
      />
      <h1 className="relative">Interface experiments</h1>
    </section>
  );
}`,
    demoNote:
      "A sample editorial hero: the field runs at rest and yields around the pointer. Try each render mode — glyphs for texture, halftone for print, pixels for signal.",
    order: 1,
  },

  {
    slug: "soft-snap",
    designDecisions: [
      "Gentle settling helps align a card after scrolling without taking over the gesture. Avoid strong snapping where uninterrupted free scrolling matters more.",
    ],
    name: "Soft Snap Cards",
    tagline:
      "Full-width cards that settle into frame without hijacking your scroll.",
    summary:
      "CSS scroll-snap proximity, and nothing more aggressive than that: when a gesture ends near a card, the browser settles it; when you keep scrolling, it never pulls you back. This is the framing behaviour large editorial cards need — case studies, changelog entries, media features — gated to fine pointers on wide screens, with reduced-motion readers left untouched.",
    category: "Motion",
    tags: ["scroll", "editorial", "cards", "css"],
    status: "stable",
    tech: ["React", "CSS scroll-snap", "IntersectionObserver"],
    dependencies: [],
    files: [
      {
        path: "components/lab/soft-snap/soft-snap.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/soft-snap/soft-snap.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "mode",
          label: "Settling mode",
          options: [
            { value: "proximity", label: "Proximity" },
            { value: "mandatory", label: "Mandatory" },
            { value: "off", label: "Off" },
          ],
        },
        {
          kind: "choice",
          id: "align",
          label: "Frame",
          options: [
            { value: "start", label: "Top" },
            { value: "center", label: "Center" },
          ],
        },
        {
          kind: "slider",
          id: "spacing",
          label: "Spacing",
          min: 12,
          max: 56,
          step: 4,
          unit: "px",
        },
        {
          kind: "toggle",
          id: "count",
          label: "Six cards",
        },
      ],
      defaults: {
        mode: "proximity",
        align: "start",
        spacing: 28,
        count: false,
      },
      hint: "Scroll inside the lane, then stop mid-card",
    },
    props: [
      {
        name: "mode",
        type: '"off" | "proximity" | "mandatory" | "assist"',
        default: '"proximity"',
        description:
          "Settling strength. `assist` is the only JS mode: a scroll-end nudge you can cancel by moving.",
      },
      {
        name: "align",
        type: '"start" | "center" | "nearest"',
        default: '"start"',
        description: "Where a settled card comes to rest.",
      },
      {
        name: "gap",
        type: "number",
        default: "24",
        description: "Space between cards in pixels.",
      },
      {
        name: "gate",
        type: '"fine" | "always"',
        default: '"fine"',
        description:
          "fine applies settling only on wide, fine-pointer, no-preference screens.",
      },
    ],
    accessibility: [
      "Snapping only ever assists a gesture that already ended near a card; the lane scrolls normally at every scroll speed.",
      "Disabled entirely for reduced-motion readers and touch screens, where native momentum scrolling is already the right behaviour.",
      "Cards remain ordinary tab stops; scrolling a focused card into view triggers the browser’s own scroll behaviour, not a trap.",
    ],
    usage: `import { SoftSnap, SoftSnapItem } from "@/components/lab/soft-snap/soft-snap";
import "./soft-snap-overrides.css"; // optional page-level styling

export function WorkLane({ entries }: { entries: Entry[] }) {
  return (
    <SoftSnap mode="proximity" align="start" gap={28} className="h-[70vh]">
      {entries.map((entry) => (
        <SoftSnapItem key={entry.slug}>
          <article className="h-[62vh]">{/* card */}</article>
        </SoftSnapItem>
      ))}
    </SoftSnap>
  );
}`,
    demoNote:
      "Six plausible case-study cards in a bounded lane. Scroll with the wheel or drag the scrollbar and watch a card frame itself — switch settling off to feel the difference.",
    order: 2,
  },

  {
    slug: "evidence-carousel",
    designDecisions: [
      "A focused item and visible neighbours help people browse a sequence while retaining context. A list may be better for comparison across many items.",
    ],
    pairsWith: ["lens-reveal"],
    name: "Evidence Carousel",
    tagline:
      "A large media carousel for case studies — drag, keys, captions, no autoplay.",
    summary:
      "One view dominant, neighbours peeking in from the edges, a quiet counter and caption underneath, and every way of moving it — drag, buttons, arrow keys, native touch scroll — stays in sync because the index is derived from the strip’s own resting position. Nothing advances on its own; the reader is the only thing that moves it.",
    category: "Media",
    tags: ["carousel", "gallery", "case-study", "drag"],
    status: "stable",
    tech: ["React", "CSS scroll-snap", "Pointer Events"],
    dependencies: [],
    files: [
      {
        path: "components/lab/evidence-carousel/evidence-carousel.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/evidence-carousel/evidence-carousel.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "toggle",
          id: "peek",
          label: "Adjacent peeks",
        },
        {
          kind: "choice",
          id: "count",
          label: "Slides",
          options: [
            { value: "3", label: "3" },
            { value: "5", label: "5" },
            { value: "7", label: "7" },
          ],
        },
        {
          kind: "choice",
          id: "ratio",
          label: "Ratio",
          options: [
            { value: "16 / 10", label: "16:10" },
            { value: "4 / 3", label: "4:3" },
            { value: "1 / 1", label: "1:1" },
          ],
        },
        {
          kind: "toggle",
          id: "captions",
          label: "Captions",
        },
      ],
      defaults: { peek: true, count: "5", ratio: "16 / 10", captions: true },
      hint: "Drag, arrow keys, or the buttons",
    },
    props: [
      {
        name: "items",
        type: "CarouselItem[]",
        description:
          "{ id, caption, meta?, content } — content is any node, so images, video posters or live components all work.",
      },
      {
        name: "label",
        type: "string",
        description: "Accessible name for the carousel region.",
      },
      {
        name: "ratio",
        type: "string",
        default: '"16 / 10"',
        description: "CSS aspect-ratio for each slide.",
      },
      {
        name: "peek",
        type: "boolean",
        default: "true",
        description: "Show the neighbouring slides at the viewport edges.",
      },
      {
        name: "loop",
        type: "boolean",
        default: "false",
        description: "Wrap from last to first when the buttons are used.",
      },
      {
        name: "onIndexChange",
        type: "(index: number) => void",
        description: "Notifies the host after any movement settles.",
      },
    ],
    accessibility: [
      "A labelled region with aria-roledescription=carousel; each slide is a labelled group with aria-current on the active one.",
      "Left/Right, Home and End keys move the strip; the viewport itself is one tab stop.",
      "Buttons expose disabled states at the ends (unless loop is on); the caption is a polite live region.",
      "Videos inside slides are the host’s concern — the Lab demo shows posters, so nothing autoplays.",
    ],
    usage: `import { EvidenceCarousel } from "@/components/lab/evidence-carousel/evidence-carousel";

const views = [
  { id: "v1", caption: "First capture", content: <img src="/v1.jpg" alt="" /> },
  { id: "v2", caption: "Detail pass", content: <img src="/v2.jpg" alt="" /> },
];

export function Gallery() {
  return <EvidenceCarousel items={views} label="Product gallery" ratio="16 / 10" />;
}`,
    demoNote:
      "Sample content: seven plates of real public-domain photography (Wikimedia Commons) arranged as a fictional survey archive. Drag the strip with a mouse, or use the arrow keys while it is focused.",
    order: 3,
  },

  {
    slug: "inverted-cursor",
    name: "Inverted Cursor",
    tagline:
      "A cursor disc that responds to links, buttons and marked targets.",
    summary:
      "One white disc painted with mix-blend-mode: difference, so it inverts whatever it crosses. It steps aside over selectable text, expands over interactive targets, and can carry a single label cut from its own surface. Fine pointers only, with a lifecycle that always hands the native cursor back — on unmount, on blur, on route change, on pointer-kind change.",
    category: "Input",
    tags: ["cursor", "pointer", "blend-mode", "states"],
    status: "stable",
    tech: ["React", "Pointer Events", "mix-blend-mode"],
    dependencies: [],
    files: [
      {
        path: "components/lab/inverted-cursor/inverted-cursor.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/inverted-cursor/inverted-cursor.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop"],
      controls: [
        {
          kind: "choice",
          id: "state",
          label: "Cursor state",
          options: [
            { value: "rest", label: "Rest" },
            { value: "link", label: "Link" },
            { value: "ambiguous", label: "Ambiguous" },
            { value: "unsupported", label: "Unsupported" },
            { value: "incomplete", label: "Incomplete" },
            { value: "view", label: "View" },
            { value: "pressed", label: "Pressed" },
          ],
        },
        {
          kind: "slider",
          id: "size",
          label: "Rest size",
          min: 14,
          max: 40,
          step: 2,
          unit: "px",
        },
        {
          kind: "slider",
          id: "grow",
          label: "Grow on targets",
          min: 1,
          max: 4,
          step: 0.2,
          unit: "multiplier",
        },
        {
          kind: "choice",
          id: "label",
          label: "Label",
          options: [
            { value: "none", label: "None" },
            { value: "VIEW", label: "VIEW" },
            { value: "OPEN", label: "OPEN" },
          ],
        },
        {
          kind: "toggle",
          id: "magnetic",
          label: "Magnetic targets",
        },
      ],
      defaults: {
        state: "view",
        size: 22,
        grow: 2.6,
        label: "VIEW",
        magnetic: true,
      },
      hint: "Move a fine pointer over the rows and buttons.",
    },
    props: [
      {
        name: "size",
        type: "number",
        default: "22",
        description: "Rest diameter in pixels.",
      },
      {
        name: "grow",
        type: "number",
        default: "2.6",
        description: "Scale over links, buttons and marked surfaces.",
      },
      {
        name: "label",
        type: "string",
        default: '"VIEW"',
        description: 'Word carried by the disc on data-cursor="view" targets.',
      },
      {
        name: "blend",
        type: "string",
        default: '"difference"',
        description:
          "Any mix-blend-mode value; difference is the honest default.",
      },
      {
        name: "magnetic",
        type: "boolean",
        default: "false",
        description:
          "Targets marked data-cursor-magnet drift a clamped few pixels toward the pointer.",
      },
      {
        name: "respectReducedMotion",
        type: "boolean",
        default: "true",
        description: "Removes easing and magnetism, keeping the position 1:1.",
      },
    ],
    accessibility: [
      "Never engages on coarse pointers or keyboard-only sessions — the native cursor is untouched unless a fine pointer actually moves.",
      "Over inputs, textareas and selectable prose the disc steps aside and the native I-beam returns.",
      "The disc is aria-hidden and purely additive; nothing requires it to complete an action.",
      "Labels are never detached from the disc: they are cut from the same surface, so no stale word can survive a teardown.",
    ],
    usage: `import { InvertedCursor } from "@/components/lab/inverted-cursor/inverted-cursor";

// Mount once, near the root of the page:
export function Cursor() {
  return <InvertedCursor label="VIEW" grow={2.6} magnetic />;
}

// Then mark your own surfaces:
// <a data-cursor="view">Case study</a>
// <button data-cursor="link">Save</button>`,
    demoNote:
      "A sample project index: hover rows, buttons and media to see the disc expand, and press to see the pressed state. The disc is live — move your pointer anywhere in the frame.",
    order: 4,
  },

  {
    slug: "adaptive-composer",
    designDecisions: [
      "Structured input can emerge from a familiar sentence, reducing the need to fill in a form first. Keep the parsed result visible and editable when precision matters.",
    ],
    pairsWith: [],
    name: "Adaptive Composer",
    tagline:
      "Type a sentence; the input rearranges into the structure it recognised.",
    summary:
      "Deterministic text-to-structure, not AI: a small intent parser reads the sentence as you type and the composer exposes the structured form underneath — a parsed date and duration for meetings, a live result for arithmetic, a place row, a task checklist, people chips. The input keeps its one job; the interface below it changes to fit what you meant.",
    category: "Input",
    tags: ["composer", "input", "intent", "deterministic"],
    status: "stable",
    tech: ["React", "TypeScript parser"],
    dependencies: [],
    files: [
      {
        path: "components/lab/adaptive-composer/adaptive-composer.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/adaptive-composer/composer-parse.ts",
        kind: "logic",
        type: "registry:file",
      },
      {
        path: "components/lab/adaptive-composer/adaptive-composer.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "sample",
          label: "Sample",
          options: [
            { value: "meeting", label: "Meeting" },
            { value: "math", label: "Calculation" },
            { value: "place", label: "Place" },
            { value: "task", label: "Tasks" },
            { value: "person", label: "People" },
            { value: "link", label: "Link" },
          ],
        },
        {
          kind: "toggle",
          id: "parsed",
          label: "Show parsed form",
        },
        {
          kind: "toggle",
          id: "hint",
          label: "Show intent hint",
        },
      ],
      defaults: { sample: "meeting", parsed: true, hint: true },
      hint: "Edit the sentence and inspect the parsed form.",
    },
    props: [
      {
        name: "value / onValueChange",
        type: "string / (v: string) => void",
        description: "Controlled text; omit both to let the composer own it.",
      },
      {
        name: "defaultValue",
        type: "string",
        default: '""',
        description: "Initial text for uncontrolled use.",
      },
      {
        name: "onSubmit",
        type: "(value, intent, payload) => void",
        description: "Fires on ⌘/Ctrl+Enter with the parsed structure.",
      },
      {
        name: "sample",
        type: "string",
        description: "Example sentence shown as a nudge while empty.",
      },
      {
        name: "disabled",
        type: "boolean",
        default: "false",
        description: "Disables both the field and the structure panel.",
      },
    ],
    accessibility: [
      "The text field is the only required control; the parsed panel is aria-live=polite and never steals focus.",
      "Every parsed row is presentational — submitting works with the raw sentence alone.",
      "Intents are announced as text (“Meeting · Tuesday 14:30, 1 hour”), so the structure is readable without the visuals.",
      "The parser is deterministic and offline; nothing is sent anywhere, so it is safe for private text.",
    ],
    usage: `import { AdaptiveComposer } from "@/components/lab/adaptive-composer/adaptive-composer";
import { parseComposerInput } from "@/components/lab/adaptive-composer/composer-parse";

export function Capture() {
  return (
    <AdaptiveComposer
      sample="review the deck with Ana on tue 2pm for 45m"
      onSubmit={(value, intent, payload) => {
        console.log(intent, payload); // "meeting", { ... }
      }}
    />
  );
}

// parseComposerInput is exported for tests and custom panels.`,
    demoNote:
      "Pick a sample sentence, then edit it. The composer names the intent it recognised and lays out the structured form — date and duration, result, place, checklist, people or link.",
    order: 5,
  },

  {
    slug: "agent-review",
    designDecisions: [
      "Reviewing a proposed change in place keeps the decision close to its context. This is useful when a person needs to inspect and accept or reject work before it is applied.",
    ],
    pairsWith: ["inline-diff", "trace-trail"],
    name: "Agent Review Surface",
    tagline:
      "Proposed change, evidence, and a human decision — the step between.",
    summary:
      "A review surface for a proposed change, with a title, diff, evidence and controls to accept, reject or revise. The structured diff can represent changes to code, documents or configuration.",
    category: "Agentic",
    tags: ["review", "diff", "human-in-the-loop", "decisions"],
    status: "stable",
    tech: ["React", "TypeScript"],
    dependencies: [],
    files: [
      {
        path: "components/lab/agent-review/agent-review.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/agent-review/agent-review.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "sample",
          label: "Proposal",
          options: [
            { value: "rename", label: "Schema rename" },
            { value: "copy", label: "Copy edit" },
            { value: "config", label: "Config change" },
          ],
        },
        {
          kind: "choice",
          id: "state",
          label: "Decision",
          options: [
            { value: "pending", label: "Pending" },
            { value: "accepted", label: "Accepted" },
            { value: "rejected", label: "Rejected" },
          ],
        },
        {
          kind: "toggle",
          id: "evidence",
          label: "Evidence strip",
        },
        {
          kind: "toggle",
          id: "shortcuts",
          label: "Key hints",
        },
      ],
      defaults: {
        sample: "rename",
        state: "pending",
        evidence: true,
        shortcuts: true,
      },
      hint: "Try A / R / E keys while the surface has focus",
    },
    props: [
      {
        name: "change",
        type: "ReviewChange",
        description:
          "{ id, title, rationale, files: [{ path, hunks }] } — hunks are { kind, text, line? } rows.",
      },
      {
        name: "evidence",
        type: "{ label, value }[]",
        description: "Short evidence rows shown with the proposal.",
      },
      {
        name: "decision",
        type: '"pending" | "accepted" | "rejected" | "revise"',
        default: '"pending"',
        description: "Controlled decision; omit for the internal state.",
      },
      {
        name: "onDecision",
        type: "(decision, note?) => void",
        description: "Called with the reviewer’s choice.",
      },
      {
        name: "shortcuts",
        type: "boolean",
        default: "true",
        description: "A / R / E key bindings, shown as hints.",
      },
    ],
    accessibility: [
      "The diff is a real list of added/removed lines with sr-only prefixes, not colour alone.",
      "Decision buttons are ordinary buttons with visible focus; shortcuts are additive, never required.",
      "Deciding is announced politely (“Change accepted”) and the surface stays in place — no modal, no focus jump.",
      "Rejecting with a note is fully reversible in the host’s own model; the surface never pretends a decision is final.",
    ],
    usage: `import { AgentReviewSurface } from "@/components/lab/agent-review/agent-review";

const change = {
  id: "c1",
  title: "Rename column \`total\` to \`amount\`",
  rationale: "Matches the billing schema and fixes three call sites.",
  files: [
    {
      path: "db/schema/orders.sql",
      hunks: [
        { kind: "context", text: "CREATE TABLE orders (", line: 12 },
        { kind: "remove", text: "  total_cents integer", line: 13 },
        { kind: "add", text: "  amount_cents integer", line: 13 },
        { kind: "context", text: ");", line: 14 },
      ],
    },
  ],
};

export function Review() {
  return <AgentReviewSurface change={change} onDecision={(d) => save(d)} />;
}`,
    demoNote:
      "Three plausible proposals — a schema rename, a copy edit, a config change — with real diffs and evidence rows. Accept, reject or revise; the surface reports the decision inline.",
    order: 6,
  },


  {
    slug: "spatial-command",
    designDecisions: [
      "A command menu brings actions into reach without occupying the workspace. It works best when commands have clear names and a discoverable way to open the menu.",
    ],
    pairsWith: [],
    name: "Spatial Command Menu",
    tagline:
      "A ⌘K menu where results regroup by kind and selection previews its effect.",
    summary:
      "Search as usual, but the result list keeps its spatial structure: matches stay grouped by kind instead of collapsing into one flat list, and the highlighted command previews what it will actually do before you commit. Keyboard speed is untouched — the preview costs nothing, and the menu never animates between query keystrokes.",
    category: "Navigation",
    tags: ["command-menu", "search", "keyboard", "preview"],
    status: "stable",
    tech: ["React", "Dialog", "Keyboard"],
    dependencies: [],
    files: [
      {
        path: "components/lab/command-menu/command-menu.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/command-menu/command-menu.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "toggle",
          id: "preview",
          label: "Preview pane",
        },
        {
          kind: "toggle",
          id: "groups",
          label: "Group headings",
        },
        {
          kind: "toggle",
          id: "hotkey",
          label: "⌘K hotkey",
        },
        {
          kind: "choice",
          id: "density",
          label: "Row height",
          options: [
            { value: "compact", label: "Compact" },
            { value: "roomy", label: "Roomy" },
          ],
        },
      ],
      defaults: {
        preview: true,
        groups: true,
        hotkey: true,
        density: "compact",
      },
      hint: "Press ⌘K / Ctrl+K, or open from the button",
    },
    props: [
      {
        name: "open / onOpenChange",
        type: "boolean / (open: boolean) => void",
        description: "Controlled visibility.",
      },
      {
        name: "items",
        type: "CommandItem[]",
        description:
          "{ id, label, group, keywords?, description?, shortcut?, preview?, run? }",
      },
      {
        name: "hotkey",
        type: "boolean | string",
        default: "true",
        description: "Binds ⌘K / Ctrl+K while mounted; a string rebinds it.",
      },
      {
        name: "previewPanel",
        type: "boolean",
        default: "true",
        description: "Shows the selected command’s preview/description pane.",
      },
      {
        name: "groups",
        type: "string[]",
        description: "Fixed group order; otherwise first-seen order is kept.",
      },
      {
        name: "onRun",
        type: "(item) => void",
        description: "Called before the menu closes, after item.run().",
      },
    ],
    accessibility: [
      "A real dialog: labelled, focus is moved in on open and returned on close, Escape always closes.",
      "The list is a listbox with aria-activedescendant; typing filters, ↑↓ moves, Enter runs.",
      "The preview pane is aria-live=polite so its description is announced, not seen only.",
      "Groups are headings in the listbox, so screen-reader users hear the same structure.",
    ],
    usage: `const items = [
  {
    id: "new-case",
    label: "New case study",
    group: "Create",
    keywords: ["draft", "case"],
    description: "Starts a draft with the standard case template.",
    preview: <CasePreview />,
    run: () => createDraft(),
  },
  // ...
];

<CommandMenu
  open={open}
  onOpenChange={setOpen}
  items={items}
  groups={["Create", "Navigate", "Settings"]}
/>`,
    demoNote:
      "A sample workspace menu — create, navigate, review, settings. Type to filter, watch the preview pane describe the highlighted command, and run one to see it land.",
    order: 7,
  },



  {
    slug: "hold-to-confirm",
    designDecisions: [
      "Holding adds a deliberate step before a consequential action. Provide a keyboard path and avoid using the delay for routine actions.",
    ],
    pairsWith: ["progressive-action"],
    name: "Hold to Confirm",
    tagline: "Deliberate friction for actions that deserve a second of intent.",
    summary:
      "Publishing, deploying, overwriting and accepting-all are the actions where a click is too cheap. Press and hold for a moment — with visible progress, a cancel path on release, and keyboard and touch equivalents — and the action commits. No modal, no checkbox theatre, and the friction is exactly as long as the host says it should be.",
    category: "Input",
    tags: ["confirmation", "pointer", "keyboard", "touch"],
    status: "stable",
    tech: ["React", "Pointer Events", "Keyboard"],
    dependencies: [],
    files: [
      {
        path: "components/lab/hold-to-confirm/hold-to-confirm.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/hold-to-confirm/hold-to-confirm.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "duration",
          label: "Hold time",
          min: 300,
          max: 2000,
          step: 100,
          unit: "ms",
        },
        {
          kind: "choice",
          id: "variant",
          label: "Action",
          options: [
            { value: "publish", label: "Publish" },
            { value: "deploy", label: "Deploy" },
            { value: "overwrite", label: "Overwrite" },
          ],
        },
        {
          kind: "choice",
          id: "fill",
          label: "Progress",
          options: [
            { value: "fill", label: "Fill" },
            { value: "ring", label: "Ring" },
          ],
        },
        {
          kind: "toggle",
          id: "reset",
          label: "Reset after confirm",
        },
      ],
      defaults: {
        duration: 900,
        variant: "publish",
        fill: "fill",
        reset: true,
      },
      hint: "Press and hold the button, or hold Space while it is focused.",
    },
    props: [
      {
        name: "label",
        type: "string",
        description: "Idle label, e.g. “Publish release”.",
      },
      {
        name: "duration",
        type: "number",
        default: "900",
        description: "Hold time in milliseconds before commit.",
      },
      {
        name: "onConfirm",
        type: "() => void",
        description: "Fired once the hold completes.",
      },
      {
        name: "variant",
        type: '"accent" | "danger"',
        default: '"accent"',
        description:
          "Tone of the control; danger is reserved for destructive actions.",
      },
      {
        name: "progress",
        type: '"fill" | "ring"',
        default: '"fill"',
        description: "How the hold is drawn.",
      },
      {
        name: "resetAfterConfirm",
        type: "boolean",
        default: "true",
        description: "Return to idle a moment after confirming.",
      },
    ],
    accessibility: [
      "Keyboard: hold Space or Enter; the progress bar is a real progressbar with aria-valuenow.",
      "Releasing early cancels with a visible retreat, announced as “Cancelled”.",
      "Touch: press-and-hold works natively; the context menu is suppressed only on the control itself.",
      "The hold length is generous and documented in the accessible description; hosts should keep destructive alternatives for assistive tech.",
    ],
    usage: `import { HoldToConfirm } from "@/components/lab/hold-to-confirm/hold-to-confirm";

export function Publish() {
  return (
    <HoldToConfirm
      label="Publish release"
      duration={900}
      onConfirm={() => publish()}
    />
  );
}`,
    demoNote:
      "Three consequential actions with a visible hold. Release early to see the cancel, or hold to the end — the control reports what it did in a live region.",
    order: 8,
  },

  {
    slug: "progressive-action",
    designDecisions: [
      "Showing progress and completion at the action helps people understand what happened. The application still owns the operation and its failure handling.",
    ],
    pairsWith: ["hold-to-confirm"],
    name: "Progressive Command Button",
    tagline:
      "One button that shows ready, running, review and done — without a modal.",
    summary:
      "Long-running actions usually mean a spinner, then a toast, then a modal asking you to confirm what you just asked for. This button keeps the whole small workflow in one control: idle, running with real progress, a review beat, then a done state with a way to run again. The application performs the work; the button shows progress and completion.",
    category: "Systems",
    tags: ["actions", "state", "progress", "async"],
    status: "stable",
    tech: ["React", "ARIA live regions"],
    dependencies: [],
    files: [
      {
        path: "components/lab/progressive-action/progressive-action.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/progressive-action/progressive-action.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "action",
          label: "Action",
          options: [
            { value: "generate", label: "Generate" },
            { value: "upload", label: "Upload" },
            { value: "analyze", label: "Analyze" },
          ],
        },
        {
          kind: "toggle",
          id: "review",
          label: "Review step",
        },
        {
          kind: "toggle",
          id: "autoplay",
          label: "Auto-run demo",
        },
        {
          kind: "choice",
          id: "width",
          label: "Width",
          options: [
            { value: "auto", label: "Auto" },
            { value: "fixed", label: "Fixed" },
          ],
        },
      ],
      defaults: {
        action: "generate",
        review: true,
        autoplay: false,
        width: "auto",
      },
      hint: "Press the button to walk the phases",
    },
    props: [
      {
        name: "phase",
        type: '"ready" | "running" | "review" | "done" | "error"',
        description: "Controlled phase — the host owns the workflow.",
      },
      {
        name: "progress",
        type: "number",
        description: "0–1 while running; omit for an indeterminate bar.",
      },
      {
        name: "onRun / onAccept / onRetry / onReset",
        type: "() => void",
        description: "Callbacks per phase.",
      },
      {
        name: "reviewSummary",
        type: "ReactNode",
        description: "Short summary shown in the review phase.",
      },
      {
        name: "labels",
        type: "Partial<Record<Phase, string>>",
        description: "Override any phase’s label.",
      },
      {
        name: "fixedWidth",
        type: "number",
        description: "Pins the control width so phase changes never resize it.",
      },
    ],
    accessibility: [
      "Phase changes are announced through a polite live region (“Running”, “Ready for review”, “Done”).",
      "The running state exposes a progressbar with a text value; cancel is a real button.",
      "Every phase keeps one obvious primary action and visible focus.",
      "No modal is ever opened; the control works the same with a keyboard alone.",
    ],
    usage: `const [phase, setPhase] = useState<Phase>("ready");

<ProgressiveAction
  phase={phase}
  progress={progress}
  labels={{ ready: "Generate summary", running: "Summarising…", review: "Check the summary" }}
  reviewSummary={<SummaryPreview />}
  onRun={start}
  onAccept={() => setPhase("done")}
  onReset={() => setPhase("ready")}
/>`,
    demoNote:
      "A plausible export/summarise action that walks its phases in place. Turn on auto-run to watch the whole cycle, or press the button yourself.",
    order: 9,
  },

  {
    slug: "trace-trail",
    name: "Trace Trail",
    tagline: "One line of provenance that opens into the whole action history.",
    summary:
      "Automated work should be able to say where it came from. Collapsed, it is a single breadcrumb — source, transformations, result — with a status dot. Expanded, each step gets an actor, what it did, when, and the source it used, so a person can audit the chain without leaving the sentence they were reading.",
    category: "Agentic",
    tags: ["provenance", "audit", "automation", "breadcrumb"],
    status: "stable",
    tech: ["React", "TypeScript"],
    dependencies: [],
    files: [
      {
        path: "components/lab/trace-trail/trace-trail.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/trace-trail/trace-trail.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "sample",
          label: "Trace",
          options: [
            { value: "summary", label: "Summarise" },
            { value: "export", label: "Export" },
            { value: "failed", label: "Failed run" },
          ],
        },
        {
          kind: "toggle",
          id: "open",
          label: "Show details",
        },
        {
          kind: "toggle",
          id: "times",
          label: "Timestamps",
        },
        {
          kind: "toggle",
          id: "sources",
          label: "Source links",
        },
      ],
      defaults: { sample: "summary", open: false, times: true, sources: true },
      hint: "Open the trail to inspect each step",
    },
    props: [
      {
        name: "steps",
        type: "TraceStep[]",
        description:
          "{ id, actor, action, detail?, at?, source?, status } — actor is “you”, a tool name or a model.",
      },
      {
        name: "summary",
        type: "string",
        description:
          "One-line collapsed text; defaults to the step actions joined by arrows.",
      },
      {
        name: "defaultOpen",
        type: "boolean",
        default: "false",
        description: "Start expanded.",
      },
      {
        name: "showTimes",
        type: "boolean",
        default: "true",
        description: "Show each step’s timestamp.",
      },
      {
        name: "onStepSelect",
        type: "(step) => void",
        description: "Called when a step is focused or activated.",
      },
    ],
    accessibility: [
      "The collapsed line is a button with aria-expanded; the expanded trail is an ordered list, because it is a sequence.",
      "Status is written (“Failed at step 3”), not only coloured.",
      "Source links are real links with distinguishable names, never icon-only.",
      "Timestamps render in title and visually, so they are readable in both modes.",
    ],
    usage: `const steps = [
  { id: "s1", actor: "You", action: "Asked for a summary", at: "09:12" },
  {
    id: "s2",
    actor: "retriever",
    action: "Pulled 4 passages",
    detail: "22 documents scanned",
    source: { label: "notes/incident-412.md", href: "/files/412" },
    at: "09:12",
  },
  { id: "s3", actor: "draft-1", action: "Wrote the summary", status: "ok", at: "09:13" },
];

<TraceTrail steps={steps} summary="Asked → retrieved → drafted" />`,
    demoNote:
      "Three traces — a summarise run, an export, and a failed run — with realistic steps. Expand to inspect the chain.",
    order: 10,
  },

  {
    slug: "focus-stack",
    name: "Focus Stack",
    tagline:
      "Overlapping items where the selection comes forward — context stays behind.",
    summary:
      "A queue of overlapping surfaces where the selected one lifts forward and the rest remain partially visible, so you always know where you are in the pile. Arrow keys move the selection, the stack fans back in depth order, and the content of the active item swaps without the pile ever dissolving into a plain list.",
    category: "Media",
    tags: ["stack", "queue", "keyboard", "cards"],
    status: "stable",
    tech: ["React", "ARIA tablist"],
    dependencies: [],
    files: [
      {
        path: "components/lab/focus-stack/focus-stack.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/focus-stack/focus-stack.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "spread",
          label: "Spread",
          min: 14,
          max: 54,
          step: 4,
          unit: "px",
        },
        {
          kind: "toggle",
          id: "rotate",
          label: "Slight rotation",
        },
        {
          kind: "choice",
          id: "kind",
          label: "Content",
          options: [
            { value: "review", label: "Review queue" },
            { value: "inbox", label: "Inbox" },
          ],
        },
        {
          kind: "slider",
          id: "count",
          label: "Items",
          min: 3,
          max: 6,
          step: 1,
        },
      ],
      defaults: { spread: 34, rotate: true, kind: "review", count: 5 },
      hint: "Arrow keys or click a tab",
    },
    props: [
      {
        name: "items",
        type: "StackItem[]",
        description:
          "{ id, title, meta?, content } — content is the panel shown when selected.",
      },
      {
        name: "index / onIndexChange",
        type: "number / (index: number) => void",
        description: "Controlled selection.",
      },
      {
        name: "defaultIndex",
        type: "number",
        default: "0",
        description: "Initial selection in uncontrolled use.",
      },
      {
        name: "spread",
        type: "number",
        default: "34",
        description: "Depth offset in pixels between stacked items.",
      },
      {
        name: "rotate",
        type: "boolean",
        default: "false",
        description: "A slight fan rotation for physical stacks.",
      },
    ],
    accessibility: [
      "Implement as a tablist: Left/Right and Up/Down move between items, Home/End jump, the tab row is a single tab stop.",
      "The visible panel is labelled by its tab; panels stay in the DOM and are hidden with hidden, so screen readers get exactly one.",
      "Depth is decorative — no information is carried by stack position or rotation alone.",
      "Reduced motion removes the fan transition; the selection still changes instantly.",
    ],
    usage: `const items = [
  { id: "r1", title: "Draft 12", meta: "Needs review", content: <Draft /> },
  { id: "r2", title: "Draft 11", meta: "Approved", content: <Draft /> },
];

<FocusStack items={items} spread={34} rotate />`,
    demoNote:
      "A review queue and an inbox as tactile stacks. Select with the pointer or arrow keys — the pile keeps its context behind the selection.",
    order: 11,
  },

  {
    slug: "inline-diff",
    name: "Inline Diff Text",
    tagline: "Original, revision and reason — revealed in place, legibly.",
    summary:
      "A sentence that changed, shown as a sentence: the removed words stay visible, the revision sits in their place, and the reason is one affordance away. Word-level diffing is computed locally, so it works for editorial tools, version history and any AI rewrite that owes the reader an explanation.",
    category: "Systems",
    tags: ["diff", "editing", "version-history", "prose"],
    status: "stable",
    tech: ["React", "LCS word diff"],
    dependencies: [],
    files: [
      {
        path: "components/lab/inline-diff/inline-diff.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/inline-diff/word-diff.ts",
        kind: "logic",
        type: "registry:file",
      },
      {
        path: "components/lab/inline-diff/inline-diff.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "sample",
          label: "Revision",
          options: [
            { value: "tighten", label: "Tightened" },
            { value: "tone", label: "Tone shift" },
            { value: "correct", label: "Correction" },
          ],
        },
        {
          kind: "toggle",
          id: "open",
          label: "Show reason",
        },
        {
          kind: "choice",
          id: "density",
          label: "Emphasis",
          options: [
            { value: "quiet", label: "Quiet" },
            { value: "marked", label: "Marked" },
          ],
        },
      ],
      defaults: { sample: "tighten", open: false, density: "marked" },
      hint: "Toggle the reason, or accept the revision",
    },
    props: [
      {
        name: "change",
        type: "InlineDiffChange",
        description: "{ id, before, after, reason, author?, at?, segments? }",
      },
      {
        name: "segments",
        type: "DiffSegment[]",
        description:
          "Pre-computed word segments; omit to diff before/after with the bundled LCS.",
      },
      {
        name: "defaultOpen",
        type: "boolean",
        default: "false",
        description: "Show the reason on first render.",
      },
      {
        name: "onAccept",
        type: "() => void",
        description:
          "When provided, an accept control appears next to the reason.",
      },
      {
        name: "emphasis",
        type: '"quiet" | "marked"',
        default: '"marked"',
        description: "How strongly the change is tinted.",
      },
    ],
    accessibility: [
      "Removed and added words are announced as text, prefixed with “removed:” / “added:” in a screen-reader-only layer — never colour alone.",
      "The reason is a button with aria-expanded; accepting is a normal button with a status announcement.",
      "The diff is computed with a bounded LCS on word tokens, so long paragraphs stay fast.",
      "Works in both directions: nothing is lost if the revision is rejected — the original remains readable in place.",
    ],
    usage: `import { InlineDiffText } from "@/components/lab/inline-diff/inline-diff";

<InlineDiffText
  change={{
    id: "d1",
    before: "We should probably try to improve the onboarding soon.",
    after: "Onboarding needs a shorter path to the first success.",
    reason: "Tightened the claim and named the outcome.",
    author: "editor",
    at: "14:02",
  }}
  onAccept={accept}
/>`,
    demoNote:
      "Three prose revisions with word-level changes. Open the reason, or accept the revision to see the sentence settle.",
    order: 12,
  },

  {
    slug: "lens-reveal",
    name: "Lens Reveal",
    tagline: "A movable lens that reveals the layer beneath a surface.",
    summary:
      "Not a magnifier: a lens you move over a surface to reveal a second, registered layer — annotations over a page, before/after over artwork, debug values over a rendered chart. Pointer and touch drag move it, arrow keys move it precisely, and everything it reveals is also available in an accessible list, so the lens is an accelerator rather than a gate.",
    category: "Media",
    tags: ["reveal", "comparison", "annotation", "lens"],
    status: "experimental",
    tech: ["React", "clip-path", "Pointer Events"],
    dependencies: [],
    files: [
      {
        path: "components/lab/lens-reveal/lens-reveal.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/lens-reveal/lens-reveal.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "mode",
          label: "Layer",
          options: [
            { value: "annotate", label: "Annotations" },
            { value: "compare", label: "Before / after" },
            { value: "debug", label: "Debug values" },
          ],
        },
        {
          kind: "slider",
          id: "size",
          label: "Lens size",
          min: 110,
          max: 320,
          step: 10,
          unit: "px",
        },
        {
          kind: "choice",
          id: "shape",
          label: "Shape",
          options: [
            { value: "circle", label: "Circle" },
            { value: "square", label: "Square" },
          ],
        },
        {
          kind: "toggle",
          id: "edge",
          label: "Edge handle",
        },
      ],
      defaults: { mode: "annotate", size: 190, shape: "circle", edge: true },
      hint: "Move the lens with the pointer, or focus and use arrow keys",
    },
    props: [
      {
        name: "base",
        type: "ReactNode",
        description: "The surface the reader sees first.",
      },
      {
        name: "lens",
        type: "ReactNode",
        description: "The registered layer revealed under the lens.",
      },
      {
        name: "size",
        type: "number",
        default: "190",
        description: "Lens diameter in pixels.",
      },
      {
        name: "shape",
        type: '"circle" | "square"',
        default: '"circle"',
        description: "Lens geometry.",
      },
      {
        name: "keyboardStep",
        type: "number",
        default: "28",
        description: "Pixels moved per arrow-key press.",
      },
      {
        name: "label",
        type: "string",
        default: '"Reveal layer"',
        description: "Accessible name for the lens region.",
      },
      {
        name: "description",
        type: "string",
        description:
          "Text description of what the lens reveals, read to assistive tech.",
      },
      {
        name: "onPositionChange",
        type: "(x, y) => void",
        description: "Normalised lens centre, for syncing sidecars.",
      },
    ],
    accessibility: [
      "The lens region is focusable and driven by arrow keys; Shift makes each step finer.",
      "Everything the lens reveals is duplicated in a visually-hidden list that assistive tech reads in order.",
      "Touch drags the lens with the same clamping as the pointer.",
      "Reduced motion removes the lens easing; the reveal is a direct positional update.",
    ],
    usage: `import { LensReveal } from "@/components/lab/lens-reveal/lens-reveal";

<LensReveal
  base={<PagePreview />}
  lens={<AnnotationLayer />}
  size={190}
  label="Reveal review annotations"
/>`,
    demoNote:
      "Three lenses over one sample surface: review annotations, a revised layout, and live debug values. Drag the lens, or focus it and use the arrow keys.",
    order: 13,
  },
  {
    slug: "continuity-tabs",
    name: "Continuity Tabs",
    tagline: "One selection surface, moving with the content it reveals.",
    summary:
      "A tab system with a measured selection indicator, directional panel transitions and a viewport that follows the active panel's real height. Tabs stay mounted, so state survives selection changes.",
    category: "Navigation",
    tags: ["tabs", "spring", "measurement", "settings"],
    status: "stable",
    tech: ["React", "ResizeObserver", "Web Animations API"],
    dependencies: [],
    files: [
      {
        path: "components/lab/continuity-tabs/continuity-tabs.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/continuity-tabs/continuity-tabs.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "motion",
          label: "Selection motion",
          options: [
            { value: "spring", label: "Spring" },
            { value: "fade", label: "Calm" },
            { value: "none", label: "Instant" },
          ],
        },
        { kind: "toggle", id: "disableAccess", label: "Disable Access tab" },
      ],
      defaults: { motion: "spring", disableAccess: false },
      hint: "Switch with arrows, Home or End. Disable Access to see a skipped tab.",
    },
    props: [
      {
        name: "tabs",
        type: "{ id: string; label: string; content: ReactNode; disabled?: boolean }[]",
        description: "The tab records. Content stays mounted while inactive.",
      },
      {
        name: "value",
        type: "string",
        description: "Controlled active tab id.",
      },
      {
        name: "defaultValue",
        type: "string",
        description: "Initial active tab in uncontrolled use; defaults to the first enabled tab.",
      },
      {
        name: "onValueChange",
        type: "(id: string) => void",
        description: "Called when a different tab is selected.",
      },
      {
        name: "label",
        type: "string",
        default: '"Tabs"',
        description: "Accessible name for the tab list.",
      },
      {
        name: "motion",
        type: '"spring" | "fade" | "none"',
        default: '"spring"',
        description: "Selection and content transition character.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the root for layout customization.",
      },
    ],
    accessibility: [
      "Implements the ARIA tabs pattern: tablist, tab and tabpanel roles, aria-selected and aria-controls, with one roving tab stop.",
      "Arrow keys wrap through enabled tabs; Home and End jump to the bounds; disabled tabs are skipped.",
      "Inactive panels are hidden and inert, so their controls never enter the tab order or the accessibility tree.",
      "The measured height transition and panel movement are disabled under prefers-reduced-motion; the instant mode remains fully usable.",
    ],
    usage: `"use client";
import { useState } from "react";
import { ContinuityTabs } from "@/components/lab/continuity-tabs/continuity-tabs";

export function WorkspaceSettings() {
  const [tab, setTab] = useState("overview");
  return (
    <ContinuityTabs
      value={tab}
      onValueChange={setTab}
      label="Workspace settings"
      tabs={[
        { id: "overview", label: "Overview", content: <Overview /> },
        { id: "activity", label: "Activity", content: <Activity /> },
        { id: "access", label: "Access", content: <Access /> },
      ]}
    />
  );
}`,
    demoNote:
      "A four-tab workspace settings surface. Overview, Activity, Preferences and Access have different heights and densities; Access can be disabled from the preview controls.",
    designDecisions: [
      "The indicator is measured from the live button rather than from equal-width assumptions, so short and long labels both receive the right surface.",
      "Panels remain mounted and only the active and outgoing panels are painted. Internal form state survives switching, and the viewport transitions between measured heights instead of collapsing.",
      "Entering content travels in the direction of the tab change while the outgoing panel leaves the other way, preserving the felt location of the interface.",
    ],
    pairsWith: ["focus-stack"],
    order: 15,
  },
  {
    slug: "chapter-rail",
    name: "Chapter Rail",
    tagline: "A reading map that moves while you read.",
    summary:
      "A scroll-linked chapter navigator for long-form pages. The marker interpolates through each section's actual progress, the labels quiet down or step forward, and every link remains a native anchor.",
    category: "Navigation",
    tags: ["scroll", "editorial", "progress", "anchors"],
    status: "stable",
    tech: ["React", "Scroll Events", "ResizeObserver", "CSS"],
    dependencies: [],
    files: [
      {
        path: "components/lab/chapter-rail/chapter-rail.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/chapter-rail/chapter-rail.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        { kind: "toggle", id: "numbers", label: "Chapter numbers" },
        {
          kind: "choice",
          id: "labels",
          label: "Rail labels",
          options: [
            { value: "short", label: "Short" },
            { value: "long", label: "Full" },
          ],
        },
      ],
      defaults: { numbers: true, labels: "short" },
      hint: "Scroll the article slowly, then use the rail to jump between chapters.",
    },
    props: [
      {
        name: "chapters",
        type: "{ id: string; label: string; title?: string }[]",
        description: "Section ids and their rail labels; title becomes the link's accessible name.",
      },
      {
        name: "label",
        type: "string",
        default: '"Chapters"',
        description: "Accessible name for the navigation landmark.",
      },
      {
        name: "numbered",
        type: "boolean",
        default: "true",
        description: "Show 01, 02… beside the labels.",
      },
      {
        name: "scrollContainer",
        type: "HTMLElement | null",
        description:
          "The scrolling element. Omit to use the nearest scrollable ancestor, then the window.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the root for layout customization.",
      },
    ],
    accessibility: [
      "Links are ordinary anchors with href values, so browser navigation, open-in-new-tab and history all work.",
      "The active chapter is exposed with aria-current=\"location\"; the marker and progress line are decorative.",
      "No scroll hijacking, snapping or wheel interception is used. Clicking a chapter scrolls natively.",
      "On narrow viewports the rail becomes a compact horizontal navigator with a visible focus ring; reduced motion removes marker interpolation.",
    ],
    usage: `import { ChapterRail } from "@/components/lab/chapter-rail/chapter-rail";

const chapters = [
  { id: "intro", label: "Introduction" },
  { id: "method", label: "Method" },
  { id: "findings", label: "Findings" },
];

export function Article() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "180px 1fr", gap: 40 }}>
      <aside style={{ position: "sticky", top: 24, alignSelf: "start" }}>
        <ChapterRail chapters={chapters} numbered />
      </aside>
      <article>
        <section id="intro"><h2>Introduction</h2></section>
        <section id="method"><h2>Method</h2></section>
        <section id="findings"><h2>Findings</h2></section>
      </article>
    </div>
  );
}`,
    demoNote:
      "A five-chapter research note with enough copy to scroll. The rail is sticky in the article and becomes a horizontal chapter bar below 720px. The labels and numbering come from the preview controls.",
    designDecisions: [
      "The marker is interpolated from the active section's reading progress, not from an IntersectionObserver threshold, so it keeps drifting between chapter boundaries.",
      "The component finds its own scroll container by walking up the tree. That makes the same source work in a page, a docs panel or a preview iframe without a provider.",
      "Only transform, height and colour change. The listener is passive and coalesced into one animation frame, and it never writes to scrollTop.",
    ],
    pairsWith: ["inline-diff", "focus-stack"],
    order: 16,
  },
  {
    slug: "reflow-grid",
    name: "Reflow Grid",
    tagline: "Filter the shelf. The objects find their new places.",
    summary:
      "A generic collection grid with FLIP movement, animated entry and exit, and a real empty state. Filtering and sorting keep existing nodes and move them from their previous slots instead of rebuilding the grid.",
    category: "Systems",
    tags: ["grid", "filter", "FLIP", "collection"],
    status: "stable",
    tech: ["React", "Web Animations API", "CSS Grid"],
    dependencies: [],
    files: [
      {
        path: "components/lab/reflow-grid/reflow-grid.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/reflow-grid/reflow-grid.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "gap",
          label: "Grid gap",
          min: 8,
          max: 24,
          step: 2,
          unit: "px",
        },
        { kind: "toggle", id: "animate", label: "Animate reflow" },
      ],
      defaults: { gap: 14, animate: true },
      hint: "Filter, sort, switch to list, then search for something that does not exist.",
    },
    props: [
      {
        name: "items",
        type: "T[]",
        description: "The current ordered collection.",
      },
      {
        name: "getKey",
        type: "(item: T) => string",
        description: "Stable identity for each record; required for movement and focus.",
      },
      {
        name: "renderItem",
        type: "(item: T, context: { mode: \"grid\" | \"list\" }) => ReactNode",
        description: "Renders one card. Fill the grid cell for equal rows.",
      },
      {
        name: "mode",
        type: '"grid" | "list"',
        default: '"grid"',
        description: "Two layout modes; switching runs the same measured animation.",
      },
      {
        name: "empty",
        type: "ReactNode",
        description: "Content for the empty state. A quiet default is provided.",
      },
      {
        name: "label",
        type: "string",
        default: '"Collection"',
        description: "Accessible name for the region.",
      },
      {
        name: "animate",
        type: "boolean",
        default: "true",
        description: "Turn off layout motion without changing the result.",
      },
      {
        name: "gap",
        type: "number",
        default: "14",
        description: "Grid gap in pixels.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the root for local layout.",
      },
    ],
    accessibility: [
      "The grid is a labelled region with a list and list items, and an empty result is exposed as a status message.",
      "FLIP is measured from offset positions, so a running animation never feeds a wrong starting point into the next filter.",
      "Removed cards leave as inert, aria-hidden ghosts for 220ms; they cannot receive pointer or keyboard focus.",
      "If the focused card is removed by a host update, focus moves to the labelled region instead of being dropped on the document.",
      "Reduced motion removes movement and exit animation, and the animate prop provides an explicit off switch.",
    ],
    usage: `"use client";
import { useMemo, useState } from "react";
import { ReflowGrid } from "@/components/lab/reflow-grid/reflow-grid";

type Object = { id: string; name: string; category: string };

export function Archive({ objects }: { objects: Object[] }) {
  const [category, setCategory] = useState("All");
  const items = useMemo(
    () => objects.filter((object) => category === "All" || object.category === category),
    [objects, category],
  );
  return (
    <>
      <button onClick={() => setCategory("Lighting")}>Lighting</button>
      <ReflowGrid
        items={items}
        getKey={(object) => object.id}
        label="Object archive"
        renderItem={(object) => <article>{object.name}</article>}
      />
    </>
  );
}`,
    demoNote:
      "A working object archive with category filters, search, three sort orders, grid/list switching, save toggles and an add action. The collection has ten objects and enough states to exercise removal, insertion and empty results.",
    designDecisions: [
      "Position is captured with offsetLeft/offsetTop rather than getBoundingClientRect, so an in-flight transform cannot contaminate the next measurement.",
      "Removed cards become absolutely positioned ghosts at their old coordinates. The remaining cards can reflow immediately, which avoids the two-stage pause of waiting for an exit before measuring.",
      "The component is generic and has no opinion about artwork. It owns movement, identity and focus; the consumer owns the card.",
    ],
    pairsWith: ["shared-moment-gallery", "lens-reveal"],
    order: 17,
  },
  {
    slug: "spring-disclosure",
    name: "Spring Disclosure",
    tagline: "Content that stays connected to its container.",
    summary:
      "A disclosure system that interpolates between measured content heights while the icon, rule, copy and spacing settle together. Supports single and multiple open panels, live content resizing and nested controls.",
    category: "Systems",
    tags: ["accordion", "height", "measurement", "product"],
    status: "stable",
    tech: ["React", "ResizeObserver", "CSS"],
    dependencies: [],
    files: [
      {
        path: "components/lab/spring-disclosure/spring-disclosure.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/spring-disclosure/spring-disclosure.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "mode",
          label: "Open behaviour",
          options: [
            { value: "single", label: "Single" },
            { value: "multiple", label: "Multiple" },
          ],
        },
        { kind: "toggle", id: "disabled", label: "Disable shipping panel" },
      ],
      defaults: { mode: "single", disabled: false },
      hint: "Open Care and repair to use the nested postcode form. Switch to Multiple to keep several panels open.",
    },
    props: [
      {
        name: "items",
        type: "{ id: string; title: string; content: ReactNode; summary?: string; disabled?: boolean }[]",
        description: "Panels in display order. Content can contain interactive controls.",
      },
      {
        name: "mode",
        type: '"single" | "multiple"',
        default: '"single"',
        description: "Single closes the previous panel; multiple keeps a set open.",
      },
      {
        name: "value",
        type: "string[]",
        description: "Controlled open ids.",
      },
      {
        name: "defaultOpen",
        type: "string[]",
        description: "Initial open ids; defaults to the first panel in uncontrolled use.",
      },
      {
        name: "onValueChange",
        type: "(ids: string[]) => void",
        description: "Called with the next open set.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the root for local layout.",
      },
    ],
    accessibility: [
      "Each trigger is a native button inside a heading, with aria-expanded and aria-controls pointing at its region.",
      "Closed panels are inert and aria-hidden, so nested links and inputs never become hidden tab stops.",
      "If a panel closes while focus is inside it, focus returns to that panel's trigger.",
      "The compare table and specification table keep real table semantics, and disabled rows are true disabled buttons.",
      "The height transition is disabled under reduced motion while all content remains reachable.",
    ],
    usage: `import { SpringDisclosure } from "@/components/lab/spring-disclosure/spring-disclosure";

export function ProductInfo() {
  return (
    <SpringDisclosure
      mode="multiple"
      defaultOpen={["overview"]}
      items={[
        { id: "overview", title: "Overview", content: <p>A quiet task light.</p> },
        { id: "specs", title: "Specifications", content: <SpecTable /> },
        { id: "care", title: "Care and repair", content: <CareForm /> },
      ]}
    />
  );
}`,
    demoNote:
      "A product information panel for a fictional lamp. Panels include prose, a box list with an add-on, a specifications table, a comparison table and a working repair-partner form. The shipping panel can be disabled by the preview controls.",
    designDecisions: [
      "Heights are measured from the content element and observed while open. Nothing relies on height: auto mid-transition, so a panel that grows still fits without a snap.",
      "Only the height, icon, opacity and small copy offsets animate. There is no overshoot: the content should feel attached, not elastic for its own sake.",
      "The summary line remains visible while open at reduced emphasis, so the reader keeps the panel's subject even when the content is tall.",
    ],
    pairsWith: [],
    order: 18,
  },
  {
    slug: "quiet-status-stack",
    name: "Quiet Status Stack",
    tagline: "Background work, without the applause.",
    summary:
      "A restrained notification stack for long-running operations. New rows enter while existing rows make room, success can settle away, errors wait for a person, and one polite live region announces only meaningful state changes.",
    category: "Systems",
    tags: ["notifications", "progress", "async", "status"],
    status: "stable",
    tech: ["React", "Web Animations API", "ARIA Live"],
    dependencies: [],
    files: [
      {
        path: "components/lab/quiet-status-stack/quiet-status-stack.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/quiet-status-stack/quiet-status-stack.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "max",
          label: "Visible notes",
          min: 1,
          max: 5,
          step: 1,
        },
        { kind: "toggle", id: "auto", label: "Auto-dismiss successes" },
      ],
      defaults: { max: 3, auto: true },
      hint: "Start or advance a job, fail one, then retry it from the note or the job row.",
    },
    props: [
      {
        name: "items",
        type: "{ id: string; title: string; detail?: string; status: \"pending\" | \"processing\" | \"success\" | \"error\"; progress?: number; action?: { label: string; onClick: () => void; busy?: boolean }; dismissible?: boolean; autoDismissMs?: number }[]",
        description: "Host-owned operations in display order. Only the first `max` are shown.",
      },
      {
        name: "onDismiss",
        type: "(id: string) => void",
        description: "Called after the dismiss animation, or when an auto-dismiss expires.",
      },
      {
        name: "max",
        type: "number",
        default: "4",
        description: "Maximum visible notes.",
      },
      {
        name: "label",
        type: "string",
        default: '"Background activity"',
        description: "Accessible name for the stack.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the root for local positioning.",
      },
    ],
    accessibility: [
      "The stack is a labelled list of real status items; the visual state is not the only carrier.",
      "One visually hidden polite live region announces start, completion and failure. Progress ticks are never announced frame by frame.",
      "Progress uses role=\"progressbar\" with a numeric value; indeterminate work omits aria-valuenow.",
      "Auto-dismiss is paused on hover and focus and resumes with the remaining time; errors do not auto-dismiss.",
      "Dismiss and action buttons are labelled, and reduced motion swaps the entry and movement for immediate updates.",
    ],
    usage: `"use client";
import { QuietStatusStack } from "@/components/lab/quiet-status-stack/quiet-status-stack";

export function ExportActivity({ jobs, dismiss }: { jobs: Job[]; dismiss: (id: string) => void }) {
  return (
    <QuietStatusStack
      max={3}
      onDismiss={dismiss}
      items={jobs.map((job) => ({
        id: job.id,
        title: job.name,
        detail: job.note,
        status: job.status,
        progress: job.status === "processing" ? job.progress : undefined,
        action: job.status === "error"
          ? { label: "Retry", onClick: () => job.retry() }
          : undefined,
        autoDismissMs: job.status === "success" ? 6000 : undefined,
      }))}
    />
  );
}`,
    demoNote:
      "A fictional processing desk with four jobs. Starting, advancing, failing, retrying and opening a job all update the job record; the note stack is derived from that state, never simulated separately.",
    designDecisions:
      [
        "Existing notes are FLIP-measured when the list changes, while the new note enters on top of that movement. The stack feels like one surface rearranging, not several cards restarting.",
        "Errors and processing work sort to the top so the visible limit never hides the item that needs attention.",
        "The component handles timing and pause semantics; the host owns the operation. That keeps the notification honest: it cannot claim success the job has not reported.",
      ],
    pairsWith: ["progressive-action"],
    order: 19,
  },
  {
    slug: "liquid-segmented",
    name: "Liquid Segmented Control",
    tagline: "A selection surface with a little momentum.",
    summary:
      "A radiogroup segmented control whose selection surface is measured from the chosen label, glides between slots and gains a few pixels toward the direction of travel. Keyboard selection and focus move together.",
    category: "Input",
    tags: ["segmented", "radiogroup", "keyboard", "density"],
    status: "stable",
    tech: ["React", "ResizeObserver", "CSS"],
    dependencies: [],
    files: [
      {
        path: "components/lab/liquid-segmented/liquid-segmented.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/liquid-segmented/liquid-segmented.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "size",
          label: "Control size",
          options: [
            { value: "md", label: "Regular" },
            { value: "sm", label: "Small" },
          ],
        },
        { kind: "toggle", id: "stretch", label: "Travel stretch" },
        { kind: "toggle", id: "disable", label: "Disable Spacious" },
      ],
      defaults: { size: "md", stretch: true, disable: false },
      hint: "Use arrow keys, Home or End. Watch the shelf reflow as density changes.",
    },
    props: [
      {
        name: "options",
        type: "{ value: string; label: string; disabled?: boolean }[]",
        description: "The choices, in visual order.",
      },
      {
        name: "value",
        type: "string",
        description: "Controlled selected value.",
      },
      {
        name: "onChange",
        type: "(value: string) => void",
        description: "Called when the selection changes by click or keyboard.",
      },
      {
        name: "label",
        type: "string",
        description: "Accessible name for the radiogroup.",
      },
      {
        name: "size",
        type: '"sm" | "md"',
        default: '"md"',
        description: "Control height and label scale.",
      },
      {
        name: "stretch",
        type: "boolean",
        default: "true",
        description: "Allow the brief directional stretch during travel.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the root for local layout.",
      },
    ],
    accessibility: [
      "Exposes a labelled radiogroup with radio roles, aria-checked and a roving tab stop on the current option.",
      "Arrow keys move selection and focus together; Home and End reach the first and last enabled options; disabled options are skipped.",
      "The moving surface is decorative. Text contrast and the focus ring do not depend on its position.",
      "The selection state is announced by the radio semantics, not by colour or motion.",
      "The stretch and glide are removed under reduced motion; the surface changes position instantly.",
    ],
    usage: `"use client";
import { useState } from "react";
import { LiquidSegmented } from "@/components/lab/liquid-segmented/liquid-segmented";

export function DensityControl() {
  const [density, setDensity] = useState("comfortable");
  return (
    <LiquidSegmented
      label="Layout density"
      value={density}
      onChange={setDensity}
      options={[
        { value: "compact", label: "Compact" },
        { value: "comfortable", label: "Comfortable" },
        { value: "spacious", label: "Spacious" },
      ]}
    />
  );
}`,
    demoNote:
      "A reading-room density switcher. Compact removes excerpts and avatars, comfortable shows a balanced row, and spacious reveals notes and more generous spacing. The selected option can be disabled from the preview controls.",
    designDecisions: [
      "The surface is measured from the selected button, not built as equal fractions. Labels of different lengths receive an honest pill.",
      "The stretch is capped at 18px and only lasts for the first 190ms of travel. It reads as weight, not as a rubber band.",
      "The control and the content share a single state value; changing density actually changes the sample interface's spacing and information, not just the control decoration.",
    ],
    pairsWith: ["scrub-number"],
    order: 20,
  },
  {
    slug: "edge-reveal",
    name: "Edge Reveal",
    tagline: "The detail enters from the edge you chose.",
    summary:
      "A directional card reveal for editorial galleries. The overlay enters from the pointer's nearest edge and leaves toward the exit edge; title and category stay visible at rest, and focus opens the same layer for keyboard users.",
    category: "Motion",
    tags: ["hover", "direction", "portfolio", "focus"],
    status: "stable",
    tech: ["React", "Pointer Events", "CSS Transforms"],
    dependencies: [],
    files: [
      {
        path: "components/lab/edge-reveal/edge-reveal.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/edge-reveal/edge-reveal.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "tone",
          label: "Overlay tone",
          options: [
            { value: "dark", label: "Dark" },
            { value: "light", label: "Light" },
          ],
        },
        { kind: "toggle", id: "action", label: "Show save action" },
      ],
      defaults: { tone: "dark", action: true },
      hint: "Enter a card from a different edge. On keyboard, focus a card and press Escape to close.",
    },
    props: [
      {
        name: "title",
        type: "string",
        description: "Always-visible title and overlay heading.",
      },
      {
        name: "category",
        type: "string",
        description: "Always-visible category and overlay kicker.",
      },
      {
        name: "detail",
        type: "ReactNode",
        description: "Supplementary copy revealed in the overlay.",
      },
      {
        name: "media",
        type: "ReactNode",
        description: "The image, illustration or composition filling the card.",
      },
      {
        name: "action",
        type: "ReactNode",
        description: "A real action inside the overlay, usually a button or link.",
      },
      {
        name: "tone",
        type: '"light" | "dark"',
        default: '"dark"',
        description: "Overlay and scrim colour treatment.",
      },
      {
        name: "ratio",
        type: "string",
        default: '"4 / 5"',
        description: "Any CSS aspect-ratio, including wide and square cards.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the card.",
      },
      {
        name: "style",
        type: "CSSProperties",
        description: "Merged with the aspect-ratio custom property.",
      },
    ],
    accessibility: [
      "The card is a labelled focusable group; focusing it opens the same overlay a pointer would reveal.",
      "Escape closes the overlay and returns focus to the card. Tab moves into the action while the layer is open.",
      "The overlay is inert and aria-hidden while closed, so hidden actions are not tab stops.",
      "Title and category are always visible at rest; the additional detail is never required to identify the card.",
      "On coarse pointers a visible tap hint replaces hover, and tapping toggles the layer. Reduced motion swaps travel for a fade.",
    ],
    usage: `import { EdgeReveal } from "@/components/lab/edge-reveal/edge-reveal";

export function PortfolioCard() {
  return (
    <EdgeReveal
      title="Lumen"
      category="Brand systems"
      detail="A low-light identity for a repertory cinema."
      media={<img src="/work/lumen.jpg" alt="" />}
      ratio="4 / 5"
      action={<a href="/work/lumen">View case study</a>}
    />
  );
}`,
    demoNote:
      "A six-project editorial gallery made from code-drawn studies. Each card reveals its description and a save action from the edge the pointer used; the shortlist count updates in the header. Tone and action visibility are configurable.",
    designDecisions: [
      "The nearest edge is computed from the pointer's distance to each side at entry, and again at exit, so the direction is a property of the gesture rather than a fixed preset.",
      "The overlay is the only moving layer; the media gets a 2.5% scale at most. Full-card zoom would obscure which edge was chosen.",
      "Mobile gets an explicit tap hint and a persistent title/category instead of a hover-only interaction that touch cannot discover.",
    ],
    pairsWith: ["shared-moment-gallery", "lens-reveal"],
    order: 21,
  },
  {
    slug: "number-drift",
    name: "Number Drift",
    tagline: "Only the digits that changed need to move.",
    summary:
      "An animated numeric display that aligns formatted output from the right and rolls each changed digit in the direction of the value. Separators and unchanged digits stay put, and the final value is announced once.",
    category: "Motion",
    tags: ["numbers", "digits", "metrics", "Intl"],
    status: "stable",
    tech: ["React", "Intl.NumberFormat", "CSS Animations"],
    dependencies: [],
    files: [
      {
        path: "components/lab/number-drift/number-drift.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/number-drift/number-drift.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "precision",
          label: "Precision",
          options: [
            { value: "natural", label: "Natural" },
            { value: "one", label: "1 decimal" },
            { value: "two", label: "2 decimals" },
          ],
        },
        { kind: "toggle", id: "compact", label: "Compact large values" },
        { kind: "toggle", id: "deltas", label: "Show deltas" },
      ],
      defaults: { precision: "natural", compact: false, deltas: true },
      hint: "Use the +/− steppers, then Randomize. Unchanged digits should stay completely still.",
    },
    props: [
      {
        name: "value",
        type: "number",
        description: "The numeric value to display.",
      },
      {
        name: "locale",
        type: "string",
        description: "Locale passed to Intl.NumberFormat; inherits the runtime default when omitted.",
      },
      {
        name: "format",
        type: "Intl.NumberFormatOptions",
        description: "Currency, percent, compact notation, fraction digits and sign display.",
      },
      {
        name: "prefix",
        type: "string",
        description: "Static text before the number, such as a currency symbol.",
      },
      {
        name: "suffix",
        type: "string",
        description: "Static text after the number, such as a unit.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the inline root.",
      },
    ],
    accessibility: [
      "The rolling digits are aria-hidden decoration; a visually hidden span carries the final prefix, formatted value and suffix once.",
      "No live region is attached by default, so a rapidly updating metric cannot flood a screen reader.",
      "Unchanged digits keep their DOM nodes, and all numeric cells use tabular figures for stable widths.",
      "Reduced motion sets every roll directly to its final value with no animation.",
    ],
    usage: `import { NumberDrift } from "@/components/lab/number-drift/number-drift";

export function Revenue({ value }: { value: number }) {
  return (
    <NumberDrift
      value={value}
      locale="en-GB"
      prefix="£"
      format={{ maximumFractionDigits: 0 }}
    />
  );
}`,
    demoNote:
      "A printed annual-review board with four metrics. Each row has its own steppers; the header can increase or decrease everything, randomize, reset and change precision. Compact notation is available for the large values.",
    designDecisions: [
      "Formatted characters are aligned from the right, so growing a number does not disturb the units, decimal point or separator positions relative to the digits.",
      "A digit rolls through the shortest directional path: 9→0 on an increase is one step, not nine. Decrease runs the strip the other way.",
      "The number is right-aligned inside a fixed metric column. Width changes happen at the left edge, away from the unit and the reading anchor.",
    ],
    pairsWith: ["scrub-number", "signal-field"],
    order: 22,
  },
  {
    slug: "shared-moment-gallery",
    name: "Shared Moment Gallery",
    tagline: "The image keeps its place when the room changes.",
    summary:
      "A grid-to-detail gallery with a measured shared-element flight. The selected study lifts from its thumbnail into the reading room, captions arrive in sequence, and closing returns the visual to its source card.",
    category: "Media",
    tags: ["gallery", "shared element", "dialog", "FLIP"],
    status: "stable",
    tech: ["React", "Web Animations API", "Portal", "Focus Management"],
    dependencies: [],
    files: [
      {
        path: "components/lab/shared-moment-gallery/shared-moment-gallery.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/shared-moment-gallery/shared-moment-gallery.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "layout",
          label: "Grid rhythm",
          options: [
            { value: "editorial", label: "Editorial" },
            { value: "uniform", label: "Uniform" },
          ],
        },
        { kind: "toggle", id: "captions", label: "Show dates in grid" },
      ],
      defaults: { layout: "editorial", captions: true },
      hint: "Open a study, use the arrow keys, then Escape. Focus should return to the card you opened.",
    },
    props: [
      {
        name: "items",
        type: "{ id: string; title: string; category: string; date: string; caption: string; visual: ReactNode; alt: string; span?: \"standard\" | \"tall\" | \"wide\" }[]",
        description: "The studies, their visuals and their accessible descriptions. `span` controls the thumbnail ratio.",
      },
      {
        name: "label",
        type: "string",
        default: '"Gallery"',
        description: "Accessible name for the collection.",
      },
      {
        name: "layout",
        type: '"editorial" | "uniform"',
        default: '"editorial"',
        description: "Editorial masonry rhythm or an even grid.",
      },
      {
        name: "captions",
        type: "boolean",
        default: "true",
        description: "Show dates beside categories in the grid.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the root for local layout.",
      },
    ],
    accessibility: [
      "Cards are real buttons labelled with title and category; the artwork itself is not the only accessible name.",
      "The detail view is a modal dialog with a title, caption description, containment for Tab and Shift+Tab, and focus returned to the source card.",
      "Escape closes; Left and Right move through the collection; the close and next/previous controls are labelled buttons.",
      "Body scroll is locked with scrollbar compensation while the reading room is open.",
      "The shared flight uses FLIP rather than the View Transitions API, so it has the same behaviour in every supported browser. Reduced motion replaces it with an immediate open and close.",
      "Each study exposes a written alt description in the detail view, not only the photograph.",
    ],
    usage: `"use client";
import { SharedMomentGallery } from "@/components/lab/shared-moment-gallery/shared-moment-gallery";

export function Studies() {
  return (
    <SharedMomentGallery
      items={studies.map((study) => ({
        id: study.id,
        title: study.title,
        category: study.category,
        date: study.date,
        caption: study.caption,
        alt: study.alt,
        visual: <img src={study.image} alt="" />,
        span: study.span,
      }))}
    />
  );
}`,
    demoNote:
      "Six code-drawn field studies in an editorial grid. The detail view keeps the same visual, adds the caption and alt description, and supports next/previous. The grid rhythm and date captions are configurable.",
    designDecisions: [
      "A real element is measured on both sides of the transition: the source card and the detail media. The visual is not a screenshot clone, so it remains sharp and the same component content can be reused.",
      "The return path measures the source card again at close. If the grid has not changed underneath the dialog, the visual lands exactly where the reader left it.",
      "The panel chrome fades while the media travels, so closing reads as one object leaving rather than a whole modal shrinking into a card.",
    ],
    pairsWith: ["edge-reveal", "focus-stack"],
    order: 23,
  },
  {
    slug: "lightfield-surface",
    name: "Lightfield Surface",
    tagline: "A small amount of physical light, not a glow.",
    summary:
      "A card that catches light from the pointer through a damped highlight and a heavily constrained tilt. The animation loop stops when the surface settles, and coarse pointers or reduced-motion users receive the static finish.",
    category: "Media",
    tags: ["pointer", "light", "product", "tilt"],
    status: "stable",
    tech: ["React", "Pointer Events", "requestAnimationFrame", "CSS"],
    dependencies: [],
    files: [
      {
        path: "components/lab/lightfield-surface/lightfield-surface.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/lightfield-surface/lightfield-surface.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "intensity",
          label: "Light intensity",
          min: 0,
          max: 1,
          step: 0.05,
          unit: "percent",
        },
        {
          kind: "slider",
          id: "tilt",
          label: "Micro tilt (degrees)",
          min: 0,
          max: 6,
          step: 1,
        },
        {
          kind: "slider",
          id: "highlight",
          label: "Highlight size",
          min: 20,
          max: 90,
          step: 2,
          unit: "percent",
        },
        {
          kind: "choice",
          id: "finish",
          label: "Surface finish",
          options: [
            { value: "matte", label: "Matte" },
            { value: "satin", label: "Satin" },
            { value: "gloss", label: "Gloss" },
          ],
        },
        { kind: "toggle", id: "disabled", label: "Lighting off" },
      ],
      defaults: {
        intensity: 0.5,
        tilt: 3,
        highlight: 52,
        finish: "satin",
        disabled: false,
      },
      hint: "Move across a card, then leave it. The surface should settle, not snap.",
    },
    props: [
      {
        name: "children",
        type: "ReactNode",
        description: "The card surface content.",
      },
      {
        name: "intensity",
        type: "number",
        default: "0.5",
        description: "Highlight strength from 0–1.",
      },
      {
        name: "tilt",
        type: "number",
        default: "3",
        description: "Maximum tilt in degrees; clamped to 6.",
      },
      {
        name: "highlight",
        type: "number",
        default: "52",
        description: "Highlight radius as a percentage of the surface.",
      },
      {
        name: "finish",
        type: '"matte" | "satin" | "gloss"',
        default: '"satin"',
        description: "Surface response: diffuse, balanced or a sharper specular streak.",
      },
      {
        name: "focusable",
        type: "boolean",
        default: "false",
        description: "Make the surface itself a tab stop with a visible focus ring.",
      },
      {
        name: "disabled",
        type: "boolean",
        default: "false",
        description: "Stop pointer response and show the static finish.",
      },
      {
        name: "className",
        type: "string",
        description: "Forwarded to the root.",
      },
      {
        name: "style",
        type: "CSSProperties",
        description: "Merged with the lightfield custom properties.",
      },
    ],
    accessibility: [
      "The light and tilt are decorative; all content remains fully readable and operable without them.",
      "A focusable surface has a visible focus ring and a static off-centre highlight; focus-within also lifts the light.",
      "Coarse pointers and prefers-reduced-motion receive a fixed light treatment with no tilt.",
      "The damping loop only runs while the pointer is moving or the surface is settling, then cancels itself.",
      "The disabled prop stops pointer response without changing layout or removing any content.",
    ],
    usage: `import { LightfieldSurface } from "@/components/lab/lightfield-surface/lightfield-surface";

export function ProductCard() {
  return (
    <LightfieldSurface intensity={0.55} tilt={3} highlight={50} finish="satin">
      <article style={{ padding: 20 }}>
        <img src="/objects/vessel.jpg" alt="Vessel 04 in matte stoneware" />
        <h3>Vessel 04</h3>
      </article>
    </LightfieldSurface>
  );
}`,
    demoNote:
      "Three material studies on a dark showroom wall. The preview controls change intensity, tilt, highlight size and finish across all three; lighting can be switched off entirely. Selecting an object updates the sample viewing.",
    designDecisions: [
      "The pointer target is damped toward the current light at 18% per frame. That small lag is what makes the surface feel lit rather than cursor-attached.",
      "The light lives above the content in screen blend mode, while the plane's tilt is clamped to six degrees. The result is depth and a specular shift, not a rotating card.",
      "The loop compares the target and current values and cancels itself when settled. A page of twelve cards at rest runs nothing.",
    ],
    pairsWith: ["soft-snap", "edge-reveal"],
    order: 24,
  },
  {
    slug: "spotlight-cards",
    designDecisions: [
      "One light for the whole group, not one per card: the borders of neighbouring cards glow across the gap, so the grid reads as a single surface.",
      "The light eases toward the pointer and rests as a gentle highlight with no pointer. Decorative only: never encode state in it.",
    ],
    pairsWith: ["lightfield-surface", "reflow-grid"],
    name: "Spotlight Cards",
    tagline: "One soft light across a whole grid of cards, borders included.",
    summary:
      "Feature grids tend to be a row of identical boxes that all react at once, or not at all. Here a single light follows the pointer across the whole group: each card's border and surface catch it where the pointer is near, and the borders glow in the gaps between cards too. Touch and idle states rest on a gentle highlight, keyboard focus parks the light on the focused card, and cards are real links or buttons when you give them an href or onSelect.",
    category: "Motion",
    tags: ["cards", "pointer", "light", "grid"],
    status: "stable",
    tech: ["React", "Pointer Events", "CSS custom properties"],
    dependencies: [],
    files: [
      {
        path: "components/lab/spotlight-cards/spotlight-cards.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/spotlight-cards/spotlight-cards.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "size",
          label: "Light size",
          min: 120,
          max: 420,
          step: 10,
          unit: "px",
        },
        {
          kind: "choice",
          id: "glow",
          label: "Glow",
          options: [
            { value: "acid", label: "Acid" },
            { value: "violet", label: "Violet" },
            { value: "coral", label: "Coral" },
          ],
        },
        {
          kind: "choice",
          id: "columns",
          label: "Columns",
          options: [
            { value: "2", label: "Two" },
            { value: "3", label: "Three" },
          ],
        },
      ],
      defaults: { size: 240, glow: "acid", columns: "3" },
      hint: "Move across the grid, including the gaps, or press Tab to walk the cards.",
    },
    props: [
      {
        name: "items",
        type: "{ id: string; title: string; body: string; tag?: string; icon?: ReactNode; href?: string }[]",
        description:
          "The cards. An item with an href renders as a link; the icon is decorative and hidden from assistive tech.",
      },
      {
        name: "columns",
        type: "number",
        default: "3",
        description:
          "Desktop column count. The grid steps down to two and then one column as its container narrows.",
      },
      {
        name: "radius",
        type: "number",
        default: "18",
        description: "Card corner radius in px.",
      },
      {
        name: "glow",
        type: "string",
        default: '"#e5e94b"',
        description: "Colour of the light: the surface tint and the pool in the gaps.",
      },
      {
        name: "edge",
        type: "string",
        default: "ink (#252620)",
        description: "Colour the borders take where the light touches them.",
      },
      {
        name: "size",
        type: "number",
        default: "240",
        description: "Radius of the light in px.",
      },
      {
        name: "onSelect",
        type: "(item: SpotlightItem) => void",
        description:
          "Called when a card is activated. Without an href, cards become buttons.",
      },
      {
        name: "label",
        type: "string",
        description: "Accessible name for the group.",
      },
    ],
    accessibility: [
      "Cards are real links or buttons when href or onSelect is given, so Tab, Enter and Space work natively; each is named by its title and described by its body.",
      "Keyboard focus draws a visible outline and parks the light on the focused card.",
      "With no pointer (touch, idle) the light rests as a static highlight; nothing depends on hover to be readable.",
      "prefers-reduced-motion: the light jumps to its target without easing and the fades are removed.",
    ],
    usage: `import { SpotlightCards } from "@/components/lab/spotlight-cards/spotlight-cards";

export function Features() {
  return (
    <SpotlightCards
      label="Features"
      columns={3}
      glow="#e5e94b"
      items={[
        { id: "sync", tag: "Sync", title: "Offline first", body: "Edit on a plane." },
        { id: "history", tag: "History", title: "Every version", body: "Restore a paragraph." },
      ]}
      onSelect={(item) => open(item.id)}
    />
  );
}`,
    demoNote:
      "A product-features grid. Move across it, through the gaps too, or press Tab: the light follows the pointer, rests when it leaves, and parks on the focused card.",
    order: 25,
  },
  {
    slug: "velocity-marquee",
    designDecisions: [
      "Scroll velocity changes the speed and a reversal flips the direction. The multiplier eases through zero when it flips, so the row slows, turns and speeds up rather than jumping.",
      "Anything that moves on its own needs a way to stop: hover and focus hold it, `paused` lets the host add a visible control, and reduced motion replaces it with a still, scrollable row.",
    ],
    pairsWith: ["number-drift", "lightfield-surface"],
    name: "Velocity Marquee",
    tagline: "An endless row that speeds up, flips and leans with your scroll.",
    summary:
      "A marquee that drifts at a calm base speed and answers the page: scroll faster and it speeds up in proportion, scroll the other way and it turns around, with a light skew that leans into the motion. One transform per frame, a frame loop that runs only while the row is on screen and the tab is visible, and a seamless wrap over copies sized to the width. Reduced motion gives a still row you can scroll by hand.",
    category: "Motion",
    tags: ["marquee", "scroll", "velocity", "text"],
    status: "stable",
    tech: ["React", "requestAnimationFrame", "IntersectionObserver"],
    dependencies: [],
    files: [
      {
        path: "components/lab/velocity-marquee/velocity-marquee.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/velocity-marquee/velocity-marquee.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "baseSpeed",
          label: "Base speed",
          min: 0,
          max: 240,
          step: 10,
          unit: "px",
        },
        {
          kind: "slider",
          id: "velocityGain",
          label: "Velocity gain",
          min: 0,
          max: 3,
          step: 0.1,
          unit: "multiplier",
        },
        { kind: "toggle", id: "skew", label: "Skew" },
      ],
      defaults: { baseSpeed: 60, velocityGain: 1, skew: true },
      hint: "Scroll the article: the rows speed up, and flip when you scroll back up.",
    },
    props: [
      {
        name: "items",
        type: "(ReactNode | { id: string | number; content: ReactNode })[]",
        description:
          "What the row shows. Use { id, content } for stable keys. Only the first list is exposed to assistive tech.",
      },
      {
        name: "baseSpeed",
        type: "number",
        default: "60",
        description: "Resting speed in px per second.",
      },
      {
        name: "velocityGain",
        type: "number",
        default: "1",
        description:
          "How strongly scroll velocity adds to the speed. At 1, scrolling at 1000 px/s doubles it.",
      },
      {
        name: "direction",
        type: "1 | -1",
        default: "1",
        description: "1 travels left, -1 travels right.",
      },
      {
        name: "gap",
        type: "number",
        default: "32",
        description: "Space between items in px.",
      },
      {
        name: "pauseOnHover",
        type: "boolean",
        default: "true",
        description: "Ease to a stop under the pointer. Focus inside the row always pauses it.",
      },
      {
        name: "skew",
        type: "boolean",
        default: "true",
        description: "Lean into the motion in proportion to scroll velocity.",
      },
      {
        name: "repeat",
        type: "number",
        description: "Total copies of the list. Measured to fill the width when omitted.",
      },
      {
        name: "paused",
        type: "boolean",
        default: "false",
        description: "Pause from outside, for a visible pause control.",
      },
      {
        name: "fade",
        type: "boolean",
        default: "false",
        description: "Fade the left and right edges.",
      },
      {
        name: "label",
        type: "string",
        description: "Accessible name for the row.",
      },
    ],
    accessibility: [
      "One accessible list: the duplicate copies are aria-hidden and inert, so screen readers read the items once and Tab never lands in a copy.",
      "Hover and focus inside the row pause it, and a `paused` prop lets you ship a visible pause control (WCAG 2.2.2).",
      "prefers-reduced-motion: no automatic movement; the row is a still, keyboard-scrollable region.",
      "The frame loop stops when the row is off screen or the tab is hidden.",
    ],
    usage: `import { VelocityMarquee } from "@/components/lab/velocity-marquee/velocity-marquee";

export function Band() {
  return (
    <VelocityMarquee
      label="Reading modes"
      baseSpeed={60}
      velocityGain={1}
      items={["Slow down", "Speed up", "Look closer", "Keep going"]}
    />
  );
}`,
    demoNote:
      "A long-form reading page with two rows in opposite directions. Scroll the article to push them, scroll back up to flip them; the pause control stops all motion.",
    order: 26,
  },
  {
    slug: "status-pill",
    designDecisions: [
      "The pill is controlled: the host owns the process and passes `state`, so the pill never claims a save succeeded. Keep the error state actionable (Retry) rather than letting it sit as a dead label.",
      "Width is measured, not guessed. A hidden copy of the current face sizes the capsule and the width transitions to it, so a longer label never jumps the layout.",
    ],
    pairsWith: ["progressive-action", "failure-recovery"],
    name: "Status Pill",
    tagline: "One capsule that morphs through idle, saving, saved and failed.",
    summary:
      "Saving is a small story: a draft, some work, a padlock closing, sometimes a failure. This pill tells it in one place. As the state changes its width eases to fit the new label, the old face blurs away while the new one slides in, and the icons draw themselves: a ring that fills with real progress, a padlock whose shackle closes, a check, an alert. It is fully controlled, announces every label politely, and becomes a real button when a state — usually error — needs an action.",
    category: "Systems",
    tags: ["status", "progress", "morph", "feedback", "button"],
    status: "stable",
    tech: ["React", "CSS transitions", "SVG", "ResizeObserver"],
    dependencies: [],
    files: [
      {
        path: "components/lab/status-pill/status-pill.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/status-pill/status-pill.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "tone",
          label: "Tone",
          options: [
            { value: "ink", label: "Ink" },
            { value: "paper", label: "Paper" },
            { value: "acid", label: "Acid" },
          ],
        },
        {
          kind: "toggle",
          id: "offline",
          label: "Simulate offline",
        },
        {
          kind: "slider",
          id: "delay",
          label: "Save delay",
          min: 400,
          max: 4000,
          step: 100,
          unit: "ms",
        },
      ],
      defaults: {
        tone: "ink",
        offline: false,
        delay: 1400,
      },
      hint: "Type in the document to start a save. Turn on offline to see it fail, then press the pill to retry.",
    },
    props: [
      {
        name: "state",
        type: '"idle" | "working" | "done" | "error"',
        description: "Where the process is. The component is fully controlled.",
      },
      {
        name: "labels",
        type: "Partial<Record<StatusPillState, string>>",
        default: '{ idle: "Ready", working: "Working…", done: "Done", error: "Failed" }',
        description: "Label for each state. Missing entries use the defaults.",
      },
      {
        name: "progress",
        type: "number",
        description:
          "Progress of the working state from 0 to 1; fills the ring. Leave it out for an indeterminate spinner.",
      },
      {
        name: "showPercent",
        type: "boolean",
        default: "false",
        description: "Append a tabular percentage to the working label when progress is set.",
      },
      {
        name: "tone",
        type: '"ink" | "paper" | "acid"',
        default: '"ink"',
        description: "Surface of the pill. Success and error accents adapt to each tone.",
      },
      {
        name: "doneIcon",
        type: '"lock" | "check"',
        default: '"lock"',
        description: "Glyph for the done state: a padlock that closes, or a check that draws itself.",
      },
      {
        name: "icon",
        type: "Partial<Record<StatusPillState, ReactNode>>",
        description: "Replace the built-in glyph of any state with your own node.",
      },
      {
        name: "onClick",
        type: "() => void",
        description:
          "Turns the pill into a real button. It only acts in `actionStates`, e.g. to retry a failed sync.",
      },
      {
        name: "actionStates",
        type: "StatusPillState[]",
        default: '["error"]',
        description: "States in which the pill is actionable and `onClick` fires.",
      },
    ],
    accessibility: [
      "A visually hidden role=\"status\" region with aria-live=\"polite\" announces each new label once; the visible faces are aria-hidden so nothing is read twice.",
      "With onClick the pill is a native button named by its current label. It stays the same element across states, so focus is never lost when a retry moves error to working.",
      "Outside actionStates the button is aria-disabled and leaves the tab order, unless it already holds focus.",
      "Reduced motion: states swap instantly, the width does not animate, and nothing draws; the spinner is replaced by a still arc, and the label alone carries the meaning.",
    ],
    usage: `import { StatusPill } from "@/components/lab/status-pill/status-pill";

export function SaveStatus({ state, progress, retry }) {
  return (
    <StatusPill
      state={state}
      progress={progress}
      showPercent
      labels={{
        idle: "Draft",
        working: "Saving…",
        done: "Saved",
        error: "Sync failed · Retry",
      }}
      onClick={retry}
    />
  );
}`,
    demoNote:
      "A document editor header. Typing starts a debounced save: the pill goes from Draft to Saving with a filling ring, then closes a padlock on Saved. With offline on, the same save fails and the pill becomes a Retry button.",
    order: 27,
  },
  {
    slug: "scramble-text",
    designDecisions: [
      "Every character is a fixed cell sized by its real glyph, so the line never reflows while it decodes. The price is that kerning and ligatures between letters are not applied; at display sizes this is rarely visible.",
      "Decoding is a statement about arrival. Use it for headlines and state changes, not for text people need to scan or copy straight away.",
    ],
    pairsWith: ["number-drift", "velocity-marquee"],
    name: "Scramble Text",
    tagline: "Headlines that decode from glyph soup, one character at a time.",
    summary:
      "A line of type resolves left to right out of random glyphs: each character locks in with a flash of highlight, and the real string is what assistive tech reads, once. It starts on mount, on scroll into view, on hover, or when you call play(); changing the text replays it. Nothing shifts while it runs, and reduced motion shows the final text immediately.",
    category: "Motion",
    tags: ["text", "type", "decode", "reveal", "headline"],
    status: "stable",
    tech: ["React", "requestAnimationFrame", "IntersectionObserver"],
    dependencies: [],
    files: [
      {
        path: "components/lab/scramble-text/scramble-text.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/scramble-text/scramble-text.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "duration",
          label: "Duration",
          min: 300,
          max: 2400,
          step: 100,
          unit: "ms",
        },
        {
          kind: "choice",
          id: "charset",
          label: "Charset",
          options: [
            { value: "letters", label: "Letters" },
            { value: "symbols", label: "Symbols" },
            { value: "binary", label: "Binary" },
          ],
        },
        {
          kind: "choice",
          id: "trigger",
          label: "Trigger",
          options: [
            { value: "mount", label: "Mount" },
            { value: "inview", label: "In view" },
            { value: "hover", label: "Hover" },
            { value: "manual", label: "Manual" },
          ],
        },
      ],
      defaults: {
        duration: 900,
        charset: "letters",
        trigger: "mount",
      },
      hint: "Use Decode again to replay, pick a phrase from the list, or switch the trigger to hover and move over the headline.",
    },
    props: [
      {
        name: "text",
        type: "string",
        description: "The final string. Changing it replays the decode.",
      },
      {
        name: "as",
        type: "ElementType",
        default: '"span"',
        description: 'Element to render, e.g. "h1" or "p".',
      },
      {
        name: "duration",
        type: "number",
        default: "900",
        description: "Total decode time in milliseconds, until the last character locks.",
      },
      {
        name: "stagger",
        type: "number",
        description:
          "Gap in milliseconds between one character locking and the next. Omit it for even spacing over the last ~78% of the duration; a fixed value is compressed for long text.",
      },
      {
        name: "charset",
        type: "string",
        default: "letters",
        description:
          "Glyphs drawn from while a character is unresolved. SCRAMBLE_CHARSETS exports letters, symbols and binary.",
      },
      {
        name: "trigger",
        type: '"mount" | "inview" | "hover" | "manual"',
        default: '"mount"',
        description:
          "When the decode starts: on first render, on first scroll into view, on pointer enter or focus, or only through play() and replayKey.",
      },
      {
        name: "replayKey",
        type: "string | number",
        description: "Change it to replay the decode.",
      },
      {
        name: "onDone",
        type: "() => void",
        description: "Called once every character has locked in.",
      },
      {
        name: "ref",
        type: "Ref<ScrambleTextHandle>",
        description: "Exposes play() to replay the decode imperatively.",
      },
      {
        name: "tabIndex",
        type: "number",
        description:
          "Makes the element focusable. With trigger=\"hover\", pass 0 so keyboard users can start the decode by focusing it.",
      },
    ],
    accessibility: [
      "The real text is exposed once through a visually hidden copy; the scrambling layer is aria-hidden, so a screen reader never hears glyph soup.",
      "Server markup is the final text, so it reads and indexes without JavaScript.",
      "Reduced motion: the final text appears immediately, with no soup and no flash.",
      "Hover is never the only way in: the hover trigger also starts on focus, and play() works for any trigger.",
    ],
    usage: `import { useRef } from "react";
import {
  ScrambleText,
  type ScrambleTextHandle,
} from "@/components/lab/scramble-text/scramble-text";

export function Hero() {
  const ref = useRef<ScrambleTextHandle>(null);
  return (
    <ScrambleText
      ref={ref}
      as="h1"
      text="Set in type. Built to move."
      duration={900}
      trigger="inview"
      onDone={() => console.log("decoded")}
    />
  );
}`,
    demoNote:
      "An editorial hero. The headline decodes on the chosen trigger; a list of phrases drives a second line that replays whenever its text changes, and Cycle steps through them.",
    order: 28,
  },
  {
    slug: "fan-stack",
    designDecisions: [
      "The fan is a spatial index of a small set. It suits three to seven items you recognise by sight; past that, use a grid or a list.",
      "Hover is a convenience, never the only path: the stack is a real disclosure button, and touch and keyboard open it the same way.",
    ],
    pairsWith: ["focus-stack", "shared-moment-gallery"],
    name: "Fan Stack",
    tagline: "A pile of cards that fans into an arc so you can pick one by sight.",
    summary:
      "Recent files, receipts, photos and drafts are things people recognise by their face, not their name. Fan Stack keeps them as a tidy pile until asked, then spreads them on springs: neighbours part around the card you point at, and a pick lifts forward and straightens while the rest tuck back. The stack is a real disclosure button, the fanned cards are a keyboard list, and reduced motion swaps the arc for a plain row.",
    category: "Media",
    tags: ["cards", "stack", "disclosure", "spring", "keyboard"],
    status: "stable",
    tech: ["React", "CSS transforms", "linear() easing", "ARIA disclosure"],
    dependencies: [],
    files: [
      {
        path: "components/lab/fan-stack/fan-stack.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/fan-stack/fan-stack.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "spread",
          label: "Spread (degrees)",
          min: 24,
          max: 110,
          step: 2,
        },
        {
          kind: "slider",
          id: "lift",
          label: "Lift",
          min: 8,
          max: 64,
          step: 2,
          unit: "px",
        },
        {
          kind: "choice",
          id: "trigger",
          label: "Opens on",
          options: [
            { value: "hover", label: "Hover" },
            { value: "click", label: "Click" },
          ],
        },
      ],
      defaults: {
        spread: 64,
        lift: 28,
        trigger: "hover",
      },
      hint: "Hover the stack, or tab to the button and press Enter. Arrow keys move along the fan, Enter lifts a card, Esc returns.",
    },
    props: [
      {
        name: "items",
        type: "{ id: string; title: string; meta?: string; visual: ReactNode }[]",
        description:
          "The cards, back to front. `visual` is the card face; the last item sits on top of the closed stack.",
      },
      {
        name: "open / defaultOpen / onOpenChange",
        type: "boolean / boolean / (open: boolean) => void",
        default: "false",
        description: "Controlled or uncontrolled open state of the fan.",
      },
      {
        name: "selectedId / defaultSelectedId / onSelect",
        type: "string | null / string | null / (id: string | null) => void",
        default: "null",
        description:
          "The lifted card. `onSelect` reports the picked id, or `null` when the pick is dismissed.",
      },
      {
        name: "spread",
        type: "number",
        default: "64",
        description: "Total fan angle in degrees, end card to end card.",
      },
      {
        name: "lift",
        type: "number",
        default: "28",
        description: "How far in px a hovered or picked card rises out of the fan.",
      },
      {
        name: "trigger",
        type: '"hover" | "click"',
        default: '"hover"',
        description:
          "Whether a mouse hover fans the stack out. Click, tap and keyboard always work.",
      },
      {
        name: "cardWidth",
        type: "number",
        default: "150",
        description:
          "Card width in px (cards are 3:4). The whole stack scales down to fit a narrower parent.",
      },
      {
        name: "label",
        type: "string",
        default: '"Items"',
        description: "Accessible name of the stack, used on the disclosure button and the list.",
      },
    ],
    accessibility: [
      "The stack is a button with aria-expanded and aria-controls pointing at the card list; the closed pile is hidden from assistive tech and not tabbable.",
      "Fanned cards are list items holding buttons with a roving tabindex: ArrowLeft/Right/Up/Down, Home and End move; Enter or Space lifts a card (aria-pressed).",
      "Escape, or pressing the lifted card again, returns to the stack and puts focus back on the disclosure button.",
      "Touch uses tap to open and pick; a tap outside returns to the stack. Hover never carries a function that is not also on click and keyboard.",
      "A polite live region announces the fan and the lifted card.",
      "With prefers-reduced-motion the arc, springs and lift are replaced by a plain scrollable row that fades in; the picked card gets an outline instead of moving.",
    ],
    usage: `import { FanStack } from "@/components/lab/fan-stack/fan-stack";

const files = [
  { id: "poster", title: "Open Studio", meta: "PDF · 6 MB", visual: <PosterThumb /> },
  { id: "sheet", title: "Q3 regions", meta: "XLSX · 184K", visual: <SheetThumb /> },
  { id: "photo", title: "Serra at dusk", meta: "JPG · 4 MB", visual: <PhotoThumb /> },
];

export function RecentFiles() {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <FanStack
      items={files}
      label="Recent files"
      selectedId={picked}
      onSelect={setPicked}
      spread={64}
    />
  );
}`,
    demoNote:
      "A recent-files tray with five original flat-art cards. Fan it with hover, click or the keyboard, lift a file, and the strip below reports what you picked.",
    order: 29,
  },
  {
    slug: "radial-menu",
    designDecisions: [
      "Selection is by angle from the press point, not by distance, so the gesture is a flick rather than aim-and-travel, and a centre dead zone keeps accidental releases from choosing anything.",
      "Keep it to four to eight actions you use constantly; a ring is a shortcut surface, not a full menu.",
    ],
    pairsWith: ["spatial-command", "contextual-dock"],
    name: "Radial Menu",
    tagline: "Press and hold, flick toward an action, release.",
    summary:
      "A ring of four to eight actions blooms around the pointer on a press-and-hold, long-press or right-click. Move toward an action and it highlights by angle; release to choose, or release in the centre to cancel. It clamps inside the viewport, keeps tracking when the pointer leaves the target, and a focused target opens with Enter or Space into an ordinary role=menu with arrow keys.",
    category: "Navigation",
    tags: ["gesture", "context menu", "pointer", "touch", "keyboard"],
    status: "stable",
    tech: ["React", "Pointer Events", "Pointer capture", "Portal", "ARIA menu"],
    dependencies: [],
    files: [
      {
        path: "components/lab/radial-menu/radial-menu.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/radial-menu/radial-menu.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "radius",
          label: "Radius",
          min: 56,
          max: 120,
          step: 2,
          unit: "px",
        },
        {
          kind: "slider",
          id: "holdDelay",
          label: "Hold delay",
          min: 150,
          max: 800,
          step: 50,
          unit: "ms",
        },
        {
          kind: "choice",
          id: "trigger",
          label: "Opens on",
          options: [
            { value: "both", label: "Hold + right-click" },
            { value: "hold", label: "Hold" },
            { value: "contextmenu", label: "Right-click" },
          ],
        },
      ],
      defaults: {
        radius: 84,
        holdDelay: 350,
        trigger: "both",
      },
      hint: "Press and hold a card, move toward an action, release. Right-click, or focus a card and press Enter, for the sticky keyboard ring.",
    },
    props: [
      {
        name: "items",
        type: "{ id: string; label: string; icon: ReactNode; disabled?: boolean }[]",
        description: "Four to eight actions, laid out clockwise from the top.",
      },
      {
        name: "onSelect",
        type: "(item: RadialMenuItem) => void",
        description: "Called with the chosen item after the ring has closed.",
      },
      {
        name: "radius",
        type: "number",
        default: "84",
        description: "Distance in px from the press point to the centre of each action.",
      },
      {
        name: "holdDelay",
        type: "number",
        default: "350",
        description: "Milliseconds a press must be held before the ring opens.",
      },
      {
        name: "trigger",
        type: '"hold" | "contextmenu" | "both"',
        default: '"both"',
        description: "Press-and-hold and long-press, right-click, or either.",
      },
      {
        name: "children",
        type: "ReactNode",
        description: "The target the gesture attaches to.",
      },
      {
        name: "label / targetLabel",
        type: "string",
        default: '"Actions"',
        description: "Accessible names for the menu and for the target group.",
      },
      {
        name: "focusable",
        type: "boolean",
        default: "true",
        description:
          "Makes the target a tab stop so Enter or Space can open the ring. Turn off when the child is already focusable.",
      },
      {
        name: "onOpenChange",
        type: "(open: boolean) => void",
        description: "Fires when the ring opens or closes.",
      },
    ],
    accessibility: [
      "The ring is role=menu with role=menuitem buttons, each named by its label; the focused target opens it with Enter, Space, the Menu key or Shift+F10.",
      "On open, focus moves into the ring (the first action for keyboard users). ArrowLeft/Right/Up/Down cycle, Home and End jump, Enter or Space chooses, Escape or Tab closes and returns focus to where it was.",
      "A hold ring shows progress while pressing. A press that moves more than a few pixels, or ends early, is treated as an ordinary click or scroll and never opens the ring.",
      "Pointer capture keeps the gesture alive when the pointer leaves the target; pointer cancel, scroll, resize and Escape all close the ring without choosing.",
      "Touch: long-press opens the ring and the native context menu is suppressed only during the gesture; the ring clamps inside the visible viewport.",
      "With prefers-reduced-motion the ring appears at once with no staggered pop or hold-ring animation. Disabled actions stay visible and are skipped by keyboard and pointer.",
    ],
    usage: `import { RadialMenu } from "@/components/lab/radial-menu/radial-menu";

const actions = [
  { id: "pin", label: "Pin", icon: <PinIcon /> },
  { id: "duplicate", label: "Duplicate", icon: <CopyIcon /> },
  { id: "colour", label: "Colour", icon: <DropIcon /> },
  { id: "share", label: "Share", icon: <ShareIcon /> },
  { id: "delete", label: "Delete", icon: <TrashIcon /> },
];

export function BoardCard({ card }) {
  return (
    <RadialMenu
      items={actions}
      label={\`Actions for \${card.title}\`}
      onSelect={(item) => run(item.id, card)}
    >
      <Card {...card} />
    </RadialMenu>
  );
}`,
    demoNote:
      "A moodboard with three cards. Hold or right-click one for Pin, Duplicate, Colour, Share and Delete; each action changes the board and the status line says what happened.",
    order: 30,
  },
  {
    slug: "magnetic-dock",
    name: "Magnetic Dock",
    tagline: "Icons that lean toward the pointer, one soft wave at a time.",
    summary:
      "A horizontal dock whose icons scale up with a smooth falloff as the pointer travels along it. Neighbours part to make room without the dock jittering, a label chip follows the hovered or focused item, and a dot marks the current one. Arrow keys magnify the focused icon as if it were hovered; touch and coarse pointers skip the effect and keep full-size tap targets.",
    category: "Navigation",
    tags: ["dock", "toolbar", "pointer", "navigation"],
    status: "stable",
    tech: ["React", "Pointer Events", "CSS transforms"],
    dependencies: [],
    files: [
      {
        path: "components/lab/magnetic-dock/magnetic-dock.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/magnetic-dock/magnetic-dock.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "slider",
          id: "magnification",
          label: "Magnification",
          min: 1,
          max: 2.2,
          step: 0.1,
          unit: "multiplier",
        },
        {
          kind: "slider",
          id: "range",
          label: "Reach",
          min: 60,
          max: 260,
          step: 10,
          unit: "px",
        },
        {
          kind: "slider",
          id: "size",
          label: "Icon size",
          min: 32,
          max: 64,
          step: 2,
          unit: "px",
        },
      ],
      defaults: { magnification: 1.7, range: 140, size: 48 },
      hint: "Sweep the pointer along the dock, or focus it and use the arrow keys.",
    },
    props: [
      {
        name: "items",
        type: "{ id: string; label: string; icon: ReactNode; href?: string; tint?: string; onSelect?: (item) => void }[]",
        description:
          "The dock entries. An item with an href renders as a link; icons are decorative and hidden from assistive tech, the label names the control.",
      },
      {
        name: "activeId",
        type: "string",
        description: "The current item. It gets the dot underneath and aria-current.",
      },
      {
        name: "size",
        type: "number",
        default: "48",
        description: "Resting tile size in px. Shrinks on its own in a narrow container.",
      },
      {
        name: "magnification",
        type: "number",
        default: "1.7",
        description: "Peak scale under the pointer, from 1 (off) to 2.2.",
      },
      {
        name: "range",
        type: "number",
        default: "140",
        description: "Distance in px over which the effect fades out, measured along the dock.",
      },
      {
        name: "onSelect",
        type: "(id: string, item: MagneticDockItem) => void",
        description: "Fired when an item is activated by pointer, touch or keyboard.",
      },
      {
        name: "label",
        type: "string",
        default: '"Dock"',
        description: "Accessible name of the toolbar.",
      },
    ],
    accessibility: [
      "The dock is a toolbar with a roving tab stop: Tab enters once, arrow keys move between items.",
      "The focused icon magnifies and shows its label, so keyboard users get the same feedback as pointer users.",
      "The current item carries aria-current; icons are aria-hidden and each control is named by its label.",
      "Coarse pointers get no magnification, and prefers-reduced-motion removes the scaling animation while labels still appear.",
    ],
    usage: `import { MagneticDock } from "@/components/lab/magnetic-dock/magnetic-dock";

export function Apps() {
  return (
    <MagneticDock
      label="Apps"
      activeId="mail"
      items={[
        { id: "mail", label: "Mail", icon: <MailIcon /> },
        { id: "files", label: "Files", icon: <FilesIcon /> },
        { id: "notes", label: "Notes", icon: <NotesIcon /> },
      ]}
      onSelect={(id) => open(id)}
    />
  );
}`,
    demoNote:
      "An app switcher on a desk. Sweep the pointer along it to see the wave, or Tab in and use the arrow keys.",
    designDecisions: [
      "The falloff is a cosine, so the peak is soft and the neighbours ease away rather than snapping to a step.",
      "Layout is computed from the same model that draws the icons, so the dock stays centred while it breathes.",
    ],
    pairsWith: ["spatial-command", "continuity-tabs"],
    order: 31,
  },
  {
    slug: "keycap-button",
    name: "Keycap Button",
    tagline: "A call to action with the weight of a real key.",
    summary:
      "A chunky keycap that sinks under the finger. Release runs your async handler and the label moves from idle to working to done, then resets. Press it with the pointer, Enter or Space, or bind a keyboard shortcut and the key presses itself. A failed handler shows an error face and pressing again retries.",
    category: "Input",
    tags: ["button", "action", "feedback", "shortcut"],
    status: "stable",
    tech: ["React", "TypeScript", "CSS transforms"],
    dependencies: [],
    files: [
      {
        path: "components/lab/keycap-button/keycap-button.tsx",
        kind: "component",
        type: "registry:component",
      },
      {
        path: "components/lab/keycap-button/keycap-button.css",
        kind: "styles",
        type: "registry:file",
      },
    ],
    preview: {
      devices: ["desktop", "mobile"],
      controls: [
        {
          kind: "choice",
          id: "tone",
          label: "Tone",
          options: [
            { value: "acid", label: "Acid" },
            { value: "ink", label: "Ink" },
            { value: "paper", label: "Paper" },
            { value: "coral", label: "Coral" },
          ],
        },
        {
          kind: "choice",
          id: "size",
          label: "Size",
          options: [
            { value: "sm", label: "Small" },
            { value: "md", label: "Medium" },
            { value: "lg", label: "Large" },
          ],
        },
        { kind: "toggle", id: "fail", label: "Simulate failure" },
        {
          kind: "slider",
          id: "duration",
          label: "Working time",
          min: 400,
          max: 3000,
          step: 100,
          unit: "ms",
        },
      ],
      defaults: { tone: "acid", size: "md", fail: false, duration: 1400 },
      hint: "Press the key with the pointer, Enter or Space, or use the shown shortcut.",
    },
    props: [
      { name: "label", type: "string", description: "Idle label, for example Send invoice." },
      { name: "doneLabel", type: "string", default: '"Done"', description: "Shown with a check once onPress has resolved." },
      { name: "workingLabel", type: "string", default: '"Working"', description: "Shown with a spinner while onPress is pending." },
      { name: "errorLabel", type: "string", default: '"Try again"', description: "Shown after onPress rejects; pressing again retries." },
      {
        name: "onPress",
        type: "() => void | Promise<void>",
        description:
          "Runs on release. Return a promise to keep the key sunk and show the working state until it settles; reject it to show the error state.",
      },
      { name: "tone", type: '"acid" | "ink" | "paper" | "coral"', default: '"acid"', description: "Colour of the cap." },
      { name: "size", type: '"sm" | "md" | "lg"', default: '"md"', description: "Size of the key." },
      {
        name: "shortcut",
        type: "string",
        description: "A key hint drawn on the cap, such as ⌘ ↵, Ctrl+Enter or Mod+S. Mod means ⌘ on Apple platforms and Ctrl elsewhere.",
      },
      { name: "bindShortcut", type: "boolean", default: "false", description: "Also listen for the shortcut on the whole window and press the key." },
      { name: "resetAfter", type: "number", default: "1800", description: "Milliseconds the done state stays before the label returns. 0 keeps it." },
      { name: "disabled", type: "boolean", default: "false", description: "Prevents pressing." },
    ],
    accessibility: [
      "A native button: Enter and Space press it, with the same sinking motion as a pointer press.",
      "The button is aria-disabled while working, and a polite status region announces working, done and error.",
      "The shortcut is exposed through aria-keyshortcuts.",
      "prefers-reduced-motion removes the sink and spinner animation; the state is still carried by the label.",
    ],
    usage: `import { KeycapButton } from "@/components/lab/keycap-button/keycap-button";

export function Send() {
  return (
    <KeycapButton
      label="Send invoice"
      doneLabel="Sent"
      shortcut="Mod+Enter"
      bindShortcut
      onPress={async () => {
        await sendInvoice();
      }}
    />
  );
}`,
    demoNote:
      "A composer with a Send key. Press it, then switch on failure to see the error face and retry.",
    designDecisions: [
      "The key stays sunk while the promise is pending, so the control tells you it is busy without a separate spinner element.",
      "A promise that settles instantly still shows the working face briefly, so the state change is never a flash.",
    ],
    pairsWith: ["hold-to-confirm", "progressive-action"],
    order: 32,
  },
];


export const experimentCount = experiments.length;

export function getExperiment(slug: string): Experiment | undefined {
  return experiments.find((experiment) => experiment.slug === slug);
}

export function sortedExperiments(): Experiment[] {
  return [...experiments].sort((a, b) => a.order - b.order);
}

/**
 * THE HOMEPAGE COLLECTION IS CURATED, NOT DERIVED FROM THE REGISTRY.
 *
 * The registry is the single source for the /components library. The
 * homepage keeps its original twenty entries so a library expansion
 * cannot silently change the composition, search results or previews
 * there. `homeExperiments()` is the only list the homepage should use.
 */
export const HOME_FEATURED_SLUGS = [
  "signal-field",
  "soft-snap",
  "evidence-carousel",
  "inverted-cursor",
  "adaptive-composer",
  "agent-review",
  "spatial-command",
  "hold-to-confirm",
  "progressive-action",
  "trace-trail",
  "focus-stack",
  "inline-diff",
  "lens-reveal",
  "scrub-number",
  "magnetic-dock",
  "keycap-button",
  "spotlight-cards",
  "scramble-text",
  "status-pill",
  "fan-stack",
] as const;

const HOME_SET = new Set<string>(HOME_FEATURED_SLUGS);

export function homeExperiments(): Experiment[] {
  return sortedExperiments().filter((experiment) =>
    HOME_SET.has(experiment.slug),
  );
}

export function isHomeFeatured(slug: string): boolean {
  return HOME_SET.has(slug);
}

export function experimentsByCategory(): { category: string; count: number }[] {
  return CATEGORIES.map((category) => ({
    category,
    count: experiments.filter((experiment) => experiment.category === category)
      .length,
  }));
}

export function neighbours(slug: string): {
  previous: Experiment | null;
  next: Experiment | null;
} {
  const ordered = sortedExperiments();
  const index = ordered.findIndex((experiment) => experiment.slug === slug);
  if (index === -1) return { previous: null, next: null };
  return {
    previous: index > 0 ? ordered[index - 1] : null,
    next: index < ordered.length - 1 ? ordered[index + 1] : null,
  };
}

export { CATEGORIES };
export type { PreviewControl };
