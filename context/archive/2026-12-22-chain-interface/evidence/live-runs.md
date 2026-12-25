# Live runs of both chains (rows 4.5 and 4.6)

Date: 2026-12-23. Code: `efb93778`, loaded with `claude -p --plugin-dir <this worktree>`. Claude Code 2.1.352, OpenSpec 2.0.0.

## CI (4.5)

All 9 checks of pull request 341 passed on `efb93778`, including the six test shards.

## Runs (4.6)

Each chain ran once in a scratch copy of the Live KPI fixture (`tools/live-kpi-fixture.mjs`) with `--rigor lean --provider-mode claude --archive false`. The expected values are the steps, models and efforts of the last two scheduled Live KPI runs on `main` (49392318347 at `629cd515`, 50795247083 at `e9db151c`), which agree with each other.

| Chain | Step | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| 10x | `plan` | sonnet/medium | sonnet/medium | ok |
| 10x | `plan-review` | sonnet/medium | sonnet/medium | ok |
| 10x | `implement` | sonnet/medium | sonnet/medium | ok |
| 10x | `impl-review` | sonnet/medium | sonnet/medium | ok |
| OpenSpec | `os-apply` | sonnet/high | sonnet/high | ok |
| OpenSpec | `os-verify` | sonnet/high | sonnet/high | ok |

- Both runs ended in `done`: "impl review APPROVED" and "OpenSpec verify PASS WITH WARNINGS". The warning says that the fixture has no `design.md`.
- The transcript of each step agent shows the same model and effort as the router log. `sonnet` resolved to Sonnet 5.5, because Sonnet 5.6 needs Claude Code 2.1.354 or later.
- The fixture tests and `fixtures/live-kpi/acceptance.mjs` pass in both run worktrees.
- The step guard refused two commands in the 10x run: a heredoc without a quoted delimiter and a `git checkout --` that discards work. Both refusals are intended.

## Limits

- Only the `claude` provider mode ran. The `codex` and `split` modes were not part of this check.
- The Claude Code sandbox on this machine keeps `.git/worktrees` read-only, so the first `prepare-run.mjs` call created the branch without a worktree. Each session attached the worktree outside the sandbox and ran the setup again, which finished with `case: reused`. Because of that, the source cleanup after `init` was not exercised.
