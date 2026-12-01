# Test suite trim and coverage plan

## Overview

Close the nine behavior gaps in [change.md](change.md), shorten the prepare-run timeout test, and replace the skill size and digest pins with checks of the sections and instructions the orchestrator uses.

## Current State Analysis

- The router CLI fixtures in [ladder.test.mjs](../../../skills/10x-pipeline/test/ladder.test.mjs) can isolate review warnings, a legacy verdict, fix retry history, and the simple-plan cutoff without a Git worktree. The row limit counts Manual as well as Automated rows.
- [open-pr.test.mjs](../../../skills/10x-pipeline/test/open-pr.test.mjs) has a disposable Git worktree, a local bare remote, a Git shim, and a fake GitHub client. The host comparison lowercases the hostname. Git porcelain with a NUL delimiter puts the rename destination before its source.
- The two-minute default in [prepare-run.mjs](../../../skills/10x-pipeline/scripts/prepare-run.mjs) made its timeout test wait for the full production deadline. The [OpenSpec skill guard](../../../skills/openspec-pipeline/test/openspec-skill.test.mjs) already checks exact Anti-stall equality.
- [helpers-env.test.mjs](../../../skills/10x-pipeline/test/helpers-env.test.mjs) previously placed both scratch directories in the checkout. Its hostile child-suite cases check that a separate Git repository's index, refs, and file bytes stay intact.

## Desired End State

Each named branch has a test that passes with normal code and fails when that branch is disabled. A subprocess gets terminated at the one-second test deadline and setup returns its failure JSON. Both skills can accept ordinary shared prose edits while required sections, rule semantics, and Anti-stall equality remain checked. Fixture interruption leaves no scratch directories at the repo root.

### Key discoveries

- The merged [first-attempt change](../first-attempt-drop-unmeasured/plan.md) set the shipped attempt discount to zero. The step budget and its longest-path, executor-pool, scorer-failure, and confirmation contracts still apply.
- [CI shard runner](../../../tools/test-shards.mjs) uses two concurrent test files per shard. [Runner verification](../../archive/2026-11-12-ci-scratch-in-runner-temp/verification.md) records host-load failures around fixed subprocess timeouts and lock termination.

## Scope boundaries

Shard timing refresh belongs to [test-shard-durations-refresh](../test-shard-durations-refresh/change.md). Budget policy and unrelated prose guards stay with their existing owners. PR publication and its CI result are owner and orchestrator actions.

## Implementation Approach

Add the branch tests first and prove sensitivity with one source change at a time in a scratch snapshot. Then change the timeout input and test harness, replace the guards and update their index. Restore each scratch mutation before the next test and clean scratch trees through `removeTree`.

## Phase 1: Cover the runtime branches

### Changes Required

| File | Intent | Contract |
|---|---|---|
| `skills/10x-pipeline/test/ladder.test.mjs` | Observe the actual router dispatch and recorded tier. | Compare one warning below the noisy threshold against the threshold. Compare warning-only and critical legacy NEEDS ATTENTION with `fixOnNeedsAttention: false`. Use a failed fix at a prior code tier above the ordinary retry tier. Compare one-phase plans at the inclusive row limit and one above it. |
| `skills/10x-pipeline/test/no-recursive-delete.test.mjs` | Exercise cleanup when the argument itself is a symlink. | Unlink the root link, return one file and zero directories, and preserve a sentinel in the destination directory. |
| `skills/10x-pipeline/test/open-pr.test.mjs` | Verify final staging recovery and Git/GitHub input handling. | Have a fixture Git shim stage the worktree and then report failure. Preserve the earlier staged entry and the unstaged edit, with HEAD unchanged. A worktree rename yields both paths and consumes the source field. Mixed-case GitHub hosts resolve with owner and repo case intact. Internal title controls become spaces, and a title containing only controls falls back to the change ID. |

### Success Criteria

#### Automated Verification

- Pass the nine branch tests in the ladder, deletion, and PR test files using local fixtures.
- Disable each branch individually in a scratch snapshot and confirm the corresponding test fails.

## Phase 2: Shorten and document the suite

### Changes Required

| File | Intent | Contract |
|---|---|---|
| `skills/10x-pipeline/scripts/prepare-run.mjs`, `skills/10x-pipeline/test/prepare-run-timeout.test.mjs` | Exercise real timeout and termination in seconds. | Read a positive integer `GIT_TIMEOUT_MS` override in milliseconds, default to 120000, and keep the independent setup deadline. A 1000 ms test override yields failure JSON and the blocked Git shim's termination marker. |
| `skills/10x-pipeline/test/skill-loop.test.mjs` | Guard orchestration instructions without fixing text size or a digest. | Require each named section once with a body, preserve the single procedure-owner checks, and assert Anti-stall scope, STOP precedence, and external-runner settlement. Keep the existing equality check in `openspec-skill.test.mjs`. Its cross-chain check and the focused rule assertions replace the digest. The required section and procedure assertions replace the byte ceiling. |
| `skills/10x-pipeline/test/helpers-env.test.mjs` | Keep normal and interrupted fixtures out of the repo root. | Use `os.tmpdir()` for both prefixes and retain `removeTree` cleanup and the hostile Git checks. |
| `skills/10x-pipeline/test/helpers-timeout.test.mjs` | Remove the redundant “run still returns the result of a fast script” case. | “Init on a log with a skip resumes cleanly” in `route.test.mjs` asserts successful status and parsed JSON through the real CLI. “Environment builders strip inherited Git keys and preserve explicit overrides” in `helpers-env.test.mjs` exercises a custom script returning JSON. Keep the injected timeout and signal cases, whose failure contracts differ from the product timeout. |
| `skills/10x-pipeline/test/README.md` | Document what the changed test files cover and why the suite uses two workers. | Match the CI shard runner's per-shard concurrency. Two concurrent files limit contention from spawned Git and Node processes. |

