# ADR-025 — Hosted live KPI measurements

Accepted for the scheduled live KPI workflow. Owner verification on hosted runners remains pending.

## Decision

Run the weekly two-configuration and monthly six-configuration matrices only on GitHub-hosted runners, from the default branch, on the configured schedule or an explicit dispatch. A dispatch may narrow its matrix to one chain or provider mode; the history job expects exactly the selected configurations. A dispatched dry run stops each job after setup and the credential check, before the Claude launch, records `failureStage: "dry-run"` and skips the history job. Claude Code hosts every configuration; a Codex host waits for a verified headless Codex plugin launch. ADR-020 D4 reserves the self-hosted CI runners for jobs without provider credentials. Each matrix configuration starts with a fresh runner, an independent fixture Git repository and a local bare origin. The host measures the shipped pipeline at lean rigor.

The owner verifies an enforced USD 100 cap per dedicated provider credential or isolated billing scope, then enables the repository variable `KPI_RUNS_ENABLED`. The variable gates both model execution and history publication. Removing it stops future runs and preserves existing measurements.

The measurement job has read-only repository permission. Its private toolkit checkout uses a repository-scoped read-only credential in that checkout step alone. Checkouts leave credentials unpersisted. Provider keys reach only the Claude launch and its routed child processes. The launcher runs fixture acceptance without those keys. Private checkout contents, host streams, stderr and raw router files remain on the disposable runner. Each 10x job checks out the private toolkit's `main` and records a fingerprint of the commit it measured, so toolkit changes reach measurements without a secret update.

A separate hosted job has `contents: write` and receives KPI artifacts with no model or toolkit credentials. It checks the expected artifact directory, payload identity, source revision and schema, and compares the original bytes to the serialized record. It writes valid records with missing or rejected configurations reported as a failed job.

## History and recovery

An independent `kpi-history` branch stores the uploaded bytes by workflow run ID, attempt, chain and provider mode. The publisher creates commits from the fetched tip, uses a non-force push to that branch alone, and retries a concurrent update against the new tip. Repeating the same append preserves identical entries. A different payload at an occupied key is a conflict. A failed push leaves uploaded artifacts available. Re-running all jobs creates a separate attempt for the complete matrix.

## Amendment 1 — encrypted diagnostics

A paid run is too costly to repeat for missing evidence, and the record alone cannot explain gaps such as Claude steps without token figures. When the owner sets the repository variable `KPI_DIAGNOSTICS_PUBLIC_KEY` to an RSA public key of 3072 bits or more, each measurement job also uploads one encrypted diagnostics artifact for 14 days. It holds the command trace with caught errors, the host stream and stderr of a `--debug` launch, the disposable home's Claude and Codex transcripts and logs, the router run folder and the fixture's Git state. This replaces "remain on the disposable runner" above for these files, and only in encrypted form.

The bundle is gzip-compressed and sealed with a fresh AES-256-GCM key, which is wrapped with RSA-OAEP-SHA256. The run identity is authenticated data, so a bundle cannot pass for another run. Provider key values are replaced before encryption. Only the owner's private key, which never reaches GitHub, opens it with `tools/live-kpi-diagnostics.mjs decrypt`, which writes into a new folder and rejects any path that would leave it. A missing or weak key, or a failure while building the bundle, leaves the record and the measurement's result unchanged; the job summary states the diagnostics status. The history job never reads the bundle.

## Amendment 2 — orchestrator model and effort

The outer `claude -p` session that runs the pipeline loop is the largest cost of a run. The first paid 10x/claude run spent about three quarters of its total on the default Opus orchestrator. A dispatch can now set `host_model` (`opus` or `sonnet`) and `host_effort` (`low` to `max`), which become the session's `--model` and `--effort` flags. `default`, and every schedule, keeps the CLI default. Any other value fails the job at setup, before a model launch.

Records move to `schemaVersion: 2`. They name the orchestrator as `hostModel` and `hostEffort` (`null` for the CLI default), and `session.models` lists each Claude model of the session with its tokens and cost, taken from the CLI's final result event. Model names keep a bounded `claude-…` format; other entries are dropped. Both job summaries show the orchestrator, and history rows of different orchestrators stay comparable by these fields. The history job validates only the records of its own run, so earlier version 1 records stay as they are.

## Amendment 3 — Sonnet/medium orchestrator by default

