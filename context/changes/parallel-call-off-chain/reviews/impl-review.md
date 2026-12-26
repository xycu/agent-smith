<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Off-chain parallel tool calls in the Claude usage collectors

- **Plan**: context/changes/parallel-call-off-chain/plan.md
- **Scope**: Full plan, `origin/main` (`a28e474f`) to `aec3f4a0`
- **Reviewed phases**: 1
- **Date**: 2026-12-26
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | WARNING |

No record set was found that gives a wrong total or a wrong request count. Manual row 1.7 is pending and correctly unchecked.

## What was run

All experiments ran on `git archive` copies outside the worktree.

| Check | Result |
| --- | --- |
| `claude-usage.test.mjs` | 224 of 224 pass |
| The new tests against the scripts of `origin/main` | 16 fail: every accepted case, and "hanging from a later response" for the transcript collector (F1). The other refused cases pass on both, as they should |
| `claude-capture`, `accounting-readers`, `late-usage`, `compare` tests | 103 of 103 pass |
| Differential fuzz of both collectors, three seeds, 45,486 generated flat histories | No wrong total. Each new figure agrees with a separate linear-history check. One old figure is lost (F1) |
| Transcript collector over 203 local step launches | 164 figures unchanged, 22 recovered, 1 changed to `incomplete-capture`, 15 still `ambiguous-history`, 1 `resource-limit` |
| The 22 recovered figures against a separate sum per request | 22 of 22 equal, none has children |
| The seven steps of the `native-handback-ending` run | Step 4 gives 2,628,689; the other six are identical |
| Kept live capture through the binding | 298,623, 420,798, 714,316, 351,328, all verified; `origin/main` refuses step 1 |
| 14 mutations of the new code | 10 killed, 4 survived (F4, F6; one is in code older than this change) |

Histories built by hand and refused by the new code: a synthetic record off the chain, a call behind one, a resumed second Agent, an unfinished second Agent, an orphan attachment (native) and a call behind `compact_boundary` (native). Two parallel Agent launches with the second return first give the right transcript figure: 185 tokens, 6 requests, 3 contexts.

Three odd histories that `origin/main` refuses now get a figure, and the total is right in each: an off-chain call without a result (both collectors, a stated decision of the plan), a call of the same response behind a `compact_boundary` record (transcript only), and a repeated UUID whose first copy holds text and whose last copy holds only a tool call (native only, where the last copy wins as before). No local transcript has an off-chain call without a result.

## Findings

### F1 — The transcript collector refuses one history that `origin/main` accepts

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: shared/scripts/claude-transcript.mjs:337-350
- **Detail**: `continued` is applied also when there is only one tip. If a message ID appears again after another response, that single tip is dropped and no end remains. Two record sets:
  - `msg-0 → result → msg-1 (thinking) → msg-0 → msg-1 (text)`: 117 tokens on `origin/main`, `ambiguous-history` now. The native collector still verifies it.
  - `msg-0 → result → msg-1 (text) → msg-0 (tool call)`: with a background root, 117 tokens on `origin/main`, `ambiguous-history` now. With a foreground root the reason changes from `snapshot-mismatch` to `ambiguous-history`.

  This contradicts "all other reasons stay as they are" in `change.md`. The effect is a missing figure, never a wrong one. None of 915 local subagent transcripts has a message ID that appears again on the chain.
- **Fix**: Keep the stricter code and state the exception in `change.md`. The alternative is to apply `continued` only when more than one tip exists. That was tried: the fuzz then shows no lost figure and no changed `snapshot-mismatch`, but the two transcript tests "hanging from a later response" must then expect `snapshot-mismatch`.
- **Decision**: ACCEPTED, stricter code kept and the exception stated in change.md and ADR-018

### F2 — The `compare` result in the evidence needs a flag that the text does not name

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/parallel-call-off-chain/evidence/replay.md:16
- **Detail**: The text says that `compare` "reported `comparable: true` and no reasons". On the same clone, `route.mjs compare collapse-dashes --baseline <clone>` gives `comparable: false` with `baseline-not-pinned`. Only with `--unpinned` does it give `comparable: true`, no reasons and the warning `baseline-unpinned`. Criterion 1.4 itself holds, because `usage-incomplete` is absent in both cases.
- **Fix**: Name `--unpinned` and the `baseline-unpinned` warning in that sentence.
- **Decision**: FIXED in evidence/replay.md

