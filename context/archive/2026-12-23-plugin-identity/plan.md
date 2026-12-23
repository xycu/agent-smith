# Plugin Identity (Stage 2, Part 1 of the Plugin Split) Implementation Plan

## Overview

Make the plugin read its own name at run time and derive its session variables from it, so that two differently named copies can be installed side by side without affecting each other. Extend the tests that run only through the 10x chain to OpenSpec. The result is still the one plugin `agent-smith`, with the same names, commands and routing. `two-plugins` then builds two plugins from this state.

## Current State Analysis

The base is `main` at `4fe15a66`, after stage 1. Line numbers are from that commit. The research for both changes of stage 2 is `context/changes/two-plugins/research.md`.

- The name `agent-smith` is fixed in the hooks, the step guard, the headless runner, the dispatch of the guarded agent and four command texts.
- The session variables `AGENT_SMITH_CLAUDE_SESSION`, `_AGENT`, `_COMMIT` and `_CAPTURE` are the same in every copy. Claude Code runs the hooks of all enabled plugins, also in headless runs. A trial with two copies that share the variables ended with the second guard denying every Bash call of the first plugin's step.
- With own names and own variables, the same trial gave the right result: the own guard denied `git push`, and the other plugin stayed silent.
- Seven files in `shared/test/` hold 143 cases that run only through the 10x chain: churn, coauthor, compare, isolation, override-json, rollback and stepcommit. They fail in a copy without the 10x skill.

## Desired End State

- A copy of the plugin with another name in its manifests guards its own steps, ignores the steps of other plugins and completes a headless run while they are enabled.
- Until the build of `two-plugins`, text in Markdown and JSON still names `agent-smith:` agents, for example the delegation rule in `shared/rules/top.md` and the `score` entry of the 10x policy. In a renamed copy made from this change, steps that delegate or use restricted agents are therefore not yet covered.
- For the name `agent-smith`, every output of the router, the hooks and the runners is the same as before this change, apart from the recorded hook and provenance hashes.
- The seven files run every case that applies to OpenSpec for both chains. Cases that depend on 10x steps or files live in the 10x test folder.
- Users see no change.

### Key Discoveries:

- `shared/scripts/step-guard.mjs:6` holds the agent name as a constant, and `isGuarded` (`:658`) ignores every other agent. A wrong name there switches the guard off without an error.
- `shared/scripts/step-guard.mjs` has no imports today. An error in an imported module would end the process before its own error handling, which exits with code 2.
- `shared/scripts/isolation.mjs:83` and `guardRevision` in `shared/scripts/claude-hook.mjs:10` list the same hook files. A file that the hooks import belongs in both lists.
- `shared/test/step-guard.test.mjs:587` fails when the source of the guard holds `import` or `require`. The test at `:498` copies the hook scripts into a scratch plugin without `plugin.json`.
- A plugin name may start with a digit, a variable name may not. `dash` and `zsh` drop such a variable.
- The OpenSpec chain has no plan for the router to measure, so churn never changes its route. Only the read-only `risk` command applies to both chains.

## What We're NOT Doing

- No second plugin, build script, built branch, CI job or Live KPI change. That is `two-plugins`.
- No new names for commands, skills, the plugin `agent-smith` or the repository, and no migration halts. That is stage 3.
- No change to names that are not the plugin name: the run folder `agent-smith/`, the branch prefix, `refs/agent-smith/`, `agent-smith-policy.json`, the pull request markers, commit subjects, lock names and the receipt words `agent-smith-hook` and `agent-smith-bash`. The receipts need no change, because a hook writes one only for its own session variables.
- No run-time name in Markdown or JSON files. `SKILL.md`, `shared/rules/top.md`, `docs/REFERENCE.md` and the `score` entry of the 10x policy keep the literal `agent-smith:` names. The build of `two-plugins` replaces them and fails on any that remain.
- No change to the strict checks of the headless runner. It still stops when any enabled plugin fails to load or any hook fails.

