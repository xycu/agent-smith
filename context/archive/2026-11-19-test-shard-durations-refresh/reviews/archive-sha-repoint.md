# Archive SHA repoint

- **Date:** 2026-12-22
- **Target:** `origin/main` @ `3255a38f4df30c36fbab0c36388a0026280fbdad`
- **Integration commit:** `3255a38f4df30c36fbab0c36388a0026280fbdad` "fix(test-shard-durations-refresh): Refresh the test shard durations and stop them going stale (#319)"
- **Association:** [PR #319](https://github.com/xycu/agent-smith/pull/319), merged into `main` as a squash. Its commit list holds both old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit exits 0. The integration commit changes the same 15 files as the PR, among them `tools/test-durations.json`, `tools/test-shards.mjs`, `tools/test/test-durations.test.mjs` and `tools/test/test-shards.test.mjs`. SSH to GitHub did not respond, so the target OID was confirmed as the current `main` through the GitHub API instead of a fetch.
- **Decision:** the owner chose "Update and archive" on 2026-12-22.
- **Rows repointed:** 5

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `6450477c` (`6450477c1d9bb66a5b1bb2a3e12d48d3dcbe7e8e`) | `3255a38f` |
| 1.2 | `6450477c` (`6450477c1d9bb66a5b1bb2a3e12d48d3dcbe7e8e`) | `3255a38f` |
| 1.3 | `6450477c` (`6450477c1d9bb66a5b1bb2a3e12d48d3dcbe7e8e`) | `3255a38f` |
| 1.4 | `6450477c` (`6450477c1d9bb66a5b1bb2a3e12d48d3dcbe7e8e`) | `3255a38f` |
| 1.5 | `a02afd2e` (`a02afd2ead95818bda46a5a925ca8a951b0fa7f6`) | `3255a38f` |

This note is provenance, not an implementation review.
