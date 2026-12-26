# OpenSpec chain tests (ADR-013)

Index of `skills/openspec-orchestrate/test/`. The tests drive the shared router of `shared/scripts/` through its CLI and use the helpers of `shared/test/`; run them with the whole suite: `node --test shared/test/*.test.mjs skills/10x-orchestrate/test/*.test.mjs skills/openspec-orchestrate/test/*.test.mjs tools/test/*.test.mjs` (shell glob, Node 24 and later). The shared tests and helpers are indexed in [shared/test/README.md](../../../shared/test/README.md). A new test file gets its row here, not in `AGENTS.md`.

| File | Scope |
| --- | --- |
| `openspec-helpers.mjs` | helper: scratch OpenSpec projects built on `helpers.mjs` and used by cross-chain tests |
| `openspec-chain.test.mjs` | the `--chain` switch, run state and routing order |
| `openspec-steps.test.mjs` | step verification, the `verify.md` verdict, the fix loop, tiers and dropped features |
| `openspec-isolation.test.mjs` | the start and step commits and the rollback of an isolated run |
| `openspec-archive.test.mjs` | the archive branch and the read-only commands |
| `openspec-contract.test.mjs` | exact OpenSpec 2.0.0 CLI contracts (`OPENSPEC_BIN`, default `openspec`): five status/readiness fixtures, custom/core setup, twelve-workflow legacy update, customization and byte preservation, dry-run/idempotence, tracked shared targets and fresh-checkout Claude links, validation and archive success/errors. Unavailable or failed probes skip locally and fail nonempty CI. Successful wrong or malformed version responses fail everywhere |
| `openspec-readers.test.mjs` | the task row pattern of the CLI, the guarded readers of `tasks.md` and `verify.md`, the chain halt on a 10x run, the produced files of `compare` |
| `openspec-skill.test.mjs` | fixed Anti-stall digest, literal routing exclusions and reference ownership;  the content of `skills/openspec-orchestrate/SKILL.md`: its anti-stall section and the single late-usage owner and ordered `done`, `halt`, `archive` references; pins the `Bash timeout:` line (presence, content, placement); the policy fragment `policy.json` (only `os-` keys) and the `@<skill>/prompts/` reference form (accepted and rejected parts, the `cannot be read` halt)  byte ceilings, single authorization owner, archive exit ordering and split dispatch/setup contracts |
| `accounting-readers.test.mjs` | normalized coverage and safe aggregates, zero/missing/subtotals, scope verdicts, routing-rate estimates, late refresh/archive exclusion, byte-identical ledgers and both-chain real Codex/Claude producer-to-intake-to-reader fixtures; no live qualification |
| `change-status.test.mjs` | Change status in done results and skill instructions |
| `codex-runner.test.mjs` | fake Codex CLI execution, exact dispatch and slug compatibility, optional profiles, permission preflight, host-side skill and model discovery before the sandbox probe, version and effort selection, discovery refusals, runner-owned slug evidence through intake, status and report, synchronous sandbox output, the per-run gitdir grant (permissions name from `codex.permissions`, the project config or `CODEX_HOME`, unsafe config files, no-grant cases, identical sandbox and exec argv, legacy entries and archive actions without `permissions`), the preflight refusal detail (grant status or no-grant reason, and a bounded, sanitized tail of Codex's stderr), RESULT/completion/usage boundaries, settled failure intake and retry on both chains, retained ownership for uncertain closure and archive failure, held-descendant collection, recursive metadata, cancellation with SIGKILL escalation, temporary-file cleanup, archive moves and GitHub-token-free child environments (`codexChildEnv`) |
| `cost.test.mjs` | the run cost estimate: the `prices` block and its validation, `estimateCost`, the `Cost (est.)` column and `Cost (estimate)` line of `report.md`, the `cost` object of `status` for both chains, and `compare` cost rows and the `cost-incomplete` warning. Turn on with `prices: { usdPerMillionTokens: { ... } }` |
| `fixture.mjs` | OpenSpec projects, first-step and verification artifacts, step names and change paths for [the shared tests](../../../shared/test/README.md) |
| `late-usage.test.mjs` | the `usage` command (ADR-019): arguments and refusals that leave the change folder byte-identical, attaching on both chains, an unchanged and a refused second figure, the rewritten report and cost of an ended run, `compare`, survival of an isolated rollback, and the archive state (folder commit of `archive.usageMessage`, restore after a hook failure, `next` resume with `commit: null`) |
| `neutral.test.mjs` | the `orchestrator-error` rerun (ADR-015): same prompt and tier on both chains and in an isolated run, with no failed attempt, rigor rise, budget use or rollback; the `limits.maxNeutralRetries` cap; the `neutralRetries` field of `status`; the `## Neutral reruns` report section |
| `open-pr.test.mjs` | `open-pr.mjs` (ADR-017) with a local bare remote, a linked worktree, a logging Git shim and a fake GitHub client. Covers partial staging recovery, rename paths, case-insensitive host matching, title control characters and the router's publication boundary |
| `pr-comment-flag.test.mjs` | `init --pr-comment` stores, keeps and clears `prComment` in `meta.json` on both chains; the `done`, `archive` and `halt` outputs and `status` carry `prComment: true` only when it is set |
| `prompt-handoff.test.mjs` | opt-in task files: exact dispatch and saved flat/delegated replay across settings drift, cleanup recovery, Codex validation, commit hygiene and synthetic byte measurements |
| `providers.test.mjs` | per-rung provider and fixed run host: legacy Claude defaults, GPT overlay/profile and `codex.permissions` validation, exact neutral retry, capability refusals, both archive actions, provenance and provider-aware report/comparison aggregates |
| `route.test.mjs` | `init`, `next`, `status` and the main routing paths |
| `rule-levels.test.mjs` | rule levels (ADR-023): the order after the template (chain defaults, suffix, step file, chain file, `shared/rules/top.md`), a suffix override keeps `top.md`, `ruleTail` on a scratch rule tree, the halts on a missing or unreadable rule file, the OpenSpec archive prompt, the placeholder limits, the `ruleFiles` provenance section and the precedence rules. A test that changes a rule file uses a scratch copy of the plugin tree |
| `rules.test.mjs` | rule form of every prompt and rule file (GIVEN/WHEN/THEN, one RFC 2119 keyword; ADR-004) |
| `run-lock.test.mjs` | the per-run lock of execution, `status --report`, `init`, `next` and `usage`: live-owner refusal, legacy stale-lock recovery, native crash exclusion after group exit and surviving out-of-group child writes, unchanged staged/working edits and late results while blocked, uncertain-child refusal, cancellation retention through held-descendant collection, release on success and halt, read-only commands, both chains, stale-takeover exclusion across processes (guard held by a live or dead pid, native lock untouched, no overlapping holds over 120 stale locks). `TMPDIR` points the lock into a scratch directory |
| `run-state.test.mjs` | atomic log, metadata and report publication, failure and process-termination boundaries, permission preservation, exact owned-temp cleanup, strict log guards and read-only diagnostics, both-chain CLI smoke checks and byte-exact late-usage recovery |

CI installs this single pinned CLI as the approved CI-tool exception. A pin upgrade requires a deliberate commit and successful execution of every real contract fixture. Git availability failures also fail the suite when `CI` is nonempty.

The expected non-root Linux CI skips are the following. The default is three with `gh` available and four with `gh` absent. A present `CLAUDE.md` reduces either count by one. Check identities and conditions together.

| Test identity | Condition |
| --- | --- |
| `live: a branch with no pull request is skipped` | `GH_LIVE != 1` |
| `live: the real comment projection is one parseable object per line across pages` | `GH_LIVE != 1` |
| `CLAUDE.md has no @ imports` | `CLAUDE.md` is absent |
| `real gh without a login is not authenticated` | `gh` is absent from `PATH` |

The first two and fourth tests live in `skills/10x-orchestrate/test/pr-comment.test.mjs`. The third lives in `tools/test/agents-md-no-imports.test.mjs`. Both permission checks in `no-recursive-delete.test.mjs` execute on the non-root Linux runner. Git-dependent checks and all OpenSpec contract fixtures execute in every successful CI run.
