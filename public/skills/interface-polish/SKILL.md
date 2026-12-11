---
name: interface-polish
description: A review-and-fix pass for the small details that make an interface feel crafted: states, spacing rhythm, numerals, empty and error states, focus, hit targets, copy. Use when a UI works but feels generic, unfinished or AI-made, or before shipping a screen.
---

# Interface polish

Polish is the sum of details nobody notices until one is missing. Run this as a pass over a finished screen, not while designing it.

## The pass

1. **States.** Every interactive element needs rest, hover, focus-visible, active, disabled and loading. Check them all in the browser, not in your head.
2. **Rhythm.** Spacing comes from one scale (for example 4/8/12/16/24/32/48/64). Find any value that is off-scale and snap it. Align to a baseline or a grid; optical alignment beats mathematical when they disagree (icons beside text, round shapes).
3. **Type.** One family or a deliberate pair. Tabular numerals (`font-variant-numeric: tabular-nums`) for anything that changes or aligns. Balanced headings (`text-wrap: balance`), pretty paragraphs (`text-wrap: pretty`). Line length 45–75 characters.
4. **Hierarchy.** Squint: one thing should win. Reduce competing weights and colors until it does.
5. **Empty, error and loading.** Each has designed copy and layout. Empty states explain what belongs here and offer the next action. Errors say what happened and how to fix it, in plain words.
6. **Targets and focus.** 44 px minimum touch targets; visible focus ring with 3:1 contrast; logical tab order; Escape closes overlays and returns focus.
7. **Depth.** Layered, low-opacity shadows beat one hard shadow. Borders at 8–12% ink. Radii consistent per level (nested radius = outer radius minus padding).
8. **Color.** Neutrals carry the interface; one accent does the work. Check contrast: 4.5:1 body, 3:1 large text and UI.
9. **Copy.** Short, specific, no exclamation marks, no filler ("Oops", "Awesome"). Buttons are verbs.
10. **Motion.** Only where it explains change; follow the motion-craft skill.

## Fix, don't list

Make the changes. Group commits by pass item. Re-screenshot at 390, 768 and 1440 px and compare before and after. If a fix changes behaviour, say so.

## Report

For each of the ten items: what you found, what you changed, what you left and why.
