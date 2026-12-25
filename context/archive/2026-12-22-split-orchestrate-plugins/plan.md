# Shared Core File Move (Stage 1, Part 1 of the Plugin Split) Implementation Plan

## Overview

Move the router code that both chains use out of the 10x skill into `shared/`. The result is still one plugin with the same names, commands and routing. The change `chain-interface` then separates the two chains inside the code. Together they form stage 1 of issue #323.

## Current State Analysis

- The router lives in `skills/10x-pipeline/scripts/`, and the OpenSpec skill calls it from there (`skills/openspec-pipeline/SKILL.md:23-43`).
- The two chains import each other: `route.mjs:33`, `flow.mjs:14` and `isolation.mjs:14` import from `openspec.mjs`, and `openspec.mjs:5` imports from `state.mjs`.
- `state.mjs`, `steps.mjs` and `flow.mjs` each mix shared and 10x code. `preplan.mjs` is 10x only.
- Several scripts find the plugin root by a fixed folder depth, which changes with the move.
- There are 93 test files. 16 of them cover only shared code.

## Desired End State

- All router and runner scripts except `preplan.mjs` and `openspec.mjs` live in `shared/scripts/`, and Git keeps their history.
- Routing, output and halts are the same as at the baseline commit `3255a38f`.
- Users see no change. Commands, plugin name, policy file, run folders and documented script commands keep working.

### Key Discoveries:

- The owner squash-merges, and Git tracks a moved file only when its content stays mostly the same. The move therefore needs its own pull request, before the mixed files are split.
- The hook file list appears in three places that must agree: `hooks/hooks.json`, `guardRevision` in `claude-hook.mjs` and `hookFilesHash` in `isolation.mjs`.
- `docs/REFERENCE.md` and `README.md` document three scripts for use by hand: `claude-capture.mjs`, `route.mjs` and `pr-comment.mjs`. A small forwarder at the old path starts each of them (tested in a scratch folder on 2026-12-22).
- A file whose old path stays in use is not a plain rename for Git. For the three scripts with a forwarder, `git blame` shows the old history only with `-C -C`, and `git diff` pairs them only with `-B` (tested with `route.mjs`). All other moved scripts are plain renames.

## What We're NOT Doing

- No chain interface, no split of the mixed files, tests, policy, prompts or rules, and no import boundary test. That is the change `chain-interface`. Until then `shared/` still imports from both skill folders.
- No second plugin, built branch, build script or CI build job. That is stage 2.
- No rename of commands, plugin, repository, run folders, variables, branches or policy file, and no migration halts. That is stage 3.

## Implementation Approach

Move whole files with `git mv`, fix the paths, then update the documents. Both phases go into one pull request.

## Critical Implementation Details

- **Ordering:** no other pull request that touches the router, its tests or `policy.json` should merge between the start of this change and the merge of `chain-interface`. Such a change would conflict with the moves.
- **Commit types:** use `refactor`, `test`, `docs` or `chore`, never `feat`, `fix`, `perf` or `revert`, also for review fixes. The pull request title takes the highest type on the branch (`TYPE_RANK` in `open-pr.mjs`), and that title becomes the squash subject on `main`.
- **Running copy:** the plugin that drives a pipeline run is the main checkout or the installed copy, not the run worktree. Do not change files outside the run worktree.

## Phase 1: Move Shared Files and Fix Paths

### Overview

Create `shared/` and move whole files into it without changing logic. The mixed files move whole as well.

### Changes Required:

#### 1. Router and runner scripts

**File**: `skills/10x-pipeline/scripts/*.mjs` → `shared/scripts/*.mjs`

**Intent**: Move every script except `preplan.mjs` with `git mv`, so that the change `chain-interface` edits files that already sit in their final folder.

**Contract**: File names stay the same. `openspec.mjs` and `preplan.mjs` stay in their skill folders and import from `shared/scripts/`. `policy.json`, `codex-policy.json`, prompts and rules do not move in this phase.

#### 2. Folder roots

**File**: `shared/scripts/state.mjs`, `isolation.mjs`, `claude-hook.mjs`, `claude-capture.mjs`, `claude-capture-hook.mjs`, `run-identity.mjs`, `open-pr.mjs`, `init-usage.mjs`

**Intent**: Replace the roots that assume the old folder depth.

**Contract**: `state.mjs` exports the plugin root, and the 10x and OpenSpec skill folders derived from it. `guardRevision` and `hookFilesHash` list the new script paths. Both lists must change together with `hooks/hooks.json`, otherwise headless Claude steps are refused.

