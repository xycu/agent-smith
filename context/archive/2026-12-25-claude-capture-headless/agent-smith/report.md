# Run report: claude-capture-headless

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Add a headless print mode to shared/scripts/claude-capture.mjs so an unattended claude -p run records verified claude-native token figures that compare accepts, keeping every existing refusal and fail-closed behavior, with tests and docs/REFERENCE.md updated
Rigor: thorough (hot paths skills/10x-pipeline/policy.json, skills/10x-pipeline/scripts/claude-capture-data.mjs, skills/10x-pipeline/scripts/claude-usage.mjs +54)
Provider mode: claude
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | score | claude | haiku | low | 0 | no | ok (035e99a) | 434866 |
| 2 | plan | claude | sonnet | high | 3 | no | ok (6ef269d) | 2210339 |
| 3 | plan-review | claude | sonnet | high | 3 | no | ok (3f4ea36) | 2405771 |
| 4 | implement | claude | sonnet | high | 3 | no | ok (c0b704c) | 2793789 |
| 5 | manual-verify | claude | sonnet | medium | 2 | no | ok (a8460e9) | 323972 |
| 6 | manual-verify | claude | sonnet | high | 3 | no | ok (242d5c2) | 441181 |
| 7 | impl-review | claude | sonnet | high | 3 | no | ok (a5f6cb9) | - |

Steps: 7 · Tokens: 8609918 (figures for 6 of 7 steps) · subtotal

## Token coverage

Verified observed host usage: 0 · Unavailable: 1 · Legacy/unverified scope: 0 · Missing figures: 1 · Transcript: 6
Provider, model and tier groups describe the enclosing dispatch.
- Step 7 impl-review: ambiguous-history — Inherited or resumed history has no proven invocation boundary.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 3 plan-review: SOUND, 0 critical, 1 warnings measured; 0 critical, 0 warnings open
- step 7 impl-review: APPROVED, 0 critical, 1 warnings measured; 0 critical, 0 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 0

Not proved: 1

- 2.3 After the owner approves the paid run, a real `claude -p` pipeline through the launcher in a disposable project with telemetry mode records `verified` `claude-native` figures for every executed step, and `compare` adds neither `transcript-usage-scope` nor `usage-incomplete` for that side; the Claude Code version and result are recorded, or the headless limit that stopped it — not proved: needs a paid live 'claude -p' pipeline run through the launcher; change.md and the plan require asking the owner first, no approval is recorded, and the launcher tests use a fake 'claude', so no exist

## Complexity score

Scores: cognitive 4, execution 3 (ambiguity 2, novelty 1, coupling 1, discovery 1, volume 1, verification 1)
Confidence: medium · Unknowns: 3
Source: score step 1

No tier shift.

## Lesson candidates

Candidates from the implementation review. Run a command yourself; the pipeline never runs `/10x-lesson`.

- `/10x-lesson Always pair refusal tests with a control run that accepts the same input without the refused part, so each refusal is proven to come from that part.` (step 7)
