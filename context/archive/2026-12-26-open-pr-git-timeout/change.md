---
change_id: open-pr-git-timeout
title: Let open-pr.mjs use isolation.gitTimeoutMs for its commit and push
status: archived
created: 2026-12-26
updated: 2026-12-26
archived_at: 2026-12-26T20:02:02Z
---

## Notes

Source: https://github.com/xycu/10x-orchestrate/issues/354. The issue names files as they were before the 2.0.0 rename, so check paths and line numbers against the current code.

### Problem

`shared/scripts/open-pr.mjs` gives every git call a fixed limit of 120 seconds. That includes the final `git commit` and the `git push`, which run the project's hooks. A project whose `pre-commit` or `pre-push` hook runs longer cannot publish a run. The router reads `isolation.gitTimeoutMs`, but this script ignores it, and `--timeout-ms` applies only to `gh` calls.

### Wanted

- The final commit and the push use `isolation.gitTimeoutMs`. `checkIsolated` already reads the isolation policy and returns it as `config`.
- 120000 stays the fallback when the value is missing or not a positive integer.
- No new option.

### Done when

- A test with a slow hook fails under a low limit and passes under a higher one. Low values keep the test fast.
- `docs/REFERENCE.md` no longer says that the limit has no override.

### Limits

- Keep the change small: `open-pr.mjs`, its tests and `docs/REFERENCE.md`.
- Printing `commitError` in the skill files is issue 353 and is not part of this change.
