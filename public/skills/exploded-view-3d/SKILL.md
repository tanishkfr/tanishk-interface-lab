---
name: exploded-view-3d
description: Build exploded product views in three.js, where a model separates into parts driven by scroll or a scrubber. Use when asked for an exploded diagram, product teardown, scroll-driven 3D reveal, or a viewer that loads a GLB and pulls it apart.
---

# Exploded views in three.js

An exploded view is a single scalar `t ∈ [0,1]` mapped to per-part offsets. Everything else is craft.

## Model of the problem

```ts
type Part = {
  object: THREE.Object3D;
  home: THREE.Vector3;      // position at t = 0
  dir: THREE.Vector3;       // unit direction of travel
  distance: number;         // world units at t = 1
  order: number;            // 0..1, drives stagger
  label?: string;
};
// position = home + dir * distance * ease(clamp((t - order*stagger) / (1 - stagger)))
```

## Steps

1. **Normalise the model.** Compute the bounding box, centre it at the origin, scale so the largest dimension is about 2 units. Do this once, then record each part's `home`.
2. **Find parts.** For authored models use named top-level children. For an arbitrary GLB, treat each top-level mesh or group as a part.
3. **Choose directions.** Authored: a hand-picked axis per part (stack axis for layered products). Generic: `dir = normalize(partCentre - modelCentre)`, then blend 70% toward the dominant axis so parts do not fly diagonally into the camera. Distance scales with the part's size and its distance from the centre.
4. **Stagger.** Give each part an `order` by position along the main axis, so layers leave in sequence. A stagger of 0.3–0.5 reads as deliberate.
5. **Smooth `t`.** Never write scroll straight to `t`. Chase it with a critically damped spring (stiffness about 120, damping about 22) so wheel jitter disappears and stopping feels weighted.
6. **Light it properly.** `MeshPhysicalMaterial`, `RoomEnvironment` through `PMREMGenerator` for image-based light, one soft key light, a shadow-catching ground that fades with distance. Flat lighting is the most common reason these look cheap.
7. **Annotate.** Project each part's world position to screen space each frame and position HTML labels with `transform: translate3d`. Fade labels in only when `t > 0.7`. Draw thin leader lines (SVG or a 1 px DOM element) from the part to its label.
8. **Camera.** Orbit with inertia, and dolly back slightly as `t` rises so the exploded model stays framed.

## Performance and hygiene

- Cap pixel ratio at 2. Render on demand when idle.
- Dispose geometries, materials, textures and the renderer on unmount.
- Pause when offscreen.
- Respect `prefers-reduced-motion`: jump `t` without the spring and stop auto-rotation.

## Report

Include the part count, how directions were chosen, how scroll maps to `t`, and what you checked at 390 px width.
