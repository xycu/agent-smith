---
date: 2026-12-22T19:26:59+0100
researcher: Claude (Opus 5.6)
git_commit: 3255a38f4df30c36fbab0c36388a0026280fbdad
branch: main
repository: xycu/agent-smith
topic: "Split agent-smith into two separately installable plugins on a shared core (issue #323)"
tags: [research, codebase, router, packaging, hooks, migration, release]
status: complete
last_updated: 2026-12-22
last_updated_by: Claude (Opus 5.6)
last_updated_note: "Recorded the owner's packaging and change size decisions"
---

# Research: Split agent-smith into two separately installable plugins on a shared core

**Source issue**: https://github.com/xycu/agent-smith/issues/323

## Research Question

What does the split in issue #323 need: where are the two chains coupled, can the proposed packaging work on both hosts, what does the rename touch, and which statements in the issue do not hold?

## Summary

The split is feasible, and one chain interface fits the router. Four points in the issue need to change before planning:

1. **Symlink packaging does not meet the issue's own Codex requirement.** Codex CLI 0.179.0 dropped the links on install, so the installed plugin had no `shared/` folder. Plugins that hold real files installed completely on both hosts.
2. **Neutral `ORCHESTRATE_*` session variables would break headless Claude runs when both plugins are enabled.** On-disk names can be neutral. The hook variables, agent type and receipt prefixes must be specific to each plugin.
3. **`shared/` must know the folder locations of both chains**, as data and not as an import. Otherwise the checks for a name used by both chains are lost.
4. **Ignoring the old names fails silently in most places.** The main case is an unfinished run: `prepare-run` starts a second run beside it.

The issue's open question on the marketplace rename is answered: existing users do not have to add it again (see "Marketplace and plugin rename").

Evidence labels: **[tested]** was observed in a scratch project or scratch host config during this research. Everything else is from reading code or documentation.

## Detailed Findings

### 1. Packaging

Tested with Claude Code 2.1.352 and Codex CLI 0.179.0, a small two-plugin marketplace and throwaway config folders. No model was called.

| Layout of the plugin folder | Claude, Git marketplace | Claude, local-path marketplace | Claude, `--plugin-dir` | Codex, Git or local |
| --- | --- | --- | --- | --- |
| Symlinks to `shared/` | Complete copy with real files | Loads from the source folder; symlinked agent file not loaded | Symlinked agent file not loaded | **Links dropped, no `shared/`** |
| Real files | Complete (through a built branch) | Not tested | Not tested | Complete |

- For a local-path marketplace, Claude also writes a full copy to its cache, but the session reports the source folder as the plugin path [tested].
- A symlinked `agents/` directory loads with `--plugin-dir`; a symlinked `agents/step.md` file does not [tested]. Changelog 2.1.257 says component paths that are symlinks out of the plugin are refused.
- `claude plugin validate` warns on a symlinked `hooks/hooks.json`, and its directory-submission check refuses it [tested]. Keep `hooks.json` and `agents/*.md` as real files in each plugin.

**Two layouts work on both hosts:**

| Option | How | For | Against |
| --- | --- | --- | --- |
| **A. Built branch (recommended)** | CI builds complete plugins and commits them to a release branch. Marketplace entries on `main` use `{"source":"git-subdir","url":…,"path":…,"ref":…}` | `main` holds one copy of the code. The same build serves local development and the CI boundary check. Users get released builds only | The release job must also push that branch, without force |
| B. Committed copies | A script writes the shared files into both plugin folders on `main`, and CI checks they match | No change to the release flow | Three copies in Git, larger diffs, and scans and tests see duplicates |

Option A installed completely on both hosts, including the agent on Claude [tested]. A client on the old single-plugin layout also moved directly to it [tested].