#### 3. Callers outside the scripts

**File**: `hooks/hooks.json`, `skills/10x-pipeline/SKILL.md`, `skills/openspec-pipeline/SKILL.md`, `skills/10x-pipeline/rules/top.md`, `tools/*.mjs`

**Intent**: Point every caller at `shared/scripts/`.

**Contract**: Both skills use `${CLAUDE_SKILL_DIR}/../../shared/scripts/<name>.mjs` under Claude and the same relative path from the loaded `SKILL.md` under Codex. The `## Anti-stall rules` sections of the two skills stay equal. In `top.md` only the path of `remove-tree.mjs` changes.

#### 4. Forwarders at the documented paths

**File**: `skills/10x-pipeline/scripts/claude-capture.mjs`, `route.mjs`, `pr-comment.mjs`

**Intent**: Keep the commands that the documentation gives users working until the breaking release in stage 3.

**Contract**: Each file starts its counterpart in `shared/scripts/` with the same arguments, output and exit code. It must set `process.argv[1]` before a dynamic import, because the targets run only when they are the entry point:

```js
process.argv[1] = fileURLToPath(new URL("../../../shared/scripts/route.mjs", import.meta.url));
await import(pathToFileURL(process.argv[1]));
```

#### 5. Shared tests and test tooling

**File**: `skills/10x-pipeline/test/` → `shared/test/`, `tools/test-shards.mjs`, `tools/test-durations.json`

**Intent**: Move the 16 test files that cover only shared code and the helpers they need. Fix only the paths and imports in all the others.

**Contract**: `PATTERNS` in `test-shards.mjs` includes `shared/test/*.test.mjs`, and the duration keys follow the moves. `SCAN_DIRS` in `no-recursive-delete.test.mjs` includes `shared`. The mixed and 10x test files stay in their folders, so `plan-rows.test.mjs`, which skips itself when its path stops resolving, is not affected. A new test covers the three forwarders.

Two guard tests list a script folder and would pass without checking the moved files: "the router scripts never mention AskUserQuestion" in `archive-gate.test.mjs` and "router scripts never call gh" in `pr-comment.test.mjs`. Both must scan `shared/scripts/` and the `scripts/` folders of both skills, and assert that they read `flow.mjs`. The scratch plugin copies in `agents.test.mjs`, `provenance.test.mjs`, `rule-levels.test.mjs` and `prepare-run.test.mjs` must also copy `shared/`.

### Success Criteria:

#### Automated Verification:

- The full suite passes, because the move touches every test file: `node --test --test-concurrency=2 shared/test/*.test.mjs skills/*/test/*.test.mjs tools/test/*.test.mjs`
- The suite reports no new skipped test compared with the baseline commit. Judge the run of the bullet above by its skip reasons, with no second run at the baseline: a platform, privilege, `GH_LIVE` or missing-CLI reason is expected; a skip caused by a missing file or folder (`no context/archive here` in `plan-rows.test.mjs`, the `existsSync` skip in `agents-md-no-imports.test.mjs`) fails the row
- Git pairs every moved script with its old path, the three with a forwarder as copies and the others as renames: `git diff -B -M --summary 3255a38f -- shared/scripts skills/10x-pipeline/scripts`
- The smoke check from `AGENTS.md` returns `action: "run"` for both chains through `shared/scripts/route.mjs`
- `node skills/10x-pipeline/scripts/claude-capture.mjs --versions` prints the supported version and exits 0

#### Manual Verification:

- A Claude Code session started with `--plugin-dir` on this checkout runs one 10x step and one OpenSpec step, and the hooks report no error

---

## Phase 2: Docs and ADR

### Overview

Describe the new layout and record the decision.

### Changes Required:

#### 1. Architecture decision

**File**: `docs/ADR/ADR-026-shared-core-and-chain-interface.md`, `docs/ADR/README.md`, `docs/ADR/ADR-013-openspec-pipeline.md`, `docs/ADR/ADR-023-layered-rules.md`

**Intent**: Record the shared folder, the chain interface that the change `chain-interface` adds, the three-stage delivery and the built branch chosen for stage 2.

**Contract**: ADR-026 supersedes the router location in ADR-013 D1 and, in part, ADR-013 Amendment 1 and ADR-023 D1 and D7. The two older ADRs get a pointer to it. ADR-013 D1 (no `chain` means `10x`), D2 and D3 stay in force, and ADR-026 says so.

#### 2. Repository guides

