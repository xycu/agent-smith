<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Shared Core File Move (Stage 1, Part 1 of the Plugin Split)

- **Plan**: context/changes/split-orchestrate-plugins/plan.md
- **Mode**: Deep
- **Date**: 2026-12-22
- **Verdict**: REVISE
- **Findings**: 0 critical 2 warnings 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

The verdict and the counts are measured on the plan before the applied fixes.

## Grounding

Paths ✓ (scripts, hooks, tools, tests), symbols ✓ (`guardRevision`, `hookFilesHash`, `PATTERNS`, `SCAN_DIRS`, the cited import lines), brief and plan agree ✓, Progress and phases agree ✓. No Automated row depends on publication.

Two claims were tested on a copy of the tree in a scratch folder: a forwarder runs `claude-capture.mjs --versions` with exit 0, and `git diff -B -M --summary` pairs the three forwarded scripts as copies and the others as renames.

## Findings

### F1 — Guard tests and suite commands lose coverage without an error

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, change 5; Phase 2, change 2
- **Detail**: `archive-gate.test.mjs` ("the router scripts never mention AskUserQuestion") lists `skills/10x-pipeline/scripts`, which holds only `preplan.mjs` and the forwarders after the move, so it passes without reading the moved scripts. "router scripts never call gh" in `pr-comment.test.mjs` lists the folder next to its `SCRIPT` path, with the same risk. The plan names only `no-recursive-delete.test.mjs` and `plan-rows.test.mjs`. The suite commands at `CONTRIBUTING.md:42` and `openspec/config.yaml:24` list fixed test folders and would skip `shared/test/`.
- **Fix**: Make both guards scan `shared/scripts/` and both skill script folders, copy `shared/` into the scratch plugin copies, and add `shared/test/*.test.mjs` to the documented suite commands.
- **Decision**: APPLIED (Phase 1, "Shared tests and test tooling"; Phase 2, "Repository guides")

### F2 — "No new skipped test" has no way to be checked

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, Success Criteria (Progress 1.2)
- **Detail**: The criterion compares with the baseline commit but gives no method. A count needs a second full-suite run at the baseline, and the project allows one local full run per step.
- **Fix**: Judge the one run by its skip reasons; a skip caused by a missing file or folder fails the row.
- **Decision**: APPLIED (Phase 1, "Success Criteria")

### F3 — The plan does not tell the implementer which commit types to use

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details
- **Detail**: The implement step prompt allows `feat` and `fix` subjects. `open-pr.mjs` gives the pull request the highest type on the branch, so one `fix` review commit, made after row 2.3 is ticked, would make the squash subject open a release.
- **Fix**: State the allowed commit types, review fixes included.
- **Decision**: APPLIED ("Critical Implementation Details")

### F4 — Release PR 328 is described as open

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Migration Notes; plan brief, "Open Risks & Assumptions"
- **Detail**: The plan advises merging PR 328 first. It is already merged: `36d42f23` is the base of the run branch.
- **Fix**: Say that it is merged and that the move ships later.
- **Decision**: APPLIED ("Migration Notes"; plan-brief "Open Risks & Assumptions")

### F5 — The old-path criterion has no command

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, Success Criteria (Progress 2.2)
- **Detail**: The row is Automated but names no check. Old paths also appear as bare `scripts/…` text in `AGENTS.md` and `docs/REFERENCE.md`, and `preplan.mjs` stays at its old place, so a simple search for one prefix misses hits or reports valid ones.
- **Fix**: Give a `git grep` command and name the hits that may remain.
- **Decision**: APPLIED (Phase 2, "Success Criteria")
