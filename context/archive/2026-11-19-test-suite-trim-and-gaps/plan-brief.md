# Test suite trim and coverage plan brief

[Full plan](plan.md) · [Change scope](change.md)

## What and why

The November 19 audit reproduced nine unguarded branches, a timeout check that waited two minutes, and skill tests that failed on prose edits. This change adds branch coverage first, then shortens the timeout test and replaces the text pins with direct contract checks.

## Starting point

The branch tests, timeout override, guard rewrites and README rows are already on the branch from the plan step; the implement step re-verifies them and ticks Progress only on fresh evidence. The existing test suites can drive the router from fixture logs, run PR logic against a local bare remote and fake GitHub client, and load either skill from an edited copy. Environment fixtures previously created temporary directories in the checkout.

## Desired end state

Each of the nine tests fails when its corresponding branch is disabled. The timeout fixture exercises real subprocess termination with a one-second deadline. Shared wording edits can pass while missing skill sections, broken Anti-stall instructions, or divergence between chains still fail. An interrupted environment test leaves its temporary directory outside the repo root.

## Key decisions

| Decision | Choice | Reason |
|---|---|---|
| Budget walks | Keep all eight cases | The first-attempt discount is zero and the routing budget, pool, scorer failure, and confirmation contracts still apply. |
| Test helper coverage | Drop the duplicate fast-result unit case | Router CLI tests assert successful status and parsed JSON. The environment test also exercises a custom script returning JSON. Keep the tests for subprocess failures, hostile Git environments, and negative checker inputs. |
| Timeout | Accept positive integer milliseconds through `GIT_TIMEOUT_MS` | Tests can use real termination while ordinary setup keeps the 120000 ms default. |
| Concurrency | Keep two concurrent test files | It matches the CI shard runner and limits contention around short timeout and lock tests. |
| Host spelling | Accept mixed-case GitHub hostnames | The existing PR parser compares a lowercased hostname. |

## Scope

Routing behavior, deletion, PR staging and input handling, prepare-run test duration, skill contract guards, environment scratch paths, and test documentation are in scope. CI shard timing refresh is a separate change, and so are the wording guards that the done-when does not name (`archive-gate`, `nested-subagents`, `rules`, the `openspec-skill` and `pr-comment` prose tests); Phase 2 only checks them against a three-byte prose edit.

## Approach

Use the existing test files and exercise normal entry points. Run each source mutation in a disposable copy, then use the skill path overrides to check benign edits and intentional breakage. Compare summed case durations across the affected scope and record the full CI result during PR acceptance.

## Phases at a glance

| Phase | Deliverable | Main check |
|---|---|---|
| 1. Cover runtime branches | Nine regression cases | Each fails on its own mutation. |
| 2. Shorten and document the suite | Timeout override, skill guard changes, temporary fixtures, index and timing | Focused tests pass, deliberate breaks fail, and the repo root stays free of fixture directories. |

This plan uses Node 24+, Git and the existing POSIX test harness. It takes two phases in one worktree, plus the CI run.

## Risks and assumptions

- Two concurrent files limit load but do not guarantee identical wall time across hosts.
- The local eight-file sample took 501.637 s before and 402.262 s after, summed across cases. The Git timeout case finished in 1.779 s. The audit's separate full-suite baseline comes from another revision.

## Success criteria

- Nine normal cases pass and nine corresponding mutations fail.
- The configured Git timeout finishes in seconds, and normal and interrupted fixtures stay out of the repo root.
- Required-skill and shared-rule checks pass. The local timing comparison is available for the PR, where the owner confirms the complete CI run.

## References

- [Full plan and Progress](plan.md)
- [Test index and recommended command](../../../skills/10x-pipeline/test/README.md)
- [First-attempt discount decision](../first-attempt-drop-unmeasured/plan.md)
- [Runner verification](../../archive/2026-11-12-ci-scratch-in-runner-temp/verification.md)