**File**: `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `docs/REFERENCE.md`, `openspec/config.yaml`, the `README.md` files of `test/`, `prompts/` and `rules/`

**Intent**: Replace the old script paths and describe `shared/`.

**Contract**: `AGENTS.md` stays within 12,288 bytes and gets new values for the hard rules on routing decisions, the commands, the import order and the layout. The new shared test folder has its own index. The full-suite commands in `AGENTS.md`, `CONTRIBUTING.md` and `openspec/config.yaml` add `shared/test/*.test.mjs`; without it they run fewer tests and report no error. `docs/REFERENCE.md` gets an upgrade note: a run that is in progress during the upgrade records provenance drift, and its headless Claude steps are refused because the hook files changed.

### Success Criteria:

#### Automated Verification:

- The document guards pass: `node --test tools/test/agents-md-size.test.mjs tools/test/agents-md-no-imports.test.mjs skills/10x-pipeline/test/no-recursive-delete.test.mjs`
- No current document outside `docs/ADR/`, `context/` and `CHANGELOG.md` gives an old script path, except where it describes the forwarders: every hit of `git grep -nE '(^|[^a-z/])scripts/|10x-pipeline/scripts|CLAUDE_SKILL_DIR\}/scripts' -- '*.md' '*.yaml' '*.json' ':!context' ':!docs/ADR' ':!CHANGELOG.md' ':!openspec/changes'` names `preplan.mjs`, describes a forwarder, or is the folder wording in `openspec/specs/openspec-project-config/spec.md`
- `node tools/commit-lint.mjs main..HEAD` exits 0, and no subject has the type `feat` or `fix`

#### Manual Verification:

- CI is green on the pull request, including all six test shards
- The first scheduled Live KPI run after the merge is green

---

## Testing Strategy

### Unit Tests:

- A new test for the three forwarders: arguments, output and exit code match the target script.

### Integration Tests:

- The existing suite drives the real router through the CLI. Apart from paths, imports and hash inputs, its assertions stay unchanged.

### Manual Testing Steps:

1. Start Claude Code with `--plugin-dir` on the checkout and run one step of `/agent-smith:10x-pipeline` on a small change in a scratch project.
2. Do the same with `/agent-smith:openspec-pipeline` on a small OpenSpec change.
3. Check that no hook reports an error.

## Migration Notes

- Users do nothing. The three forwarders stay until stage 3.
- Finish runs with headless Claude steps before upgrading. Their steps are refused afterwards because the hook files changed. This already happens with any release that changes those files.
- The commit types open no release. Release PR https://github.com/xycu/agent-smith/pull/328 (1.19.1) is merged as `36d42f23`, the base of this run branch, so the move ships in a later release. Outside `context/`, that commit changes only the version files and the changelog.
- To roll back, revert the squash commit. If `chain-interface` is merged too, revert that first. No stored data changes format.

## References

- Source issue: https://github.com/xycu/agent-smith/issues/323
- Related research: `context/changes/split-orchestrate-plugins/research.md`
- Next change: `context/changes/chain-interface/plan.md`
- Decisions that limit this change: `docs/ADR/ADR-013-openspec-pipeline.md`, `docs/ADR/ADR-023-layered-rules.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Move Shared Files and Fix Paths

#### Automated

- [x] 1.1 The full suite passes after the move — a5d2ba95
- [x] 1.2 No new skipped test compared with the baseline commit — a5d2ba95
- [x] 1.3 Git pairs every moved script with its old path — a5d2ba95
- [x] 1.4 The smoke check returns a step for both chains through `shared/scripts/route.mjs` — a5d2ba95
- [x] 1.5 The old `claude-capture.mjs` path prints the supported version and exits 0 — a5d2ba95

#### Manual

- [x] 1.6 A `--plugin-dir` session runs one step of each chain without a hook error — evidence: evidence/command-1.6-2.4-2.5-after-merge.md

### Phase 2: Docs and ADR

#### Automated

- [x] 2.1 The document guards pass — a5d2ba95
- [x] 2.2 No current document gives an old script path, except where it describes the forwarders — a5d2ba95
- [x] 2.3 Commit subjects pass the lint and hold no `feat` or `fix` — a5d2ba95

#### Manual

- [x] 2.4 CI is green on the pull request, including all six test shards — evidence: evidence/command-1.6-2.4-2.5-after-merge.md
- [x] 2.5 The first scheduled Live KPI run after the merge is green — evidence: evidence/command-1.6-2.4-2.5-after-merge.md
