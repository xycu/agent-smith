---
change_id: test-shard-durations-refresh
title: Refresh the test shard durations and stop them going stale
status: archived
created: 2026-11-19
updated: 2026-12-22
archived_at: 2026-12-22T20:26:50Z
---

## Notes

**Origin.** Review of the past week's changes on 2026-11-19. Low-severity upkeep of the six-shard CI split (`tools/test-shards.mjs`, `tools/test-durations.json`, `.github/workflows/ci.yml`).

**State.** The suite has 81 test files; `tools/test-durations.json` has 76 entries. These five files have no entry and get the 5-second fallback in the greedy split:

- `skills/10x-pipeline/test/accounting-readers.test.mjs`
- `skills/10x-pipeline/test/claude-usage.test.mjs`
- `skills/10x-pipeline/test/codex-usage.test.mjs`
- `skills/10x-pipeline/test/usage-evidence.test.mjs`
- `tools/test/test-shards.test.mjs`

Four of them arrived with PR #215. Nothing fails today; the shards are only less balanced than they could be, and nothing tells a contributor that a new test file needs an entry. There are no stale entries.

**Second point.** `tools/test-shards.mjs:7` imports `isEntryPoint` from `../skills/10x-pipeline/scripts/pr-common.mjs`. A repository tool now depends on a module of the shipped skill. It works, and it is the only such import in `tools/`. The plan decides whether to keep it (and say so in the tools index) or to give `tools/` its own small helper; do not move the helper out of the skill, because the standalone scripts use it.

**The change.**
- Add measured durations for the five files.
- Make the drift visible: a test in `tools/test/` that fails when a test file has no entry or an entry names a file that no longer exists, or a documented command that regenerates the file. A failing test is the stronger guard; the plan confirms it does not make adding a test file painful (the message must say exactly what to add).

**Constraints.**
- No npm dependencies; `node:` built-ins only.
- The shard count and the CI job layout stay as they are.
- A new test gets its row in `skills/10x-pipeline/test/README.md` (the test index), not in `AGENTS.md`.
- These commits are `chore` or `test`, so the change opens no release PR on its own.

**Done when.**
- Every test file matched by the suite glob has an entry in `tools/test-durations.json`, and no entry is stale.
- Adding a test file without an entry is caught locally by the suite, or the regeneration command is documented where a contributor looks first.
- The full suite passes: `node --test --test-concurrency=2 skills/10x-pipeline/test/*.test.mjs skills/openspec-pipeline/test/*.test.mjs tools/test/*.test.mjs`.

## Timing verification, 2026-12-01

Measured the phase's final test files on base revision `050df9f2` with Node v24.19.0 on Darwin arm64 and the installed OpenSpec 2.0.0 CLI selected through `OPENSPEC_BIN`. The timing pass ran all 93 discovered paths once with process isolation, coverage, two concurrent files and `GH_LIVE=0`. Each path produced exactly one successful file-scoped `test:summary`. We rounded its elapsed milliseconds to the nearest tenth of a second with a 0.1-second floor. The aggregate reported 2,447 passes, zero failures and three expected skips across 2,450 tests. Two live GitHub checks require `GH_LIVE=1`, and the Claude import check requires a root `CLAUDE.md`.

Both assignments below include the new guard and use the same measured seconds to score each shard. Spread is the busiest shard minus the lightest.

| Assignment | Shard 1 | Shard 2 | Shard 3 | Shard 4 | Shard 5 | Shard 6 | Spread |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous weights | 269.0 | 544.2 | 344.6 | 357.0 | 460.3 | 632.3 | 363.3 |
| Refreshed weights | 434.6 | 434.6 | 434.6 | 434.6 | 434.5 | 434.5 | 0.1 |

The README command reproduced the 0.1-second entry for `tools/test/agents-md-size.test.mjs`. All 20 covering tests passed. A temporary discovery change made the real guard fail with both the exact missing-key addition and stale-key removal. The guard passed again after restoration.
