---
name: oklch-color-systems
description: Build colour palettes and tonal ramps in OKLCH that are perceptually even, gamut-safe and accessible, with contrast checks and CSS or Tailwind tokens. Use when asked to generate a palette, ramp, dark mode, or design tokens, or to fix colours that look uneven.
---

# OKLCH colour systems

Use OKLCH for generating colour and sRGB only for output. Equal steps in OKLCH lightness look equal; equal steps in HSL do not.

## Build a ramp

1. Pick the hue `h` from the brand colour and a base chroma `c`.
2. Define lightness stops, for example 50…950 mapped to `L` = 0.98, 0.95, 0.90, 0.83, 0.74, 0.64, 0.55, 0.46, 0.38, 0.30, 0.22. Adjust the curve until the middle stop is the brand colour.
3. Chroma follows a bump: low at both ends, highest around the middle. For example `c(L) = cMax * 4 * L * (1 - L)` clipped by the gamut.
4. **Gamut map.** For each stop, if `oklch(L c h)` falls outside sRGB, reduce `c` by binary search (about 20 iterations) until it fits. Never clip channels, which shifts hue.
5. Nudge hue slightly toward warm in the light end and toward cool in the dark end if the ramp feels flat. A few degrees is enough.

## Check contrast

- WCAG 2.2: ratio `(L1 + 0.05) / (L2 + 0.05)` on relative luminance. Body text needs 4.5:1, large text and UI parts 3:1.
- APCA Lc is the better model for text on tinted backgrounds: aim for Lc 60+ for body, 75+ for small text.
- Name the "nearest accessible step" for any failing pair so the fix is one click.

## Dark mode

Do not invert. Re-map lightness (backgrounds near L 0.15–0.22, text near 0.92), lower chroma slightly at the dark end, and re-run the contrast checks.

## Output

```css
:root { --blue-500: oklch(0.64 0.19 255); }
@supports not (color: oklch(0 0 0)) { :root { --blue-500: #3b82f6; } }
```

For Tailwind v4 put the ramp in an `@theme` block as `--color-blue-500: oklch(...)`. Also export JSON tokens (`$value`, `$type: "color"`).

## Report

List hue, chroma curve, lightness stops, which pairs fail and how you resolved them.
