# Archive SHA repoint

- **Date:** 2026-12-23
- **Target:** `origin/main` @ `de0441fa1c15d3032315435a647cc4a55021a9c2`
- **Integration commit:** `de0441fa1c15d3032315435a647cc4a55021a9c2` "feat(newest-models): Update agent-smith to the newest Claude Code and Codex models (#337)"
- **Association:** [PR #337](https://github.com/xycu/agent-smith/pull/337), merged into `main` as a squash. Its commit list holds both old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit exits 0. The tree of the integration commit is identical to the tree of the final branch commit `8165fe64`.
- **Decision:** the owner chose "Update and archive" on 2026-12-23.
- **Rows repointed:** 7

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `1d9ed099` (`1d9ed099c9af7b842739d1eeda7eba779b50c796`) | `de0441fa` |
| 1.2 | `1d9ed099` (`1d9ed099c9af7b842739d1eeda7eba779b50c796`) | `de0441fa` |
| 1.3 | `1d9ed099` (`1d9ed099c9af7b842739d1eeda7eba779b50c796`) | `de0441fa` |
| 2.1 | `f9efb6c7` (`f9efb6c79c877e6f68bf00c5ae9034020abb76e9`) | `de0441fa` |
| 2.2 | `f9efb6c7` (`f9efb6c79c877e6f68bf00c5ae9034020abb76e9`) | `de0441fa` |
| 2.3 | `f9efb6c7` (`f9efb6c79c877e6f68bf00c5ae9034020abb76e9`) | `de0441fa` |
| 2.4 | `f9efb6c7` (`f9efb6c79c877e6f68bf00c5ae9034020abb76e9`) | `de0441fa` |

This note is provenance, not an implementation review.
