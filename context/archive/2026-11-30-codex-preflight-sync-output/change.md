---
change_id: codex-preflight-sync-output
title: Keep the Codex permission preflight's output on Linux
status: archived
created: 2026-11-30
updated: 2026-12-17
archived_at: 2026-12-17T00:09:49Z
---

## Notes

On Linux, run-codex.mjs's Codex permission preflight loses all output. Evidence: GitHub-hosted runner probes (debug/codex-sandbox-probe, runs 46446025573 and 46446198319, Ubuntu 26.04, Codex 0.172.0) show a sandboxed Node child launched by Node's spawn with stdio "pipe" (a Unix socketpair) drops async process.stdout.write and console.error output. It still exits with its own status. fs.writeSync(1/2), a file on stdout and a shell pipe keep the output. /bin/sh echo is unaffected. macOS (seatbelt) does not show it. Effect: the permission probe proof (permission-probe.mjs) and the toolkitUnavailable marker vanish, and the probe's failure reason too. Live KPI codex/split runs 46443955589 and 46443961504 refused with "Preflight exit: code 1" and no stdout or stderr, so the real cause of exit 1 (toolkit discovery via codex app-server, or a Git write) is still hidden. A draft fix is in git stash "run-codex preflight sync output (draft fix, see change codex-preflight-sync-output)": the probe writes only with writeSync, an uncaughtException handler and the toolkit catch write the reason to stderr, the toolkit refusal appends detail(), and there are regression tests (codex-runner.test.mjs "the sandboxed permission probe writes only synchronously", and the discovery test asserts "Codex output: ... cannot discover required skill"). Done when the preflight's proof and failure reason survive on Linux and a live codex/split run either passes or names the real exit-1 cause.
