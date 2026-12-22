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
