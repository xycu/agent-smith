# Run report: split-orchestrate-plugins

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Refactor: move the shared router files into shared/, behavior unchanged
Rigor: thorough (hot paths skills/10x-pipeline/scripts/claude-usage.mjs, skills/10x-pipeline/scripts/flow.mjs, skills/10x-pipeline/scripts/isolation.mjs +31)
Provider mode: split
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | plan-review | claude | sonnet | high | 3 | no | ok (f5f6468) | 4473064 |
| 2 | implement | openai | gpt-6.2-sol | high | 3 | no | failed | - |
| 3 | implement | openai | gpt-6.2-astra | medium | 4 | no | ok (fe3427c) | 11959543 |
| 4 | manual-verify | claude | sonnet | medium | 2 | no | ok (20b532a) | 436796 |
| 5 | manual-verify | claude | sonnet | high | 3 | no | ok (0713658) | 561261 |
| 6 | impl-review | claude | opus | high | 5 | no | ok (5fca04e) | 3428796 |

Steps: 6 · Tokens: 20859460 (figures for 5 of 6 steps) · subtotal

## Token coverage

Verified observed host usage: 1 · Unavailable: 0 · Legacy/unverified scope: 0 · Missing figures: 1 · Transcript: 4
Provider, model and tier groups describe the enclosing dispatch.

## Rolled-back steps

Partial edits of failed steps, kept under a side ref. Inspect one with `git show --stat <ref>`.

- step 2 implement: `refs/agent-smith/split-orchestrate-plugins/2ac295b6bd63/failed-2` rolled back to f5f6468

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 1 plan-review: REVISE, 0 critical, 2 warnings measured; 0 critical, 0 warnings open
- step 6 impl-review: APPROVED, 0 critical, 1 warnings measured; 0 critical, 0 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 0

Not proved: 3

- 1.6 A `--plugin-dir` session runs one step of each chain without a hook error — not proved: needs a live pipeline run: a 'claude --plugin-dir' session that dispatches one step of each chain; the tests that pass '--plugin-dir' use a fake 'claude' and do not show hook behaviour in a real sessi
- 2.4 CI is green on the pull request, including all six test shards — not proved: 'git ls-remote --heads origin agent-smith/split-orchestrate-plugins' returns nothing, so no CI run exists for this branch; this step must not push or call 'gh'
- 2.5 The first scheduled Live KPI run after the merge is green — not proved: the first scheduled Live KPI run happens only after the merge, and the branch is not merged

## Lesson candidates

Candidates from the implementation review. Run a command yourself; the pipeline never runs `/10x-lesson`.

- `/10x-lesson Always tell users to reload plugins or restart open sessions when a change moves or renames a file that a plugin hook runs.` (step 6)
