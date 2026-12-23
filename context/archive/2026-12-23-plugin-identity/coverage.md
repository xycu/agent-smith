# Shared test coverage

Each row represents one original test call. Loop variants appear together. The shared tests add the chain name to the original title. No existing OpenSpec cases are removed.

Defect found and fixed with row 93: `next --chain openspec` without `meta.json` stored a `meta.json` with no `chain`, so later commands without `--chain` read the run as 10x. The fix is one line in `shared/scripts/route.mjs`, and the shared case now checks the stored chain.

| No. | File | Original test titles | Target and reason |
| --- | --- | --- | --- |
| 1 | churn | a repo with 10 or more recent commits reports source window | Both chains |
| 2 | churn | counts [1,1,1,1,4,9] give threshold 4 and two hot paths | Both chains |
| 3 | churn | the plan paths are read from both **File**: and **Files**: lines | 10x only — plan paths or plan-based rigor |
| 4 | churn | a plan path that is a directory matches the hot files below it | 10x only — plan paths or plan-based rigor |
| 5 | churn | a plan path that is a glob matches through the glob matcher | 10x only — plan paths or plan-based rigor |
| 6 | churn | an absolute path under the project root is matched; one outside is not classified | 10x only — plan paths or plan-based rigor |
| 7 | churn | a differently cased path matches the hot file | 10x only — plan paths or plan-based rigor |
| 8 | churn | an unbackticked path with a trailing note or a line number is matched | 10x only — plan paths or plan-based rigor |
| 9 | churn | a token that cannot be classified is not a measured path | 10x only — plan paths or plan-based rigor |
| 10 | churn | lean plus a directory naming a hot file runs plan-review and raises rigor | 10x only — plan paths or plan-based rigor |
| 11 | churn | lean with an unclassified plan path runs plan-review and never skips | 10x only — plan paths or plan-based rigor |
| 12 | churn | hotMinCommits blocks a young repo | Both chains |
| 13 | churn | excluded globs never count | Both chains |
| 14 | churn | fewer than minCommitsInWindow in the window falls back to all history | Both chains |
| 15 | churn | still fewer commits gives no hot paths and unavailable | Both chains |
| 16 | churn | a project root in a subdirectory of the git repo still matches plan paths | 10x only — plan paths or plan-based rigor |
| 17 | churn | a mistyped risk.churn.since gives unavailable | Both chains |
| 18 | churn | an unreachable baseSha gives unavailable | Both chains |
| 19 | churn | a baseSha that looks like an option is rejected | Both chains |
| 20 | churn | init stores baseSha once; later commits do not change the hot set | Both chains |
| 21 | churn | a plan naming one hot file raises rigor to standard, three to thorough | 10x only — plan paths or plan-based rigor |
| 22 | churn | a diff hit after implement raises rigor | 10x only — plan paths or plan-based rigor |
| 23 | churn | a directory that is not a git repo gives unavailable, no flag, no exception | Both chains |
| 24 | churn | an exclude override that is not an array is ignored without a stack trace | Both chains |
| 25 | churn | risk writes nothing | Both chains |
| 26 | coauthor | the start commit carries the trailer after its subject | Both chains |
| 27 | coauthor | a step commit carries the trailer | Both chains |
| 28 | coauthor | the rollback snapshot carries the trailer | Both chains |
| 29 | coauthor | the pre-archive and the late-usage commits carry the trailer | Both chains |
| 30 | coauthor | a malformed coAuthor halts the pre-archive commit and refuses the late-usage commit before staging | Both chains |
| 31 | coauthor | coAuthor null gives no trailer | Both chains |
| 32 | coauthor | a malformed coAuthor halts the start commit at init with nothing staged; status still works | Both chains |
| 33 | coauthor | a malformed coAuthor halts a step commit at next with nothing staged | Both chains |
| 34 | coauthor | a malformed coAuthor halts the rollback before its snapshot | Both chains |
| 35 | coauthor | coAuthor does not change the provenance record | Both chains |
| 36 | coauthor | coAuthorProblem and coAuthorTrailer | Both chains |
| 37 | coauthor | open-pr.mjs coAuthorLine gives the router's trailer, and null where the router reports a problem | Both chains |
| 38 | compare | 1.1 baseline file has exactly ladder, rigor and score, all sonnet/high, standard rigor, no plan-review skip, no scorer | 10x only — baseline-policy.json |
| 39 | compare | 1.2 baseline file starts a hard-keyword goal and a short goal at sonnet/high and standard | 10x only — baseline-policy.json |
| 40 | compare | 1.3 plan review is skipped under the default policy and runs at sonnet/high under the baseline file | 10x only — baseline-policy.json |
| 41 | compare | 1.4 usage intake keeps valid figures, drops invalid ones, leaves no key when absent | Both chains |
| 42 | compare | 1.5 policy.json ships compare.targetDropPercent as null | Both chains |
| 43 | compare | capture off keeps comparison incomplete and supplies one canonical launcher instruction | Both chains |
| 44 | compare | 2.1 a complete done pair gives the drop, and the default policy leaves the target unset | Both chains |
| 45 | compare | 2.2 the target verdict is decided on exact tokens and the printed drop never reads above a missed target | Both chains |
| 46 | compare | 2.2 boundary sweep: printed drop is at least the target exactly when the verdict is met | Both chains |
| 47 | compare | 2.2 a null target and a compare block of null or without the key do not halt | Both chains |
| 48 | compare | 2.3 missing or invalid usage on any executed entry makes the pair not comparable and keeps the partial sums | Both chains |
| 49 | compare | 2.4 the baseline pin looks at executed entries; skip entries only warn | Both chains |
| 50 | compare | 2.5 a side that did not end done is not comparable and lists its outcome | Both chains |
| 51 | compare | 2.6 mismatches only warn and the numbers are kept | Both chains |
| 52 | compare | 2.7 a zero baseline, an empty log and garbage lines do not throw | Both chains |
| 53 | compare | 2.8 side lookup: archive, agent-smith folder, relative dir, ambiguity, near misses and a missing log | Both chains |
| 54 | compare | 2.9 compare writes nothing and rejects missing flag values and an invalid target | Both chains |
| 55 | compare | 2.10 a routed folder moved with git mv is read from the archive, ignored or tracked run.jsonl | Both chains |
| 56 | compare | 2.11 a log written by the real router under the baseline file is read with the written total | 10x only — baseline-policy.json |
| 57 | compare | 2.2 a target with 3 or more decimals takes the float branch with a tight slack | Both chains |
| 58 | compare | 2.2 a negative drop that does not divide evenly is floored, not truncated | Both chains |
| 59 | compare | 2.4 a baseline is pinned only when every executed entry is pinned | Both chains |
| 60 | compare | 2.6 an input file on the routed side only is also reported, and a prefixed archive name is not an archive | Both chains |
| 61 | compare | 2.8 an archive folder with a prefix before the date is ignored | Both chains |
| 62 | compare | 2.1 failed attempts and the plan size are reported per side, in JSON and Markdown | Both chains |
| 63 | compare | 2.1 advisory score and fallback failures are neutral on either compare arm | Both chains |
| 64 | compare | 2.1 compare classifies cheap, legacy, successful, pending and skipped entries | Both chains |
| 65 | compare | 2.1 pinned baseline keeps ordinary failures, token totals and verdict | Both chains |
| 66 | compare | 2.3 neutral advisory failure still requires usage on either compare arm | Both chains |
| 67 | compare | 2.3 a token sum past the safe-integer range is unavailable, not an inexact total | Both chains |
| 68 | compare | 3.1 --format md prints the table, per-model lines, drop, target, verdict, reasons and warnings | Both chains |
| 69 | compare | 4.2 a baseline-policy run at standard starts with plan, the shipped default with score | 10x only — baseline-policy.json |
| 70 | compare | 4.3 --unpinned waives only the pin, warns and reports the unpinned verdict | Both chains |
| 71 | compare | 4.3 --unpinned false behaves as without the flag, and an invalid value halts before anything is read | Both chains |
| 72 | compare | 4.3 tokens.byTier sums per model and effort, beside byModel, in JSON and Markdown | Both chains |
| 73 | compare | 4.3 a pair whose only file difference is complexity.json has no input-files-differ warning | Both chains |
| 74 | compare | damaged skipped records retain integrity reasons beside pin, outcome and usage failures | Both chains |
| 75 | isolation | 2.1 policy.json ships the isolation block on, and the worktree prompt wired | Both chains |
| 76 | isolation | 2.1 the main checkout halts, names the override and writes nothing | Both chains |
| 77 | isolation | 2.1 a project root below the repository top level halts in the main checkout too | Both chains |
| 78 | isolation | 2.1 a directory that is not a git work tree halts and names the override | Both chains |
| 79 | isolation | 2.1 a linked worktree on agent-smith/<id> passes and stores meta.isolated and meta.branch | Both chains |
| 80 | isolation | 2.1 a project root below the repository top level passes in its worktree | Both chains |
| 81 | isolation | 2.1 a detached HEAD halts | Both chains |
| 82 | isolation | 2.1 a default branch from the policy list halts | Both chains |
| 83 | isolation | 2.1 the branch origin/HEAD points to counts as a default branch, without its remote name | Both chains |
| 84 | isolation | 2.1 a linked worktree on a branch without the agent-smith/ prefix halts | Both chains |
| 85 | isolation | 2.1 git ignoring a router file halts | Both chains |
| 86 | isolation | 2.1 a resume of a log with executed entries and no meta.isolated halts, names the override and writes nothing | Both chains |
| 87 | isolation | 2.1 a resume keeps meta.isolated, and a resume on another branch halts | Both chains |
| 88 | isolation | 2.1 require false keeps today's behaviour: no meta.isolated, no worktree rules, also in the main checkout | Both chains |
| 89 | isolation | 2.2 next puts the worktree rules before every prompt of an isolated run only | Both chains |
| 90 | isolation | next halts and writes nothing when isolation is required and init never ran | Both chains |
| 91 | isolation | next halts and leaves meta.json and run.jsonl byte-identical when meta.json lacks isolated | Both chains |
| 92 | isolation | next advances a run that init recorded as isolated | Both chains |
| 93 | isolation | next without meta.json keeps today's behavior when isolation is off | Both chains |
| 94 | isolation | 2.1 init without change.md halts and makes no start commit (missing change.md) | 10x only — change.md prerequisite |
| 95 | isolation | configured isolation accepts literal codex/ and keeps saved identity with zero or executed entries<br>configured isolation accepts literal runs- and keeps saved identity with zero or executed entries | Both chains |
| 96 | isolation | configured isolation rejects invalid prefixes before state writes and retains explicit opt-out | Both chains |
| 97 | isolation | configured isolation protects main checkout, detached HEAD, defaults and wrong saved branch | Both chains |
| 98 | isolation | init refuses another change's run branch and names both ids | Both chains |
| 99 | isolation | init accepts the baseline branch of the change | Both chains |
| 100 | isolation | a saved identity on another change's branch halts with the other-change message only | Both chains |
| 101 | override-json | init halts on a trailing-comma override and writes nothing | Both chains |
| 102 | override-json | status halts on a broken override; a missing file is no override | Both chains |
| 103 | override-json | an override that is valid JSON but not an object halts and writes nothing | Both chains |
| 104 | rollback | 4.1 a failed step is snapshotted with untracked files and reset to startSha; router files stay intact | Both chains |
| 105 | rollback | failed replan halt restores partial edits and a committed repair survives later rollback | 10x only — replan after plan review |
| 106 | rollback | 4.1 the side ref carries the run token: an earlier run's ref of the same id and step stays as it was | Both chains |
| 107 | rollback | 4.1 an isolated run that cannot read the start commit of a step halts before logging it | Both chains |
| 108 | rollback | 4.1 a failed step that left a staged file is snapshotted with it | Both chains |
| 109 | rollback | rollback refuses markerless unmerged entries before creating a snapshot | Both chains |
| 110 | rollback | rollback retry retains an interrupted index snapshot in the recovery ancestry | Both chains |
| 111 | rollback | 4.1 a failed implement that ticked every row is followed by implement, from the restored plan | 10x only — implement retry |
| 112 | rollback | 4.1 commits the failed step made itself leave the branch and stay reachable from the side ref | Both chains |
| 113 | rollback | 4.1 a failed first step keeps the inputs the start commit holds | Both chains |
| 114 | rollback | 4.1 a run that starts with a reviewed plan: a rolled-back implement keeps the review fresh | 10x only — review freshness |
| 115 | rollback | 4.1 a run that starts with a stale review: a rolled-back plan review that rewrote it runs again | 10x only — review freshness |
| 116 | rollback | 4.1 a failed tdd entry with uncommitted rows is not reset; implement-retry sees its ticks | 10x only — TDD step |
| 117 | rollback | 4.1 a second implement failure followed by plan-replan is reset | 10x only — replan |
| 118 | rollback | 4.1 the failure that hits the attempt cap halts with its partial edits back, kept, and is not reset again | Both chains |
| 119 | rollback | 4.1 a router error after the rollback undoes it: partial edits back, entry kept | Both chains |
| 120 | rollback | 4.1 failed undo: attempt-cap, hard reset retains recovery text and snapshot<br>4.1 failed undo: attempt-cap, mixed reset retains recovery text and snapshot<br>4.1 failed undo: router-error, hard reset retains recovery text and snapshot<br>4.1 failed undo: router-error, mixed reset retains recovery text and snapshot | Both chains |
| 121 | rollback | 4.1 a rollback ref outside refs/agent-smith/ halts before any git write | Both chains |
| 122 | rollback | 4.1 the main checkout is refused: no reset there | Both chains |
| 123 | rollback | 4.1 require false: no reset | Both chains |
| 124 | rollback | timestamp checkpoint resumes rolledBack after before via init<br>timestamp checkpoint resumes rolledBack after partial via next<br>timestamp checkpoint resumes rolledBack after error via next<br>timestamp checkpoint resumes kept after partial via init<br>timestamp checkpoint resumes kept after error via next | Both chains |
| 125 | rollback | timestamp recovery refuses a symlink introduced after checkpoint publication<br>timestamp recovery refuses a hardlink introduced after checkpoint publication | Both chains |
| 126 | stepcommit | 3.1 a fresh isolated init commits the copied change folder after baseSha; the first startSha is that commit | Both chains |
| 127 | stepcommit | 3.1 a resume makes no start commit | Both chains |
| 128 | stepcommit | 3.1 after a hook rejected the start commit, the next init makes it | Both chains |
| 129 | stepcommit | 3.1 a commit whose hash cannot be read is recorded as made with commit null, never as the label HEAD | Both chains |
| 130 | stepcommit | 3.1 a start commit that made no commit and fails its folder check leaves the guard absent, so the next init retries | Both chains |
| 131 | stepcommit | 3.1 a successful step is committed; the entry records commit and the next entry starts there | Both chains |
| 132 | stepcommit | 3.1 an ok entry whose state is already committed gets commit null and no empty commit | Both chains |
| 133 | stepcommit | 3.1 a failed step is not committed | Both chains |
| 134 | stepcommit | 3.1 a hook failure halts and unstages; the resume commits | Both chains |
| 135 | stepcommit | 3.1 staged files at the end of a step halt and are named; no commit key is set | Both chains |
| 136 | stepcommit | 3.1 HEAD off the run branch halts before any write | Both chains |
| 137 | stepcommit | 3.1 require false makes no commit and logs no startSha | Both chains |
| 138 | stepcommit | 3.1 an isolated --archive run whose report a step commit took reports committed false when the archive pre-check fails | Both chains |
| 139 | stepcommit | swept: a step commit records the paths outside the change folder it takes; status and report.md name them | Both chains |
| 140 | stepcommit | swept: a run with no path outside the change folder has no key, no header line and no section | Both chains |
| 141 | stepcommit | swept: a failed name read halts with nothing committed and no commit key; the resume commits and records swept | Both chains |
| 142 | stepcommit | swept: an unreadable show-prefix records no swept paths and does not halt | Both chains |
| 143 | stepcommit | swept: a step commit with an unreadable hash names its paths without empty parentheses | Both chains |
