# Archive SHA repoint

- **Date:** 2026-12-26
- **Target:** `main` of xycu/agent-smith @ `52edf9ddf6a1ce3d4f65d9a38a84647744793d94`
- **Integration commit:** `0518b8d6f7a9ba5c9651d0f17c5829a3988df339` "fix(parallel-call-off-chain): Verify usage for a step whose parallel tool results arrive out of order (#378)"
- **Association:** [PR #378](https://github.com/xycu/agent-smith/pull/378), merged into `main` as a squash. Its commit list holds every old SHA and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; for the integration commit it exits 0. The diff of the squash commit has the same patch ID as the diff of the PR branch.
- **Decision:** the owner chose "Update and archive" on 2026-12-26.
- **Rows repointed:** 6

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `68171f73` (`68171f733f97c921697a6d4b9566e6950e9609d7`) | `0518b8d6` |
| 1.2 | `68171f73` (`68171f733f97c921697a6d4b9566e6950e9609d7`) | `0518b8d6` |
| 1.3 | `68171f73` (`68171f733f97c921697a6d4b9566e6950e9609d7`) | `0518b8d6` |
| 1.4 | `68171f73` (`68171f733f97c921697a6d4b9566e6950e9609d7`) | `0518b8d6` |
| 1.5 | `68171f73` (`68171f733f97c921697a6d4b9566e6950e9609d7`) | `0518b8d6` |
| 1.6 | `68171f73` (`68171f733f97c921697a6d4b9566e6950e9609d7`) | `0518b8d6` |

This note is provenance, not an implementation review.
