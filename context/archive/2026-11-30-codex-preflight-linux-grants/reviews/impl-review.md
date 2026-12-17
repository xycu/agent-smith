<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Linux Codex preflight refusals Implementation Plan

- **Plan**: context/changes/codex-preflight-linux-grants/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-30
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | WARNING |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- Diff reviewed: `e3e9b4ca..HEAD` (phase commits 4d77b0cd, e937e912, 0c904665). Changed code: `skills/10x-pipeline/scripts/permission-probe.mjs`, `run-codex.mjs`, `runner-toolkit.mjs`, `test/codex-runner.test.mjs`; docs: `docs/REFERENCE.md`, `docs/ADR/ADR-024-openai-codex-support.md`, `docs/ADR/README.md`. Every file is in the plan; no planned file is missing.
- Phase 1: `dirs` is now gitdir, `<common>/objects`, `refs`, `refs/heads` and `logs` when present, on the one `const dirs` line; `grep -c "gitDir, common,"` prints 0. The new test reuses `grantFixture("policy-profile")`, `commonDir(w)` and `gitEnv`, makes the common root read-only, checks the proof JSON, the `objects` and `logs` refusals and the absent-`logs` pass, and restores modes in `finally`. Matches the contract.
- Phase 2: `proveOpenspecCli(scratch)` uses `spawnSync` with `stdio: ["ignore", fd, fd]` on `<scratch>/openspec-version`, closes the fd in `finally`, rethrows `result.error`, keeps the 5 s timeout, the exact `2.0.0` check and the refusal text, and appends the captured output. The caller passes `process.argv[3]`, the runner's temp dir that already holds the probe's `git-proof` fixture. The test fstat-records stdin and stdout from inside a fake `openspec`.
- Phase 3: REFERENCE.md paragraphs (probe set, spawn options, per-run grant sentence, refusal tail) and the ADR-024 amendment (Context, Decision, Rejected, Residual risk, Verification, all five run ids) match the contract. A grep of `docs/`, `skills/` and `AGENTS.md` for `common dir root`, `openspec --version` and the old spawn finds no stale statement of the old behavior.
- Automated criteria, run in this review: `node --test skills/10x-pipeline/test/codex-runner.test.mjs` 134 pass / 0 fail; `--test-name-pattern="permission probe"` 2 pass; `--test-name-pattern="OpenSpec CLI proof"` 1 pass; `grep -n 'execFileSync("openspec"' runner-toolkit.mjs` prints nothing; `grep "never into the common"` and `grep "stdin ignored"` in `docs/REFERENCE.md` each print a line; the ADR run-id grep prints 3 (lines; all three ids present); `no-recursive-delete`, `agents-md-size`, `skill-loop` and `claude-runner` test files 116 pass / 0 fail.
- Manual rows 3.6 and 3.7 stay unchecked: they need a hosted Live KPI dispatch after merge; `evidence/unproven.md` records why. Not rubber-stamped.

## Findings

### F1 — Narrowed probe list also changes the Claude headless runner's capability probe

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Scope Discipline
- **Location**: skills/10x-pipeline/scripts/run-claude.mjs:35
- **Detail**: `PERMISSION_PROBE` is shared. `run-claude.mjs:35` appends it to the Claude capability probe for `implement`, `fix`, `impl-review`, `archive`, `os-apply` and `os-archive`. The new `dirs` list therefore also stops the Claude probe from proving that the common dir root of a linked worktree is writable, and makes it prove `<common>/logs` when present. The plan, the REFERENCE.md probe paragraphs and the ADR-024 amendment describe only the Codex preflight. The effect looks benign: a linked-worktree commit does not need the root (research.md reproduction), and the Claude advisory recommends granting the whole common dir, which covers `logs`. `claude-runner.test.mjs` still passes. No step in this change exercised a live Claude run against the narrowed list.
- **Fix A ⭐ Recommended**: Accept the shared narrowing and add one sentence to the Claude preflight docs (REFERENCE.md) that the Claude capability probe proves the same write set.
  - Strength: One list for both runners keeps the probes consistent; docs then state what Claude's probe proves.
  - Tradeoff: The Claude probe no longer catches a sandbox that denies the common root, which only `git worktree add`, `pack-refs` or `branch -d` would need.
  - Confidence: MED — no Claude step in this repository is known to need root writes, but none was checked live.
  - Blind spot: User Claude sandbox profiles that grant only part of the common dir.
- **Fix B**: Keep the root write for the Claude probe only (for example an exported option or a Claude-side extra dir), leaving the Codex probe narrow.
  - Strength: Restores the Claude probe's previous coverage exactly.
  - Tradeoff: Two probe variants to keep in sync; adds code nobody has asked for.
  - Confidence: MED — straightforward, but no failure motivates it.
  - Blind spot: Whether any Claude step actually needs root writes.
- **Decision**: PENDING — the Claude runner lies outside this plan's scope (the plan names only the Codex preflight); the owner decides whether to accept the shared narrowing with a doc sentence (Fix A) or keep the root proof for Claude (Fix B).
