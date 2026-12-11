---
name: responsive-check
description: Make a layout hold up from 320 px phones to large desktops using fluid sizing, sensible breakpoints and content-driven rules. Use when building or reviewing responsive layouts, or when something breaks at a particular width.
---

# Responsive check

1. **Start narrow.** Design the 360 px layout first; add structure as space appears.
2. **Let content set breakpoints.** Widen the window until the layout looks wrong, and break there. Avoid device names.
3. **Prefer fluid over stepped.** `clamp()` for type and spacing, `minmax()` and `auto-fit` for grids, `min()` for widths, container queries for components that live in different places.
4. **No horizontal scroll** at any width. Find the offender with `* { outline: 1px solid red }` and fix the cause (fixed widths, long words, wide media).
5. **Touch.** 44 px targets, 8 px apart. Keep primary actions within thumb reach.
6. **Media.** Set `aspect-ratio`, `max-width: 100%`, and `object-fit` so images never shift layout.
7. **Text.** Line length 45–75 characters; headings use `text-wrap: balance`. Allow long words to break (`overflow-wrap: anywhere`) where needed.
8. **Test widths:** 320, 360, 390, 768, 1024, 1280, 1440, 1920. Then rotate a phone and zoom to 200%.

## Report

State which widths you tested, what broke, and the rule you changed to fix it.
