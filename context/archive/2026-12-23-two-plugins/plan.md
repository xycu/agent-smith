# Two Plugins From One Repository (Stage 2, Part 2 of the Plugin Split) Implementation Plan

## Overview

Build two complete, separately installable plugins from the one repository, `10x-orchestrate` and `openspec-orchestrate`. Test each from its built copy alone, publish both on a built branch with every release, and measure each chain weekly with only its own plugin. The plugin `agent-smith` on `main` stays as it is until stage 3.

## Current State Analysis

This plan starts from `main` with `plugin-identity` merged. Line numbers are from `4fe15a66`, so check them again before phase 1. The research is `context/changes/two-plugins/research.md`.

- A plugin folder that keeps the repository layout needs no path changes. A trial build installed on Claude Code and Codex under the final names, and the installed files equaled the build.
- After `plugin-identity`, the scripts take the plugin name from the manifest. Markdown and JSON files still spell `agent-smith:` names.
- From the trial copies, 20 of 1,850 tests failed for 10x and 10 of 696 for OpenSpec. `plugin-identity` fixes seven of the OpenSpec failures. The rest need files that a plugin does not ship, such as ADRs, `AGENTS.md`, `marketplace.json` or `tools/commit-lint.mjs`.
- `.github/workflows/release.yml` runs release-please after a green CI run of `main`. It makes the tag and the GitHub Release and does nothing after that.
- Live KPI loads the repository itself as the plugin (`tools/live-kpi-run.mjs:12,241`) and measures the combined plugin.

## Desired End State

- `node tools/build-plugins.mjs <folder>` writes a marketplace with both plugins, all as real files with the version of the repository.
- Every pull request builds both plugins and runs the tests of each from its own copy.
- The branch `plugins` holds the build of the latest release. Both plugins install from it on Claude Code and on Codex, each without the other.
- The weekly Live KPI run measures each chain with only its own plugin.
- Someone who installs `agent-smith` from `main` sees no difference. The documentation for users does not announce the new plugins yet.

### Key Discoveries:

- A plugin with a `version` reaches its users only when that version changes. Two different builds with one version would leave users on the older one.
- A release made with `GITHUB_TOKEN` starts no other workflow. The publishing job therefore has to belong to the release workflow itself. release-please returns `release_created` and `tag_name` for it.
- `tools/workflow-pins.mjs:98` accepts a local reusable workflow.
- `tools/live-kpi-history.mjs` shows how this repository adds commits to a bot branch without force.
- Codex drops symlinks, so the build must contain real files. `.codex-plugin/plugin.json` needs `"hooks": {}`, or Codex falls back to `hooks/hooks.json`.
- The tests of both copies take about 3,300 seconds. One runner cannot finish them within the 15-minute limit of a CI job.

## What We're NOT Doing

- No new skill, command or repository names, and no renamed run folders, branches, refs, policy file or markers. The commands of the new plugins are `/10x-orchestrate:10x-pipeline` and `/openspec-orchestrate:openspec-pipeline`. Stage 3 decides the rest.
- No migration halts, no separate OpenSpec policy file and no breaking release. Those are stage 3.
- No change to the plugin or the marketplace on `main`, and no removal of the three forwarders in the 10x skill.
- No announcement in the `README.md` of `main`.
- No second version. Both plugins always carry the version of the repository.
- No division of `docs/REFERENCE.md`. Each plugin ships the whole file.
- No removal of today's test suite. The overlap with the built copies goes away in stage 3.
- No Live KPI run of the combined plugin any more.

## Implementation Approach

The build script comes first, because the CI, the publishing and Live KPI all use it. The CI then proves the copies, and only a proven build gets published. The owner starts the first publication by hand after the merge. Later ones follow each release.

The whole plan is one pull request.

Layout of the built branch:

```
.claude-plugin/marketplace.json     name agent-smith-plugins, relative sources
README.md
plugins/
  10x-orchestrate/        manifests, hooks, agents/step.md, agents/score.md, shared/, skills/10x-pipeline/, docs/REFERENCE.md, LICENSE, README.md
  openspec-orchestrate/   manifests, hooks, agents/step.md, shared/, skills/openspec-pipeline/, docs/REFERENCE.md, LICENSE, README.md
```

