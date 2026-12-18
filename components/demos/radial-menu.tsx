"use client";

import { useRef, useState, type ReactNode } from "react";
import { RadialMenu, type RadialMenuItem } from "@/components/lab/radial-menu/radial-menu";
import "./radial-menu-demo.css";
import type { DemoProps } from "./demo-host";

/**
 * SAMPLE: a moodboard canvas.
 *
 * Press and hold a card (or right-click it, or focus it and press Enter) to
 * get its actions. Pin, Duplicate, Colour, Share and Delete all do something
 * on the board; the status line reports what happened.
 */

const SANS = "var(--font-lab-sans, ui-sans-serif, system-ui, sans-serif)";
const MONO = "var(--font-lab-mono, ui-monospace, Menlo, monospace)";

const TINTS = ["#f3f1e8", "#e1e7bb", "#dcd4f1", "#f1c7b9", "#cad9e8", "#d3e8df"];

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      {children}
    </svg>
  );
}

const ITEMS: RadialMenuItem[] = [
  {
    id: "pin",
    label: "Pin",
    icon: (
      <Glyph>
        <path d="M12.5 3.5 16.5 7.5l-2.2.8-2.6 2.6.3 3.2-1.2 1.2-2.7-2.7-4 4M7.7 8.3l-1.2 1.2L5.4 8.4 8.6 5.2l1.2 1.2" />
        <path d="m12.2 3.8 4 4" />
      </Glyph>
    ),
  },
  {
    id: "duplicate",
    label: "Duplicate",
    icon: (
      <Glyph>
        <rect x="7" y="7" width="9.5" height="9.5" rx="1.6" />
        <path d="M13 4.5V4a1 1 0 0 0-1-1H4.5a1 1 0 0 0-1 1v7.5a1 1 0 0 0 1 1H7" />
      </Glyph>
    ),
  },
  {
    id: "colour",
    label: "Colour",
    icon: (
      <Glyph>
        <path d="M10 2.8s5.2 5 5.2 8.6a5.2 5.2 0 0 1-10.4 0C4.8 7.8 10 2.8 10 2.8Z" />
        <path d="M7.6 12.2a2.6 2.6 0 0 0 2 2.2" />
      </Glyph>
    ),
  },
  {
    id: "share",
    label: "Share",
    icon: (
      <Glyph>
        <path d="M10 12.5V3.5M6.7 6.6 10 3.3l3.3 3.3" />
        <path d="M4.5 10.5v5a1.2 1.2 0 0 0 1.2 1.2h8.6a1.2 1.2 0 0 0 1.2-1.2v-5" />
      </Glyph>
    ),
  },
  {
    id: "delete",
    label: "Delete",
    icon: (
      <Glyph>
        <path d="M4 5.5h12M8 5.5V3.8h4v1.7M5.6 5.5l.7 10.2a1 1 0 0 0 1 .9h5.4a1 1 0 0 0 1-.9l.7-10.2M8.4 9v4.5M11.6 9v4.5" />
      </Glyph>
    ),
  },
];

type Kind = "swatch" | "stair" | "note";
type Card = { id: string; kind: Kind; title: string; meta: string; tint: number; pinned: boolean };

const START: Card[] = [
  { id: "c1", kind: "swatch", title: "Marigold, five ways", meta: "Palette · 5 colours", tint: 0, pinned: false },
  { id: "c2", kind: "stair", title: "Stair, Porto", meta: "Reference", tint: 4, pinned: false },
  { id: "c3", kind: "note", title: "Type direction", meta: "Note · 38 words", tint: 3, pinned: true },
];

function CardArt({ kind }: { kind: Kind }) {
  if (kind === "swatch") {
    const cols = ["#e5e94b", "#f1c7b9", "#252620", "#4f27e0", "#d3e8df"];
    return (
      <svg viewBox="0 0 160 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        {cols.map((c, i) => (
          <rect key={c} x={i * 32} y="0" width="32" height="96" fill={c} />
        ))}
        <circle cx="48" cy="60" r="13" fill="#f3f1e8" stroke="#252620" />
        <text x="8" y="86" fontFamily={MONO} fontSize="7" fill="#252620">
          #E5E94B
        </text>
      </svg>
    );
  }
  if (kind === "stair") {
    return (
      <svg viewBox="0 0 160 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <rect width="160" height="96" fill="#cad9e8" />
        <circle cx="128" cy="24" r="12" fill="#f9c8b6" stroke="#252620" />
        <path d="M0 96 V70 H34 V56 H64 V42 H96 V28 H160 V96Z" fill="#f3f1e8" stroke="#252620" strokeWidth="1.4" />
        <path d="M34 70 H64 M64 56 H96 M96 42 H160" stroke="#252620" strokeWidth="1.4" />
        <path d="M0 96 V82 H34 V70" fill="#dcd4f1" stroke="#252620" strokeWidth="1.4" />
        <rect x="104" y="44" width="10" height="16" fill="#4f27e0" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 160 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <text x="10" y="42" fontFamily={SANS} fontWeight="800" fontSize="34" letterSpacing="-2" fill="#252620">
        Aa
      </text>
      <text x="62" y="30" fontFamily={MONO} fontSize="8" fill="#252620">
        grotesque, tight
      </text>
      <text x="62" y="44" fontFamily={MONO} fontSize="8" fill="#4f27e0">
        + mono labels
      </text>
      <path d="M10 62 H150 M10 74 H120 M10 86 H138" stroke="#252620" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.5" />
    </svg>
  );
}

