# Archive SHA repoint

- **Date:** 2026-12-26
- **Target:** `main` of xycu/agent-smith @ `52edf9ddf6a1ce3d4f65d9a38a84647744793d94`
- **Integration commit:** `90aa6599f7833debd49f3322c71cb1c7b98e6b03` "feat(claude-capture-headless): Headless print mode for the Claude capture launcher (#364)"
- **Association:** [PR #364](https://github.com/xycu/agent-smith/pull/364), merged into `main` as a squash. Its commit list holds every old SHA and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; for the integration commit it exits 0. The diff of the squash commit has the same patch ID as the diff of the PR branch.
- **Decision:** the owner chose "Update and archive" on 2026-12-26.
- **Rows repointed:** 4

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `25614592` (`256145925d8a1a78a040341906e4ef943587b88d`) | `90aa6599` |
| 1.2 | `25614592` (`256145925d8a1a78a040341906e4ef943587b88d`) | `90aa6599` |
| 2.1 | `7132f71b` (`7132f71bac96a23202d12d940eae31c6d0f67703`) | `90aa6599` |
| 2.2 | `7132f71b` (`7132f71bac96a23202d12d940eae31c6d0f67703`) | `90aa6599` |

This note is provenance, not an implementation review.