## Implementation Approach

One small module owns the plugin name and everything derived from it. The code reads the name from `.claude-plugin/plugin.json` when it runs, so no build step can leave a wrong name in the guard. The tests take the name from the same place, so they pass in a renamed copy as well. The hook separation is then proven with two real copies before anything is published. The OpenSpec coverage comes last because it does not depend on the first two phases.

The whole plan is one pull request.

## Critical Implementation Details

- **Fail closed**: when the manifest is missing, unreadable or holds an invalid name, `step-guard.mjs` and `claude-hook.mjs` must exit with code 2. An error thrown while a module loads would bypass their error handling, so the name has to be read inside it.
- **Two lists together**: add the new module to `hookFilesHash` and `guardRevision` in the same commit. Otherwise a headless step could run with a guard from another revision.

## Phase 1: Read the Plugin Name From the Manifest

### Overview

One module supplies the name. Hooks, guard, runner, dispatch and command texts use it.

### Changes Required:

#### 1. Identity module

**File**: `shared/scripts/plugin-identity.mjs` (new)

**Intent**: Own the plugin name and the values derived from it, so no other file spells them.

**Contract**: Reads `name` from `.claude-plugin/plugin.json` of its own plugin folder and accepts only lowercase letters, digits and single hyphens. Supplies the step agent (`<name>:step`), the score agent (`<name>:score`) and the command of a skill (`/<name>:<skill>`). Throws a clear error on a missing or invalid manifest. Reads when asked, not when the module loads, so a scratch copy without a manifest can still load the scripts that import it. Uses only `node:` modules and imports nothing from the plugin.

#### 2. Hooks and step guard

**File**: `shared/scripts/step-guard.mjs`, `shared/scripts/claude-hook.mjs`

**Intent**: Guard and record the agents of the own plugin only.

**Contract**: The fixed agent names go away. Every failure to read the name exits with code 2. The guard loads the identity module with `await import("./plugin-identity.mjs")` inside its own `try`, so a broken module also exits with code 2. `guardRevision` also covers the new module.

#### 3. Runner, dispatch and command texts

**File**: `shared/scripts/run-claude.mjs`, `shared/scripts/flow.mjs`, `shared/scripts/init-usage.mjs`, `skills/10x-pipeline/scripts/flow.mjs`, `skills/openspec-pipeline/scripts/openspec.mjs`

**Intent**: Dispatch, verify and name the own plugin.

**Contract**: The agent checks, the check of the loaded plugin, `dispatchAgent`, the halt texts with a command and the two "installed agent-smith plugin" messages use the identity module. The texts stay byte-identical for the name `agent-smith`.

#### 4. Provenance

**File**: `shared/scripts/isolation.mjs`, `docs/REFERENCE.md`, `skills/10x-pipeline/test/provenance.test.mjs`

**Intent**: Record a change of the identity module as a change of the hooks.

**Contract**: `hookFilesHash` lists `shared/scripts/plugin-identity.mjs`. So do the `hookFiles` sentence in `docs/REFERENCE.md` and the drift cases of `provenance.test.mjs`. The case for a missing hook input leaves it out, because the router needs the module to start.

#### 5. Tests

**File**: `shared/test/helpers.mjs`, the test files that spell `agent-smith:step`, `agent-smith:score` or `/agent-smith:<skill>`, `tools/test/chain-boundary.test.mjs`

**Intent**: Let the tests pass under any plugin name, and keep new fixed names out of the code.

**Contract**: The helpers export the name read from the manifest, and the tests build their expectations from it. Expectations of text that comes from Markdown or JSON stay literal, such as `step-safety-cases.mjs` for `top.md` and `SCORE_AGENT` in `agents.test.mjs`. The standalone-guard test in `step-guard.test.mjs` allows exactly the one dynamic import of the identity module and keeps every other ban, and its bans on network and process calls also cover that module. The hook-start test copies `.claude-plugin/plugin.json` into its scratch plugin. A new test in `chain-boundary.test.mjs` fails when a script in `shared/scripts/` or `skills/*/scripts/` contains a fixed agent or command name. A new test covers a missing manifest and an invalid name: the guard and the lifecycle hook exit with code 2. The new test file gets its row in the index of its folder.

