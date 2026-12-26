# Run report: open-pr-git-timeout

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Make open-pr.mjs use isolation.gitTimeoutMs for its final commit and push, as described in change.md. Run only the test files that cover the change.
Rigor: standard (hot paths shared/scripts/open-pr.mjs)
Provider mode: claude
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | plan | claude | sonnet | medium | 2 | yes | ok (124b2f2) | 588413 |
| 2 | plan-review | claude | sonnet | medium | 2 | no | ok (76e3f7a) | 683493 |
| 3 | implement | claude | sonnet | medium | 2 | no | ok (17a09b3) | 876636 |
| 4 | impl-review | claude | sonnet | high | 3 | no | ok (034c796) | 626486 |

Steps: 4 · Tokens: 2775028 (figures for 4 of 4 steps)

## Token coverage

Verified observed host usage: 0 · Unavailable: 0 · Legacy/unverified scope: 0 · Missing figures: 0 · Transcript: 4
Provider, model and tier groups describe the enclosing dispatch.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 2 plan-review: SOUND, 0 critical, 0 warnings measured; 0 critical, 0 warnings open
- step 4 impl-review: APPROVED, 0 critical, 0 warnings measured; 0 critical, 0 warnings open
