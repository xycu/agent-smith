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

## Amendment 4 — Public names and migration (2026-12-26)

Stage 3 gives the two plugins and every runtime name their final form and releases them as 2.0.0. Version 1 was one plugin, `agent-smith`. Version 2 has no combined plugin.

### Names

| Item | Version 1 | Version 2 |
| --- | --- | --- |
| Plugins | `agent-smith` | `10x-orchestrate`, `openspec-orchestrate` |
| Commands | `/agent-smith:10x-pipeline`, `/agent-smith:openspec-pipeline` | `/10x-orchestrate`, `/openspec-orchestrate` |
| Skill folders | `skills/10x-pipeline`, `skills/openspec-pipeline` | `skills/10x-orchestrate`, `skills/openspec-orchestrate` |
| Catalog on `main` | `agent-smith` | `10x-orchestrate` |
| Catalog on `plugins` | `agent-smith-plugins` | `10x-orchestrate` |
| Repository | `xycu/agent-smith` | `xycu/10x-orchestrate` |
| Run folder in a change | `agent-smith/` | `orchestrate/` |
| Run branch and worktree | `agent-smith/<id>`, `.claude/worktrees/agent-smith-<id>` | `orchestrate/<id>`, `.claude/worktrees/orchestrate-<id>` |
| Rollback refs | `refs/agent-smith/` | `refs/orchestrate/` |
| Pull request markers | `agent-smith:pr`, `agent-smith:pr-report` | `orchestrate:pr`, `orchestrate:pr-report` |
| Project policy | `context/foundation/agent-smith-policy.json` for both chains | `context/foundation/orchestrate-policy.json` (10x), `openspec/orchestrate-policy.json` (OpenSpec) |
| Commit co-author | `Agent Smith <agent-smith@ksycki.pl>` | `Orchestrate <orchestrate@ksycki.pl>` |

The runtime names are the same in both plugins. A lock, a branch or a run folder therefore means the same thing to each of them, and one plugin still sees the runs of the other.

### Policy files

Each chain owns the path of its project policy. A run reads the shared policy, the policies of the installed skills and then the file of its own chain. A project with both chains repeats shared keys in both files. This replaces the single override file of ADR-013.

### Migration

Version 2 does not convert the state of version 1. It stops before it writes anything, and the user finishes the run with the last 1.x release.

- **GIVEN** a live change that holds the state of version 1 **WHEN** a command that works on live runs starts **THEN** it **MUST** stop, name the file and refer to the last 1.x release.
- **GIVEN** a finished run of version 1 that is not archived **WHEN** a command that works on live runs starts **THEN** it **MUST** stop in the same way.
- **GIVEN** a linked worktree on a branch under `agent-smith/` **WHEN** setup of a new run starts there **THEN** it **MUST** refuse, because the new run would publish the commits of that branch.
- **GIVEN** a branch under `agent-smith/` **WHEN** `open-pr.mjs` selects a base on its own **THEN** it **MUST NOT** select that branch.
- **GIVEN** an archived run of version 1 **WHEN** `verify-archive` or `compare` reads it **THEN** it **MUST** accept the old run folder.
- **GIVEN** a project that still has the policy file of version 1 **WHEN** a command loads the policy **THEN** it **MUST** stop and name the two new files.
- **GIVEN** a step of version 2 **WHEN** its command writes under `refs/agent-smith/` **THEN** the step guard **MUST** refuse it, because those refs can hold the only copy of failed work.
- **GIVEN** the catalog on `main` **WHEN** a release changes it **THEN** the entry `renames` from `agent-smith` to `10x-orchestrate` **MUST** stay.

### Catalog

The catalog on `main` lists both plugins. Each entry points at its folder on the branch `plugins` with a `git-subdir` source. A user therefore installs the tested build and not the source tree. `renames` moves an installed `agent-smith` to `10x-orchestrate` on Claude Code at the next start. Codex has no such entry, so its users remove the old marketplace and add the new one. The local name of a marketplace that a user already added does not change.

### Development identity

The manifests in the root of the source tree name the plugin `orchestrate`, display name `Orchestrate (development)`. They serve `--plugin-dir` and the tests. No catalog lists this plugin. The builder replaces its agent names with those of each built plugin.

The three commands that the 10x skill forwarded to `shared/scripts/` are removed. `tools/test/old-names.test.mjs` fails when a name of version 1 appears outside its list of allowed places.

### Alternatives rejected

- **Convert old runs.** The state holds hashes, branch names, refs and hook revisions. A wrong conversion could lose work.
- **Read both names for one more release.** Every reader would need two paths, and two versions could work on one run at the same time.
- **Continue finished runs in the same change.** The change folder would then hold two run folders.
- **One policy file for both chains.** A project with only OpenSpec would still need the folder `context/`.
- **Two pull requests, runtime names first.** Users would migrate twice.
- **Keep the repository name.** Every address would keep the name that the release removes.
- **Remove the manifests in the root.** The tests and `--plugin-dir` would need a built copy each time.

### Rollback

Reverting the squash commit restores the old names in the source. Runs started with version 2 then need version 2 to finish, for the same reason as above. A published 2.0.0 build stays on `plugins`; correct a fault with a new release (ADR-008).
