# Run report: plugin-identity

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Read the plugin name from the manifest, give each plugin its own session variables, and cover OpenSpec in the seven 10x-only shared tests
Rigor: thorough (hot paths skills/10x-pipeline/scripts/flow.mjs, skills/10x-pipeline/test/accounting-readers.test.mjs, skills/10x-pipeline/test/advisor.test.mjs +45)
Provider mode: split
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | plan-review | claude | sonnet | high | 3 | no | ok (bf50bb1) | 3156380 |
| 2 | implement | openai | astra (gpt-6.3-astra) | high | 5 | no | ok (94940b6) | 40326232 |
| 3 | manual-verify | claude | sonnet | medium | 2 | no | ok (914b9d2) | 1412694 |
| 4 | manual-verify | claude | sonnet | high | 3 | no | ok (3da9b04) | 1853143 |
| 5 | impl-review | claude | opus | high | 5 | no | ok (c57020f) | - |

Steps: 5 · Tokens: 46748449 (figures for 4 of 5 steps) · subtotal

## Token coverage

Verified observed host usage: 1 · Unavailable: 1 · Legacy/unverified scope: 0 · Missing figures: 1 · Transcript: 3
Provider, model and tier groups describe the enclosing dispatch.
- Step 5 impl-review: ambiguous-history — Inherited or resumed history has no proven invocation boundary.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 1 plan-review: REVISE, 1 critical, 3 warnings measured; 0 critical, 0 warnings open
- step 5 impl-review: APPROVED, 0 critical, 1 warnings measured; 0 critical, 0 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 2

- 2.5 A real headless Claude step completes while a second, differently named copy is installed and enabled — script (evidence/script-2.5-headless-two-copies.md)
- 3.6 The owner reads coverage.md and agrees with the cases marked as 10x only — judgment (evidence/judgment-3.6-coverage.md)

Not proved: 0
