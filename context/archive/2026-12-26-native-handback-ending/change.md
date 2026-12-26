---
change_id: native-handback-ending
title: Verify native usage for a step that ends with a SubagentHandback call
status: archived
created: 2026-12-26
updated: 2026-12-26
archived_at: 2026-12-26T01:22:58Z
---

## Notes

Verify a `claude-native` step that ends with a delivered `SubagentHandback` call and no closing text, staying fail-closed for an agent cut off mid-tool.

### Symptom

A paid headless run on Claude Code 2.1.352 (change `claude-capture-headless`, Manual row 2.3, recorded in PR #372) finished all four steps, but every step got `usageEvidence.status: unavailable` with reason `incomplete-capture`. `compare` then reported `usage-incomplete`.

### Observed facts

- Each of the four steps returned Agent status `completed` (a foreground launch). Its last model response holds a `SubagentHandback` `tool_use` block and no text. The matching `tool_result` follows in the same transcript. Its text is `{"success":true,"message":"Report delivered to your caller."}`. After it come only attachments.
- `shared/scripts/claude-usage.mjs` (`collectClaudeUsage`, the `last.textHash !== (agent.stop.textHash ?? ...)` check) accepts a missing stop text as empty text only for a root launched in the background. A `completed` root, and any child agent, fails with `incomplete-capture`.
- Replaying the four real transcripts through the collector with synthetic hooks and telemetry gives `incomplete-capture` when `last_assistant_message` is absent, and also when it holds the hand-back report or the last text block. An empty string gives `verified`.
- `shared/scripts/claude-transcript.mjs` already handles this ending for `claude-transcript` figures.

### Not known

The launcher removed the real hook payload and telemetry of that run, so the value of `last_assistant_message` in the real `SubagentStop` event is not recorded, and a second cause is not excluded.

### Wanted

- A `completed` root and a child agent that end with a delivered `SubagentHandback` call verify, when every other check passes. Evidence of delivery comes from the transcript: the call is in the final response, and its own successful `tool_result` follows.
- An agent cut off mid-tool, a hand-back with no result, a failed result, a result of another call, or a call to another tool stays `incomplete-capture`.
- Token totals, all other reasons and the existing background-launch rule stay as they are.
- The `compare` command is not loosened.

### Limits

- Keep the change small: the native collector, its tests and the usage text in `docs/REFERENCE.md`. No router file.
- PR #372 edits the print-mode text in `README.md` and `docs/REFERENCE.md`. Do not touch that text here.
- A live proof is a paid `claude -p` run of about 2 US dollars. It is a Manual row: ask the owner before running it.
