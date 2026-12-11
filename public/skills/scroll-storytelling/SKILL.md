---
name: scroll-storytelling
description: Build scroll-driven product stories with pinned scenes, parallax, horizontal sections and counters that stay smooth and accessible, in plain React and CSS. Use when asked for a scrollytelling page, scroll-linked animation, or a product launch page that plays as you scroll.
---

# Scroll storytelling

A scroll story is a list of scenes, each owning a range of scroll progress. Build the progress model first, then draw.

## Progress model

1. One scroll container (the page or an inner element). Give each scene a height in viewport-heights; total height is the sum.
2. Compute `progress ∈ [0,1]` per scene from scroll position. Expose it through a tiny hook that reads `scrollTop` inside `requestAnimationFrame` and writes CSS custom properties (`--p`) on the scene element. Do not set React state on scroll.
3. Draw everything from `--p` with CSS: `transform: translate3d(calc(var(--p) * -80%), 0, 0)`; opacity from `clamp()`; use `calc()` ranges to start and end an effect inside a scene.

Where supported, `animation-timeline: view()` or `scroll()` does the same off the main thread. Use it as an enhancement, keep the rAF version as the fallback.

## Scene recipes

- **Hero:** large type scaling from 1.15 to 1 with blur easing to 0 over the first 30%.
- **Pinned feature:** `position: sticky; top: 0; height: 100vh` inside a taller wrapper. Swap captions at thresholds.
- **Horizontal gallery:** pin the section; map progress to `translateX` of a wide track.
- **Counter:** interpolate to the target using an ease-out of progress; format with `Intl.NumberFormat` and tabular numerals.
- **Parallax layers:** layer speeds 0.2, 0.5, 1.0 times scroll.
- **Word reveal:** split text into words, colour each from muted to ink by progress index.

## Rules

- Never hijack the scroll position or velocity. Smoothing is fine; reversing or trapping is not.
- Keep the page usable without JavaScript: sections stack readably.
- With `prefers-reduced-motion`, show final states and drop parallax and pinning travel.
- Test with the keyboard (Space, PageDown, End), a trackpad and touch.
- Keep everything inside the safe area; test 390 px width.

## Report

List the scenes, their scroll ranges and how you verified smoothness and the reduced-motion behaviour.
