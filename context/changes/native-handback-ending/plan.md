# Native usage for a delivered SubagentHandback ending: Implementation Plan

## Overview

The `claude-native` collector will verify a `completed` step or a child agent that ends with a delivered `SubagentHandback` call and no closing text. Every other ending keeps its current result.

## Current State Analysis

- `collectClaudeUsage` compares the hash of the last assistant record's text with the stop's hash (`shared/scripts/claude-usage.mjs:388`). A stop with no `last_assistant_message` projects to `textHash: null` (`shared/scripts/claude-capture-data.mjs:218`).
- A null stop hash reads as empty text only for the invocation's own root launched without a `completed` status (`claude-usage.mjs:388`). A `completed` root and every child then fail with `incomplete-capture`.
- The narrow scope is deliberate: an unscoped fallback verified an agent cut off mid-tool (`context/archive/2026-11-22-claude-capture-async-agent-launch/reviews/impl-review.md`, finding F3).
- The telemetry reader drops non-text blocks, so it cannot tell a delivered hand-back from a cut-off tool call. Its transcript projection is at `claude-usage.mjs:338-349`.

### Key Discoveries:

- A structural probe of 119 local subagent transcripts that end with a hand-back (Claude Code 2.1.330 to 2.1.358, block types and links only) showed one shape: the last assistant record is one `tool_use` block, its `tool_result` record has that record as `parentUuid`, has no `is_error`, carries the text `{"success":true,"message":"Report delivered to your caller."}` as a list of text blocks, and only attachments follow.
- In 16 of those 119 the same request holds an earlier tool call, and in some a preamble text block, so the rule must judge the last record, not the whole request.
- A live 2.1.323 capture had stops with no `last_assistant_message`, and their reports were delivered by hand-back (`context/archive/2026-11-22-claude-capture-async-agent-launch/frame.md:41`).
- The Claude Code 2.1.352 binary documents the field as the "Text content of the last assistant message before stopping".
- `claudeUsageFixture` (`shared/test/claude-helpers.mjs`) builds the hook, telemetry and transcript records that the tests can mutate. `boundClaudeFixture` runs the same records through the launcher projection.

## Desired End State

A `completed` root or a child whose final assistant record is a `SubagentHandback` call with its own successful result verifies with a stop that carries no text, when every other check passes. Token totals do not change. `docs/REFERENCE.md` states the rule and ADR-018 records it. The proof is the new tests, and a live print-mode run that the owner approves.

## What We're NOT Doing

