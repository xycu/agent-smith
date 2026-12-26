# Phase 5: the test selection before and after

Compared on 2026-12-26. "Before" is the job `Tests and version check` of CI run 51885023297 on `main` at v1.21.1 (`29b087c8`), all six shards. "After" is a local run on macOS of the staged tree of phase 5: `tools/test/*.test.mjs` in the repository, then `shared/test/*.test.mjs` and `skills/*/test/*.test.mjs` in each copy built with `--with-tests`.

| Run | Tests | Pass | Fail | Skipped |
| --- | --- | --- | --- | --- |
| `tools/test` in the repository | 189 | 188 | 0 | 1 |
| Copy `openspec-orchestrate` | 941 | 941 | 0 | 0 |
| Copy `10x-orchestrate` | 2067 | 2065 | 0 | 2 |

The comparison uses the distinct titles of passing tests. A skipped test does not count as passing. Old and new names of the plugins and skills count as equal. Before: 2793 titles. After: 2822 titles. 20 titles of "before" are missing in "after", and each one has a cause.

| Missing title | Cause |
| --- | --- |
| `the documented route.mjs …`, `… claude-capture.mjs …`, `… pr-comment.mjs forwards arguments, output and exit status` (3) | The forwarders are removed in phase 4 |
| Seven setup tests that end with `(openspec)` | The suffix marks the second installed chain. In the copy `openspec-orchestrate` that chain is the only one, so the same tests pass there without the suffix |
| `(f) top.md uses no placeholder, … ` | Split: the file check is in `tools/test/rule-files.test.mjs`, the halt is `(f) a chain file prompt with a placeholder the router never fills halts` |
| `CI runs the complete suite across six shards with bounded concurrency` | Now `CI runs the repository tests in two shards` |
| `Claude variables keep their original names …` | Now `Claude variables use a shell-safe prefix from the plugin name` (phase 4) |
| `build validation rejects leftover agent-smith:step in a shipped script` | Now `build validation rejects a source agent name in a shipped script` (phase 4) |
| `description drift …`, `matching nonblank descriptions …`, `missing, non-string and blank descriptions …`, `the Codex manifest repeats the plugin description` (4) | Now `the root manifests share a nonblank name and description` and `each catalog entry repeats the name and description of the built plugin` (phase 4) |
| `lists stale agent-smith worktree grants …` | Now `lists stale run worktree grants, those of version 1 included, …` (phase 1) |
| `the leftover commit carries the Agent Smith trailer …` | The same test with the new co-author (phase 1) |

Only the three forwarder tests went away without a replacement.

Skipped after: `CLAUDE.md has no @ imports` and the two `live:` tests that need `GH_LIVE=1`. The same three were skipped before. `codex execpolicy check agrees with the table when Codex is installed` was skipped in the CI, where Codex is not installed, and passed here.

## Tests that search folders or read the root

These shared and skill tests search a folder or read a file next to the skills. In a copy they see only what the copy ships, so each one was checked.

| Test | What it covers in a copy |
| --- | --- |
| `shared/test/archive-gate.test.mjs` | `shared/` and the scripts of its own chain. Both copies together cover all scripts |
| `shared/test/skill-loop.test.mjs`, `change-status.test.mjs` of both skills | The `SKILL.md` of its own chain. Each copy ships one |
| `advisor`, `agents`, `nested-subagents` (10x) | `docs/REFERENCE.md` and `agents/`, which the copy ships |
| `rules`, `rule-levels` (10x) | The rule files of 10x and `shared/`. The form of all files, OpenSpec included, is checked in `tools/test/rule-files.test.mjs` |
| `executors.test.mjs` (10x) | Two cases read an archived plan if it exists. It is absent in a copy, and was absent before. `tools/test/archived-plans.test.mjs` reads the archived plans in the repository |
| `openspec-contract.test.mjs` | Runs in the copy `openspec-orchestrate`, so the OpenSpec CLI is installed in that CI job |
| `host-integration`, `preplan`, `prompt-handoff`, `pr-comment`, `openspec-skill`, `step-guard` | Files of the copy itself |
| Users of `pluginPolicy()` | The merged policy of the installed skill. The merge of both skills is covered in `tools/test` |

The scan for recursive deletes, the scan for `gh` and `git push` in router code and the check of the test folder boundary need the whole tree. They run in `tools/test`.

## Checks that the moved guards work

Five deliberate faults, one at a time in a scratch worktree, each made its test fail:

1. `tools/test-shards.mjs` selects every test file instead of `tools/test` in the repository: `test-shards.test.mjs`.
2. The string `gh` in `skills/openspec-orchestrate/scripts/openspec.mjs`: `chain-boundary.test.mjs`.
3. A rule line without a keyword and with an unknown placeholder in `skills/openspec-orchestrate/rules/chain.md`: `rule-files.test.mjs`.
4. A recursive delete command in `tools/live-kpi.mjs`: `no-recursive-delete.test.mjs`.
5. A third shard for the repository tests in `ci.yml`: `ci-runner.test.mjs`.
