# Tasks

## 1. Test first

- [ ] 1.1 In `shared/test/skill-loop.test.mjs`, inside the loop over `chains` next to the test "actual branch reporting uses publication, saved setup and unavailable identity", add the test `${chain}: a failed final commit names commitError and the run worktree`. It cuts the "Pull request (always)" section and asserts that it holds `commitError` as the condition and the exact text ``Pull request: the final commit failed, <commitError>. Uncommitted files remain only in the run worktree <run root>``. Verify that `node --test shared/test/skill-loop.test.mjs` fails for both chains before task 2.1.

## 2. Skill files

- [ ] 2.1 In step 2 of "Pull request (always)" in `skills/10x-orchestrate/SKILL.md` and in `skills/openspec-orchestrate/SKILL.md`, after the `swept` sentence, append the same sentence: ``When `commitError` is not null, print `Pull request: the final commit failed, <commitError>. Uncommitted files remain only in the run worktree <run root>`.`` Verify with `node --test shared/test/skill-loop.test.mjs skills/10x-orchestrate/test/skill-loop.test.mjs skills/openspec-orchestrate/test/openspec-skill.test.mjs skills/10x-orchestrate/test/pr-comment.test.mjs tools/test/both-skills.test.mjs tools/test/old-names.test.mjs` (all pass) and `git diff --stat` (only the two skill files and the test file changed in this group).
- [ ] 2.2 Deliberate-break check: copy one skill file to the scratchpad without the new sentence and run `SKILL_PATH=<copy> node --test shared/test/skill-loop.test.mjs` (or `OPENSPEC_SKILL_PATH=<copy>` for the OpenSpec file); verify the new test fails, then that the unmodified run passes.

## 3. Reference docs

- [ ] 3.1 In `docs/REFERENCE.md`, extend the `Output:` bullet of the `open-pr.mjs` section: after the `NOT pushed` line, add that when `commitError` is not null the orchestrator also prints `Pull request: the final commit failed, <commitError>. Uncommitted files remain only in the run worktree <run root>`, and that this holds whether or not the push ran. Verify with `grep -n "the final commit failed" docs/REFERENCE.md skills/*/SKILL.md` (three hits with the same text) and `node --test tools/test/repository-files.test.mjs tools/test/old-names.test.mjs` (pass).

## 4. Integration checks

- [ ] 4.1 Verify that `git diff --name-only` against the run's start commit lists only `skills/10x-orchestrate/SKILL.md`, `skills/openspec-orchestrate/SKILL.md`, `shared/test/skill-loop.test.mjs`, `docs/REFERENCE.md` and files under `openspec/changes/report-failed-final-commit/`, and no path under `context/archive/`, `shared/scripts/` or any `policy.json`.
- [ ] 4.2 Verify that `openspec validate "report-failed-final-commit" --json` reports no `ERROR`. Any commit made for this change uses a Conventional Commit subject, for example `fix(report-failed-final-commit): report a failed final commit in both orchestrator skills`, checked with `node tools/commit-lint.mjs <range>` (exit 0).
