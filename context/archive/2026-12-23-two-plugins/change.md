---
change_id: two-plugins
title: Build two separately installable plugins from one repository
status: archived
created: 2026-12-23
updated: 2026-12-24
archived_at: 2026-12-24T21:14:40Z
---

## Notes

Stage 2 of https://github.com/xycu/agent-smith/issues/323. Stage 1 is merged: `split-orchestrate-plugins` (PR 335) and `chain-interface` (PR 341).

In scope: a build script that assembles each plugin from `shared/` and its skill folder with real files, and a built branch that holds the result; manifests and marketplace entries with one common version; hooks and the guarded step agent per plugin; the Codex import path per plugin; a CI job that builds each plugin as an install would and runs its tests from that copy alone; OpenSpec coverage for the seven `shared/test/` files that run only through the 10x chain; a full run of each chain with only its own plugin installed.

Out of scope (stage 3): new command, plugin and repository names, runtime identifier renames, migration halts, a separate OpenSpec policy file, and the breaking release.
