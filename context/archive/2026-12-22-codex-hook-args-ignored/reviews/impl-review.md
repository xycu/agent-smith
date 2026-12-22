<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: hooks that start on both hosts

- **Plan**: context/changes/codex-hook-args-ignored/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-23
- **Verdict**: APPROVED
- **Findings**: 0 critical 0 warnings 5 observations

Reviewed after the merge: `681f693b` (squash of [PR #330](https://github.com/xycu/agent-smith/pull/330)), with the release commits `f433791d` and `e95bbe3f`.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

The plan has no "Changes Required" or "What We're NOT Doing" section, so the comparison uses its "Decision" and "Codex manifest" sections and the Progress rows. Every planned item is in place. The files the plan does not name (`AGENTS.md`, `README.md`, `docs/REFERENCE.md`, ADR-024, two index files) are documentation of the same change.

## Success criteria

Run on 2026-12-23 at `8e635ed3`, macOS, Node 24.19.0:

- `step-guard.test.mjs`: 35 pass. `version-check.test.mjs`: 14 pass. `claude-capture.test.mjs`, `provenance.test.mjs` and `no-recursive-delete.test.mjs`: 49 pass. No failures. `node tools/version-check.mjs`: OK (1.19.3). The full suite was not run locally; CI was green on the PR.
- Regression checks in a scratch copy: with the old `hooks.json`, with one hook moved back to `args`, with a script missing, and with the `hooks` key of the Codex manifest removed, the tests fail as they should.
- Live check of the guard with Claude Code 2.1.352 and a mock API, from a plugin path with a space, quotes, `$HOME` and backticks: `git push --dry-run` was denied, a harmless command ran, and a missing guard blocked. A hook that ran past its timeout blocked and left no node process behind.
- Rows 1.4, 1.5 and 2.3 rest on the summary tables in `evidence/codex-hooks-2026-12-22.md`. No raw output is stored, and the Codex checks among them were not repeated here.
- Row 2.4 is proved by its outcome. Its two `codex plugin` commands were not run again, because 1.19.3 was already installed; the evidence file says so.

## Not checked

Windows and PowerShell, a live Claude Code run on Linux, and whether an OpenAI archive import keeps `.codex-plugin/`.

## Findings

### F1 — Two ADR-024 links break when this change is archived

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: docs/ADR/ADR-024-openai-codex-support.md:138
- **Detail**: The amendment links to `plan.md` and to `evidence/codex-hooks-2026-12-22.md` under `context/changes/codex-hook-args-ignored/`. Both targets move to `context/archive/2026-12-22-codex-hook-args-ignored/`. `a86203f3` (#271) repointed such links for another change. The same line still names the authenticated Codex turn as an open Manual row, and it is now done.
- **Fix**: In the archive commit, repoint both links and say that row 2.4 passed on 2026-12-23.
- **Decision**: FIXED — ADR-024 now records the passed row 2.4. The two links are repointed in the archive commit, because their targets move there.

### F2 — The release workflow comment names the wrong version files

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: .github/workflows/release.yml:4
- **Detail**: The comment says "plugin.json and both version fields of marketplace.json". It omits `.codex-plugin/plugin.json`. The marketplace part has been wrong since ADR-008 Amendment 3 left one version field there.
- **Fix**: Change it to "both plugin.json files and metadata.version of marketplace.json".
- **Decision**: FIXED

### F3 — The every-hook test passes for a lifecycle or capture hook that does nothing

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/10x-pipeline/test/step-guard.test.mjs:512
- **Detail**: The test removes every `AGENT_SMITH_*` variable and expects exit 0 with no output. With `claude-hook.mjs` or `claude-capture-hook.mjs` replaced by `process.exit(0)`, the file still passes 35 of 35. The guard itself is checked for a real denial. `claude-runner.test.mjs` and `claude-capture.test.mjs` catch a silent script, but they start it directly and not through `hooks.json`.
- **Fix**: Bind a session for one `SessionStart` case and assert its receipt, started from the `hooks.json` command.
- **Decision**: FIXED — the test starts `SessionStart` from `hooks.json` in a bound session and asserts the receipt. With `claude-hook.mjs` replaced by `process.exit(0)` it now fails. The capture hook stays covered by `claude-capture.test.mjs` only.

### F4 — An exported shell function named `node` skips the guard

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: hooks/hooks.json:9
- **Detail**: On macOS `/bin/sh` is bash, which imports exported functions. After `node(){ :; }; export -f node`, the hook command exits 0 without starting the guard, and the tool call runs. The exec form did not have this gap. It needs control of the environment that starts Claude Code, and a fake `node` on `PATH` defeats the exec form in the same way, so no new attacker gains access.
- **Fix**: Accept it, and add one sentence to the residual risk of the ADR-024 amendment.
- **Decision**: FIXED — accepted and recorded in the residual risk of ADR-024.

### F5 — The PowerShell claim has no evidence

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/codex-hook-args-ignored/plan.md:7
- **Detail**: The plan says that the quoted placeholder "also works where the shell is PowerShell". All evidence is from macOS, and no test covers Windows. ADR-024 uses PowerShell as a reason to reject another form, but does not say that the chosen form was untested there.
- **Fix**: Add "not tested on Windows" to the residual risk of the ADR-024 amendment.
- **Decision**: FIXED — recorded in the residual risk of ADR-024.
