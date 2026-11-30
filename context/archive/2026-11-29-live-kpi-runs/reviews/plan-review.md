<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Scheduled Live KPI Runs Implementation Plan

- **Plan**: context/changes/live-kpi-runs/plan.md
- **Mode**: Deep (checked by the reviewing step itself; no sub-agent, because a step may not spawn one here)
- **Date**: 2026-11-29
- **Verdict**: REVISE
- **Findings**: 0 critical, 3 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Grounding: 8/8 paths ✓ (state.mjs, route.mjs, prepare-run.mjs, open-pr.mjs, SKILL.md, REFERENCE.md, ADR-020, workflow-pins.mjs), symbols ✓ (`assignedProvider` split rules, `status` at route.mjs:762, `--archive`/`--pr-comment` accept `false`, local-remote PR skip in open-pr.mjs), brief↔plan ✓. Progress block: one `## Progress`, phases 1-3 match, every Success Criteria bullet has its row. No Automated row needs a pushed branch, an open PR or PR CI: 1.2 and 3.3 use a local bare origin and a fail-on-call `gh`, and 3.4-3.6 are already Manual.

## Findings

### F1 — Merged workflow starts paid runs with no enable gate

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3 — Scheduler and headless execution; Migration Notes
- **Detail**: The `schedule` trigger is live once the workflow reaches the default branch. The owner's spend stops are a manual prerequisite (row 3.4), but nothing in the workflow stops a scheduled run between adding the secrets and verifying the caps. The only rollback named is a revert or disabling the workflow.
- **Fix**: Gate every model job on a repository variable `KPI_RUNS_ENABLED == 'true'`, prove it in the 3.1 workflow check, set it in the manual steps and use it as the first rollback.
  - Strength: A cheap kill switch the owner flips without a commit.
  - Tradeoff: One more owner setup step.
  - Confidence: HIGH — standard Actions pattern, and the plan already depends on owner-side setup.
  - Blind spot: None significant.
- **Decision**: APPLIED — Phase 3 "Scheduler and headless execution" contract, Manual testing steps step 1, Migration Notes, and the Spend row of plan-brief.md.

### F2 — Fixture tool commits before the OpenSpec assets exist

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Scratch repo provisioning; Phase 3 — Scheduler and headless execution
- **Detail**: Phase 1 makes `tools/live-kpi-fixture.mjs` copy the fixture and make the initial commit. Phase 3 says the generated OpenSpec skills and Claude links go into the baseline commit and come from the pinned OpenSpec CLI at workflow time. One tool call cannot do both, so the implementer has to guess where generation fits.
- **Fix**: Give the tool two stages, copy then commit and seed origin, with the OpenSpec generation between them in the workflow.
  - Strength: Keeps the baseline commit complete so a fresh linked worktree discovers the skills.
  - Tradeoff: Slightly larger tool surface.
  - Confidence: HIGH — the plan already requires the ordering.
  - Blind spot: None significant.
- **Decision**: APPLIED — Phase 1 "Scratch repo provisioning" contract.

### F3 — New workflow, decision and tests have no ADR or index rows

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3
- **Detail**: AGENTS.md puts a new test's row in the test index and architecture decisions in `docs/ADR/`. The plan adds four test files and the repository's first hosted job with model-key secrets (ADR-020 D4 keeps secrets off the self-hosted runners), but lists no ADR, no `docs/ADR/README.md` row and no `skills/10x-pipeline/test/README.md` rows.
- **Fix**: Add an ADR-025 file with its README row and the four test rows to Phase 3.
- **Decision**: APPLIED — new Phase 3 change "3. Decision record and test indexes".

### F4 — Independent acceptance check has no named home

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Baseline and overlays; Phase 3 post-run check
- **Detail**: Rows 1.1 and the Phase 3 post-run check rely on an acceptance example that fails before the change while `node --test` still passes. The plan never says where that check lives, so the fixture test and the workflow could each invent one.
- **Fix**: Keep one `fixtures/live-kpi/acceptance.mjs` outside both overlays, shared by the fixture tests and the post-run check.
- **Decision**: APPLIED — Phase 1 "Baseline and overlays" Files line and contract.

### F5 — Private toolkit commit SHA in the public KPI record

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 — "Launcher and revisions" row; change.md owner note
- **Detail**: The public KPI record carries a "validated toolkit revision". change.md says the private toolkit is never copied into run artifacts or `kpi-history`. A commit SHA is not content, but it does identify a private repository state in a public branch, and the same SHA also lets maintainers correlate KPIs with toolkit changes. The plan does not say which the owner wants.
- **Fix**: None chosen. Options are to record the full SHA, a short opaque digest of it, or only a pass/fail flag.
- **Decision**: PENDING — owner decision needed on whether the private toolkit revision may appear in public KPI records and how much of it.
