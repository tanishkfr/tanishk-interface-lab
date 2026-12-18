"use client";

import type { ComponentType } from "react";
import SignalFieldPreview from "./signal-field";
import SoftSnapPreview from "./soft-snap";
import EvidenceCarouselPreview from "./evidence-carousel";
import InvertedCursorPreview from "./inverted-cursor";
import AdaptiveComposerPreview from "./adaptive-composer";
import AgentReviewPreview from "./agent-review";
import SpatialCommandPreview from "./spatial-command";
import HoldToConfirmPreview from "./hold-to-confirm";
import ProgressiveActionPreview from "./progressive-action";
import TraceTrailPreview from "./trace-trail";
import FocusStackPreview from "./focus-stack";
import InlineDiffPreview from "./inline-diff";
import LensRevealPreview from "./lens-reveal";
import ScrubNumberPreview from './scrub-number';
import ContinuityTabsPreview from "./continuity-tabs";
import ChapterRailPreview from "./chapter-rail";
import ReflowGridPreview from "./reflow-grid";
import SpringDisclosurePreview from "./spring-disclosure";
import QuietStatusStackPreview from "./quiet-status-stack";
import LiquidSegmentedPreview from "./liquid-segmented";
import EdgeRevealPreview from "./edge-reveal";
import NumberDriftPreview from "./number-drift";
import SharedMomentGalleryPreview from "./shared-moment-gallery";
import LightfieldSurfacePreview from "./lightfield-surface";
import SpotlightCardsPreview from "./spotlight-cards";
import VelocityMarqueePreview from "./velocity-marquee";
import StatusPillPreview from "./status-pill";
import ScrambleTextPreview from "./scramble-text";
import FanStackPreview from "./fan-stack";
import RadialMenuPreview from "./radial-menu";
import MagneticDockPreview from "./magnetic-dock";
import KeycapButtonPreview from "./keycap-button";

/**
 * CATALOG PREVIEWS — each card gets a lightweight window into its
 * experiment. These are deliberately cheaper than the real components:
 * CSS compositions that respond to the card hover, so sixteen cards
 * never run sixteen animation loops.
 */
export const PREVIEWS: Record<string, ComponentType> = {
  'scrub-number':ScrubNumberPreview,
  "signal-field": SignalFieldPreview,
  "soft-snap": SoftSnapPreview,
  "evidence-carousel": EvidenceCarouselPreview,
  "inverted-cursor": InvertedCursorPreview,
  "adaptive-composer": AdaptiveComposerPreview,
  "agent-review": AgentReviewPreview,
  "spatial-command": SpatialCommandPreview,
  "hold-to-confirm": HoldToConfirmPreview,
  "progressive-action": ProgressiveActionPreview,
  "trace-trail": TraceTrailPreview,
  "focus-stack": FocusStackPreview,
  "inline-diff": InlineDiffPreview,
  "lens-reveal": LensRevealPreview,
  "continuity-tabs": ContinuityTabsPreview,
  "chapter-rail": ChapterRailPreview,
  "reflow-grid": ReflowGridPreview,
  "spring-disclosure": SpringDisclosurePreview,
  "quiet-status-stack": QuietStatusStackPreview,
  "liquid-segmented": LiquidSegmentedPreview,
  "edge-reveal": EdgeRevealPreview,
  "number-drift": NumberDriftPreview,
  "shared-moment-gallery": SharedMomentGalleryPreview,
  "lightfield-surface": LightfieldSurfacePreview,
  "spotlight-cards": SpotlightCardsPreview,
  "velocity-marquee": VelocityMarqueePreview,
  "status-pill": StatusPillPreview,
  "scramble-text": ScrambleTextPreview,
  "fan-stack": FanStackPreview,
  "radial-menu": RadialMenuPreview,
  "magnetic-dock": MagneticDockPreview,
  "keycap-button": KeycapButtonPreview,
};

/**
 * NATIVE previews are composed for the tall Components-page card and fill it
 * edge to edge. Every other preview was drawn for the smaller home card and is
 * scaled up to fit by the gallery styles (`data-legacy`).
 */
export const NATIVE_PREVIEWS = new Set<string>([
  "signal-field",
  "soft-snap",
  "inverted-cursor",
  "agent-review",
  "hold-to-confirm",
  "progressive-action",
  "trace-trail",
  "inline-diff",
  "lens-reveal",
  "scrub-number",
  "reflow-grid",
  "quiet-status-stack",
  "liquid-segmented",
  "edge-reveal",
  "shared-moment-gallery",
  "evidence-carousel",
  "spatial-command",
  "continuity-tabs",
  "chapter-rail",
  "lightfield-surface",
  "number-drift",
  "adaptive-composer",
  "focus-stack",
  "spring-disclosure",
  "magnetic-dock",
  "keycap-button",
  "status-pill",
  "scramble-text",
  "spotlight-cards",
  "velocity-marquee",
  "fan-stack",
  "radial-menu",
]);