- No change to `route.mjs`, `compare`, the hooks, `claude-capture-data.mjs`, the `claude-transcript` reader or any policy file.
- No tightening of the background-launched root: it still accepts a null stop hash with an empty final record, as today.
- No acceptance of a stop that carries the report or an earlier text block. It disagrees with the final record and stays `incomplete-capture`.
- No edit of the print-mode text in `README.md` or `docs/REFERENCE.md` (limit in `change.md`, from PR #372). Its sentence that the collector refuses this ending becomes stale; Manual row 1.7 hands that to the owner.
- No paid `claude -p` run without the owner's approval.

## Implementation Approach

Keep two more ids in the existing per-record projection: the `SubagentHandback` call id on an assistant record, and the ids of successful results on a result record. At the existing comparison, a delivered hand-back on the final record lets a null stop hash read as empty text, the same way the launched root already does.

## Phase 1: Accept a delivered hand-back ending

### Overview

One collector change, its tests and the telemetry paragraph of the reference.

### Changes Required:

#### 1. Native collector

**File**: `shared/scripts/claude-usage.mjs`

**Intent**: Prove delivery from the transcript and read the missing stop text as empty text for that ending, in `collectClaudeUsage` only.

**Contract**: All four conditions, otherwise the current behaviour:

1. The final record (`finalRequest.record.uuid`) holds a `tool_use` block named `SubagentHandback` with a valid identifier.
2. A record whose `parentUuid` is that record holds a `tool_result` with that `tool_use_id`.
3. The result has no truthy `is_error`, and its text parses as JSON with `success === true`. An unparsable or missing content is not delivered and raises no new reason.
4. The stop hash is null. A non-null stop hash must still equal the final record's text hash.

The text-hash comparison itself stays, so a final record with text cannot pass on a null stop hash. The projection keeps ids only, never the report or the result text.

#### 2. Collector tests

**File**: `shared/test/claude-usage.test.mjs`

**Intent**: Prove the accepted ending and each refused one, for a `completed` root and for a child.

**Contract**: A local helper rewrites one agent's final record to the live shape (tool-only hand-back, linked list-content result, stop without `last_assistant_message`, no `assistant_response` event for that agent). Accepted cases run on both `claudeUsageFixture` and `boundClaudeFixture`, for root and child, and keep `totalTokens` at 151. Each refused case yields `incomplete-capture`, once on the root and once on the child:

- no result
- `is_error: true`
- `success: false`
- result text that is not JSON
- result of another call
- result not linked to the call
- call to another tool with a successful result
- stop that carries the report text
- closing text record after the delivered hand-back

One more accepted case, on a child: the request of the final record also holds a preamble text record and an earlier tool call before the hand-back, with no `assistant_response` event. It verifies, because delivery is judged on the last record. An `assistant_response` that names the preamble UUID still reports `snapshot-mismatch`, as today.

The helper must leave `event.sequence` gap-free: renumber the events after it removes the `assistant_response`, as the test "tool-only requests still require complete membership and settle the final request by sequence" does. A gap also reads as `incomplete-capture` and would let a refused case pass for the wrong reason. Each refused case changes one thing from the accepted shape.

The existing test "async launch: unavailable when a synchronous root or a child run has a null stop hash" stays unchanged.

#### 3. Reference and test index

**File**: `docs/REFERENCE.md`, `docs/ADR/ADR-018-no-nested-subagents.md`, `shared/test/README.md`

**Intent**: State when a missing stop text is accepted, in the usage text that describes the collector's proof.

**Contract**: In the paragraph that starts "Claude telemetry collection needs paired", say that the final record's text must match `last_assistant_message`; that a stop without it counts as empty text only for a root launched without a `completed` status, or for any agent whose final record is a delivered `SubagentHandback` call; and that, outside that background-launched root, an undelivered, failed or unmatched hand-back with no stop text is `incomplete-capture`. In the same paragraph, delete the clause "and the terminal response is required": the collector does not require it, and a tool-only hand-back ending has no text response event. Leave the print-mode section as it is. Append Amendment 11 to ADR-018: Amendment 7 accepts a null stop hash for the launched root only, and this change also accepts it for any agent whose final record is a delivered hand-back. Add the hand-back endings to the `claude-usage.test.mjs` row of the test index.

### Success Criteria:

#### Automated Verification:

- A `completed` root and a child with a delivered hand-back verify, from explicit and launcher-bound sources: `node --test shared/test/claude-usage.test.mjs`
- Every refused ending listed above stays `incomplete-capture` for root and child, and the existing collector tests pass unchanged: `node --test shared/test/claude-usage.test.mjs`
- The other collector caller tests pass: `node --test --test-concurrency=2 shared/test/claude-capture.test.mjs shared/test/accounting-readers.test.mjs shared/test/late-usage.test.mjs shared/test/compare.test.mjs`
- The only changed script is the collector: `git diff --name-only 6ab9a090 -- shared/scripts skills` prints just `shared/scripts/claude-usage.mjs`
- The telemetry paragraph of `docs/REFERENCE.md` names the delivered `SubagentHandback` rule and the print-mode section has no diff; ADR-018 Amendment 11 records the rule: `git diff 6ab9a090 -- docs/REFERENCE.md docs/ADR/ADR-018-no-nested-subagents.md`

#### Manual Verification:

- After the owner approves the paid run (about 2 US dollars), a `claude -p` pipeline through this branch's launcher in a disposable project with telemetry mode records `verified` `claude-native` figures for every executed step and `compare` adds no `usage-incomplete`; record the Claude Code version and result, or the reason it still failed
- The owner decides how to correct the print-mode sentence in `docs/REFERENCE.md` that says the collector refuses this ending

**Implementation Note**: Commit as `fix(native-handback-ending): …`, so the run branch carries a releasable commit. The Manual rows stay pending for the owner.

---

## Testing Strategy

Unit tests in `shared/test/claude-usage.test.mjs` cover the accepted ending and the refused list in Phase 1. Synthetic fixtures do not qualify a live host; Manual row 1.6 does.

## References

- Change identity and symptom: `context/changes/native-handback-ending/change.md`
- Current check: `shared/scripts/claude-usage.mjs:388`
- Same ending in the transcript reader: `shared/scripts/claude-transcript.mjs:295`
- Fail-closed boundary history: `context/archive/2026-11-22-claude-capture-async-agent-launch/reviews/impl-review.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Accept a delivered hand-back ending

#### Automated

- [x] 1.1 A completed root and a child with a delivered hand-back verify from explicit and launcher-bound sources — fbf5ef40
- [x] 1.2 Every refused ending stays incomplete-capture for root and child, and existing collector tests pass — fbf5ef40
- [x] 1.3 The other collector caller tests pass — fbf5ef40
- [x] 1.4 The only changed script is the collector — fbf5ef40
- [x] 1.5 The reference names the delivered hand-back rule and the print-mode section has no diff — fbf5ef40

#### Manual

- [x] 1.6 An owner-approved paid print-mode run records verified claude-native figures and compare adds no usage-incomplete — evidence: evidence/live-headless-run.md
- [x] 1.7 The owner decides how to correct the stale print-mode sentence — evidence: evidence/judgment-1.7-print-mode-sentence.md
