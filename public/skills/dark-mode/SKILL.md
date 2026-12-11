---
name: dark-mode
description: Implement dark mode correctly with design tokens, system preference, a manual toggle and no flash. Use when adding or fixing dark mode, theming, or colour schemes.
---

# Dark mode

1. **Tokens first.** Define semantic tokens (`--bg`, `--surface`, `--text`, `--muted`, `--border`, `--accent`) and use only them in components. Never hard-code colours in components.
2. **Two sets of values.** Set light on `:root` and dark under `:root[data-theme="dark"]`. Also add `@media (prefers-color-scheme: dark)` for the no-choice default, guarded so an explicit light choice wins.
3. **Declare `color-scheme: light dark`** so form controls and scrollbars match.
4. **Do not invert.** Dark surfaces are dark grey (about #121214 to #1c1c20), not black; text is soft white (about 90–92% lightness); lower accent chroma slightly; re-check contrast (4.5:1 body, 3:1 UI).
5. **Depth by lightness.** Higher surfaces are lighter. Shadows do little; use borders.
6. **Images and icons:** provide dark variants or add `filter`/blend only where needed; avoid pure white blocks that glare.
7. **No flash.** Set `data-theme` from `localStorage` in a tiny inline script in `<head>` before first paint. Wrap storage access in try/catch.
8. **Toggle:** a button with `aria-pressed` or a three-way (System, Light, Dark). Remember the choice.

## Report

List the tokens, both value sets, and the contrast results you checked.
