# Refresh CI Test Shard Durations Implementation Plan

## Overview

Measure every file in the suite after the trim in #317. Replace the shard weights in one update and add a local test that explains how to fix missing or stale duration entries.

## Current State Analysis

The current checkout has 92 files across the three suite globs, 76 duration entries, 16 missing entries, and zero stale entries. These counts supersede the November 19 snapshot in the change brief. The missing files are:

- `skills/10x-pipeline/test/` — `accounting-readers`, `claude-capture`, `claude-runner`, `claude-usage`, `codex-rules`, `codex-usage`, `init-permissions`, `init-usage`, `plan-rows`, and `usage-evidence` (all `.test.mjs`).
- `tools/test/` — `live-kpi-diagnostics`, `live-kpi-fixture`, `live-kpi-history`, `live-kpi-workflow`, `live-kpi`, and `test-shards` (all `.test.mjs`).

The duration table still uses estimates from CI run 43973074457, before #317. In particular, its 120.5-second weight for `prepare-run-timeout.test.mjs` predates the trim's one-second Git deadline fixture. The 16 missing files each receive a five-second scheduling estimate. The existing shard test checks whether table entries point to existing files and have positive values. The dedicated guard will also catch absent keys and entries for existing files outside the suite. [Change brief](change.md) · [Trim verification](../../archive/2026-11-19-test-suite-trim-and-gaps/verification.md) · [Shard tests](../../../tools/test/test-shards.test.mjs#L12)

## Desired End State

The table contains a fresh, positive duration in seconds for each discovered suite file, including the new guard, for 93 entries on this baseline. Running the guard identifies every missing or stale key and tells the contributor what to add or remove. The six shard assignments use measured weights for the current workload.

### Key Discoveries

