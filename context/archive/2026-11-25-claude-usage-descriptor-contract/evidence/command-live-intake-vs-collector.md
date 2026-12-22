# Row 3.2: immediate report against the collector, 2026-12-22

One background native step on Claude Code 2.1.355 (Claude desktop app, interactive main session), driven by the released router 1.19.3 (`e95bbe3f`) in a scratch project. The launch ID was kept through the background hand-back and passed to `next --agent-id`. Status was read immediately after intake.

| Measurement | Status | Total tokens | Requests | Sessions | Host version |
| --- | --- | --- | --- | --- | --- |
| Router row after `next` | `transcript` | 520,204 | 5 | 1 | 2.1.355 |
| Standalone `claude-usage.mjs --agent-id`, same invocation | `transcript` | 520,204 | 5 | 1 | 2.1.355 |

The total and the whole `usageEvidence` object are identical, including session, agent and launch IDs. No late recheck was needed.

**Result:** row 3.2 is proved. The same run proves row 2.3 of `claude-usage-queued-command-prefix`; its `evidence/command-live-router-vs-standalone.md` holds the full record, the control on 1.19.2 and the limits.
