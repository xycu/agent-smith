<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Two Plugins From One Repository (Stage 2, Part 2 of the Plugin Split)

- **Plan**: context/changes/two-plugins/plan.md
- **Mode**: Deep
- **Date**: 2026-12-24
- **Verdict**: REVISE
- **Findings**: 2 critical 1 warnings 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | FAIL |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths checked for the files the plan names (`tools/`, workflows, manifests, hooks, `AGENTS.md`): present, new files absent. Symbols and claims checked: `release_created` wiring point in `release.yml`, `--plugin-dir` and the pipeline prompt in `tools/live-kpi-run.mjs`, the `AGENTS.md` size limit (12105 of 12288 bytes), the OpenSpec fixtures for the seven chain-only test files. Progress matches the phase criteria. Brief matches the plan. F1 was confirmed by trial copies with the planned name replacement, built in the session scratchpad.

## Findings

### F1 — Tests in the built copies expect the old plugin name

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 1, change 3; Phase 2, change 1
- **Detail**: Phase 1 renames the plugin in shipped `.md` and `.json` files and leaves test files alone. Shipped tests expect the old literals from those files: `shared/test/step-safety-cases.mjs:15`, `nested-subagents.test.mjs:45`, `agents.test.mjs:28`, `claude-runner.test.mjs:81`, `prompt-handoff.test.mjs:95`, `skill-loop.test.mjs:26`, `openspec-skill.test.mjs:74`. The trial counts in `research.md` section 4 were measured with unchanged names, so Phase 2 does not cover this. In trial copies with the replacement, 23 of 58 tests failed in five 10x files (some for missing repository files) and 8 of 30 in two OpenSpec files, with `missing safety invariant agent-smith:step` and `agent-smith:score` against `10x-orchestrate:score`. Criteria 2.2 and 2.3 cannot pass as planned.
- **Fix**: Make Phase 2 build expected names from `pluginName` in shipped tests and list the extra files.
- **Decision**: APPLIED — Phase 2, "Checks of repository files": files added to **File**, rule added to **Contract**.

### F2 — Automated row 2.5 needs the CI of the pull request

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 Success Criteria; Progress 2.5
- **Detail**: "The new CI job is green on the pull request and each of its entries stays below 15 minutes" is Automated. Implementation finishes before the orchestrator pushes and opens the pull request, so the step cannot prove it (ADR-017, Amendment 2). The job's shape already has a local test in the covering file `ci-runner.test.mjs`, so no new local row is needed.
- **Fix**: Move row 2.5 intact to Manual and synchronize the phase criteria and the brief.
- **Decision**: APPLIED — Phase 2 Success Criteria (new Manual Verification block), Progress Phase 2 (row 2.5 under Manual), `plan-brief.md` Success Criteria.

### F3 — A start by hand can publish unreleased content

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3, changes 1 and 2
- **Detail**: The start by hand always builds `main`. If the publication after release V fails, `plugins` still holds V-1. A start by hand then builds the head of `main` with version V, which the version rule accepts even when `main` has moved past the release. The branch no longer holds the build of the latest release, and a later run from tag V is refused as the same version with other files.
- **Fix**: Allow a commit on an existing branch only from a source tagged `v<version>`, and give the start by hand a tag input.
  - Strength: Keeps the Desired End State by a check in the script, not by operator care.
  - Tradeoff: The script reads tags, so the checkout must fetch them.
  - Confidence: HIGH — the release tag exists before the publishing job starts.
  - Blind spot: None significant.
- **Decision**: APPLIED — Phase 3, "Publishing script" and "Workflow" contracts.

### F4 — The OpenSpec plugin would name a score agent it does not ship

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, change 3
- **Detail**: `docs/REFERENCE.md` lines 635 and 638 name `agent-smith:score`. The plan gives it the name of the own plugin, but the OpenSpec layout has no `agents/score.md`.
- **Fix**: Map `agent-smith:score` to `10x-orchestrate:score` in both plugins.
- **Decision**: APPLIED — Phase 1, "Names in Markdown and JSON".

### F5 — The runner of the publishing job is not stated

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 2
- **Detail**: The job holds `contents: write`. ADR-020 keeps `release.yml` on `ubuntu-latest` for that reason. The plan does not say where `publish-plugins.yml` runs, and `ci.yml` next to it uses the self-hosted runner.
- **Fix**: State `ubuntu-latest` in the workflow contract.
- **Decision**: APPLIED — Phase 3, "Workflow" contract.

### F6 — The merge gate on the Live KPI run of 2026-12-28 is out of date

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Migration Notes, "Order"; brief, "Prerequisites"
- **Detail**: Both say the change waits for a green run of 2026-12-28. `plugin-identity`, which had the same gate, was merged on 2026-12-24 (#343). The run is in the future, so the text reads as an unmet prerequisite of this implementation.
- **Fix**: None without the owner. Implementation itself does not depend on the run.
- **Decision**: APPLIED — resolved manually by the owner on 2026-12-24: Live KPI run 51466142594 on `cfdf99f7`, which holds all of stage 1, passed for both chains. The gate on the run of 2026-12-28 is dropped from the plan ("Migration Notes", "Order") and the brief ("Prerequisites").