## Critical Implementation Details

- **One version, one content**: the publishing script refuses a build whose version is already on the branch with different files, and a build with a lower version. A faulty build is therefore repaired by a new release, never by publishing the same version again.
- **First publication**: tags from before this change contain no build script. The first build comes from `main` by a manual start, not from an old tag.

## Phase 1: Build Script

### Overview

One command assembles both plugins and checks the result.

### Changes Required:

#### 1. Build

**File**: `tools/build-plugins.mjs` (new)

**Intent**: Assemble each plugin from the shared files and its skill as an install would receive it.

**Contract**: `node tools/build-plugins.mjs <folder> [--with-tests]`. It writes the layout above into a folder that is missing or empty, and refuses any other. One table in the script holds the name, skill, agents, description and keywords of each plugin. It copies tracked files only, as regular files. Without `--with-tests` no `test/` folder is copied. `--with-tests` adds `shared/test/` and the test folder of the plugin's skill. Exit code 0 on success, 1 on a failed check, 2 on wrong usage.

#### 2. Manifests, marketplace and README

**File**: `tools/build-plugins.mjs`

**Intent**: Give each plugin its own identity with one common version.

**Contract**: Both `plugin.json` files start from those of the repository, with the plugin's name, display name, description and keywords. The version comes from `.claude-plugin/plugin.json` of the repository. The Codex manifest keeps `"hooks": {}`. The marketplace is called `agent-smith-plugins`, because users already have one called `agent-smith`. Its entries carry relative sources and no version. Each README names the install commands for Claude Code and Codex, the pipeline command, the source repository, and says that the plugin is a preview until stage 3.

#### 3. Names in Markdown and JSON

**File**: `tools/build-plugins.mjs`

**Intent**: Replace the literal plugin names that `plugin-identity` left in Markdown and JSON.

**Contract**: In `.md` and `.json` files, `agent-smith:step` gets the name of the own plugin, `agent-smith:score` gets `10x-orchestrate:score` in both plugins because only that plugin has the agent, and the two pipeline commands get the name of the plugin that owns the command. After that, the build fails when any file still contains one of these literals. It never changes a script. Test files are outside both the replacement and the check.

#### 4. Check of the result

**File**: `tools/build-plugins.mjs`, `tools/test/build-plugins.test.mjs` (new), `tools/test/one-chain.test.mjs`

**Intent**: Catch a broken build before a user does.

**Contract**: The build checks that no symlink is present, that versions and descriptions agree, that every path in the manifests and in `hooks/hooks.json` exists and that no file of the other skill is present. `one-chain.test.mjs` uses the real build instead of its own `install` function.

### Success Criteria:

#### Automated Verification:

- Full test suite passes
- `node --test tools/test/build-plugins.test.mjs tools/test/one-chain.test.mjs` passes
- A leftover `agent-smith:step` in a shipped file fails the build, proven by a test
- Two builds of one commit are identical
- `claude plugin validate` passes for the marketplace and for both plugins

---

## Phase 2: CI From the Built Copies

### Overview

Every pull request builds both plugins and runs the tests of each without the rest of the repository.

### Changes Required:

#### 1. Checks of repository files

**File**: `shared/test/codex-rules.test.mjs`, `shared/test/step-safety-cases.mjs`, in `skills/10x-pipeline/test/`: `advisor`, `agents`, `claude-runner`, `host-integration`, `nested-subagents`, `no-recursive-delete`, `open-pr`, `pr-comment`, `prompt-handoff`, `rules` and `skill-loop`; `skills/openspec-pipeline/test/openspec-skill.test.mjs`; new or existing files in `tools/test/`

**Intent**: Let a plugin's tests depend only on files that the plugin ships.

**Contract**: Cases that read ADRs, `AGENTS.md`, the root `README.md`, `marketplace.json`, `.claude/settings.json`, `.codex/` or `tools/` move to `tools/test/`. Cases about shipped files stay. The build renames the plugin in Markdown and JSON but not in test files, so a test that expects `agent-smith:step`, `agent-smith:score` or a pipeline command from a shipped file, or from router output made from one, builds it from `pluginName` of `shared/test/helpers.mjs`. In the repository the same test still expects `agent-smith`. `prompt-handoff` records the Git revision only when there is one. `no-recursive-delete.test.mjs` keeps its place, because `AGENTS.md` names it. Four of these files fail as a whole today, so run the copy again after each fix and move what appears then. No assertion gets lost.

