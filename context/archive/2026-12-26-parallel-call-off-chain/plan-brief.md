# Off-chain parallel tool calls in the Claude usage collectors: Plan Brief

> Full plan: `context/changes/parallel-call-off-chain/plan.md`

## What & Why

A paid headless run verified three of four steps. The fourth made two parallel tool calls whose results arrived out of order, which left one record off the final chain. Both collectors refuse that, so the step has no figure and `compare` reports `usage-incomplete`. Release 1.21.0 waits for this fix.

## Starting Point

Both collectors refuse every assistant record off the final chain. 108 of 599 local transcripts have only this harmless kind; 17 have an off-chain record of another response, cut off by context compaction.

## Desired End State

Such a step gets the same total as with in-order results, in telemetry and transcript mode. Every off-chain record of another response stays `ambiguous-history`.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Proof of membership | Same message ID (which both collectors bind to one request), only tool calls, and the first chain node above it is a record of that response | An ID match alone would accept a record that hangs from somewhere else. |
| Both collectors | Yes, through shared helpers | The transcript collector lost a figure for the same reason. |
| Live proof | Replay only, Manual row pending | No paid run is approved. |

## Scope

**In scope:** the two collectors, their shared data module, tests, usage text, ADR-018 Amendment 12.

**Out of scope:** router, `compare`, hooks, launcher, any paid run.

## Architecture / Approach

One helper walks from an off-chain entry to the chain. One predicate compares the entry with the node it reaches.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Accept parallel calls of a counted response | Fix, tests, docs, replay | Accepting a fork |

**Prerequisites:** PR #376 merged before this pull request opens.
**Estimated effort:** one session.

## Open Risks & Assumptions

- A later Claude Code release can write another shape. It stays refused.

## Success Criteria (Summary)

- All four steps of the kept live capture verify in a replay.
- Every fork in the tests stays refused.

## References

- `context/changes/parallel-call-off-chain/change.md`