### Success Criteria

#### Automated Verification

- Pass the focused prepare-run, skill, environment, and helper tests with the one-second Git deadline.
- Accept a shared three-byte Anti-stall prose edit and reject a missing required section, a removed STOP exception, and a one-sided Anti-stall edit.
- Confirm helpers-env leaves no scratch directory at the repo root on both a normal run and an interruption immediately after either directory is created.
- Record before and after summed test-case times with the selected files, Node version, concurrency, and scope.

#### Manual Verification

- Confirm PR CI passes the complete suite and record the before and after timing evidence in the PR.

## Testing Strategy

- Run the affected Node test files with `--test-concurrency=2` and `GH_LIVE=0`. Use the real Git binary only with fixture repositories or read-only worktree checks.
- Use `SKILL_PATH` and `OPENSPEC_SKILL_PATH` for the text break checks. Use disposable copies of the router modules for the nine branch mutations. Check the targeted assertion or observable failure for each case.
- For the mutation checks, disable the warning bump, the legacy critical-finding predicate, the last-code tier floor, and the maximum-row predicate one at a time. Then bypass the root unlink for a directory symlink, remove the failed-add unstage and the rename source collection, compare the host without lowercasing, and remove the title control-character replacement.
- Interrupt each environment fixture as soon as its temporary directory is created and compare the repo root with its pre-test listing. Remove any retained test fixtures through `removeTree`.
- Keep all eight budget cases for their active end-to-end contracts. Keep test-only checks for hostile Git isolation, spawn failure reporting, negative rule syntax, and the AGENTS import matcher. The positive integration guards alone do not exercise each negative condition.

## Performance Considerations

The local sample uses Node v24.19.0, `--test-concurrency=2`, `--test-reporter=tap` and `GH_LIVE=0`. It sums case durations across `loops-existing`, `ladder`, `no-recursive-delete`, `open-pr`, `prepare-run-timeout`, `skill-loop`, `helpers-env`, and `helpers-timeout` under `skills/10x-pipeline/test/`.

| Sample | Cases passed | Summed time |
|---|---:|---:|
| Before | 214 | 501.637 s |
| After | 222 | 402.262 s |

The before total combines the seven-file baseline (500.907 s) and the separate baseline for `helpers-timeout` (0.730 s). The after run includes all eight files. The configured Git-deadline case took 1.779 s end to end. The November 19 audit's separate full-suite baseline is approximately 1094 seconds summed at a different revision. Carry the local pair into PR acceptance and record the full CI result there.

All nine branch mutations failed their targeted tests. Both skill guards accepted a shared three-byte edit. They rejected a missing required section and a shared STOP exception removal, and the equality guard rejected a one-sided change. A targeted `SIGKILL` after creation of either environment fixture left the repo root listing unchanged. The completed sample left no untracked fixture directories. The broader `prepare-run.test.mjs` check passed all 124 cases separately.

## Migration Notes

The timeout override is additive and existing callers keep the 120000 ms default. Reverting the override and its test together restores the original two-minute test. The tests use disposable fixtures and leave run metadata and existing project files under their current owners.

## References

- [Audit and acceptance](change.md)
- [Test index](../../../skills/10x-pipeline/test/README.md)
- [Test failure under host load](../../archive/2026-11-12-ci-scratch-in-runner-temp/verification.md)
- [First-attempt discount decision and remaining budget tests](../first-attempt-drop-unmeasured/plan.md)

## Progress

### Phase 1: Cover the runtime branches

#### Automated

- [ ] 1.1 Pass the nine branch tests in the ladder, deletion, and PR test files using local fixtures.
- [ ] 1.2 Disable each branch individually in a scratch snapshot and confirm the corresponding test fails.

### Phase 2: Shorten and document the suite

#### Automated

- [ ] 2.1 Pass the focused prepare-run, skill, environment, and helper tests with the one-second Git deadline.
- [ ] 2.2 Accept a shared three-byte Anti-stall prose edit and reject a missing required section, a removed STOP exception, and a one-sided Anti-stall edit.
- [ ] 2.3 Confirm helpers-env leaves no scratch directory at the repo root on both a normal run and an interruption immediately after either directory is created.
- [ ] 2.4 Record before and after summed test-case times with the selected files, Node version, concurrency, and scope.

#### Manual

- [ ] 2.5 Confirm PR CI passes the complete suite and record the before and after timing evidence in the PR.
