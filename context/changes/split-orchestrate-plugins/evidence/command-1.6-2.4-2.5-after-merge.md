Rows 1.6, 2.4 and 2.5: a `--plugin-dir` session runs a step of each chain without a hook error, CI is green on the pull request, and a Live KPI run after the merge is green.

Recorded 2026-12-25. This change merged as `a5d2ba95` (pull request 335) on 2026-12-23.

## 1.6 One step of each chain with `--plugin-dir`

The proof comes from the live runs of the next change, `chain-interface` (its `evidence/live-runs.md`, 2026-12-23, Claude Code 2.1.352). They ran `claude -p --plugin-dir` on `efb93778`, which contains `a5d2ba95`. No session ran on `a5d2ba95` itself.

The session transcripts, main session and step agents, were searched for hook records:

| Chain | Steps by `agent-smith:step` | Recorded hook runs with an exit code | Exit code other than 0 |
| --- | --- | --- | --- |
| 10x | 4 (`plan`, `plan-review`, `implement`, `impl-review`) | all | none |
| OpenSpec | 2 (`os-apply`, `os-verify`) | all | none |

- The step guard is set to `onFailure: block`, so a guard that cannot start would stop every Bash call. The steps of both chains ran Bash and finished.
- The 10x run holds two lines that start with `PreToolUse:Bash hook error:`. Claude Code puts this label on a refusal. Both are intended refusals by the step guard (a heredoc without a quoted delimiter, and a `git checkout --` that discards work), so the guard started and read its input. The OpenSpec run holds none.

## 2.4 CI on the pull request

All 9 checks of https://github.com/xycu/agent-smith/pull/335 passed, including `Tests and version check` (1/6) to (6/6).

## 2.5 Live KPI after the merge

https://github.com/xycu/agent-smith/actions/runs/51466142594 passed on `cfdf99f7`, which contains `a5d2ba95`: `10x / claude`, `openspec / claude` and `history` are green. It was started by hand (`workflow_dispatch`) on 2026-12-24 in place of the scheduled run of 2026-12-28. Row 4.7 of `chain-interface` accepts the same run.
