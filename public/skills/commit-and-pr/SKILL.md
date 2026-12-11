---
name: commit-and-pr
description: Write clear commits and pull request descriptions, and keep changes small and reviewable. Use when committing, preparing a PR, or when a change is too big to review.
---

# Commits and pull requests

## Commits

1. **One logical change per commit.** If the message needs "and", split it.
2. **Subject:** imperative, 50 characters or fewer, no trailing period ("Add undo window to the delete flow").
3. **Body** (when useful): what changed and why, not how. Wrap at 72. Mention breaking changes and follow-ups.
4. **Stage files by name,** not in bulk, and read the staged diff before committing.
5. **Never commit** secrets, build output, or unrelated formatting changes.

## Pull requests

1. **Small.** Aim for under about 400 changed lines. Large work becomes a stack.
2. **Title** says the outcome. **Description** has: what and why (two sentences), how to test (steps), screenshots or a clip for UI, risks and what is out of scope.
3. **Self-review first.** Read your own diff; remove debug code and stray changes.
4. **Green before review:** tests, types and lint pass locally.
5. **Respond to review** by fixing or explaining; do not silently ignore a comment.

## Report

Give the commit list with subjects and the PR description you wrote.
