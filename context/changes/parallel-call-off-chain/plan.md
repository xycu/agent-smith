# Off-chain parallel tool calls in the Claude usage collectors: Implementation Plan

## Overview

Both Claude usage collectors will accept a parallel tool call record that is off the final chain when it belongs to a response on that chain. Every other off-chain response stays `ambiguous-history`.

## Current State Analysis

- `collectClaudeUsage` walks from every entry off the lineage to the lineage and refuses each off-chain assistant entry before the walk (`shared/scripts/claude-usage.mjs:408-422`).
- `measureClaudeTranscript` refuses the same record in three places: exactly one countable assistant tip, no assistant record off the lineage, and every off-chain `tool_result` has its parent on the lineage (`shared/scripts/claude-transcript.mjs:321-352`).
- `launchLineage` in `shared/scripts/claude-capture-data.mjs` is the one chain helper that both collectors share.

### Key Discoveries:

- 599 local subagent transcripts: 174 off-chain records in 108 transcripts are parallel calls of a response on the chain. All of them hold only `tool_use` blocks. 159 link to the chain through records of the same response, 15 through the result of an earlier call of it. In every case the first node on the chain is an assistant record of the same response.
- 17 transcripts hold an off-chain record of another response, each after a context compaction. Those must stay refused.
- Both collectors already check session, agent and version on every record, and bind one message ID to one request and one set of counters. An accepted record therefore adds no tokens.

## Desired End State

A step whose parallel results arrive out of order gets a figure in both modes, with the same total and request count as in-order results. Everything the collectors refuse today for another reason stays refused.

## What We're NOT Doing

- No change to the router, `compare`, the hooks, the launcher or a policy file.
- No acceptance based on the response ID alone: the record must also hang from that response.
- No new check that each off-chain call has a result. The response is counted from its own counters.
- No paid run. A replay is not a live proof, and the documentation says so.

## Implementation Approach

One shared helper finds the chain node an off-chain entry hangs from, with the refusal of a missing, broken or cyclic parent that the native collector has today. A second shared predicate compares the entry with that node. The transcript collector also stops counting such a record as a second end of the conversation.

## Phase 1: Accept parallel calls of a counted response

### Overview

Shared helper, both collectors, tests and the usage text.

### Changes Required:

#### 1. Shared chain helpers

**File**: `shared/scripts/claude-capture-data.mjs`

**Intent**: Keep one definition of "hangs from the same response" for both collectors.

**Contract**: `chainAnchor(nodes, id, lineage, deadline)` returns the first lineage node above `id`. It fails with `ambiguous-history` for a null, unknown or repeated parent, and for a branch that holds both a user prompt and an assistant entry. `parallelCall(entry, anchor)` is true only when the entry holds at least one block, all of them `tool_use`, and the anchor is an assistant entry with the same message ID. The request needs no second comparison: both collectors already refuse a message ID with two requests as `conflicting-duplicate`.

#### 2. Native collector

**File**: `shared/scripts/claude-usage.mjs`

**Intent**: Replace the inline walk with the helper, and refuse an off-chain assistant entry only when it is not a parallel call.

#### 3. Transcript collector

**File**: `shared/scripts/claude-transcript.mjs`

**Intent**: Find the final message although a parallel call leaves another tip, then hold every off-chain assistant record to the same predicate.

**Contract**: A response is continued when one of its records is the nearest countable ancestor of a record with another message ID. A tip of a continued response is not the end of the conversation, and a final response written as several records still is. Exactly one other tip must remain. An off-chain `tool_result` may hang from an accepted parallel call, not from another result.

#### 4. Tests, reference and records

**File**: `shared/test/claude-usage.test.mjs`, `shared/test/README.md`, `docs/REFERENCE.md`, `docs/ADR/ADR-018-no-nested-subagents.md`, `README.md`

**Intent**: Cover both directions in both collectors and state only what is proved.

**Contract**: Accepted: results out of order, three parallel calls, a link through an earlier result, for a root and a child, with unchanged totals and request counts. In the transcript collector also a child whose Agent launch is the off-chain call, and `incomplete-capture` when its return is missing. Refused as `ambiguous-history`: another response hanging from the chain (with its own telemetry in the native fixture), another response hanging from an accepted record, a second end, the same response hanging from another node, a record with text or without blocks, a user prompt before or behind the call, a broken parent and a cycle. Refused as `conflicting-duplicate`: another request or other counters for the same message. ADR-018 gets Amendment 12.

### Success Criteria:

#### Automated Verification:

- Both collectors verify out-of-order parallel calls for a root and a child, with unchanged totals: `node --test shared/test/claude-usage.test.mjs`
- Every refused case stays `ambiguous-history` in both collectors, and the existing collector tests pass unchanged: `node --test shared/test/claude-usage.test.mjs`
- The other tests of the collectors' callers pass: `node --test --test-concurrency=2 shared/test/claude-capture.test.mjs shared/test/accounting-readers.test.mjs shared/test/late-usage.test.mjs shared/test/compare.test.mjs`
- The kept capture of the live run of 2026-12-26 verifies all four steps in a replay through the launcher binding, and `compare` on the replayed figures reports no `usage-incomplete`. The binding expires at 2026-12-27T00:02:40Z, so the figures are recorded in `evidence/replay.md`
- The transcript collector at `d23e7b17` and with this change, run over every local step launch, gives the same figure wherever the old one gave a figure; the counts are in `evidence/replay.md`
- README.md, `docs/REFERENCE.md` and ADR-018 state the rule and say that the proof is a replay

#### Manual Verification:

- An owner-approved paid print-mode run (about 2 US dollars) records verified `claude-native` figures for every executed step and `compare` adds no `usage-incomplete`

**Implementation Note**: Commit as `fix(parallel-call-off-chain): …`. The Manual row stays pending for the owner.

---

## Testing Strategy

Fixtures in `shared/test/claude-usage.test.mjs` cover the rule. A replay of real transcripts checks the shapes that Claude Code writes. Neither qualifies a live host.

## References

- Symptom and counts: `context/changes/parallel-call-off-chain/change.md`
- Live run: `context/changes/native-handback-ending/evidence/live-headless-run.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Accept parallel calls of a counted response

#### Automated

- [x] 1.1 Both collectors verify out-of-order parallel calls for a root and a child, with unchanged totals — 68171f73
- [x] 1.2 Every refused case stays ambiguous-history in both collectors, and the existing collector tests pass unchanged — 68171f73
- [x] 1.3 The other tests of the collectors' callers pass — 68171f73
- [x] 1.4 The kept capture of the live run verifies all four steps in a replay, and compare reports no usage-incomplete — 68171f73
- [x] 1.5 The transcript collector gives the same figure on every local step launch that had one — 68171f73
- [x] 1.6 README.md, docs/REFERENCE.md and ADR-018 state the rule and say that the proof is a replay — 68171f73

#### Manual

- [x] 1.7 An owner-approved paid print-mode run records verified claude-native figures for every executed step and compare adds no usage-incomplete — evidence: evidence/live-headless-run.md
