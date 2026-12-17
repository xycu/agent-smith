Rows 2.5 and 3.6: after the merge, live Live KPI codex and split dispatches passed the Codex permission preflight on the GitHub-hosted runner.

Recorded 2026-12-17 from the public artifacts of two Live KPI dispatches. This is an inference from the KPI records and the runner code, not the raw preflight envelope: the envelopes were in the encrypted `kpi-diag-*` artifacts, which had 14-day retention and are gone.

## Runs

Both ran on 2026-11-30 from source `380ef603297d75fcc4051d0141025316d8a1f6c8`, which contains the merge of this change (`dc0648e3`, #312) and of `codex-preflight-linux-grants` (#313), on `ubuntu-26.04` with Claude Code 2.1.311 and Codex 0.172.0. Fetched with `gh run download <run>`; each job has one `record.json`.

| Run | Artifact | Chain | Mode | Step 1 | Step 2 | `retries` |
| --- | --- | --- | --- | --- | --- | --- |
| 46474910235 | `kpi-46474910235-1-10x-codex` | 10x | codex | `plan`, openai, `state: failed`, 39034 ms | `plan`, one rung up, `pending` | `failureRetries: 1`, `rollbacks: 1`, `neutralReruns: 0` |
| 46474910235 | `kpi-46474910235-1-openspec-codex` | openspec | codex | `os-apply`, openai, `state: failed`, 49576 ms | `os-apply`, one rung up, `pending` | same |
| 46474916266 | `kpi-46474916266-1-10x-split` | 10x | split | `plan`, openai, `state: failed`, 41050 ms | `plan`, one rung up, `pending` | same |
| 46474916266 | `kpi-46474916266-1-openspec-split` | openspec | split | `os-apply`, openai, `state: failed`, 23718 ms | `os-apply`, one rung up, `pending` | same |

Every record has `acceptance: "fail"`, `failureStage: "acceptance"` and `interactions.permissionDenials: 0`.

## Reasoning

- In `run-codex.mjs` at `380ef603`, `envelope.launched` becomes `true` only when the model `exec` child spawns (line 258, `if (model) envelope.launched = true`). Every preflight refusal ends in "No model launched." and returns before that spawn.
- `SKILL.md` at `380ef603`, line 92: "Only an envelope with `launched: false` permits an `orchestrator-error` result." The router repeats such a step with no failed attempt. A refused preflight therefore shows as a neutral rerun, not as a failure.
- All four records show the opposite: a settled failed attempt on step 1, one rollback, a retry one rung up and no neutral rerun. That is the trace of `launched: true`, so the preflight passed in all four jobs.
- The owner's record made while the diagnostics were readable agrees: `docs/ADR/ADR-025-hosted-live-kpi-runs.md` ("passed `run-codex.mjs`'s permission preflight in all 4 jobs") and issue #314 ("envelope `launched: true` with `preflight`"). Both name the later failure: HTTP 400 `codex_byok_restricted_by_api_credit_promo` at the first `codex exec`, a billing setup of the OpenAI organization.

## Result

- 2.5: proved by the "passes preflight" branch of the row. No refusal remained, so there is no "Codex output:" text to check.
- 3.6: proved. Both dispatches ran after the merge and passed the preflight in both chains.
- Not claimed: a complete codex or split run. Every job failed at the first `codex exec` on the billing block (issue #314).
