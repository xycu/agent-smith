# Tests

Index of `skills/10x-pipeline/test/` and `tools/test/`, by topic. Run everything with `node --test --test-concurrency=2 skills/10x-pipeline/test/*.test.mjs skills/openspec-pipeline/test/*.test.mjs tools/test/*.test.mjs` (shell glob, Node 24 and later). The suite drives the real router through the CLI in scratch projects and checks the rule form of every prompt. A new test file gets its row here, not in `AGENTS.md`.

Two concurrent test files match the per-shard setting in `tools/test-shards.mjs` and limit contention from each file's Node and Git subprocesses. Host load has caused short timeout and lock-termination tests to fail. [Runner scratch verification](../../../context/archive/2026-11-12-ci-scratch-in-runner-temp/verification.md)

A test turns an opt-in policy block on with `policy: { ... }` in `makeProject`; the block each file uses is named in its row.

## Core router

| File | Scope |
| --- | --- |
| `change-id.test.mjs` | Both-chain init boundaries, pre-read refusal, PR-pattern parity and legacy longer-id command compatibility |
| `route.test.mjs` | `init`, `next`, `status` and the main routing paths |
| `init-permissions.test.mjs` | Codex configuration diagnostics and Claude worktree Git advice on init, provider and resume scoping, and stderr/stdout separation |
| `init-usage.test.mjs` | Both-chain transcript and telemetry readiness, replay after policy edits and pre-mode entries, private launcher source probes, bounded model-free Codex version checks, split and legacy provider selection, neutral replay scoping, and the `claudeCapture.require` halting gate (off, unavailable, ready, opt-out and the never-halt cases) |
| `churn.test.mjs` | `risk` command: churn hot paths, plan hits and diff hits |
| `archive.test.mjs` | archive adapter, `verify-archive`, the `--archive` run |
| `step-safety.test.mjs` | shared Git/deletion/publication safety in all step tails, planning variants, overrides, file handoff, isolated runs and both archive paths |
| `rules.test.mjs` | rule form of every prompt and rule file (GIVEN/WHEN/THEN, one RFC 2119 keyword; ADR-004) |
| `rule-levels.test.mjs` | rule levels (ADR-023): the order after the template (chain defaults, suffix, step file, chain file, `rules/top.md`), a suffix override keeps `top.md`, `ruleTail` on a scratch rule tree, the halts on a missing or unreadable rule file, the archive prompts of both chains, the placeholder limits, the `ruleFiles` provenance section and the precedence rules. A test that changes a rule file uses a scratch copy of the plugin tree |
| `compare.test.mjs` | `compare`: totals, coverage, tokens by model and tier, verdict, `--unpinned`, failure classification in JSON and Markdown |
| `lessons.test.mjs` | lesson candidates: sanitizer, report section, prompt wiring |
| `at-or-above.test.mjs` | `atOrAbove` rigor comparison; an unknown level fails closed |
| `override-json.test.mjs` | a project override that does not parse, or is not an object, halts every command with the file name; a missing file is no override |
| `file-guard.test.mjs` | `guardedStat`, `readGuarded` and `planFileTokens` of `state.mjs`, and two symlink cases of their callers (a symlinked score file, a symlinked evidence file); calls the modules directly |
| `provenance.test.mjs` | run provenance: the record in `meta.json`, hash stability, independent hook/agent/rule drift, legacy runs, `compare` warnings. A test that changes a plugin file copies the plugin tree to a scratch directory and spawns the copy's `route.mjs`; it never edits a repository file |
| `helpers-env.test.mjs` | inherited Git prefix stripping, fixture override precedence and hostile child suites with byte-identical victim repositories, all in system temporary directories |
| `helpers-timeout.test.mjs` | the `run` and `git` helpers of `helpers.mjs` report timeouts and signals with the command that failed. Successful subprocess status and parsed JSON are covered by `route.test.mjs` and the explicit-script cases in `helpers-env.test.mjs` |

## Pre-plan steps and loops

