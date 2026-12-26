# Stage 2 plans and the amendment

**Status: the owner approved the amendment and its six runs on 2026-12-26. This version was committed before the first of them started.**

## Result of the plan runs

All three plan reviews came back without a critical finding or a warning, so the registered procedure skips all three tasks. The three runs cost 3.53 USD (28.12 USD over both designs).

| Task | Last plan review | Implement with drop `0` | Implement with drop `1` | Input hash |
| --- | --- | --- | --- | --- |
| `slug-unique` | SOUND, 0 warnings | `sonnet` at `high` | `sonnet` at `medium` | `9d9ce484b4683250` |
| `slug-cli` | SOUND, 0 warnings | `sonnet` at `high` | `sonnet` at `medium` | `24e1e1aeab773a06` |
| `slug-trim` | SOUND, 0 warnings | `sonnet` at `high` | `sonnet` at `medium` | `cba1bc22c9d780f8` |

Two reserves are left, so the registered sample of five A/B pairs can no longer be reached. Under the registered rule the drop stays `0`.

With the five pilot plans, three of eight reviews had a warning. The drop, limited to such plans, would therefore apply to a minority of small changes. In the other five the router already runs implement on `sonnet` at `high`.

## Amendment

Use the three plans above, and switch off the discount for a review without findings in both arms (`escalation.cleanReviewDrop: 0`). A dry check without models then shows the intended comparison for all three: implement on `opus` at `medium` with drop `0` and on `sonnet` at `high` with drop `1`, from the same input.

Everything else stays as registered: the decision rule, the start order, the fixed tests and the cap. The weak point: these pairs compare the two tiers on plans whose review was clean, and such plans may be easier than plans with a warning. The amendment was written after the results of stage 1 and of these reviews were known, and before any measured arm of stage 2.
