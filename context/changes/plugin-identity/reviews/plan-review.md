<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Plugin Identity (Stage 2, Part 1 of the Plugin Split)

- **Plan**: context/changes/plugin-identity/plan.md
- **Mode**: Deep
- **Date**: 2026-12-23
- **Verdict**: REVISE
- **Findings**: 1 critical 3 warnings 3 observations

The verdicts and counts describe the plan before the fixes below were applied.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | FAIL |

## Grounding

Paths ✓ (hooks, guard, runner, identity consumers, seven test files), symbols ✓ (`STEP_AGENT_TYPE`, `guardRevision`, `hookFilesHash`, `dispatchAgent`, `pluginCopy`), 143 `test()` calls ✓, `AGENTS.md` 12,105 bytes ✓, Progress↔Phase ✓, brief↔plan ✓. Checked inline, without a sub-agent.

## Findings

### F1 — Criterion 3.4 cannot pass with the files in scope

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — Success Criteria (row 3.4)
- **Detail**: The criterion said no file in `shared/test/` calls `chainFixture("10x")` or `chainFixture("openspec")`. Phase 3 changes only the seven files. Eleven other files make such calls inside chain branches or helpers, for example `codex-chain.test.mjs:37-48`, `late-usage.test.mjs:21,33` and `providers.test.mjs:273-278`. They already pass with one skill alone (research §4). Only the seven files ask for a fixed chain when they load.
- **Fix**: Limit the criterion to requests made when a file loads.
- **Decision**: APPLIED — Phase 3, "The seven files" contract and Success Criteria

### F2 — Existing guard tests block the planned manifest read

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Hooks and step guard, Tests
- **Detail**: `shared/test/step-guard.test.mjs:587-593` fails when the guard source matches `\b(?:import|require|eval|Function)\b`, so the guard cannot find or read the manifest and row 1.1 fails. The hook-start test at `:498-543` copies the hook scripts into a scratch plugin without `.claude-plugin/plugin.json`, so the fail-closed guard would exit 2 there.
- **Fix**: Load the identity module with one dynamic import inside the guard's `try`, narrow the standalone test to that one expression, copy the manifest into the scratch plugin, and read the name on call rather than at module load.
  - Strength: Keeps fail-closed exit 2 and every other ban.
  - Tradeoff: The guard is no longer free of imports.
  - Confidence: HIGH — no way to find the plugin folder passes the present regex (`import.meta` matches too).
  - Blind spot: None significant.
- **Decision**: APPLIED — Key Discoveries, Phase 1 "Identity module", "Hooks and step guard" and "Tests"

### F3 — A renamed copy still names agent-smith agents in Markdown and JSON

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Desired End State; Phase 1 — Tests
- **Detail**: `shared/rules/top.md:16` tells every step to delegate to `agent-smith:step`, and `skills/10x-pipeline/policy.json:48` maps `score` to `agent-smith:score` (used with `agents.restricted`). The plan leaves both to `two-plugins`, but the end state claimed a renamed copy works, and the test contract built all expectations from the manifest name.
- **Fix**: State the limit in the end state and keep expectations of Markdown and JSON text literal.
- **Decision**: APPLIED — Desired End State, Phase 1 "Tests", plan brief "Open Risks & Assumptions"

### F4 — Manual row 2.5 can pass without the second plugin

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Testing Strategy — Manual Testing Steps
- **Detail**: The copy was installed in a throwaway configuration folder, but no step pointed the run at it. The headless runner passes the caller's environment to `claude` (`run-claude.mjs`, `env: { ...process.env, ... }`), so the default configuration applies, and "no denied Bash call from the other copy" holds trivially.
- **Fix**: Set `CLAUDE_CONFIG_DIR` to that folder for the run and check the enabled plugins first.
- **Decision**: APPLIED — Manual Testing Steps 1 and 2

### F5 — The boundary test misses the bare plugin-name check

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 — Separation test
- **Detail**: The boundary test looks for agent and command names. `run-claude.mjs:260` compares `p.name === "agent-smith"`, the miss research §3 reports. A bare ban is not possible, because `"agent-smith"` is also the run folder. `fake-claude.mjs` hard-codes the reported plugin name.
- **Fix**: Have `fake-claude.mjs` report the name from the manifest of `--plugin-dir`, so the headless step of the separation test proves the check.
- **Decision**: APPLIED — Phase 2 "Separation test"

### F6 — Two more lists of hook inputs are not named

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Provenance
- **Detail**: `docs/REFERENCE.md:614` and `skills/10x-pipeline/test/provenance.test.mjs:489` also list the hashed hook files. A lesson asks to update every doc that describes changed output.
- **Fix**: Name both in Phase 1.
- **Decision**: APPLIED — Phase 1 "Provenance"

### F7 — Phase 3 checks leave the count unit and the copy shape open

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — Sort the cases, Success Criteria (rows 3.2, 3.3)
- **Detail**: 143 counts `test()` calls, while calls inside loops report more names. "A copy without the skill" did not say what the copy holds; `pluginCopy` drops all test folders.
- **Fix**: One row per `test()` call with its variants, and describe the copy as in the research trial.
- **Decision**: APPLIED — Phase 3 "Sort the cases" and Success Criteria