#### 2. Shards for a built copy

**File**: `tools/test-shards.mjs`, `tools/test/test-shards.test.mjs`

**Intent**: Run the tests of a copy with the existing shard logic.

**Contract**: An optional `--root <folder>` selects the copy. The paths inside a copy equal those of the repository, so `tools/test-durations.json` applies unchanged. Without the option nothing changes.

#### 3. CI job

**File**: `.github/workflows/ci.yml`, `tools/test/ci-runner.test.mjs`

**Intent**: Prove on every pull request that each plugin works alone.

**Contract**: A new job `plugins` with six matrix entries: four shards for 10x and two for OpenSpec. Each builds with `--with-tests` into the temporary folder of the runner and runs its shard there. It uses the same runner rule, root refusal, time limit and pinned actions as the job `test`. The OpenSpec entries install the pinned OpenSpec CLI. `release.yml` waits for the whole CI run, so a failing copy also stops a release.

### Success Criteria:

#### Automated Verification:

- Full test suite passes
- All tests of the 10x copy pass without a checkout around it
- All tests of the OpenSpec copy pass without a checkout around it
- Every test title from before the phase still runs somewhere, checked by comparing the title lists
- `node tools/workflow-pins.mjs` finds no unpinned action

#### Manual Verification:

- The new CI job is green on the pull request and each of its entries stays below 15 minutes

---

## Phase 3: Publish on Release

### Overview

Each release puts the build of its tag on the branch `plugins`.

### Changes Required:

#### 1. Publishing script

**File**: `tools/publish-plugins.mjs` (new), `tools/test/publish-plugins.test.mjs` (new)

**Intent**: Add a build to the branch without ever rewriting it.

**Contract**: `node tools/publish-plugins.mjs <build folder>` makes one commit whose files are exactly the build and whose parent is the current tip of `plugins`. The first commit has no parent. It pushes without force and tries again when the tip has moved. The subject is `chore(plugins): build v<version>` and the body names the source commit. The same files as on the tip mean success without a commit. The same version with other files, or a lower version, is an error. A commit on an existing branch is made only when the source commit carries the tag `v<version>`, so content that was never released cannot reach the branch; only the first commit may come from an untagged `main`. The tests use a local bare repository.

#### 2. Workflow

**File**: `.github/workflows/publish-plugins.yml` (new), `.github/workflows/release.yml`, `tools/test/release-gate.test.mjs`

**Intent**: Publish after each release, and by hand when needed.

**Contract**: `publish-plugins.yml` builds and publishes. It starts from `release.yml` with the new tag as input, or by hand from `main` with an optional tag. It builds the tag when one is given and `main` otherwise, and its checkout fetches the tags. A failed publication after a release is repaired by running the failed job again or by a start by hand with that tag. In `release.yml` the existing job passes on `release_created` and `tag_name`, and a second job calls the workflow only when a release was made. Only one publication runs at a time and none is cancelled. The only permission is `contents: write`, and the job runs on `ubuntu-latest`, as `release.yml` does, because it holds a write token (ADR-020). The trigger and the conditions of the release job stay unchanged, and the test covers both jobs.

### Success Criteria:

#### Automated Verification:

- Full test suite passes
- `node --test tools/test/publish-plugins.test.mjs tools/test/release-gate.test.mjs` passes
- Tests prove the first publication, an update, an unchanged build, a refused version and a moved tip
- `node tools/workflow-pins.mjs` finds no unpinned action

#### Manual Verification:

- After the merge, the manual start on `main` creates the branch `plugins`, and a second start adds no commit
- The first release after the merge updates the branch from its tag

---

## Phase 4: Live KPI per Plugin

### Overview

The weekly run measures each chain with only its own plugin.

### Changes Required:

#### 1. Measurement

**File**: `tools/live-kpi-run.mjs`, `tools/test/live-kpi-workflow.test.mjs`

**Intent**: Measure what users of the new plugins will run.

