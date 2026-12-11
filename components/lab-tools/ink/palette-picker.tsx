"use client";
import { useRef, type KeyboardEvent } from "react";
import { PALETTES, type PaletteId } from "./presets";

/** Four curated palettes as swatch strips. A radio group with arrow-key navigation. */
export function PalettePicker({
  value,
  onChange,
}: {
  value: PaletteId;
  onChange: (id: PaletteId) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(
    0,
    PALETTES.findIndex((p) => p.id === value),
  );
  const move = (e: KeyboardEvent, from: number) => {
    const key = e.key;
    const next =
      key === "ArrowRight" || key === "ArrowDown"
        ? (from + 1) % PALETTES.length
        : key === "ArrowLeft" || key === "ArrowUp"
          ? (from + PALETTES.length - 1) % PALETTES.length
          : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(PALETTES[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div className="ink-palettes" role="radiogroup" aria-label="Palette">
      {PALETTES.map((p, i) => (
        <button
          key={p.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={p.id === value}
          tabIndex={i === index ? 0 : -1}
          className="ink-palette"
          onClick={() => onChange(p.id)}
          onKeyDown={(e) => move(e, i)}
        >
          <span
            className="ink-palette-strip"
            aria-hidden="true"
            style={{ background: `linear-gradient(100deg, ${p.stops.join(", ")})` }}
          />
          <span className="ink-palette-name">{p.name}</span>
        </button>
      ))}
    </div>
  );
}
