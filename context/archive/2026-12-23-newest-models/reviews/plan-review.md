<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Codex Model Family Names Implementation Plan

- **Plan**: context/changes/newest-models/plan.md
- **Mode**: Deep
- **Date**: 2026-12-23
- **Verdict**: REVISE
- **Findings**: 1 critical 1 warnings 1 observations

The verdict, the counts and the dimension verdicts describe the plan before the fixes. All three fixes are applied.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL |
| Plan Completeness | WARNING |

## Grounding

Paths 12/12 present. Symbols 4/4 found (`proveCodexSkill`, `validateAction`, the model check at `runner-dispatch.mjs:56`, `attachResult` result spread). Brief and plan match. Progress rows match the phase criteria. No Automated row depends on publication. `tools/live-kpi-history.mjs` validates only the current run's artifacts, so the KPI history claim holds.

## Findings

### F1 — The app-server cannot take codex.profile

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Key Discoveries; Phase 1, Codex discovery and Tests
- **Detail**: The plan said `model/list` honours `codex.profile` because the app-server starts with it, and asked for a test that the profile reaches the app-server arguments. Checked on codex-cli 0.179.0 with an isolated `CODEX_HOME` and no model launch: `codex -c 'profile="p1"' app-server` exits 1 with `legacy profile = "p1" config is no longer supported`, and `codex -p p1 app-server` exits 1 with `--profile only applies to runtime commands`. `runner-toolkit.mjs:25` passes the `-c` form, so skill steps with a profile are refused today. The plan would extend that refusal to every family-name step, including `fix`. The fake CLI accepts any argument, so the planned tests would pass.
- **Fix A ⭐ Recommended**: Start the discovery app-server without any profile argument, and document that discovery reads the base configuration.
  - Strength: Profile users can run family names and skill steps; the settlement app-server already starts this way (`run-codex.mjs:106`).
  - Tradeoff: A profile that changes the provider or catalog needs exact slugs; profile-only skill settings are not seen.
  - Confidence: HIGH — both profile forms fail on 0.179.0.
  - Blind spot: 0.169.0 was not run. The `-c profile=` key never selected the `<name>.config.toml` overlay that `-p` reads.
- **Fix B**: Refuse a family name when `codex.profile` is set, and require exact slugs.
  - Strength: No family is resolved from a catalog other than the one `exec` uses.
  - Tradeoff: The shipped ladder stops working for every profile user, and skill discovery stays broken.
  - Confidence: MEDIUM.
  - Blind spot: How many users set a profile is unknown.
- **Decision**: APPLIED — Fix A. Changed: Current State Analysis, Key Discoveries, Phase 1 Codex discovery, Phase 1 Tests, Phase 2 Documentation; plan-brief Key Decisions and Open Risks.

### F2 — No refusal text for a failed model discovery

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, Runner
- **Detail**: The runner's only catch around discovery refuses with `Codex cannot verify <skill> for <template>` (`run-codex.mjs:292-298`). A step without a skill now runs discovery, so an RPC error there would name `undefined` as the skill. A model failure on a skill step would read as a missing skill. The plan kept the skill text and named no model text.
- **Fix**: Add a model refusal and a cancellation text, say which failures count as which, and add a test case.
- **Decision**: APPLIED — changed Phase 1 Codex discovery, Runner and Tests.

### F3 — Doc guard tests are missing from Phase 2 criteria

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, Success Criteria
- **Detail**: Phase 2 edits `docs/REFERENCE.md` and `README.md`. `advisor`, `ladder`, `nested-subagents`, `pr-comment` and `skill-loop` tests read those files, and no criterion runs them. AGENTS.md asks for the tests that cover changed files.
- **Fix**: Add the five test files to the command of row 2.1, with the Progress title unchanged.
- **Decision**: APPLIED — changed Phase 2 Success Criteria.
