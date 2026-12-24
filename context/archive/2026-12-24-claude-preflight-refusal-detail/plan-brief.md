# Claude Preflight Refusal Detail — Plan Brief

> Full plan: `context/changes/claude-preflight-refusal-detail/plan.md`

## What & Why

A refused headless Claude preflight gives one fixed sentence. Finding the cause took a manual run of the probe. The reason should name it.

## Starting Point

The Codex runner already appends a bounded, sanitized tail. The Claude runner ignores the stream event that carries the error.

## Desired End State

The reason names the trials that were not proven and ends with the failed Bash output, at most 512 bytes.

## Key Decisions Made

| Decision | Choice | Why |
| --- | --- | --- |
| Source of the error | `tool_result` with `is_error` | It needs no new hook registration |
| Tail helper | Move it to `runner-dispatch.mjs` | Both runners already import that module |
| Probe error report | Message without stack | The stack can push the cause out of the tail |

## Scope

**In scope:** the reason text, its tests, the reference.

**Out of scope:** the proof, the refusal conditions, `permission-probe.mjs`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Refusal detail | The new reason with tests and reference | The guard's expected denial must not appear as the failure |

**Prerequisites:** none.
**Estimated effort:** one session.

## Success Criteria (Summary)

- A signing failure is readable in the reason.
- The same cases are refused as before.
