"use client";

import { useState, type ReactNode } from "react";
import { FanStack, type FanStackItem } from "@/components/lab/fan-stack/fan-stack";
import "./fan-stack-demo.css";
import type { DemoProps } from "./demo-host";

/**
 * SAMPLE: a "recent files" tray.
 *
 * Five files, each with original flat artwork drawn as inline SVG. The
 * stack is controlled so the detail strip underneath can report what was
 * lifted; the controls change spread, lift and how the stack opens.
 */

const SANS = "var(--font-lab-sans, ui-sans-serif, system-ui, sans-serif)";
const MONO = "var(--font-lab-mono, ui-monospace, Menlo, monospace)";

function Art({ children, bg }: { children: ReactNode; bg: string }) {
  return (
    <svg viewBox="0 0 150 156" preserveAspectRatio="xMidYMid slice" focusable="false">
      <rect width="150" height="156" fill={bg} />
      {children}
    </svg>
  );
}

function PosterArt() {
  return (
    <Art bg="#e5e94b">
      <circle cx="104" cy="52" r="40" fill="#252620" />
      <circle cx="104" cy="52" r="22" fill="#e5e94b" />
      <path d="M0 128 L58 70 L98 116 L150 64 V156 H0Z" fill="#4f27e0" />
      <text x="10" y="30" fontFamily={SANS} fontWeight="800" fontSize="23" letterSpacing="-1.2" fill="#252620">
        OPEN
      </text>
      <text x="10" y="52" fontFamily={SANS} fontWeight="800" fontSize="23" letterSpacing="-1.2" fill="#252620">
        STUDIO
      </text>
      <text x="10" y="146" fontFamily={MONO} fontSize="8" letterSpacing="0.8" fill="#f3f1e8">
        12 — 14 JUNE / PORTO
      </text>
    </Art>
  );
}

function SheetArt() {
  const rows = [
    ["North", "4,210", "3,980"],
    ["South", "2,860", "3,310"],
    ["East", "5,470", "5,120"],
    ["West", "1,930", "2,240"],
    ["Total", "14,470", "14,650"],
  ];
  return (
    <Art bg="#fbfaf4">
      <rect width="150" height="16" fill="#252620" />
      {["Region", "Q2", "Q3"].map((h, i) => (
        <text key={h} x={[8, 74, 112][i]} y="11" fontFamily={MONO} fontSize="7.5" fill="#f3f1e8">
          {h}
        </text>
      ))}
      {rows.map((r, i) => {
        const y = 16 + i * 20;
        const total = i === rows.length - 1;
        return (
          <g key={r[0]}>
            {total ? <rect y={y} width="150" height="20" fill="#e5e94b" /> : null}
            <line x1="0" x2="150" y1={y + 20} y2={y + 20} stroke="#252620" strokeOpacity={total ? 1 : 0.25} />
            <text x="8" y={y + 13} fontFamily={SANS} fontWeight={total ? 800 : 600} fontSize="8.5" fill="#252620">
              {r[0]}
            </text>
            <text x="74" y={y + 13} fontFamily={MONO} fontSize="8" fill="#252620">
              {r[1]}
            </text>
            <text x="112" y={y + 13} fontFamily={MONO} fontSize="8" fill={total ? "#252620" : "#4f27e0"}>
              {r[2]}
            </text>
          </g>
        );
      })}
      <line x1="66" x2="66" y1="0" y2="156" stroke="#252620" strokeOpacity="0.25" />
      <line x1="104" x2="104" y1="0" y2="156" stroke="#252620" strokeOpacity="0.25" />
      <rect x="0" y="120" width="150" height="36" fill="#fbfaf4" />
      {[22, 34, 26, 40, 31, 46].map((h, i) => (
        <rect key={i} x={10 + i * 23} y={152 - h} width="15" height={h} fill={i === 5 ? "#4f27e0" : "#dcd4f1"} stroke="#252620" />
      ))}
    </Art>
  );
}

function LandscapeArt() {
  return (
    <Art bg="#cad9e8">
      <circle cx="108" cy="46" r="17" fill="#f9c8b6" stroke="#252620" />
      <path d="M-4 96 L34 52 L62 82 L92 40 L154 98 V110 H-4Z" fill="#dcd4f1" stroke="#252620" />
      <path d="M92 40 L103 54 L96 52 L92 58 L86 51 L81 54Z" fill="#fbfaf4" />
      <path d="M-4 108 C28 90 54 96 82 106 S128 110 154 100 V156 H-4Z" fill="#d3e8df" stroke="#252620" />
      <path d="M-4 128 C30 118 60 126 90 122 S130 120 154 126 V156 H-4Z" fill="#4f7a64" stroke="#252620" />
      <g fill="#252620">
        <path d="M28 130 l6 -20 l6 20z" />
        <path d="M40 132 l5 -15 l5 15z" />
        <path d="M116 130 l6 -22 l6 22z" />
      </g>
      <path d="M64 142 q10 -4 22 0" fill="none" stroke="#fbfaf4" strokeWidth="2" strokeLinecap="round" />
    </Art>
  );
}

