"use client";

import { useState } from "react";
import {
  SpotlightCards,
  type SpotlightItem,
} from "@/components/lab/spotlight-cards/spotlight-cards";
import "./spotlight-cards-demo.css";
import type { DemoProps } from "./demo-host";

/**
 * SAMPLE — the features section of a note-taking product.
 *
 * Six capabilities in one grid. The light follows the pointer across
 * the whole group, so borders glow in the gaps as well as under it;
 * Tab walks the cards and parks the light on the focused one.
 */

const svg = {
  viewBox: "0 0 20 20",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  focusable: false,
};

const ITEMS: SpotlightItem[] = [
  {
    id: "offline",
    tag: "Sync",
    title: "Offline first",
    body: "Edit on a plane. Changes merge cleanly the moment you reconnect.",
    icon: (
      <svg {...svg}>
        <path d="M4.5 9.5a5.5 5.5 0 0 1 10-2" />
        <path d="M15.5 4v3.5H12" />
        <path d="M15.5 10.5a5.5 5.5 0 0 1-10 2" />
        <path d="M4.5 16v-3.5H8" />
      </svg>
    ),
  },
  {
    id: "history",
    tag: "History",
    title: "Every version, kept",
    body: "Scrub back through ninety days of snapshots and restore a single paragraph.",
    icon: (
      <svg {...svg}>
        <circle cx="10" cy="10" r="6.5" />
        <path d="M10 6.2V10l2.6 1.6" />
      </svg>
    ),
  },
  {
    id: "canvas",
    tag: "Team",
    title: "Shared canvases",
    body: "Live cursors, margin comments and one source of truth for the whole team.",
    icon: (
      <svg {...svg}>
        <rect x="3" y="4" width="9.5" height="9.5" rx="2" />
        <path d="M10 16.5h4.5a2 2 0 0 0 2-2V10" />
        <path d="M7.2 8.2 9.8 9l-.8 2.6z" />
      </svg>
    ),
  },
  {
    id: "search",
    tag: "Search",
    title: "Instant search",
    body: "Find any note, quote or attachment in under 50 ms, even across 40,000 pages.",
    icon: (
      <svg {...svg}>
        <circle cx="8.8" cy="8.8" r="5" />
        <path d="m12.6 12.6 4 4" />
      </svg>
    ),
  },
  {
    id: "access",
    tag: "Access",
    title: "Granular permissions",
    body: "Share a page, a section or a single block, then revoke it just as precisely.",
    icon: (
      <svg {...svg}>
        <rect x="4" y="9" width="12" height="8" rx="2" />
        <path d="M7 9V6.8a3 3 0 0 1 6 0V9" />
        <path d="M10 12.2v1.6" />
      </svg>
    ),
  },
  {
    id: "export",
    tag: "Export",
    title: "Export anywhere",
    body: "Markdown, PDF or plain files on disk. Your notes are never held hostage.",
    icon: (
      <svg {...svg}>
        <path d="M10 12.5V3.5" />
        <path d="m6.6 6.6 3.4-3.4 3.4 3.4" />
        <path d="M4 11.5v3a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-3" />
      </svg>
    ),
  },
];

const GLOWS = {
  acid: { glow: "#e5e94b", edge: "#252620" },
  violet: { glow: "#8f73f0", edge: "#4f27e0" },
  coral: { glow: "#ff8f6b", edge: "#c53a14" },
} as const;

type GlowKey = keyof typeof GLOWS;

export default function SpotlightCardsDemo({ values }: DemoProps) {
  const size = Number(values.size ?? 240);
  const glowKey = (String(values.glow ?? "acid") in GLOWS
    ? String(values.glow ?? "acid")
    : "acid") as GlowKey;
  const columns = Number(values.columns ?? 3) === 2 ? 2 : 3;
  const [opened, setOpened] = useState<string | null>(null);

  return (
    <div className="dm-ssc-root">
      <div className="dm-ssc-page">
        <header className="dm-ssc-head">
          <p className="dm-ssc-eyebrow">Fieldnote · what is inside</p>
          <h2 className="dm-ssc-title">
            Everything a long project needs, and nothing it doesn’t.
          </h2>
        </header>

        <SpotlightCards
          label="Fieldnote features"
          items={ITEMS}
          columns={columns}
          size={size}
          glow={GLOWS[glowKey].glow}
          edge={GLOWS[glowKey].edge}
          onSelect={(item) => setOpened(item.title)}
        />

        <p className="dm-ssc-status" role="status" aria-live="polite">
          <span className="dm-ssc-dot" aria-hidden="true" />
          {opened
            ? `Opened “${opened}”. Move the light back across the group.`
            : "Move across the grid, or press Tab. The light crosses the gaps too."}
        </p>
      </div>
    </div>
  );
}
