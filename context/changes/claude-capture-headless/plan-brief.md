# Headless print mode for the Claude capture launcher — Plan Brief

> Full plan: `context/changes/claude-capture-headless/plan.md`

## What & Why

The capture launcher starts only interactive Claude sessions, so an unattended `claude -p` run records transcript figures, which `compare` rejects. A print mode gives a headless run the same capture binding and therefore `claude-native` figures.

## Starting Point

`shared/scripts/claude-capture.mjs` refuses all arguments except `--versions`. Its refusals, binding, receiver and cleanup do not depend on how Claude runs.

## Desired End State

`claude-capture.mjs -p [allowed flags] "<prompt>"` runs one bound headless session and returns Claude's exit status. Every other argument is refused. The interactive mode behaves as before.

## Key Decisions Made

| Decision | Choice | Why |
| --- | --- | --- |
| Argument handling | Allowlist | Fails closed when Claude Code adds flags |
| Allowed flags | `--model`, `--effort`, `--permission-mode`, `--output-format`, `--verbose` | The flags the KPI runner and the cohort draft use, without `--debug` and `--plugin-dir` |
| Prompt | Exactly one, starting with `/` or containing whitespace | A one-word prompt could run a Claude subcommand |
| Router, collector, `compare` | Unchanged | The binding is all a headless run lacks |
| Telemetry mode | Operator still sets it in policy | The launcher does not read policy |
| Headless exit limit | Documented, not fixed | The change notes ask for documentation |

## Scope

**In scope:** the launcher, its tests, the test index row, `docs/REFERENCE.md`, `README.md`.

**Out of scope:** router and collector changes, renames from issue #323, other Claude flags, the `first-attempt-drop-unmeasured` plan.

## Architecture / Approach

The entry point validates the arguments, `launch()` hands them to `execClaude`, and `execClaude` appends them after `--plugin-dir` and `--session-id`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Launcher and tests | Print mode, refusals in both modes, collector proof on synthetic records | A passed argument that replaces session, plugin or settings |
| 2. Documentation | Both modes described; live proof left to the owner | Claiming live headless support before the proof |

**Prerequisites:** Node 24+. Owner approval for the paid run of the manual row.
**Estimated effort:** one short session.

## Open Risks & Assumptions

- `claude -p` documents a 10-minute cap on waiting for background subagents. `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` raises or removes it; the docs and the manual run set it.
- No live headless capture is recorded. Real `claude -p` may differ in record shapes or exit while a step runs in the background; the collector then reports the figure as unavailable.
- Decided without a human: the flag list, the prompt rule and the unchanged background-task setting.

## Success Criteria (Summary)

- A headless launch with the fake `claude` yields a `verified` `claude-native` figure.
- Every existing refusal holds in both modes.
- The owner's live run records verified figures that `compare` accepts.
