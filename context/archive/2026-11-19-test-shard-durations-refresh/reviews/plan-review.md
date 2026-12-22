<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Refresh CI Test Shard Durations Implementation Plan

- **Plan**: context/changes/test-shard-durations-refresh/plan.md
- **Mode**: Deep (inline checks, no sub-agent)
- **Date**: 2026-12-01
- **Verdict**: REVISE
- **Findings**: 0 critical, 2 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Grounding: 92 suite files, 76 table keys, 16 missing, 0 stale (matches the plan); `tools/test-shards.mjs`, `tools/test/test-shards.test.mjs`, `tools/test-durations.json`, `.github/workflows/ci.yml`, `skills/10x-pipeline/test/README.md` and `pr-common.mjs` `isEntryPoint` all present; Node 24.19.0 local; Progress rows 1.1-1.5 match the Success Criteria bullets; no Automated row depends on a pushed branch, PR or PR CI (row 1.5 is Manual and post-publication); brief and plan agree.

## Findings

### F1 — Guard messages are proven only by editing the real table

- **Severity**: WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 1, change 2 and Testing Strategy
- **Detail**: Row 1.2 needs the guard to fail on a missing key and a stale key with exact add and remove actions. The contract compares discovery to the real `tools/test-durations.json`, and the Testing Strategy proves the diagnostics by temporarily editing the real table and restoring it. No committed test covers the messages, so a later change to them passes CI unseen, and a temporary table edit risks leaving the file changed.
- **Fix**: Put the comparison in a pure function of the file list and the table, and test it in the guard file with synthetic inputs (missing key, stale key, existing file outside the globs) that assert the exact messages; keep one test on the real table.
- **Decision**: APPLIED — change 2 contract, Testing Strategy and the plan-brief Guard decision row.

### F2 — Rounding rule can produce a zero duration

- **Severity**: WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, change 3
- **Detail**: The contract says "convert milliseconds to positive seconds" without a precision or floor. The current table uses one decimal with 0.1 as its minimum (11 entries are at or below 0.2). A file that runs in under 50 ms would round to 0, fail the guard's positive check and break the plan's own pass.
- **Fix**: Round to one decimal with a 0.1 floor, as the existing table does.
- **Decision**: APPLIED — change 3 contract.

### F3 — No reproducible per-file measurement command for contributors

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 1, change 4
- **Detail**: The guard now forces every new test file to carry an entry, and the change brief requires that adding a file is not painful. The plan only says the README will "describe how to measure a file". The pass uses a custom `run()` script that the plan does not commit, so the documented method is undefined.
- **Fix**: Document one self-contained, copy-pasteable command using the same method as the pass, and check it reproduces a value from the pass; keep the full-pass script out of the repository.
- **Decision**: APPLIED — change 4 contract.

### F4 — Timing pass has no ordering or retry rule

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, Critical Implementation Details
- **Detail**: The pass times the two shard tests and the new guard, so it must run after their final edits. The plan restores the original table on failure, which implies a retry, but a step may run the full suite locally only once.
- **Fix**: State that all suite-file edits land before the pass, that the pass is the step's single full local run, and that a failure is diagnosed per file and reported rather than followed by a second full pass.
- **Decision**: APPLIED — Critical Implementation Details.

### F5 — Row 1.4 is binary but the plan allows investigation

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Success Criteria 1.4 and Performance Considerations
- **Detail**: Row 1.4 requires the busiest shard to hold steady or decrease. Greedy assignment is not optimal, so the refreshed split can exceed the old one by chance. The plan says only "investigate" with no outcome if the number stays higher.
- **Fix**: If the busiest estimate stays higher after investigation, leave row 1.4 unticked and report both numbers.
- **Decision**: APPLIED — Performance Considerations.
