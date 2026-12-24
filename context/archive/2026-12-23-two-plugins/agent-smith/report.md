# Run report: two-plugins

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Build two separately installable plugins, 10x-orchestrate and openspec-orchestrate, from the one repository, test each from its built copy alone and publish both with every release
Rigor: thorough (hot paths .github/workflows/ci.yml, skills/10x-pipeline/test/accounting-readers.test.mjs, skills/10x-pipeline/test/advisor.test.mjs +42)
Provider mode: split
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | plan-review | claude | sonnet | high | 3 | no | ok (a2c1838) | - |
| 2 | implement | openai | astra (gpt-6.3-astra) | medium | 4 | no | ok (ace246a) | 11611602 |
| 3 | manual-verify | claude | sonnet | medium | 2 | no | ok (f8c2a44) | 451348 |
| 4 | manual-verify | claude | sonnet | high | 3 | no | ok (debc6d7) | 728241 |
| 5 | impl-review | claude | opus | high | 5 | no | ok (627149b) | - |

Steps: 5 · Tokens: 12791191 (figures for 3 of 5 steps) · subtotal

## Token coverage

Verified observed host usage: 1 · Unavailable: 2 · Legacy/unverified scope: 0 · Missing figures: 2 · Transcript: 2
Provider, model and tier groups describe the enclosing dispatch.
- Step 1 plan-review: ambiguous-history — Inherited or resumed history has no proven invocation boundary.
- Step 5 impl-review: ambiguous-history — Inherited or resumed history has no proven invocation boundary.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 1 plan-review: REVISE, 2 critical, 1 warnings measured; 0 critical, 0 warnings open
- step 5 impl-review: APPROVED, 0 critical, 1 warnings measured; 0 critical, 0 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 0

Not proved: 10

- 2.5 The new CI job is green on the pull request and each entry stays below 15 minutes — not proved: needs a green CI run of the new job on the run pull request; local refs show the run branch not pushed, and this step must not push or call gh
- 3.5 After the merge, the manual start creates the branch plugins, and a second start adds no commit — not proved: after the merge only; local refs show the branch not merged into origin/main, and the manual start publishes to GitHub
- 3.6 The first release after the merge updates the branch from its tag — not proved: needs the first release after the merge, which has not happened
- 4.4 After the merge, a dry run passes for both chains — not proved: after the merge only; the dry run is a GitHub Actions workflow start
- 4.5 After the merge, one real run per chain in claude mode ends with acceptance: pass — not proved: after the merge only; needs one billed real Live KPI run per chain
- 5.3 Before the merge, a full 10x run on Claude Code ends as done with only 10x-orchestrate enabled — not proved: needs a live full 10x pipeline run on Claude Code with only 10x-orchestrate enabled; a step subagent cannot host one, and acceptance.md records no run
- 5.4 Before the merge, a full OpenSpec run on Claude Code ends as done with only openspec-orchestrate enabled — not proved: needs a live full OpenSpec pipeline run on Claude Code with only openspec-orchestrate enabled; a step subagent cannot host one, and acceptance.md records no run
- 5.5 Before the merge, a run hosted by Codex starts and completes its first step with each plugin alone — not proved: needs a live run hosted by Codex with each plugin alone, including installs in the user's Codex configuration outside the run root; acceptance.md records no run
- 5.6 Before the merge, a headless Claude step of each plugin completes while the other is installed and enabled — not proved: needs a live headless Claude pipeline step with both plugins installed and enabled, which changes the user's plugin configuration outside the run root; acceptance.md records no run
- 5.7 After the merge, both plugins install from the branch plugins on Claude Code and on Codex — not proved: after the merge only; local refs show no branch plugins, which the publication after the merge creates
