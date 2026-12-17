<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Keep the Codex permission preflight's output on Linux

- **Plan**: context/changes/codex-preflight-sync-output/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-30
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | WARNING |

Diff reviewed: `18b21e87..765fc27e` (commits c901ad8f, 0d33b553, 1a6e308f). Every planned file changed as described: `permission-probe.mjs` writes the proof with `fs.writeSync(1, …)`; `runner-toolkit.mjs` exports `proveOpenspecCli` and `proveCodexSkill({ skill, profile, cwd, env })` and no `proveCodexToolkit`; `run-codex.mjs` runs host discovery with `cwd: ROOT, env: codexChildEnv()` before the probe, checks `cancelled` after it, and generates a synchronous header (`uncaughtException` handler, OpenSpec check only when required); the fake serves discovery by default, logs to `discovery-calls.jsonl` and records `discoveries` on the sandbox call; ADR-024 amendment, REFERENCE.md paragraph and the test index row are in place. No unplanned file changed outside the change folder.

Checked: a top-level throw in an ESM entry reaches the `uncaughtException` handler on Node 24.19.0 (scratch script, exit 1, stack on fd 2). The doc grep of `context/foundation/lessons.md` ("grep every doc for the old behavior") finds no remaining text that places discovery in the sandbox (`docs/`, `README.md`, both `SKILL.md`).

Automated criteria, run before the fix: 1.2/2.1/3.4 `codex-runner.test.mjs` 132/132 pass; 2.2 `codex-chain` + `run-lock` 35/35 pass; 2.3 no `proveCodexToolkit` hit; 2.4 + 3.3 `no-recursive-delete` + `agents-md-size` 12/12 pass; 3.1 grep count 1; 3.2 no hit (and "skill discovery runs on the host" count 1). Row 1.1 is a precondition already consumed by the applied patch. After the fix: `codex-runner`, `codex-chain`, `run-lock` 167/167 pass.

Manual rows: 2.5 and 3.6 (live hosted-runner dispatch) are pending, as `evidence/unproven.md` states. Row 3.5 is ticked on agent judgment, see F1.

## Findings

### F1 — Owner sign-off row 3.5 ticked on agent judgment

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/codex-preflight-sync-output/plan.md (Progress row 3.5); evidence/judgment-3.5-adr-same-config.md
- **Detail**: Row 3.5 reads "The owner reads the ADR amendment and agrees that host discovery is an acceptable reading of the same-config rule". It is `[x]`, but its evidence file ends "Judged acceptable by the agent on the text; the owner can still overrule at PR review". The row names the owner's agreement, which no step has recorded. The reasoning in the evidence is sound (discovery shares exec's profile, cwd and env; the Git proof keeps exec's argv), so this is a sign-off gap, not a defect.
- **Fix**: The owner reads the ADR-024 amendment of 2026-11-30 at PR review and confirms or overrules; untick row 3.5 until then if the router should treat it as open.
- **Decision**: PENDING — the row names an owner decision, and this step may not edit `## Progress`; the owner must confirm host discovery as a reading of the same-config rule at PR review.

### F2 — A signal during skill discovery could be reported as a missing skill

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/10x-pipeline/scripts/run-codex.mjs:292
- **Detail**: The discovery child is not detached, so a process-group signal (terminal Ctrl-C) kills it too. `proveCodexSkill` then throws, and the catch refused with "Codex cannot verify <skill> … Codex output: …" before the `if (cancelled)` check, misreporting a cancellation as a discovery failure. The permission-preflight path checks `cancelled` before attributing failure; discovery did not.
- **Fix**: Check `cancelled` first inside the catch and refuse with "Execution cancelled by <signal> during skill discovery."
- **Decision**: APPLIED — commit 4014cc38.
