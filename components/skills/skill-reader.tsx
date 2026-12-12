"use client";

import { useState, type ReactNode } from "react";
import { CopyButton } from "@/components/shell/copy-button";

/** Rendered / Raw switch for a SKILL.md. The rendered view is server-built and passed in. */
export function SkillReader({
  slug,
  raw,
  children,
}: {
  slug: string;
  raw: string;
  children: ReactNode;
}) {
  const [view, setView] = useState<"read" | "raw">("read");
  return (
    <section className="sk-reader" aria-label={`${slug} SKILL.md`}>
      <div className="sk-reader-bar">
        <div className="sk-seg" role="tablist" aria-label="View">
          {(["read", "raw"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              id={`sk-tab-${v}`}
              aria-selected={view === v}
              aria-controls="sk-panel"
              tabIndex={view === v ? 0 : -1}
              onClick={() => setView(v)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  setView(v === "read" ? "raw" : "read");
                }
              }}
            >
              {v === "read" ? "Read" : "Raw"}
            </button>
          ))}
        </div>
        <span className="sk-reader-file">{slug}/SKILL.md</span>
        <CopyButton className="sk-btn sk-btn--solid" text={raw} label="Copy file" />
      </div>
      <div id="sk-panel" role="tabpanel" aria-labelledby={`sk-tab-${view}`}>
        {view === "read" ? (
          <article className="sk-prose">{children}</article>
        ) : (
          <pre className="sk-raw" tabIndex={0}>
            <code>{raw}</code>
          </pre>
        )}
      </div>
    </section>
  );
}
