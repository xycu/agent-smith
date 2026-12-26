<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Off-chain parallel tool calls in the Claude usage collectors

- **Plan**: context/changes/parallel-call-off-chain/plan.md
- **Mode**: Deep (inline, no child agent)
- **Date**: 2026-12-26
- **Verdict**: REVISE
- **Findings**: 0 critical, 5 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths 8/8 present at `d23e7b17`. Symbols confirmed: `collectClaudeUsage`, `measureClaudeTranscript`, `launchLineage`, `recordOnce`. The cited line ranges are correct. Brief and plan agree. Progress matches the phase. Amendment 12 is the next free number in ADR-018.

## Central question: can the rule produce a wrong figure?

No record set was found that gives a wrong total or request count.

- **Native.** The total comes from telemetry. Every transcript request must be in telemetry for the same agent, and every telemetry request without a transcript entry needs its own response event. An accepted record shares its request with a chain record, so it can neither add nor hide a request.
- **Transcript.** The total sums distinct message IDs over all records, on the chain or off it. An accepted record shares its message with a chain record, and unequal counters are `conflicting-duplicate`.
- **Tip rule.** It selects the end but is not the safeguard. Every other off-chain assistant record must still pass the predicate, so a wrongly selected end leaves the true end off the chain and the step is refused. Two unfinished branches leave two tips and are refused.
- **Limit, not new.** A request that was sent but left no transcript record is invisible to the transcript collector. `docs/REFERENCE.md` already discloses this undercount.

Checks, all on copies of `d23e7b17` outside the repository, with a prototype written from the plan text:

| Check | Result |
| --- | --- |
| Existing `claude-usage.test.mjs` on the prototype | 161 of 161 pass |
| Kept live capture, prototype | all four steps verified: 298,623, 420,798, 714,316, 351,328 |
| Real transcript collector on 203 local step launches, base against prototype (with the F1 fix) | 164 figures unchanged, 22 recovered from `ambiguous-history`, 1 changed to `incomplete-capture`, no figure lost |
| The 22 recovered figures against a separate sum per request | 22 of 22 equal; none has child agents |
| Rule modelled over 913 local subagent transcripts | 198 accepted off-chain calls, no accepted transcript has a message missing from the chain |

## Findings

### F1 — Native collector starts to accept a user prompt mixed with an off-chain call

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1, items 1 and 2; Desired End State
- **Detail**: `change.md` says an off-chain user prompt stays `ambiguous-history`. The plan drops this case from its refused list, and `chainAnchor` looks only at the first chain node, not at the nodes it passes. Two record sets, with `A1` on the chain and `A2` a tool call of the same response:
  - `A1 → user prompt → A2`
  - `A1 → A2 → user prompt`

  For a root and a child, the base native collector gives `ambiguous-history` and the prototype gives `verified`, 151 tokens, 4 requests. The transcript collector refuses both (`claude-transcript.mjs:348`). The total is still right, but this breaks "Everything the collectors refuse today for another reason stays refused". An off-chain prompt with no off-chain call is already accepted by the native collector today, and the test "telemetry preserves verified usage with queued ancestors" requires that. So `change.md` is wrong about that one case.
- **Fix**: In `chainAnchor`, fail with `ambiguous-history` when the walked path, including the start entry, holds both a `user` and an `assistant` entry. Add both sets to the refused tests.
  - Strength: Keeps today's refusals and today's accepted side prompt. Tried on the prototype: both sets are refused and 161 of 161 tests pass.
  - Tradeoff: One more condition in the shared helper.
  - Confidence: HIGH — executed. The simpler rule "refuse every off-chain user prompt" was also tried and fails two existing tests.
  - Blind spot: No real transcript with this shape was found.
- **Decision**: FIXED in the plan and the implementation

### F2 — The predicate leaves its edge values to the code

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, item 1, `parallelCall` contract
- **Detail**: Three values are undecided.
  - Empty content: `content: []` satisfies "nothing but `tool_use` blocks" with `every`. The prototype accepts it in both collectors.
  - Missing request: `requestId` is optional in the transcript collector (`claude-transcript.mjs:291`). When both records lack it, `undefined === undefined` passes and the match is by message only.
  - Synthetic record: it has no `message` on its node, so two of them also compare as equal.

  Also, nodes go through `recordOnce` (`claude-transcript.mjs:320`). With `request` added to the node, two copies of one UUID where one lacks `requestId` change from a figure to `conflicting-duplicate`. No local transcript has a repeated UUID.
