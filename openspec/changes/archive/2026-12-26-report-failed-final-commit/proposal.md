# Proposal

## Why

At the end of a run `open-pr.mjs` commits the files left in the worktree. When that commit fails, the script returns `committed: false` with the reason in `commitError` and still pushes the earlier commits and opens the pull request. Neither orchestrator skill file reads `commitError`, so the final message looks like a normal success while the pull request misses the leftover files (GitHub issue 353). A reviewer can merge an incomplete pull request, and removing the worktree afterwards loses the files.

## What Changes

- The "Pull request (always)" section of `skills/10x-orchestrate/SKILL.md` and of `skills/openspec-orchestrate/SKILL.md` gains one instruction: when the publication JSON has a non-null `commitError`, print `Pull request: the final commit failed, <commitError>. Uncommitted files remain only in the run worktree <run root>`.
- The cross-chain test `shared/test/skill-loop.test.mjs` checks that both skill files carry that instruction in their "Pull request (always)" section.
- The output bullet of `open-pr.mjs` in `docs/REFERENCE.md` names the new line.

Out of scope:

- `open-pr.mjs` itself: it already returns `commitError`, and it keeps pushing the earlier commits after a failed leftover commit.
- Retrying the commit, changing the run outcome or blocking the push.
- The Start-section note for `done` without archive about uncommitted run-state files; it stays as it is.
- Router code, `policy.json` files and prompt files.

## Capabilities

### New Capabilities

- `publication-report`: what the orchestrator tells the user in its final message about the end-of-run publication (leftover commit, push and pull request) that `open-pr.mjs` reports.

### Modified Capabilities

None. The only existing capability, `openspec-project-config`, does not cover publication reporting.

## Impact

- Files: `skills/10x-orchestrate/SKILL.md`, `skills/openspec-orchestrate/SKILL.md`, `shared/test/skill-loop.test.mjs`, `docs/REFERENCE.md`.
- Hard rules of the `openspec/config.yaml` context touched: routing decisions stay in `route.mjs` and `policy.json`, because the new line is reporting text that names no model, effort or tier (AGENTS.md, Hard Rules). No npm dependency is added; the test uses only `node:` built-ins (ADR-006). Commits follow Conventional Commits (ADR-008). `context/archive/` is not edited. The GIVEN/WHEN/THEN rule form (ADR-004) does not apply, because no prompt file or policy prompt string changes.
- No conflict with AGENTS.md.
- Manual acceptance: none needed. The change is skill text, a static test and docs; no pushed branch, pull request or PR comment is part of its acceptance.