### F3 — The walk to the chain is quadratic in the depth of a branch

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: shared/scripts/claude-capture-data.mjs:89-102; shared/scripts/claude-transcript.mjs:339-349
- **Detail**: `chainAnchor` starts again for each off-chain entry, as the old native walk did, and costs about twice as much per node. It now obeys the 2-second read deadline; the old walk did not. One off-chain attachment branch in the native collector:

  | Depth | `origin/main` | Now |
  | --- | --- | --- |
  | 1,000 | 53 ms | 95 ms |
  | 3,000 | 411 ms | 816 ms |
  | 6,000 | figure in 1,826 ms | `resource-limit` |
  | 12,000 | figure in 8,123 ms | `resource-limit` |

  The transcript `continued` walk has the same shape: 2,000 calls below 2,000 attachments take 1.4 s, and 8,000 below 8,000 give `resource-limit`. The deepest local branch is 383 nodes, and the run over 203 launches takes the same time on both versions. The limits hold and the failure is closed.
- **Fix**: None needed now. If deep branches appear, remember the anchor of each visited node.
- **Decision**: ACCEPTED, no change: the walk obeys the deadline

### F4 — Two gaps in the tests

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: shared/test/claude-usage.test.mjs, "transcript refuses a final response with two ends"
- **Detail**:
  - That test adds another response, not a second end of the final response. It still passes when `tips.length !== 1` is weakened to `tips.length < 1`, because the parallel-call check refuses the other response. No test protects the one-tip rule.
  - No test has two Agent launches in one response with the second return first. The nearest test moves the only launch off the chain. The case works (see above).
- **Fix**: Rename the test, or give the final response two tool-call children so that only the tip rule refuses it. Add the two-Agent case.
- **Decision**: FIXED with two tests, and the old test renamed

### F5 — Four sentences are stale or too broad

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: see the list
- **Detail**:
  - `shared/scripts/claude-transcript.mjs:325`: "The final assistant must be the only countable tip." A parallel call can now be another tip.
  - `docs/ADR/ADR-018-no-nested-subagents.md:159`: "each a child of the one before". `change.md` counts 15 of 174 records that hang from the result of an earlier call.
  - `docs/REFERENCE.md:538`: the rule names a user prompt on the parent path only. A prompt behind the call is refused too. The ADR has this right.
  - `context/changes/parallel-call-off-chain/plan-brief.md`: "17 have a real fork" and "Same message and request". The 17 are compacted histories, and the predicate compares the message only.

  The other changed statements in `README.md`, `docs/REFERENCE.md`, ADR-018 and `shared/test/README.md` are true. `README.md:178` ("no headless run has done so yet") stays true.
- **Fix**: Correct the four sentences.
- **Decision**: FIXED

### F6 — `parallelCall` has guards that nothing can reach, and one condition is hard to read

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: shared/scripts/claude-capture-data.mjs:109-110; shared/scripts/claude-transcript.mjs:364-366
- **Detail**: Both collectors set `toolCalls` only on assistant records whose message ID already passed `identifier`, so `identifier(entry.message)` cannot be false there. Removing it, or `anchor.type === "assistant"`, fails no test. The second guard only matters for a user record that carries a message ID. In the transcript loop, a ternary with a nested `||` chain decides the refusal for three record types in one `if`.
- **Fix**: Drop `identifier(entry.message)`. Split the transcript condition into one `if` for assistants and one for the other types.
- **Decision**: FIXED

## Not checked

- A live run (Manual row 1.7), and Claude Code versions other than those in the local records.
- Random histories with child agents. Children were covered by the fixtures and the hand-built cases only.
- The full test suite. CI runs it.
- Whether the live run's own `compare` also used `--unpinned`; its evidence does not say.

The review ran inline without sub-agents and did not stamp `change.md`, both by instruction.
