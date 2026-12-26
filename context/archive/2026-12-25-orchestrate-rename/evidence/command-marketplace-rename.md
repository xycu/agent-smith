# Marketplace rename probe (2026-12-25)

Tools: Claude Code 2.1.352, codex-cli 0.180.0, OpenSpec 2.0.0, macOS.

Isolation: every `claude` command ran with its own `CLAUDE_CONFIG_DIR` and every `codex` command with its own `CODEX_HOME`, all inside the session scratchpad. The user's installed plugins were not read or changed. No model was called.

## Setup

A local HTTP server served one scratch git repository:

- `main` first held the real v1.20.0 tree (marketplace `agent-smith`, one plugin with source `./`).
- `plugins` held the output of `tools/build-plugins.mjs`, with the skill folders and the frontmatter names already renamed.
- `main` then moved to a new catalog: name `10x-orchestrate`, `"renames": { "agent-smith": "10x-orchestrate" }`, and two entries with a `git-subdir` source (`url` of the same repository, `path: plugins/<name>`, `ref: plugins`).

`claude plugin validate` accepted the new catalog.

## Claude Code

| Case | Command | Result |
| --- | --- | --- |
| Installed user updates | `claude plugin marketplace update agent-smith` | Exit 0. The registration keeps the key `agent-smith`. `enabledPlugins` now holds `10x-orchestrate@agent-smith: true`. The next plugin command installed the new plugin; its files equal the build. |
| Installed user updates the plugin only | `claude plugin update agent-smith@agent-smith` | `Plugin "agent-smith" not found`, exit 1. The migration was complete anyway. |
| Installed user does nothing | none | Nothing changes. |
| Migrated user adds the second plugin | `claude plugin install openspec-orchestrate@agent-smith` | Works. |
| Migrated user uses the new marketplace name | `claude plugin install openspec-orchestrate@10x-orchestrate` | Fails: no marketplace has that name. |
| Migrated user adds the marketplace again | `claude plugin marketplace add <url>` | Reports that it is already on disk and keeps the old key. |
| Fresh user | `claude plugin marketplace add <url>`, then install both | Marketplace `10x-orchestrate`; both plugins install as `<name>@10x-orchestrate`. |
| Fresh user also needs the old version | `claude plugin marketplace add <url>#v1.20.0` | Works. It registers `agent-smith` beside the new one. |
| Migrated user also needs the old version | the same command | Fails: `Cannot add marketplace "agent-smith": its source doesn't match its extraKnownMarketplaces entry`. The user must first remove the marketplace, which also uninstalls its plugins, or load a checkout of the tag with `claude --plugin-dir`. |

## Codex

| Case | Command | Result |
| --- | --- | --- |
| Installed user upgrades | `codex plugin marketplace upgrade agent-smith` | ``upgraded marketplace name `10x-orchestrate` does not match configured marketplace `agent-smith` ``, exit 1. The old plugin keeps working. |
| Installed user moves by hand | `codex plugin remove agent-smith@agent-smith`, `codex plugin marketplace remove agent-smith`, `codex plugin marketplace add <repo>`, `codex plugin add 10x-orchestrate@10x-orchestrate` | Works. Codex accepts the `git-subdir` source. |
| Old version beside the new one | `codex plugin marketplace add <repo> --ref v1.20.0` | Works. |
| Control: the marketplace name stays `agent-smith` | upgrade | The upgrade succeeds, but Codex ignores `renames`: the new plugins show as not installed and the old entry stays. |

## Repository redirect

The server answered the old repository URL with a 301 to a new one. `marketplace add` and `update` (Claude Code) and `add` and `upgrade` (Codex) followed it.

## OpenSpec policy file

`openspec/orchestrate-policy.json` was present in a scratch project. `openspec list`, `validate --all --strict`, `status` and `archive` gave the same result with and without it, and the file survived the archive.

## Bare command: not proven

`claude -p` ran with an invalid API key and `--plugin-dir` for both built plugins. The init event listed `10x-orchestrate:10x-orchestrate` and `openspec-orchestrate:openspec-orchestrate`. The runs with `/10x-orchestrate`, `/openspec-orchestrate` and an unknown command all ended with the same `Invalid API key` text, so the probe cannot tell whether the bare form resolves. The Claude Code skills page says the bare form works unless another command has the name. This stays an acceptance row for a fresh session.
