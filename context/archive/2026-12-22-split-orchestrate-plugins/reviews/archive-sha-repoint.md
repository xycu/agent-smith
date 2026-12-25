# Archive SHA repoint

- **Date:** 2026-12-25
- **Target:** `main` of xycu/agent-smith @ `c6a27263e2804cb16f93a6915bf4b21ab932bb34`
- **Integration commit:** `a5d2ba957beb1c218ce099df32b4df0698667a33` "refactor(split-orchestrate-plugins): Move the shared router files into shared/ (stage 1, part 1 of the plugin split) (#335)"
- **Association:** [PR #335](https://github.com/xycu/agent-smith/pull/335), merged into `main` as a squash. Its commit list holds the 2 old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; for the integration commit it exits 0. The patch ID of the squash diff equals the patch ID of the whole branch diff (`ed10c2ba75c430d7`).
- **Decision:** the owner chose "Update and archive" on 2026-12-25.
- **Rows repointed:** 8

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `b2d3ca8a` (`b2d3ca8aa2fcab6ac0a06990a0410c9db34c1547`) | `a5d2ba95` |
| 1.2 | `b2d3ca8a` (`b2d3ca8aa2fcab6ac0a06990a0410c9db34c1547`) | `a5d2ba95` |
| 1.3 | `b2d3ca8a` (`b2d3ca8aa2fcab6ac0a06990a0410c9db34c1547`) | `a5d2ba95` |
| 1.4 | `b2d3ca8a` (`b2d3ca8aa2fcab6ac0a06990a0410c9db34c1547`) | `a5d2ba95` |
| 1.5 | `b2d3ca8a` (`b2d3ca8aa2fcab6ac0a06990a0410c9db34c1547`) | `a5d2ba95` |
| 2.1 | `a0065459` (`a00654595f65545e9b3dce0e8025f3c28668a4df`) | `a5d2ba95` |
| 2.2 | `a0065459` (`a00654595f65545e9b3dce0e8025f3c28668a4df`) | `a5d2ba95` |
| 2.3 | `a0065459` (`a00654595f65545e9b3dce0e8025f3c28668a4df`) | `a5d2ba95` |

This note is provenance, not an implementation review.