### Success Criteria:

#### Automated Verification:

- Full test suite passes
- A script with a fixed `agent-smith:step`, `agent-smith:score` or `/agent-smith:<skill>` fails the boundary test, checked once by a temporary edit
- The step guard and the lifecycle hook exit with code 2 on a missing manifest and on an invalid name
- The outputs of `init` and `next` in one scripted run per chain equal those of the base commit, apart from times, scratch paths and provenance hashes

---

## Phase 2: Separate Session Variables and Prove Hook Separation

### Overview

Each plugin gets its own variables. Tests run two copies with different names side by side.

### Changes Required:

#### 1. Variable names

**File**: `shared/scripts/plugin-identity.mjs`

**Intent**: Derive the variable names from the plugin name.

**Contract**: The prefix is the name in upper case with underscores for hyphens, and a leading underscore when it starts with a digit. The suffixes stay `_CLAUDE_SESSION`, `_CLAUDE_AGENT`, `_CLAUDE_COMMIT` and `_CLAUDE_CAPTURE`. `agent-smith` therefore keeps `AGENT_SMITH_CLAUDE_*`, and `10x-orchestrate` gets `_10X_ORCHESTRATE_CLAUDE_*`.

#### 2. Readers and writers of the variables

**File**: `step-guard.mjs`, `claude-hook.mjs`, `claude-capture.mjs`, `claude-capture-data.mjs`, `claude-capture-hook.mjs`, `claude-transcript.mjs`, `claude-usage.mjs`, `init-usage.mjs`, `usage.mjs` and `run-claude.mjs` in `shared/scripts/`

**Intent**: Set and read only the variables of the own plugin.

**Contract**: No script spells `AGENT_SMITH_CLAUDE_` any more. The boundary test of phase 1 covers this too. The behavior for `agent-smith` does not change.

#### 3. Separation test

**File**: `tools/test/plugin-separation.test.mjs` (new), `shared/test/helpers.mjs`, `shared/test/fake-claude.mjs`

**Intent**: Prove that the hooks of one plugin never affect a run of the other.

**Contract**: The test makes two copies with the names `10x-orchestrate` and `openspec-orchestrate`, each with only its own skill, and sends every hook event of `hooks/hooks.json` to both. It covers both directions of these cases:

- A native step of plugin A: A denies `git push`, B prints nothing and exits with code 0.
- A headless step of A: A writes its receipts, B writes nothing, and B's Bash guard denies nothing.
- A capture folder of B in the environment of a headless run of A: B records nothing and marks no failure.
- A complete headless step through `run-claude.mjs` with the fake CLI, which runs the hooks of both copies.

`pluginCopy` in the helpers accepts a name and a list of skills for this. `fake-claude.mjs` reports the plugin name from the manifest of `--plugin-dir`, so the headless step also proves the loaded-plugin check in `run-claude.mjs`, which the boundary test of phase 1 does not see.

### Success Criteria:

#### Automated Verification:

- Full test suite passes
- `node --test tools/test/plugin-separation.test.mjs` passes for both directions
- The separation test fails when both copies use the same variable prefix, checked once by a temporary edit
- The variables of `agent-smith` keep their names, proven by a test

#### Manual Verification:

- A real headless Claude step completes while a second, differently named copy of the plugin is installed and enabled

---

## Phase 3: OpenSpec Coverage for the 10x-Only Shared Tests

### Overview

Every case that applies to both chains runs for both. The shared tests then pass in a copy with either skill alone.

### Changes Required:

#### 1. Sort the cases

