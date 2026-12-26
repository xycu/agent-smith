---
change_id: parallel-call-off-chain
title: Verify usage when a parallel tool call record is off the final chain
status: archived
created: 2026-12-26
updated: 2026-12-26
archived_at: 2026-12-26T01:22:59Z
---

## Notes

Accept an off-chain parallel tool call record of a response that is already on the final chain, in the native and transcript usage collectors, and keep every other off-chain response refused.

### Symptom

- A paid headless run on Claude Code 2.1.352 (2026-12-26, Manual row 1.6 of `native-handback-ending`, PR #376) verified three of four steps. The `plan` step was `unavailable` with `ambiguous-history`, so `compare` reported `usage-incomplete`.
- The `implement` step of the `native-handback-ending` run itself (transcript mode, 2.1.358) also got `ambiguous-history` and no total.

### Cause, observed in both transcripts

- Claude Code writes one assistant record per tool call. In a response with parallel calls, the second record is a child of the first, or of the first call's result. All of them share `requestId` and `message.id`, and repeat the same usage counters.
- When the result of the second call arrives first, the conversation continues from the result of the first call. That result is a child of the first record, so the second record, its hook attachments and its `tool_result` hang off the final chain.
- `shared/scripts/claude-usage.mjs` refuses every assistant entry off the lineage (`if (entry.type === "assistant") fail("ambiguous-history")`).
- `shared/scripts/claude-transcript.mjs` has three checks that refuse it: exactly one assistant tip, no assistant record off the lineage, and every `tool_result` off the lineage has its parent on it.
- Nothing is missing from the total. The response is on the chain and its counters are counted once.

### How common

599 local subagent transcripts of this project: 125 have an assistant record off the chain of the last response. In 108 of them every such record is a `tool_use` record of a response that is also on the chain. In 17 at least one off-chain record belongs to a different response. In all 17 the final chain starts at a `compact_boundary` record, so the earlier responses are cut off by context compaction. They must stay refused, because the chain no longer reaches the launch prompt.

Most off-chain records (159 of 174) are linked to the chain only through records of the same response. The other 15 pass through the result of an earlier call of the same response, and sometimes its hook attachment, so a rule that follows assistant parents only would miss them.

### Evidence for the fix

A scratch copy of the native collector that accepts an off-chain assistant entry when an entry on the lineage has the same request and message verified all four steps on the kept capture of the paid run: 298,623 tokens for `plan`, and the other three totals unchanged. The transcript collector has had no such trial.

### Wanted

- Both collectors accept an off-chain assistant record only when it holds a tool call of a response that is on the final chain (same message, which both collectors bind to one request) and it hangs from that response. Its own results and attachments may hang from it.
- An off-chain record of any other response stays `ambiguous-history`, also when it hangs from an accepted record. So do a second countable tip, a broken or cyclic parent, and a user prompt on the same branch as an off-chain call. The native collector keeps accepting an unanswered side prompt that no off-chain call shares a branch with, as existing tests require.
- Totals, request counts and all other reasons stay as they are, with one exception: the transcript collector now refuses a history in which a response comes back after another response continued it. No local transcript holds that shape. `compare` is not loosened.
- Regression tests for each collector: results out of order, three parallel calls, and each refused case.

### Limits

- Keep the change small: the two collectors, their tests, and the telemetry and transcript text in `docs/REFERENCE.md`. No router file.
- The print-mode sentence stays honest: print mode has not verified every step in a live run yet. A live proof is a paid run of about 2 US dollars and a Manual row: ask the owner before running it. Done on 2026-12-26 with the owner's approval: four of four steps verified, without exercising the new rule (`evidence/live-headless-run.md`).
- Start only after PR #376 is merged, because it changes the same check and the same paragraph.
