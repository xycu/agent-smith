<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Orchestrate rename

- **Plan**: context/changes/orchestrate-rename/plan.md
- **Scope**: Phases 1 to 6 of 7
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-12-26
- **Verdict**: NEEDS ATTENTION before the fixes; every finding below is decided, and no finding is open
- **Findings**: 0 critical, 6 warnings, 4 observations

Two reviewers without knowledge of the implementation session read `v1.21.1..62e9fa4d`. One compared it with the plan. The other looked for defects and ran scenarios in scratch projects. The run was unattended, so the fixes were applied without a triage dialog.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | WARNING |

Success Criteria is a warning because rows 4.9, 5.3 and 6.3 are open: 4.9 needs a session with model access, 5.3 and 6.3 need the CI.

## Findings

### F1 — A new run could start on the unmerged work of a version 1 run and publish it

- **Severity**: WARNING
- **Impact**: MEDIUM
- **Dimension**: Safety & Quality
- **Location**: shared/scripts/prepare-run.mjs
- **Detail**: The setup knows a run worktree by the current branch prefix. From a linked worktree on `agent-smith/foo` it no longer refused another change. The new branch then held the commits of `foo`, and `open-pr.mjs` pushed them. Version 1.21.1 refuses this. Reproduced.
- **Fix**: Refuse in a linked worktree on a branch under `agent-smith/`, unless that is the configured prefix.
- **Decision**: FIXED, with a test for both chains

### F2 — The pull request could target a run branch of version 1

- **Severity**: WARNING
- **Impact**: LOW
- **Dimension**: Safety & Quality
- **Location**: shared/scripts/open-pr.mjs (`automaticBase`)
- **Detail**: Run branches are no automatic base. The exclusion knew only `orchestrate/`, so a pushed `agent-smith/old` on the same commit could win over the default branch. Reproduced.
- **Fix**: Exclude `agent-smith/` too.
- **Decision**: FIXED, with two test cases

### F3 — A file named `openspec` or `context` was reported as an old run

- **Severity**: WARNING
- **Impact**: LOW
- **Dimension**: Safety & Quality
- **Location**: shared/scripts/run-identity.mjs (`present`)
- **Detail**: `lstatSync` throws ENOTDIR when a parent is a file, and each error counted as an old run. Every change of such a project halted. Reproduced.
- **Fix**: ENOTDIR means that nothing is there. Other errors still halt.
- **Decision**: FIXED, with a test for both chains

### F4 — Archiving this change would turn the guard red

- **Severity**: WARNING
- **Impact**: LOW
- **Dimension**: Success Criteria
- **Location**: tools/test/old-names.test.mjs
- **Detail**: The guard rejects unused entries, and it listed single change folders. Moving one to the archive would fail the CI on `main` and block the next release. Reproduced.
- **Fix**: One entry for `context/changes/`.
- **Decision**: FIXED

### F5 — The two known limits of the setup were not documented

- **Severity**: WARNING
- **Impact**: LOW
- **Dimension**: Plan Adherence
- **Location**: README.md, docs/REFERENCE.md
- **Detail**: The plan wants both limits in the upgrade section: a branch that exists only on the remote, and a dropped custom prefix whose worktree is gone.
- **Fix**: State them in both documents.
- **Decision**: FIXED

### F6 — AGENTS.md described the old manifest contract

- **Severity**: WARNING
- **Impact**: LOW
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md
- **Detail**: It asked for one name and description in all three manifests. An agent that follows this breaks the version check.
- **Fix**: Describe the development identity and the catalog entries.
- **Decision**: FIXED

### F7 — The halt does not help when only a branch of an archived run is left

- **Severity**: OBSERVATION
- **Impact**: LOW
- **Dimension**: Safety & Quality
- **Location**: shared/scripts/chains.mjs (`oldRunHalt`)
- **Detail**: A reused change id halts on the leftover branch and the message says to archive the change.
- **Fix**: Explain it in the reference. The message names the branch, so its text stays as planned.
- **Decision**: FIXED in the reference

### F8 — The upgrade steps missed `agents.steps`

- **Severity**: OBSERVATION
- **Impact**: LOW
- **Dimension**: Plan Adherence
- **Location**: README.md
- **Detail**: A moved policy can name `agent-smith:step`, which no longer exists.
- **Fix**: Add it to step 4 and to the reference.
- **Decision**: FIXED

### F9 — Three stale sentences

- **Severity**: OBSERVATION
- **Impact**: LOW
- **Dimension**: Plan Adherence
- **Location**: docs/REFERENCE.md, skills/openspec-orchestrate/test/README.md, evidence/phase-4-acceptance.md
- **Detail**: `verify-archive` no longer halts on a broken policy file, two permission checks moved to `remove-tree.test.mjs`, and row 4.5 had no written evidence.
- **Fix**: Correct the sentences and record the validation.
- **Decision**: FIXED

### F10 — The guard allows slightly more than the plan names

- **Severity**: OBSERVATION
- **Impact**: LOW
- **Dimension**: Plan Adherence
- **Location**: tools/test/old-names.test.mjs
- **Detail**: It also allows the message about an interrupted old setup in `prepare-run.mjs`, links to the upgrade section and links into archives. The plan requires that message, and the links need the old text.
- **Fix**: None. This note records the difference.
- **Decision**: ACCEPTED

## Checked and clean

The halt has no bypass through `--chain`, nested projects, detached or missing worktrees or baseline branches. The step guard protects the old and the new refs for both plugins. The two plugins work side by side. A `plugins` branch with the old catalog name accepts the next build, tried with a simulated 2.0.0 in a scratch remote.
