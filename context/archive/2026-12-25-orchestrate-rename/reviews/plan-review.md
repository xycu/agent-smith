<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Rename to orchestrate, Migration and Breaking Release

- **Plan**: `context/changes/orchestrate-rename/plan.md`
- **Mode**: Deep. A separate reviewer read the plan against the code at `5794dd0f` and ran two scratch probes of the setup.
- **Date**: 2026-12-25
- **Verdict**: REVISE at the first pass. All findings are fixed in the plan. The confirmation pass closed F1 to F12 and gave F13 to F17, which are fixed too; the last fixes were checked by the author only.
- **Findings**: 3 critical, 11 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL |
| Plan Completeness | WARNING |

## Grounding

The five policy readers, the order of chain and policy, the file counts, the publishing window, the catalog fields and the version bump were checked in the code and are correct. The marketplace probe was not repeated.

## Findings

### F1 — The CI change drops guards over the whole repository

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM
- **Dimension**: Blind Spots
- **Location**: Phase 5
- **Detail**: `no-recursive-delete.test.mjs:154`, `open-pr.test.mjs:700`, `pr-comment.test.mjs:526`, `rules.test.mjs:95` and `rule-levels.test.mjs:172` search the whole repository. In a built copy the same titles pass while they search one chain. `plan-rows.test.mjs:130` skips itself there. A comparison of titles cannot show this.
- **Fix**: Move these guards to `tools/test/` first. Compare results as well as titles, and list each test that searches folders.
- **Decision**: FIXED

### F2 — The reader of the committed policy stops after the setup has written

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM
- **Dimension**: Blind Spots
- **Location**: Phase 2, items 1 and 2
- **Detail**: `prepare-run-gates.mjs` reads `HEAD` of the new worktree, after the branch, the worktree and the setup file exist. A retry stays on the old start commit. A user who does not commit the move of the policy file would be stuck, and the message would be false.
- **Fix**: Check the `HEAD` tree of the original checkout before the first write, tell the user to commit, and test the retry.
- **Decision**: FIXED

### F3 — An old run is missed when its worktree folder is gone but registered

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW
- **Dimension**: Blind Spots
- **Location**: Phase 3, item 3
- **Detail**: Git keeps the registration after the folder is deleted by hand. The plan checked the branch tree only without a registration, so the run would start again silently. Detached worktrees and `-baseline` branches were not named either.
- **Fix**: Always check the branch trees, include `-baseline` and detached worktrees, and do not reuse `savedRunCandidates`. State the limits.
- **Decision**: FIXED

### F4 — `loadPrices()` would read the 10x policy for OpenSpec runs

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Phase 2, item 2
- **Detail**: `state.mjs:209` calls `mergedPolicy()` without a chain and hides errors. Its callers are `flow.mjs:71` and `route.mjs:642`. The chain table falls back to 10x.
- **Fix**: Name the function and its callers, make the chain required, test a price override.
- **Decision**: FIXED

### F5 — The guard for old names can pass with old text

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: End-State Alignment
- **Location**: Phase 6, item 5
- **Detail**: Allowing whole files would accept every old line of `docs/REFERENCE.md`. The halt messages were in a file outside the list. Names built from the chain id were not searched.
- **Fix**: Allow lines and the upgrade section, keep the message text in `chains.mjs`, search for `}-pipeline`.
- **Decision**: FIXED

### F6 — The bare command is proved only after the release

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM
- **Dimension**: Blind Spots
- **Location**: Phase 4, item 3
- **Detail**: Recovery messages and documents would use a form that no probe has shown to work.
- **Fix**: Add row 4.9 before the merge, and keep the prefixed form if it fails.
- **Decision**: FIXED

### F7 — The messages name a version that will probably be wrong

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Phases 2, 3 and 6
- **Detail**: The changes that merge first can raise the version to 1.21.0.
- **Fix**: Say "the last 1.x release" and record the tag when phase 1 starts.
- **Decision**: FIXED

### F8 — The builder can prefix a name twice

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: Architectural Fitness
- **Location**: Phase 4, item 6
- **Detail**: `orchestrate:step` is part of `10x-orchestrate:step`, and `rename()` uses `replaceAll`.
- **Fix**: Match only names without a prefix, in the replacement and in the check, with a test.
- **Decision**: FIXED

### F9 — Phase 5 did not name the repository tests it breaks

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Phase 5
- **Detail**: `test-durations.test.mjs`, `test-shards.test.mjs` and `ci-runner.test.mjs:135` depend on the full list and on six shards.
- **Fix**: Name them. Keep `discoverTests()` complete and filter on the command line.
- **Decision**: FIXED

### F10 — The first commit of phase 4 breaks the build

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Phase 4, item 1
- **Detail**: The skill names in `tools/build-plugins.mjs:12,17` select the files and were missing from that commit.
- **Fix**: Add the builder and the tests that hold the folder names.
- **Decision**: FIXED

### F11 — ADR-003 would contradict the code

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Phase 6, item 4
- **Detail**: Its rule names the folder `agent-smith` for `--report`, and a test compares that line.
- **Fix**: Add a pointer. The old line stays.
- **Decision**: FIXED

### F12 — Three choices were hidden as defaults

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM
- **Dimension**: Plan Completeness
- **Location**: Owner Decisions
- **Detail**: The name of the source plugin, the halt on finished runs that are not archived, and the policy halt of read-only commands.
- **Fix**: Add owner decisions D8 and D9. `verify-archive` skips the policy, `compare` needs it.
- **Decision**: FIXED

## Confirmation pass

### F13 — The wider check in the build fails before the documents change

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Phase 4, item 6
- **Detail**: `docs/REFERENCE.md` and `LICENSE` ship in both plugins and change only in phase 6.
- **Fix**: Remove that check from the build. The guard of phase 6 reads the same sources.
- **Decision**: FIXED

### F14 — An interrupted 1.x setup with a custom prefix is reused silently

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: Blind Spots
- **Location**: Phase 3, item 3
- **Detail**: The branch is the same for both versions, but the marker file gets a new name (`prepare-run.mjs:210`). The reviewer reproduced a run root without the change folder.
- **Fix**: Stop on the old marker file of the selected branch, with a test.
- **Decision**: FIXED

### F15 — Row 4.9 came after the work that depends on it

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Phase 4
- **Detail**: Item 3 writes the bare form into messages, and the desired end state had no answer for a failure.
- **Fix**: Do row 4.9 before item 3. On a failure the owner decides.
- **Decision**: FIXED

### F16 — The list of allowed places omitted the builder

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Allowed places
- **Detail**: The wider check needed the old names in `tools/build-plugins.mjs`.
- **Fix**: Solved by F13. The builder no longer holds an old name.
- **Decision**: FIXED

### F17 — Some places still named 1.20.x

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Current state, phase 7, migration notes, brief
- **Detail**: The prerequisites can raise the version.
- **Fix**: Say "the last 1.x release".
- **Decision**: FIXED
