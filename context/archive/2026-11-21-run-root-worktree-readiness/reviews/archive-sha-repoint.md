# Archive SHA repoint

- **Date:** 2026-12-17
- **Target:** `origin/main` @ `077ad837f09c6c1a1da6e25885c1a75e148f1b21`
- **Integration commit:** `a917ec6c045797622b8a6f609ab34cd8aff34a30` "docs(run-root-worktree-readiness): Make a fresh run-root worktree ready for the project's gates before step 1 (#259)"
- **Association:** [PR #259](https://github.com/xycu/agent-smith/pull/259), merged into `main` as a squash. Its commit list holds both old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit exits 0. The integration commit changes `prepare-run.mjs`, `run-identity.mjs` and their tests (`prepare-run.test.mjs`, `prepare-run-timeout.test.mjs`, `skill-loop.test.mjs`).
- **Decision:** the owner chose "Update and archive" on 2026-12-17.
- **Rows repointed:** 5

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `3b653d9b` (`3b653d9b71247ce36f387387557c341c92dbc207`) | `a917ec6c` |
| 1.2 | `3b653d9b` (`3b653d9b71247ce36f387387557c341c92dbc207`) | `a917ec6c` |
| 2.1 | `eeb73069` (`eeb7306990e32c581ebdde32dcffba833ae4e838`) | `a917ec6c` |
| 2.2 | `eeb73069` (`eeb7306990e32c581ebdde32dcffba833ae4e838`) | `a917ec6c` |
| 2.3 | `eeb73069` (`eeb7306990e32c581ebdde32dcffba833ae4e838`) | `a917ec6c` |

Row 2.4 is a Manual row with an evidence file and no SHA; it is unchanged. This note is provenance, not an implementation review.
