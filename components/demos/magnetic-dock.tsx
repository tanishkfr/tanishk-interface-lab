"use client";

import { useState } from "react";
import {
  MagneticDock,
  type MagneticDockItem,
} from "@/components/lab/magnetic-dock/magnetic-dock";
import "./magnetic-dock-demo.css";
import type { DemoProps } from "./demo-host";

/**
 * SAMPLE — a desk app switcher.
 *
 * Seven small apps live in the dock; the window above shows whichever one
 * is current. The glyphs are drawn here, inline, so the dock stays honest
 * about taking any node as an icon.
 */

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

type AppId = "notes" | "sketch" | "mail" | "calendar" | "tracks" | "atlas" | "tune";

const APPS: {
  id: AppId;
  label: string;
  tint: string;
  headline: string;
  lines: string[];
  meta: string;
  icon: MagneticDockItem["icon"];
}[] = [
  {
    id: "notes",
    label: "Notes",
    tint: "#f9e98a",
    headline: "Thursday stand-up",
    lines: [
      "Ship the dock to the registry",
      "Trim the label chip, check tap targets",
      "Ask Mara about the 4px shadow",
    ],
    meta: "3 items · edited 09:12",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
        <path d="M6 3.5h9.5L19 7v13.5H6z" />
        <path d="M15 3.5V7.5h4" />
        <path d="M9 12h7M9 15.5h7M9 8.5h3" />
      </svg>
    ),
  },
  {
    id: "sketch",
    label: "Sketch",
    tint: "#f1c7b9",
    headline: "Onboarding flow",
    lines: ["Board 7 · three frames", "Two comments still open", "Handoff due Friday"],
    meta: "Shared with 4 people",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
        <path d="M4 20l1.2-4.4L16.4 4.4a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.4 18.8z" />
        <path d="M14.4 6.4l3.2 3.2" />
        <path d="M5.2 15.6l3.2 3.2" />
      </svg>
    ),
  },
  {
    id: "mail",
    label: "Mail",
    tint: "#cad9e8",
    headline: "4 unread",
    lines: [
      "Mara — can you send the final cut by five?",
      "Idris — lunch moved to 13:00",
      "Studio — invoice 0241 was opened",
    ],
    meta: "Inbox · synced 1 min ago",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
        <rect x="3.5" y="5.5" width="17" height="13" rx="2.2" />
        <path d="M4.5 7.5l7.5 6 7.5-6" />
      </svg>
    ),
  },
  {
    id: "calendar",
    label: "Calendar",
    tint: "#dcd4f1",
    headline: "Today",
    lines: ["10:30  Design crit", "13:00  Lunch with Idris", "16:15  Release sync"],
    meta: "3 events · next in 42 min",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
        <rect x="3.5" y="5" width="17" height="15" rx="2.2" />
        <path d="M3.5 10h17M8 3.5v3M16 3.5v3" />
        <path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" />
      </svg>
    ),
  },
  {
    id: "tracks",
    label: "Tracks",
    tint: "#e5e94b",
    headline: "Now playing",
    lines: ["Low tide — Hollow Pines", "2:41 of 4:08", "Up next: Salt flats"],
    meta: "Queue · 12 songs",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
        <path d="M5 10v4M9 6.5v11M13 9v6M17 4.5v15M20.5 11v2" />
      </svg>
    ),
  },
  {
    id: "atlas",
    label: "Atlas",
    tint: "#d3e8df",
    headline: "Walk to the studio",
    lines: ["14 min via Alder Street", "Cross at the canal bridge", "Arrive 09:48"],
    meta: "1.1 km · dry until noon",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
        <path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" />
        <path d="M9 4.5v13M15 6.5v13" />
      </svg>
    ),
  },
  {
    id: "tune",
    label: "Tune",
    tint: "#f9c8b6",
    headline: "Settings",
    lines: ["Display · Sound · Notifications", "Focus filter: Work", "Night shift from 21:00"],
    meta: "3 changes saved",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
        <path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h3M11 12h9" />
        <circle cx="15" cy="7" r="2" />
        <circle cx="9" cy="17" r="2" />
        <circle cx="9" cy="12" r="2" />
      </svg>
    ),
  },
];

const ITEMS: MagneticDockItem[] = APPS.map((app) => ({
  id: app.id,
  label: app.label,
  icon: app.icon,
  tint: app.tint,
}));

export default function MagneticDockDemo({ values }: DemoProps) {
  const magnification = Number(values.magnification ?? 1.7);
  const range = Number(values.range ?? 140);
  const size = Number(values.size ?? 48);

  const [activeId, setActiveId] = useState<AppId>("notes");
  const [opened, setOpened] = useState(0);
  const app = APPS.find((entry) => entry.id === activeId) ?? APPS[0];

  return (
    <div className="dm-md-root">
      <div className="dm-md-bar">
        <span>Desk 04</span>
        <span>Thu 18 Dec</span>
      </div>

      <section className="dm-md-window" aria-label={`${app.label} window`} key={app.id}>
        <div className="dm-md-titlebar">
          <span className="dm-md-lights" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="dm-md-apptitle">{app.label}</span>
          <span className="dm-md-swatch" style={{ background: app.tint }} aria-hidden="true" />
        </div>
        <div className="dm-md-body">
          <h2 className="dm-md-headline">{app.headline}</h2>
          <ul className="dm-md-lines">
            {app.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="dm-md-meta">{app.meta}</p>
        </div>
      </section>

      <p className="dm-md-status" role="status" aria-live="polite">
        {opened === 0 ? "Hover the dock, or Tab into it and use the arrow keys." : `${app.label} is in front · ${opened} switch${opened === 1 ? "" : "es"}`}
      </p>

      <div className="dm-md-dock">
        <MagneticDock
          label="Desk apps"
          items={ITEMS}
          activeId={activeId}
          size={size}
          magnification={magnification}
          range={range}
          onSelect={(id) => {
            setActiveId(id as AppId);
            setOpened((count) => count + 1);
          }}
        />
      </div>
    </div>
  );
}
