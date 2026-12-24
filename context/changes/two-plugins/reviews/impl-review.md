<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Two Plugins From One Repository (Stage 2, Part 2 of the Plugin Split)

- **Plan**: context/changes/two-plugins/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-12-24
- **Verdict**: APPROVED
- **Findings**: 0 critical 1 warning 1 observation

The verdict and the counts describe the code at `debc6d7e`, before the fixes of this review.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- **Covering tests before the fixes**: 20 files in `tools/test/` gave 145 passes and 1 skip. From built copies outside any checkout, the 21 files that this change touches or that read shipped names gave 355 passes and 2 skips for 10x (the skips need `GH_LIVE=1`), and 10 files gave 95 passes for OpenSpec.
- **Not repeated here**: the whole test set of each copy (rows 2.2 and 2.3). This step may run only covering files. The new CI job runs both sets on the pull request.
- **Test titles**: comparing the `test(` lines of `1ad09f97` and `debc6d7e` shows 16 added and none removed.
- **Build**: `claude plugin validate` passes for the marketplace and both plugins. With empty configuration folders, Claude Code 2.1.352 and Codex 0.180.0 installed both plugins from the local build, and all four installed copies equal the build.
- **Workflows**: the pin check and the version check pass. `actionlint` 1.7.12 rejects `queue: max`, but the workflow syntax reference of GitHub documents it, so that is a gap of the linter.
- **Documentation**: the `#plugins` form in the generated README matches the Claude Code marketplace guide, and `--ref` matches the help text of Codex.
- **Pending Manual rows**: 2.5, 3.5, 3.6, 4.4, 4.5 and 5.3 to 5.7. None is ticked, and `acceptance.md` lists the runs of phase 5 as pending.

## Findings

### F1 — The publisher accepts a folder that is not the build of the source commit

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tools/publish-plugins.mjs:60
- **Detail**: The plan says that content that was never released cannot reach the branch `plugins`. The script checked the version, the tag of the source commit and the structure of the folder, but not its content. Against a scratch remote it published a build made with `--with-tests` (212 test files) and a build with an edited `route.mjs` and an extra file, both with exit code 0. One version may have only one content, so such a build could be replaced only by a new release. `publish-plugins.yml` builds from a fresh checkout and is not affected. The risk is a start by hand from a working folder.
- **Fix**: Compare the folder with a fresh build before publishing, and refuse uncommitted changes to tracked files.
- **Decision**: APPLIED — commit b2150c20. A new test covers the three refusals, and ADR-008 Amendment 5 states the rule.

### F2 — The OpenSpec README names the wrong argument

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: tools/build-plugins.mjs:67
- **Detail**: The generated README shows `/openspec-orchestrate:openspec-pipeline <change-id>`. The skill, the README of `main` and `docs/REFERENCE.md` call this argument `<change-name>`.
- **Fix**: Keep the argument name of each plugin in the table of the build script.
- **Decision**: APPLIED — commit b2150c20.
