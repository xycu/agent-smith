# Run report: native-handback-ending

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Verify claude-native usage for a completed step or child agent that ends with a delivered SubagentHandback call and no closing text, staying fail-closed for every other ending, with tests and the usage text in docs/REFERENCE.md updated
Rigor: standard (goal plain)
Provider mode: claude
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | score | claude | haiku | low | 0 | no | ok (2cb17b1) | 322668 |
| 2 | plan | claude | sonnet | high | 3 | no | ok (4eadabe) | 2937768 |
| 3 | plan-review | claude | sonnet | high | 3 | no | ok (b9dac0d) | 1660144 |
| 4 | implement | claude | opus | medium | 4 | no | ok (c3147bd) | - |
| 5 | manual-verify | claude | sonnet | medium | 2 | no | ok (822d0fd) | 694006 |
| 6 | manual-verify | claude | sonnet | high | 3 | no | ok (2f74413) | 440966 |
| 7 | impl-review | claude | sonnet | high | 3 | no | ok (4191979) | 935751 |

Steps: 7 · Tokens: 6991303 (figures for 6 of 7 steps) · subtotal

## Token coverage

Verified observed host usage: 0 · Unavailable: 1 · Legacy/unverified scope: 0 · Missing figures: 1 · Transcript: 6
Provider, model and tier groups describe the enclosing dispatch.
- Step 4 implement: ambiguous-history — Inherited or resumed history has no proven invocation boundary.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 3 plan-review: REVISE, 0 critical, 3 warnings measured; 0 critical, 0 warnings open
- step 7 impl-review: APPROVED, 0 critical, 1 warnings measured; 0 critical, 1 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 1

- 1.7 The owner decides how to correct the stale print-mode sentence — judgment (evidence/judgment-1.7-print-mode-sentence.md)

Not proved: 1

- 1.6 An owner-approved paid print-mode run records verified claude-native figures and compare adds no usage-incomplete — not proved: needs a paid live 'claude -p' run (about 2 US dollars) and no owner approval for it is recorded in the plan, the change folder or this step's prompt; not run. The automated tests use synthetic fixture

## Complexity score

Scores: cognitive 3, execution 3 (ambiguity 1, novelty 1, coupling 1, discovery 1, volume 1, verification 1)
Confidence: medium · Unknowns: 2
Source: score step 1

No tier shift.
