---
name: code-review-checklist
description: Review code or a diff for correctness, safety, clarity and tests, ordered by severity with evidence. Use when asked to review a change, audit code, or give a second opinion.
---

# Code review checklist

Review the diff against its stated intent. Read the real code, not only the summary.

1. **Intent.** What is this supposed to do? Does the change do exactly that and nothing else?
2. **Correctness.** Trace the main path and the edges: empty input, null, off-by-one, concurrency, errors, retries, time zones.
3. **Callers.** Search for every caller of changed functions and every consumer of changed data shapes.
4. **Security.** Untrusted input reaching queries, shells, HTML or file paths; secrets; authorisation on every route; unsafe defaults.
5. **Tests.** Do they fail without the change? Do they cover the edges you found? Are they deterministic?
6. **Clarity.** Names, structure, dead code, comments that lie. Could a new teammate follow it?
7. **Performance and cost** where it matters (hot paths, queries in loops, bundle size).
8. **UI changes:** run it and look; check keyboard, narrow widths and reduced motion.

## Format

For each finding: severity (blocker, should, nit), file and line, the claim, the evidence, the impact, the smallest fix. End with a verdict (pass, partial, fail) and what you could not verify. Do not pad with praise or style preferences.
