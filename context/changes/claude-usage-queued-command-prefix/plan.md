# Claude usage with queued commands before the step prompt

## Overview

Recover the token figure for a fresh Claude step when queued commands copied from the parent session precede its launch prompt. The fix belongs in the two readers that establish transcript ancestry.

## Current State Analysis

The live Claude Code 2.1.354 run had six queued attachments ahead of its prompt. Both entry points returned `ambiguous-history`. Removing those six records in a scratch copy and detaching the prompt gave 853,666 tokens across seven requests in one session, matching an independent sum. This diagnoses the missed figure. A fresh live invocation will have its own total. [Live evidence](evidence/live-run-2026-12-22.md)

- `claude-transcript.mjs:278–316` projects records by UUID. Only a null-parent user gets a prompt hash and timestamp. An ordinary user with a parent fails before the final assistant’s ancestry is checked. The walk at lines 319–352 independently requires the physical root to match the launch.
- `claude-usage.mjs:319–351,373–398` also reads the agent transcript in telemetry mode. It projects attachments without their subtype, checks the launch hash at the null-parent record, then reconciles branches. This walk serves checkpoint-bound and explicit-source capture.
- `flow.mjs:698` and the CLI in `claude-usage.mjs:408–430` call the same collector. The router owns persistence. Claude owns the input transcripts and capture events.

## Desired End State

For the same settled invocation, inserting a valid queued prefix yields the same total, request count, session count and attributed identity as a prompt-first transcript. Transcript measurement reports `transcript`. Telemetry can report `verified` only after all of its existing checks pass. Resumed or inherited histories still yield bounded unavailable evidence.

## Scope

The change covers root recognition, sanitized fixtures, focused tests and the observed-token-accounting reference. Descriptor and evidence schemas, capture hooks, router dispatch, accounting arithmetic and historical run records are outside the edit scope.

## Implementation Approach

Use one structural rule on both readers’ bounded UUID projections. Starting at the physical root of the final assistant’s lineage, accept zero or more consecutive `type: "attachment"` records with `attachment.type === "queued_command"`, followed immediately by the launch-matching user prompt. That user is the logical root of the measured conversation. Use parent links even when records are serialized late. Never search ahead for any user whose text happens to match.

## Phase 1: Recognize the prompt in transcript mode

### Changes Required

**Intent** — Extend the projection and lineage check in `skills/10x-pipeline/scripts/claude-transcript.mjs`. Put the common root decision in `claude-capture-data.mjs`, which both readers already import. Keep each reader’s existing final-response and branch checks local.

**Contract** — For each measured agent, validate a single connected prefix from null to the prompt, with no branches from the prefix into other history. Every prefix node must be a queued attachment belonging to that agent and session. The prefix is those queued records alone, without the prompt. The only projected record that may name a prefix node as its parent is the next node of the chain, so a side attachment, system or progress record there is ambiguous too. Children of the matched prompt follow each reader’s existing branch rules. A prior user (including meta or tool result), assistant, other attachment or other lineage node disqualifies the prefix. Broken links, cycles, extra ordinary prompts and hash mismatches remain ambiguous. Preserve existing duplicate checks, including agreement on the projected attachment subtype. A queued attachment encountered later in the conversation follows ordinary attachment rules and cannot establish a second root.

Treat a non-root ordinary user as a prompt candidate only to validate this structure. Apply the existing launch and foreground return bounds and the first-assistant bound to the matched prompt. A background root still requires finished metadata and has no foreground return-time ceiling. Prefix timestamps do not establish freshness. Keep the existing identity, resume/reuse, child attribution and terminal snapshot checks.

**Fixtures and tests** — Extend the synthetic records in `skills/10x-pipeline/test/claude-helpers.mjs` and cases in `claude-usage.test.mjs`. Use only IDs, parent links, record kinds and required host metadata for queued records. Omit their bodies entirely. Compare a prompt-first control with one and six queued ancestors, including a background root and an attributed child. Exercise pre-launch prefix timestamps, an out-of-window prompt and a prompt after the first response. Mutate the valid chain to include a prior user or assistant, wrong subtype, wrong prompt, fork, side attachment off a prefix node, missing parent or cycle, and retain the explicit resume case. Assert the bounded reason and absence of `totalTokens` on ambiguous history.

### Success Criteria

#### Automated Verification

- Transcript fixtures accept a queued prefix and preserve prompt-first totals, request counts and invocation identity.
- Ambiguous history and invalid prompt timing produce unavailable evidence without a token subtotal.

## Phase 2: Apply the same rule to telemetry and verify both entry points

### Changes Required

**Intent** — In `skills/10x-pipeline/scripts/claude-usage.mjs`, project the queued subtype and apply the same logical-root decision during the final request’s UUID walk. Keep the telemetry path’s process/checkpoint binding, resumed-launch rejection, stop hash, terminal sequence, request membership, branch validation and counter reconciliation. Its timing evidence comes from event sequences. It does not need transcript-mode wall-clock inputs.

