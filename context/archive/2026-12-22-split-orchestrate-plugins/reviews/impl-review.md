<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Shared Core File Move (Stage 1, Part 1 of the Plugin Split)

- **Plan**: context/changes/split-orchestrate-plugins/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-23
- **Verdict**: APPROVED
- **Findings**: 0 critical 1 warnings 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

The branch was compared with `e95bbe3f`, the commit of `main` that is merged into it, so that the changes of `main` do not count as part of this plan.

- **Move**: Git pairs all 31 scripts in `shared/scripts/` with their old paths, 28 as renames and 3 as copies. The only code changes in them are import paths, folder roots and the hook file lists. `hooks/hooks.json`, `guardRevision` and `hookFilesHash` name the same files.
- **Scope**: no logic, policy, command name or run folder changed. `preplan.mjs` and `openspec.mjs` stay in their skills.
- **Tests**: a selection of 691 tests that cover the change ran on the code before the fixes: 688 passed, 0 failed, 3 skipped. Two skips need `GH_LIVE=1`. The third is `CLAUDE.md has no @ imports`; the baseline commit has no `CLAUDE.md` either, so the skip is not new. The full suite was not run again in this step; CI runs it.
- **Other automated criteria**: the smoke check returned `action: "run"` for both chains, the old `claude-capture.mjs` path printed `2.1.311 or later` with exit 0, the path search of row 2.2 returned only allowed hits, and the commit lint passed with no `feat` or `fix` subject.
- **Manual rows**: 1.6, 2.4 and 2.5 are open and correctly unticked. The reasons are in `evidence/unproven.md`.

## Findings

### F1 — The upgrade note leaves out sessions that are open during the update

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: docs/REFERENCE.md:599, docs/ADR/ADR-026-shared-core-and-chain-interface.md:23
- **Detail**: Claude Code reads a plugin from a local directory in place and loads changes at the next session start or on `/reload-plugins` (https://code.claude.com/docs/en/plugin-marketplaces). After the update, an open session still calls `skills/10x-pipeline/scripts/step-guard.mjs`, which no longer exists. That hook has `onFailure: "block"`, so every Bash call in the session is blocked. The note covered only runs in progress, and the plan says that users do nothing. This follows from the documentation and the hook settings; it was not reproduced in a live session.
- **Fix**: Tell users of a local directory plugin to run `/reload-plugins` in open sessions or start new ones.
- **Decision**: APPLIED in commit 2609daa7

### F2 — The command for the prompt rule check names the wrong test set

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: docs/REFERENCE.md:273
- **Detail**: The text said that `node --test skills/10x-pipeline/test/*.test.mjs` checks the rule form and the router behavior. Sixteen router test files moved to `shared/test/`, so the command now covers less than the text says.
- **Fix**: Name `rules.test.mjs`, the file that checks the rule form, and drop the claim about the router.
- **Decision**: APPLIED in commit 2609daa7

### F3 — No guard test covers the forwarded publication command

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: shared/test/step-guard.test.mjs:82
- **Detail**: The move changed every publication case of the step guard test to the new paths. `skills/10x-pipeline/scripts/pr-comment.mjs` still works as a forwarder, so the guard must refuse it too. It does, because it matches the file name, but no test checked that.
- **Fix**: Add one denied case with the old path.
- **Decision**: APPLIED in commit 2609daa7

### F4 — Two test headers give the old script path

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: skills/10x-pipeline/test/open-pr.test.mjs:1, skills/10x-pipeline/test/pr-comment.test.mjs:1
- **Detail**: Both headers named `scripts/<name>.mjs`, which from their folder points at the 10x skill. The tests check the files in `shared/scripts/`.
- **Fix**: Name `shared/scripts/` in both headers.
- **Decision**: APPLIED in commit 2609daa7
