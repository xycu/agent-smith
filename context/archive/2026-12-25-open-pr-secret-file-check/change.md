---
change_id: open-pr-secret-file-check
title: Stop the publication of a run branch that holds a secret file
status: archived
created: 2026-12-25
updated: 2026-12-25
archived_at: 2026-12-25T23:35:56Z
---

## Notes

Fix https://github.com/xycu/agent-smith/issues/352. `shared/scripts/open-pr.mjs` commits every unignored file of the run worktree and pushes the branch. A `.env.local` that no ignore rule matches becomes public.

**Owner decision (2026-12-25).** This fix merges before the change `orchestrate-rename` (https://github.com/xycu/agent-smith/pull/363). That change releases 2.0.0, which stops on runs of the old version, so users with open runs stay on the last 1.x release. That release must not publish secrets.

**Constraints.** Keep the present names (`agent-smith/` folders, `10x-pipeline`). Do not touch `shared/scripts/claude-capture.mjs` (https://github.com/xycu/agent-smith/pull/364). Issues 353, 354 and 355 are about the same script and are separate work.
