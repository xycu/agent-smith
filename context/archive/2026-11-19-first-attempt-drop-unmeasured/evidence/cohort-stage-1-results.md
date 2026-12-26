# Stage 1 results of the second design

Six runs on 2026-12-26, 14:12 to 14:37 CET, in the order registered in `cohort-redesign.md`. No run was repeated or excluded.

| Pair | Arm | Implement | Implement cost | Review cost | Steps after the plan | Whole run |
| --- | --- | --- | --- | --- | --- | --- |
| `slug-prefix` A/B | drop `0` | `opus`, `medium` | 0.75 | 0.64 | 1.3842 | 2.0370 |
| `slug-prefix` A/B | drop `1` | `sonnet`, `high` | 0.37 | 0.56 | 0.9304 | 1.5966 |
| `slug-options` A/B | drop `0` | `opus`, `medium` | 0.68 | 0.66 | 1.3377 | 1.9992 |
| `slug-options` A/B | drop `1` | `sonnet`, `high` | 0.34 | 0.56 | 0.8990 | 1.6291 |
| `slug-prefix` A/A | drop `0`, baseline | `opus`, `medium` | 0.72 | 0.58 | 1.3000 | 1.9814 |
| `slug-prefix` A/A | drop `0`, second | `opus`, `medium` | 0.74 | 0.56 | 1.2971 | 1.9742 |

Costs are in USD at list prices. The calculation matched the cost that Claude Code reported in every run.

| Pair | Saving, steps after the plan | Saving, whole run | Token `dropPercent` |
| --- | --- | --- | --- |
| `slug-prefix` A/B | 32.8% | 21.6% | 17.35 |
| `slug-options` A/B | 32.8% | 18.5% | 22.78 |
| `slug-prefix` A/A | 0.2% | 0.4% | 10.05 |

The three `slug-prefix` runs with drop `0` spread by 6.7% in the cost of the steps after the plan. The 0.2% of the A/A pair alone understates the variation between runs.

Every run finished with an approved implementation review, rigor `standard`, no failed attempt, passing own tests and a passing fixed test. `compare` reported `comparable: true` for all three pairs, with verified `claude-native` usage for every step. The only warnings were `baseline-unpinned`, and `provenance-differs:escalation` in the A/B pairs.

## Check after stage 1

| Condition | Result |
| --- | --- |
| All three pairs are eligible | yes |
| No guard has failed | yes |
| At least one A/B pair saves more than the A/A pair differs | yes, both |
| The projected total is at most 50 USD | yes: 13.37 (first design) + 11.22 (stage 1) + about 14 to 16 (stage 2) |

The check passes. Stage 2 has not started.
