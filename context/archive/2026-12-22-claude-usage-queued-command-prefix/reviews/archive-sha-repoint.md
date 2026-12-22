# Archive SHA repoint

- **Date:** 2026-12-22
- **Target:** `origin/main` @ `e95bbe3fcc5d1f5c1345f38c3be105a20c9c14a9`
- **Integration commit:** `b8e1c78d7680dfccff7b536764314e9d8d46a495` "fix(claude-usage-queued-command-prefix): Claude token figures lost when the host puts queued commands before the step prompt (#332)"
- **Association:** [PR #332](https://github.com/xycu/agent-smith/pull/332), merged into `main` as a squash. Its commit list holds every old SHA and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit exits 0. The code diff of the branch commits and of the integration commit have the same `git patch-id --stable`.
- **Decision:** the owner chose "Update and archive" on 2026-12-22.
- **Rows repointed:** 4

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `11d9e5e1` (`11d9e5e1639d1c349a98d7fda595e0f4beb46208`) | `b8e1c78d` |
| 1.2 | `11d9e5e1` (`11d9e5e1639d1c349a98d7fda595e0f4beb46208`) | `b8e1c78d` |
| 2.1 | `89b03163` (`89b03163be5b424f4c3315c7a70ac583f0f9bc02`) | `b8e1c78d` |
| 2.2 | `89b03163` (`89b03163be5b424f4c3315c7a70ac583f0f9bc02`) | `b8e1c78d` |

This note is provenance, not an implementation review.
