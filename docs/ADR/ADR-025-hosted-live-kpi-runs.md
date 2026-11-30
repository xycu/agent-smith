# ADR-025 — Hosted live KPI measurements

Accepted for the scheduled live KPI workflow. Owner verification on hosted runners remains pending.

## Decision

Run the weekly two-configuration and monthly six-configuration matrices only on GitHub-hosted runners, from the default branch, on the configured schedule or an explicit dispatch. A dispatch may narrow its matrix to one chain or provider mode; the history job expects exactly the selected configurations. A dispatched dry run stops each job after setup and the credential check, before the Claude launch, records `failureStage: "dry-run"` and skips the history job. Claude Code hosts every configuration; a Codex host waits for a verified headless Codex plugin launch. ADR-020 D4 reserves the self-hosted CI runners for jobs without provider credentials. Each matrix configuration starts with a fresh runner, an independent fixture Git repository and a local bare origin. The host measures the shipped pipeline at lean rigor.

The owner verifies an enforced USD 100 cap per dedicated provider credential or isolated billing scope, then enables the repository variable `KPI_RUNS_ENABLED`. The variable gates both model execution and history publication. Removing it stops future runs and preserves existing measurements.

The measurement job has read-only repository permission. Its private toolkit checkout uses a repository-scoped read-only credential in that checkout step alone. Checkouts leave credentials unpersisted. Provider keys reach only the Claude launch and its routed child processes. The launcher runs fixture acceptance without those keys. Private checkout contents, host streams, stderr and raw router files remain on the disposable runner. Each 10x job checks out the private toolkit's `main` and records a fingerprint of the commit it measured, so toolkit changes reach measurements without a secret update.

A separate hosted job has `contents: write` and receives KPI artifacts with no model or toolkit credentials. It checks the expected artifact directory, payload identity, source revision and schema, and compares the original bytes to the serialized record. It writes valid records with missing or rejected configurations reported as a failed job.

## History and recovery

An independent `kpi-history` branch stores the uploaded bytes by workflow run ID, attempt, chain and provider mode. The publisher creates commits from the fetched tip, uses a non-force push to that branch alone, and retries a concurrent update against the new tip. Repeating the same append preserves identical entries. A different payload at an occupied key is a conflict. A failed push leaves uploaded artifacts available. Re-running all jobs creates a separate attempt for the complete matrix.

[Workflow](../../.github/workflows/live-kpi.yml) · [Owner setup](../../README.md#scheduled-live-kpi-runs) · [CI runner boundary](ADR-020-ci-on-self-hosted-truenas-runners.md)
