# Run report: codex-preflight-sync-output

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Fix both Linux defects in run-codex's Codex permission preflight, following change.md and research.md. Make every Node write inside the sandbox synchronous, so the proof, the toolkit marker and the failure reasons survive (draft fix in git stash 'run-codex preflight sync output'). Move the toolkit discovery that uses codex app-server out of the Linux sandbox, where it cannot start, while the Git capability proof stays sandboxed. Choose and record the option against ADR-024's same-config rule, add regression tests, and update docs/REFERENCE.md and ADR-024.
Rigor: thorough (hot paths skills/10x-pipeline/scripts/run-codex.mjs, skills/10x-pipeline/test/codex-helpers.mjs, skills/10x-pipeline/test/codex-runner.test.mjs)
Provider mode: claude
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | score | claude | haiku | low | 0 | no | ok (f9b75c1) | 318903 |
| 2 | plan | claude | sonnet | high | 3 | no | ok (9592190) | 2274396 |
| 3 | plan-review | claude | sonnet | high | 3 | no | ok (18b21e8) | 3725640 |
| 4 | implement | claude | opus | xhigh | 6 | no | ok (29014fc) | 10517556 |
| 5 | manual-verify | claude | sonnet | medium | 2 | no | ok (0bb0179) | 531174 |
| 6 | manual-verify | claude | sonnet | high | 3 | no | ok (765fc27) | 309510 |
| 7 | impl-review | claude | opus | high | 5 | no | ok (b8872f1) | 2595699 |

Steps: 7 · Tokens: 20272878 (figures for 7 of 7 steps)

## Token coverage

Verified observed host usage: 0 · Unavailable: 0 · Legacy/unverified scope: 0 · Missing figures: 0 · Transcript: 7
Provider, model and tier groups describe the enclosing dispatch.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 3 plan-review: REVISE, 2 critical, 3 warnings measured; 0 critical, 0 warnings open
- step 7 impl-review: APPROVED, 0 critical, 1 warnings measured; 0 critical, 1 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 1

- 3.5 The owner reads the ADR amendment and agrees that host discovery is an acceptable reading of the same-config rule — judgment (evidence/judgment-3.5-adr-same-config.md)

Not proved: 2

- 2.5 A live codex/split run on the GitHub-hosted runner either passes preflight or names the real cause of any remaining refusal in its "Codex output:" text — not proved: needs a live codex/split run on the GitHub-hosted runner; an unattended step may not push, dispatch or post to external services, and no local test or command can show what the hosted runner prints
- 3.6 After the branch is merged, a live Live KPI codex and split dispatch passes preflight on the hosted runner, or its refusal names the real cause — not proved: needs the branch merged and a live Live KPI codex and split dispatch on the hosted runner; an external service, not runnable here

## Complexity score

Scores: cognitive 6, execution 7 (ambiguity 2, novelty 2, coupling 2, discovery 2, volume 2, verification 3)
Confidence: medium · Unknowns: 4
Source: score step 1

Tier shifts (cognitive moves plan, execution moves implement; one rung each):

- implement +1 (step 4)
