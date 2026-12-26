# Cohort pre-registration

Written on 2026-12-26, before any paid run. The owner approved a first half, a check of cost and usefulness, and then the rest if the check passes. The cap is 50 USD for all runs. The decision rule of ADR-010 stays as it is. `cohort-preregistration-draft.md` holds the reasoning behind the tasks and the protocol; this file replaces its values.

## Setup

- **Plugin:** the build of `d3f305de` (`10x-orchestrate`), the same for every run.
- **Host:** Claude Code 2.1.352 on one macOS computer, started by the capture launcher in print mode from a terminal outside Claude Code. The draft's obstacle is gone: print mode gives verified `claude-native` figures since 1.21.1.
- **Orchestrator:** `--model sonnet --effort medium`, `--permission-mode auto`.
- **Flags:** `--rigor lean --provider-mode claude --archive false --pr-comment false --chrome false`.
- **Arms:** one disposable repository per change, without a remote, base `19abbfc1731b9ca156ef0c4840ea879b89fd220b`. Each arm is a linked worktree at that base with the same `change.md` and an excluded policy file. The files differ only in `escalation.firstAttempt.drop`. Each `change.md` asks for three phases, because a small plan never triggers the drop.
- The owner's own Claude settings, hooks and global instructions apply to every run in the same way.

## Order

| Runs | Change | Arms, in start order |
| --- | --- | --- |
| 1 | `slug-prefix`, qualification | drop `0` |
| 2, 3 | `slug-options`, pair 1 | baseline `0`, routed `1` |
| 4, 5 | `slug-camel`, control pair | baseline `0`, second arm `0` |
| 6, 7 | `slug-ascii`, pair 2 | routed `1`, baseline `0` |
| | **Check** | |
| 8 to 13 | `slug-unique`, `slug-cli`, `slug-trim`, pairs 3 to 5 | alternating, pair 3 starts with the baseline |
| up to 17 | `slug-unslug`, `slug-stopwords`, reserves | as needed |

The control pair moves before pair 2, so that the first half holds every kind of pair. A replacement is allowed only for an outage, a usage limit, sleep, network loss or a launcher failure before the first request.

## Checks

**After run 1**, continue only if every executed step has verified figures, the plan has two phases or more, and the cost so far plus 12 times the cost of run 1 is at most 50 USD.

**After run 7**, continue only if all of these hold:

1. All three pairs are eligible: `comparable: true` and complete verified figures.
2. The cost so far plus 6 times the mean cost of an arm is at most 50 USD.
3. The first implement step of both routed arms ran one tier below its baseline because of the drop.
4. The rule can still end in `1` with a realistic result: at least one of the two pairs has a `dropPercent` above 0 and above the absolute value of the control pair, and no guard of ADR-010 has failed.

If check 4 fails, the drop stays `0` and the measurement ends. If check 1, 2 or 3 fails, the design is at fault, and the owner decides between a new design and closing the change. Stopping early can only keep `0`, so it cannot create a false saving.
