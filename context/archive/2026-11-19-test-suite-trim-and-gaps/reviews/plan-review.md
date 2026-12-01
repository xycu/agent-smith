<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Test suite trim and coverage plan

- **Plan**: context/changes/test-suite-trim-and-gaps/plan.md
- **Mode**: Deep (checked by the reviewer directly against the branch, no sub-agent)
- **Date**: 2026-12-01
- **Verdict**: REVISE
- **Findings**: 0 critical, 2 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | PASS |
| Plan Completeness | WARNING |

## Grounding

Grounding: 16/16 paths exist, 8/8 symbols found (`GIT_TIMEOUT_MS` override at `prepare-run.mjs:9-10`, `noisy`/`ir.critical`/`floorTier`/`S.maxRows` sites in `flow.mjs` and `steps.mjs`, `removeTree` root-link branch, the `route.test.mjs` and `helpers-env.test.mjs` test names the plan cites), brief and plan agree on phases and decisions. Progress and phase Success Criteria match one to one (2 + 5 rows). No automated criterion needs a pushed branch, an open PR or PR CI; PR CI sits in Manual row 2.5. Plan and Progress headings are consistent.

## Findings

### F1 — The plan reads as future work, but the branch already holds the implementation

- **Severity**: WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Implementation Approach; Performance Considerations; Progress
- **Detail**: Commit `ae9916ce` ("step 2 plan") already contains the nine branch tests, the `GIT_TIMEOUT_MS` override in `prepare-run.mjs`, the rewritten `skill-loop.test.mjs` guards, the `helpers-env.test.mjs` move to `os.tmpdir()`, the removed `helpers-timeout.test.mjs` case and the README rows (`git diff main --stat` lists them). The plan says "Add the branch tests first" and every Progress row is unticked, so an implement step cannot tell whether to build or to verify, and may rebuild or tick rows without its own evidence.
- **Fix**: State in Implementation Approach (and the brief's Starting point) that these edits are already on the branch and that the implement step re-verifies them and ticks rows only on fresh evidence.
- **Decision**: APPLIED — added a paragraph to plan.md "Implementation Approach" and a sentence to plan-brief.md "Starting point". Progress untouched.

### F2 — Done-when "three bytes of prose in SKILL.md" is checked only for Anti-stall

- **Severity**: WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 2, skill-loop row; Success Criteria 2.2
- **Detail**: change.md requires that an edit of three bytes of prose in `SKILL.md` no longer fails the suite. Row 2.2 proves this for a shared Anti-stall edit only. `archive-gate.test.mjs`, `nested-subagents.test.mjs` and `rules.test.mjs` also read both `SKILL.md` files and are not rerun against an edit elsewhere, so the acceptance can pass while an ordinary prose edit still breaks the suite.
- **Fix**: Add a Testing Strategy check that applies a three-byte edit outside Anti-stall through `SKILL_PATH` and `OPENSPEC_SKILL_PATH` and runs those four files.
- **Decision**: APPLIED — added a bullet to plan.md "Testing Strategy". Row 2.2 title unchanged.

### F3 — "Clean git status after a full run" is covered only for helpers-env

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Success Criteria 2.3; Testing Strategy
- **Detail**: change.md's done-when asks that a full run leaves `git status` clean in the repository root. Row 2.3 checks the two `helpers-env` directories. Other writers are not compared.
- **Fix**: Compare `git status --porcelain` before and after the focused runs.
- **Decision**: APPLIED — added a bullet to plan.md "Testing Strategy".

### F4 — Scope boundary hides the wording guards that change.md lists

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Scope boundaries
- **Detail**: "Unrelated prose guards stay with their existing owners" is vague. change.md group 1 names `archive-gate`, `nested-subagents`, `rules`, the `openspec-skill` prose tests and `pr-comment.test.mjs:716-834` as wording pins, and they are not unrelated. The plan leaves them untouched without saying so.
- **Fix**: Name them as out of scope, with the reason (the done-when needs only the byte ceiling and digest replaced).
- **Decision**: APPLIED — rewrote the sentence in plan.md "Scope boundaries" and added the matching line to plan-brief.md "Scope".

### F5 — Automated rows 1.1, 1.2 and 2.4 have no runnable command or recording place

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Success Criteria 1.1, 1.2, 2.4; Testing Strategy
- **Detail**: Testing Strategy says "run the affected Node test files" with no command. Row 2.4 says "record" without saying where the figures go.
- **Fix**: Give the exact commands for both phases and name the pull request body as the place for the timing pair.
- **Decision**: APPLIED — added a bullet to plan.md "Testing Strategy".

### F6 — The `GIT_TIMEOUT_MS` environment name sits in Git's namespace and is undocumented

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: Phase 2, prepare-run row; `prepare-run.mjs:9-10`
- **Detail**: The override is read from a variable that starts with `GIT_`. The test helper `gitEnv` in `helpers.mjs:134` strips every `GIT_` key, so the test must re-add it, and a stray inherited value silently changes production setup. `open-pr.mjs:19` keeps its own hard 120000 constant, and the router uses the policy key `isolation.gitTimeoutMs`. change.md's Direction names `GIT_TIMEOUT_MS`, so a rename or a policy key departs from the owner's text.
- **Fix**: Either keep the name and mark it test-only in a code comment and the README row, or rename it outside the `GIT_` namespace.
- **Decision**: PENDING — the owner must choose between the name that change.md prescribes and a name outside the `GIT_` namespace (or a policy key), and whether the knob is documented as test-only; the plan does not guess.
