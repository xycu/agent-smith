<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Headless print mode for the Claude capture launcher

- **Plan**: context/changes/claude-capture-headless/plan.md
- **Mode**: Deep
- **Date**: 2026-12-25
- **Verdict**: SOUND
- **Findings**: 0 critical 1 warnings 2 observations

Verdict and counts are as measured on the plan before the fixes below.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | PASS |

## Grounding

Paths 8/8 present, symbols checked (`execClaude`, `preflightSettings`, `collectClaudeUsage`, `transcript-usage-scope`), brief and plan agree, Progress matches the phases. `node -e` passing `-p` and later flags through `process.argv` reproduced on Node 24.19.0. The only `execClaude` caller is the launcher itself. No Automated criterion needs publication. Verification ran inline, with no child agent.

## Findings

### F1 — Headless limit omits the documented 10-minute background cap

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — Reference; Manual Testing Steps
- **Detail**: The plan documents only that `claude -p` may exit when the orchestrator ends its turn. `README.md` ("Claude Code invocation") already calls that prediction historical and says print mode waits subject to an idle ceiling. Current Claude Code documentation says background subagents are stopped 10 minutes after Claude's most recent turn, their partial results discarded, unless `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` raises or removes the cap (https://code.claude.com/docs/en/headless#background-tasks-at-exit). A pipeline step can run longer, so the paid run of row 2.3 could be spent on a cut-off run.
- **Fix**: State the cap and the variable in the reference contract, keep the limit wording the change notes ask for, and set the variable in the manual command. No launcher code change: the environment is already passed through.
- **Decision**: APPLIED — Key Discoveries; Phase 2 "Reference" contract; Testing Strategy "Manual Testing Steps" step 2; plan-brief "Open Risks & Assumptions".

### F2 — Documented command does not require a permission mode or mention the trust dialog

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — Reference and README
- **Detail**: The contract asks for "the command" but not for `--permission-mode`. Claude Code documents that a `-p` run with no mode set starts in Manual mode from 2.1.302, where calls that need approval are denied. It also documents that `-p` runs project hooks and MCP servers with no workspace trust dialog, unlike the interactive launcher session.
- **Fix**: Put `--permission-mode` in the documented commands and add one sentence about the trust dialog.
- **Decision**: APPLIED — Phase 2 "Reference" and "README" contracts.

### F3 — Refusal tests can pass without proving the refusal

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Launcher tests
- **Detail**: "once with `-p`" read literally is `-p` alone, which the argument check refuses before preflight, so no environment refusal would be exercised. The launcher contract also says the message never echoes a supplied value, and no listed test checks it.
- **Fix**: Require a valid prompt in the environment-refusal runs and assert that argument refusals do not contain the supplied value.
- **Decision**: APPLIED — Phase 1 "Launcher tests" contract.
