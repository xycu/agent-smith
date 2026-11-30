# Keep the Codex permission preflight's output on Linux — Plan Brief

> Full plan: `context/changes/codex-preflight-sync-output/plan.md`
> Research: `context/changes/codex-preflight-sync-output/research.md`

## What & Why

On Linux, `run-codex.mjs`'s permission preflight refuses with a bare "Preflight exit: code 1". Two defects stack: Codex's seccomp filter makes a sandboxed Node child drop all async output, and the toolkit discovery inside the sandbox starts a nested `codex app-server` that cannot start there. The plan fixes both so the preflight passes or says why.

## Starting Point

The sandboxed probe writes its proof and failure marker with async `process.stdout.write`, and `proveCodexToolkit` runs `openspec --version` and `codex app-server --stdio` inside the sandbox. A draft fix for the output loss sits in a git stash.

## Desired End State

Every sandboxed Node write is synchronous, so the proof and reasons survive. Skill discovery runs on the host before the sandboxed Git proof. The sandbox still proves Git capability with exactly `exec`'s config. Tests, `docs/REFERENCE.md` and ADR-024 describe this.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Output loss | `fs.writeSync` for every sandboxed write, from the stash draft | Only async writes to the socketpair are dropped | Research |
| Where discovery runs | Host, before the sandboxed Git proof (option a) | `app-server` cannot start in the Linux sandbox and `exec` discovers skills on the host | Plan |
| Same-config rule | Kept for the Git proof; discovery uses the same profile, cwd and `codexChildEnv()` | The rule is about permissions, which discovery never depended on | Plan |
| `openspec --version` | Stays in the sandbox | It works there and proves the sandbox PATH | Plan |
| Failure reason channel | Sandboxed child's synchronous stderr into `detail()` | Matches the existing "Codex output:" refusal text | Plan |
| Platform split | None; macOS also discovers on the host | One path is easier to test | Plan |

## Scope

**In scope:** probe and header writes, `runner-toolkit.mjs` split, host discovery in `run-codex.mjs`, fake and regression tests, `docs/REFERENCE.md`, ADR-024 amendment, test README row.

**Out of scope:** nested discovery with a scratch `CODEX_HOME`, reading `SKILL.md` from disk, the Live KPI setup probe, auditing model-run commands, the live runner.

## Architecture / Approach

`runCodex` calls a host `proveCodexSkill` (existing discovery logic, explicit cwd and env) after computing the config and grant, and refuses with its reason before any sandbox starts. The generated sandbox probe then runs only `proveOpenspecCli` when needed plus `PERMISSION_PROBE`, all through `writeSync`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Synchronous sandbox writes | Stash draft applied, guard and failure-reason tests | Stash drift (none seen) |
| 2. Host-side skill discovery | Split toolkit module, host discovery before the sandbox, updated tests | Fake cannot show the Linux loss; ordering is the proof. Every fake-based test now reaches host discovery, so the fake serves it by default and logs it apart |
| 3. Documentation and decision record | ADR-024 amendment, REFERENCE.md, test index | Missing a doc that still says "inside the sandbox" |

**Prerequisites:** Node 24+, the stash `stash@{0}` present.
**Estimated effort:** about 2 sessions across 3 phases.

## Open Risks & Assumptions

- Assumption: the owner accepts host discovery as a reading of ADR-024's same-config rule (Manual row 3.5).
- Assumption: `codex exec` on Linux runs on the host and needs no change (research Open Question 2); no Linux exec run exists yet.
- Risk: the live hosted run may still fail for a third cause; the plan only guarantees the cause is named.
- The Live KPI setup probe at `tools/live-kpi-run.mjs:222` keeps its async write; it is a separate change.

## Success Criteria (Summary)

- A sandboxed probe's proof, toolkit marker and failure reasons reach the runner on Linux.
- A skill-discovery failure refuses before any sandbox or model starts, with a named reason.
- A live codex/split run passes preflight or names the real cause.
