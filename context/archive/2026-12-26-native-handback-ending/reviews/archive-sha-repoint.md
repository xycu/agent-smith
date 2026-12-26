# Archive SHA repoint

- **Date:** 2026-12-26
- **Target:** `main` of xycu/agent-smith @ `52edf9ddf6a1ce3d4f65d9a38a84647744793d94`
- **Integration commit:** `a28e474f280cb379d0d98c428436933fbefc37fe` "fix(native-handback-ending): Verify native usage for a step that ends with a SubagentHandback call (#376)"
- **Association:** [PR #376](https://github.com/xycu/agent-smith/pull/376), merged into `main` as a squash. Its commit list holds every old SHA and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; for the integration commit it exits 0. The diff of the squash commit has the same patch ID as the diff of the PR branch.
- **Decision:** the owner chose "Update and archive" on 2026-12-26.
- **Rows repointed:** 5

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `fbf5ef40` (`fbf5ef402feacc2b81d7bd28d1f127becab6751c`) | `a28e474f` |
| 1.2 | `fbf5ef40` (`fbf5ef402feacc2b81d7bd28d1f127becab6751c`) | `a28e474f` |
| 1.3 | `fbf5ef40` (`fbf5ef402feacc2b81d7bd28d1f127becab6751c`) | `a28e474f` |
| 1.4 | `fbf5ef40` (`fbf5ef402feacc2b81d7bd28d1f127becab6751c`) | `a28e474f` |
| 1.5 | `fbf5ef40` (`fbf5ef402feacc2b81d7bd28d1f127becab6751c`) | `a28e474f` |

This note is provenance, not an implementation review.
