# Shared tests and helpers

These files cover the shared scripts and provide scratch fixtures for both pipeline suites. Run one file from the repository root with `node --test shared/test/<name>.test.mjs`. See the [10x and tooling tests](../../skills/10x-pipeline/test/README.md) and [OpenSpec tests](../../skills/openspec-pipeline/test/README.md) for chain-specific coverage.

| File | Scope |
| --- | --- |
| `ahead.mjs` | Stamps test artifacts ahead of the step start on coarse filesystem clocks |
| `at-or-above.test.mjs` | `atOrAbove` rigor comparison; an unknown level fails closed |
| `churn.test.mjs` | `risk` windows, thresholds, exclusions, unavailable sources and read-only behavior |
| `claude-capture.test.mjs` | fake Claude launcher and passive hook: consent, fresh session and process binding, private loopback destination, minimized bounded logs, settings conflicts, preserved guards and exit/signal cleanup |
| `coauthor.test.mjs` | the `coAuthor` trailer (ADR-021): start commit, step commit, rollback snapshot, pre-archive and late-usage commits carry it; `coAuthor: null` gives none; a malformed value halts; parity of `coAuthorProblem`/`coAuthorTrailer` in `state.mjs` with `coAuthorLine` in `open-pr.mjs` |
| `codex-helpers.mjs` | external-command fixture shared by Codex runner and process-contention tests, with a configurable model catalog, fragmented JSONL, recorded argv/stdin/cwd, recorded token-like environment of each fake process, a controllable child lifetime and a model-free descendant with readiness, termination, release and collection barriers |
| `codex-usage.test.mjs` | hand-authored accounting fixtures for strict releases 0.169.0 or later across root and child metadata and rollout headers, evidence version bounds, schema and reconciliation failures, copied-child boundaries, cache subsets, duplicates and safe bounded sources |
| `compare.test.mjs` | `compare`: totals, coverage, tokens by model and tier, verdict, `--unpinned`, failure classification in JSON and Markdown |
| `file-guard.test.mjs` | Guarded regular-file reads and symlink rejection |
| `helpers-timeout.test.mjs` | the `run` and `git` helpers of `helpers.mjs` report timeouts and signals with the command that failed. Successful subprocess status and parsed JSON are covered by `route.test.mjs` and the explicit-script cases in `helpers-env.test.mjs` |
| `helpers.mjs` | Scratch projects, chain-specific CLI calls, repositories, linked worktrees, override and run file fixtures, cleanup |
| `isolation.test.mjs` | the isolation gate of `init` and `next`. Builds real linked worktrees with hermetic git; turn on with `isolation: { require: true }` |
| `override-json.test.mjs` | a project override that does not parse, or is not an object, halts every command with the file name; a missing file is no override |
| `policy-layers.test.mjs` | Each installed chain with only shared defaults, including missing and unreadable policy files |
| `pr-common.test.mjs` | `pr-common.mjs`, the helpers shared by both PR scripts |
| `rollback.test.mjs` | failed-step rollback, interrupted index snapshots, undo on halt and timestamp recovery (ADR-010) |
| `plugin-identity.test.mjs` | manifest names, derived agents and commands, and fail-closed hooks on a missing or invalid manifest |
| `step-guard.test.mjs` | scoped plugin Bash hook, registration, start of every shipped hook the way Claude Code and Codex invoke it, the Codex manifest without hooks, fail-closed input, direct-command denial, command shapes, wrappers, ANSI-C quoting, Git option abbreviations, safe commands, recording clients, side-effect boundaries and paths with spaces |
| `stepcommit.test.mjs` | the start and step commits (ADR-010) |
| `usage-evidence.test.mjs` | Additive bounded evidence normalization, safe counters and zero, privacy, exact host identities and guarded local input reads |
| `accounting-readers-cases.mjs` | Common fixtures for accounting-readers.test.mjs across test folders |
| `accounting-readers.test.mjs` | normalized coverage and safe aggregates, zero/missing/subtotals, scope verdicts, routing-rate estimates, late refresh/archive exclusion, byte-identical ledgers and both-chain real Codex/Claude producer-to-intake-to-reader fixtures; no live qualification |
| `archive-gate.test.mjs` | the Manual gate in the `archive` branch of both `SKILL.md` files (ADR-014): `AskUserQuestion` in `allowed-tools`, placement, labels, fail-closed text, six `**GIVEN**` lines, no `AskUserQuestion` in the router scripts |
| `chains.mjs` | Discovers installed chain fixtures and fails on a request for a missing fixture |
| `change-id.test.mjs` | Both-chain init boundaries, pre-read refusal, PR-pattern parity and legacy longer-id command compatibility |
| `claude-helpers.mjs` | hand-authored ordinary sessions with Agent metadata and foreground returns, plus native hooks, transcript and OTLP JSON fixtures shared by collector and producer-to-reader integration checks, in two shapes: the default synchronous Agent shape and an `async` option that follows the live 2.1.323 interactive wire shape; registers no tests |
| `claude-runner-cases.mjs` | Common fixtures for claude-runner.test.mjs across test folders |
| `claude-runner.test.mjs` | guarded headless CLI discovery, exact run and archive handoffs, foreground leaf collection, cancellation, retained ownership, and unavailable token evidence through intake and reporting |
| `claude-usage.test.mjs` | current-session transcript discovery, fresh flat/nested/archive lineage, message deduplication, late identity, rejected resumes, and shared read limits; native 2.1.311 telemetry capture: authorized descriptors and launcher-bound checkpoint attribution, process-qualified event prefix, transcript/request membership, cache buckets, late exports, duplicate/conflicting records and safe bounded reads; interactive async-launch settlement of the root run (launch-only status, result before completion, null stop hash, tool-only final request, branch attachments, telemetry-only requests) and its fail-closed boundaries; synthetic fixtures do not qualify live hosts |
| `codex-chain.test.mjs` | Both-chain runner/result/router matrix, completion/report/comparison, typed child commits, guarded archive and isolated mixed-provider rollback/neutral retry and distinct staged/working versions after collected child failure |
| `codex-runner-cases.mjs` | Common fixtures for codex-runner.test.mjs across test folders |
| `codex-runner.test.mjs` | fake Codex CLI execution, exact dispatch and slug compatibility, optional profiles, permission preflight, host-side skill and model discovery before the sandbox probe, version and effort selection, discovery refusals, runner-owned slug evidence through intake, status and report, synchronous sandbox output, the per-run gitdir grant (permissions name from `codex.permissions`, the project config or `CODEX_HOME`, unsafe config files, no-grant cases, identical sandbox and exec argv, legacy entries and archive actions without `permissions`), the preflight refusal detail (grant status or no-grant reason, and a bounded, sanitized tail of Codex's stderr), RESULT/completion/usage boundaries, settled failure intake and retry on both chains, retained ownership for uncertain closure and archive failure, held-descendant collection, recursive metadata, cancellation with SIGKILL escalation, temporary-file cleanup, archive moves and GitHub-token-free child environments (`codexChildEnv`) |
| `fake-claude.mjs` | model-free stream-json CLI peer exercising the candidate's real hook scripts and bounded permission fixture |
| `helpers-env.test.mjs` | inherited Git prefix stripping and fixture override precedence. The hostile child suites are in `tools/test/child-suites-env.test.mjs` |
| `host-integration.test.mjs` | Shared host instruction and packaging contracts, OpenAI manual template selection and truthful browser evidence kinds |
| `init-permissions-cases.mjs` | Common fixtures for init-permissions.test.mjs across test folders |
| `init-permissions.test.mjs` | Codex configuration diagnostics and Claude worktree Git advice on init, provider and resume scoping, and stderr/stdout separation |
| `init-usage-cases.mjs` | Common fixtures for init-usage.test.mjs across test folders |
| `init-usage.test.mjs` | Both-chain transcript and telemetry readiness, replay after policy edits and pre-mode entries, private launcher source probes, bounded model-free Codex version checks, split and legacy provider selection, neutral replay scoping, and the `claudeCapture.require` halting gate (off, unavailable, ready, opt-out and the never-halt cases) |
| `late-usage-cases.mjs` | Common fixtures for late-usage.test.mjs across test folders |
| `late-usage.test.mjs` | the `usage` command (ADR-019): arguments and refusals that leave the change folder byte-identical, attaching on both chains, an unchanged and a refused second figure, the rewritten report and cost of an ended run, `compare`, survival of an isolated rollback, and the archive state (folder commit of `archive.usageMessage`, restore after a hook failure, `next` resume with `commit: null`) |
| `nested-subagents.test.mjs` | Installed skills’ sixth anti-stall rule and limits on child token evidence |
| `neutral.test.mjs` | the `orchestrator-error` rerun (ADR-015): same prompt and tier on both chains and in an isolated run, with no failed attempt, rigor rise, budget use or rollback; the `limits.maxNeutralRetries` cap; the `neutralRetries` field of `status`; the `## Neutral reruns` report section |
| `open-pr-cases.mjs` | Common fixtures for open-pr.test.mjs across test folders |
| `open-pr.test.mjs` | `open-pr.mjs` (ADR-017) with a local bare remote, a linked worktree, a logging Git shim and a fake GitHub client. Covers partial staging recovery, rename paths, case-insensitive host matching, title control characters and the router's publication boundary |
| `pr-comment-cases.mjs` | Common fixtures for pr-comment.test.mjs across test folders |
| `pr-comment-intent.test.mjs` | Router-owned boolean opt-in/reset/resume intent and terminal done/halt/archive propagation on both chains |
| `pr-comment.test.mjs` | Comment authorization, capture limitations, terminal publication and archive locking |
| `prepare-run-cases.mjs` | Common fixtures for prepare-run.test.mjs across test folders |
| `prepare-run-helpers.mjs` | Shared setup fixtures, JSON assertions and Git wrapper for both pre-init test files |
| `prepare-run-timeout.test.mjs` | Git deadline failure JSON and subprocess termination with `GIT_TIMEOUT_MS=1000` set for the setup subprocess. The per-call limit defaults to 120000 ms. Also covers setup lock retention through deadline and signal cleanup |
| `prepare-run.test.mjs` | Both-chain real setup, policy parity, timestamp and resume preservation, pending-copy recovery after failure or interruption, ownership and stale registration checks, concurrent setup exclusion, runtime failures and command restrictions |
| `prompt-handoff.test.mjs` | opt-in task files: exact dispatch and saved flat/delegated replay across settings drift, cleanup recovery, Codex validation, commit hygiene and synthetic byte measurements |
| `providers.test.mjs` | per-rung provider and fixed run host: legacy Claude defaults, GPT overlay/profile and `codex.permissions` validation, exact neutral retry, capability refusals, both archive actions, provenance and provider-aware report/comparison aggregates |
| `result-persist-cases.mjs` | Common fixtures for result-persist.test.mjs across test folders |
| `result-persist.test.mjs` | persist-before-unlink, both-chain inline/file crash recovery, cleanup errors, result ownership boundaries, isolated success commits and failure snapshots, pending neutral retry and late-usage preservation |
| `rule-form.mjs` | Checks the required clause order and keywords on a rule line |
| `run-lock.test.mjs` | the per-run lock of execution, `status --report`, `init`, `next` and `usage`: live-owner refusal, legacy stale-lock recovery, native crash exclusion after group exit and surviving out-of-group child writes, unchanged staged/working edits and late results while blocked, uncertain-child refusal, cancellation retention through held-descendant collection, release on success and halt, read-only commands, both chains, stale-takeover exclusion across processes (guard held by a live or dead pid, native lock untouched, no overlapping holds over 120 stale locks). `TMPDIR` points the lock into a scratch directory |
| `run-state-cases.mjs` | Common fixtures for run-state.test.mjs across test folders |
| `run-state.test.mjs` | atomic log, metadata and report publication, failure and process-termination boundaries, permission preservation, exact owned-temp cleanup, strict log guards and read-only diagnostics, both-chain CLI smoke checks and byte-exact late-usage recovery |
| `skill-loop.test.mjs` | cross-chain Claude Write preflight and result-write recovery, including owned scratch cleanup, startup and intake ordering, and STOP precedence. `SKILL_PATH` and `OPENSPEC_SKILL_PATH` select deliberate-break copies. Checks script-path quoting across both skills and runs documented commands against harmless scripts under paths containing spaces. Also checks required sections, Anti-stall scope, STOP and external runner rules, routing literals, late usage, Bash timeout, publication and archive ordering, and split dispatch/setup contracts. `openspec-skill.test.mjs` checks Anti-stall equality |
| `step-safety-cases.mjs` | Common fixtures for step-safety.test.mjs across test folders |
| `step-safety.test.mjs` | shared Git/deletion/publication safety in all step tails, planning variants, overrides, file handoff, isolated runs and both archive paths |
