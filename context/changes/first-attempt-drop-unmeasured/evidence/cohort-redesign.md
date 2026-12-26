# Second measurement design

**Status: proposed on 2026-12-26, not approved.** No run of this design has started. It replaces `cohort-preregistration.md`, whose check after run 7 can no longer pass.

## Why the first design failed

In pair 1 (`slug-options`) both arms ran implement on `sonnet` at `high`. The baseline arm had a plan review without findings, which already lowers implement by one tier. The routed arm had a review with one warning, so its lower tier came from the drop. `compare` reported `comparable: true` and a `dropPercent` of -0.21. The pair says nothing about the drop.

Two more facts from the pilot runs shape the new design:

- **Each arm made its own plan and review.** Those steps differ by chance, and they decide the tier of implement.
- **Token totals hide the effect.** With the same models in both arms, the review step alone used 844k and 681k tokens. The drop saves money through a cheaper model, not through fewer tokens. In cost, the implement and review steps of those two arms differ by about 5%.

## What changes

1. **Shared start.** Both arms of a pair start from the same committed plan and plan review. The router then begins at implement. A check without models on three pilot plans gave a difference of exactly one tier each time.
2. **Only plans whose review has a warning.** There the drop moves implement from `opus` at `medium` to `sonnet` at `high`. After a review without findings the router has already lowered the tier, and a second drop (`sonnet` at `high` to `medium`) is expected to save too little to measure.
3. **Cost instead of tokens.** The figure of a pair is the list-price cost of every executed step after the shared start, including failed attempts, retries and fixes. It comes from the native transcripts. The same calculation matched the cost Claude Code reported in all four pilot runs that were finished. `compare` still has to report `comparable: true` with verified usage.
4. **A check of the result.** The examples in each `change.md` run as a fixed test against both arms, in addition to the tests the run wrote.

Everything else stays: the plugin build of `d3f305de`, the host, flags, launcher, isolation, alternating start order, exclusions and the 50 USD cap over both designs.

## Sample

| Stage | Runs | Content |
| --- | --- | --- |
| 1 | 6 | A/B `slug-prefix`, A/B `slug-options`, A/A `slug-prefix`; the plans exist from the pilot |
| Check | | see below |
| 2 | 6 | A/B on `slug-unique`, `slug-cli` and `slug-trim`; `slug-unslug` and `slug-stopwords` are reserves |

Stage 2 needs new plans. A change whose plan review has no findings is skipped and recorded, and the next one takes its place.

## Decision rule

Ship the drop only if all of these hold. Anything else keeps `0`.

1. The median cost saving of the five A/B pairs is above 0 and above the absolute cost difference of the A/A pair.
2. In every pair, the routed arm has at most one more failed implement attempt than the baseline arm.
3. No routed arm halts where its baseline finishes, ends at a higher rigor, or fails the fixed test that its baseline passes.
4. The median cost of the whole run, orchestrator included, is not higher with the drop.

The result covers only plans whose review has a warning. If the drop wins, it must not add to the discount for a review without findings. That needs a small router change of its own before `1` ships.

## Check after stage 1

Continue only if all three pairs are eligible, the projected total stays at or below 50 USD, no guard has failed, and at least one A/B pair saves more than the A/A pair differs. Otherwise the drop stays `0` and the change closes.
