# Refresh CI Test Shard Durations — Plan Brief

> [Full implementation plan](plan.md)

## What & Why

The six CI shards use per-file duration estimates to start the longest test files first and distribute work. Refresh every estimate after #317 and give contributors a local check that tells them which entries to update as tests change.

## Starting Point

The current suite globs match 92 files. The table has 76 entries, all valid suite paths, and falls back to five seconds for each of the 16 missing files. The estimates also predate the trim, which shortened the Git timeout fixture from roughly 120 seconds to roughly two seconds of measured test time. [Trim verification](../../archive/2026-11-19-test-suite-trim-and-gaps/verification.md)

## Desired End State

Each discovered test file has a fresh positive duration in seconds. The new guard is part of the suite and is timed too, bringing the table to 93 entries at this baseline. A contributor who adds, renames, or removes a file can see the exact key to add or remove.

## Key Decisions Made

| Decision | Choice | Why |
| --- | --- | --- |
| Timing coverage | Measure the entire post-trim suite, including the guard | All six shards use weights from the same workload. |
| Guard | Add `tools/test/test-durations.test.mjs`, share the runner's file discovery and test a pure comparison with synthetic inputs | The test catches missing and stale keys using the inventory CI actually runs, and its messages stay covered. |
| Timing source | Use local Node 24 file summaries with coverage and two concurrent files | The runner emits one elapsed duration per file under the same coverage and concurrency settings as CI. |
| CLI entry point | Keep `isEntryPoint` from `pr-common.mjs` and document it in the tools index | The shard runner already shares the helper with four Live KPI tools. |

## Scope

- Refresh `tools/test-durations.json`, add the drift guard, share discovery, and update the `tools/test` index.
- Retain six shards, the current CI jobs, and the greedy split and fallback. Use Node built-ins and `chore` or `test` commits.

## Architecture / Approach

The shard runner supplies the file inventory. The guard checks that the table keys match it exactly and that every duration is finite and positive. The measurement pass produces a full replacement table. Ship the guard and table together.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Refresh all weights and guard the suite inventory | Fresh timings, a local drift check with actionable messages, and an updated tools index | The guard is itself a suite file and needs a provisional entry during measurement. |

**Prerequisites** The post-#317 checkout, Node 24, and the pinned OpenSpec 2.0.0 CLI used by the contract tests.

**Estimated effort** One implementation phase plus the full timing pass.

## Open Risks & Assumptions

- Local coverage timings estimate relative file costs. Score both the old and refreshed assignments with the same fresh measurements and record the busiest shard and the spread across all six.
- Use the existing `tools/test` section as the tools index. It already describes the shard command and lists the repository tool tests.

## Success Criteria (Summary)

- The local timing pass yields a fresh positive measurement for every discovered file. A comparison using the same measurements for both assignments shows the spread and an equal or lower busiest-shard load.
- The covering tests pass, and a controlled missing and stale entry makes the guard report both exact repair actions.
- After orchestrator publication, confirm that all six PR CI test shards pass the full suite.

## References

- [Change brief](change.md) · [Shard runner](../../../tools/test-shards.mjs) · [Tools test index](../../../skills/10x-pipeline/test/README.md#toolstest)
