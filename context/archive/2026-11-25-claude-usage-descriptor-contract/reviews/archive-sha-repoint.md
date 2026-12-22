# Archive SHA repoint

- **Date:** 2026-12-22
- **Target:** `origin/main` @ `e95bbe3fcc5d1f5c1345f38c3be105a20c9c14a9`
- **Integration commit:** `9e8dcc0d33098a96e9a121f707de66ef00bb19c2` "fix(claude-usage-descriptor-contract): Claude token counts lost because orchestrators send a malformed usage descriptor (#300)"
- **Association:** [PR #300](https://github.com/xycu/agent-smith/pull/300), merged into `main` as a squash. Its commit list holds every old SHA and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit exits 0. Outside `context/`, the tree of the last branch commit `cfa643f2` and of the integration commit are identical.
- **Decision:** the owner chose "Update and archive" on 2026-12-22.
- **Rows repointed:** 7

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `5bc43a95` (`5bc43a95192301378c5b5be45894bcfe224e163a`) | `9e8dcc0d` |
| 1.2 | `5bc43a95` (`5bc43a95192301378c5b5be45894bcfe224e163a`) | `9e8dcc0d` |
| 1.3 | `5bc43a95` (`5bc43a95192301378c5b5be45894bcfe224e163a`) | `9e8dcc0d` |
| 2.1 | `ba4158f8` (`ba4158f8219c9da44b29d6c55a78510bd6249f7a`) | `9e8dcc0d` |
| 2.2 | `ba4158f8` (`ba4158f8219c9da44b29d6c55a78510bd6249f7a`) | `9e8dcc0d` |
| 2.3 | `ba4158f8` (`ba4158f8219c9da44b29d6c55a78510bd6249f7a`) | `9e8dcc0d` |
| 3.1 | `16c9a593` (`16c9a593143682c79010b93358d35e6e1aacfdbf`) | `9e8dcc0d` |

This note is provenance, not an implementation review.
