"use client";
import dynamic from "next/dynamic";
import type { ComponentType } from "react";

const loading = () => (
  <div className="project-loading" role="status">
    Opening…
  </div>
);

/** Every experiment and tool, by slug. Each lives in components/lab-tools/<slug>/. */
const pieces: Record<string, ComponentType> = {
  "exploded-view": dynamic(() => import("@/components/lab-tools/exploded-view"), { loading }),
  "ascii-maker": dynamic(() => import("@/components/lab-tools/ascii-maker"), { loading }),
  "thought-matrix": dynamic(() => import("@/components/lab-tools/thought-matrix"), { loading }),
  "data-sculpt": dynamic(() => import("@/components/lab-tools/data-sculpt"), { loading }),
  "liquid-glass": dynamic(() => import("@/components/lab-tools/liquid-glass"), { loading }),
  "ink": dynamic(() => import("@/components/lab-tools/ink"), { loading }),
  "particle-portrait": dynamic(() => import("@/components/lab-tools/particle-portrait"), { loading }),
  "audio-terrain": dynamic(() => import("@/components/lab-tools/audio-terrain"), { loading }),
  "kinetic-type": dynamic(() => import("@/components/lab-tools/kinetic-type"), { loading }),
  "scroll-theater": dynamic(() => import("@/components/lab-tools/scroll-theater"), { loading }),
  "depth-photo": dynamic(() => import("@/components/lab-tools/depth-photo"), { loading }),
  "motion-bench": dynamic(() => import("@/components/lab-tools/motion-bench"), { loading }),
  "gradient-studio": dynamic(() => import("@/components/lab-tools/gradient-studio"), { loading }),
  "type-lab": dynamic(() => import("@/components/lab-tools/type-lab"), { loading }),
  "palette-forge": dynamic(() => import("@/components/lab-tools/palette-forge"), { loading }),
  "mockup-stage": dynamic(() => import("@/components/lab-tools/mockup-stage"), { loading }),
  "surface-lab": dynamic(() => import("@/components/lab-tools/surface-lab"), { loading }),
  "vector-kitchen": dynamic(() => import("./vector-kitchen"), { loading }),
  "grid-crimes": dynamic(() => import("./grid-crimes"), { loading }),
};

export function ProjectHost({ slug }: { slug: string }) {
  const Piece = pieces[slug];
  return Piece ? <Piece /> : null;
}
