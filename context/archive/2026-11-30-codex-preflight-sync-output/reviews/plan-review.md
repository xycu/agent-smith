<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Keep the Codex permission preflight's output on Linux

- **Plan**: context/changes/codex-preflight-sync-output/plan.md
- **Mode**: Deep (claims verified directly against the code, no sub-agent)
- **Date**: 2026-11-30
- **Verdict**: REVISE
- **Findings**: 2 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL |
| Plan Completeness | WARNING |

## Grounding

Grounding: 8/8 paths ✓, 6/6 symbols ✓ (`proveCodexToolkit`, `PERMISSION_PROBE`, `codexChildEnv`, `detail`, `sanitizedTail`, `stash@{0}`), brief↔plan ✓. Progress↔Phase: row titles match the Success Criteria bullets except 2.4 (F2). No Automated row needs a pushed branch, an open PR or PR CI; the post-merge live runs (2.5, 3.6) are already Manual.

## Findings

### F1 — Host discovery runs in every fake-based test, and the fake cannot prove the planned ordering

- **Severity**: ❌ CRITICAL
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Blind Spots
- **Location**: Phase 2 — section 3 "Fake and tests", and criteria 2.1 and 2.2
- **Detail**: `validateAction` sets `skill` from the policy step (`runner-dispatch.mjs:91`), and the default first step of both chains carries one (`plan` is `10x-plan`, `os-propose` is `openspec-propose`; confirmed by running `codexFixture`). Today the fake runs the probe, and so toolkit discovery, only in mode `checkToolkit`. After Phase 2 the host calls `app-server` for every launching test in `accounting-readers`, `claude-runner`, `codex-chain`, `codex-runner`, `codex-usage`, `prompt-handoff`, `run-lock` and `run-state`. The fake answers `skills/list` with `mode.discoveredSkill`, which is unset in those tests, and `SKILL.md` does not exist, so they would all refuse. The fake also appends every request to `metadata-calls.jsonl`, which tests assert equals `[]` (`codex-runner.test.mjs:354,468`), and `calls.jsonl` is asserted equal to `["sandbox"]` (`:150,911`), so neither log may take the discovery entries. The `app-server` branch writes no `cwd` or `pid`, and `server-env.json` is overwritten by the later metadata server, so the plan's "top-level call that precedes the sandbox call" and env assertions cannot be made with the current fake. The plan names only `codex-runner`, `codex-chain` and `run-lock`.
- **Fix**: Specify the fake change (default `skills/list` rows for every dispatchable skill, a `SKILL.md` in `codexFixture`, a separate `discovery-calls.jsonl` with `args`, `cwd` and env, a `discoveries` count on the sandbox entry) and require every test file that imports `codex-helpers.mjs` to pass before row 2.2 is ticked.
- **Decision**: APPLIED — Phase 2, section 3 "Fake and tests" (Contract rewritten); `plan-brief.md` phases table, Phase 2 risk cell.

### F2 — Phase 2 Success Criteria bullet does not match its Progress row

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 — Success Criteria, Automated bullet 4 versus Progress row 2.4
- **Detail**: The bullet reads "The module-order and recursive-delete guards pass", row 2.4 reads "The recursive-delete guard passes". The command, `no-recursive-delete.test.mjs`, covers only the recursive-delete guard; no test in the suite guards the module import order. `/10x-implement` matches rows by title.
- **Fix**: Make the bullet read "The recursive-delete guard passes", as the immutable row does.
- **Decision**: APPLIED — Phase 2, Success Criteria, Automated bullet 4.

### F3 — Row 1.1 cannot pass as an end-state check

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Success Criteria 1.1 (`git stash show -p stash@{0} | git apply --check`)
- **Detail**: Step 1 of the phase applies the patch. After it, and after the phase commit, `git apply --check` of the same patch fails, because the changes are already there. As written, the row passes only before the work it is meant to verify.
- **Fix**: State that 1.1 is a precondition, run before `git apply`, and tick it from that pre-check plus a clean apply. The row title stays unchanged.
- **Decision**: APPLIED — Phase 1, Implementation Note.

### F4 — Row 3.2 passes vacuously, and REFERENCE.md has no discovery text to correct

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — section 2 REFERENCE.md and criterion 3.2
- **Detail**: The plan says to "correct any text that places discovery inside the sandbox". `grep` over `docs/REFERENCE.md`, ADR-024 and the skills finds no such text; "toolkit" appears only as installation-prerequisite wording. `! grep -n "discover.*inside .*sandbox" docs/REFERENCE.md` passes today and after, so it proves nothing, and nothing guarantees the new behavior gets documented at all.
- **Fix**: Treat the edit as an addition, require the sentence "skill discovery runs on the host", and have the implementer confirm it with a positive grep before ticking 3.2. The row title stays unchanged.
- **Decision**: APPLIED — Phase 3, section 2 REFERENCE.md, Contract.

### F5 — Toolkit marker refusal would name the skill and the wrong place

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 2 — section 2 "Wire the runner"
- **Detail**: The plan keeps the wording at `run-codex.mjs:314-316`: "Codex cannot verify <skill> for <template> … inside its sandbox". After Phase 2 only the OpenSpec CLI check can produce that marker, so the text would claim a skill was checked in the sandbox, which is no longer true, and the 10x chain never reaches it.
- **Fix**: Reword it to name only the OpenSpec CLI 2.0.0 check.
- **Decision**: APPLIED — Phase 2, section 2 "Wire the runner", Contract.

### F6 — Phase 1 failure-reason test is vague and half of it is rewritten in Phase 2

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — section 2 "Strengthen the guard test"
- **Detail**: "a wrong OpenSpec CLI version, or an uncaught Git failure" leaves the implementer to choose, and the draft's skill-discovery `Codex output:` assertion duplicates what a new test would prove, then changes meaning in Phase 2.
- **Fix**: Pin the new test to the OpenSpec 1.0.0 case on the OpenSpec chain, the one reason that stays in the sandbox.
- **Decision**: APPLIED — Phase 1, section 2 "Strengthen the guard test", Contract.

### F7 — No cancel check after host discovery

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — section 2 "Wire the runner"
- **Detail**: "Needs no cancel hook" is right for killing the child (10 s timeout and the `finally` kill), but a SIGINT or SIGTERM during discovery only sets `cancelled`. The runner would go on to start the sandbox before `launch` notices it. The metadata path at `run-codex.mjs:422` checks `cancelled` for the same reason.
- **Fix**: Refuse with the cancelled message right after discovery returns.
- **Decision**: APPLIED — Phase 2, section 2 "Wire the runner", Contract.

### F8 — The draft is referenced by stash position

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — section 1 "Apply the draft"
- **Detail**: `stash@{0}` shifts when any other session pushes a stash in this shared repository (`stash@{1}` is an unrelated stash from `main`). The message check catches it, but then the draft is hard to find for the implementer.
- **Fix**: Name the stash commit `4aa1f1a5f0e44f8e2bad454e5353e69fafd92de4` and apply with it.
- **Decision**: APPLIED — Phase 1, section 1 "Apply the draft", Contract.
