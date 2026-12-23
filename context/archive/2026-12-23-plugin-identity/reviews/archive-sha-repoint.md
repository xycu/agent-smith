# Archive SHA repoint

- **Date:** 2026-12-24
- **Target:** `origin/main` @ `e2522d7179ec5cc40594591a6f0d8bfad8c057a7`
- **Integration commit:** `e2522d7179ec5cc40594591a6f0d8bfad8c057a7` "refactor(plugin-identity): Let two differently named copies of the plugin run without affecting each other (#343)"
- **Association:** [PR #343](https://github.com/xycu/agent-smith/pull/343), merged into `main` as a squash. Its commit list holds the three old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit is the target itself. The tree of the integration commit is identical to the tree of the final branch commit `ee9e0c7e`.
- **Decision:** the owner chose "Update and archive" on 2026-12-24.
- **Rows repointed:** 13

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `9907717c` (`9907717c267be68c74deb8d4a658b2ec47b7f1e1`) | `e2522d71` |
| 1.2 | `9907717c` (`9907717c267be68c74deb8d4a658b2ec47b7f1e1`) | `e2522d71` |
| 1.3 | `9907717c` (`9907717c267be68c74deb8d4a658b2ec47b7f1e1`) | `e2522d71` |
| 1.4 | `9907717c` (`9907717c267be68c74deb8d4a658b2ec47b7f1e1`) | `e2522d71` |
| 2.1 | `a68fa9e5` (`a68fa9e515487991d9b14b4ed58991b3db9b5114`) | `e2522d71` |
| 2.2 | `a68fa9e5` (`a68fa9e515487991d9b14b4ed58991b3db9b5114`) | `e2522d71` |
| 2.3 | `a68fa9e5` (`a68fa9e515487991d9b14b4ed58991b3db9b5114`) | `e2522d71` |
| 2.4 | `a68fa9e5` (`a68fa9e515487991d9b14b4ed58991b3db9b5114`) | `e2522d71` |
| 3.1 | `ade12620` (`ade12620ca3af3e438508478b51e1559897309cd`) | `e2522d71` |
| 3.2 | `ade12620` (`ade12620ca3af3e438508478b51e1559897309cd`) | `e2522d71` |
| 3.3 | `ade12620` (`ade12620ca3af3e438508478b51e1559897309cd`) | `e2522d71` |
| 3.4 | `ade12620` (`ade12620ca3af3e438508478b51e1559897309cd`) | `e2522d71` |
| 3.5 | `ade12620` (`ade12620ca3af3e438508478b51e1559897309cd`) | `e2522d71` |

This note is provenance, not an implementation review.