**File**: `context/changes/plugin-identity/coverage.md` (new)

**Intent**: Decide the place of each of the 143 cases before moving code, so that none gets lost.

**Contract**: One row per `test()` call, 143 in all, with its target: both chains, or 10x only with the reason. A call inside a loop names its variants, and the test names that the runner reports are compared before and after the phase. A case is 10x only when it needs a 10x step (`plan`, `plan-review`, `implement`, `tdd`, replan), a plan file with its paths, or `baseline-policy.json`. Starting point:

| File | Both chains | 10x only |
| --- | --- | --- |
| `churn` | the `risk` command: window, threshold, exclusions, unavailable sources, writes nothing | everything that reads plan paths or raises rigor |
| `coauthor` | all | none expected |
| `compare` | accounting, verdict, side lookup, formats | the cases about the baseline policy file and plan review |
| `isolation` | nearly all | `init` without `change.md` |
| `override-json` | all | none expected |
| `rollback` | first failed step, side refs, index snapshot, refused checkouts, undo, timestamp recovery | replan, `tdd`, `implement` retries, review freshness |
| `stepcommit` | start commit, step commit, hook failure, swept paths | none expected |

#### 2. Test fixtures

**File**: `skills/10x-pipeline/test/fixture.mjs`, `skills/openspec-pipeline/test/fixture.mjs`, `shared/test/helpers.mjs`

**Intent**: Give both chains the same way to build a repository, a worktree and a finished first step.

**Contract**: The scratch repository and worktree helpers that four of the files repeat move to one shared helper that takes the live folder from the fixture. Both fixtures supply a function that writes the files of a successful first step.

#### 3. The seven files

**File**: `churn`, `coauthor`, `compare`, `isolation`, `override-json`, `rollback` and `stepcommit` in `shared/test/`, their new 10x counterparts in `skills/10x-pipeline/test/`, `skills/openspec-pipeline/test/openspec-isolation.test.mjs`, `skills/openspec-pipeline/test/openspec-archive.test.mjs`

**Intent**: Run the shared cases for each installed chain and move the rest.

**Contract**: The seven files loop over the installed chains and never ask for a fixed one. No assertion gets weaker for 10x. An existing OpenSpec case goes away only when a shared case now asserts the same, and `coverage.md` names the pair. A real defect found in the OpenSpec chain gets its own issue, unless the fix is needed for the case to pass.

#### 4. Indexes and durations

**File**: `shared/test/README.md`, `skills/10x-pipeline/test/README.md`, `skills/openspec-pipeline/test/README.md`, `tools/test-durations.json`

**Intent**: Keep the test index and the shard weights correct.

**Contract**: The marks "Stage 2 open work, requires 10x" go away. New files get a row and a measured duration.

#### 5. Records

**File**: `docs/ADR/ADR-026-shared-core-and-chain-interface.md`, `docs/ADR/README.md`, `docs/REFERENCE.md`

**Intent**: Record the decisions about the plugin name and the variables.

**Contract**: ADR-026 gets an amendment: the name comes from the manifest at run time, the variables are derived from it, the rule for a leading digit, and the upgrade note below. `docs/REFERENCE.md` names the rule where it describes the hooks. `AGENTS.md` changes only if a rule in it becomes wrong. Its limit is 12,288 bytes and it holds 12,105.

### Success Criteria:

#### Automated Verification:

- Full test suite passes
- `coverage.md` lists all 143 cases, and every title from before the phase still runs or has a named replacement
- The files in `shared/test/` pass in a copy without the 10x skill and in a copy without the OpenSpec skill, apart from `codex-rules.test.mjs`, which `two-plugins` moves. Such a copy holds the manifests, `agents/`, `hooks/`, `shared/` and one folder in `skills/`, tests included
- No file in `shared/test/` asks for a fixed chain with `chainFixture("10x")` or `chainFixture("openspec")` when it loads, proven by a test. Calls inside a branch on an installed chain stay
- `node tools/version-check.mjs` passes and no version field changed

