<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Codex Model Family Names Implementation Plan

- **Plan**: context/changes/newest-models/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-23
- **Verdict**: APPROVED
- **Findings**: 0 critical 0 warnings 3 observations

The verdict, the counts and the dimension verdicts describe the code at 4106b007, before the review fixes.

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

- Automated criteria of both phases pass. `codex-runner` 138/138; status, report and chain group 98/98; ladder and docs group 314 pass, 2 skipped; lock and state group 238/238; live KPI group 16/16; both greps are clean.
- Model-free live check with `discoverCodex` on codex-cli 0.179.0: `luna` low gives `gpt-6-luna`, `sol` low and high give `gpt-6.2-sol`, `astra` medium and max give `gpt-6.3-astra`, `terra` medium gives `gpt-6.1-terra`. No model launched.
- Manual rows 2.5 and 2.6 are backed by `evidence/script-live-codex-astra-max.txt` (tier 7, effort `max`, report row names `gpt-6.3-astra`).

## Findings

### F1 — A timeout during app-server shutdown discards a finished discovery

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/10x-pipeline/scripts/runner-toolkit.mjs (`discoverCodex`, the `expired` check after `finally`)
- **Detail**: The 10 second timer stays armed while the runner waits for the app-server to close. When the reply already arrived and the server is slow to exit on SIGTERM, `expired` turns true and the step is refused as timed out. The code on `main` returned success in that case.
- **Fix**: Refuse on `expired` only when `resolved` is still undefined, and add a fake app-server that ignores SIGTERM to the runner tests.
- **Decision**: APPLIED (commit 95f724a0)

### F2 — The superseded ADR amendment has no pointer to the new one

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: docs/ADR/ADR-024-openai-codex-support.md (Amendment — Host skill discovery, 2026-11-30)
- **Detail**: The new amendment says it supersedes the November 30 discovery-profile behavior. The older amendment does not say so. ADR-024 marks the earlier superseded amendment with a "Superseded in part by" line.
- **Fix**: Add the same "Superseded in part by" line under the November 30 heading.
- **Decision**: APPLIED (commit 95f724a0)

### F3 — The archive step records no resolved slug

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: docs/REFERENCE.md (Codex and provider dispatch, adoption paragraph)
- **Detail**: The docs say completed family-name steps show `resolvedModel` in `status`, the stored result and the report. The archive step leaves no log entry, so its slug exists only in the runner envelope.
- **Fix**: State the archive exception in that paragraph. Recording it would change the router, which is outside the plan.
- **Decision**: APPLIED (commit 95f724a0)
