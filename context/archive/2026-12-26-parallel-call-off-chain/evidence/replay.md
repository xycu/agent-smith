# Replay of real records, 2026-12-26

No paid run was started. Both replays read records that Claude Code had already written.

## Native collector: the live print-mode capture

Input: the copied private capture of the paid run of 2026-12-26 (Claude Code 2.1.352) and its real transcripts, read through the launcher binding. The run is described in `evidence/live-headless-run.md` of the change `native-handback-ending`.

| Step | In the live run | With this change |
| --- | --- | --- |
| 1 plan | `ambiguous-history` | verified, 298,623 |
| 2 plan-review | verified, 420,798 | verified, 420,798 |
| 3 implement | verified, 714,316 | verified, 714,316 |
| 4 impl-review | verified, 351,328 | verified, 351,328 |

In a clone of that project, `route.mjs usage` attached the step 1 figure. `compare --unpinned`, with the run on both sides, then reported `comparable: true`, no reasons and the warning `baseline-unpinned`. Without `--unpinned` it reports `baseline-not-pinned`, because this run is no pinned baseline, and still no `usage-incomplete`. In the live run it reported `usage-incomplete` on both sides.

## Transcript collector: the steps of the `native-handback-ending` run

Seven real steps on Claude Code 2.1.358. Step 4 (`implement`) had no figure (`ambiguous-history`). With this change it gives 2,628,689 tokens. The other six totals are identical to the recorded ones.

## Transcript collector: every local step launch

The collector at `d23e7b17` and with this change, over 203 step launches in the local Claude Code project store of this repository:

| Before | With this change | Launches |
| --- | --- | --- |
| figure | the same figure | 164 |
| `ambiguous-history` | figure | 22 |
| `ambiguous-history` | `ambiguous-history` | 15 |
| `ambiguous-history` | `incomplete-capture` | 1 |
| `resource-limit` | `resource-limit` | 1 |

No figure changed and none was lost.

## Not proved

A replay shows that these records verify. The live run of row 1.7 is in `live-headless-run.md`. It verified every step, but no parallel results arrived out of order in it, so no live run has exercised the new rule yet.
