# Archive SHA repoint

- **Date:** 2026-12-24
- **Target:** `origin/main` @ `7a5fa71c95c9cdc02d0ff7b053f311d96cc14f43`
- **Integration commit:** `7a5fa71c95c9cdc02d0ff7b053f311d96cc14f43` "fix(claude-runner): say why the headless permission preflight refused a step (#347)"
- **Association:** [PR #347](https://github.com/xycu/agent-smith/pull/347), merged into `main` as a squash. Its commit list holds the old SHA and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit is in the target history. The integration commit has the same added and removed lines as the branch up to its final commit `24df7dfb`.
- **Decision:** the owner chose "Update and archive" on 2026-12-24.
- **Rows repointed:** 4

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `2ccfafea` (`2ccfafeab1bc75f6a338bf3f7246b16f1dfe3b27`) | `7a5fa71c` |
| 1.2 | `2ccfafea` (`2ccfafeab1bc75f6a338bf3f7246b16f1dfe3b27`) | `7a5fa71c` |
| 1.3 | `2ccfafea` (`2ccfafeab1bc75f6a338bf3f7246b16f1dfe3b27`) | `7a5fa71c` |
| 1.4 | `2ccfafea` (`2ccfafeab1bc75f6a338bf3f7246b16f1dfe3b27`) | `7a5fa71c` |

This note is provenance, not an implementation review.