| File | Scope |
| --- | --- |
| `preplan.test.mjs` | pre-plan gates and prompt wiring |
| `loops-existing.test.mjs` | the characterized RETHINK/REVISE loop. Keep it stable. ADR-010 renumbered two tier literals, and verdict validation changes the partial-implementation RETHINK fixture to expect a halt |
| `loops.test.mjs` | the new loops and the budget reference paths |
| `score.test.mjs` | complexity score step (ADR-007): policy data, gate, file validation, failure skip, tier shift, report and status. Turn on with `score: { minRigor: "standard" }` |
| `advisor.test.mjs` | opt-in advisor (ADR-009): no advisor text by default, its place in the listed prompts, the `advisor` log flag, malformed `advisor` blocks, the prompt file, the provenance link, and the pin that the indexes describe the advisor flag. Turn on with `advisor: { enabled: true }` |
| `step-guard.test.mjs` | scoped plugin Bash hook, registration, start of every shipped hook the way Claude Code and Codex invoke it, the Codex manifest without hooks, fail-closed input, direct-command denial, command shapes, wrappers, ANSI-C quoting, Git option abbreviations, safe commands, recording clients, side-effect boundaries and paths with spaces |
| `agents.test.mjs` | guarded Claude default and restricted step agents (ADR-009): the `agent` field of the run output, log entry and `status`, malformed `agents` blocks, inherited-tool/restricted definitions, the provenance link, the `SKILL.md` dispatch line. Turn on with `score: { minRigor: "standard" }, agents: { restricted: true }`; a test that edits `agents/score.md` uses a scratch copy of the plugin tree |

## Phase executors

| File | Scope |
| --- | --- |
| `executors.test.mjs` | commit check, fallback, executor routing, retry, the report label |
| `codereplan.test.mjs` | code re-plans, failed re-plan repair and resume, legacy halt recovery, review and budget gates |
| `manualverify.test.mjs` | `manual-verify` and `--chrome` (ADR-012): every row in scope at every level, outside the pool, browser rows and their proof kinds, the reason in the outputs, report marks, tier and retry, evidence kinds, `evidence/unproven.md` reasons, the prompt and the Chrome default. Turn the step on with `manualVerify: { minRigor: "lean" }` |
| `budget-executors.test.mjs` | the budget derived from the longest legal path, `manual-verify` and its retry included, at `lean`, `standard` and `thorough`: longest legal path, failure path, lean without a pool step |
| `budget-pool-score.test.mjs` | the budget with a raised pool allowance and with scorer failures skipped |
| `budget-confirm-shipped.test.mjs` | the confirmation round at the shipped policy (off) and at the shipped `budgetDelta` |
| `budget-confirm-rounds.test.mjs` | each confirmation round adds a `plan-review` and an `impl-review` step, which a `budgetDelta` raised by 2 per round holds |
| `budget-helpers.mjs` | helper: fixtures, plan renderer, `walkFixture` and `walkAware`; registers no tests |
| `phase-helpers.mjs` | helper: plan builders, log fixtures and `gateCheck` for the plan's Progress rows |

## Isolation, commits and recovery

