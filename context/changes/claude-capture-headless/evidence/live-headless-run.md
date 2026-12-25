# Live headless runs for row 2.3 (2026-12-25)

Result: row 2.3 is not met. The pipeline completes under `claude -p`, but no step gets a `verified` figure.

Claude Code 2.1.352, `claude-sonnet-5-5`, launcher from this branch, disposable project, telemetry mode, `--rigor lean`, `--permission-mode auto`. The owner approved each paid run.

| | Run 1 | Run 2 |
| --- | --- | --- |
| Claude started in | a main checkout | a linked worktree, with `prepare-run.mjs` already run outside Claude |
| Exit status | 0 | 0 |
| Turns, duration, cost | 4, 24 s, $0.31 | 34, 346 s, $2.22 |
| Pipeline | stopped in setup, no step ran | plan, plan-review, implement and impl-review all passed, outcome `done` |
| Usage | none | 4 steps, all `unavailable`, `claude-native`, `incomplete-capture` |
| `compare` | not reached | not comparable: `usage-incomplete:baseline`, `usage-incomplete:routed`. No `transcript-usage-scope` |

Run 2 was compared with itself, so both sides carry the same reason. The late recheck returned `incomplete-capture` for every step too.

## Why the figures are missing

- Every step Agent returned with status `completed`, so print mode ran the steps in the foreground. The concern that `claude -p` exits during a background step did not arise.
- Every step ended with a `SubagentHandback` tool call and no closing text.
- `collectClaudeUsage` in `shared/scripts/claude-usage.mjs` compares the final response text with the `SubagentStop` text hash. It treats a missing hash as empty text only for a root launched in the background. A `completed` root with a missing hash fails with `incomplete-capture`. The transcript collector already recognizes the `SubagentHandback` ending.

Replaying the four real step transcripts through the unchanged collector, with hook records and telemetry built from those transcripts:

| `last_assistant_message` in `SubagentStop` | Result for all four steps |
| --- | --- |
| absent, Agent status `completed` | `incomplete-capture` |
| the hand-back report, or the last text block | `incomplete-capture` |
| empty string | `verified` |
| absent, background launch | `verified` |

Limits of this proof: the launcher removes its capture when Claude exits, so the real hook payload and telemetry of run 2 were not kept. An earlier live probe recorded stops without `last_assistant_message` and named the hand-back as the likely cause (`context/archive/2026-11-22-claude-capture-async-agent-launch/frame.md`). A second cause in the real telemetry is not excluded. A new live run after a collector fix would show it.

## Sandbox findings

- Run 1: with Claude's sandbox on and Claude started in a main checkout, `.git/worktrees` was read-only, so `prepare-run.mjs` could not create the run worktree.
- Run 2: the sandbox also blocked writes to the run worktree's `index.lock`. The session repeated the router and publish commands with the sandbox disabled, which auto mode allowed. A stricter permission mode would stop there.
