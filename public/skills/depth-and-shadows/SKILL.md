---
name: depth-and-shadows
description: Add believable depth to a UI with layered shadows, borders, highlights and consistent elevation. Use when cards, modals or buttons look flat, harsh or inconsistent, or when asked to make UI feel more premium.
---

# Depth and shadows

Real shadows are soft, layered and tinted by their surroundings.

1. **Layer, do not stack one big shadow.** Use two to four shadows that double in blur and offset:
   `0 1px 1px rgb(0 0 0 / .06), 0 2px 2px rgb(0 0 0 / .06), 0 4px 4px rgb(0 0 0 / .06), 0 8px 8px rgb(0 0 0 / .06)`.
2. **Lower the opacity, raise the blur.** Per layer 4–8% for light UIs; 20–40% in dark UIs.
3. **Tint shadows** with the background hue (a dark navy or warm brown at low alpha) instead of pure black.
4. **One light direction.** Every shadow falls the same way (usually down, slightly off-centre).
5. **Elevation scale.** Define 4–5 levels (rest, raised, overlay, modal, popover) and reuse them. Higher means larger offset and blur and a touch more opacity.
6. **Add a hairline border** at 6–10% ink so edges stay crisp on any background, and a 1 px inner top highlight (`inset 0 1px 0 rgb(255 255 255 / .5)`) on raised surfaces.
7. **Dark mode:** shadows barely show, so convey depth with lighter surfaces and borders instead.
8. **Nested radii:** inner radius = outer radius minus padding.

## Report

List the elevation levels with their final CSS and where each is used.
