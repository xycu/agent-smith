# Row 1.7: live print-mode run, 2026-12-26

**Result: proved as the row is worded.** All four executed steps recorded `verified` `claude-native` figures, and `compare` added no `usage-incomplete`. The run did not exercise the new rule for off-chain parallel tool calls.

## Setup

- One owner-approved paid run. Claude Code 2.1.352, model `sonnet`, the launcher, plugin and collector of this branch at `a7705bd4`, a fresh disposable project in a linked worktree, `claudeCapture.mode: "telemetry"`.
- Launcher arguments: `-p --model sonnet --permission-mode auto --output-format stream-json --verbose "/agent-smith:10x-pipeline collapse-dashes ... --rigor lean --provider-mode claude"`. The project seed and the arguments are those of the run in `evidence/live-headless-run.md` of the change `native-handback-ending`.
- Exit status 0, pipeline outcome `done`, 383 seconds, reported cost $2.33. Auto mode denied one Bash call in the run; the run still completed.

## Figures

| Step | Status | Tokens | Requests |
| --- | --- | --- | --- |
| 1 plan | verified | 295,264 | 4 |
| 2 plan-review | verified | 341,878 | 5 |
| 3 implement | verified | 1,010,488 | 14 |
| 4 impl-review | verified | 275,630 | 4 |

`compare`, with the run on both sides:

- With `--unpinned`: `comparable: true`, no reasons, warning `baseline-unpinned`.
- Without it: `comparable: false` with the single reason `baseline-not-pinned`, because this run is no pinned baseline. There is no `usage-incomplete`.

## Did the run exercise the fix?

No. Three responses made parallel tool calls: two in `plan` and one in `impl-review`. All their results arrived in call order, and no assistant record was off the final chain. The collector at `d23e7b17`, without this change, gives the same four figures on a copy of this capture.

So this run proves that print mode can verify every step of a live run. The new rule is proved by the tests and by the replay of the earlier run, where the results did arrive out of order (`replay.md`). The order depends on timing, so another paid run would not be sure to show it.
