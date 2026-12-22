# Row 2.3: immediate router figure against the standalone collector, 2026-12-22

A synthetic change (`greet-default`, one default parameter) in a scratch project, driven by the released router 1.19.3 (`e95bbe3f`). Only counts, versions, IDs and reasons are kept here.

- **Host:** Claude Code 2.1.355, Claude desktop app, interactive main session.
- **Step:** `n: 1`, `score`, `claude/haiku/low`, router prompt passed verbatim to the native Agent tool. The host ran it in the background.
- **Intake:** `next --agent-id` ran once, after the completion notice.
- **Transcript shape:** record 0 is an `attachment` of type `queued_command` with a null parent. Record 1 is the step prompt, whose parent is record 0. This is the shape the fix covers.

| Measurement | Status | Total tokens | Requests | Sessions |
| --- | --- | --- | --- | --- |
| Router row, recorded by `next` | `transcript` | 520,204 | 5 | 1 |
| Standalone `claude-usage.mjs --agent-id`, descriptor rebuilt from the pending row | `transcript` | 520,204 | 5 | 1 |
| Independent sum of the four token counters over distinct assistant messages | n/a | 520,204 | 5 | 1 |
| Control: standalone collector from 1.19.2 (`f433791d`) on the same step | `unavailable`, `ambiguous-history` | none | n/a | n/a |

`assert.deepStrictEqual` passed on the total and the whole `usageEvidence` object of the router row and the standalone output. That covers the invocation (session, agent and launch IDs), host version, request count, session count and reconciliation.

**Result:** row 2.3 is proved.

## Limits

- The queued prefix held one record. The six-record prefix of `live-run-2026-12-22.md` was not repeated live; the fixtures cover chains.
- The step agent definition came from the plugin loaded when the session started, not from 1.19.3.
- Transcript mode only. The bound telemetry path was not exercised live.
