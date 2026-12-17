<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Linux Codex preflight refusals Implementation Plan

- **Plan**: context/changes/codex-preflight-linux-grants/plan.md
- **Mode**: Deep (inline code verification, no sub-agent)
- **Date**: 2026-11-30
- **Verdict**: REVISE
- **Findings**: 0 critical, 2 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | WARNING |
| Architectural Fitness | PASS |
| Blind Spots | PASS |
| Plan Completeness | WARNING |

## Grounding

Grounding: 7/7 paths ✓ (permission-probe.mjs, run-codex.mjs, runner-toolkit.mjs, codex-runner.test.mjs, helpers.mjs, REFERENCE.md, ADR-024), 6/6 symbols ✓ (`PERMISSION_PROBE`, `gitdirGrant`, `proveOpenspecCli`, `grantFixture`, `commonDir`, `gitEnv`), brief↔plan ✓. Progress↔Phase rows match (1.1-1.4, 2.1-2.4, 3.1-3.5 Automated, 3.6-3.7 Manual). No Automated row needs a pushed branch, PR or PR CI; the hosted rows are Manual. `proveOpenspecCli` has one caller (the probe template at `run-codex.mjs:310`), so the signature change has no other blast radius.

## Findings

### F1 — Criterion 1.3 cannot be checked mechanically

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Success Criteria 1.3 and change 1 (probe write list)
- **Detail**: Row 1.3 says `grep -n "const dirs"` "shows no standalone `common,` entry". The new line still contains `path.join(common, "objects")`, which includes the text `common,`, and `grep -n "const dirs"` prints only the first line if the list is split over several lines. The implementer cannot tell whether the row passes without reading the code.
- **Fix**: State in the Phase 1 contract that `dirs` stays on one line and that the row is read as "the line has no `gitDir, common,`", with a runnable `grep -c` that prints 0. The row title in Progress stays as written.
- **Decision**: APPLIED — Phase 1, change 1 "Probe write list" Contract (added the one-line rule and the `grep -c "gitDir, common,"` check); Progress row 1.3 untouched.

### F2 — Probe regression test builds its own linked-worktree fixture and skips hermetic git env

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 1 — change 2 "Regression test"
- **Detail**: The plan has the test create a main repo, `git worktree add` a linked worktree and write its own scratch layout using `gitInit`, `commitFiles` and `git`. Those helpers take a `project` object (`project.base`), not a path. `codex-runner.test.mjs` already has `grantFixture("policy-profile")` (line ~795, a linked run root of a sibling repo with `logs` present) and `commonDir(w)` (line ~812), used by the grant tests. A second fixture would be pattern proliferation. The probe also runs a real `git commit` proof, and the plan spawns it with the host environment, so a developer's global git config (signing, hooks) could fail the test.
- **Fix**: Reuse `grantFixture("policy-profile")` and `commonDir(w)`, and spawn the probe with `env: gitEnv(w.project)` from `helpers.mjs`.
- **Decision**: APPLIED — Phase 1, change 2 "Regression test" Contract (fixture reuse, `gitEnv`, scratch dir under `w.project.base`).

### F3 — Spawn-options test records one set of fd facts and asserts another

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 — change 3 "Spawn-options regression test"
- **Detail**: The contract has the fake `openspec` record `{ stdin: isCharacterDevice, stdout: isFile }` but asserts `isFIFO` and `isSocket` false for stdin. The asserted facts are not in the record.
- **Fix**: Record `{ stdinFifo: isFIFO, stdinSocket: isSocket, stdoutFile: isFile }` and assert on those names.
- **Decision**: APPLIED — Phase 2, change 3 "Spawn-options regression test" Contract (record fields and assertion wording).

### F4 — The optional `logs` write has no test

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — change 2 "Regression test"
- **Detail**: Phase 1 adds a conditional `<common>/logs` write, but the test only proves the root is not written and `objects` is. A regression that drops `logs`, or one that requires it when absent, would pass. The second assertion was also labelled "the old behavior would fail", which it does not show; it shows the granted dirs are still written.
- **Fix**: In the same test, make `logs` read-only (expect nonzero) and remove `logs` (expect exit 0); describe the `objects` case as proving the granted dirs are still written.
- **Decision**: APPLIED — Phase 1, change 2 "Regression test" Contract (`objects` and `logs` read-only cases, absent-`logs` case).
