# Native usage for a delivered SubagentHandback ending: Plan Brief

> Full plan: `context/changes/native-handback-ending/plan.md`

## What & Why

A paid headless run finished all four steps, but every step got `incomplete-capture`, so `compare` reported `usage-incomplete`. The `claude-native` collector refuses a `completed` step that ends with a `SubagentHandback` call and no closing text.

## Starting Point

The collector reads a missing stop text as empty text only for a background-launched root. It drops non-text blocks, so it cannot see whether a hand-back was delivered.

## Desired End State

A `completed` root and a child agent with a delivered hand-back verify when every other check passes. Outside the background-launched root, a cut-off, failed or unmatched ending with no stop text stays `incomplete-capture`. Totals do not change.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Evidence of delivery | Hand-back call on the final record, plus a linked result with the same id, no `is_error`, JSON `success: true` | All 119 local hand-back endings have this shape, and anything weaker could pass a failed call. |
| Stop text | Only a missing `last_assistant_message` reads as empty | A stop with different text disagrees with the transcript. |
| Preamble and earlier tool calls in the same response | Allowed | Delivery is judged on the last record, as the text check already is. |
| Background-launched root | Unchanged | The change asks to keep that rule. |
| Print-mode text | Not edited | `change.md` bars it, although PR #372 is now in the base. |

## Scope

**In scope:** `shared/scripts/claude-usage.mjs`, its tests, the telemetry paragraph of `docs/REFERENCE.md`, ADR-018 Amendment 11, one test index row.

**Out of scope:** router, `compare`, hooks, transcript reader, print-mode text, any paid run without approval.

## Architecture / Approach

The per-record transcript projection keeps the hand-back call id and the ids of successful results. The existing stop comparison uses them to decide whether a null stop hash means empty text.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Accept a delivered hand-back ending | Collector rule, tests, reference | The real stop payload of the failed run is not recorded |

**Prerequisites:** none for the automated work; owner approval for the live run.
**Estimated effort:** one phase.

## Open Risks & Assumptions

- Assumed: the real `SubagentStop` of this ending carries no `last_assistant_message`. If it carries the report or earlier text, the live run stays `incomplete-capture` and a follow-up is needed.
- A second cause is not excluded. For example, a preamble text could give an `assistant_response` whose UUID is not the final record's, which reports `snapshot-mismatch`.
- A future host that changes the result text makes the figure unavailable, never wrong.
- The print-mode sentence about the refusal stays stale until the owner acts on Manual row 1.7.

## Success Criteria (Summary)

- The accepted and refused endings are proved by tests.
- Token totals and every other reason are unchanged.
- An owner-approved live run records verified figures.
