# Shared tests and helpers

These files cover the shared scripts and provide scratch fixtures for both pipeline suites. Run one file from the repository root with `node --test shared/test/<name>.test.mjs`. See the [10x and tooling tests](../../skills/10x-pipeline/test/README.md) and [OpenSpec tests](../../skills/openspec-pipeline/test/README.md) for chain-specific coverage.

| File | Scope |
| --- | --- |
| `ahead.mjs` | wraps `writePlan` and `writeReview` and exports `stampAhead`. A file a test writes as a step's output gets an mtime a minute ahead, because the router needs an mtime later than the step's `startedAt` and Linux stamps files from a coarse clock. A test that writes such a file right after `next` uses it. |
| `at-or-above.test.mjs` | `atOrAbove` rigor comparison; an unknown level fails closed |
| `churn.test.mjs` | `risk` command: churn hot paths, plan hits and diff hits |
| `claude-capture.test.mjs` | fake Claude launcher and passive hook: consent, fresh session and process binding, private loopback destination, minimized bounded logs, settings conflicts, preserved guards and exit/signal cleanup |
| `coauthor.test.mjs` | the `coAuthor` trailer (ADR-021): start commit, step commit, rollback snapshot, pre-archive and late-usage commits carry it; `coAuthor: null` gives none; a malformed value halts; parity of `coAuthorProblem`/`coAuthorTrailer` in `state.mjs` with `coAuthorLine` in `open-pr.mjs` |
| `codex-helpers.mjs` | external-command fixture shared by Codex runner and process-contention tests, with a configurable model catalog, fragmented JSONL, recorded argv/stdin/cwd, recorded token-like environment of each fake process, a controllable child lifetime and a model-free descendant with readiness, termination, release and collection barriers |
| `codex-rules.test.mjs` | `.codex/rules/project.rules` refuses `git push` and every `gh` form by a table checked with an in-test prefix evaluator and, when Codex is installed, with `codex execpolicy check`; no `gh` or `git push` allow remains |
| `codex-usage.test.mjs` | hand-authored accounting fixtures for strict releases 0.169.0 or later across root and child metadata and rollout headers, evidence version bounds, schema and reconciliation failures, copied-child boundaries, cache subsets, duplicates and safe bounded sources |
| `compare.test.mjs` | `compare`: totals, coverage, tokens by model and tier, verdict, `--unpinned`, failure classification in JSON and Markdown |
| `file-guard.test.mjs` | `guardedStat`, `readGuarded` and `planFileTokens` of `state.mjs`, and two symlink cases of their callers (a symlinked score file, a symlinked evidence file); calls the modules directly |
| `forwarders.test.mjs` | The three documented commands forward arguments and preserve stdout, stderr and exit status. |
| `helpers-timeout.test.mjs` | the `run` and `git` helpers of `helpers.mjs` report timeouts and signals with the command that failed. Successful subprocess status and parsed JSON are covered by `route.test.mjs` and the explicit-script cases in `helpers-env.test.mjs` |
| `helpers.mjs` | scratch projects, `run.jsonl` fixtures, hermetic git. `cleanEnv()` copies the current environment without inherited `GIT_` keys. `run` and `gitEnv` apply explicit fixture overrides after sanitization. `run` and `git` time out after `SPAWN_TIMEOUT_MS` (120000 ms) and throw when the spawn fails. It stays as it was except `writeOverride(project, policy)`, which `makeProject` always calls and which adds `score: { minRigor: null }`, `isolation: { require: false }`, `claudeCapture: { require: false }` and `manualVerify: { minRigor: null }` unless the test gives its own key (so existing tests keep `plan` as the first step and run in a plain scratch project), and `cleanupAll`, which calls `removeTree` for every scratch folder, goes on past one it cannot remove and then throws one `AggregateError` naming each folder left behind. |
| `isolation.test.mjs` | the isolation gate of `init` and `next`. Builds real linked worktrees with hermetic git; turn on with `isolation: { require: true }` |
| `override-json.test.mjs` | a project override that does not parse, or is not an object, halts every command with the file name; a missing file is no override |
| `pr-common.test.mjs` | `pr-common.mjs`, the helpers shared by both PR scripts |
| `rollback.test.mjs` | failed-step rollback, preserved interrupted index-snapshot ancestry, undo on halt, and committed re-plan repair through rollback (ADR-010) |
| `step-guard.test.mjs` | scoped plugin Bash hook, registration, start of every shipped hook the way Claude Code and Codex invoke it, the Codex manifest without hooks, fail-closed input, direct-command denial, command shapes, wrappers, ANSI-C quoting, Git option abbreviations, safe commands, recording clients, side-effect boundaries and paths with spaces |
| `stepcommit.test.mjs` | the start and step commits (ADR-010) |
| `usage-evidence.test.mjs` | Additive bounded evidence normalization, safe counters and zero, privacy, exact host identities and guarded local input reads |
