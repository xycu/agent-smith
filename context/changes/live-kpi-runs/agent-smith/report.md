# Run report: live-kpi-runs

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Add a tiny in-repo fixture: one base Node project (slugify module, node:test, no dependencies) plus a 10x boilerplate and an OpenSpec boilerplate, never mixed. Add a GitHub-hosted workflow (schedule and workflow_dispatch only): weekly the two Claude-only runs, monthly all six configurations. Each run copies a boilerplate into a scratch repo with a local bare origin and runs the pipeline headless at lean rigor. The 10x toolkit skills come from a private repo via a secret. A tools/ script turns run.jsonl, meta.json, status JSON and the stream-json result into one KPI JSON per configuration (wall time, tokens, cost, coverage, retries, halts, outcome). Upload it as an artifact and append it to the kpi-history branch without force. Follow research.md.
Rigor: standard (goal plain)
Provider mode: split
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | score | claude | haiku | low | 0 | no | ok (1c0004f) | 324450 |
| 2 | plan | openai | gpt-6.2-sol | high | 3 | no | ok (4918a39) | 1440548 |
| 3 | plan-review | claude | sonnet | high | 3 | no | ok (9f6dd3e) | 1940478 |
| 4 | implement | openai | gpt-6.2-astra | xhigh | 6 | no | ok (c14e7a0) | 17032260 |
| 5 | manual-verify | claude | sonnet | medium | 2 | no | ok (c8487c3) | 200764 |
| 6 | manual-verify | claude | sonnet | high | 3 | no | ok (6d0b7bd) | 306136 |
| 7 | impl-review | claude | opus | high | 5 | no | ok (5687df1) | 4762860 |

Steps: 7 · Tokens: 26007496 (figures for 7 of 7 steps)

## Token coverage

Verified observed host usage: 2 · Unavailable: 0 · Legacy/unverified scope: 0 · Missing figures: 0 · Transcript: 5
Provider, model and tier groups describe the enclosing dispatch.

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 3 plan-review: REVISE, 0 critical, 3 warnings measured; 0 critical, 0 warnings open
- step 7 impl-review: APPROVED, 0 critical, 0 warnings measured; 0 critical, 0 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 0

Not proved: 3

- 3.4 The owner provisions the pinned private toolkit and both provider credentials with verified spend stops, then dispatches weekly and monthly from the default branch on GitHub-hosted runners. — not proved: needs the owner to provision a private toolkit and two provider credentials with verified spend stops, then dispatch workflows on GitHub-hosted runners; dispatching is an external-service action an un
- 3.5 Both dispatches exercise all selected configurations unattended with passing fixture acceptance, expected routing, visible usage coverage and no credential or private content in public outputs. — not proved: needs live unattended dispatches on GitHub-hosted runners with real provider credentials; the automated rows 3.1-3.3 cover only local workflow and fake-host checks, not live runs.
- 3.6 Published KPI artifacts match the append-only `kpi-history` records byte for byte, and the first weekly and monthly scheduled executions choose their corresponding matrices. — not proved: needs published KPI artifacts from real workflow runs and the first scheduled executions; not reproducible locally.

## Complexity score

Scores: cognitive 6, execution 7 (ambiguity 2, novelty 2, coupling 2, discovery 1, volume 3, verification 3)
Confidence: medium · Unknowns: 5
Source: score step 1

Tier shifts (cognitive moves plan, execution moves implement; one rung each):

- implement +1 (step 4)
