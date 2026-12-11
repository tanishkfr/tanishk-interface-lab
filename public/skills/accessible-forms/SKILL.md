---
name: accessible-forms
description: Build forms that are easy to complete and fully accessible: labels, errors, validation timing, keyboard and autofill. Use when creating or reviewing any form, sign-up, checkout or settings panel.
---

# Accessible forms

1. **Every input has a visible `<label>`** connected with `for`/`id`. Placeholders are hints, never labels.
2. **Use the right control and `type`/`inputmode`/`autocomplete`** (`email`, `tel`, `one-time-code`, `cc-number`, `given-name`). This gives the correct keyboard and autofill.
3. **Group related fields** with `<fieldset>` and `<legend>` (radio sets, addresses).
4. **Mark required fields** in text, not colour alone. Say which are optional if most are required.
5. **Validate late, fix early.** Validate on blur or submit; once a field has an error, re-validate on input so the error clears as soon as it is fixed.
6. **Errors:** adjacent to the field, in words that explain the fix ("Enter a date like 14/03/2026"), connected with `aria-describedby`, field marked `aria-invalid`. On submit, move focus to the first error or an error summary.
7. **Buttons:** one primary action with a specific verb ("Create account"). Disable during submission and show progress; never disable a button because the form is invalid without saying why.
8. **Keyboard:** logical tab order, Enter submits, Escape closes dialogs, visible focus.
9. **Do not lose data:** keep values on error and on accidental navigation where practical.
10. **Size:** inputs at least 44 px high with 16 px text (prevents iOS zoom).

## Report

List the fields, their types and autocomplete tokens, how errors are announced and what you tested with the keyboard.
