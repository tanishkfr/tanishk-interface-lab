"use client";
import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";
import { copyText } from "./export";

/** A titled cluster of controls inside the side panel. */
export function Group({
  title,
  children,
  hint,
}: {
  title: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <section className="lk-group">
      <h3 className="lk-group-title">
        {title}
        {hint ? <span>{hint}</span> : null}
      </h3>
      <div className="lk-group-body">{children}</div>
    </section>
  );
}

export function Slider({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  unit = "",
  format,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  format?: (n: number) => string;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="lk-slider">
      <label htmlFor={id}>
        <span>{label}</span>
        <output htmlFor={id}>
          {format ? format(value) : value}
          {unit}
        </output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ["--lk-pct" as string]: `${pct}%` }}
        onChange={(e: ChangeEvent<HTMLInputElement>) =>
          onChange(Number(e.target.value))
        }
      />
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[] | readonly T[];
  onChange: (v: T) => void;
}) {
  const items = (options as readonly (T | { value: T; label: string })[]).map(
    (o) => (typeof o === "string" ? { value: o, label: o } : o),
  );
  const index = Math.max(
    0,
    items.findIndex((o) => o.value === value),
  );
  return (
    <div className="lk-segmented-wrap">
      <span className="lk-label">{label}</span>
      <div
        className="lk-segmented"
        role="radiogroup"
        aria-label={label}
        style={{
          ["--lk-n" as string]: items.length,
          ["--lk-i" as string]: index,
        }}
      >
        <span className="lk-segmented-thumb" aria-hidden="true" />
        {items.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            tabIndex={o.value === value ? 0 : -1}
            className="lk-segmented-item"
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const d =
                e.key === "ArrowRight" || e.key === "ArrowDown"
                  ? 1
                  : e.key === "ArrowLeft" || e.key === "ArrowUp"
                    ? -1
                    : 0;
              if (!d) return;
              e.preventDefault();
              const next = items[(index + d + items.length) % items.length];
              onChange(next.value);
              const group = e.currentTarget.parentElement;
              requestAnimationFrame(() =>
                group?.querySelectorAll<HTMLButtonElement>("[role=radio]")[
                  items.indexOf(next)
                ]?.focus(),
              );
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="lk-toggle"
      onClick={() => onChange(!checked)}
    >
      <span>{label}</span>
      <span className="lk-toggle-track" aria-hidden="true">
        <span className="lk-toggle-knob" />
      </span>
    </button>
  );
}

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="lk-select">
      <label htmlFor={id} className="lk-label">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="lk-color">
      <label htmlFor={id} className="lk-label">
        {label}
      </label>
      <span className="lk-color-chip" style={{ background: value }}>
        <input
          id={id}
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </span>
      <code>{value.toUpperCase()}</code>
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "primary",
  disabled,
  type = "button",
  icon,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "quiet";
  disabled?: boolean;
  type?: "button" | "submit";
  icon?: ReactNode;
}) {
  return (
    <button
      type={type}
      className={`lk-button lk-button--${variant}`}
      onClick={onClick}
      disabled={disabled}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}

/** Row of export buttons; every experiment ends its panel with one. */
export function ExportBar({ children }: { children: ReactNode }) {
  return <div className="lk-export">{children}</div>;
}

/** Drag-and-drop or click-to-pick file target. */
export function Dropzone({
  accept,
  onFiles,
  title = "Drop a file here",
  hint = "or click to choose",
  compact,
}: {
  accept: string;
  onFiles: (files: File[]) => void;
  title?: string;
  hint?: string;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) onFiles(files);
  };
  return (
    <div
      className={`lk-drop${over ? " is-over" : ""}${compact ? " is-compact" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <button
        type="button"
        className="lk-drop-hit"
        onClick={() => input.current?.click()}
      >
        <strong>{title}</strong>
        <span>{hint}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/** Tabbed read-only code output with a copy button. */
export function CodeTabs({
  tabs,
}: {
  tabs: { id: string; label: string; code: string }[];
}) {
  const [active, setActive] = useState(tabs[0]?.id);
  const [copied, setCopied] = useState(false);
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  if (!current) return null;
  return (
    <div className="lk-code">
      <div className="lk-code-bar">
        <div role="tablist" aria-label="Export format">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === current.id}
              onClick={() => setActive(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="lk-code-copy"
          onClick={async () => {
            if (await copyText(current.code)) {
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            }
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre tabIndex={0}>
        <code>{current.code}</code>
      </pre>
    </div>
  );
}
