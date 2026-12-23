---
change_id: plugin-identity
title: Let two differently named copies of the plugin run without affecting each other
status: archived
created: 2026-12-23
updated: 2026-12-24
archived_at: 2026-12-23T23:54:43Z
---

## Notes

First of the two pull requests of stage 2 of https://github.com/xycu/agent-smith/issues/323. The second is `two-plugins`, which holds the shared research (`context/changes/two-plugins/research.md`) and builds the plugins.

In scope: the plugin name read from the manifest at run time; session variables per plugin; tests that run two differently named copies side by side; OpenSpec coverage for the seven `shared/test/` files that run only through the 10x chain.

Out of scope: the build script, the built branch, CI and Live KPI changes (`two-plugins`), and everything of stage 3.
