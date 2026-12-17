# Run report: codex-preflight-linux-grants

Transcript figures can undercount Claude usage because some requests appear only in telemetry.

Goal: Fix both Linux refusals in run-codex's Codex permission preflight, following change.md and research.md. (1) permission-probe.mjs must prove exactly the gitdir grant set from ADR-024's narrow common-dir amendment (gitdir, common objects, refs, logs) and never write into the common dir root; add a regression test that runs the probe against a linked worktree whose common root is read-only (skip as root). (2) proveOpenspecCli must spawn openspec with stdin ignored and stdout on a file in the probe's scratch dir (or a real pipe), never a socketpair, and stay inside the sandbox; add a regression test for the spawn options. Update docs/REFERENCE.md and add an ADR-024 amendment with the hosted probe evidence (runs 46464322977, 46464492609, 46464653499).
Rigor: standard (goal plain)
Provider mode: claude
Outcome: done - impl review APPROVED

| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | score | claude | haiku | low | 0 | no | ok (074de7a) | 207046 |
| 2 | plan | claude | sonnet | high | 3 | no | ok (8fd43b6) | - |
| 3 | plan-review | claude | sonnet | high | 3 | no | ok (b01a459) | 1673710 |
| 4 | implement | claude | opus | medium | 4 | no | failed | 4127959 |
| 5 | implement | claude | opus | high | 5 | no | ok (723a03b) | 5172026 |
| 6 | manual-verify | claude | sonnet | medium | 2 | no | ok (d874d8a) | 306802 |
| 7 | manual-verify | claude | sonnet | high | 3 | no | ok (f256ecf) | 519956 |
| 8 | impl-review | claude | opus | high | 5 | no | ok (58022a4) | - |

Steps: 8 · Tokens: 12007499 (figures for 6 of 8 steps) · subtotal

## Token coverage

Verified observed host usage: 0 · Unavailable: 2 · Legacy/unverified scope: 0 · Missing figures: 2 · Transcript: 6
Provider, model and tier groups describe the enclosing dispatch.
- Step 2 plan: ambiguous-history — Inherited or resumed history has no proven invocation boundary.
- Step 8 impl-review: ambiguous-history — Inherited or resumed history has no proven invocation boundary.

## Rolled-back steps

Partial edits of failed steps, kept under a side ref. Inspect one with `git show --stat <ref>`.

- step 4 implement: `refs/agent-smith/codex-preflight-linux-grants/e3e9b4ca7ba2/failed-4` rolled back to b01a459

## Review findings

Counts as recorded when each review step ended; later edits of a review file are not reflected.

- step 3 plan-review: REVISE, 0 critical, 2 warnings measured; 0 critical, 0 warnings open
- step 8 impl-review: APPROVED, 0 critical, 0 warnings measured; 0 critical, 0 warnings open

## Manual checks

Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.

Proved: 0

Not proved: 2

- 3.6 A live Live KPI dispatch on the hosted runner in codex mode passes the Codex permission preflight in both the 10x and OpenSpec chains, or names a real different cause — not proved: needs a live Live KPI workflow dispatch on the hosted runner (codex mode); dispatching, pushing or calling gh is forbidden unattended (the Bash hook also blocks gh), and no local test covers a hosted
- 3.7 A live Live KPI dispatch in split mode passes the preflight in both chains, and an OpenSpec Codex step's own `openspec ... --json` commands keep their output — not proved: needs a live Live KPI workflow dispatch on the hosted runner (split mode); same reason

## Complexity score

Scores: cognitive 4, execution 4 (ambiguity 1, novelty 1, coupling 2, discovery 0, volume 2, verification 2)
Confidence: medium · Unknowns: 3
Source: score step 1

No tier shift.
