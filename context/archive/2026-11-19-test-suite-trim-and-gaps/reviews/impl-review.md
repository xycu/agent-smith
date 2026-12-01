<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Test suite trim and coverage plan

- **Plan**: context/changes/test-suite-trim-and-gaps/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-01
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 3 observations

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

- Diff `2ca52cbe..HEAD` outside `context/`: `prepare-run.mjs`, `docs/REFERENCE.md`, `test/README.md` and seven test files. Every plan table row has a matching change. No router routing code changed.
- Ran `GH_LIVE=0 node --test --test-concurrency=2` on `ladder`, `no-recursive-delete`, `open-pr`, `prepare-run-timeout`, `skill-loop`, `helpers-env`, `helpers-timeout`, `openspec-skill` and `tools/test/agents-md-size`: 234 pass, 0 fail. `git status` unchanged afterwards (only the router-owned `run.jsonl`).
- Applied a shared three-byte prose edit outside Anti-stall to copies of both `SKILL.md` files (`SKILL_PATH`, `OPENSPEC_SKILL_PATH`) and ran `skill-loop`, `archive-gate`, `nested-subagents`, `rules` and `openspec-skill`: 142 pass, 0 fail. This matches the plan's Testing Strategy and the done-when.
- Manual row 2.5 (PR CI on the full suite and timing in the PR) is unticked and belongs to the owner and orchestrator. Nothing in the diff claims it.
- I did not re-run the nine source mutations; `verification.md` records them and the test bodies assert the named branch outcomes.

## Findings

### F1 — Unscoped `GIT_TIMEOUT_MS` env read in production setup code

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/10x-pipeline/scripts/prepare-run.mjs:9-11
- **Detail**: The override reads a generic name, `GIT_TIMEOUT_MS`, from the ambient environment. A stray value in a user's shell (for example `1`) silently shortens every setup Git call, and the failure then reads as a Git timeout. The plan chose this input (change.md direction, plan Phase 2) and invalid values already fall back to 120000, so this is a design note, not a defect. No test covers the fallback for `0`, a negative or a non-numeric value.
- **Fix**: Optionally rename to a scoped name such as `AGENT_SMITH_GIT_TIMEOUT_MS`, or add one assertion that an invalid value keeps 120000. Both touch the plan's chosen contract and the REFERENCE.md sentence.
- **Decision**: PENDING — observation only and the name is the plan's reviewed contract; the owner decides whether a scoped name or a fallback test is worth a follow-up.

### F2 — `docs/REFERENCE.md` changed but is not in the plan's file table

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: docs/REFERENCE.md:183
- **Detail**: The Run isolation bullet now documents the per-call limit and the test override. The plan's Phase 2 table does not list this file. The change is benign and follows the AGENTS.md rule that behavior changes of setup reach the reference. `verification.md` records it.
- **Fix**: None needed. If the plan is amended later, add the file to the Phase 2 table.
- **Decision**: PENDING — no code fix; the owner may add a plan addendum, nothing else to apply.

### F3 — Rename test feeds a status-looking string as the source path

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: skills/10x-pipeline/test/open-pr.test.mjs:762-765
- **Detail**: The input `" R new dir/destination.txt", " M source.txt", " M later.txt"` makes the rename source field `" M source.txt"`, and the expected output keeps that literal string as a path. It proves the source field is consumed, but a reader may take it for a status record. A bare source such as `old/source.txt` would read closer to real `git status -z` output, in line with the existing sibling test.
- **Fix**: Use a bare path for the source field and expect it in the result.
- **Decision**: PENDING — cosmetic and below the apply threshold (only CRITICAL and WARNING are applied); the owner may take it with the next edit of that file.