**Contract** — A prior user or assistant cannot be hidden behind queued nodes or on a branch off the prefix. A mismatched launch hash still yields `ambiguous-history`. Ordinary prompt-first captures, including late-serialized attachments and post-prompt branches already accepted by this reader, retain their outcomes. Conflicting duplicate structural projections must fail closed.

**Verification and documentation** — In `claude-usage.test.mjs`, exercise a checkpoint-bound fixture with and without a prefix and with the inherited-history mutations. Compare status, invocation, counts and totals to the control. Retain the explicit-source cases that use the same walk. In `result-persist.test.mjs`, reuse the native dispatch fixture and standalone CLI helper to compare the persisted immediate figure with a second read of that same settled synthetic background invocation. Describe the accepted prefix and freshness boundary in `docs/REFERENCE.md` under observed token accounting.

### Success Criteria

#### Automated Verification

- Bound telemetry verifies the queued-prefix fixture and refuses inherited history while its reconciliation tests pass.
- Router intake and the standalone collector report identical transcript accounting for the same synthetic background invocation.

#### Manual Verification

- On a qualified live host with a queued prefix, compare the immediate router figure with the standalone figure for the same background step.

## Testing Strategy

Run Phase 1 with `node --test skills/10x-pipeline/test/claude-usage.test.mjs`. For Phase 2 run `node --test --test-concurrency=2 skills/10x-pipeline/test/claude-usage.test.mjs skills/10x-pipeline/test/result-persist.test.mjs skills/10x-pipeline/test/late-usage.test.mjs skills/10x-pipeline/test/accounting-readers.test.mjs skills/10x-pipeline/test/claude-capture.test.mjs` on Node 24+. The last three cover the other callers of the collector and of `claude-capture-data.mjs`. All automated cases use local synthetic inputs.

For the manual check, repeat the scratch run with the candidate collector and a qualified interactive Claude host. Confirm the queued record shape by type and parent links alone. After the background completion notice, run `next --agent-id` for the observed agent, then invoke the standalone collector with the matching router descriptor and agent ID in the same session. Require a present `transcript` total on both, the same invocation, host version, total, request count and session count. Keep only sanitized identifiers, versions, counts and reasons. A host that produces a prompt-first transcript cannot close this criterion. A successful repeat can also supply evidence for the descriptor-contract plan’s Manual row 3.2.

## Performance and Migration

Reuse the existing bounded scans and UUID maps. Charge prefix records to the existing budgets, walk their links once per lineage and retain only the structural discriminator for attachments. Attachment text stays out of projections, logs, persisted evidence and fixtures. Replay on settled files is read-only and deterministic. Deploy both readers together. Existing descriptors and persisted evidence stay readable across versions. Rollback restores the prior reader behavior for subsequent collections and requires no data rewrite or backfill.

## Assumptions

- “Before the prompt” means ancestry. The telemetry reader explicitly permits late serialization at `claude-usage.mjs:375`.
- Freshness is measured at the matched prompt in transcript mode. The copied records describe earlier parent input, and the existing time checks apply to prompts and assistant responses. [Change requirements](change.md)
- The live repeat requires a host that emits the observed shape. The 2.1.354 report supplies a reproduction target. [Live evidence](evidence/live-run-2026-12-22.md)

## References

- [Transcript measurement](../../../skills/10x-pipeline/scripts/claude-transcript.mjs), [telemetry measurement and collector CLI](../../../skills/10x-pipeline/scripts/claude-usage.mjs)
- [Collector tests](../../../skills/10x-pipeline/test/claude-usage.test.mjs), [native intake tests](../../../skills/10x-pipeline/test/result-persist.test.mjs)
- [Observed token accounting](../../../docs/REFERENCE.md#observed-token-accounting), [related manual acceptance](../2026-11-25-claude-usage-descriptor-contract/plan.md#progress)

## Progress

### Phase 1: Recognize the prompt in transcript mode

#### Automated

- [x] 1.1 Transcript fixtures accept a queued prefix and preserve prompt-first totals, request counts and invocation identity. — 11d9e5e1
- [x] 1.2 Ambiguous history and invalid prompt timing produce unavailable evidence without a token subtotal. — 11d9e5e1

### Phase 2: Apply the same rule to telemetry and verify both entry points

#### Automated

- [x] 2.1 Bound telemetry verifies the queued-prefix fixture and refuses inherited history while its reconciliation tests pass. — 89b03163
- [x] 2.2 Router intake and the standalone collector report identical transcript accounting for the same synthetic background invocation. — 89b03163

#### Manual

- [x] 2.3 On a qualified live host with a queued prefix, compare the immediate router figure with the standalone figure for the same background step. — evidence: evidence/command-live-router-vs-standalone.md