- The shard runner owns the three globs and the repository root. CI calls it once per shard with coverage, and the runner uses two concurrent files. [Discovery and runner](../../../tools/test-shards.mjs#L9) · [CI workflow](../../../.github/workflows/ci.yml#L32)
- The runner and four Live KPI tools share `isEntryPoint` from the plugin's `pr-common.mjs`, which runs their CLI bodies only on direct invocation. [Shared helper](../../../skills/10x-pipeline/scripts/pr-common.mjs#L89) · [Shard caller](../../../tools/test-shards.mjs#L7) · [KPI caller](../../../tools/live-kpi-run.mjs#L6)
- The `tools/test` section of the test README is the existing index for the runner, its duration data, and its tests. [Tools test index](../../../skills/10x-pipeline/test/README.md#toolstest)

## Scope Boundaries

Keep the six-shard matrix and current CI job layout, greedy scheduling and five-second fallback, runner CLI, shared `isEntryPoint` import, and dependency-free Node 24 tooling. Use Conventional Commit subjects of type `chore` or `test`.

## Implementation Approach

Use one phase so the new guard and complete table land together. Share the runner's file discovery with both shard tests. A dedicated guard provides local feedback on key drift, and the existing index gives contributors the update instructions.

## Phase 1: Refresh all weights and guard the suite inventory

### Overview

Add the inventory check and refresh the full table from one post-trim timing pass. Compare both shard assignments using the fresh weights.

### Changes Required

#### 1. Share suite discovery

**Files** `tools/test-shards.mjs`, `tools/test/test-shards.test.mjs`

**Intent** Give the runner and both tests the same definition of a suite file.

**Contract** Expose the runner's existing root-relative glob discovery for test reuse. Keep the synthetic new-file case to cover fallback scheduling. Move duration inventory and value checks to the guard. Update the source comment that cites the old CI timing run.

#### 2. Guard both directions of drift

**File** `tools/test/test-durations.test.mjs`

**Intent** Catch a missing entry when a file is added and a stale entry when a file is removed or renamed.

**Contract** Compare discovery and JSON keys in both directions. Report all mismatches in sorted order. For each missing file, name `tools/test-durations.json` and show the exact quoted repository-relative key with instructions to set its value to measured seconds. For each stale key, name the exact entry to remove. A key for a path outside the suite globs is stale even when that path exists. Retain the finite, positive value check. Put the comparison in a pure function of the discovered file list and the table, and test it in the same file with synthetic inputs: one missing key, one stale key, and one key for an existing file outside the suite globs, asserting the exact add and remove messages. A second test applies the function to the real discovery and table.

#### 3. Replace the duration table from measurements

**File** `tools/test-durations.json`

**Intent** Weight all files against the same post-trim workload, including every previously timed file.

**Contract** Capture one successful file-scoped `test:summary` event from Node 24's `node:test` runner per discovered test file. Use process isolation, coverage, two concurrent files, `GH_LIVE=0`, and the repository's OpenSpec 2.0.0 CLI contract setup. Ignore the aggregate summary for timings and use it to check the run result. Normalize each summary path to its repository-relative suite key and convert milliseconds to seconds rounded to one decimal with a 0.1 floor, as in the existing table, so no fast file records 0. Require an exact key match with one fresh sample per file before writing the sorted table. Record the revision, Node version, platform, timing method, and any expected environment skips with the verification evidence.

#### 4. Update the tools index

**File** `skills/10x-pipeline/test/README.md`, section `tools/test`

**Intent** Explain how contributors maintain the table and why the shard tool imports the shipped helper.

**Contract** Add a row for `test-durations.test.mjs`, update the existing shard-test row and timing provenance, and describe how to measure a file and add or remove a key. Give one self-contained, copy-pasteable command that prints a single file's elapsed seconds by the same method as the pass (the `run()` API, coverage on, file-scoped summary), and check that it reproduces a value from the pass for one file. The full-pass measurement script stays out of the repository. Note that the shard runner retains the `isEntryPoint` import from `pr-common.mjs` and shares it with the Live KPI tools.

### Critical Implementation Details

The new guard discovers itself. Preserve the original table for comparison and recovery, then seed local missing keys with the existing fallback before the measurement so the guard can pass. Replace the temporary values only after the timing pass validates the complete set. Restore the original bytes if the pass fails, and keep provisional values out of the committed table. Land every edit to a suite file, including the two shard tests and the guard, before the pass, so each file is timed in its final form. The pass is the step's one full local suite run: after a failure, diagnose the failing files one at a time and report the diagnosis instead of starting a second full pass unless the run goal asks for it.

### Success Criteria

#### Automated Verification

- The post-trim timing pass succeeds and produces one fresh positive duration for every discovered file, including the guard, with no missing or stale keys.
- The duration guard passes on the refreshed table and fails on a controlled fixture change with both a missing key and a stale key, naming the exact add and remove actions.
- The covering tests pass via `node --test --test-concurrency=2 tools/test/test-durations.test.mjs tools/test/test-shards.test.mjs tools/test/ci-runner.test.mjs`.
- Both six-shard assignments are scored against the same new timings. The comparison records the spread across all six and shows that the busiest shard's estimated load holds steady or decreases.

#### Manual Verification

- After orchestrator publication, confirm that all six PR CI test shards pass the full suite.

## Testing Strategy

Run one full-suite timing pass during implementation. A two-file probe on Node 24.19.0 confirmed that `run({ files, concurrency: 2, coverage: true })` with `--experimental-test-coverage` reports a file path and `duration_ms` per file, followed by a summary without a file path. Use the same discovery for measurement and validation. Test the guard against the real table, and rely on its committed synthetic-input test to prove both diagnostics, with no edit to the real table.

Local implementation checks complete before publication. The full PR CI result is a post-publication manual check.

## Performance Considerations

For comparison, feed the same discovered file list to `splitTests` with the old and refreshed tables. Sum the fresh measurements for each assignment, including the new guard in both, so the old table's optimistic 5-second defaults and obsolete fixtures cannot distort the baseline. Record the six totals and their spread, and investigate a higher busiest-shard estimate before accepting the refresh. Greedy assignment is not optimal, so the refreshed split can exceed the old one by chance; if it stays higher after investigation, leave row 1.4 unticked and report both numbers. Local measurements estimate workload and actual CI job times can vary with platform and runner contention.

## Migration Notes

The JSON remains a map from repository-relative test paths to positive seconds. Ship the guard and refreshed table in the same commit or revert them together. The scheduling fallback continues to cover a file as soon as it is discovered, while the guard makes the missing measurement visible.

## References

- [Original change brief](change.md)
- [Post-trim verification](../../archive/2026-11-19-test-suite-trim-and-gaps/verification.md) and [sequencing ledger](../WAVES.md#L142)
- [Current duration data](../../../tools/test-durations.json) and [tools test index](../../../skills/10x-pipeline/test/README.md#toolstest)

## Progress

> Rows become checked when verified. Append the closing commit SHA when the phase lands.

### Phase 1: Refresh all weights and guard the suite inventory

#### Automated

- [x] 1.1 The post-trim timing pass succeeds and produces one fresh positive duration for every discovered file, including the guard, with no missing or stale keys. — 6450477c
- [x] 1.2 The duration guard passes on the refreshed table and fails on a controlled fixture change with both a missing key and a stale key, naming the exact add and remove actions. — 6450477c
- [x] 1.3 The covering tests pass via `node --test --test-concurrency=2 tools/test/test-durations.test.mjs tools/test/test-shards.test.mjs tools/test/ci-runner.test.mjs`. — 6450477c
- [x] 1.4 Both six-shard assignments are scored against the same new timings. The comparison records the spread across all six and shows that the busiest shard's estimated load holds steady or decreases. — 6450477c

#### Manual

- [x] 1.5 After orchestrator publication, confirm that all six PR CI test shards pass the full suite. — a02afd2e