| File | Scope |
| --- | --- |
| `ladder.test.mjs` | the 8-rung ladder and effort floor (ADR-010), the noisy plan-review threshold, critical legacy implementation reviews, the fix retry floor and the inclusive simple-plan row limit |
| `prepare-run.test.mjs` | Both-chain real setup, policy parity, timestamp and resume preservation, pending-copy recovery after failure or interruption, ownership and stale registration checks, concurrent setup exclusion, runtime failures and command restrictions |
| `prepare-run-timeout.test.mjs` | Git deadline failure JSON and subprocess termination with `GIT_TIMEOUT_MS=1000` set for the setup subprocess. The per-call limit defaults to 120000 ms. Also covers setup lock retention through deadline and signal cleanup |
| `prepare-run-helpers.mjs` | Shared setup fixtures, JSON assertions and Git wrapper for both pre-init test files |
| `isolation.test.mjs` | the isolation gate of `init` and `next`. Builds real linked worktrees with hermetic git; turn on with `isolation: { require: true }` |
| `stepcommit.test.mjs` | the start and step commits (ADR-010) |
| `rollback.test.mjs` | failed-step rollback, preserved interrupted index-snapshot ancestry, undo on halt, and committed re-plan repair through rollback (ADR-010) |
| `firstattempt.test.mjs` | the cheaper first implement attempt (ADR-010) |
| `coauthor.test.mjs` | the `coAuthor` trailer (ADR-021): start commit, step commit, rollback snapshot, pre-archive and late-usage commits carry it; `coAuthor: null` gives none; a malformed value halts; parity of `coAuthorProblem`/`coAuthorTrailer` in `state.mjs` with `coAuthorLine` in `open-pr.mjs` |
| `codex-usage.test.mjs` | hand-authored accounting fixtures for strict releases 0.169.0 or later across root and child metadata and rollout headers, evidence version bounds, schema and reconciliation failures, copied-child boundaries, cache subsets, duplicates and safe bounded sources |
| `claude-capture.test.mjs` | fake Claude launcher and passive hook: consent, fresh session and process binding, private loopback destination, minimized bounded logs, settings conflicts, preserved guards and exit/signal cleanup |
| `claude-usage.test.mjs` | current-session transcript discovery, fresh flat/nested/archive lineage, message deduplication, late identity, rejected resumes, and shared read limits; native 2.1.311 telemetry capture: authorized descriptors and launcher-bound checkpoint attribution, process-qualified event prefix, transcript/request membership, cache buckets, late exports, duplicate/conflicting records and safe bounded reads; interactive async-launch settlement of the root run (launch-only status, result before completion, null stop hash, tool-only final request, branch attachments, telemetry-only requests) and its fail-closed boundaries; synthetic fixtures do not qualify live hosts |
| `claude-helpers.mjs` | hand-authored ordinary sessions with Agent metadata and foreground returns, plus native hooks, transcript and OTLP JSON fixtures shared by collector and producer-to-reader integration checks, in two shapes: the default synchronous Agent shape and an `async` option that follows the live 2.1.323 interactive wire shape; registers no tests |
| `claude-runner.test.mjs` | guarded headless CLI discovery, exact run and archive handoffs, foreground leaf collection, cancellation, retained ownership, and unavailable token evidence through intake and reporting |
| `fake-claude.mjs` | model-free stream-json CLI peer exercising the candidate's real hook scripts and bounded permission fixture |
| `codex-runner.test.mjs` | fake Codex CLI execution, exact dispatch and slug compatibility, optional profiles, permission preflight, host-side skill and model discovery before the sandbox probe, version and effort selection, discovery refusals, runner-owned slug evidence through intake, status and report, synchronous sandbox output, the per-run gitdir grant (permissions name from `codex.permissions`, the project config or `CODEX_HOME`, unsafe config files, no-grant cases, identical sandbox and exec argv, legacy entries and archive actions without `permissions`), the preflight refusal detail (grant status or no-grant reason, and a bounded, sanitized tail of Codex's stderr), RESULT/completion/usage boundaries, settled failure intake and retry on both chains, retained ownership for uncertain closure and archive failure, held-descendant collection, recursive metadata, cancellation with SIGKILL escalation, temporary-file cleanup, archive moves and GitHub-token-free child environments (`codexChildEnv`) |
| `codex-helpers.mjs` | external-command fixture shared by Codex runner and process-contention tests, with a configurable model catalog, fragmented JSONL, recorded argv/stdin/cwd, recorded token-like environment of each fake process, a controllable child lifetime and a model-free descendant with readiness, termination, release and collection barriers |
| `codex-rules.test.mjs` | `.codex/rules/project.rules` refuses `git push` and every `gh` form by a table checked with an in-test prefix evaluator and, when Codex is installed, with `codex execpolicy check`; no `gh` or `git push` allow remains |
| `result-persist.test.mjs` | persist-before-unlink, both-chain inline/file crash recovery, cleanup errors, result ownership boundaries, isolated success commits and failure snapshots, pending neutral retry and late-usage preservation |
| `run-state.test.mjs` | atomic log, metadata and report publication, failure and process-termination boundaries, permission preservation, exact owned-temp cleanup, strict log guards and read-only diagnostics, both-chain CLI smoke checks and byte-exact late-usage recovery |
| `run-lock.test.mjs` | the per-run lock of execution, `status --report`, `init`, `next` and `usage`: live-owner refusal, legacy stale-lock recovery, native crash exclusion after group exit and surviving out-of-group child writes, unchanged staged/working edits and late results while blocked, uncertain-child refusal, cancellation retention through held-descendant collection, release on success and halt, read-only commands, both chains, stale-takeover exclusion across processes (guard held by a live or dead pid, native lock untouched, no overlapping holds over 120 stale locks). `TMPDIR` points the lock into a scratch directory |
| `run-lock-worker.mjs` | one process of the multi-process stale-takeover test: spins to a shared time slot, takes a run lock, holds it, prints its hold intervals; `LOCK_MODULE` swaps the module under test; registers no tests |

## Reviews, cost, retries and policy

| File | Scope |
| --- | --- |
| `openfindings.test.mjs` | routing of reviews on open findings (ADR-011): the `### F<n>` and `Decision` parser, policy keys, the `review` field of the log and `status`, the review gates and halt texts, the confirmation round, the `## Review findings` report section. It writes its own Decision-bearing reviews |
| `plan-rows.test.mjs` | the fence-aware Progress and finding readers, archived plans read as by the old reader, and a `plan` or `plan-revise` step that leaves no pending `- [ ] N.M` Automated row fails and is asked for again |
| `cost.test.mjs` | the run cost estimate: the `prices` block and its validation, `estimateCost`, the `Cost (est.)` column and `Cost (estimate)` line of `report.md`, the `cost` object of `status` for both chains, and `compare` cost rows and the `cost-incomplete` warning. Turn on with `prices: { usdPerMillionTokens: { ... } }` |
| `neutral.test.mjs` | the `orchestrator-error` rerun (ADR-015): same prompt and tier on both chains and in an isolated run, with no failed attempt, rigor rise, budget use or rollback; the `limits.maxNeutralRetries` cap; the `neutralRetries` field of `status`; the `## Neutral reruns` report section |
| `prompt-handoff.test.mjs` | opt-in task files: exact dispatch and saved flat/delegated replay across settings drift, cleanup recovery, Codex validation, commit hygiene and synthetic byte measurements |
| `accounting-readers.test.mjs` | normalized coverage and safe aggregates, zero/missing/subtotals, scope verdicts, routing-rate estimates, late refresh/archive exclusion, byte-identical ledgers and both-chain real Codex/Claude producer-to-intake-to-reader fixtures; no live qualification |
| `usage-evidence.test.mjs` | Additive bounded evidence normalization, safe counters and zero, privacy, exact host identities and guarded local input reads |
| `late-usage.test.mjs` | the `usage` command (ADR-019): arguments and refusals that leave the change folder byte-identical, attaching on both chains, an unchanged and a refused second figure, the rewritten report and cost of an ended run, `compare`, survival of an isolated rollback, and the archive state (folder commit of `archive.usageMessage`, restore after a hook failure, `next` resume with `commit: null`) |
| `policy-validate.test.mjs` | the policy check at load (ADR-022): `init`, `next` and `usage` halt with the key name and write nothing on a malformed limit, ladder, step tier, `claudeCapture` block or prompt placeholder; `status` reports `policyProblem`; the shipped `policy.json` and `baseline-policy.json` pass |
| `providers.test.mjs` | per-rung provider and fixed run host: legacy Claude defaults, GPT overlay/profile and `codex.permissions` validation, exact neutral retry, capability refusals, both archive actions, provenance and provider-aware report/comparison aggregates |
| `host-integration.test.mjs` | Shared host instruction and packaging contracts, OpenAI manual template selection and truthful browser evidence kinds |
| `codex-chain.test.mjs` | Both-chain runner/result/router matrix, completion/report/comparison, typed child commits, guarded archive and isolated mixed-provider rollback/neutral retry and distinct staged/working versions after collected child failure |
| `pr-comment-intent.test.mjs` | Router-owned boolean opt-in/reset/resume intent and terminal done/halt/archive propagation on both chains |

## Orchestrator skills and pull-request scripts

| File | Scope |
| --- | --- |
| `skill-loop.test.mjs` | cross-chain Claude Write preflight and result-write recovery, including owned scratch cleanup, startup and intake ordering, and STOP precedence. `SKILL_PATH` and `OPENSPEC_SKILL_PATH` select deliberate-break copies. Checks script-path quoting across both skills and runs documented commands against harmless scripts under paths containing spaces. Also checks required sections, Anti-stall scope, STOP and external runner rules, routing literals, late usage, Bash timeout, publication and archive ordering, and split dispatch/setup contracts. `openspec-skill.test.mjs` checks Anti-stall equality |
| `archive-gate.test.mjs` | the Manual gate in the `archive` branch of both `SKILL.md` files (ADR-014): `AskUserQuestion` in `allowed-tools`, placement, labels, fail-closed text, six `**GIVEN**` lines, no `AskUserQuestion` in the router scripts |
| `nested-subagents.test.mjs` | bounded native children (ADR-018 Amendment 3): depth two, the shared child contract before `RESULT:`, enclosing executor ownership, the sixth anti-stall rule of both skills, the `docs/REFERENCE.md` and ADR-018 checks |
| `no-recursive-delete.test.mjs` | `removeTree` (ADR-016), including nested and root symlinks, and the guard that keeps recursive or forced deletes out of `skills/`, `agents/`, `docs/`, `tools/`, `.github/`, `hooks/`, `README.md` and `AGENTS.md`; checks the rule stays in `rules/top.md` and out of `prompts.suffix`, in `manual-verify.md` and both `SKILL.md` files, and the test of `cleanupAll`. The scan reads every `.md` there, this file's folder included: name the ban in words, never write a banned command form |
| `open-pr.test.mjs` | `open-pr.mjs` (ADR-017) with a local bare remote, a linked worktree, a logging Git shim and a fake GitHub client. Covers partial staging recovery, rename paths, case-insensitive host matching, title control characters and the router's publication boundary |
| `pr-comment.test.mjs` | `pr-comment.mjs`; `GH_LIVE=1` enables the read-only live tests, which a human runs. Also pins that `AGENTS.md` names the script in Hard Rules and Commands |
| `pr-comment-flag.test.mjs` | `init --pr-comment` stores, keeps and clears `prComment` in `meta.json` on both chains; the `done`, `archive` and `halt` outputs and `status` carry `prComment: true` only when it is set |
| `pr-common.test.mjs` | `pr-common.mjs`, the helpers shared by both PR scripts |

## OpenSpec chain (ADR-013)

The OpenSpec tests and `openspec-helpers.mjs` live in `skills/openspec-pipeline/test/`, indexed in its `README.md`.

## Helpers

- `helpers.mjs`: scratch projects, `run.jsonl` fixtures, hermetic git. `cleanEnv()` copies the current environment without inherited `GIT_` keys. `run` and `gitEnv` apply explicit fixture overrides after sanitization. `run` and `git` time out after `SPAWN_TIMEOUT_MS` (120000 ms) and throw when the spawn fails. It stays as it was except `writeOverride(project, policy)`, which `makeProject` always calls and which adds `score: { minRigor: null }`, `isolation: { require: false }`, `claudeCapture: { require: false }` and `manualVerify: { minRigor: null }` unless the test gives its own key (so existing tests keep `plan` as the first step and run in a plain scratch project), and `cleanupAll`, which calls `removeTree` for every scratch folder, goes on past one it cannot remove and then throws one `AggregateError` naming each folder left behind.
- `ahead.mjs`: wraps `writePlan` and `writeReview` and exports `stampAhead`. A file a test writes as a step's output gets an mtime a minute ahead, because the router needs an mtime later than the step's `startedAt` and Linux stamps files from a coarse clock. A test that writes such a file right after `next` uses it.
- `phase-helpers.mjs` and `budget-helpers.mjs`: see their groups above. `openspec-helpers.mjs` is in `skills/openspec-pipeline/test/`.


## tools/test

CI calls `tools/test-shards.mjs <index>/<total>` to discover the same three test globs as the full-suite command. Each shard starts its longest files first, runs two files concurrently and reports coverage. The runner schedules a new file with a five-second estimate, but `test-durations.test.mjs` fails until the file has a measured key. The runner and the Live KPI tools import `isEntryPoint` from the shipped `pr-common.mjs` so their CLI bodies run only on direct invocation.

`tools/test-durations.json` stores elapsed seconds from each file's Node 24 `test:summary` in the post-trim timing pass, with process isolation, coverage and two concurrent files. Refresh a weight when its workload changes. To measure a file from the repository root, replace the example path below. The OpenSpec contract test requires OpenSpec 2.0.0 on `PATH` or selected by `OPENSPEC_BIN`.

```sh
GH_LIVE=0 node --experimental-test-coverage - tools/test/agents-md-size.test.mjs <<'NODE'
import { run } from "node:test";
const files = [process.argv[2]];
let seconds;
for await (const { type, data } of run({ files, concurrency: 2, coverage: true })) {
  if (type !== "test:summary") continue;
  if (!data.success) throw new Error(`Tests failed in ${files[0]}`);
  if (data.file) seconds = Math.max(0.1, Math.round(data.duration_ms / 100) / 10);
}
if (!Number.isFinite(seconds)) throw new Error("Missing file timing");
console.log(seconds);
NODE
```

Add the quoted repository-relative path as a key in `tools/test-durations.json` and set its value to the printed number. Keep the keys sorted. When deleting or renaming a file, remove the old key and measure any new path.

| File | Scope |
| --- | --- |
| `agents-md-no-imports.test.mjs` | `AGENTS.md`, and `CLAUDE.md` when present, has no `@path` import outside a code span |
| `agents-md-size.test.mjs` | `AGENTS.md` stays at or under 12288 bytes; new detail goes into the index files |
| `ci-runner.test.mjs` | `runs-on` lines of `ci.yml` and `pr-title.yml` (self-hosted with the fork fallback; ADR-020), the uid guard as the first step of the `test` job and of `pr-title.yml`, that each job of `ci.yml` and the job of `pr-title.yml` has `timeout-minutes: 15`, that the suite step sets `TMPDIR` to `${{ runner.temp }}`, six duration-balanced test shards with two concurrent files each and fail-fast disabled, and that `release.yml` stays hosted |
| `test-durations.test.mjs` | Checks every discovered file has a positive, finite weight and reports the exact keys to add, remove or remeasure |
| `test-shards.test.mjs` | Duration balancing, deterministic assignments including a new file without a timing, invalid shard arguments, runner order, coverage reporting and failure exit status |
| `commit-lint.test.mjs` | `tools/commit-lint.mjs`: accepted and rejected subjects (no `Merge ` exemption), range mode with a real merge commit, title mode, CLI exit codes |
| `pr-title-workflow.test.mjs` | `.github/workflows/pr-title.yml` as text: the four `types`, no `pull_request_target`, concurrency group by PR number, title passed through `env:`, name not `CI`; `ci.yml` has no `edited` (ADR-008, Amendment 2) |
| `release-gate.test.mjs` | a release needs a green CI run of `main`; the CI concurrency rule (ADR-008, Amendment 1) |
| `version-check.test.mjs` | `tools/version-check.mjs`: four version fields equal and valid SemVer, no `version` in a marketplace plugin entry, exact description equality and invalid/missing description diagnostics |
| `workflow-pins.test.mjs` | `tools/workflow-pins.mjs` and its run on this repository: every remote action is pinned to a 40-hex SHA with a version comment, so a tag reference fails the suite. To bump an action, replace the SHA and the version comment together |
| `live-kpi-fixture.test.mjs` | Chain-specific slug fixtures, baseline and independent acceptance, real worktree setup and filesystem-only terminal publication |
| `live-kpi.test.mjs` | KPI extraction and validation, evidence coverage, retry and interaction counts, bounded public output, denied-tool and ask-header summary notes, per-step and per-run details with rounded USD |
| `live-kpi-workflow.test.mjs` | Schedules, dispatch filters, dry run, matrix and job permissions, fake host launch with `--debug`, credential scope, fixture acceptance, failure artifacts, the job summary row and the encrypted diagnostics bundle of a fake run |
| `live-kpi-diagnostics.test.mjs` | Diagnostics key checks, regular-file collection, secret redaction, encryption bound to the run identity, wrong-key and tamper rejection, and decryption paths that cannot leave the output folder |
| `live-kpi-history.test.mjs` | Independent Git history, exact artifact bytes, dispatch-filtered expectations, collisions, missing or rejected artifacts, a lone artifact extracted without its folder, the run summary table and concurrent append retry |