#### Manual Verification:

- The owner reads `coverage.md` and agrees with the cases marked as 10x only

---

## Testing Strategy

### Unit Tests:

- Valid and invalid plugin names, a missing manifest, a name with a leading digit.
- The guard, the lifecycle hook and the capture hook under two names.

### Integration Tests:

- Two copies side by side with the fake Claude CLI, in both directions.
- The seven shared files for both chains with real Git worktrees.

### Manual Testing Steps:

1. Make a copy of the plugin with another name and install it from a local marketplace in a throwaway configuration folder. The owner signs in there.
2. With `CLAUDE_CONFIG_DIR` set to that folder, check that `claude plugin list` shows the copy as enabled. Then, in the same environment, start a Codex-hosted run with `--provider-mode split` in a scratch project, so that one step runs as headless Claude with the plugin from this branch.
3. Check that the step completes and that the log shows no denied Bash call from the other copy.

## Performance Considerations

Each hook reads one small JSON file more. The hook limits of three and five seconds are not at risk. The seven test files take 197 seconds of the suite today, and the second chain adds up to the same again. That is about half a minute per CI run on six shards.

## Migration Notes

- **Order**: merge only after the scheduled Live KPI run of Monday 2026-12-28, 04:17 UTC is green. It is the last open check of stage 1. No other router work merges between this change and `two-plugins`.
- **Runs in progress**: the changed hook files count as provenance drift. A headless Claude step refuses to run when the hooks differ from those at `init`. Users finish such runs before they upgrade, as after stage 1.
- **Open sessions**: a session that loads the plugin from a local folder needs `/reload-plugins`.
- **Release**: the commits use `refactor`, `test` and `docs`, so this change opens no release on its own. Check the title of the pull request before the merge, because a run can derive another type.
- **Rollback**: revert the squash commit. No stored data changes its format.

## References

- Research: `context/changes/two-plugins/research.md`
- Next change: `context/changes/two-plugins/plan.md`
- Stage 1: `context/changes/split-orchestrate-plugins/`, `context/changes/chain-interface/`
- Issue: https://github.com/xycu/agent-smith/issues/323

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Read the Plugin Name From the Manifest

#### Automated

- [x] 1.1 Full test suite passes — e2522d71
- [x] 1.2 A script with a fixed agent or command name fails the boundary test — e2522d71
- [x] 1.3 The step guard and the lifecycle hook exit with code 2 on a missing manifest and on an invalid name — e2522d71
- [x] 1.4 The outputs of init and next in one scripted run per chain equal those of the base commit — e2522d71

### Phase 2: Separate Session Variables and Prove Hook Separation

#### Automated

- [x] 2.1 Full test suite passes — e2522d71
- [x] 2.2 The separation test passes for both directions — e2522d71
- [x] 2.3 The separation test fails when both copies use the same variable prefix — e2522d71
- [x] 2.4 The variables of agent-smith keep their names, proven by a test — e2522d71

#### Manual

- [x] 2.5 A real headless Claude step completes while a second, differently named copy is installed and enabled — evidence: evidence/script-2.5-headless-two-copies.md

### Phase 3: OpenSpec Coverage for the 10x-Only Shared Tests

#### Automated

- [x] 3.1 Full test suite passes — e2522d71
- [x] 3.2 coverage.md lists all 143 cases, and every earlier title still runs or has a named replacement — e2522d71
- [x] 3.3 The shared tests pass in a copy without the 10x skill and in a copy without the OpenSpec skill, apart from codex-rules — e2522d71
- [x] 3.4 No file in shared/test/ asks for a fixed chain, proven by a test — e2522d71
- [x] 3.5 The version check passes and no version field changed — e2522d71

#### Manual

- [x] 3.6 The owner reads coverage.md and agrees with the cases marked as 10x only — evidence: evidence/judgment-3.6-coverage.md
