# Run report: claude-usage-queued-command-prefix

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Fix the collector as change.md describes: measure a Claude step whose transcript has queued_command records before the step prompt, keep refusing resumed or inherited history, and check the bound telemetry path for the same root rule
Rigor: standard (--rigor standard)
Provider mode: split
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | score | claude | haiku | low | 0 | no | ok (e1f998a) | - |
| 2 | plan | openai | gpt-6.2-sol | high | 3 | no | failed | - |
| 3 | plan | openai | gpt-6.2-astra | high | 5 | no | ok (ffcad58) | 751142 |
| 4 | plan-review | claude | sonnet | high | 3 | no | ok (1a03291) | 1778237 |
| 5 | implement | openai | gpt-6.2-sol | medium | 2 | no | ok (07d8438) | 9911647 |
| 6 | manual-verify | claude | sonnet | medium | 2 | no | ok (018a9a0) | 444388 |
| 7 | manual-verify | claude | sonnet | high | 3 | no | ok (db4b3fc) | 1384407 |
| 8 | impl-review | claude | sonnet | high | 3 | no | ok (a43a9cf) | 1522066 |

Steps: 8 · Tokens: 15791887 (figures for 6 of 8 steps) · subtotal

## Token coverage

Verified observed host usage: 2 · Unavailable: 1 · Legacy/unverified scope: 0 · Missing figures: 2 · Transcript: 4
Provider, model and tier groups describe the enclosing dispatch.
- Step 1 score: ambiguous-history — Inherited or resumed history has no proven invocation boundary.

## Rolled-back steps

Partial edits of failed steps, kept under a side ref. Inspect one with `git show --stat <ref>`.

- step 2 plan: `refs/agent-smith/claude-usage-queued-command-prefix/718fef04f932/failed-2` rolled back to e1f998a

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 4 plan-review: SOUND, 0 critical, 0 warnings measured; 0 critical, 0 warnings open
- step 8 impl-review: APPROVED, 0 critical, 0 warnings measured

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 0

Not proved: 1

- 2.3 On a qualified live host with a queued prefix, compare the immediate router figure with the standalone figure for the same background step. — not proved: Needs an immediate router figure from the candidate router, and none can be produced here: this run's router is the installed plugin 1.19.0 without the fix, and both collector modes of a step are boun

## Complexity score

Scores: cognitive 4, execution 5 (ambiguity 1, novelty 1, coupling 2, discovery 1, volume 2, verification 2)
Confidence: medium · Unknowns: 3
Source: score step 1

No tier shift.
