# Archive SHA repoint

- **Date:** 2026-12-25
- **Target:** `main` of xycu/agent-smith @ `893e69a8d8d20343416581d9ed1235320f38819e`
- **Integration commit:** `5a1982af73b608b6afca32d801c8caf5ee7b98bd` "fix(open-pr): stop the push when a run adds a secret file (#371)"
- **Association:** [PR #371](https://github.com/xycu/agent-smith/pull/371), merged into `main` as a squash. Its commit list holds the old SHA and its merge commit is the integration commit.
- **Evidence:** the old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; for the integration commit it exits 0. The tree of the squash commit equals the tree of the branch tip `45f0290d`.
- **Decision:** the owner chose "Update and archive" on 2026-12-25.
- **Rows repointed:** 3

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `ea5dfb44` (`ea5dfb4496cb1265d342f85a2e294d2c4bc93988`) | `5a1982af` |
| 1.2 | `ea5dfb44` (`ea5dfb4496cb1265d342f85a2e294d2c4bc93988`) | `5a1982af` |
| 1.3 | `ea5dfb44` (`ea5dfb4496cb1265d342f85a2e294d2c4bc93988`) | `5a1982af` |

This note is provenance, not an implementation review.
