<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Plugin Identity (Stage 2, Part 1 of the Plugin Split)

- **Plan**: context/changes/plugin-identity/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-24
- **Verdict**: APPROVED
- **Findings**: 0 critical 1 warnings 3 observations

The verdicts and counts describe the code before the fixes below were applied.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Findings

### F1 — The new halt on a bad manifest is undocumented and untested

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: docs/REFERENCE.md:619, skills/10x-pipeline/test/provenance.test.mjs:152
- **Detail**: `init` on a Claude host now stops with `Router error: Cannot read .claude-plugin/plugin.json` when the manifest is missing or unreadable. Before, it ran and recorded `plugin: null`. REFERENCE.md still described only the old behavior, and did not say that the guard then blocks every Bash call. The provenance test moved to a Codex host to keep passing, so no test covered the new halt. The lesson "Grep every doc for the old behavior when a script's output changes" applies.
- **Fix**: State the behavior in both places of REFERENCE.md and assert the halt, with nothing written, in the provenance test.
- **Decision**: APPLIED — commit b4d5223c

### F2 — The passive capture hook crashes on a bad manifest

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: shared/scripts/claude-capture-hook.mjs:31
- **Detail**: The hook swallows every error by design. The manifest read sat outside its `try`, so a bad manifest gave exit code 1 and a stack trace, in sessions without capture too. The guard and the lifecycle hook already report that fault.
- **Fix**: Catch the error where the hook reads its capture folder, and test for silent exit 0.
- **Decision**: APPLIED — commit b4d5223c

### F3 — A router fix for OpenSpec is not recorded

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: shared/scripts/route.mjs:77
- **Detail**: `next --chain openspec` without `meta.json` now stores the chain. On the base commit the stored file had no chain, and a later `next` without `--chain` halted with "No change folder. Run /10x-new demo first." The fix is correct and shared case 93 asserts it. The plan asks for a separate issue unless a case needs the fix, and only the body of a `test` commit mentioned it.
- **Fix**: Keep the fix and record it in coverage.md beside the case that found it.
- **Decision**: APPLIED — commit b4d5223c

### F4 — The owner has not confirmed row 3.6

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/plugin-identity/evidence/judgment-3.6-coverage.md
- **Detail**: Row 3.6 says that the owner reads coverage.md and agrees. It is ticked on the judgment of the unattended step, which its evidence file states openly. This review also found the 24 cases marked 10x only consistent with the plan's rule, but that is not the owner's agreement.
- **Fix**: The owner reads the 24 rows marked "10x only" in coverage.md before the merge.
- **Decision**: APPLIED — the owner agreed with the 24 cases marked 10x only on 2026-12-24; recorded in evidence/judgment-3.6-coverage.md

## Success criteria checked

Commands ran on the state before the fixes unless noted.

| Row | Check | Result |
| --- | --- | --- |
| 1.1, 2.1, 3.1 | The covering test files, not the full suite (CI runs it) | 583 and 438 tests, 0 failures |
| 1.2 | Added each fixed name to a script in a scratch copy | The boundary test failed each time |
| 1.3 | Guard and lifecycle hook with a missing, unreadable and invalid manifest | Exit code 2 |
| 1.4 | `init`, `next` after a success, `next` after a failure and `status`, per chain, against `main` at cfdf99f7 | Equal after normalizing times, tokens and paths |
| 2.2, 2.4 | `plugin-separation.test.mjs`, `plugin-identity.test.mjs` | Pass |
| 2.3 | Same prefix for both copies in a scratch copy | 4 of 6 separation tests failed, as intended |
| 2.5 | Read the evidence file | A real step completed beside the installed release 1.19.3. The roles are swapped against the plan's steps, which the file states |
| 3.2 | Compared the titles of all 143 `test()` calls with `main` | None missing, none duplicated |
| 3.3 | All files in `shared/test/` but `codex-rules.test.mjs`, in a copy with one skill | 10x alone: 691 tests, OpenSpec alone: 679 tests, 0 failures |
| 3.4 | `one-chain.test.mjs` | Pass |
| 3.5 | `node tools/version-check.mjs`, diff of the version files | OK (1.19.3), no change |
| After the fixes | The eight test files that cover the changed files | 89 tests, 0 failures |
