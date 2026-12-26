# Run report: report-failed-final-commit

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: When open-pr.mjs returns commitError, both SKILL.md files tell the user that the final commit failed, why, and that the files remain only in the run worktree. Add a test for both files and update docs/REFERENCE.md. Details: GitHub issue 353 in xycu/10x-orchestrate. Run only the test files that cover the change.
Rigor: standard (goal plain)
Provider mode: claude
Outcome: done - OpenSpec verify PASS

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | os-propose | claude | opus | high | 5 | no | ok (6db32d0) | 2132066 |
| 2 | os-apply | claude | sonnet | high | 3 | no | ok (5ba81cc) | 1593342 |
| 3 | os-verify | claude | sonnet | high | 3 | no | ok (3bd464c) | 772872 |

Steps: 3 · Tokens: 4498280 (figures for 3 of 3 steps)

## Token coverage

Verified observed host usage: 0 · Unavailable: 0 · Legacy/unverified scope: 0 · Missing figures: 0 · Transcript: 3
Provider, model and tier groups describe the enclosing dispatch.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 3 os-verify: PASS, 0 critical, 0 warnings measured
