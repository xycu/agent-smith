# Sandbox-safe commit proof Implementation Plan

## Overview

Change the fixture of `PERMISSION_PROBE` so that it needs only the permissions a real step commit needs. A committing step can then pass the headless Claude preflight with the Claude Code sandbox on.

## Current State Analysis

`run-claude.mjs` adds `PERMISSION_PROBE` when `required.mayCommit` is true. The probe test-writes the run root's Git directories, then builds a small repository in the change folder and commits in a linked worktree of it. The findings and the reproduction are in `change.md`.

### Key Discoveries:

- `shared/scripts/permission-probe.mjs`: `git init` creates `git-proof/.git`, whose `config` and `hooks/*` the sandbox denies. A commit writes neither.
- `shared/scripts/permission-probe.mjs`: the commits take signing from the global config, never from the run root.
- `shared/scripts/run-codex.mjs` runs the same source under `codex sandbox`.
- `skills/10x-pipeline/test/codex-runner.test.mjs` already runs the probe source directly.

## Desired End State

The probe passes in the sandbox when the run root's commits would pass, and fails when they would fail. The writes to the run root's Git directories are proved as before.

## What We're NOT Doing

- No `--no-gpg-sign`. With signing on and the key out of reach, the step's own commit fails too, so the refusal is correct.
- No change to the sandbox, its settings or the user's Git config.
- No new refusal text in `run-claude.mjs`.

## Implementation Approach

Keep the fixture's Git directory at `git-proof/repo` with `--separate-git-dir`. Read the run root's effective config and pass its signing keys to the fixture's commits.

## Phase 1: Probe and regression tests

### Overview

Tests first, then the probe.

### Changes Required:

#### 1. Regression tests

**File**: `skills/10x-pipeline/test/codex-runner.test.mjs`

**Intent**: Prove on every platform that the fixture leaves no `.git/config` and no `.git/hooks/*`, and that the commit proof follows the run root's signing config in both directions.

**Contract**: A `git` wrapper on `PATH` fails like the sandbox when a denied path appears in the scratch folder.

#### 2. Probe

**File**: `shared/scripts/permission-probe.mjs`

**Intent**: Move the fixture's Git directory out of a `.git` folder and copy the signing config.

**Contract**: Same arguments, same JSON output. Copied keys: `commit.gpgsign`, `user.signingkey`, `gpg.*`. A run root without such keys must not fail the probe.

### Success Criteria:

#### Automated Verification:

- The new tests fail on the old probe and pass on the new one
- The covering test files pass: `codex-runner.test.mjs` and `claude-runner.test.mjs` in both test folders

## Phase 2: Live proof and documentation

### Overview

Check both real sandboxes, run one real committing step, and document the behavior.

### Changes Required:

#### 1. Evidence

**File**: `context/changes/claude-sandbox-commit-proof/evidence/live-runs.md`

**Intent**: Record the commands and results of the live checks.

**Contract**: No tokens, keys or session identifiers.

#### 2. Reference

**File**: `docs/REFERENCE.md`

**Intent**: Say what the commit proof needs and what signing means inside the sandbox.

**Contract**: The headless Claude paragraph of the provider dispatch section.

### Success Criteria:

#### Automated Verification:

- A real headless `implement` or `os-apply` step returns `launched: true` and `completed: true` with the sandbox on
- The probe passes under `codex sandbox`
- `docs/REFERENCE.md` describes the behavior

## Testing Strategy

The wrapper test covers the denied paths without a sandbox, so it runs in CI on Linux. The live runs cover the real sandboxes.

## References

- Evidence of the fault: https://github.com/xycu/agent-smith/pull/345, `context/changes/two-plugins/evidence/command-live-runs.md`, section 5.6

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Probe and regression tests

#### Automated

- [x] 1.1 The new tests fail on the old probe and pass on the new one — 54e470bf
- [x] 1.2 The covering test files pass — 54e470bf

### Phase 2: Live proof and documentation

#### Automated

- [x] 2.1 A real headless `implement` or `os-apply` step returns `launched: true` and `completed: true` with the sandbox on — c2f2f32e
- [x] 2.2 The probe passes under `codex sandbox` — c2f2f32e
- [x] 2.3 `docs/REFERENCE.md` describes the behavior — c2f2f32e
