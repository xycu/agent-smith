<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Scheduled Live KPI Runs Implementation Plan

- **Plan**: context/changes/live-kpi-runs/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-29
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 2 observations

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

- Diff `main...HEAD` (outside `context/`): 25 files, all named in the plan's Changes Required. Nothing planned is missing and nothing unplanned was added.
- Automated criteria 1.1–3.3: `node --test --test-concurrency=2 tools/test/live-kpi-fixture.test.mjs tools/test/live-kpi.test.mjs tools/test/live-kpi-workflow.test.mjs tools/test/live-kpi-history.test.mjs tools/test/workflow-pins.test.mjs skills/10x-pipeline/test/no-recursive-delete.test.mjs` passed (49 of 49), before and after the fixes. `node tools/workflow-pins.mjs` exits 0.
- Manual criteria 3.4–3.6 are unchecked. They need hosted runs and owner-provisioned secrets, so they stay pending.
- Checked against the router: the `status --report` fields that `readStatus` relies on (`rigor` = `meta.rigor.level`, `usageCoverage`, `tokens`, per-step `tokenScope`, `usage` and `cost`) match `route.mjs`. `--rigor` stores `meta.rigor.requested`. The `tierWhy` pattern matches `steps.mjs:562`. `policy.executors.retry.template` exists. Every ladder effort and model in both policies is covered by the allowlists.
- Credential scope: subprocesses get `localEnv` without keys. Only the `claude` launch gets `ANTHROPIC_API_KEY`, plus `CODEX_API_KEY` in routed modes. Only the publisher has `contents: write`, and its token goes through a `GIT_CONFIG_*` extraheader, not the URL. The fake-host test asserts that keys and `GITHUB_*` variables never reach the fixture.
- Lessons applied: artifact reads use `O_NOFOLLOW | O_NONBLOCK` with fstat. Directory cleanup uses `removeTree`. No script output that other docs describe was changed.

## Findings

### F1 — Public record carries a toolkit fingerprint, not the revision

- **Severity**: OBSERVATION
- **Impact**: LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: tools/live-kpi.mjs:328, context/changes/live-kpi-runs/plan.md:86
- **Detail**: The Phase 2 table asked for the "validated toolkit revision" in the record. The code publishes `toolkitRevisionSha256` instead, a SHA-256 over a fixed prefix and the private commit. README and ADR-025 document this, and it follows the owner's rule that private toolkit data stays out of public outputs. Only the plan text differed.
- **Fix**: Update the plan's Phase 2 contract to name the fingerprint.
- **Decision**: APPLIED in ff5329d7 (plan text updated; no code change)

### F2 — Status sentinel reads like dead code

- **Severity**: OBSERVATION
- **Impact**: LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: tools/live-kpi-run.mjs:188
- **Detail**: `if (raw) result.status = false;` is overwritten on the next line when parsing succeeds. It matters only when `JSON.parse` throws: then `readStatus` reports `malformed` instead of `missing`. The line has no comment, so a reader could delete it as dead code.
- **Fix**: Add a one-line comment that explains the sentinel.
- **Decision**: APPLIED in ff5329d7
