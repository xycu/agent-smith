# Scheduled Live KPI Runs — Plan Brief

[Full plan](plan.md) · [Research](research.md)

## What & Why

Run agent-smith against a small, repeatable change so maintainers can see how long each configuration takes, what it consumes and whether it needs a human. The owner wants measured steps below 100k tokens, ideally below 50k.

## Starting Point

The S-12 developer-machine run showed that the Claude print session can finish a headless pipeline. Existing tests cover local setup and Git operations. Hosted execution and dependable per-step usage coverage still need live evidence. [Research](research.md)

## Desired End State

Maintainers can dispatch a two-configuration Claude-only run or the six-configuration full matrix, with scheduled runs at the same two cadences. Each configuration produces a KPI JSON in Actions and appends it to `kpi-history`, including an honest record of partial evidence when a launch fails.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Fixture | One dependency-free Node baseline and two exclusive overlays, both implementing `slugify("a---b") === "a-b"` | Both chains face the same small task and run their normal verification. | Change, research, plan |
| Cadence | Monday 04:17 UTC for two Claude-only configurations. Day 1 at 05:43 UTC for all six. | The distinct off-hour schedules map directly to weekly and monthly dispatch choices. | Change, plan |
| Host | Claude print sessions for all six, with explicit Claude, Codex or split provider routing | The existing router supports all three provider modes on the same host. | Research, plan |
| Toolkit | Pin the owner-supplied 10x repository by SHA with a read-only secret. Generate OpenSpec 2.0.0 project skills for its overlay. | Fresh children can discover the right skills without putting the private toolkit into scratch Git or public records. | Research, plan |
| Spend | Start at lean rigor, use the shipped step budget and a 150-minute host deadline. Enable credentials and the `KPI_RUNS_ENABLED` gate after the owner verifies each USD 100 spend stop. | The first run measures the actual cost. The deadline leaves time to collect evidence inside a 180-minute job. | Change, plan |
| Metrics | Use a closed schema and report measured coverage, scoped costs and bounded halt reasons. | Claude session cost and routing estimates cover different work, and missing usage must stay visible. | Research, plan |
| History | Save artifacts first. Publish by run ID, attempt and configuration through a separate write-enabled job using normal fast-forward pushes. | Retries preserve earlier records and the artifact survives a history push failure. | Change, plan |

## Scope

The fixture, launcher, KPI tools, scheduled workflow and history branch are in scope. Router telemetry changes, Codex-host launch acceptance, archive and live run PRs remain separate work.

## Architecture / Approach

The workflow matrix provisions one scratch repo and a local bare origin per configuration. Agent-smith prepares its own linked worktree and follows its normal skill loop. A trusted extractor turns the router files, Claude result stream and launcher timing into one sanitized JSON. A separate publisher validates the exact artifact identity and appends its bytes to `kpi-history`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Fixture and local isolation | Two equivalent chain fixtures and a test of production setup against local Git | The bare origin must advertise its HEAD and the normal local push must skip the PR. |
| 2. KPI extraction | One versioned, sanitized record for success, halt or partial launch | Token and cost coverage can be partial or absent, particularly across provider boundaries. |
| 3. Hosted workflow and history | Exact weekly and monthly matrices, artifacts and fast-forward history append | Hosted credentials, tool discovery, spend stops and private-output handling require real dispatch checks. |

**Prerequisites** Node 24 and Git for local work. The paid proof also needs a pinned private checkout, provider credentials with verified spend stops, and default-branch workflow access on GitHub.

**Estimated effort** One implementation pass per phase, followed by two paid dispatches and confirmation of the first scheduled runs.

## Open Risks & Assumptions

- Claude is the host for every configuration, so Codex-only step routing still needs both provider keys and incurs Claude orchestration cost.
- The owner supplies the private repo and full commit SHA at deployment. The install contract expects the four skill packages under `skills/`.
- A provider alert does not enforce the owner's cap. Paid acceptance needs confirmed limits on each dedicated credential or billing scope.
- Complete step-token capture and supported headless permissions have to be observed on the hosted runner. Undetectable turn or halt history stays outside the KPI contract.

## Success Criteria (Summary)

- Local tests prove fixture isolation, the local terminal push, KPI semantics and sanitization, exact workflow selection and the history writer's retry behavior without remote credentials.
- On GitHub-hosted runners, the weekly and monthly dispatches complete the expected configurations unattended, pass the fixture acceptance check and report visible usage coverage without exposing private data.
- Artifacts match the corresponding history files byte for byte. The first executions of both schedules select their intended sets.

## References

- [Owner requirements](change.md) · [Research](research.md) · [Implementation plan](plan.md)
