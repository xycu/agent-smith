# Open PR Secret File Check Implementation Plan

## Overview

Add one file-name check to `open-pr.mjs`. When a new file has the name of an environment or key file, the script pushes nothing and names the file.

## Current State Analysis

`run` commits the leftovers with `git add -A` and pushes. Nothing looks at the file names. `swept` lists only the files of the leftover commit, and only after the push. The router commits each step with the same `git add -A`, so a secret file can also be in an earlier commit of the branch.

### Key Discoveries:

- `git log --diff-filter=A --name-only`, as the issue suggests, misses two cases. Rename detection hides a file that was renamed to a secret name, and a merge commit shows no files. `--no-renames` and `-c` cover them. With `-c`, a file that a merge took from the base is not reported.
- The user's git config can change that output: `log.showSignature` adds lines and `diff.relative` drops paths outside the run root. The call must turn both off.
- `countAhead` falls back to the local base branch when the remote has none. The push then also publishes the commits of that local branch.
- When no base is found, the script stops but prints a plain `git push` as `manual`.
- A file that is staged but not committed does not show as untracked. `git commit` still includes it.
- Both `SKILL.md` files print `Pull request: NOT pushed, <reason>. Branch <branch> is local only: <manual>`. Paths in `reason` therefore reach the final message, and the skills need no change.

## Desired End State

The script never pushes a branch with a commit that adds a file with a secret name, and never commits such a leftover file. The final message names the files and contains no push command. `.env.example`, `.env.sample` and `.env.template` are published as before.

## What We're NOT Doing

- No check of file contents. A key pasted into a source file still gets through.
- No check of the router's step commits. They stay local, and the script checks them before the push.
- No setting to change the names or to allow a file. The owner can publish a reviewed branch by hand.
- No block for a file that the base already has and the run only edits.
- No removal of the file from the worktree or the history. The script only reports it.

## Implementation Approach

Check the names in the status output before `git add -A`. After the leftover commit, check the history just before the push, so files that a commit hook added are also covered. Join both lists in one refusal. When the history cannot be read, do not push.

## Phase 1: Secret file check

### Overview

Tests first, then the script, then the documents.

### Changes Required:

#### 1. Tests

**File**: `shared/test/open-pr.test.mjs`

**Intent**: Cover every case of the issue and the cases under Key Discoveries, with fake values only.

**Contract**: A refusal means that the remote has no branch, `gh` was not called, `reason` names the files and `manual` holds no push command.

#### 2. Script

**File**: `shared/scripts/open-pr.mjs`

**Intent**: Refuse to commit or push files with a secret name.

**Contract**: The names are `.env`, `.env.*`, `*.pem`, `*.key`, `id_rsa*` and `id_ed25519*`, compared without case. The result keeps its shape: `pushed: false`, `reason: "possible secret files: <paths>"`, and `committed: false` with the same text in `commitError` when a leftover file matched.

#### 3. Documents

**File**: `docs/ADR/ADR-017-run-branch-always-pushed-for-review.md`, `docs/ADR/README.md`, `docs/REFERENCE.md`

**Intent**: Describe the check and its limits.

**Contract**: ADR-017 gets Amendment 4. The assumption about the only guard points to it.

### Success Criteria:

#### Automated Verification:

- The new refusal tests fail on the old script and pass on the new one
- The covering test files pass: the three `open-pr.test.mjs` files, `coauthor.test.mjs` and the skill tests
- ADR-017 and `docs/REFERENCE.md` describe the check

## References

- Issue: https://github.com/xycu/agent-smith/issues/352
- Decision record: `docs/ADR/ADR-017-run-branch-always-pushed-for-review.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Secret file check

#### Automated

- [x] 1.1 The new refusal tests fail on the old script and pass on the new one — ea5dfb44
- [x] 1.2 The covering test files pass — ea5dfb44
- [x] 1.3 ADR-017 and `docs/REFERENCE.md` describe the check — ea5dfb44
