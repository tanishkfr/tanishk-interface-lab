---
name: webgl-glass-fluid
description: Implement refracting liquid-glass surfaces and real-time fluid simulation in WebGL2 from first principles. Use when asked for glass or lens effects, backdrop refraction, chromatic dispersion, or a cursor-driven fluid or ink simulation.
---

# WebGL glass and fluid

Both effects are fragment-shader work over textures. Keep the shaders small and the parameters explicit.

## Liquid glass (refraction over a texture)

1. **Render the content to a texture** each frame (a 2D canvas uploaded with `texImage2D`, or an offscreen framebuffer). Glass cannot bend what it cannot sample.
2. **Describe the pane with a signed distance field.** A rounded rectangle or superellipse: `d = sdRoundBox(p, halfSize, radius)`. Inside is `d < 0`.
3. **Derive a normal from the SDF gradient** (finite differences on `d`). Scale its strength by distance-from-edge so the bend is strongest near the rim: `bend = smoothstep(thickness, 0.0, -d)`.
4. **Refract.** `uv' = uv + normal.xy * bend * strength`. For dispersion, sample R, G and B with slightly different strengths (for example 1.0, 1.03, 1.06 times).
5. **Frost.** Average a small kernel (9 taps with a golden-angle spiral) scaled by a `blur` uniform. Do not use a large kernel per pixel; blur a downsampled copy if you need more.
6. **Finish.** Add a rim light: `pow(1 - saturate(-d / rim), 3)` modulated by `dot(normal, lightDir)`, a faint inner shadow, a tint, and a small saturation boost.
7. **Fallback.** For no-WebGL contexts offer CSS: `backdrop-filter: blur() saturate()` plus an SVG `feDisplacementMap` filter for approximate refraction.

## Fluid (stable fluids)

Per frame, on ping-pong textures (half-float is enough):

1. **Splat** velocity and dye at the pointer (Gaussian falloff).
2. **Curl and vorticity confinement** to keep swirls alive.
3. **Divergence** of the velocity field.
4. **Pressure solve:** 20 Jacobi iterations (fewer on weak GPUs).
5. **Subtract the pressure gradient** to make velocity divergence-free.
6. **Advect** velocity, then advect dye, with a dissipation factor below 1.
7. **Display** the dye with optional bloom and a tone curve.

Typical constants: simulation 128–256 px, dye 512–1024 px, velocity dissipation 0.2, dye dissipation 1.0, curl 30, splat radius 0.25 (percent).

## Hygiene

- Test for `EXT_color_buffer_float` / `EXT_color_buffer_half_float`; fall back to half-float or show a message.
- Clamp velocity to avoid NaN blow-ups; reset on `webglcontextrestored`.
- Detect software renderers and start at the lowest resolution.
- Resize from `ResizeObserver`, never `window` alone.

## Report

State which WebGL features you require, your fallback path and the settings you tested at 60 fps.
