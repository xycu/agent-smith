---
topic: Stage 2 of issue 323, the gaps that the stage 1 research left open
researcher: Claude Code
date: 2026-12-23
commit: 4fe15a66
---

# Research: building two plugins from one repository

This note covers only what `context/changes/split-orchestrate-plugins/research.md` leaves open. It serves both changes of stage 2: `plugin-identity` and `two-plugins`. Everything was checked against `main` at `4fe15a66` on 2026-12-23, with Claude Code 2.1.352, Codex 0.179.0 and Node 24.

## 1. A plugin that keeps the repository layout needs no path changes

`shared/scripts/chains.mjs` finds each skill as `../skills/<skill>` next to `shared/` and tolerates an absent one. A plugin folder that holds `shared/`, one folder in `skills/`, `agents/`, `hooks/` and the two manifests therefore works as it is.

A trial build of both plugins under their final names was installed from one local marketplace into empty configuration folders:

- `claude plugin validate` passed. The plugin directory profile reports a missing README, which only matters for a directory submission.
- Claude Code and Codex installed both plugins side by side. Codex lists both as enabled.
- An earlier trial with other names compared all four installed copies with the build by `diff -rq` and found no difference.
- Not repeated here: an install from a Git branch. The stage 1 research tested that. Both tools rejected a `file://` address with a branch.

## 2. Two plugins break each other when they share the session variables

Synthetic hook events against two built copies gave these results:

| Setup | Own plugin | Other plugin |
| --- | --- | --- |
| Own name, own variables | Denies `git push`, writes its receipt | Silent, exit 0 |
| Own name, shared `AGENT_SMITH_*` variables | Works | Step guard denies every Bash call, `claude-hook.mjs` exits 2 |

Claude Code runs the hooks of every enabled plugin, also in `claude -p --plugin-dir`. A headless step of one plugin would therefore fail while the other plugin is installed, unless each plugin has its own variables.

A plugin name may start with a digit, but an environment variable name may not. `sh` and `bash` pass `10X_A` on, `dash` and `zsh` drop it. `_10X_B` survives in all four.

The native capture hook of the other plugin is harmless. It returns without a record when the session ID differs from its binding (`shared/scripts/claude-capture-data.mjs:206`).

## 3. Where the plugin name is fixed today

- **Agent names:** `shared/scripts/claude-hook.mjs:11,30`, `step-guard.mjs:6`, `flow.mjs:650`, `run-claude.mjs:95,96,131,146,150,240,245`.
- **Plugin check:** `run-claude.mjs:260`.
- **Command texts in code:** `shared/scripts/init-usage.mjs:80`, `skills/10x-pipeline/scripts/flow.mjs:306`, `skills/openspec-pipeline/scripts/openspec.mjs:197,202`.
- **Data and prose:** `skills/10x-pipeline/policy.json:48`, `shared/rules/top.md:16`, both `SKILL.md` files, the prompt indexes and `docs/REFERENCE.md`.
- **Session variables:** `step-guard.mjs`, `claude-hook.mjs`, `claude-capture.mjs`, `claude-capture-data.mjs`, `claude-capture-hook.mjs`, `claude-transcript.mjs`, `claude-usage.mjs`, `init-usage.mjs`, `usage.mjs`, `run-claude.mjs`.

A trial that replaced names in code with a pattern missed `/agent-smith:${skill}` and `p.name === "agent-smith"`. In the guard such a miss would switch the protection off without an error. The code should therefore read the name at run time.

These names are not plugin names and stay unchanged in stage 2: the run folder `agent-smith/`, the branch prefix, `refs/agent-smith/`, `agent-smith-policy.json`, the pull request markers `<!-- agent-smith:pr…`, commit subjects, lock names and the encryption labels of Live KPI.

## 4. Which tests run from a built copy alone

Trial copies with tests and unchanged names, four files at a time:

| Copy | Tests | Pass | Fail | Skipped | Time |
| --- | --- | --- | --- | --- | --- |
| 10x | 1,850 | 1,827 | 20 | 3 | 533 s |
| OpenSpec | 696 | 686 | 10 | 0 | 214 s |

**OpenSpec, 10 failures.** Seven are the files that need the 10x fixture: churn, coauthor, compare, isolation, override-json, rollback and stepcommit. Three are cases of `shared/test/codex-rules.test.mjs`, which reads `.codex/rules/project.rules`.

**10x, 20 failures.** All need something that a plugin does not ship:

| File | Failures | Needs |
| --- | --- | --- |
| `shared/test/codex-rules.test.mjs` | 3 cases | `.codex/rules/project.rules` |
| `advisor.test.mjs` | 2 cases | `docs/ADR/` |
| `agents.test.mjs` | whole file | `.claude-plugin/marketplace.json` |
| `host-integration.test.mjs` | 1 case | `.claude-plugin/marketplace.json` |
| `nested-subagents.test.mjs` | 4 cases | `.claude/settings.json`, `README.md`, ADR-018 |
| `no-recursive-delete.test.mjs` | 1 case | `AGENTS.md`, ADR-016 |
| `open-pr.test.mjs` | whole file | `tools/commit-lint.mjs` |
| `pr-comment.test.mjs` | 4 cases | `README.md`, `AGENTS.md`, ADR-003 |
| `prompt-handoff.test.mjs` | 1 case | the current commit of the repository (`git rev-parse HEAD`) |
| `rules.test.mjs` | whole file | `tools/commit-lint.mjs`, `docs/ADR/` |
| `skill-loop.test.mjs` | whole file | `README.md`, `marketplace.json`, `AGENTS.md` |

A file that fails as a whole hides its other cases, so more repository reads can appear once its import is fixed.

## 5. The seven files that only run through 10x

They hold 143 cases (churn 25, coauthor 12, compare 37, isolation 26, override-json 3, rollback 22, stepcommit 18) and take 197 s of measured time.

The OpenSpec chain reports no plan (`planSummary` in `skills/openspec-pipeline/scripts/chain.mjs`), and `route.mjs:128` measures risk only when a plan exists. Churn never changes an OpenSpec route. Only the read-only `risk` command applies to both chains.

## 6. Publishing

- The release job can tell when a release was made: release-please returns `release_created` and `tag_name`.
- `tools/live-kpi-history.mjs` already adds commits to a bot branch without force, with the fetched tip as parent and a retry.
- `tools/workflow-pins.mjs` accepts a local reusable workflow.
- A plugin with a `version` updates for users only when that version changes. A new commit under the same version does not reach them.
- The only repository rule set covers `main`, so the bot can push another branch.

## 7. CI time

`tools/test-durations.json` gives 871 s for shared, 1,462 s for 10x, 62 s for OpenSpec and 221 s for tools. The six shards take about four minutes. Both built copies add about 3,300 s of test time, which is about four to five minutes on six runners.
