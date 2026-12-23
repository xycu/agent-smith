Rows 2.4 and 2.5: after the release, Codex answers `OK` on the affected machine without a new hook approval, and each release PR updates the Codex manifest version.

Recorded 2026-12-23 on the affected machine: macOS, codex-cli 0.179.0, signed-in Codex with a real model.

## 2.4 Live Codex turn

- **Upgrade:** the plugin was already at 1.19.3 when this check began, so the two `codex plugin` commands were not run again. Their result was checked instead. The local marketplace copy is at `e95bbe3` (release 1.19.3), `codex plugin list` shows `agent-smith@agent-smith  installed, enabled  1.19.3`, and the plugin cache holds only 1.19.3, installed 2026-12-22 23:57:16.
- **Turn:** `codex exec --json --skip-git-repo-check -s read-only "Reply with OK"`, run at 2026-12-23 00:04 in an empty scratch folder, exited 0:

```text
{"type":"item.completed","item":{"id":"item_0","type":"agent_message","text":"OK","phase":"final_answer"}}
{"type":"turn.completed","usage":{"input_tokens":16663,"cached_input_tokens":4352,"cache_write_input_tokens":0,"output_tokens":5,"reasoning_output_tokens":0}}
```

- **Plugin on:** the plugin was enabled for the turn, and its session record names both skills, `agent-smith:10x-pipeline` and `agent-smith:openspec-pipeline`.
- **No approval:** `~/.codex/config.toml` was last changed at 2026-12-22 22:47:46, before 1.19.3 was installed, so no hook was approved for this version. The eight old approval entries are still in that file.

## 2.5 Release PRs

`git show <release commit> -- .codex-plugin/plugin.json`:

| Release PR | Commit | Manifest version |
| --- | --- | --- |
| #331, the first one after the fix (#330) | `f433791d` | 1.19.1 to 1.19.2 |
| #333 | `e95bbe3f` | 1.19.2 to 1.19.3 |

`node tools/version-check.mjs` at `e95bbe3f`: `version-check: OK (1.19.3)`.
