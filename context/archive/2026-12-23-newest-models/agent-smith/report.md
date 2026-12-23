# Run report: newest-models

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Codex ladder uses model family names resolved to the newest listed version at launch
Rigor: thorough (hot paths skills/10x-pipeline/scripts/flow.mjs, skills/10x-pipeline/scripts/route.mjs, skills/10x-pipeline/scripts/run-codex.mjs +3)
Provider mode: split
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | plan-review | claude | sonnet | high | 3 | no | ok (6615c80) | 2416352 |
| 2 | implement | openai | gpt-6.2-sol | high | 3 | no | ok (1543e23) | 17293448 |
| 3 | manual-verify | claude | sonnet | medium | 2 | no | ok (4106b00) | 1552678 |
| 4 | impl-review | claude | sonnet | high | 3 | no | ok (6bc46a6) | - |

Steps: 4 · Tokens: 21262478 (figures for 3 of 4 steps) · subtotal

## Token coverage

Verified observed host usage: 1 · Unavailable: 1 · Legacy/unverified scope: 0 · Missing figures: 1 · Transcript: 2
Provider, model and tier groups describe the enclosing dispatch.
- Step 4 impl-review: ambiguous-history — Inherited or resumed history has no proven invocation boundary.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 1 plan-review: REVISE, 1 critical, 1 warnings measured; 0 critical, 0 warnings open
- step 4 impl-review: APPROVED, 0 critical, 0 warnings measured; 0 critical, 0 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 2

- 2.5 A live Codex step on an `astra` rung completes, and its report row names `gpt-6.3-astra` or a newer Astra — script (evidence/script-live-codex-astra-max.txt)
- 2.6 A live Codex step at effort `max` completes on the resolved Astra model — script (evidence/script-live-codex-astra-max.txt)

Not proved: 0
