---
change_id: split-orchestrate-plugins
title: Move the shared router files into shared/ (stage 1, part 1 of the plugin split)
status: archived
created: 2026-12-22
updated: 2026-12-25
archived_at: 2026-12-25T00:03:41Z
---

## Notes

GitHub issue #323: Split agent-smith into two separately installable skills, /10x-orchestrate and /openspec-orchestrate, on a shared core

Source: https://github.com/xycu/agent-smith/issues/323. The issue holds the full scope, the coupling table, the acceptance criteria, the decided names and the out-of-scope list; its coupling claims were checked at e9db151.

Scope decided on 2026-12-22: issue #323 is delivered in three stages, and stage 1 as two changes. This change moves the shared files into `shared/`. The change `chain-interface` then separates the two chains. The result is still one plugin with the same names and behavior. Stage 2 builds two plugins on a built branch. Stage 3 renames, migrates and releases. Stages 2 and 3 get their own change folders and reuse the research here.
