<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Native usage for a delivered SubagentHandback ending

- **Plan**: context/changes/native-handback-ending/plan.md
- **Mode**: Deep
- **Date**: 2026-12-26
- **Verdict**: REVISE
- **Findings**: 0 critical 3 warnings 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

The verdict and counts describe the plan before the fixes below.

## Grounding

8/8 paths ✓, 5/5 symbols ✓ (`collectClaudeUsage`, `finalRequest`, `claudeUsageFixture`, `boundClaudeFixture`, the null stop hash test), brief↔plan ✓, Progress↔Phase ✓. No Automated row depends on publication. The claims were checked inline against the code; no sub-agent ran.

## Findings

### F1 — The planned reference sentence overstates the fail-closed rule

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, change 3; plan-brief "Desired End State"
- **Detail**: The plan told the reference to say that an undelivered, failed or unmatched hand-back is `incomplete-capture`. That is false for the background-launched root: `shared/scripts/claude-usage.mjs:388` reads its null stop hash as empty text whatever its tool-only final record holds, and the plan keeps that rule.
- **Fix**: Scope the sentence to agents other than the background-launched root, with no stop text.
- **Decision**: APPLIED — `plan.md` Phase 1, change 3 (Contract); `plan-brief.md` "Desired End State"

### F2 — ADR-018 keeps the old null stop hash rule

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, change 3
- **Detail**: ADR-018 Amendment 7 says a null stop text hash is accepted for the launched root only. This change makes that statement stale, and the plan did not list the ADR. `lessons.md` requires every doc with the old behaviour to be found.
- **Fix**: Append Amendment 11 to ADR-018 in change 3 and check it with criterion 1.5.
- **Decision**: APPLIED — `plan.md` "Desired End State", Phase 1 change 3, Success Criteria (reference bullet); `plan-brief.md` "Scope"

### F3 — Criterion 1.3 runs one of four collector caller tests

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, Success Criteria
- **Detail**: The criterion says "the other collector caller tests" but names only `claude-capture.test.mjs`. `accounting-readers.test.mjs`, `late-usage.test.mjs` and `compare.test.mjs` also import `collectClaudeUsage`.
- **Fix**: Add the three files to the command.
- **Decision**: APPLIED — `plan.md` Phase 1, Success Criteria (caller tests bullet)

### F4 — The edited paragraph claims a terminal response is required

- **Severity**: 🔭 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, change 3
- **Detail**: `docs/REFERENCE.md:505` says "and the terminal response is required". The collector requires no response event for a request with a transcript entry, and the test "tool-only requests still require complete membership and settle the final request by sequence" verifies without it. The clause would sit next to the new hand-back rule and contradict it.
- **Fix**: Delete the clause while editing the paragraph.
- **Decision**: APPLIED — `plan.md` Phase 1, change 3 (Contract)

### F5 — Gaps in the planned collector tests

- **Severity**: 🔭 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, change 2
- **Detail**: The plan allows a preamble and an earlier tool call in the final request but tests neither, so a whole-request rule would pass. Removing the `assistant_response` event also leaves an `event.sequence` gap, which reads as `incomplete-capture` and can make a refused case pass for the wrong reason.
- **Fix**: Add the accepted preamble and earlier-call case, require gap-free sequences and one change per refused case.
- **Decision**: APPLIED — `plan.md` Phase 1, change 2 (Contract)
