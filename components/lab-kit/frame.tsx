"use client";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { projectBySlug } from "@/lib/playground/projects";
import "./kit.css";

/**
 * The page chrome shared by every experiment and tool: back link, title,
 * description, a large stage and a side panel. Pieces supply `stage` and `panel`;
 * they never restyle the frame. `tone` is the stage's own tone, "dark" for 3D/light-emitting
 * pieces and "light" for paper-like ones.
 */
export function LabFrame({
  slug,
  stage,
  panel,
  stageTone = "dark",
  stageRatio,
  footer,
  toast,
}: {
  slug: string;
  stage: ReactNode;
  panel?: ReactNode;
  stageTone?: "dark" | "light";
  /** CSS aspect-ratio for the stage on wide screens, e.g. "16 / 10". */
  stageRatio?: string;
  footer?: ReactNode;
  toast?: string | null;
}) {
  const p = projectBySlug(slug);
  if (!p) return null;
  const isTool = p.category === "Tool";
  const style = {
    ["--lk-ground" as string]: p.color,
    ["--lk-fg" as string]: p.ink ?? "#1a1a17",
    ...(stageRatio ? { ["--lk-stage-ratio" as string]: stageRatio } : {}),
  } as CSSProperties;
  const dark = p.ink === "#f2f2ef";
  return (
    <div className="lk-page" style={style} data-ground={dark ? "dark" : "light"}>
      <div className="lk-wrap">
        <header className="lk-head">
          <Link className="lk-back" href={isTool ? "/tools" : "/experiments"}>
            <span aria-hidden="true">←</span>{" "}
            {isTool ? "All tools" : "All experiments"}
          </Link>
          <div className="lk-head-main">
            <h1>{p.name}</h1>
            <p>{p.description}</p>
          </div>
          {p.exports?.length ? (
            <ul className="lk-takeaways" aria-label="What you can export">
              {p.exports.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
        </header>
        <div className={`lk-work${panel ? "" : " lk-work--solo"}`}>
          <div className="lk-stage" data-tone={stageTone}>
            {stage}
          </div>
          {panel ? <aside className="lk-panel">{panel}</aside> : null}
        </div>
        {footer ? <div className="lk-footer">{footer}</div> : null}
      </div>
      <div className="lk-toast" role="status" aria-live="polite" data-show={!!toast}>
        {toast}
      </div>
    </div>
  );
}
