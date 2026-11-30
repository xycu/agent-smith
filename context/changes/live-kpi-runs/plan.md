# Scheduled Live KPI Runs Implementation Plan

## Overview

Run both agent-smith pipelines on the same tiny Node project with equivalent seeded changes. Record a comparable KPI for each chain and provider mode, including when a run halts or stops before the router starts.

## Current State Analysis

S-12 proved a Claude-hosted print session at standard rigor on a developer machine. Hosted authentication, worktree writes and per-step token capture remain unverified. Existing tests manufacture scratch repositories, but there is no reusable template, scheduled workflow or public KPI history. The four 10x skills are maintained in an owner-approved private repository. [Research](research.md)

## Desired End State

A GitHub-hosted workflow runs two Claude-only configurations on the weekly schedule and all six chain × provider-mode configurations on the monthly schedule. Dispatch accepts either set. Each configuration runs the normal pipeline entry point at lean rigor against its own isolated scratch repo and uploads one versioned KPI JSON. A separate workflow job fast-forwards `kpi-history` with the same records, including failed attempts where evidence is available.

### Key discoveries

- `host` and `providerMode` are independent. On a Claude host, the codex mode routes every step to OpenAI, and split mode routes 10x plan and implement and OpenSpec apply to OpenAI while reviews stay on Claude. The seeded OpenSpec proposal is normally skipped. [Provider assignment](../../../skills/10x-pipeline/scripts/state.mjs:99) [Pipeline dispatch](../../../skills/10x-pipeline/SKILL.md)
- The router already owns step and terminal evidence. `status --report` has normalized accounting, but its reported step durations are separate from elapsed wall time. Claude exposes result-event cost, duration, turns and permission denials for the outer session. [Router status](../../../skills/10x-pipeline/scripts/route.mjs:762) [Claude headless output](https://code.claude.com/docs/en/headless)
- Isolation requires an up-to-date source clone and an advertised remote HEAD. With a filesystem origin and commits ahead of the base, terminal publication pushes locally and skips the GitHub PR. [Setup](../../../skills/10x-pipeline/scripts/prepare-run.mjs:64) [Publication](../../../skills/10x-pipeline/scripts/open-pr.mjs:474)

## Scope

This change covers the fixture, hosted execution, KPI extraction and an append-only history writer. Codex-host entry-point acceptance, router telemetry changes, real run PRs, archive and comparative token-savings claims remain outside the fixture experiment.

## Implementation Approach

1. Seed and exercise the two chain-specific fixtures through a local bare origin.
2. Translate settled router evidence, outer-session result events and launcher timing into a public KPI schema.
3. Connect the scheduler and headless launcher to the artifact handoff and fast-forward history writer.

## Critical Implementation Details

The model jobs get a read-only repository token with checkout credentials unpersisted. The history job is the sole job with `contents: write`. It receives schema-validated KPI JSON files through Actions artifacts and runs trusted tooling from the workflow revision. Keep toolkit contents, raw streams, router state and reports inside the measurement runner because they can include private text, absolute paths or credentials.

The persistent KPI key is `runs/<run-id>/<run-attempt>/<chain>-<provider-mode>.json`. A publisher retry with identical bytes is a no-op. A GitHub rerun has a new run attempt and appends fresh records. Record both the requested mode and actual host, since `codex` describes the step provider and still incurs Claude orchestration cost.

## Phase 1: Fixture and local isolation

### Overview

Make one small baseline and overlay one chain's seeded inputs onto it per run. Prove the production setup and local push path with ordinary Git and a fake GitHub client.

### Changes Required

#### 1. Baseline and overlays

**Files** `fixtures/live-kpi/{base,10x,openspec}/`, `fixtures/live-kpi/acceptance.mjs`.

**Intent** Exercise implementation and verification against equivalent behavior on both chains.

**Contract** The base has one `slugify.mjs` ESM module, `node:test` baseline cases, a short README and fixture AGENTS.md. The only gate is `node --test`. The baseline passes its own tests and preserves repeated literal dashes, so `slugify("a---b")` returns `"a---b"` before the change. Both overlays seed `collapse-dashes` with the same acceptance example, `slugify("a---b") === "a-b"`, and the requirement to keep the baseline cases green. The 10x overlay contains `context/changes/collapse-dashes/change.md` and enough local project guidance for the four toolkit skills. It leaves plan creation in the pipeline and specifies automated criteria only. The OpenSpec overlay contains a committed `openspec/config.yaml`, a current capability spec, and a seeded proposal, delta spec and unchecked tasks under `openspec/changes/collapse-dashes/`. The baseline tests still pass before the seeded acceptance is implemented. The acceptance example lives once in `fixtures/live-kpi/acceptance.mjs`, outside both overlays and never copied into a scratch repo. It takes a project directory, imports its `slugify.mjs` and exits non-zero unless `slugify("a---b") === "a-b"`. The fixture tests and the Phase 3 post-run check both call it.

#### 2. Scratch repo provisioning

**Files** `tools/live-kpi-fixture.mjs`, `tools/test/live-kpi-fixture.test.mjs`.

**Intent** Keep the normal isolation, guard and terminal flow active without involving GitHub.

**Contract** Given a validated chain and a fresh temp directory under `RUNNER_TEMP` in CI, copy base plus that overlay into one source repo, make the initial commit on `main` and seed a sibling bare filesystem `origin` with `HEAD` set to `refs/heads/main`. Ensure the clone sees `origin/main` and `origin/HEAD`. Use a fixture-only Git identity and explicit absolute paths. Keep the repo and runner inputs distinct, and validate the canonical linked worktree before collecting any router state. Workflow setup completes public, chain-specific project assets before the baseline Git commit so a fresh linked worktree can discover them. For that, the tool exposes two stages: one copies base plus overlay into the source directory, and a second makes the initial commit and seeds the bare origin. The workflow runs the OpenSpec generation between them, and the fixture tests run both stages back to back. Tests own their scratch cleanup through `removeTree` from outside the cleaned directory. Implementation of the acceptance change stays with the live run.

### Success Criteria

#### Automated Verification:

- Fixture tests prove both baselines pass `node --test`, the seeded acceptance fails before implementation, and each scratch repo contains exactly one chain's inputs.
- Fixture tests exercise real `prepare-run.mjs` for both chains and prove terminal publication pushes only to the bare origin and skips GitHub PR creation with a fail-on-call fake `gh`.

## Phase 2: KPI extraction

### Overview

Turn router evidence and the outer host result into a record suitable for long-term publication.

### Changes Required

#### 1. Extract and validate one public record

**Files** `tools/live-kpi.mjs`, `tools/test/live-kpi.test.mjs`.

**Intent** Preserve measured values and their scope when a run is partial, interrupted or missing usage.

**Contract** Read `run.jsonl`, `meta.json`, the chain-aware router `status --report` JSON and the Claude `stream-json` result, plus the launcher's configuration, elapsed time, exit and failure stage. Collect status from the settled, validated run worktree when router state exists. Read repository evidence as bounded regular files without following symlinks. Accept valid evidence preceding a truncated final stream line, and identify absent, malformed and mismatched sources with bounded status codes. Match status to chain/change/run configuration and join executed entries by step number. Treat skipped entries as separate counts. Emit exactly one closed-schema JSON record with `schemaVersion: 1` per configuration and attempt.

| Evidence | Public KPI contract |
| --- | --- |
| Launcher and revisions | Chain, requested mode, actual host, lean as requested rigor, source commit, GitHub run and attempt, CLI versions and a SHA-256 fingerprint of the validated toolkit revision when applicable, so the private revision itself stays out of public records. Measure host subprocess wall time with a monotonic clock and keep the result-event duration separately. Leave host elapsed time null if launch never began. |
| Router log and status | Per step, record name, number, provider, model, effort, effective rigor, state, wall time from valid start/finish timestamps, normalized tokens and evidence class, and USD routing estimate when configured. Preserve the status coverage counts and measured-step numerator/denominator. A status total with zero figures maps to null. Leave partial figures visible as partial. A legitimate measured zero remains zero. |
| Costs | Keep Claude result-event `total_cost_usd` as Claude-session reported cost. Keep blended router estimates in their own scoped fields, with per-step coverage and null where unpriced. A Claude session may include native children and excludes separately billed Codex step processes. Leave an all-provider actual cost unknown for Codex and split. Never add overlapping figures or replace unknowns with zero. |
| Retries and escalation | Count recorded neutral reruns, failure retries and explicit execution retry dispatches separately. Use the router's recorded failed-attempt rationale for the failure-retry and requested failure-bump indicators. Preserve recorded rollback and skipped counts and avoid counting sequential phases as retries. |
| Halts and outcome | Use `meta.outcome.action` for router completion or halt. Emit a bounded public halt reason from known router patterns and `signals.needsHuman`, with an unclassified fallback. Track the launcher exit, setup failure, timeout or missing terminal evidence independently so a result event or a zero process exit cannot imply router success. An independent fixture test failure after router completion is visible as a failed acceptance check. |
| Interactivity | Count distinct structured `AskUserQuestion` tool calls visible in the Claude stream. Prefer the final Claude `permission_denials` array and fall back to distinct structured denial events when the result is absent. Record scope and completeness, including partial visibility into provider children. Preserve `null` for unavailable evidence. Keep terminal owner-halt separately from observed asks and denials. |

Use explicit allowlists for field names and all string-valued evidence. IDs and versions have strict formats. Router values such as step/model/effort come from allowed names at the trusted workflow revision. Status notes, raw reason text, tool payloads, paths, prompts, private toolkit files and transcripts stay out of JSON, artifact paths and console output. Add a shared validation entry point for the publisher to reject extra keys, invalid records, unsafe paths and mismatched configuration identities.

### Success Criteria

#### Automated Verification:

- KPI tests verify wall time, scoped costs, coverage and retry, escalation, halt and interaction metrics from representative Claude, Codex and split evidence.
- KPI tests verify a sanitized record for failure, missing or truncated evidence and distinguish measured zero, partial coverage and unknown values.

## Phase 3: Hosted workflow and history

### Overview

Run the matrix on GitHub-hosted runners and publish the same validated records to artifacts and durable Git history.

### Changes Required

#### 1. Scheduler and headless execution

**Files** `.github/workflows/live-kpi.yml`, `tools/live-kpi-run.mjs`, `tools/test/live-kpi-workflow.test.mjs`, `README.md`.

**Intent** Exercise the actual skill loop with current routing, authentication, worktree guards and token collection.

**Contract** Define only `schedule` and `workflow_dispatch`. Gate every model job on the repository variable `KPI_RUNS_ENABLED == 'true'`, so a merged workflow starts no paid run until the owner has verified the spend stops. With it unset, a scheduled or dispatched run ends before any model job, and the history job is skipped. The workflow checks in 3.1 prove the gate. Select weekly for Monday 04:17 UTC and monthly for day 1 at 05:43 UTC by the triggering cron string. Dispatch takes a required choice of weekly or monthly, default weekly. Permit execution only from the repository default branch. Use `ubuntu-latest`, pin remote actions by SHA with version comments, disable matrix fail-fast, and keep each matrix job isolated. Weekly emits `10x-claude` and `openspec-claude`. Monthly includes those and the `codex` and `split` mode for each chain.

Use Node 24, a pinned Claude Code version at least 2.1.311 and a pinned Codex CLI at least 0.169.0 when routed. Record the actual versions. Keep disposable CLI config and skill directories separate from the scratch repo, with normal transcript recording enabled. For OpenSpec use CLI 2.0.0 and the documented custom `propose,apply,verify` profile. Generate and commit shared project skills and relative Claude links in the OpenSpec scratch baseline only. For 10x, use sibling checkout paths for the public plugin and owner-provided private repo. Read its identity and full commit SHA from `KPI_10X_TOOLKIT_REPOSITORY` and `KPI_10X_TOOLKIT_REF`, and use the repository-scoped read-only secret `KPI_10X_TOOLKIT_TOKEN` with checkout credentials unpersisted. Install only the four required skill directories with their support files from `skills/` into the disposable user's `.claude/skills` and `.agents/skills` as needed. Validate the layout before launching and keep the installed copy outside scratch Git and the public checkout. 10x toolkit credentials are available to its checkout step alone.

Launch the chain's slash command through `claude -p --plugin-dir` pointing at the checked-out plugin. Use the fixed fixture goal, `--rigor lean`, explicit `--provider-mode`, `--archive false`, `--pr-comment false`, and `--chrome false` for 10x. Use `--permission-mode auto`, spawn depth two, `--output-format stream-json --verbose`, and set `ANTHROPIC_API_KEY` only for launch. For Codex-routed modes, map `OPENAI_API_KEY` from secrets to the CLI's `CODEX_API_KEY` for launch. Configure exact canonical fixture and expected linked worktree trust in a disposable `CODEX_HOME`, with noninteractive approvals, a named workspace permission profile and the existing direct publication rules. Use the existing runner's fresh-child toolkit and Git capability probes. Preserve Claude hooks, normal capture preflight and run-lock settlement. Capture stream and stderr privately and report only safe summaries.

Use the shipped lean starting budget and a 150-minute host deadline with a 180-minute job timeout, leaving time for settlement, KPI extraction and upload. The launcher confirms termination before invoking the router or reading settled state. On unconfirmed settlement, skip router calls and report the missing evidence. Honor an owner-verified USD 100 enforcement limit for each dedicated provider credential or its isolated billing scope before enabling paid runs. A provider alert is informational, and the Claude result total is retrospective. Document the owner setup and the baseline and final fixture checks in the README.

After a settled launch, check the resulting fixture with `node --test` and the independent seeded acceptance example. Run these checks without provider or toolkit credentials. Use a single record path per matrix job, and upload only that JSON with an artifact name containing run ID, attempt and configuration. Run extraction and artifact upload after supported setup, runner and acceptance failures. Report an unsuccessful run after attempting artifact upload so failed configurations remain visible to Actions and to the history job. Cancellation or runner loss can prevent an artifact, and the publisher must surface that gap. Document GitHub's re-run-all option for reproducing a complete matrix in a new attempt.

#### 2. History append

**Files** `tools/live-kpi-history.mjs`, `tools/test/live-kpi-history.test.mjs`, `.github/workflows/live-kpi.yml`.

**Intent** Make retained KPI data durable through repeated, concurrent and partially failed workflow runs.

**Contract** A single publisher per workflow attempt downloads only per-configuration KPI artifacts, including available artifacts after matrix failures. Use the expected selected set and event-provided run ID and attempt to validate each path and payload. Publish valid records and visibly fail on missing or rejected configurations. The publisher job has no model keys or private toolkit token and never executes artifact contents. Seed `kpi-history` as an independent data branch if absent. Otherwise append to the fetched tip in a dedicated checkout. Use a normal `chore(kpi): …` commit and explicit non-force push to that ref only. On a concurrent update, fetch the new tip and retry the same append with a bounded retry count. Keep existing bytes, skip identical entries and report a conflict on same-key different bytes. Leave prior history and source branches intact. Upload precedes publication, so a push problem leaves the artifact available.

#### 3. Decision record and test indexes

**Files** `docs/ADR/ADR-025-hosted-live-kpi-runs.md`, `docs/ADR/README.md`, `skills/10x-pipeline/test/README.md`.

**Intent** Record the hosted-secrets decision and index the new tests where AGENTS.md requires.

**Contract** The ADR records that model-key jobs run only on GitHub-hosted runners (ADR-020 D4 keeps secrets off the self-hosted runners), the job and token split, the enable gate and the append-only `kpi-history` branch. `docs/ADR/README.md` gets its row, and the `tools/test` section of the test index gets one row for each of the four new test files.

### Success Criteria

#### Automated Verification:

- Local workflow checks prove the allowed events, both exact matrices, hosted runner and token separation, action pins, and KPI upload and publication wiring for a failed measurement job.
- A fake host launch proves correct flags and credential scope, writes exactly one KPI for success and failure, and resolves status from the isolated worktree.
- Bare-remote history tests prove initial creation, append, idempotency, collision rejection, and recovery from a concurrent non-fast-forward rejection without rewriting existing records.

#### Manual Verification:

- The owner provisions the pinned private toolkit and both provider credentials with verified spend stops, then dispatches weekly and monthly from the default branch on GitHub-hosted runners.
- Both dispatches exercise all selected configurations unattended with passing fixture acceptance, expected routing, visible usage coverage and no credential or private content in public outputs.
- Published KPI artifacts match the append-only `kpi-history` records byte for byte, and the first weekly and monthly scheduled executions choose their corresponding matrices.

## Testing Strategy

### Unit tests

Focus on the KPI reader and validator with static JSON and JSONL samples, including a failure before router initialization, a halt requiring the owner, incomplete streams and private marker text. Test matrix selection for each cron string and dispatch choice.

### Integration tests

Run only the new covering tool tests, workflow pin checks and recursive-delete guard. Exercise real fixture and history Git operations against local bare remotes, with fake Claude/Codex and fail-on-call `gh` where needed. Confirm publisher retry against an injected competing append, and match artifact bytes to the locally published files. Keep all automated checks runnable before publication.

### Manual testing steps

1. Verify dedicated billing scopes and configure the private checkout pin and secrets. Set `KPI_RUNS_ENABLED` to `true`. From the default branch, dispatch weekly first to prove Claude authentication, auto mode, native writes, isolation and transcript capture.
2. Dispatch monthly to verify Codex API authentication and trust from the run worktree, fresh-child skill discovery for both toolkits, and actual provider routing for all six configurations. Check coverage, scoped cost and any halt categories against the reported run. Investigate missing evidence without publishing raw logs.
3. Confirm the artifact and branch histories agree, and verify the first scheduled executions use their intended sets. These checks depend on hosted or published state. They remain pending during local implementation.

## Performance Considerations

Normal lean paths are four 10x steps and two OpenSpec steps. Measure the actual paths, including guarded retries. The owner target is below 100k tokens per measured step, ideally below 50k. KPI records expose measured coverage and outliers so partial data cannot establish that the target was met. The hosted timeout allows for the 1h58m developer-machine precedent, while provider enforcement and the router budget govern spend.

## Migration Notes

The history branch is additive and consumers can key on schema version and run attempt from its first record. Router files remain owned by agent-smith and need no backfill. Roll back by unsetting `KPI_RUNS_ENABLED` or by reverting or disabling the workflow on the default branch, keeping existing history and artifacts available. A later enabling revision can continue appending to the current tip using the same keys.

## Assumptions and Acceptance Risks

- Use a Claude host for all six configurations because the documented router separates provider mode and host. This meets the chain × provider-mode matrix and leaves Codex-host launch acceptance separate. Claude's use as the orchestrator also means monthly Codex-only configurations require both keys.
- Use a read-only fine-grained token for the owner-supplied private repo pin. The plan names the workflow inputs because the private repository slug and revision are absent from public research. The deployment contract expects the four skill packages under `skills/` with their required support files.
- Stagger scheduled runs away from the top of the hour, following GitHub's guidance for busy scheduler windows. Use the default lean router budget and elapsed timeout as soft operational bounds. Provider spend enforcement remains an owner-side prerequisite and live token coverage remains a measurement.
- Publish bounded halt categories and scoped observed interactions. Router halt histories, per-bucket step tokens and all-provider actual cost remain unavailable in the current evidence. Partial evidence and unclassified reasons stay visible in the record.

## References

- [Research and open experiments](research.md) · [Owner scope and billing limits](change.md)
- [OpenSpec setup](../../../README.md#-openspec) · [Provider dispatch and guards](../../../docs/REFERENCE.md#codex-and-provider-dispatch) · [Hosted secrets boundary](../../../docs/ADR/ADR-020-ci-on-self-hosted-truenas-runners.md)
- [Claude CLI options](https://code.claude.com/docs/en/cli-reference) · [Claude user skills](https://code.claude.com/docs/en/skills) · [Claude permission modes](https://code.claude.com/docs/en/permission-modes)
- [Codex headless auth](https://developers.openai.com/codex/noninteractive) · [Codex trust configuration](https://developers.openai.com/codex/config-reference) · [Codex skill discovery](https://developers.openai.com/codex/skills) · [OpenAI spend limits and alerts](https://help.openai.com/en/articles/6614457-why-am-i-getting-an-error-message-stating-that-ive-reached-my-usage-limit)
- [GitHub schedule behavior](https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#schedule) · [Private repository checkout](https://github.com/actions/checkout#checkout-multiple-repos-private)

## Progress

### Phase 1: Fixture and local isolation

#### Automated

- [x] 1.1 Fixture tests prove both baselines pass `node --test`, the seeded acceptance fails before implementation, and each scratch repo contains exactly one chain's inputs. — 000afdcd
- [x] 1.2 Fixture tests exercise real `prepare-run.mjs` for both chains and prove terminal publication pushes only to the bare origin and skips GitHub PR creation with a fail-on-call fake `gh`. — 000afdcd

### Phase 2: KPI extraction

#### Automated

- [x] 2.1 KPI tests verify wall time, scoped costs, coverage and retry, escalation, halt and interaction metrics from representative Claude, Codex and split evidence. — 1412541d
- [x] 2.2 KPI tests verify a sanitized record for failure, missing or truncated evidence and distinguish measured zero, partial coverage and unknown values. — 1412541d

### Phase 3: Hosted workflow and history

#### Automated

- [x] 3.1 Local workflow checks prove the allowed events, both exact matrices, hosted runner and token separation, action pins, and KPI upload and publication wiring for a failed measurement job. — 99dc4f64
- [x] 3.2 A fake host launch proves correct flags and credential scope, writes exactly one KPI for success and failure, and resolves status from the isolated worktree. — 99dc4f64
- [x] 3.3 Bare-remote history tests prove initial creation, append, idempotency, collision rejection, and recovery from a concurrent non-fast-forward rejection without rewriting existing records. — 99dc4f64

#### Manual

- [ ] 3.4 The owner provisions the pinned private toolkit and both provider credentials with verified spend stops, then dispatches weekly and monthly from the default branch on GitHub-hosted runners. — Partial: provisioned and dispatched from `main` on GitHub-hosted runners (claude runs 46383332065, 46432868791, 46433878665). The OpenAI key's organization blocks Codex (`codex_byok_restricted_by_api_credit_promo`), so `codex` and `split` are parked behind `KPI_CODEX_ENABLED` (#314, #315).
- [ ] 3.5 Both dispatches exercise all selected configurations unattended with passing fixture acceptance, expected routing, visible usage coverage and no credential or private content in public outputs. — Partial: the `claude` mode passed unattended (router `done`, acceptance `pass`) in the three runs above. `codex` and `split` (runs 46474910235, 46474916266) passed the permission preflight, then failed at the first `codex exec` on the billing block. Owner archived with these parked (#314).
- [ ] 3.6 Published KPI artifacts match the append-only `kpi-history` records byte for byte, and the first weekly and monthly scheduled executions choose their corresponding matrices. — Not proven live: history byte matching is enforced in `live-kpi-history.mjs` and its tests, and cron matrix selection by `selectCadence` tests. The owner chose not to wait for the first scheduled runs.
