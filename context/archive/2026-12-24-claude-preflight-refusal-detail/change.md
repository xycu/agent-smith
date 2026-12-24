---
change_id: claude-preflight-refusal-detail
title: Say why the headless Claude permission preflight refused a step
status: archived
created: 2026-12-24
updated: 2026-12-24
archived_at: 2026-12-24T01:28:40Z
---

## Notes

Make `shared/scripts/run-claude.mjs` report why its permission preflight failed. A failed probe Bash call always ends in "Claude could not demonstrate the required tool permissions and effective guard decisions.", and the probe's stderr is dropped. `shared/scripts/run-codex.mjs` already appends a bounded, sanitized tail to its refusal.

**Origin.** https://github.com/xycu/agent-smith/pull/346 leaves one correct refusal: the run root signs commits and the sandbox denies the SSH signing key. The user cannot tell from the reason that signing is the cause.

**Constraints.** Only the reason text changes. Do not weaken the proof, do not change which cases are refused, and do not edit `shared/scripts/permission-probe.mjs`, which that pull request changes.