**Skill location.** `SKILL.md` at the plugin root, as the issue proposes, works on Claude [tested]. The [OpenAI guide](https://developers.openai.com/plugins/guides/submit-claude-plugin.md) asks for `skills/<name>/SKILL.md` or a declared skill directory. `skills/<name>/SKILL.md` suits both hosts. Scripts are then reached through `${CLAUDE_PLUGIN_ROOT}`, which is substituted in the skill body [tested], or relative to the loaded `SKILL.md` under Codex.

### 2. Marketplace and plugin rename

All rows are [tested] on Claude Code 2.1.352.

| Situation | Result |
| --- | --- |
| Plugin renamed with `renames`, marketplace name unchanged | After `claude plugin marketplace update`, the enabled entry moves to the new name and the new version is installed |
| Marketplace `name` changed as well | The user keeps the **old** marketplace name locally and still receives updates. New plugins install as `<plugin>@<old name>` |
| Same URL added again | "already on disk"; the old name stays |
| Old marketplace removed, then added | The new name applies. Removal uninstalls its plugins, so they must be installed again |

- Straight after the marketplace update, `claude plugin list` can still show the old plugin as disabled, and `plugin update <new name>` can report "not installed". The next session start had the new plugin.
- Automatic following of `renames` arrived in Claude Code 2.1.193 (changelog).
- For the release notes: OpenSpec users install `openspec-orchestrate@agent-smith` if they added the marketplace before the rename, and `openspec-orchestrate@10x-orchestrate` otherwise.
- Not tested: a rename of the GitHub repository, and the same rename for existing Codex users.

**Bare commands** [tested]: `/name` resolves to the plugin skill, also with `disable-model-invocation: true`. A project command with the same name wins over it.

### 3. Router coupling

Paths: `S/` = `skills/10x-pipeline/scripts/`, `O` = `skills/openspec-pipeline/scripts/openspec.mjs`.

**Imports between the chains**: `S/route.mjs:33`, `S/flow.mjs:14` and `S/isolation.mjs:14` import from OpenSpec; `O:5` imports from `S/state.mjs`.

| Module | Verdict |
| --- | --- |
| `run-identity`, `prepare-run`, `prepare-run-gates` | Shared; policy path and live root become parameters |
| `route` | Shared; its chain branches become interface calls |
| `isolation` | Mostly shared; `authorityLine`, `createdValue`, `legacyReviewProblem` are 10x |
| `state` | Split: plan, findings, review and score readers are 10x; `openspecPaths` is OpenSpec; the rest is shared |
| `steps` | Split: tier calculation and rendering are shared; executors, retry, manual-verify and code re-plan are 10x |
| `flow` | Split: `decide` and the review, lesson and manual parts are 10x; report frame, handoff, prompts and rules are shared |
| `preplan` | 10x only |
| `openspec.mjs` | OpenSpec only |

- **Hidden import:** shared `tierFor` calls `scoreShift` from `preplan.mjs` (`S/steps.mjs:7`, `:624`). The chain has to supply the shift.
- **10x logic without a chain check** sits in `next`: plan re-plan recovery, manual-verify template, review times and score advisory (`S/route.mjs:108-119`, `156-168`, `242-245`, `294-309`).

**Chain interface.** The branches found in the router need:

- **Values:** id, skill name and folder, live root, archive root, archive step name, identity file, provider roles, required CLI.
- **Functions:** paths, change and init checks, plan summary, `decide`, step verification, prompt variables, failed-step recovery, tier shift, archive check, and the done, status and report fields.

`decide` and `decideOpenspec` already take nearly the same arguments.

**Both chains must stay known.** Three places look at both chains today:

| Place | What it protects |
| --- | --- |
| `storedChain`, `resolveChain` (`S/route.mjs:998-1028`) | A 10x `init` on a live OpenSpec run halts; an archived name keeps its owner |
| OpenSpec `init` collision check (`S/route.mjs:1118`) | One name used by both chains |
| `withPublicationLock` (`S/pr-common.mjs:102-114`) | No publication while the other chain runs under that name |

Branch and worktree names carry no chain, so the same change name collides across chains. A small table in `shared/` with both chains' folders and archive name rules keeps these checks without an import. Stored metadata with no `chain` key must still read as `10x` (ADR-013 D1).

### 4. Policy

- `pluginPolicy()` requires both policy files (`S/state.mjs:57-63`).
- The split is **inside** keys, not between them: `limits`, `escalation`, `rigor`, `complexity`, `prompts`, `agents` and `advisor` each mix shared and 10x values. For example, validation requires the 10x-only `maxPlanRevisions` on every run (`S/state.mjs:247`).
- Three readers bypass the merged policy and must point at the shared file: `S/state.mjs:127`, `S/state.mjs:1042`, `S/open-pr.mjs:40`.
- An override that sets a step of the chain that is not installed halts validation [tested with `steps.os-apply.baseTier`]. The plan must choose between ignoring such keys and halting with a clear message.
- `@prompts/` references lose their origin after the merge, because `worktree.md` and `advisor.md` are shared and the other files are 10x (`S/flow.mjs:1011-1031`).
- Shared text names 10x or plugin-specific items: `rules/top.md` (`agent-smith:step`, `skills/10x-pipeline/...` paths) and `prompts/advisor.md:9` (`/10x-goal-implement`).
- Provenance hashes cover rules, prompts, steps, agents and hooks (`S/isolation.mjs:110-151`), so they change with the split even when routing does not. "Same routing" needs a test on routing output, not on these hashes.

**Override location.** `openspec/orchestrate-policy.json` is workable, with one obstacle: the policy loads before the chain is known (`S/route.mjs`, `loadPolicy` before `resolveChain`), and ADR-022 fixes that order. A plugin that knows its own chain removes the obstacle. Five readers use the current path: `S/state.mjs:70`, `S/run-identity.mjs:18`, `S/prepare-run.mjs:472`, `S/prepare-run-gates.mjs:6`, `S/open-pr.mjs:41`.

An OpenSpec run already works without `context/`, and none was created [tested with simulated step results].

### 5. Hooks, agents and runners

**Plugin root.** Roots come from fixed folder depths in `S/claude-hook.mjs:7`, `S/claude-capture.mjs:14`, `S/claude-capture-hook.mjs:8`, `S/state.mjs:10` and `S/isolation.mjs:22`. The three-level ones are wrong in the new layout after install too, not only in a checkout. A wrong root makes `matchesHeadlessGuard` fail (`S/isolation.mjs:97-101`), so headless Claude actions are refused with a misleading "revision" message.

**Scripts that do nothing through a symlink.** `claude-hook`, `run-claude`, `run-codex`, `claude-usage` and `claude-capture` compare an unresolved `argv[1]` with the resolved module path. Called through a symlinked folder, `claude-usage.mjs` exited 0 with no output [tested]. `isEntryPoint` in `S/pr-common.mjs:89` already handles this and can replace the five checks.

**Both plugins enabled.** Hooks of both plugins fire in the same session.

| Names | Native session | Headless Claude run |
| --- | --- | --- |
| Specific to each plugin | Each guard ignores the other plugin's agents [tested] | The other plugin's hooks do nothing |
| One shared `ORCHESTRATE_CLAUDE_*` set | Same | **The run fails**: the other plugin's hooks reject the agent with exit 2 or deny Bash [tested with synthetic events] |

Two conflicts remain with specific names:

- `S/run-claude.mjs:260` fails on any plugin's load error.
- `S/run-claude.mjs:220` fails when a hook of any plugin fails.

A leftover enabled `agent-smith` plugin is a third set of hooks, so the new plugins must not reuse `AGENT_SMITH_*`.

**Codex.** Steps do not use the plugin's agents or hooks. The skill lookup in `S/runner-toolkit.mjs:23-64` looks for the upstream skills and is independent of the plugin name.

### 6. Rename and migration

There is no central constant for the names. The run folder name alone is typed again in at least twelve files outside the tests.

**What happens if old names are ignored** [tested with a renamed copy of the plugin]:

| Old item | Result |
| --- | --- |
| Unfinished isolated run | `prepare-run` creates a second worktree and branch; the old run is orphaned |
| `agent-smith-policy.json` | Its settings are ignored without a message |
| Archived OpenSpec run | `status` returns an empty 10x run; `verify-archive` without `--chain` returns false |
| Archived run of either chain | `verify-archive` finds no report; `compare` halts |

From reading the code, two protections would also be lost: old run branches could be picked as a pull request base (`S/open-pr.mjs:214-226`), and the step guard would no longer protect `refs/agent-smith/` (`S/step-guard.mjs:554`). Both need the old and the new prefix.

**Where the halts belong:**

- **Unfinished run:** in `prepare()` of `prepare-run.mjs`, before the setup lock, and in `route.mjs` after `resolveChain`. The check must cover the project folder, registered worktrees and an unattached old branch, because the state of an isolated run lives only there.
- **Leftover policy:** one helper called from `mergedPolicy` (`S/state.mjs:67`) and `readIsolationPolicy` (`S/run-identity.mjs:15`). A new worktree takes the file from the commit, so the message must say to commit the rename. For OpenSpec it must still look in `context/foundation/`.
- **"Unfinished" has no single test today.** Proposed rule: a live old run folder whose `outcome.action` is not `done`.
- **Old values inside a renamed policy file** also need a check: `agent-smith:score`, `refs/agent-smith/…` and `@openspec-pipeline/prompts/…`.
- `verify-archive`, `compare` and `storedChain` should read both folder names, so archives stay unedited.

**Names to keep:** `agent-smith/live-kpi/diagnostics-v1` and `agent-smith/live-kpi/toolkit-v1` (`tools/live-kpi-diagnostics.mjs:9`, `tools/live-kpi.mjs:402`) are inputs to encryption and hashing. The acceptance criterion "Clean rename" needs this exception.

### 7. Tests, CI and release

There are 93 test files. The classes come from imports and text search, so a few files may be borderline.

| Class | Files |
| --- | --- |
| 10x only | 18 |
| Shared | 16 |
| OpenSpec only | 2 |
| Repository tooling | 15 |
| Mixed | 42 |

The files by class, without the `.test.mjs` ending:

- **10x only:** advisor, budget-confirm-rounds, budget-confirm-shipped, budget-executors, budget-pool-score, codereplan, crlf-plan, executors, firstattempt, ladder, lessons, loops, loops-existing, manualverify, openfindings, plan-rows, preplan, score.
- **Shared:** at-or-above, churn, claude-capture, coauthor, codex-rules, codex-usage, compare, file-guard (also imports `preplan.mjs`), helpers-timeout, isolation, override-json, pr-common, rollback, step-guard, stepcommit, usage-evidence.
- **OpenSpec only:** openspec-contract, openspec-steps.
- **Mixed, import the OpenSpec helpers (22):** accounting-readers, change-id, change-status, claude-runner, codex-chain, codex-runner, cost, init-permissions, init-usage, late-usage, neutral, pr-comment, pr-comment-flag, pr-comment-intent, prompt-handoff, providers, result-persist, route, rule-levels, run-lock, run-state, step-safety.
- **Mixed, need both folders or chains (15):** agents, archive, archive-gate, claude-usage, helpers-env, host-integration, nested-subagents, no-recursive-delete, open-pr, policy-validate, prepare-run, prepare-run-timeout, provenance, rules, skill-loop.
- **Mixed, in the OpenSpec folder (5):** openspec-archive, openspec-chain, openspec-isolation, openspec-readers, openspec-skill.

- **The 42 mixed files are the largest test cost.** Each plugin must run its tests from its own copy, so they need to be divided or made independent of the chain.
- Seven shared areas are tested only through a 10x run: churn, coauthor, compare, isolation, override-json, rollback, stepcommit.
- **Silent loss of coverage after a move:** `no-recursive-delete.test.mjs:153` would not scan `shared/` or `plugins/`, and `plan-rows.test.mjs:127-130` skips itself when its path no longer resolves.
- `AGENTS.md` has 26 bytes left under its 12,288-byte limit, so the new layout text must replace existing text.
- `tools/test-shards.mjs:10` lists fixed test folders, and the keys under `skills/` in `tools/test-durations.json` change.
- `tools/live-kpi-run.mjs` loads the repository root as the plugin and needs a built plugin for each chain.
- `tools/version-check.mjs` checks one plugin and must loop over all entries.
- release-please can keep one version: add one `extra-files` entry for each new `plugin.json`.
- **Open release PR:** https://github.com/xycu/agent-smith/pull/328 (1.19.1) is on a branch named after `package-name`. Merge or close it before changing that name.

## Corrections to the issue

| Statement in the issue | Finding |
| --- | --- |
| Each plugin reaches `shared/` through symlinks | Fails on Codex; partly fails on local Claude loads |
| Local-path installs skip symlinks that leave the plugin | The session loads from the source folder; the symlinked agent file is not loaded |
| `AGENT_SMITH_*` variables get the neutral name | Breaks headless Claude runs with both plugins enabled |
| `shared/` contains `agents/step.md` and `hooks/` | These must be real files in each plugin |
| Settings move by key to shared or 10x | Seven keys must be divided inside |
| Coupling table | Misses the checks across both chains, direct policy readers, `rules/top.md`, the five entry-point checks, capture hooks and `tools/live-kpi-run.mjs` |

## Historical Context

- **ADR-013 D1** places the router in the 10x skill; its precondition 2 already names a shared folder as the fallback. Superseded by this change. D1 (no `chain` means 10x), D2 (the router never runs the OpenSpec CLI) and D3 (halt on a shared name) stay.
- **ADR-013 Amendment 1** defines one override file for both chains. Superseded if OpenSpec gets its own file.
- **ADR-023 D1 and D7** place `top.md` with the router and hash both rule folders. Superseded in part; D2 (rules are read by fixed path, outside policy) stays.
- **ADR-010 and ADR-021** fix the branch, worktree, ref and co-author names. They need amendments.
- **ADR-008, ADR-006, ADR-016 and ADR-017** stay in force: one version, no dependencies, no recursive delete, no force push. A built branch must follow the last one.
- `context/foundation/prd.md:122` calls the command, override file and log formats a stable surface, which supports a breaking release.
- `context/foundation/lessons.md`, first entry: check live and archived folders of every chain before choosing the owner of a name.

## Open Questions

**Owner decisions:**

1. **Packaging:** decided by the owner on 2026-12-22: built branch (option A).
2. **Change size:** decided by the owner on 2026-12-22: three stages that follow the issue's order. Stage 1 is two changes: `split-orchestrate-plugins` (file move) and `chain-interface`.
3. **Session variable names:** accept plugin-specific names in place of the neutral ones in the issue (recommended).
4. **Co-author identity:** `agent-smith@ksycki.pl` is tied to a GitHub account (ADR-021). Rename it or keep it.
5. **New run on a finished, unarchived change with an old run folder:** halt or start fresh.

**Not verified:**

- A live headless run with both plugins enabled; only synthetic hook events were used.
- A GitHub repository rename, including the self-hosted CI runner registration.
- The upgrade path for existing Codex users.
- The Codex archive import described in `README.md:47`.
