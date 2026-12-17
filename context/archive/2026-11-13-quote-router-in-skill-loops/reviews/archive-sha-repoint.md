# Archive SHA repoint

- **Date:** 2026-12-17
- **Target:** `origin/main` @ `077ad837f09c6c1a1da6e25885c1a75e148f1b21`
- **Integration commit:** `c71b8c3ca990563b3de48180e9837d549b0b5ff3` "chore(quote-router-in-skill-loops): Quote the script path in every node call of both SKILL.md loops (#186)"
- **Association:** [PR #186](https://github.com/xycu/agent-smith/pull/186), merged into `main` as a squash. Its commit list holds both old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit exits 0. The integration commit changes both `SKILL.md` loops and their contract tests (`skill-loop.test.mjs`, `openspec-skill.test.mjs`, `archive-gate.test.mjs`).
- **Decision:** the owner chose "Update and archive" on 2026-12-17.
- **Rows repointed:** 6

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `f81bdb5` (`f81bdb5248c4b878960413fae0d063b9c6743283`) | `c71b8c3c` |
| 2.1 | `034f2b85` (`034f2b852648e3b25bc50b7e505de7864584ce32`) | `c71b8c3c` |
| 2.2 | `034f2b85` (`034f2b852648e3b25bc50b7e505de7864584ce32`) | `c71b8c3c` |
| 2.3 | `034f2b85` (`034f2b852648e3b25bc50b7e505de7864584ce32`) | `c71b8c3c` |
| 2.4 | `034f2b85` (`034f2b852648e3b25bc50b7e505de7864584ce32`) | `c71b8c3c` |
| 2.5 | `034f2b85` (`034f2b852648e3b25bc50b7e505de7864584ce32`) | `c71b8c3c` |

Row 1.1 pointed at a merge of `origin/main` into the run branch, not at a code commit of this change; it is repointed with the others because the squash is the only commit of this change in `main`. Rows 1.2, 1.3, 2.6 and 2.7 are Manual rows with an evidence file and no SHA; they are unchanged. This note is provenance, not an implementation review.
