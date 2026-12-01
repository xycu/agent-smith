# Implementation verification

## Phase 1

- `ladder`, `no-recursive-delete`, and `open-pr` passed all 126 cases using local fixtures.
- Nine isolated source mutations each failed the corresponding assertion. They covered the warning threshold, legacy critical verdict, retry tier floor, inclusive row limit, root symlink unlink, failed-add recovery, rename source, GitHub hostname case, and title control characters.

## Phase 2

- All 85 focused cases and all 22 OpenSpec skill checks passed. The one-second Git deadline case finished in 1.758 s and verified the failure JSON and shim termination marker. A two-second deadline in the scratch copy failed that assertion.
- Both skill guards accepted a shared three-byte Anti-stall prose edit. All 142 affected guard cases passed with a separate three-byte prose edit outside Anti-stall. The targeted checks rejected a missing Tuning section, a removed STOP exception in both skills, and a one-sided Anti-stall edit.
- The normal environment test cleaned up its fixtures. Independent `SIGKILL` runs interrupted it immediately after creating each of the two fixture types. Each left its empty directory under the temporary root, and the repository root listing stayed unchanged. Focused runs left Git status unchanged, and the disposable verification trees were removed.
- The reviewed plan and change brief specify `GIT_TIMEOUT_MS`. The setup documentation now states the 120000 ms default, the independent overall deadline, and the regression test's use of the override. [Plan](plan.md) · [Change brief](plan-brief.md)

## Local timing

Measured on Node v24.19.0 with `GH_LIVE=0`, `--test-concurrency=2`, and `--test-reporter=tap`. Summed TAP case durations across two focused invocations. Phase 1 ran `ladder`, `no-recursive-delete`, and `open-pr`. Phase 2 ran `prepare-run-timeout`, `skill-loop`, `helpers-env`, and `helpers-timeout`. All seven files are under `skills/10x-pipeline/test/`.

| Revision | Cases passed | Summed case time | Git deadline case |
| --- | ---: | ---: | ---: |
| Before `1b81386e` | 203 | 447.356 s | 120.651 s |
| After with the suite changes from `ae9916ce` | 211 | 338.237 s | 1.758 s |

The focused sample saved 109.118 s of summed case time. The plan retains the earlier eight-file sample, which also includes `loops-existing`. [Plan timing](plan.md#performance-considerations)

## Pending manual verification

- 2.5 Confirm PR CI passes the complete suite and record the before and after timing evidence in the PR.
