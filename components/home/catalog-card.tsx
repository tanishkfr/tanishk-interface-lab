"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Category, ExperimentStatus } from "@/lib/registry/types";
import { NATIVE_PREVIEWS, PREVIEWS } from "./previews/registry";

export type CatalogEntry = {
  slug: string;
  name: string;
  tagline: string;
  category: Category;
  status: ExperimentStatus;
};

const INSTALL = (slug: string) =>
  `npx shadcn@latest add https://lab.tanishk.me/r/${slug}.json`;

/**
 * AUTOPLAY — a card that is on screen switches its preview on and off in a
 * slow loop (`data-lit`), the same state a pointer hover produces, so every
 * preview shows its motion without being touched. Off-screen cards run
 * nothing, and reduced-motion visitors keep a still preview (hover and focus
 * still work). Each card is offset by its slug so the grid never pulses in
 * unison.
 */
function useAutoplay(slug: string) {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [lit, setLit] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!visible || quiet) return;
    const seed = [...slug].reduce((n, c) => n + c.charCodeAt(0), 0);
    const half = 2400 + (seed % 5) * 120;
    let tick: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      setLit(true);
      tick = setInterval(() => setLit((v) => !v), half);
    }, 350 + (seed % 7) * 160);
    return () => {
      clearTimeout(start);
      if (tick) clearInterval(tick);
    };
  }, [visible, slug]);

  return { ref, visible, lit: visible && lit };
}

/**
 * CATALOG CARD — a window into the interaction, not a documentation
 * tile. The preview is the card; metadata is one quiet strip below it.
 * `actions` adds the install row used on the Components page.
 */
export function CatalogCard({
  entry,
  actions = false,
}: {
  entry: CatalogEntry;
  actions?: boolean;
}) {
  const Preview = PREVIEWS[entry.slug];
  const { ref, visible, lit } = useAutoplay(entry.slug);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL(entry.slug));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable: the docs page carries the command too */
    }
  };

  return (
    <article
      ref={ref}
      className="card group/preview"
      data-lit={lit ? "" : undefined}
      data-inview={visible ? "" : undefined}
    >
      <div
        className="card-preview"
        data-legacy={NATIVE_PREVIEWS.has(entry.slug) ? undefined : ""}
        aria-hidden="true"
        inert
      >
        {Preview ? <Preview /> : null}
      </div>
      <div className="card-strip">
        <div className="card-head">
          <h3 className="card-name">
            <Link href={`/experiments/${entry.slug}`}>{entry.name}</Link>
          </h3>
          <span className="card-cat">
            {entry.status === "experimental" ? "Exp · " : ""}
            {entry.category}
          </span>
        </div>
        <p className="card-line">{entry.tagline}</p>
      </div>
      {actions ? (
        <div className="card-actions">
          <button type="button" onClick={copy} aria-label={`Copy install command for ${entry.name}`}>
            <span aria-live="polite">{copied ? "Copied ✓" : "Copy install"}</span>
          </button>
          <Link href={`/experiments/${entry.slug}#install`}>Docs ↗</Link>
        </div>
      ) : null}
    </article>
  );
}
