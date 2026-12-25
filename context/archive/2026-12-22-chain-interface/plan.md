# Chain Interface and Layered Files (Stage 1, Part 2 of the Plugin Split) Implementation Plan

## Overview

Divide the tests, policy, prompts and rules by layer, and make the router reach each chain through one interface. The result is still one plugin with the same names, commands and routing. Together with `split-orchestrate-plugins`, this completes stage 1 of issue #323.

## Current State Analysis

The pull request of `split-orchestrate-plugins` is merged as `a5d2ba95` (https://github.com/xycu/agent-smith/pull/335). This plan was compared with that commit on 2026-12-23:

- The router and the runners live in `shared/scripts/`. The mixed files moved whole, so `shared/` still imports `preplan.mjs` and `openspec.mjs` from the skill folders.
- `state.mjs`, `steps.mjs` and `flow.mjs` each mix shared and 10x code.
- `policy.json` in the 10x skill mixes shared and 10x values inside `limits`, `escalation`, `rigor`, `complexity`, `prompts`, `agents` and `advisor`. Loading the policy needs the files of both skills.
- 17 test files sit in `shared/test/`. 16 of them test shared code. `forwarders.test.mjs` tests the three forwarders of the 10x skill.
- 42 other test files mix both chains or need both folders:
  - **Mixed, import the OpenSpec helpers (22):** accounting-readers, change-id, change-status, claude-runner, codex-chain, codex-runner, cost, init-permissions, init-usage, late-usage, neutral, pr-comment, pr-comment-flag, pr-comment-intent, prompt-handoff, providers, result-persist, route, rule-levels, run-lock, run-state, step-safety.
  - **Mixed, need both folders or chains (15):** agents, archive, archive-gate, claude-usage, helpers-env, host-integration, nested-subagents, no-recursive-delete, open-pr, policy-validate, prepare-run, prepare-run-timeout, provenance, rules, skill-loop.
  - **Mixed, in the OpenSpec folder (5):** openspec-archive, openspec-chain, openspec-isolation, openspec-readers, openspec-skill.
- Four helper files also serve both chains: `shared/test/codex-helpers.mjs`, which imports the OpenSpec helpers and reads the policy of both skills, and `claude-helpers.mjs`, `fake-claude.mjs` and `prepare-run-helpers.mjs` in the 10x test folder.
- `tools/live-kpi.mjs` imports `policy.json` and `codex-policy.json` from the 10x skill, and reads the model ladders from them.
- The OpenSpec `SKILL.md` and `prompts/README.md` point to `policy.json` and `rules/top.md` in the 10x skill.
- `AGENTS.md` is 12150 bytes, and its size test allows 12288.

The research, with line numbers from before the move, is `research.md` in the folder of `split-orchestrate-plugins`. That folder is in `context/changes/`, or in `context/archive/` once the change is archived.

## Desired End State

- `shared/` imports no chain. Each skill folder holds only its own chain and never imports the other.
- Each chain's `init` and `next` work in a copy of the plugin that lacks the other skill folder.
- For the same inputs, the router returns the same steps, models, efforts, limits and halts as at the baseline commit. The baseline is the commit of `main` that the run branch of this change starts from (`baseSha` in `agent-smith/meta.json`).
- Users see no change.

### Key Discoveries:

- `decide` and `decideOpenspec` already take nearly the same arguments, so one interface fits both.
- Shared `tierFor` calls the 10x `scoreShift` through `preplan.mjs`. An import search on the chain folders does not show this coupling.
- `next` in `route.mjs` runs 10x logic without a chain check.
- The baseline cannot be a commit from before stage 1. The change `newest-models` replaces the Codex model ladder and adds a field to the router's status output, so a comparison with an older commit reports differences that this change did not make.
- `deepMerge` replaces arrays. A shared policy file can therefore hold an empty default that the chain's file replaces.

## What We're NOT Doing

- No second plugin, built branch, build script or CI build job. That is stage 2.
- No rename, no migration halts and no separate policy override file for OpenSpec. That is stage 3. The three forwarders in `skills/10x-pipeline/scripts/` also stay until then.
- No change to how an override for a chain that is not installed is treated. It halts in validation as today, and users cannot reach that case while there is one plugin. Stage 3 decides it together with the separate override files.
- No new OpenSpec coverage for the areas tested only through 10x runs today (churn, coauthor, compare, isolation, override-json, rollback, stepcommit). Stage 2 needs it.
- No change to the five entry-point checks that fail through a symlink. The built branch ships real files, so stage 2 does not depend on them.
- No rewording of shared prompts and rules beyond file paths. `prompts/advisor.md` still names `/10x-goal-implement`.

## Implementation Approach

Divide the tests first, while the router is unchanged, and only then split policy and code. A test that fails after phase 1 therefore points at the router and not at the test move. The whole plan is one pull request.

Target layout:

```
shared/
  scripts/   route, state, steps, flow, isolation, chains (table and loader), runners, usage, capture, pr-*, prepare-run
  prompts/   worktree.md, advisor.md
  rules/     top.md
  policy.json, codex-policy.json
  test/
skills/10x-pipeline/       SKILL.md, policy.json, baseline-policy.json, prompts/, rules/, test/
  scripts/   chain.mjs, preplan.mjs, the 10x parts of state, steps and flow, and three forwarders
skills/openspec-pipeline/  SKILL.md, policy.json, prompts/, rules/, test/
  scripts/   chain.mjs, openspec.mjs
```

## Critical Implementation Details

- **Start condition:** the pull request of `newest-models` must be merged, because it edits the same router and test files. If `skills/10x-pipeline/codex-policy.json` still names a versioned `gpt-` model, stop: this plan does not apply yet. No other router change may merge until this one is in.
- **Recheck the file lists first.** The lists under Current State Analysis describe `a5d2ba95`. Before phase 1, compare them with the baseline commit, and place a new or changed test file by the same rules.
- **Missing `chain` in metadata means `10x`** (ADR-013 D1). A 10x `meta.json` must still carry no `chain` key.
- **Both chains stay known.** The checks for a name used by both chains (`storedChain`, the `init` collision check, `withPublicationLock`) must read the chain table and work when the other chain is not installed.

## Phase 1: Divide the Mixed Tests

### Overview

Split the mixed test files so that each test sits with the code it covers. The router does not change in this phase.

### Changes Required:

#### 1. Test fixtures per chain

**File**: `shared/test/helpers.mjs`, `shared/test/codex-helpers.mjs`, `shared/test/chains.mjs`, `skills/10x-pipeline/test/` (with `claude-helpers.mjs`, `fake-claude.mjs` and `prepare-run-helpers.mjs`), `skills/openspec-pipeline/test/`

**Intent**: Separate the neutral helpers (process, Git, files) from the helpers that build a 10x or an OpenSpec project.

**Contract**: Each chain exports a `fixture.mjs` with the same shape: chain id, a function that makes a project and a function that starts a run. `shared/test/chains.mjs` returns the fixtures of the chains whose folder exists. The OpenSpec helpers and tests no longer import from the 10x test folder. The four helper files that serve both chains sit in `shared/test/` and get the values of a chain, such as its first step, skill name and change folder, from the chain's fixture. `tools/test/live-kpi-workflow.test.mjs` uses `fake-claude.mjs` and follows its new path.

#### 2. Test files

**File**: the 42 mixed files listed under Current State Analysis, `shared/test/forwarders.test.mjs`, `shared/test/file-guard.test.mjs`

**Intent**: Place each test by what it asserts.

**Contract**: A test that needs one chain's steps or files goes to that chain's folder. A test in `shared/test/` gets its project only through `shared/test/chains.mjs`, runs for every installed chain and never skips itself because a chain is missing. The seven shared files that run only through 10x today (churn, coauthor, compare, isolation, override-json, rollback, stepcommit) are the exception: they ask for the 10x fixture by name, fail without it, and are marked in the index as open work for stage 2. `file-guard.test.mjs` gives its `preplan.mjs` cases to the 10x folder, and `forwarders.test.mjs` moves there whole. Assertions and test titles do not change, except that a title may gain the chain name.

#### 3. Test tooling

**File**: `tools/test-durations.json`, the `README.md` of each test folder

**Intent**: Keep the six CI shards balanced and the indexes correct.

**Contract**: Every test file has a duration key and an index row.

### Success Criteria:

#### Automated Verification:

- The full suite passes
- Every test title from before the phase still runs, checked by comparing the two title lists; the comparison is saved as `test-titles.md` in this change folder
- `git diff --stat` for the phase shows no change under `shared/scripts/` or `skills/*/scripts/`
- No file in `skills/10x-pipeline/test/` imports from `skills/openspec-pipeline/`, and none the other way round

---

## Phase 2: Split Policy, Prompts and Rules by Layer

### Overview

Give each layer its own policy, prompt and rule files. The merged result stays the same.

### Changes Required:

#### 1. Policy files

**File**: `shared/policy.json`, `shared/codex-policy.json`, `skills/10x-pipeline/policy.json`, `skills/openspec-pipeline/policy.json`

**Intent**: Move shared keys to `shared/`, and divide the seven mixed keys inside.

**Contract**: The merge order is shared, 10x, OpenSpec, project override. Where shared code reads a key that only a chain fills, such as `complexity.appliesTo`, the shared file holds an empty value of the same type. With both chains present, the merged policy is deep-equal to the one at the baseline commit, apart from prompt references that changed folder.

#### 2. Policy readers

**File**: `shared/scripts/state.mjs`, `run-identity.mjs`, `open-pr.mjs`, `tools/live-kpi.mjs`

**Intent**: Read the shared file plus the file of each installed chain.

**Contract**: An unreadable policy of an installed chain still halts. A missing chain folder does not. The three readers that bypass the merge (`providerLadder`, `churnExcludes`, `readCoAuthor`) read the shared file. `tools/live-kpi.mjs` takes the ladders from `shared/` and the step names from the chain files, and accepts the same records as before. When several values are invalid at once, the one reported first may differ from today.

#### 3. Prompts and rules

**File**: `shared/prompts/worktree.md`, `shared/prompts/advisor.md`, `shared/rules/top.md`, `shared/scripts/flow.mjs`, `isolation.mjs`, the `README.md` files of `prompts/` and `rules/`, both `SKILL.md` files, `AGENTS.md`, `README.md`, `docs/REFERENCE.md`, `docs/ADR/ADR-026-shared-core-and-chain-interface.md`

**Intent**: Move the three files that every chain uses.

**Contract**: `@prompts/<file>` resolves in the 10x skill first and then in `shared/`, so existing project overrides keep working. `@10x-pipeline/prompts/<file>` falls back to `shared/` in the same way, because an override may use that documented form for `worktree.md` or `advisor.md`. No file name may exist in both folders. The indexes, the Tuning section of both `SKILL.md` files, `AGENTS.md`, `README.md` and `docs/REFERENCE.md` name the new places. The OpenSpec skill files no longer point into the 10x skill. `checkRules` and `ruleFilesHash` cover `shared/rules/` and the installed chains. `top.md` changes only in file paths, if any test it names has moved. The rendered prompts are otherwise unchanged. An amendment to ADR-026 records that `top.md`, the two shared prompts and the shared policy now live in `shared/`, because ADR-026 says today that the router reads `top.md` from the skill directories.

#### 4. Tests that read the moved files

**File**: the tests and helpers in the three test folders, `tools/test-durations.json`, the `README.md` of each test folder

**Intent**: Keep the suite working with the new file places.

**Contract**: A plugin copy made by a test (for example `pluginCopy` in the `agents` and `provenance` tests, and the copy in the `prepare-run` test) takes all of `shared/` except its tests, not only `shared/scripts/`. Tests and helpers that read `codex-policy.json`, `rules/top.md`, `worktree.md`, `advisor.md` or a moved policy key by path follow the new place, and so does the assertion on the Tuning line in the `openspec-skill` test. Every new test file of this change, in this and later phases, has a duration key and an index row.

### Success Criteria:

#### Automated Verification:

- The policy and prompt tests pass: `node --test shared/test/*.test.mjs skills/*/test/*.test.mjs`
- A new test proves that no prompt file name exists in both `shared/prompts/` and `skills/10x-pipeline/prompts/`
- The merged policy equals the baseline policy when compared as JSON with sorted keys, apart from the listed prompt references
- `skills/10x-pipeline/policy.json` holds no key that the OpenSpec chain needs, proven by loading the policy without the 10x folder
- The Live KPI tool tests pass: `node --test tools/test/live-kpi*.test.mjs`

---

## Phase 3: Add the Chain Interface and the Boundary Test

### Overview

Replace the chain branches in the router with calls to one interface, and move the 10x code out of the shared files.

### Changes Required:

#### 1. Chain table and loader

**File**: `shared/scripts/chains.mjs`

**Intent**: Give shared code one place that knows both chains as data and loads the one a command needs.

**Contract**: The table holds, for each chain, its id, skill folder, live root, archive root and archive name rule. The loader imports `skills/<folder>/scripts/chain.mjs` at run time. Each entry point that needs a chain module (`route`, `prepare-run`, `open-pr`, `pr-comment`, `run-claude`, `run-codex`, `claude-usage`) awaits the loader once, before its first such call. The loader imports every installed chain, because the placeholder check reads the templates of both chains. Shared functions then get a module through a synchronous lookup, so `paths`, `validateAction` and the other synchronous callers stay synchronous. No shared module loads a chain at its top level. For a known chain whose folder is missing, it fails with a message that names the chain, and commands turn that into their usual halt or usage error. The module imports nothing from the other router modules.

#### 2. Chain modules

**File**: `skills/10x-pipeline/scripts/chain.mjs`, `skills/openspec-pipeline/scripts/chain.mjs`

**Intent**: Implement the interface once for each chain.

**Contract**: Both export the same members.

- Values: archive step name, identity file, files counted by `compare`, required CLI, prompt placeholders, owned steps (the predicate that `providersByStep` uses).
- Functions: `paths`, `changeProblem`, `initProblem`, `archivedInPlace`, `policyProblem`, `planSummary`, `decide`, `verifyStep`, `beforeStep`, `finalTemplate`, `promptVars`, `failedStepRecovery`, `tierShift`, `timedFiles`, `archivePath`, `archiveProblem`, `verifyArchive`, `doneFields`, `statusFields`, `reportSections`.

A chain that has nothing to add returns an empty value, so shared code needs no check for a missing member. `planSummary` also gives the plan paths that `measureRisk` reads. `policyProblem` holds the checks of keys that only one chain fills, such as `limits.maxPlanRevisions`, so the shared validation passes without that chain. A test compares the member lists of the two modules.

#### 3. 10x code

**File**: `shared/scripts/state.mjs`, `steps.mjs`, `flow.mjs`, `isolation.mjs`, `route.mjs` → `skills/10x-pipeline/scripts/`

**Intent**: Move the 10x functions to the 10x skill.

**Contract**: The functions to move, with their private helpers:

- From `state.mjs`: `readPlan`, `readReview`, `openFindingsConfig`, `openCounts`, `scoreConfig`, the 10x half of `paths`, `planFileTokens` and the plan paths that `measureRisk` reads. `openspecPaths` goes to the OpenSpec skill.
- From `steps.mjs`: everything except `tierFor`, `simpleSignal`, `effortFloorTier`, `firstAttemptDrop`, `render` and the shared placeholders. `simpleSignal` stops naming the step `plan`.
- From `flow.mjs`: `decide` and its helpers from `openOverTolerance` to `replanRecoveryProblem`, `reviewRecord`, `reviewProblem`, the 10x cases of `attachResult`, and `lessonLines`, `complexityLines`, `reviewLines` and `manualCheckLines` of the report.
- From `isolation.mjs`: `authorityLine`, `createdValue`, `legacyReviewProblem` and the review names in the time checks.
- From `route.mjs`: the 10x parts of `next` that run without a chain check (plan re-plan recovery, manual-verify template, review times, score advisory), and the plan fields of `compare` and `status`.

`tierFor` gets the score shift from `tierShift` and no longer imports `preplan.mjs`. Messages and halt texts stay the same.

#### 4. Remaining chain checks

**File**: `shared/scripts/` (`route`, `state`, `steps`, `flow`, `isolation`, `prepare-run`, `open-pr`, `pr-comment`, `pr-common`, `run-lock`, `runner-dispatch`, `run-claude`, `run-codex`, `claude-usage`, `init-usage`)

**Intent**: Replace comparisons with a chain name and typed-in chain folders by the table or the interface.

**Contract**: The `--chain` values and usage texts stay the same. `providersByStep` asks the chain which steps it owns instead of testing the `os-` prefix. `run-lock.mjs` takes the live folder of a chain from the table. `pr-comment.mjs` takes the archive folder in its hint from the table. The chain names in the placeholder tables of `steps.mjs` come from the chain modules.

#### 5. Boundary test

**File**: `tools/test/chain-boundary.test.mjs`, `docs/REFERENCE.md`, `AGENTS.md`

**Intent**: Stop new coupling, and document the new import rule.

**Contract**: The test reads static and dynamic imports. It fails when a file in `shared/scripts/` imports from `skills/`, or when one skill imports from the other. It also fails when a chain folder name appears in `shared/scripts/` outside `chains.mjs`. The loader in `chains.mjs` is the only exception. The folder name check ignores comments and the user-facing command names (`/agent-smith:<skill>`). `AGENTS.md` has about 140 bytes left under its limit, so move detail to a folder index or to `docs/REFERENCE.md` to make room for the import rule. Do not raise the limit.

### Success Criteria:

#### Automated Verification:

- The full suite passes without a changed assertion, apart from tests that import a moved function
- The boundary test passes: `node --test tools/test/chain-boundary.test.mjs`
- The boundary test fails when a chain import is added to a shared file, checked once by a temporary edit
- Both chain modules export the same members, proven by a test

---

## Phase 4: Prove One-Chain Runs and Unchanged Routing

### Overview

Show that each chain works without the other, and that routing matches the baseline.

### Changes Required:

#### 1. One-chain smoke test

**File**: `tools/test/one-chain.test.mjs`

**Intent**: Catch hidden reads across chains, such as policy, prompts, rules and hashes.

**Contract**: For each chain, the test copies the plugin without the other skill folder into a scratch folder and runs `init`, `next` and `status` there. It also runs `prepare-run.mjs` and then `init` in the run worktree with isolation on, because that is the default path. A command for the missing chain halts with the loader's message and writes nothing. An existing run folder of the missing chain still blocks the use of its name.

#### 2. Routing comparison

**File**: `context/changes/chain-interface/parity.mjs`, `parity.md`

**Intent**: Compare the real router output of the baseline and the new code once, as evidence for this change.

**Contract**: The script takes the paths of two checkouts and plays the same scripted runs against both. The runs cover both chains, every rigor level, failed steps and retries, every review verdict, a neutral retry, a spent budget and the archive step. The baseline checkout is an export of the baseline commit (`git archive`) in a scratch folder, which writes nothing under `.git/`. The script compares the router's JSON output, the run log and the merged policy after replacing times, commit ids, temporary folders and the changed file paths. The provenance hashes are left out, because the moved files change them. `parity.md` names the baseline commit and lists the runs, the result and every accepted difference. The script stays in the change folder and is not part of the suite.

### Success Criteria:

#### Automated Verification:

- The one-chain test passes for both chains: `node --test tools/test/one-chain.test.mjs`
- `parity.mjs` finds no difference between a checkout of the baseline commit and the new code, apart from those listed in its contract
- The full suite passes
- `node tools/commit-lint.mjs main..HEAD` exits 0, and no subject has the type `feat` or `fix`

#### Manual Verification:

- CI is green on the pull request, including all six test shards
- One real 10x run and one real OpenSpec run finish on the new code, with models and efforts as expected from the policy
- The first scheduled Live KPI run after the merge is green

---

## Testing Strategy

### Unit Tests:

- Chain table and loader: known chain, unknown chain, chain folder missing.
- Policy merge: both chains, each chain alone, unreadable file of an installed chain.
- Prompt lookup: file in the 10x skill, file in `shared/`, file in neither, for both the `@prompts/` and the `@10x-pipeline/prompts/` form.

### Integration Tests:

- The existing suite drives the real router through the CLI and is the main proof that behavior did not change.
- The one-chain test covers `init`, `next` and `status` for each chain alone.
- The routing comparison covers whole scripted runs against the baseline.

### Manual Testing Steps:

1. Make a scratch project for each chain with `node tools/live-kpi-fixture.mjs copy <chain> <directory>` and `seed <directory>`. Between the two commands, work in `<directory>/source`: add `context/foundation/agent-smith-policy.json` with `{ "isolation": { "require": false } }`, and for OpenSpec also run `openspec init --tools claude --profile custom` with the workflows `propose`, `apply` and `verify` enabled.
2. In each scratch repository, set `commit.gpgsign` to `false` in its local Git config.
3. Start Claude Code with `--plugin-dir` on the checkout and run `/agent-smith:10x-pipeline` in the first project and `/agent-smith:openspec-pipeline` in the second.
4. Compare the models and efforts in `status <id> --report` with the policy.

Steps 1 and 2 are needed on a computer where the Bash sandbox protects `.git/worktrees` and hides the commit signing key. The live check of `split-orchestrate-plugins` met both limits on 2026-12-23. These runs therefore do not cover the isolated path. The scheduled Live KPI run covers it after the merge, because that workflow runs only on `main`.

## Performance Considerations

The loader adds one import per command. The suite gets longer where shared tests now run for both chains, so check the shard times on the pull request and refresh `tools/test-durations.json` if one shard stands out.

## Migration Notes

- Users do nothing. The hook paths stay the same, so open Claude Code sessions need no reload for the hooks.
- A run that is in progress during the upgrade records provenance drift, because prompts, rules and policy files moved.
- The commit types open no release.
- To roll back, revert the squash commit of the pull request. No stored data changes format.

## References

- Source issue: https://github.com/xycu/agent-smith/issues/323
- Previous change with the research: `split-orchestrate-plugins`, merged as https://github.com/xycu/agent-smith/pull/335
- Decisions that limit this change: `docs/ADR/ADR-013-openspec-pipeline.md`, `docs/ADR/ADR-022-policy-validation-at-load.md`, `docs/ADR/ADR-023-layered-rules.md`, `docs/ADR/ADR-026-shared-core-and-chain-interface.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Divide the Mixed Tests

#### Automated

- [x] 1.1 The full suite passes after the division — 4fe15a66
- [x] 1.2 Every earlier test title still runs, with the comparison saved in `test-titles.md` — 4fe15a66
- [x] 1.3 No script changed in this phase — 4fe15a66
- [x] 1.4 Neither chain's tests import from the other chain — 4fe15a66

### Phase 2: Split Policy, Prompts and Rules by Layer

#### Automated

- [x] 2.1 The policy and prompt tests pass — 4fe15a66
- [x] 2.2 A test proves that no prompt file name exists in both folders — 4fe15a66
- [x] 2.3 The merged policy equals the baseline policy, apart from the listed prompt references — 4fe15a66
- [x] 2.4 The policy loads for OpenSpec without the 10x folder — 4fe15a66
- [x] 2.5 The Live KPI tool tests pass — 4fe15a66

### Phase 3: Add the Chain Interface and the Boundary Test

#### Automated

- [x] 3.1 The full suite passes without a changed assertion, apart from tests that import a moved function — 4fe15a66
- [x] 3.2 The boundary test passes — 4fe15a66
- [x] 3.3 The boundary test fails on a temporary chain import in a shared file — 4fe15a66
- [x] 3.4 A test proves that both chain modules export the same members — 4fe15a66

### Phase 4: Prove One-Chain Runs and Unchanged Routing

#### Automated

- [x] 4.1 The one-chain test passes for both chains — 4fe15a66
- [x] 4.2 The routing comparison finds no difference from the baseline, apart from the accepted ones — 4fe15a66
- [x] 4.3 The full suite passes on the final code — 4fe15a66
- [x] 4.4 Commit subjects pass the lint and hold no `feat` or `fix` — 4fe15a66

#### Manual

- [x] 4.5 CI is green on the pull request, including all six test shards — 4fe15a66
- [x] 4.6 One real run of each chain finishes with the expected models and efforts — 4fe15a66
- [x] 4.7 The first scheduled Live KPI run after the merge is green — evidence: https://github.com/xycu/agent-smith/actions/runs/51466142594 (weekly set for both chains on cfdf99f7, started by hand on 2026-12-24 in place of the scheduled run)