function ReceiptArt() {
  const lines = [
    ["Flat white", "3.40"],
    ["Almond croissant", "3.90"],
    ["Oat milk, 1L", "2.15"],
    ["Rye loaf", "5.60"],
  ];
  return (
    <Art bg="#f9c8b6">
      <path
        d="M22 8 H128 V140 l-7 -6 -7 6 -7 -6 -7 6 -7 -6 -7 6 -7 -6 -7 6 -7 -6 -7 6 -7 -6 -7 6 -7 -6 -7 6 Z"
        fill="#fbfaf4"
        stroke="#252620"
      />
      <text x="75" y="26" textAnchor="middle" fontFamily={SANS} fontWeight="800" fontSize="11" letterSpacing="-0.4" fill="#252620">
        Pan &amp; Co.
      </text>
      <text x="75" y="37" textAnchor="middle" fontFamily={MONO} fontSize="6" letterSpacing="0.6" fill="#6d6e63">
        14 RUA DA MADEIRA
      </text>
      <line x1="30" x2="120" y1="44" y2="44" stroke="#252620" strokeDasharray="2 2" />
      {lines.map((l, i) => (
        <g key={l[0]}>
          <text x="30" y={59 + i * 13} fontFamily={MONO} fontSize="7" fill="#252620">
            {l[0]}
          </text>
          <text x="120" y={59 + i * 13} textAnchor="end" fontFamily={MONO} fontSize="7" fill="#252620">
            {l[1]}
          </text>
        </g>
      ))}
      <line x1="30" x2="120" y1="112" y2="112" stroke="#252620" strokeDasharray="2 2" />
      <text x="30" y="125" fontFamily={SANS} fontWeight="800" fontSize="10" fill="#252620">
        Total
      </text>
      <text x="120" y="125" textAnchor="end" fontFamily={SANS} fontWeight="800" fontSize="10" fill="#252620">
        €15.05
      </text>
    </Art>
  );
}

function SketchArt() {
  return (
    <Art bg="#fbfaf4">
      {Array.from({ length: 6 }).map((_, r) =>
        Array.from({ length: 6 }).map((__, c) => (
          <circle key={`${r}-${c}`} cx={13 + c * 25} cy={13 + r * 26} r="0.9" fill="#252620" fillOpacity="0.28" />
        )),
      )}
      <g fill="none" stroke="#252620" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M44 132 H100" />
        <path d="M72 132 V94" />
        <path d="M72 94 L50 60" />
        <path d="M50 60 L98 42" />
        <path d="M86 34 L110 52 L96 62 L82 44Z" fill="#e5e94b" />
        <circle cx="72" cy="94" r="3.4" fill="#fbfaf4" />
        <circle cx="50" cy="60" r="3.4" fill="#fbfaf4" />
      </g>
      <path d="M92 66 q14 6 18 24" fill="none" stroke="#4f27e0" strokeWidth="1.4" strokeDasharray="3 3" strokeLinecap="round" />
      <text x="96" y="104" fontFamily={MONO} fontSize="7" fill="#4f27e0">
        45°
      </text>
      <text x="12" y="20" fontFamily={MONO} fontSize="7" letterSpacing="0.6" fill="#252620">
        LAMP v3 — arm
      </text>
    </Art>
  );
}

const FILES: (FanStackItem & { kind: string; size: string; edited: string })[] = [
  { id: "poster", title: "Open Studio", meta: "Poster · PDF", visual: <PosterArt />, kind: "Poster, A2", size: "6.2 MB", edited: "Today, 09:41" },
  { id: "sheet", title: "Q3 regions", meta: "Sheet · XLSX", visual: <SheetArt />, kind: "Spreadsheet", size: "184 KB", edited: "Today, 08:12" },
  { id: "coast", title: "Serra at dusk", meta: "Photo · JPG", visual: <LandscapeArt />, kind: "Photograph", size: "3.8 MB", edited: "Yesterday" },
  { id: "receipt", title: "Pan & Co.", meta: "Receipt · PNG", visual: <ReceiptArt />, kind: "Scanned receipt", size: "412 KB", edited: "Mon, 17:03" },
  { id: "lamp", title: "Lamp v3", meta: "Sketch · SVG", visual: <SketchArt />, kind: "Vector sketch", size: "48 KB", edited: "Sun, 22:30" },
];

export default function FanStackDemo({ values }: DemoProps) {
  const spread = Number(values.spread ?? 64);
  const lift = Number(values.lift ?? 28);
  const trigger = String(values.trigger ?? "hover") === "click" ? "click" : "hover";

  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const file = FILES.find((f) => f.id === selected) ?? null;

  return (
    <div className="dm-fs-root">
      <section className="dm-fs-panel" aria-label="Recent files">
        <header className="dm-fs-head">
          <div>
            <p className="dm-fs-eyebrow">Drive / Recent</p>
            <h2 className="dm-fs-title">Pick up where you left off.</h2>
          </div>
          <span className="dm-fs-badge">5 files</span>
        </header>

        <div className="dm-fs-stage">
          <FanStack
            items={FILES}
            label="Recent files"
            open={open}
            onOpenChange={setOpen}
            selectedId={selected}
            onSelect={setSelected}
            spread={spread}
            lift={lift}
            trigger={trigger}
          />
        </div>

        <div className="dm-fs-readout" aria-live="polite">
          {file ? (
            <>
              <span className="dm-fs-dot" aria-hidden="true" />
              <strong>{file.title}</strong>
              <span>{file.kind}</span>
              <span>{file.size}</span>
              <span>{file.edited}</span>
            </>
          ) : (
            <span className="dm-fs-muted">
              {open
                ? "Choose a file. Arrow keys move, Enter lifts, Esc closes."
                : trigger === "hover"
                  ? "Hover the stack, or press Enter on the button to fan it out."
                  : "Click the stack to fan it out."}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
