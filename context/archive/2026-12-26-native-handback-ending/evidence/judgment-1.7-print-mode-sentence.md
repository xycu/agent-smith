# Row 1.7: how to correct the stale print-mode sentence

Decided by the unattended manual-verify agent in the owner's place, as the step rules require. The owner has not confirmed it. The correction is NOT applied: this step writes only plan.md and evidence/.

## Text checked (docs/REFERENCE.md, print-mode section)

> Print mode does not yet give verified figures. A live run on Claude Code 2.1.352 (2026-12-25) finished every step in the foreground, but each figure was `unavailable` with `incomplete-capture`, so `compare` reported `usage-incomplete`. The collector refuses a `completed` step that ends with a `SubagentHandback` call and no closing text.

## Reasoning

The last sentence is stale on this branch. The telemetry paragraph of the same file now says a missing stop text counts as empty text for "any agent whose final record is a delivered `SubagentHandback` call", and `node --test shared/test/claude-usage.test.mjs` passed in this step (161 pass, 0 fail). The first two sentences still hold: the 2026-12-25 run is history, and no later live print-mode run has shown verified figures (row 1.6 is pending).

## Decision

Keep the first two sentences. Replace the last one with:

> The collector of that release refused a `completed` step that ends with a `SubagentHandback` call and no closing text. It now accepts a delivered hand-back, but no live print-mode run has confirmed verified figures since.

Keep the "does not give verified figures yet" wording elsewhere (README.md, telemetry setup text of docs/REFERENCE.md) until a live run passes. change.md keeps the print-mode text out of this change, so apply the replacement as a follow-up docs edit, or in this pull request if the owner lifts that limit. PR #372 is already in this branch's history (893e69a8).
