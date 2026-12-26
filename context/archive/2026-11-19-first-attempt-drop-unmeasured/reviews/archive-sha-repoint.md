# Archive SHA repoint

- **Date:** 2026-12-26
- **Target:** `main` of xycu/10x-orchestrate @ `be32d135b65bd4731a6eb15c010d4413e42db1eb`
- **Integration commit:** `f1443c7c6f514e5570dcc405a0c415f9061ebef2` "fix(first-attempt-drop-unmeasured): ship first-attempt tier drop 0 until the A/B pairs prove a saving (#275)"
- **Association:** [PR #275](https://github.com/xycu/10x-orchestrate/pull/275), merged into `main` as a squash. Its commit list holds the old SHA and its merge commit is the integration commit.
- **Evidence:** the old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; for the integration commit it exits 0. The diff of the squash commit has the same patch ID as the diff of the PR branch.
- **Decision:** the owner chose "Update and archive" on 2026-12-26.
- **Rows repointed:** 3

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `7eb8d841` (`7eb8d841eabc1124171d8016ce38ffc0e03cd131`) | `f1443c7c` |
| 1.2 | `7eb8d841` (`7eb8d841eabc1124171d8016ce38ffc0e03cd131`) | `f1443c7c` |
| 1.3 | `7eb8d841` (`7eb8d841eabc1124171d8016ce38ffc0e03cd131`) | `f1443c7c` |

This note is provenance, not an implementation review.
