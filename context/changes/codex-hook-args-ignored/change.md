---
change_id: codex-hook-args-ignored
title: Make the plugin hooks start on Codex, which ignores the args field
status: implemented
created: 2026-12-22
updated: 2026-12-22
archived_at: null
---

## Notes

**Origin.** On 2026-12-22 the run `claude-usage-queued-command-prefix` was suspended at its Codex plan step. With agent-smith 1.19.0 enabled in codex-cli 0.179.0, every `codex exec` turn completed with zero tokens and no model output. `codex exec "Reply with OK"` failed with the plugin on, worked with only agent-smith disabled for the call, and still failed with only ponytail disabled. The last Codex session known to work used 0.172.0.

**Two causes, each enough on its own.** Both stop the turn at the `SessionStart` hook, because that hook has `onFailure: "block"`, and both print nothing in `codex exec --json`.

1. *Dropped `args`.* Every hook was `command: "node"` plus `args`. Codex has no `args` field, so it ran bare `node`, which read the event JSON as a script and exited 1.
2. *Outdated approval.* Codex pins the approval of a plugin hook to a hash of the plugin's contents. After an upgrade the approval no longer matches, the hook fails before its command starts, and `onFailure: "block"` stops the turn. This is the state of the affected machine: all eight agent-smith hooks are listed as `modified`.

**Why it began after 0.172.0.** Codex first reads `onFailure` in 0.173.0. Before that, both failures were ignored.

**The step guard has never run on Codex.** No release from 0.169.0 (the first supported one) to 0.179.0 reads `args`, so `step-guard.mjs` was never started there. See `evidence/codex-hooks-2026-12-22.md`.

**Scope.** This change fixes the first cause and documents the second. It does not remove the second: each plugin upgrade still needs a new approval on Codex. A Codex manifest that declares no hooks would remove it; that is an owner decision, recorded in `plan.md`.

**Constraints.** The Claude Code hooks keep `onFailure: "block"`, their timeouts and their matchers. No edit of `~/.codex/config.toml` or of the installed plugin cache.
