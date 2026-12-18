"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { PreviewValue } from "@/lib/registry/types";

export type DemoProps = {
  values: Record<string, PreviewValue>;
};

/**
 * DEMO HOST — one lazy chunk per experiment, so a detail page loads
 * exactly the interaction it shows. The demo modules are the same
 * sample interfaces the catalog links into.
 */
const DEMOS: Record<string, ComponentType<DemoProps>> = {
  "scrub-number":dynamic(()=>import('@/components/demos/scrub-number')),
  "signal-field": dynamic(() => import("@/components/demos/signal-field")),
  "soft-snap": dynamic(() => import("@/components/demos/soft-snap")),
  "evidence-carousel": dynamic(
    () => import("@/components/demos/evidence-carousel"),
  ),
  "inverted-cursor": dynamic(
    () => import("@/components/demos/inverted-cursor"),
  ),
  "adaptive-composer": dynamic(
    () => import("@/components/demos/adaptive-composer"),
  ),
  "agent-review": dynamic(() => import("@/components/demos/agent-review")),
  "spatial-command": dynamic(() => import("@/components/demos/spatial-command")),
  "hold-to-confirm": dynamic(
    () => import("@/components/demos/hold-to-confirm"),
  ),
  "progressive-action": dynamic(
    () => import("@/components/demos/progressive-action"),
  ),
  "trace-trail": dynamic(() => import("@/components/demos/trace-trail")),
  "focus-stack": dynamic(() => import("@/components/demos/focus-stack")),
  "inline-diff": dynamic(() => import("@/components/demos/inline-diff")),
  "lens-reveal": dynamic(() => import("@/components/demos/lens-reveal")),
  "continuity-tabs": dynamic(() => import("@/components/demos/continuity-tabs")),
  "chapter-rail": dynamic(() => import("@/components/demos/chapter-rail")),
  "reflow-grid": dynamic(() => import("@/components/demos/reflow-grid")),
  "spring-disclosure": dynamic(() => import("@/components/demos/spring-disclosure")),
  "quiet-status-stack": dynamic(() => import("@/components/demos/quiet-status-stack")),
  "liquid-segmented": dynamic(() => import("@/components/demos/liquid-segmented")),
  "edge-reveal": dynamic(() => import("@/components/demos/edge-reveal")),
  "number-drift": dynamic(() => import("@/components/demos/number-drift")),
  "shared-moment-gallery": dynamic(() => import("@/components/demos/shared-moment-gallery")),
  "lightfield-surface": dynamic(() => import("@/components/demos/lightfield-surface")),
  "spotlight-cards": dynamic(() => import("@/components/demos/spotlight-cards")),
  "velocity-marquee": dynamic(() => import("@/components/demos/velocity-marquee")),
  "status-pill": dynamic(() => import("@/components/demos/status-pill")),
  "scramble-text": dynamic(() => import("@/components/demos/scramble-text")),
  "fan-stack": dynamic(() => import("@/components/demos/fan-stack")),
  "radial-menu": dynamic(() => import("@/components/demos/radial-menu")),
  "magnetic-dock": dynamic(() => import("@/components/demos/magnetic-dock")),
  "keycap-button": dynamic(() => import("@/components/demos/keycap-button")),
};

export function DemoHost({ slug, values }: { slug: string; values: Record<string, PreviewValue> }) {
  const Demo = DEMOS[slug];
  if (!Demo) {
    return (
      <div className="demo-missing">No demo is registered for “{slug}”.</div>
    );
  }
  return <Demo values={values} />;
}
