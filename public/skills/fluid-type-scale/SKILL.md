---
name: fluid-type-scale
description: Create a fluid, modular type scale with correct CSS clamp() math, variable-font axes and vertical rhythm, exported as CSS, Tailwind or tokens. Use when asked to set up typography, make type responsive without breakpoints, or tune a variable font.
---

# Fluid type scale

## Scale

Pick a base size and ratio per viewport: for example 16 px at 360 px wide with ratio 1.2, and 18 px at 1440 px wide with ratio 1.25. Step `n` is `base * ratio^n`. Compute each step at both viewports.

## clamp() math

For a step going from `min` (rem) at viewport `vMin` (px) to `max` (rem) at `vMax` (px):

```
// work in px, convert the offset to rem at the end
slope       = (maxPx - minPx) / (vMax - vMin)
interceptPx = minPx - slope * vMin
font-size: clamp(minPx/16 rem, (interceptPx/16) rem + (slope*100)vw, maxPx/16 rem)
// 16px at 360 -> 32px at 1440: slope 0.01481, intercept 10.67px
//   = clamp(1rem, 0.6667rem + 1.481vw, 2rem)
```

Use rem for the bounds so user zoom still works; keep the middle term in `vw` plus a rem offset. Verify by evaluating the expression at `vMin` and `vMax` in a test; both must equal the target sizes.

## Variable fonts

- Read the axes from the font's `fvar` table (`wght`, `wdth`, `opsz`, `slnt`, custom). Set them with `font-variation-settings` or the matching CSS properties (`font-weight`, `font-stretch`, `font-optical-sizing: auto`).
- Use optical size so small text gets sturdier shapes and large text gets finer ones.
- Prefer fewer, more deliberate weights: heading 700–800, body 400–450.

## Rhythm

Set line-height as a unitless ratio per role (headings 1.05–1.15, body 1.5–1.6, captions 1.4). Pick a spacing unit equal to body line-height and make block margins multiples of it.

## Output

Emit CSS custom properties for every step (`--step--1 … --step-6`), a Tailwind v4 `@theme` block, and a tokens JSON. Put `text-wrap: balance` on headings and `text-wrap: pretty` on paragraphs.

## Report

Show the table of sizes at both viewports and state how you verified the clamp() values.