Three paid 10x/claude runs on 2026-11-30, all with router `done` and acceptance `pass`, compared the orchestrator. The CLI default (Opus) cost $2.02 (run 46383332065). Sonnet at medium effort cost $1.01 (run 46432868791) and finished in fewer turns. Sonnet at low effort cost $1.39 (run 46433878665): it took more turns and added two `manual-verify` steps. Schedules and a dispatch without changed inputs now run the orchestrator on Sonnet at medium effort. A dispatch can still choose another model, effort or `default`. One run per setup is a small sample. Records name the orchestrator, so history shows any change in pass rate.

## Amendment 4 — Codex sandbox on hosted runners

The first `codex` and `split` runs (46437976050 and 46437982441) launched no OpenAI model. On every chain, `run-codex.mjs` refused at its permission preflight, because `codex sandbox` exited with an error and printed nothing to stderr. The likely cause is the Ubuntu 24.04 image, which blocks unprivileged user namespaces through AppArmor, and Codex's Linux sandbox (bubblewrap) needs them. Jobs whose provider mode routes to Codex now set `kernel.apparmor_restrict_unprivileged_userns=0` before measuring. That runner is a disposable GitHub-hosted VM, so the setting ends with the job. Setup also runs `codex sandbox` once with no model, so a dry run proves the sandbox starts, and a failure is recorded as `failureStage: "setup"` before anything is billed. The runner's refusal now states the sandbox exit status and its stdout tail.

## Amendment 5 — Synchronous preflight output, no AppArmor change

Amendment 4 named the wrong cause. The next paid runs (46443955589 and 46443961504) failed the same way, and the setup probe had passed with exit 0 and no output. A probe workflow on the hosted runner (now Ubuntu 26.04) showed that `codex sandbox` starts there with or without the AppArmor setting. On Linux, Codex's seccomp filter drops a sandboxed Node child's asynchronous `process.stdout.write` and `console.error` output when its stdio is the socketpair that Node's `spawn` creates. `fs.writeSync`, a file and a shell pipe all keep it. So the permission probe's proof and its failure reason both vanished. This is a `run-codex.mjs` defect on every Linux host, not only in CI. The probe now writes only with `writeSync`, and a toolkit or uncaught failure goes to stderr, which the refusal quotes. The workflow no longer changes `kernel.apparmor_restrict_unprivileged_userns`. The setup probe writes the same way and fails setup unless it reads back `sandbox ok`.

## Amendment 6 — Codex modes parked behind `KPI_CODEX_ENABLED`

The next paid `codex` and `split` runs (46474910235 and 46474916266, source 380ef603) passed `run-codex.mjs`'s permission preflight in all 4 jobs. Every `codex exec` then got HTTP 400 `codex_byok_restricted_by_api_credit_promo`, because the OpenAI organization behind `OPENAI_API_KEY` is enrolled in the API credits benefit for ChatGPT subscriptions, which blocks Codex on that organization's keys. That is a billing setup, not a code defect, and it is tracked in [issue #314](https://github.com/xycu/agent-smith/issues/314). The repository variable `KPI_CODEX_ENABLED` now gates the OpenAI-routed modes. While it is not `true`, `select` keeps only the `claude` configurations, and a dispatch that asks for `codex` or `split` fails there before any job is billed. Setting it to `true` restores the full matrix.

## Amendment 7 — Measure each plugin separately

Starting with `51b7ccfd` (on `main`, the squash merge of `two-plugins`), each job builds the marketplace from the revision recorded in `sourceCommit`. Earlier records measure the combined plugin. The weekly schedule no longer runs that plugin.

Claude loads only `10x-orchestrate` for 10x or `openspec-orchestrate` for OpenSpec. The prompt names that plugin's pipeline and the same copy supplies the router for `status`. The repository supplies the fixture, independent acceptance check and Codex rules. A failed build records a setup failure before any model call. Workflow inputs and the record schema stay unchanged.

## Amendment 8 — Measure a branch before its merge

A dispatch may now select any branch, so a change that touches the shipped plugins can be measured before it reaches `main`. This replaces "from the default branch" above for dispatches. Schedules still run on the default branch only. The history job keeps the default-branch condition, so `kpi-history` holds only measurements of `main`; a branch run leaves its record as a workflow artifact and in the job summary.

A branch run executes the code of that branch with the provider key and the private toolkit credential. The old condition did not prevent that: a dispatch uses the workflow file of the selected branch, and only accounts with write access can dispatch. `KPI_RUNS_ENABLED` still gates every job.

[Workflow](../../.github/workflows/live-kpi.yml) · [Owner setup](../../README.md#scheduled-live-kpi-runs) · [CI runner boundary](ADR-020-ci-on-self-hosted-truenas-runners.md)
