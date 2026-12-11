---
name: ascii-dither-art
description: Convert images, video or generated graphics into ASCII, dot-matrix, halftone, dither or braille art that looks intentional. Use when asked to build an ASCII/dither renderer, to process an image into text art, or to style a UI with dot-matrix texture.
---

# ASCII, dot-matrix and dither art

All of these are one pipeline: **sample → tone-map → quantize → draw**. Quality comes from the tone-mapping, not the characters.

## Pipeline

1. **Sample.** Downscale the source to the cell grid (one sample per cell) with area averaging, not nearest neighbour. Terminal cells are about twice as tall as wide: sample at `cols × rows` where `rows ≈ cols × (h/w) × 0.5`, or correct with a cell aspect parameter.
2. **Luminance.** `L = 0.2126 R + 0.7152 G + 0.0722 B` in linear light if you can; sRGB approximations are fine for stylised output.
3. **Tone-map.** Apply contrast around mid-gray, then gamma. Normalise with percentile clipping (1st and 99th) so one hot pixel does not flatten the image. Add an edge term: blend Sobel magnitude (about 0.3) to keep outlines.
4. **Quantize.**
   - *ASCII:* index into a ramp ordered by ink density. Dense ramp: ` .'`^",:;Il!i><~+_-?][}{1)(|\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$`. Short ramp: ` .:-=+*#%@`. Blocks: ` ░▒▓█`.
   - *Dither:* threshold with an error-diffusion kernel (Floyd–Steinberg, Atkinson for crisp highlights) or an ordered Bayer matrix (4×4) for a stable, animation-safe pattern. Use ordered dithering for video; error diffusion shimmers.
   - *Halftone:* rotate the grid (45° for mono), radius = `cell/2 × sqrt(L_dark)`.
   - *Braille:* each character is a 2×4 dot block; set bit `n` of `0x2800 + mask` from a thresholded 2×4 sample. This gives 8× the resolution of ASCII.
5. **Draw.** For canvas, use a monospace font, set `textBaseline = "top"`, draw by row, and cache glyph widths. For SVG output emit one `<text>` per row with `xml:space="preserve"` or dots as `<circle>`.

## Practical rules

- Invert for light-on-dark vs dark-on-light; ramps are defined for dark ink on light paper.
- Keep animation stable: use ordered dither, fixed percentile bounds across frames, and temporal smoothing of luminance (EMA 0.6).
- Keep export honest: PNG at 2×, SVG for vector, `.txt` with a trailing newline per row.
- Test with a gradient strip and a face: the gradient exposes banding, the face exposes lost features.

## Report

Say which mode, cell size, ramp and tone-map settings you used and show the gradient-strip result.
