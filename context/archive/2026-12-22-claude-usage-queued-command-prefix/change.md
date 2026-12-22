---
change_id: claude-usage-queued-command-prefix
title: Claude token figures lost when the host puts queued commands before the step prompt
status: archived
created: 2026-12-22
updated: 2026-12-22
archived_at: 2026-12-22T23:02:51Z
---

## Notes

**Origin.** A live run on 2026-12-22 for Manual row 3.2 of `claude-usage-descriptor-contract`. See `evidence/live-run-2026-12-22.md`.

**Symptom.** On Claude Code 2.1.354 a native background step ends with `usageEvidence` `unavailable`, reason `ambiguous-history`, and no token figure. The router and the standalone collector give the same answer. The step itself passes and its identity and host version are captured correctly.

**Cause.** The host writes copies of the parent session's earlier user messages at the top of the subagent transcript, as `attachment` records of type `queued_command`. The step prompt then has a non-null `parentUuid`. `measureClaudeTranscript` in `skills/10x-pipeline/scripts/claude-transcript.mjs` expects the prompt to be the root record, so the check at line 312 (a non-root user record that is neither meta nor a tool result) refuses it. The lineage check at line 344 (the root must carry the launch prompt) would refuse it next.

**Direction to weigh in planning.** Accept a leading chain of `queued_command` attachments only when it comes before the step prompt, holds no user or assistant record, and the prompt still matches the launch prompt hash. Treat that prompt as the root for the time and lineage checks.

**Constraints.**
- Resumed or inherited history is still refused with `ambiguous-history`. This includes a transcript with an assistant or user record before the prompt, and a prompt that does not match the launch.
- Transcripts that start with the prompt keep their current result.
- Attachment text is user content. It never reaches evidence, logs or fixtures.
- Check the bound telemetry path in `claude-usage.mjs`, which also requires the root record to be the prompt.

**Done when.**
- A fixture with leading `queued_command` records gives a `transcript` figure, and the refusal cases above have tests.
- A repeat of the live run on a host with this record shape gives the same figure from `next` and from the standalone collector. That run can also close row 3.2 of `claude-usage-descriptor-contract`.