**Contract**: The `measure` command builds the plugins into a temporary folder and uses the one of the measured chain for `--plugin-dir`, for the `status` command and for the pipeline command in the prompt. The fixture, the acceptance check and the Codex rules still come from the repository. A failed build counts as a setup failure, before any billed model call. The record format and the workflow inputs do not change.

#### 2. Records

**File**: `docs/ADR/ADR-025-hosted-live-kpi-runs.md`

**Intent**: Say from when on the numbers describe the separate plugins.

**Contract**: A new amendment: what is measured, the source commit from which it applies, and that the combined plugin gets no weekly run any more.

### Success Criteria:

#### Automated Verification:

- Full test suite passes
- `node --test tools/test/live-kpi*.test.mjs` passes with the plugin and the command of each chain
- A failed build stops the measurement before the model starts, proven by a test

#### Manual Verification:

- After the merge, a dry run passes for both chains
- After the merge, one real run per chain in `claude` mode ends with `acceptance: pass`

---

## Phase 5: Acceptance and Records

### Overview

Real installs and full runs with one plugin each, and the documents that go with them.

### Changes Required:

#### 1. Records

**File**: `docs/ADR/ADR-026-shared-core-and-chain-interface.md`, `docs/ADR/ADR-008-release-packaging-and-semver.md`, `docs/ADR/README.md`

**Intent**: Record how the plugins are built, named, versioned and published.

**Contract**: ADR-026 gets an amendment with the plugin names, the layout, the marketplace name, the rule for names in Markdown and JSON, and what is left for stage 3. ADR-008 gets an amendment with the built branch, the common version, the rule of one content per version, and the repair by a new release.

#### 2. Guides

**File**: `AGENTS.md`, `skills/10x-pipeline/test/README.md`, `shared/test/README.md`, `tools/test-durations.json`

**Intent**: Tell contributors about the two new tools, the new workflow and the moved tests.

**Contract**: `AGENTS.md` names both tools and the branch `plugins` in one line each. It has only 183 bytes left, so shorten other text without losing a rule. Moved and new test files get their rows and durations.

#### 3. Acceptance notes

**File**: `context/changes/two-plugins/acceptance.md` (new)

**Intent**: Keep the evidence of the real runs.

**Contract**: For each check below: date, tool versions, source commit, result and the path or link of the run report. Before the merge, the plugins come from a local build. After it, they come from the branch `plugins`.

### Success Criteria:

#### Automated Verification:

- Full test suite passes, including the size limit of `AGENTS.md`
- `node tools/version-check.mjs` passes and no version field was edited by hand

#### Manual Verification:

- Before the merge, a full 10x run on Claude Code ends as done with only `10x-orchestrate` enabled
- Before the merge, a full OpenSpec run on Claude Code ends as done with only `openspec-orchestrate` enabled
- Before the merge, a run hosted by Codex starts and completes its first step with each plugin alone
- Before the merge, a headless Claude step of each plugin completes while the other plugin is installed and enabled
- After the merge, both plugins install from the branch `plugins` on Claude Code and on Codex

---

## Testing Strategy

### Unit Tests:

- The build: refused target folder, missing file, leftover name, wrong version, symlink, file of the other skill.
- Publishing against a local bare repository, including a tip that moves during the push.

### Integration Tests:

- The whole test set of each plugin from its own copy.
- `one-chain.test.mjs` on the real build.
- The Live KPI measurement with the fake CLIs.

### Manual Testing Steps:

1. Build both plugins into a scratch folder and add it as a local marketplace on Claude Code and on Codex.
2. Disable `agent-smith` for the test sessions, so that only the tested plugin is active.
3. Run each chain once from start to end in a scratch repository with isolation on.
4. Enable both new plugins and run one step as headless Claude for each.
5. After the merge, start the publishing workflow by hand and repeat the install from the branch.

## Performance Considerations

The tests of the built copies add about 3,300 seconds of test time. With today's suite the six runners have about 5,900 seconds of tests per CI run, or roughly eight to nine minutes instead of four. The user accepted this for the time until stage 3.

## Migration Notes

