<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Refresh CI Test Shard Durations

- **Plan**: context/changes/test-shard-durations-refresh/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1
- **Date**: 2026-12-01
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- Phase commit `6450477c` changes exactly the planned files: `tools/test-shards.mjs` (exports `discoverTests`, source comment updated), `tools/test/test-shards.test.mjs` (uses shared discovery, keeps the synthetic `new.test.mjs` fallback case, inventory checks moved out), `tools/test/test-durations.test.mjs` (pure `durationProblems` with synthetic missing, stale, out-of-suite `README.md` and invalid-value inputs, plus the real-table check), `tools/test-durations.json` and the `tools/test` section of `skills/10x-pipeline/test/README.md`. No CI, runner CLI or dependency changes.
- `tools/test-durations.json`: 93 keys, sorted, minimum 0.1, `prepare-run-timeout.test.mjs` now 33.3 (was 120.5).
- Covering tests: `node --test --test-concurrency=2 tools/test/test-durations.test.mjs tools/test/test-shards.test.mjs tools/test/ci-runner.test.mjs` passed 20 of 20 before any edit.
- The README timing command, run from the repository root, printed `0.1` for `tools/test/agents-md-size.test.mjs`, matching the table.
- `isEntryPoint` is imported by `tools/test-shards.mjs` and four Live KPI tools, as the README states.
- Shard comparison in `change.md`: busiest shard 632.3 to 434.6 seconds, spread 363.3 to 0.1.
- No other doc cites the old CI run 43973074457 or the old timing method.
- Manual row 1.5 (six green PR CI shards) is pending orchestrator publication, as expected.

## Findings

### F1 — README implies an unmeasured new file is acceptable

- **Severity**: OBSERVATION
- **Impact**: LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: skills/10x-pipeline/test/README.md:128
- **Detail**: The index said "New files receive a five-second estimate until measured." That is true for scheduling, but the new guard `test-durations.test.mjs` now fails the suite for any file without a key, so a contributor reading the first paragraph could expect a missing key to pass.
- **Fix**: State that the runner schedules a new file with a five-second estimate but `test-durations.test.mjs` fails until the file has a measured key.
- **Decision**: APPLIED in the review-fix commit "fix(test-shard-durations-refresh): say the duration guard fails on an unmeasured file" on this run branch.
