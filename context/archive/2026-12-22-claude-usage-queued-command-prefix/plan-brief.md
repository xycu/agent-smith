# Claude usage with queued commands — Plan brief

[Full implementation plan](plan.md)

## What & Why

A fresh background step on Claude Code 2.1.354 completed successfully but had no token figure. Six queued-command attachments copied from the parent session gave the step prompt a parent UUID. Both the router and standalone collector classified the history as ambiguous. [Live observation](evidence/live-run-2026-12-22.md)

## Starting Point

Both readers already have the launch prompt hash and walk the final assistant’s parent links. Each currently requires the physical root of that walk to carry the prompt.

## Desired End State

A fresh step with queued attachments receives the same figure as its prompt-first equivalent. Resumed and inherited histories remain unavailable. Telemetry still needs complete request reconciliation to report verified usage.

## Key Decisions Made

| Decision | Choice | Reason |
| --- | --- | --- |
| Identify the prompt | Follow a single chain of queued attachments from null to the launch-matching user | A hash match alone cannot exclude earlier conversation |
| Bind freshness | Apply existing transcript time bounds to that user | The prefix can contain copies of earlier parent input |
| Protect content | Retain only the attachment kind and lineage metadata | Copied commands may contain private user text |
| Verify the real host | Compare both entry points on one settled invocation | Token totals vary between runs |

## Scope

The readers, synthetic fixtures, focused tests and accounting reference are in scope. Existing ledgers and descriptors require no migration. Rollback uses the prior collector.

## Architecture / Approach

Share the prefix decision between the transcript and telemetry UUID walks. Preserve transcript settlement and telemetry reconciliation in their respective readers. Use the existing router and standalone CLI as integration boundaries.

## Phases at a Glance

| Phase | Deliverable | Risk to test |
| --- | --- | --- |
| 1. Transcript lineage | Recognize the launch prompt after queued records | Earlier conversation or an out-of-window prompt being attributed to the step |
| 2. Telemetry and entry points | Apply the same rule to bound capture and compare router intake with the CLI | Accepting a branch off the prefix or reporting different figures for one invocation |

Local verification needs Node 24+ and the existing scratch fixtures. Estimated effort is two focused implementation phases plus one interactive host run.

## Open Risks & Assumptions

UUID ancestry establishes the prefix when attachment serialization order differs. The live check requires a qualified host that actually emits queued records.

## Success Criteria (Summary)

- **Automated** — Synthetic prefixed and prompt-first transcripts agree. Invalid histories fail closed. Bound telemetry and router/CLI parity pass the focused local tests.
- **Manual** — A settled native background step with a queued prefix produces matching immediate and standalone transcript figures. This can supply the evidence for descriptor-contract Manual row 3.2.