- **Order**: `plugin-identity` merges first. The Live KPI gate is resolved manually by the owner on 2026-12-24: Live KPI run 51466142594 on `cfdf99f7`, which holds all of stage 1, passed for both chains.
- **Users**: nobody has to change anything. `agent-smith` and the new plugins can be installed together, because their names and session variables differ. A run started with one plugin should be finished with the same one.
- **Release**: the commits use `build`, `ci`, `test`, `refactor` and `docs`, so this change opens no release on its own. Check the title of the pull request before the merge.
- **Rollback**: revert the squash commit. The branch `plugins` then keeps its last build. Nothing on `main` reads it. Deleting it is the owner's decision.

## References

- Research: `context/changes/two-plugins/research.md`
- First change of stage 2: `context/archive/2026-12-23-plugin-identity/plan.md`
- Stage 1: `context/changes/split-orchestrate-plugins/`, `context/changes/chain-interface/`
- Issue: https://github.com/xycu/agent-smith/issues/323
- Installing plugins from a marketplace: https://code.claude.com/docs/en/plugins/host-marketplace

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Build Script

#### Automated

- [x] 1.1 Full test suite passes — 79e2a8e4
- [x] 1.2 The build test and the one-chain test pass — 79e2a8e4
- [x] 1.3 A leftover agent-smith:step in a shipped file fails the build, proven by a test — 79e2a8e4
- [x] 1.4 Two builds of one commit are identical — 79e2a8e4
- [x] 1.5 claude plugin validate passes for the marketplace and for both plugins — 79e2a8e4

### Phase 2: CI From the Built Copies

#### Automated

- [x] 2.1 Full test suite passes — 79e2a8e4
- [x] 2.2 All tests of the 10x copy pass without a checkout around it — 79e2a8e4
- [x] 2.3 All tests of the OpenSpec copy pass without a checkout around it — 79e2a8e4
- [x] 2.4 Every test title from before the phase still runs somewhere — 79e2a8e4
- [x] 2.6 The pin check finds no unpinned action — 79e2a8e4

#### Manual

- [x] 2.5 The new CI job is green on the pull request and each entry stays below 15 minutes — evidence: evidence/command-live-runs.md

### Phase 3: Publish on Release

#### Automated

- [x] 3.1 Full test suite passes — 79e2a8e4
- [x] 3.2 The publishing test and the release gate test pass — 79e2a8e4
- [x] 3.3 Tests prove the first publication, an update, an unchanged build, a refused version and a moved tip — 79e2a8e4
- [x] 3.4 The pin check finds no unpinned action — 79e2a8e4

#### Manual

- [x] 3.5 After the merge, the manual start creates the branch plugins, and a second start adds no commit — evidence: evidence/command-after-merge.md
- [x] 3.6 The first release after the merge updates the branch from its tag — evidence: evidence/command-after-merge.md

### Phase 4: Live KPI per Plugin

#### Automated

- [x] 4.1 Full test suite passes — 79e2a8e4
- [x] 4.2 The Live KPI tests pass with the plugin and the command of each chain — 79e2a8e4
- [x] 4.3 A failed build stops the measurement before the model starts, proven by a test — 79e2a8e4

#### Manual

- [x] 4.4 After the merge, a dry run passes for both chains — evidence: evidence/command-after-merge.md
- [x] 4.5 After the merge, one real run per chain in claude mode ends with acceptance: pass — evidence: evidence/command-after-merge.md

### Phase 5: Acceptance and Records

#### Automated

- [x] 5.1 Full test suite passes, including the size limit of AGENTS.md — 79e2a8e4
- [x] 5.2 The version check passes and no version field was edited by hand — 79e2a8e4

#### Manual

- [x] 5.3 Before the merge, a full 10x run on Claude Code ends as done with only 10x-orchestrate enabled — evidence: evidence/command-live-runs.md
- [x] 5.4 Before the merge, a full OpenSpec run on Claude Code ends as done with only openspec-orchestrate enabled — evidence: evidence/command-live-runs.md
- [x] 5.5 Before the merge, a run hosted by Codex starts and completes its first step with each plugin alone — evidence: evidence/command-live-runs.md
- [x] 5.6 Before the merge, a headless Claude step of each plugin completes while the other is installed and enabled — evidence: evidence/command-live-runs.md
- [x] 5.7 After the merge, both plugins install from the branch plugins on Claude Code and on Codex — evidence: evidence/command-after-merge.md
