# Sandbox-safe commit proof — Plan Brief

> Full plan: `context/changes/claude-sandbox-commit-proof/plan.md`

## What & Why

Headless Claude refuses every committing step while the Claude Code sandbox is on. The preflight builds a test repository, and the sandbox denies `.git/config` and `.git/hooks/*` in it. A real commit writes neither.

## Starting Point

`PERMISSION_PROBE` serves both external runners. Its fixture is a plain `git init` that ignores the run root's signing config.

## Desired End State

The probe passes when the run root's commits would pass in the sandbox, and fails when they would fail.

## Key Decisions Made

| Decision | Choice | Why |
| --- | --- | --- |
| Fixture layout | `--separate-git-dir` | An empty template still fails on `.git/config` |
| Signing | Copy the run root's config | The fixture must behave like the real commit |
| Signing on, key out of reach | Keep refusing | The step's own commit would fail |

## Scope

**In scope:** the probe, its tests, the reference, live evidence.

**Out of scope:** sandbox settings, the user's Git config, the refusal text.

## Architecture / Approach

One source file changes. Its arguments and output stay the same.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Probe and regression tests | The fix with platform-independent tests | The Codex path shares the source |
| 2. Live proof and documentation | Evidence from both sandboxes, reference text | A further refusal behind the known two |

**Prerequisites:** Claude Code with the sandbox enabled, codex-cli.
**Estimated effort:** one session.

## Open Risks & Assumptions

- Only macOS is checked live. On Linux the Claude Code sandbox uses another mechanism.

## Success Criteria (Summary)

- A real committing step completes with the sandbox on.
- The covering tests pass.
