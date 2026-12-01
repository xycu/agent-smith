# Run report: test-suite-trim-and-gaps

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Follow change.md. First add behavior tests for every group-3 branch: flow.mjs noisy-plan-review tier bump and ir.critical verdict, steps.mjs retry floor and plan.rows <= maxRows, remove-tree.mjs symlinked target, open-pr.mjs unstage after failed add, rename path, case-sensitive host and control characters in the title. Each must fail when its branch is removed. Make prepare-run GIT_TIMEOUT_MS settable from the environment for tests (default 120000) so prepare-run-timeout finishes in seconds. Replace the SKILL.md byte ceiling and the Anti-stall digest with checks of the required sections and the sentences rules depend on, keeping the Anti-stall equality test. Move helpers-env scratch dirs out of the repo root. Document why --test-concurrency=2. Decide on the budget tests and on tests of test-only helpers, naming what still covers any deleted test. Use removeTree, add no dependencies, and update the test README rows. Record summed test time before and after.
Rigor: thorough (hot paths skills/10x-pipeline/scripts/prepare-run.mjs, skills/10x-pipeline/test/open-pr.test.mjs, skills/10x-pipeline/test/skill-loop.test.mjs)
Provider mode: split
Outcome: done - impl review APPROVED
Code under chore commits: 9 path(s) in 1 step commit(s); see "Code committed by the router"

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | score | claude | haiku | low | 0 | no | ok (1b81386) | 202488 |
| 2 | plan | openai | gpt-6.2-sol | high | 3 | no | ok (ae9916c) | 10229252 |
| 3 | plan-review | claude | sonnet | high | 3 | no | ok (17ceab5) | 2105890 |
| 4 | implement | openai | gpt-6.2-sol | high | 3 | no | ok (3f33b4f) | 7949363 |
| 5 | manual-verify | claude | sonnet | medium | 2 | no | ok (590379d) | 306387 |
| 6 | manual-verify | claude | sonnet | high | 3 | no | ok (f2a0758) | 307788 |
| 7 | impl-review | claude | sonnet | high | 3 | no | ok (41cdd72) | 2357840 |

Steps: 7 · Tokens: 23459008 (figures for 7 of 7 steps)

## Token coverage

Verified observed host usage: 2 · Unavailable: 0 · Legacy/unverified scope: 0 · Missing figures: 0 · Transcript: 5
Provider, model and tier groups describe the enclosing dispatch.

## Code committed by the router

These paths sat uncommitted when a step ended and went into the router's `chore` step commit, so release-please lists no changelog line for them.

- step 2 plan (ae9916c):
  - `skills/10x-pipeline/scripts/prepare-run.mjs`
  - `skills/10x-pipeline/test/README.md`
  - `skills/10x-pipeline/test/helpers-env.test.mjs`
  - `skills/10x-pipeline/test/helpers-timeout.test.mjs`
  - `skills/10x-pipeline/test/ladder.test.mjs`
  - `skills/10x-pipeline/test/no-recursive-delete.test.mjs`
  - `skills/10x-pipeline/test/open-pr.test.mjs`
  - `skills/10x-pipeline/test/prepare-run-timeout.test.mjs`
  - `skills/10x-pipeline/test/skill-loop.test.mjs`

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 3 plan-review: REVISE, 0 critical, 2 warnings measured; 0 critical, 0 warnings open
- step 7 impl-review: APPROVED, 0 critical, 0 warnings measured; 0 critical, 0 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 0

Not proved: 1

- 2.5 Confirm PR CI passes the complete suite and record the before and after timing evidence in the PR. — not proved: needs the PR's CI result and a timing post in the PR; both are external services (GitHub CI, PR comment), and this step may not push, call gh or post, and a local full-suite run does not prove PR CI

## Complexity score

Scores: cognitive 5, execution 6 (ambiguity 2, novelty 1, coupling 2, discovery 1, volume 3, verification 2)
Confidence: medium · Unknowns: 3
Source: score step 1

No tier shift.
