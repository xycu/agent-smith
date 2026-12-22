# Codex and Claude Code hook evidence, 2026-12-22

macOS, codex-cli 0.179.0, Claude Code 2.1.352, Node 24.19.0. Base `36d42f23` (v1.19.1).

## Codex source

Read at the release tags of `openai/codex`.

| Fact | Where |
| --- | --- |
| The command handler has no `args` field and does not reject unknown fields | `codex-rs/protocol/src/hooks.rs`, `HookHandlerConfig::Command`; no `args` in any release from 0.169.0 to 0.179.0 |
| `onFailure` is absent from 0.169.0 to 0.172.0, and present from 0.173.0 | same file |
| `${CLAUDE_PLUGIN_ROOT}` is replaced in the command text, and the variable is also in the environment | `codex-rs/hooks/src/engine/discovery.rs` |
| The command always runs through a shell | `codex-rs/hooks/src/engine/command_runner.rs`, `build_command` |
| A plugin hook whose approval no longer matches fails with "plugin contents changed; hook approval required" before its command starts | `codex-rs/hooks/src/engine/plugin_trust.rs`, `command_runner.rs` |
| `agent_type` is the role of a spawned agent, and is absent in the main session | `codex-rs/core/src/hook_runtime.rs` |

The [Codex hook documentation](https://developers.openai.com/codex/hooks) lists no `args`. It says a changed hook is skipped until it is trusted. In 0.179.0 that holds for a hook that was never approved, but not for one with an outdated approval, as the table below shows.

## Real Codex, scratch home, mock model

Each row installed the plugin with `codex plugin marketplace add` and `codex plugin add` into its own scratch `CODEX_HOME`, whose path has spaces. The model provider was a local mock of the Responses API that asks for one shell command and then answers `OK`. A working turn makes two model requests. The prompt was `codex exec "Reply with OK"`. "Bypassed" means `--dangerously-bypass-hook-trust`.

| Hooks | Approval | Model requests | Result |
| --- | --- | --- | --- |
| `origin/main` | bypassed | 0 | zero tokens, exit 0, no error text: the reported symptom |
| `origin/main` with `onFailure: "continue"` everywhere | bypassed | 2 | `OK`; the hooks still fail, so no guard runs |
| Probe that prints its arguments, with `args: ["ARG_ONE"]` | bypassed | 2 | the probe printed `argc=0` |
| Shell-form hooks | bypassed | 2 | `OK`, shell command ran |
| Shell-form hooks, `step-guard.mjs` missing | bypassed | 2 | shell command blocked: "PreToolUse hook failed. This hook is configured to block continuation on failure" |
| Shell-form hooks | never approved | 2 | `OK`; the hooks are skipped |
| Shell-form hooks | outdated | 0 | zero tokens, exit 0, no error text |
| Final package: shell-form hooks and `.codex-plugin/plugin.json` with `"hooks": {}` | outdated | 2 | `OK`; `hooks/list` shows no agent-smith hook, `skills/list` shows both skills, as without the manifest |

## The affected machine

`hooks/list` of `codex app-server`, read only, reported all eight hooks of the installed 1.19.0 as enabled and `modified`. The outdated approval therefore stops its turns before `node` starts. The dropped `args` would stop them again right after a new approval of 1.19.0.

## Real Claude Code

`claude -p` with `--plugin-dir` on a copy at a path that contains spaces and the literal text `$HOME`, bound as a headless `agent-smith:step` session.

| Case | Result |
| --- | --- |
| `git push --dry-run` | denied by `step-guard.mjs`; `SessionStart` and `Stop` receipts written |
| `echo guard-ok` | ran |
| `step-guard.mjs` missing, `echo guard-missing` | blocked: `failed; blocking because onFailure is "block"` |