- **Fix**: State in the contract: at least one block, all `tool_use`; message and request both present and equal. Add one refused test for empty content and one for a missing request. Accept the stricter duplicate result, or keep the request out of the `recordOnce` comparison.
- **Decision**: FIXED in the plan and the implementation

### F3 — No criterion proves the transcript collector on real transcripts

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Success Criteria; Testing Strategy
- **Detail**: The Desired End State covers both modes, and the Testing Strategy promises a replay of real transcripts. Criterion 1.4 replays only the telemetry capture. `change.md` says that the transcript collector has had no trial. All criteria can pass while that half is proved by fixtures alone.
- **Fix**: Add an Automated criterion and a Progress row: run the base and the new transcript collector over local step launches; no existing figure changes, and each recovered figure equals a separate per-request sum. This review did it on a prototype (164 unchanged, 22 recovered), so it is feasible.
- **Decision**: FIXED in the plan and the implementation

### F4 — Criterion 1.4 has no command, no location and an expiry

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Success Criteria, Automated; Progress 1.4
- **Detail**: "The kept capture" names no path and no command. It is in a temporary scratch folder that a cleanup can remove. `assertCaptureAvailable` (`claude-capture-data.mjs:125-127`) also refuses a bound capture older than 24 hours with `missing-source`. This capture was created at 2026-12-26T00:02:40Z, so a bound replay stops working at 2026-12-27T00:02:40Z.
- **Fix**: Name the capture and the replay command, run it before the expiry, and save the figures in `evidence/` of this change. A later replay needs explicit sources instead of the binding.
- **Decision**: FIXED in the plan and the implementation

### F5 — The test list misses parallel Agent launches and an easy false pass

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, item 4
- **Detail**:
  - The transcript collector finds children through the launch records. An off-chain `Agent` call is the one accepted record that adds tokens, those of its child. The plan has no test for it, and none of the 22 recovered real figures has children. The prototype is right: 151 tokens with the child launched off the chain, `incomplete-capture` when its result or launch record is missing.
  - `change.md` also requires a second countable tip to stay refused. The plan's list omits it.
  - A native test for "another response" must add a matching `api_request` event. Without it the collector stops earlier with `snapshot-mismatch` (`claude-usage.mjs:379`), and the new rule is never reached.
- **Fix**: Add the off-chain Agent launch (accepted, plus missing result) and the second tip for the transcript collector. State that native fork fixtures include telemetry for the other response.
- **Decision**: FIXED in the plan and the implementation

### F6 — The "real forks" are probably context compaction

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Key Discoveries; brief, Starting Point
- **Detail**: Of 913 local transcripts, 37 have more than one unfinished end. In all 37 the later part starts at a `system` record with subtype `compact_boundary` and a null parent. They are compacted agents, not forks. The review did not see the list of the plan's 17, so the match is likely, not proved. Refusing them stays correct, because the prompt is no longer the root of the chain.
- **Fix**: Check the 17 and call them compacted histories where that is true, also in ADR-018. Leave support for compaction out of this change.
- **Decision**: FIXED in the plan and the implementation

### F7 — "Continued by another message" needs an exact definition

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, item 3
- **Detail**: The existing `ancestors` set also holds earlier records of the same response. If "continued" is read as "a record of this message is in `ancestors`", a final response written as two records counts as continued. With a parallel tip present, no tip remains and a good step is refused. This was reasoned from the code, not run. It cannot cause a wrong figure.
- **Fix**: Define it: a response is continued when one of its records is an ancestor of a countable record with a different message ID. Add an accepted test with a two-record final response.
- **Decision**: FIXED in the plan and the implementation

### F8 — Name the sentences that become false

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, item 4; criterion 1.5
- **Detail**: The plan names files only. At `d23e7b17` the affected text is `docs/REFERENCE.md:499` (only the tool-result branch is accepted), `docs/REFERENCE.md:552` ("the collector refuses it") and the rule text near `docs/REFERENCE.md:501`. `README.md:170` and `README.md:178` say that print mode does not verify every step and that no headless run has done so. Both stay true until row 1.6 passes.
- **Fix**: List these lines in item 4 and keep the two README statements.
- **Decision**: FIXED in the plan and the implementation

## Not checked

- A live run, and any Claude Code version other than those in the local transcripts and the kept capture.
- The unfinished implementation in the working tree, by instruction.
- The caller tests of criterion 1.3 on the prototype.
- `compare` on the replayed figures.