export default function RadialMenuDemo({ values }: DemoProps) {
  const radius = Number(values.radius ?? 84);
  const holdDelay = Number(values.holdDelay ?? 350);
  const raw = String(values.trigger ?? "both");
  const trigger = raw === "hold" || raw === "contextmenu" ? raw : "both";

  const [cards, setCards] = useState<Card[]>(START);
  const [status, setStatus] = useState("Nothing chosen yet.");
  const nextId = useRef(4);

  const act = (card: Card, item: RadialMenuItem) => {
    switch (item.id) {
      case "pin":
        setCards((cs) => cs.map((c) => (c.id === card.id ? { ...c, pinned: !c.pinned } : c)));
        setStatus(`${card.pinned ? "Unpinned" : "Pinned"} “${card.title}”.`);
        break;
      case "duplicate":
        if (cards.length >= 6) {
          setStatus("The board is full. Delete a card first.");
          break;
        }
        setCards((cs) => {
          const at = cs.findIndex((c) => c.id === card.id);
          const copy = { ...card, id: `c${nextId.current++}`, pinned: false, title: `${card.title} copy` };
          return [...cs.slice(0, at + 1), copy, ...cs.slice(at + 1)];
        });
        setStatus(`Duplicated “${card.title}”.`);
        break;
      case "colour":
        setCards((cs) => cs.map((c) => (c.id === card.id ? { ...c, tint: (c.tint + 1) % TINTS.length } : c)));
        setStatus(`Recoloured “${card.title}”.`);
        break;
      case "share":
        setStatus(`Share link for “${card.title}” ready (simulated, nothing was sent).`);
        break;
      case "delete":
        setCards((cs) => cs.filter((c) => c.id !== card.id));
        setStatus(`Deleted “${card.title}”.`);
        break;
    }
  };

  return (
    <div className="dm-rm-root">
      <section className="dm-rm-board" aria-label="Moodboard">
        <header className="dm-rm-head">
          <div>
            <p className="dm-rm-eyebrow">Board / Spring brand</p>
            <h2 className="dm-rm-title">Moodboard</h2>
          </div>
          <button
            type="button"
            className="dm-rm-reset"
            onClick={() => {
              setCards(START);
              setStatus("Board reset.");
            }}
          >
            Reset board
          </button>
        </header>

        <div className="dm-rm-canvas">
          {cards.map((card, i) => (
            <RadialMenu
              key={card.id}
              items={ITEMS}
              radius={radius}
              holdDelay={holdDelay}
              trigger={trigger}
              label={`Actions for ${card.title}`}
              targetLabel={`${card.title}, ${card.meta}`}
              onSelect={(item) => act(card, item)}
              className="dm-rm-slot"
            >
              <article
                className="dm-rm-card"
                style={{ background: TINTS[card.tint], rotate: `${[-1.4, 1.1, -0.6, 1.6, -1, 0.7][i % 6]}deg` }}
              >
                <div className="dm-rm-art">
                  <CardArt kind={card.kind} />
                  {card.pinned ? (
                    <span className="dm-rm-pin">
                      <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m12.2 3.8 4 4-2 .8-2.6 2.6.3 3.2-1.2 1.2-6.6-6.6 1.2-1.2 3.2.3 2.6-2.6z" />
                      </svg>
                      Pinned
                    </span>
                  ) : null}
                </div>
                <h3 className="dm-rm-card-title">{card.title}</h3>
                <p className="dm-rm-card-meta">{card.meta}</p>
              </article>
            </RadialMenu>
          ))}
        </div>

        <p className="dm-rm-status" role="status" aria-live="polite">
          <span className="dm-rm-dot" aria-hidden="true" />
          {status}
        </p>
        <p className="dm-rm-hint">
          Press and hold a card, or right-click it. Move toward an action, then release. Esc cancels.
        </p>
      </section>
    </div>
  );
}
