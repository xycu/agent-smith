# Archive SHA repoint

- **Date:** 2026-12-24
- **Target:** `origin/main` @ `7a5fa71c95c9cdc02d0ff7b053f311d96cc14f43`
- **Integration commit:** `f428b2007120b9583cf3a2384a44686dfa454911` "fix(claude-runner): let the commit proof pass inside the Claude Code sandbox (#346)"
- **Association:** [PR #346](https://github.com/xycu/agent-smith/pull/346), merged into `main` as a squash. Its commit list holds the old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit is in the target history. The tree of the integration commit is identical to the tree of the final branch commit `cc68fff1`.
- **Decision:** the owner chose "Update and archive" on 2026-12-24.
- **Rows repointed:** 5

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `54e470bf` (`54e470bf624dd53dd78a3655f6decb18b760292d`) | `f428b200` |
| 1.2 | `54e470bf` (`54e470bf624dd53dd78a3655f6decb18b760292d`) | `f428b200` |
| 2.1 | `c2f2f32e` (`c2f2f32e9338473f8898a06d65a04a6254a01743`) | `f428b200` |
| 2.2 | `c2f2f32e` (`c2f2f32e9338473f8898a06d65a04a6254a01743`) | `f428b200` |
| 2.3 | `c2f2f32e` (`c2f2f32e9338473f8898a06d65a04a6254a01743`) | `f428b200` |

This note is provenance, not an implementation review.
