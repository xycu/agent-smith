# ADR-026: Shared core and chain interface

- **Status:** Accepted for staged delivery
- **Date:** 2026-12-22
- **Origin:** [Issue #323](https://github.com/xycu/agent-smith/issues/323)

## Decision

Deliver the split into separately installable 10x and OpenSpec plugins in three stages.

1. **Separate source ownership.** The first change moves shared scripts as whole files to `shared/scripts/`, preserving Git history ahead of the code split. The single plugin still runs both skills. `preplan.mjs` stays in the 10x skill and `openspec.mjs` in the OpenSpec skill. Shared tests and fixtures live in `shared/test/`. The follow-up change, `chain-interface`, will supply each chain’s paths, state readers, policy, routing and verification through a chain interface. The core will retain knowledge of both chains’ live and archive locations for collision and ownership checks.
2. **Build the two plugins.** Generate complete plugin directories on a built branch from the shared source on the development branch. Each published plugin receives real copies of its runtime files. Codex installation drops symlinks to shared files, and Claude can refuse linked components. A built branch supports both installers and keeps one maintained copy of the core.
3. **Rename, migrate and release.** Introduce the public command and plugin names and handle existing runs, archives and project policy in a separate breaking release. Until then, the documented `route.mjs`, `claude-capture.mjs` and `pr-comment.mjs` paths in the 10x skill forward to their shared implementations.

## Relationship to earlier decisions

This supersedes the router location in ADR-013 D1 and the corresponding source paths in Amendment 1. D1 still defaults a stored run with no `chain` field to 10x. D2 still requires the router to read OpenSpec files directly. D3 still keeps OpenSpec run state with the change, and initialization still refuses a name collision with the other chain. [ADR-013](ADR-013-openspec-pipeline.md)

This supersedes the colocation of the top rule with the router in ADR-023 D1 and the router-relative location of provenance inputs in D7. The shared router still reads top, chain and step rules by fixed path from the skill directories and hashes both rule trees. [ADR-023](ADR-023-layered-rules.md)

## Upgrade and rollback

The file move preserves command behavior and stored run formats. A run in progress records provenance drift on its next step. Headless Claude refuses a step when the installed hook revision differs from the one recorded at initialization. Finish such runs before upgrading. An open Claude Code session that loads the plugin straight from a local directory keeps the old hook paths, so its fail-closed step guard blocks every Bash call until `/reload-plugins` or a new session. To roll back the file move, revert its squash commit. If the chain interface has also landed, revert that change first.

## Amendment 1 — Shared policies, prompts and rules

The router loads `shared/policy.json`, then each installed skill’s policy in 10x and OpenSpec order, then the project override. The OpenAI ladder lives in `shared/codex-policy.json`. Both `@prompts/` and `@10x-pipeline/prompts/` check the 10x prompt directory first and fall back to `shared/prompts/` for `worktree.md` and `advisor.md`.

This updates ADR-023 D1, D2, D6 and D7. The router reads `shared/rules/top.md` by fixed path for every step and hashes the shared rule tree and those of installed skills. Chain and step rules stay in their respective skills. Existing runs can record provenance drift. No change to stored run data or project overrides is required.

## Amendment 2 — Plugin identity and Claude hook variables

The runtime reads `name` from the installed `.claude-plugin/plugin.json` to qualify agent names and pipeline commands. This lets two installations share the same source while their hooks recognize separate sessions. A missing or invalid manifest makes the step guard and lifecycle hook fail closed.

A valid name consists of lowercase ASCII letters and digits in groups separated by single hyphens. To form the environment prefix, uppercase the name, replace each hyphen with an underscore and prepend an underscore if the first character is a digit. This keeps the result valid as a shell variable. Append `_CLAUDE_SESSION`, `_CLAUDE_AGENT`, `_CLAUDE_COMMIT` or `_CLAUDE_CAPTURE`. For example, `10x-orchestrate` gives `_10X_ORCHESTRATE_CLAUDE_SESSION`. The current `agent-smith` variables keep their names.

Finish headless Claude runs before upgrading. The changed hook files cause provenance drift, and the runner refuses a step when the installed hooks differ from those recorded at `init`. In every open Claude Code session using a local plugin directory, run `/reload-plugins` after the upgrade or start a new session. Stored run data and project overrides need no migration.

## Amendment 3 — Two preview plugins from one source tree (2026-12-24)

Stage 2 keeps the combined `agent-smith` install on `main`. [The builder](../../tools/build-plugins.mjs) creates a separate marketplace named `agent-smith-plugins` so users can install either preview alongside it. The root contains a README and `.claude-plugin/marketplace.json` with relative sources.

| Source | Skill command | Agents |
| --- | --- | --- |
| `./plugins/10x-orchestrate` | `/10x-orchestrate:10x-pipeline` | `step`, `score` |
| `./plugins/openspec-orchestrate` | `/openspec-orchestrate:openspec-pipeline` | `step` |

Each directory contains both host manifests, Claude hooks, its agents, `shared/`, one skill under `skills/`, the complete `docs/REFERENCE.md`, the license and a generated README. Codex keeps `"hooks": {}` (ADR-024). The builder copies tracked files as regular files. Only `--with-tests` includes the shared and skill test directories. CI runs each copy independently so a missing file cannot be supplied by the other skill.

In shipped Markdown and JSON, the builder qualifies `step` with the local plugin name, `score` with `10x-orchestrate` in both packages, and each command with its owning plugin. Scripts use Amendment 2 at runtime. Test files keep their source text. A leftover old qualified name outside tests fails the build.

Finish each run with the plugin that started it. Stage 3 will decide the public rename, migration of stored runs and policy, and removal of the three 10x forwarders. The existing run directories, branches, refs and project policy remain compatible. Reverting the stage 2 packaging change stops future publication and leaves the last build on `plugins` intact. [ADR-008](ADR-008-release-packaging-and-semver.md) covers publication and repairs.
