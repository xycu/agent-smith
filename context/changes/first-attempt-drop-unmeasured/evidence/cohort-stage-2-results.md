# Stage 2 results and decision

**All four conditions of the decision rule hold: the drop may ship as `1`, but it must not add to the discount for a review without findings.** The router change follows in the same pull request.

The six arms ran on 2026-12-26 from 16:30 to 16:58 CET, one after another, in the registered order. Each exited with 0, ended `done` with an approved review at rigor `standard`, needed one implement attempt, and passed its own tests and the fixed test. `compare` reported `comparable: true` with verified usage for all three pairs.

## The five A/B pairs

Costs are list prices in USD. "After the plan" is implement and review. "Whole run" adds the orchestrator. Both leave out planning and plan review, which the arms of a pair share.

| Pair | After the plan, `0` | `1` | Saving | Whole run, `0` | `1` | Saving |
| --- | --- | --- | --- | --- | --- | --- |
| `slug-prefix` | 1.3842 | 0.9304 | 32.8% | 2.0370 | 1.5966 | 21.6% |
| `slug-options` | 1.3377 | 0.8990 | 32.8% | 1.9992 | 1.6291 | 18.5% |
| `slug-unique` | 1.2810 | 0.9638 | 24.8% | 1.9212 | 1.6490 | 14.2% |
| `slug-cli` | 1.2630 | 1.2182 | 3.5% | 2.0197 | 2.0318 | -0.6% |
| `slug-trim` | 1.2145 | 0.8531 | 29.8% | 1.8608 | 1.5118 | 18.8% |
| **Median** | | | **29.8%** | **1.9992** | **1.6291** | **18.5%** |

The A/A pair differed by 0.2% after the plan and 0.4% on the whole run. The three `slug-prefix` arms with drop `0` spread by 6.7%.

## Decision rule

| Condition | Result |
| --- | --- |
| 1. Median saving above 0 and above the A/A difference | Holds: 29.8% against 0.2% |
| 2. At most one more failed implement attempt per pair | Holds: no failed attempt in any arm |
| 3. No halt, higher rigor or failed fixed test with the drop alone | Holds |
| 4. Median cost of the whole run not higher | Holds: 1.63 against 2.00 USD |

## Limits

- `slug-cli` saved almost nothing. Its implement step was cheaper with the drop (0.45 against 0.71 USD), but the review after it cost more (0.77 against 0.56 USD). That review found one warning in a test helper and fixed it; the other arm had none.
- The token `dropPercent` of the stage 2 pairs was -5.96, -88.51 and 14.31. Over all five pairs the median is 14.31, against 10.05 in the A/A pair, so the first token rule of ADR-010 would have passed too, by a small margin.
- Stage 2 ran on plans with a clean review and with the clean-review discount off in both arms (see `cohort-stage-2-plans.md`). That amendment was made after stage 1 was known.
- All five tasks are small changes to one module with three phases. No arm failed, so the cost of a failed cheap attempt was not measured. Larger or harder changes were not measured.
- `sonnet` at `medium`, which the router would choose today for a clean review plus the drop, was not measured.

## Cost

Stage 2 cost 14.52 USD: 3.53 for the plans and 10.99 for the arms. Both designs together cost 39.11 of 50 USD.

## Closeout tests

The full suite ran locally on commit `00b30a92` on 2026-12-26 with Node's test runner: 2859 tests, 2856 passed, 0 failed, 3 skipped. A build of that commit, asked for the first step without models, chose implement on `sonnet` at `high` for the two stage 1 plans with a warning, and kept the tier for the three stage 2 plans with a clean review.
