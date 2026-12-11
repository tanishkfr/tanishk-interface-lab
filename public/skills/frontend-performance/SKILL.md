---
name: frontend-performance
description: Find and fix real frontend performance problems with measurement: loading, rendering, animation and memory. Use when a page feels slow, janky or heavy, or before shipping something with images, scripts or animation.
---

# Frontend performance

Measure first. Fix the largest cost. Measure again.

1. **Measure.** Lighthouse or the Performance panel on a throttled profile (4x CPU, Fast 3G). Record LCP, INP, CLS and total JS before changing anything.
2. **Ship less JavaScript.** Remove unused dependencies, load heavy code on demand (`dynamic import`), keep client components small, prefer server rendering for static content.
3. **Images.** Correct dimensions, modern formats (AVIF/WebP), `width`/`height` set, `loading="lazy"` below the fold, `fetchpriority="high"` for the hero.
4. **Fonts.** Subset, self-host, `font-display: swap`, preload only the one that paints first.
5. **Layout shift.** Reserve space for images, embeds and late content.
6. **Rendering.** Animate `transform` and `opacity` only; avoid layout thrash (read then write); use `content-visibility: auto` for long off-screen sections.
7. **React.** Memoize only measured hot spots; keep state close to where it is used; virtualise long lists.
8. **Memory.** Remove listeners, cancel animation frames, dispose WebGL resources, revoke object URLs.
9. **Budget.** Pick numbers (for example 170 KB JS, LCP 2.5 s) and fail the build when exceeded.

## Report

Before and after numbers for each change, and what you left alone.
