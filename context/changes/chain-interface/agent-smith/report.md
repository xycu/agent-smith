# Run report: chain-interface

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Refactor: add the chain interface and split tests, policy and prompts by layer, routing unchanged
Rigor: thorough (hot paths skills/10x-pipeline/policy.json, skills/10x-pipeline/scripts/claude-capture-data.mjs, skills/10x-pipeline/scripts/claude-usage.mjs +43)
Provider mode: split
Outcome: done - impl review NEEDS ATTENTION

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | plan-review | claude | sonnet | high | 3 | no | ok (4a29736) | - |
| 2 | implement | openai | astra (gpt-6.3-astra) | medium | 4 | no | ok (957ad35) | 32818317 |
| 3 | manual-verify | claude | sonnet | medium | 2 | no | ok (8a91666) | 447655 |
| 4 | manual-verify | claude | sonnet | high | 3 | no | ok (2bf3c2d) | 453221 |
| 5 | impl-review | claude | opus | high | 5 | no | ok (11341f0) | - |

Steps: 5 · Tokens: 33719193 (figures for 3 of 5 steps) · subtotal

## Token coverage

Verified observed host usage: 1 · Unavailable: 2 · Legacy/unverified scope: 0 · Missing figures: 2 · Transcript: 2
Provider, model and tier groups describe the enclosing dispatch.
- Step 1 plan-review: ambiguous-history — Inherited or resumed history has no proven invocation boundary.
- Step 5 impl-review: ambiguous-history — Inherited or resumed history has no proven invocation boundary.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 1 plan-review: REVISE, 0 critical, 2 warnings measured; 0 critical, 0 warnings open
- step 5 impl-review: NEEDS ATTENTION, 0 critical, 3 warnings measured; 0 critical, 1 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 0

Not proved: 3

- 4.5 CI is green on the pull request, including all six test shards — not proved: CI runs on the pull request, and the run branch is not on origin ('git ls-remote --heads origin agent-smith/chain-interface' returned no ref, exit 0, at 8a916662), so there is no pull request head for
- 4.6 One real run of each chain finishes with the expected models and efforts — not proved: a finished live run of each chain on the new code is needed; this unattended leaf step does not start orchestrator sessions, and the one-chain test and parity comparison do not show a real run.
- 4.7 The first scheduled Live KPI run after the merge is green — not proved: the scheduled Live KPI run happens on main only after the merge, which has not happened.
