<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Claude usage with queued commands before the step prompt

- **Plan**: context/changes/claude-usage-queued-command-prefix/plan.md
- **Mode**: Deep
- **Date**: 2026-12-22
- **Verdict**: SOUND
- **Findings**: 0 critical 0 warnings 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | PASS |
| Plan Completeness | PASS |

## Grounding

6/6 paths ✓ (both readers, claude-helpers.mjs, both test files, docs/REFERENCE.md), symbols and line ranges ✓, brief↔plan ✓, Progress↔Phase ✓. No Automated criterion depends on publication.

Riskiest claim, checked against the local Claude Code 2.1.354 subagent transcripts that start with `queued_command` (structural fields only, no content): all 7 put a linear chain of 1, 3 or 6 queued attachments before the prompt, with no branches and one null root; every prefix record carries `uuid`, `sessionId`, `agentId`, `version` and `timestamp`. An extra ordinary user after the prompt, which the new deferred rejection must keep refusing, is already covered by the meta-record test in claude-usage.test.mjs.

## Findings

### F1 — Branch boundary of the prefix is not decided

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Contract
- **Detail**: "No branches from the prefix into other history" does not say whether a side attachment, system or progress record hanging off a queued node counts, or whether the prompt belongs to the prefix. The transcript reader tolerates such records off the chain today. Reading the prompt as part of the prefix would break the existing branch-attachment test, whose branch hangs off the prompt.
- **Fix**: State that the prefix is the queued records alone, that only the next chain node may name a prefix node as parent, and that the prompt's children keep existing rules; add the side-attachment mutation.
- **Decision**: APPLIED — plan.md Phase 1, "Contract" and "Fixtures and tests".

### F2 — Testing Strategy omits callers of the changed code

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Testing Strategy
- **Detail**: late-usage.test.mjs and accounting-readers.test.mjs drive `collectClaudeUsage` over the bound telemetry fixtures, and claude-capture.test.mjs covers `claude-capture-data.mjs`. The listed Phase 2 command runs none of them.
- **Fix**: Add the three files to the Phase 2 command.
- **Decision**: APPLIED — plan.md "Testing Strategy".

### F3 — Home of the shared root decision is not named

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Intent
- **Detail**: "Factor the common root decision where both readers can call it" leaves the module to the implementer. Both readers already import `claude-capture-data.mjs`.
- **Fix**: Name `claude-capture-data.mjs`.
- **Decision**: APPLIED — plan.md Phase 1, "Intent".
