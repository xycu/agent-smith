# Row 1.6: live print-mode run, 2026-12-26

**Result: proved by a second run the same day, recorded at the end of this file.** In the first run, three of four steps recorded `verified` `claude-native` figures. The `plan` step stayed `unavailable` with `ambiguous-history`, so `compare` still reported `usage-incomplete`. Row 1.6 stayed pending after it.

## Setup

- One owner-approved paid run. Claude Code 2.1.352, the launcher and collector of this branch at `68b72658`, a disposable project in a linked worktree, `claudeCapture.mode: "telemetry"`.
- Launcher arguments: `-p --model sonnet --permission-mode auto --output-format stream-json --verbose "/agent-smith:10x-pipeline collapse-dashes ... --rigor lean --provider-mode claude"`.
- Exit status 0, pipeline outcome `done`, 355 seconds, reported cost $2.24.
- A side loop copied the private capture (hashes, identifiers and counters) while the run was live, because the launcher removes it at exit.

## Figures

| Step | Status | Tokens | Reason |
| --- | --- | --- | --- |
| 1 plan | unavailable | none | `ambiguous-history` |
| 2 plan-review | verified | 420,798 | |
| 3 implement | verified | 714,316 | |
| 4 impl-review | verified | 351,328 | |

`compare`, with the run on both sides: `comparable: false`, reasons `usage-incomplete:baseline` and `usage-incomplete:routed`. There was no `transcript-usage-scope`.

## What the run proves

- The four real `SubagentStop` records had no closing text (`textHash: null`). Each step ended with a delivered `SubagentHandback` call. This is the ending that this change accepts, and it no longer gives `incomplete-capture`. The run of 2026-12-25 verified 0 of 4 steps.
- The real hook value was unknown when this change was planned. It is now observed: absent, not the hand-back report.

## Why step 1 failed

It is a separate defect, in code that this change did not touch.

- One model response in the `plan` step made two parallel tool calls, Bash and Read. Claude Code writes one assistant record per call, the second as a child of the first.
- The Read result arrived before the Bash result. The conversation continued from the Bash result, whose parent is the first record. The second record, with the Read call, is therefore off the final chain.
- The collector refuses every assistant record off the final chain (`if (entry.type === "assistant") fail("ambiguous-history")` in `shared/scripts/claude-usage.mjs`). The record belongs to a response that is on the chain and is already counted, so nothing is missing from the figure.
- Other steps also made parallel calls and verified, because their results left no record off the chain. The failure depends on timing, so any step can hit it.

## Replay of the kept capture

The collector of this branch gives the same four results on the copied capture as in the live run. A scratch copy that also accepts an off-chain assistant record when a record of the same request and message is on the chain gives `verified` for all four steps, with 298,623 tokens for step 1 and the other three totals unchanged. That trial is not part of this change and has no tests.

## Open

- Fix the off-chain parallel call in its own change, with refusal tests for an off-chain response that is not on the chain.
- Then row 1.6 needed one more owner-approved paid run (done, see below). The replay covers this capture only.

## Run of 2026-12-26 on `a7705bd4`: row 1.6 is met

One more owner-approved paid run, with the launcher, plugin and collector at `a7705bd4` (the branch of the change `parallel-call-off-chain`, which contains this change). Claude Code 2.1.352, a fresh disposable project, telemetry mode, exit status 0, outcome `done`, 383 seconds, reported cost $2.33.

| Step | Status | Tokens |
| --- | --- | --- |
| 1 plan | verified | 295,264 |
| 2 plan-review | verified | 341,878 |
| 3 implement | verified | 1,010,488 |
| 4 impl-review | verified | 275,630 |

`compare --unpinned`, with the run on both sides, reports `comparable: true` and no reasons, so neither `usage-incomplete` nor `transcript-usage-scope`. Without `--unpinned` its only reason is `baseline-not-pinned`. All four `SubagentStop` records had no closing text.

The full record is `evidence/live-headless-run.md` of the change `parallel-call-off-chain`.
