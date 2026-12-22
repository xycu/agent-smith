# Shared Core File Move (Stage 1, Part 1) — Plan Brief

> Full plan: `context/changes/split-orchestrate-plugins/plan.md`
> Research: `context/changes/split-orchestrate-plugins/research.md`

## What & Why

Issue #323 asks for two plugins that install separately, one for 10x and one for OpenSpec. The first step is to move the shared router out of the 10x skill, so the next change can separate the two chains.

## Starting Point

The router lives in the 10x skill, and the OpenSpec skill borrows it from there. Hooks, tools, tests and documents all name that path.

## Desired End State

The shared scripts and their tests sit in `shared/`. Users notice nothing: names, commands, settings and routing stay the same.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Packaging for stage 2 | Built branch with real files | Codex drops symlinks on install | Research |
| Size of the work | Three stages, with stage 1 as two changes | The file move must merge before the files are split | Plan |
| This change | Move whole files only | Git keeps their history under squash merge | Plan |
| Old script paths | Forwarders until stage 3 | Documented commands keep working | Plan |

You approved a forwarder for `claude-capture.mjs`. The plan also adds one each for `route.mjs` and `pr-comment.mjs`, because `docs/REFERENCE.md` documents those commands at the old path too. The cost: for these three files, `git blame` shows the history from before the move only with `-C -C`.

## Scope

**In scope:** `shared/scripts/` and `shared/test/`, fixed paths, three forwarders, ADR-026, updated guides.

**Out of scope:** the chain interface and the split of mixed files (`chain-interface`), two plugins (stage 2), new names and migration (stage 3).

## Architecture / Approach

Files move with `git mv` and keep their names and content, apart from paths and imports. The mixed files move whole, so `shared/` still imports from both skills until `chain-interface` is done.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Move shared files | `shared/` with whole files, paths fixed | A missed path breaks hooks or runners |
| 2. Docs and ADR | Updated guides and ADR-026 | `AGENTS.md` is close to its size limit |

**Prerequisites:** no other router work merges until `chain-interface` is in.
**Estimated effort:** medium; many files, little logic.

## Open Risks & Assumptions

- Runs with headless Claude steps that are in progress during the upgrade are refused afterwards, because the hook files change. Finish them first.
- Release PR 328 (1.19.1) is open. If it merges after this change, version 1.19.1 includes the move.

## Success Criteria (Summary)

- The full suite passes, and Git keeps the history of the moved scripts.
- Both pipelines and the documented script commands work as before.
- Users need to change nothing.
