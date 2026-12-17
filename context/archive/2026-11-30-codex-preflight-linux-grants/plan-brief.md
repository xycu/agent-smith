# Linux Codex preflight refusals — Plan Brief

> Full plan: `context/changes/codex-preflight-linux-grants/plan.md`
> Research: `context/changes/codex-preflight-linux-grants/research.md`

## What & Why

Hosted-runner Codex dispatches (Live KPI codex and split) still refuse at run-codex's permission preflight, in two independent ways. We fix both at the source, add a model-free regression test for each, and record the evidence in docs and ADR-024.

## Starting Point

`permission-probe.mjs` test-writes into the git common dir root, which the per-run grant (`gitdirGrant`, ADR-024 narrow common-dir amendment) never covers. `proveOpenspecCli` spawns `openspec --version` with default pipe stdio, which the Codex Linux sandbox rejects (`EPERM`) or drops (socketpair stdout).

## Desired End State

The probe proves exactly the granted set (gitdir, common `objects`, `refs`, `logs`) and never writes the common root. The OpenSpec proof spawns with stdin ignored and stdout on a scratch file, stays inside the sandbox and returns `2.0.0`. Both chains pass the preflight on a live hosted dispatch.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Probe vs grant | Probe drops the common root; grant unchanged | ADR-024 excludes the root on purpose (`hooks`, `config`) | Research |
| `logs` in probe | Written only when it exists | Mirrors `gitdirGrant`'s optional `logs` | Plan |
| `refs/heads` write | Kept as the branch-ref proof | Inside granted `refs`, harmless, unchanged | Plan |
| OpenSpec proof location | Stays sandboxed | Codex steps run `openspec` in the sandbox | Research |
| OpenSpec spawn shape | `spawnSync`, stdio `["ignore", fd, fd]` on a file in scratch | Hosted matrix: file stdout returns `2.0.0`; no new grant, no extra process | Research |
| Regression for spawn | Real spawn of a fake Node `openspec` that records fd types | Linux socketpair loss is not reproducible on macOS | Plan |
| Docs | REFERENCE.md edits plus an ADR-024 amendment citing runs 46464322977, 46464492609, 46464653499 | Requested in the goal | Plan |

## Scope

**In scope:** `permission-probe.mjs`, `runner-toolkit.mjs`, the probe template line in `run-codex.mjs`, two tests in `codex-runner.test.mjs`, `docs/REFERENCE.md`, the ADR-024 amendment and its README summary.

**Out of scope:** widening the grant, host-side OpenSpec proof, `live-kpi.yml`, the orchestrator's missing-stdin first try.

## Architecture / Approach

Shrink the probe's write list to the grant set. Change only the spawn options of the CLI proof, passing the probe's existing scratch dir (`argv[3]`) so no new permission is needed. Docs come last so they cite final behavior.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Probe set | Probe without root write, plus read-only-root regression test (skips as root) | chmod approximates the Linux sandbox |
| 2. CLI proof | File-stdout spawn, scratch dir passed, spawn-options test | Linux-only loss cannot be reproduced locally |
| 3. Docs and live | REFERENCE.md, ADR-024 amendment, Manual live dispatches | Live rows close only after merge |

**Prerequisites:** none; research is complete.
**Estimated effort:** about 1-2 sessions across 3 phases.

## Open Risks & Assumptions

- Assumption: a commit in a linked worktree under the Linux sandbox succeeds with the root read-only; macOS chmod reproduction only (research). The live dispatch proves it.
- Assumption: an OpenSpec step's own `--json` output survives (inference from the real-pipe result); the live dispatch proves it.
- Decided without a human (unattended): keep `refs/heads`, add optional `logs`, file-fd over `sh` pipe.

## Success Criteria (Summary)

- Both regression tests and the covering test file pass locally.
- Docs and ADR-024 describe the new probe set and spawn options with the hosted evidence.
- A live codex and a split Live KPI dispatch pass the preflight in both chains (Manual, after merge).
