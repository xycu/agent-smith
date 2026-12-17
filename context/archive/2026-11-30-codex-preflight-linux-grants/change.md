---
change_id: codex-preflight-linux-grants
title: Fix Linux Codex preflight refusals on the gitdir probe and OpenSpec CLI proof
status: archived
created: 2026-11-30
updated: 2026-12-17
archived_at: 2026-12-17T00:36:16Z
---

## Notes

Live KPI codex and split runs 46460565110 and 46460572593 (source dc0648e3, Ubuntu hosted runner, Codex 0.172.0) still refuse at run-codex's permission preflight, now with visible reasons after codex-preflight-sync-output. Two blockers, one per chain. (1) 10x chain: permission-probe.mjs test-writes into the git common dir root (`<source>/.git/.agent-smith-probe-*`) as well as objects, refs, refs/heads and the worktree gitdir, but the per-run gitdir grant in run-codex.mjs (gitdirGrant) covers only `.git/worktrees/<name>`, `.git/objects`, `.git/refs` and `.git/logs`. Result: "Codex output: Error: EROFS: read-only file system, open '/home/runner/work/_temp/kpi-fixture-QxAlF6/source/.git/.agent-smith-probe-…' at permission-probe.mjs:18". The probe demands more than the grant gives; decide whether the probe drops the common-root write (check what a commit in a linked worktree actually writes, e.g. packed-refs or locks at the root) or the grant widens. (2) OpenSpec chain: proveOpenspecCli, still sandboxed, fails with "Codex cannot verify OpenSpec CLI 2.0.0 for os-apply inside its sandbox ... Codex output: spawnSync openspec EPERM". The openspec binary lives under $RUNNER_TEMP/kpi-cli/node_modules/.bin; the Linux sandbox denies spawning it. Consider moving the OpenSpec CLI proof to the host like proveCodexSkill, recorded against ADR-024's same-config rule. Minor, out of scope unless cheap: the Sonnet orchestrator's first try ran run-codex without piping the action JSON on stdin (one neutral rerun per job). Evidence: decrypted diagnostics bundles kpi-diag-46460565110-1-* and kpi-diag-46460572593-1-* (artifacts expire after 14 days). Done when both refusals are fixed with regression tests, docs/REFERENCE.md and ADR-024 updated, and a live codex/split dispatch passes the preflight in both chains.
