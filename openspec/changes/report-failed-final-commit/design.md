# Design

## Context

`open-pr.mjs` sets `commitError` from its leftover commit only (`shared/scripts/open-pr.mjs:526-528`); every earlier exit keeps the default `null` (`shared/scripts/open-pr.mjs:114-129`). A secret-file stop also sets `commitError`, equal to `reason`, and returns `pushed: false` (`shared/test/open-pr.test.mjs:153`). Step 2 and 3 of "Pull request (always)" in both skill files print `pr`, `pushed`, `swept` and `manual` but not `commitError` (`skills/10x-orchestrate/SKILL.md:180-181`, `skills/openspec-orchestrate/SKILL.md:183-184`). `shared/test/skill-loop.test.mjs:224-232` already checks the publication lines of both chains in one loop over `chains`. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**

- One added sentence per skill file, identical in both, with a static test in the existing cross-chain test.

**Non-Goals:**

- No change to `open-pr.mjs`, its JSON or its exit codes (ADR-017 keeps the push of earlier commits after a failed leftover commit).
- No new test file and no new row in `shared/test/README.md`; the existing `skill-loop.test.mjs` row already covers publication.

## Decisions

1. **Line text.** `Pull request: the final commit failed, <commitError>. Uncommitted files remain only in the run worktree <run root>`. It follows the fix text of issue 353 and the existing `Pull request: ...` prefix of steps 2 and 3. `<run root>` is the placeholder both skill files already use for the worktree path. Alternative: print the list of uncommitted files. Rejected: the script returns no such list and the user can run `git status` in the named worktree.
2. **Placement.** Append the sentence to step 2 of "Pull request (always)", after the `swept` sentence, in both files. Step 3 already replaces "both lines" with the script-error line when there is no JSON object, so there is no `commitError` to read on that path. Alternative: a new numbered step. Rejected: step 2 already holds the other conditional output line (`swept`), and a new step would add a step for one sentence.
3. **Condition.** Print whenever `commitError` is not null, regardless of `pushed`. A secret-file stop then prints the commit line next to `NOT pushed` with the same reason; the duplication is accepted because both facts hold (the files are uncommitted and nothing was pushed). Alternative: only when `pushed: true`. Rejected: the files remain only in the worktree in both cases.
4. **Test.** Add one test inside the existing loop of `shared/test/skill-loop.test.mjs` that cuts the "Pull request (always)" section and asserts the exact line and the `commitError` condition. It uses `node:` built-ins only (ADR-006) and honours `SKILL_PATH` and `OPENSPEC_SKILL_PATH` for deliberate-break copies.
5. **Docs.** Extend the `Output:` bullet of `open-pr.mjs` in `docs/REFERENCE.md` with the new line, next to the `NOT pushed` line. Routing bullets do not change, because no tier logic changes.

## Risks / Trade-offs

- [The orchestrator prints the line on a path where the commit never ran] → `commitError` stays `null` on every exit before the leftover commit, so the condition cannot fire there.
- [The two skill files drift] → the test runs for both chains from the same loop.
