<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Chain Interface and Layered Files (Stage 1, Part 2 of the Plugin Split)

- **Plan**: context/changes/chain-interface/plan.md
- **Mode**: Deep
- **Date**: 2026-12-23
- **Verdict**: REVISE
- **Findings**: 0 critical 2 warnings 5 observations

The verdict and the counts describe the plan before the fixes below were applied.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | WARNING |
| Blind Spots | PASS |
| Plan Completeness | PASS |

## Grounding

Paths ✓ (router modules, both skill folders, the test folders). Symbols ✓ (`storedChain`, `withPublicationLock`, `tierFor` with `scoreShift`, `providerLadder`, `churnExcludes`, `readCoAuthor`). Counts ✓ (17 shared test files, `AGENTS.md` 12150 bytes). Start condition ✓ (no versioned `gpt-` model in `codex-policy.json`). Brief and plan ✓. Progress matches the phases ✓. No Automated row needs a push, a pull request or PR CI.

## Findings

### F1 — Overrides that name `@10x-pipeline/prompts/` would break

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 2, item 3 (Prompts and rules)
- **Detail**: The plan moves `worktree.md` and `advisor.md` to `shared/prompts/` and adds the fallback for `@prompts/` only. `docs/REFERENCE.md` also documents `@<skill>/prompts/<file>.md`, and `promptText` (`shared/scripts/flow.mjs:1029`) reads `skills/<skill>/prompts/` for it. A project override with `@10x-pipeline/prompts/advisor.md` would halt `init` and `next`, against "Users see no change". `openspec-skill.test.mjs:196` asserts that this form works.
- **Fix**: Give `@10x-pipeline/prompts/<file>` the same fallback to `shared/`, and test both forms.
- **Decision**: APPLIED (Phase 2 item 3 contract; Testing Strategy, Unit Tests)

### F2 — The loader contract does not fit the synchronous callers and the two-chain checks

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: Phase 3, item 1 (Chain table and loader)
- **Detail**: The loader imports `chain.mjs` at run time, and the plan says that it loads the one a command needs. `paths` becomes a chain function, but synchronous code calls it (for example `validateAction` in `shared/scripts/runner-dispatch.mjs:22`). `promptProblem` checks every template of the merged policy, so a 10x command also needs the OpenSpec placeholders (`shared/scripts/steps.mjs:665-676`). The plan leaves the implementer to choose how and when to load.
- **Fix A ⭐ Recommended**: Each entry point awaits the loader once, the loader imports every installed chain, and shared code uses a synchronous lookup.
  - Strength: Uses `await import`, which `route.mjs` and `init-usage.mjs` already use, and keeps shared functions synchronous.
  - Tradeoff: Each entry point needs one call, and a test that imports a shared function directly may need it too.
  - Confidence: HIGH — no chain module is needed while the shared modules load.
  - Blind spot: The hook scripts were not traced; none imports a chain today.
- **Fix B**: Load lazily with `require()` of the ES module, which Node 24 supports.
  - Strength: No entry point changes.
  - Tradeoff: A call during module evaluation fails with a cycle error, and the codebase has no such pattern.
  - Confidence: MEDIUM — not tried against this import graph.
  - Blind spot: Behavior with the test runner is unverified.
- **Decision**: APPLIED (Fix A; Phase 3 item 1 contract; plan-brief Architecture / Approach)

### F3 — Phase 2 does not list the tests that read the moved files

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, Changes Required
- **Detail**: `pluginCopy` in `agents.test.mjs:308` and `provenance.test.mjs:60` copies `shared/scripts/` only, so a copy would lack `shared/policy.json`. Several tests and `codex-helpers.mjs` read `codex-policy.json` and `rules/top.md` by their old paths. `openspec-skill.test.mjs:103` asserts the Tuning line that names `../10x-pipeline/policy.json`. New test files also need a duration key, which only Phase 1 states.
- **Fix**: Add a Phase 2 item for these tests.
- **Decision**: APPLIED (Phase 2 item 4, new)

### F4 — The interface member list has gaps

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, items 2 and 4
- **Detail**: Item 4 says that `providersByStep` asks the chain which steps it owns, but item 2 lists no such member. No member is named for the plan paths of `measureRisk`. Validation in `state.mjs` requires the 10x-only `limits.maxPlanRevisions` on every run, and the plan does not say where that check goes.
- **Fix**: Add the owned-steps value, and assign the plan paths and the one-chain checks to `planSummary` and `policyProblem`.
- **Decision**: APPLIED (Phase 3 item 2 contract)

### F5 — ADR-026 would describe the old place of `top.md`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, item 3
- **Detail**: ADR-026 says that the shared router reads the top rule by fixed path from the skill directories. The plan moves `top.md` to `shared/rules/` and lists no ADR among the files.
- **Fix**: Add an ADR-026 amendment to the phase.
- **Decision**: APPLIED (Phase 2 item 3, files and contract)

### F6 — The baseline worktree writes under `.git/`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4, item 2 (Routing comparison)
- **Detail**: An Automated row needs a detached worktree. The plan's own Manual Testing Steps record that the Bash sandbox can protect `.git/worktrees`. The script only needs the files of the baseline commit.
- **Fix**: Use a `git archive` export in a scratch folder.
- **Decision**: APPLIED (Phase 4 item 2 contract and Automated Verification bullet)

### F7 — The one-chain test skips the default isolated start

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4, item 1 (One-chain smoke test)
- **Detail**: Isolation is on by default, so a real run starts with `prepare-run.mjs`, which reads the policies of both skills today (`shared/scripts/run-identity.mjs:15-17`). The test runs only `init`, `next` and `status`, so a cross-chain read there could stay hidden.
- **Fix**: Run `prepare-run.mjs` and an isolated `init` in the test.
- **Decision**: APPLIED (Phase 4 item 1 contract)
