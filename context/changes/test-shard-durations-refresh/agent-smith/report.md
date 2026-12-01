# Run report: test-shard-durations-refresh

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Follow change.md with today's numbers: the suite glob matches 92 test files and tools/test-durations.json has 76 entries, so 16 are missing (accounting-readers, claude-capture, claude-runner, claude-usage, codex-rules, codex-usage, init-permissions, init-usage, plan-rows, usage-evidence, five tools/test/live-kpi* files and tools/test/test-shards) and none is stale. Re-measure durations for every file on the post-trim suite (after #317), not only the missing ones, so the six shards balance again. Add a test in tools/test/ that fails when a suite file has no entry or an entry names a missing file, and whose message says exactly what to add; or document a regeneration command where contributors look first. Keep the isEntryPoint import from pr-common.mjs, which several tools/ scripts now share, and note it in the tools index. Same shard count and CI job layout, no dependencies, test-index row for a new test, chore or test commits only.
Rigor: standard (goal plain)
Provider mode: split
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | score | claude | haiku | low | 0 | no | ok (8464205) | 307814 |
| 2 | plan | openai | gpt-6.2-sol | high | 3 | no | ok (e0cfbb7) | 931711 |
| 3 | plan-review | claude | sonnet | high | 3 | no | ok (050df9f) | - |
| 4 | implement | openai | gpt-6.2-sol | medium | 2 | yes | failed | 9071044 |
| 5 | implement | openai | gpt-6.2-astra | medium | 4 | no | ok (778e0dc) | 3880831 |
| 6 | manual-verify | claude | sonnet | medium | 2 | no | ok (80e1f1d) | 307114 |
| 7 | manual-verify | claude | sonnet | high | 3 | no | ok (7767871) | 413283 |
| 8 | impl-review | claude | opus | high | 5 | no | ok (17d2014) | 1910991 |

Steps: 8 · Tokens: 16822788 (figures for 7 of 8 steps) · subtotal

## Token coverage

Verified observed host usage: 3 · Unavailable: 1 · Legacy/unverified scope: 0 · Missing figures: 1 · Transcript: 4
Provider, model and tier groups describe the enclosing dispatch.
- Step 3 plan-review: ambiguous-history — Inherited or resumed history has no proven invocation boundary.

## Rolled-back steps

Partial edits of failed steps, kept under a side ref. Inspect one with `git show --stat <ref>`.

- step 4 implement: `refs/agent-smith/test-shard-durations-refresh/0ca6e00b341b/failed-4` rolled back to 050df9f

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 3 plan-review: REVISE, 0 critical, 2 warnings measured; 0 critical, 0 warnings open
- step 8 impl-review: APPROVED, 0 critical, 0 warnings measured; 0 critical, 0 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 0

Not proved: 1

- 1.5 After orchestrator publication, confirm that all six PR CI test shards pass the full suite. — not proved: needs the run pull request published by the orchestrator and its six CI test shards to finish; no PR exists in this step and push, gh and publication are forbidden, so no test, command or script here

## Complexity score

Scores: cognitive 4, execution 4 (ambiguity 1, novelty 1, coupling 2, discovery 1, volume 2, verification 1)
Confidence: medium · Unknowns: 3
Source: score step 1

No tier shift.
