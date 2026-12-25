<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Chain Interface and Files Split by Layer

- **Plan**: context/changes/chain-interface/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-23
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical 3 warnings 1 observation

The verdict and the counts describe the code before the fixes of this review.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- Moved code was compared with `main` line by line. It is unchanged apart from imports, renames and the interface calls. No routing difference was found.
- `parity.mjs` against an export of the baseline commit `750e5e52`: all 8 runs match, and the merged policy is equal.
- Before the fixes, 377 tests passed in the files for policy, prompts, providers, the chain boundary, one chain, Live KPI and the OpenSpec folder. After the fixes, 265 tests passed in the files that cover the edits.
- The full suite was not run locally. CI owns it, and there is no pull request yet.
- `node tools/commit-lint.mjs main..HEAD` exits 0, and no subject has the type `feat` or `fix`.
- Commit `7d2a45a3` (Phase 1) changes nothing under `shared/scripts/` or `skills/*/scripts/`.
- The suites also ran in exported copies of the plugin that lack one skill folder. A copy with both skills served as the control. F2 and F3 come from this check.
- Manual rows 4.5, 4.6 and 4.7 are open, with the reasons in `evidence/unproven.md`. They need the pull request, a live run of each chain and the merge.

## Findings

### F1 — The push guard does not read the moved router modules

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/10x-pipeline/test/open-pr.test.mjs:710
- **Detail**: The guard proves that the router makes no `git push` (ADR-017). It reads a fixed list of files. Phase 3 moved 10x code into `chain.mjs`, `state.mjs`, `steps.mjs` and `flow.mjs` of the 10x skill and added `shared/scripts/chains.mjs` and the OpenSpec `chain.mjs`. None of these six files is in the list, so a push in the moved code would pass. The code has no push today. The second guard, in `pr-comment.test.mjs`, covers the new files for `gh` only.
- **Fix**: Add `chains.mjs` to the list and read every script of both skill folders.
- **Decision**: APPLIED in 699cba40. A `"push"` literal added to `chain.mjs` in a scratch copy now fails the guard.

### F2 — Two shared setup tests need the other chain

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: shared/test/prepare-run.test.mjs:353, shared/test/prepare-run.test.mjs:403
- **Detail**: Phase 1 says that a shared test runs for every installed chain. The cases "failed setup retries the complete copy" and "shared lock covers published worktree" call setup with the other chain by a fixed name. With one skill installed, both fail with `Chain 10x is not installed` or the OpenSpec form of it. The file is not one of the seven exceptions in the plan.
- **Fix**: Take the other chains from `shared/test/chains.mjs`.
- **Decision**: APPLIED in 699cba40. Both cases pass in the full plugin and in each copy with one skill.

### F3 — Tests in each skill folder still need the other skill

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: skills/10x-pipeline/test/, skills/openspec-pipeline/test/, shared/test/helpers-env.test.mjs:119
- **Detail**: The desired end state says that each skill folder holds only its own chain. The Phase 1 check covers imports only, and it passes. Tests still read the other skill by path or start a run of the other chain. Without the OpenSpec folder, 29 cases in 12 files of the 10x folder fail: 14 in `provenance`, 3 in `ladder`, 2 each in `policy-validate` and `rules`, and 1 each in `agents`, `archive`, `no-recursive-delete`, `open-pr`, `pr-comment`, `prepare-run`, `route` and `rule-levels`. Without the 10x folder, 7 cases in 3 OpenSpec files fail: 5 in `openspec-chain` and 1 each in `openspec-skill` and `openspec-steps`. The shared file `helpers-env.test.mjs` also starts suites of both skills by path. The test indexes mark only the seven agreed exceptions as open work for stage 2. Nothing fails while one plugin ships both skills.
- **Fix A ⭐ Recommended**: Move the cases that need both skills to `tools/test/`, as the first task of stage 2.
  - Strength: `one-chain.test.mjs` and `chain-boundary.test.mjs` already sit there and know both skills.
  - Tradeoff: It splits about 15 test files again and changes shard times.
  - Confidence: MEDIUM — the plan does not say where a test of both skills belongs.
  - Blind spot: Stage 2 may choose a different place for tests of the built plugins.
- **Fix B**: Let each case loop over the installed skills.
  - Strength: The tests stay where they are.
  - Tradeoff: Several cases are about the conflict between the two chains and have no form with one chain.
  - Confidence: LOW — not every case was checked for this.
  - Blind spot: Coverage could shrink without a failing test.
- **Decision**: APPLIED in 2395cd84. The owner chose this change over stage 2. Cases that need both skills moved to `tools/test/both-skills.test.mjs`. Cases that only copied the plugin or scanned every skill now use the installed skills and stay in place. In copies with one skill, the 10x tests pass (1248 passed, 2 skipped) and the OpenSpec tests pass. The seven shared files that ask for the 10x fixture stay open for stage 2, as planned.

### F4 — Three documents describe the layout before the split

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: docs/REFERENCE.md:190, AGENTS.md:62, openspec/config.yaml:9
- **Detail**: `docs/REFERENCE.md` gives the policy merge order without the shared policy. The Layout section of `AGENTS.md` names only `preplan.mjs` in the 10x scripts and only `openspec.mjs` in the OpenSpec scripts. `openspec/config.yaml` leaves the shared policy files out of the routing rule and `shared/prompts/` out of the prompt rule.
- **Fix**: Name the shared policy, the split modules and the shared prompts.
- **Decision**: APPLIED in 699cba40. `AGENTS.md` is 12105 bytes, under its limit of 12288.
