---
change_id: claude-sandbox-commit-proof
title: Let the headless Claude commit proof pass inside the Claude Code sandbox
status: archived
created: 2026-12-24
updated: 2026-12-24
archived_at: 2026-12-24T01:28:39Z
---

## Notes

**Origin.** Live checks of `two-plugins` (https://github.com/xycu/agent-smith/pull/345), 2026-12-24. `run-claude.mjs` refused `os-apply` with `launched: false` and "Claude could not demonstrate the required tool permissions and effective guard decisions." The code there equals `main`, so the fault predates that change.

**Reproduced** on macOS, Claude Code 2.1.352, sandbox enabled, by running the shipped probe with Bash inside `claude -p`:

- The sandbox denies writes to `config` and to files under `hooks/` in every directory named `.git` below the project. `git init` fails on `.git/hooks/commit-msg.sample`.
- `git init --template=` is not enough. It fails next on `.git/config`.
- With the Git directory under another name (`--separate-git-dir`), the init passes. The run root's own `.git/config` stays denied.
- The next refusal is commit signing. The sandbox denies the private key under `~/.ssh` and the SSH agent, so with `commit.gpgsign=true` every sandboxed commit fails, including the step's own.
- The probe's fixture is an unrelated repository. It takes signing from the global config and ignores what the run root sets, so a project with `commit.gpgsign=false` is refused although its commits work.

**Constraints.** Do not weaken the proof, do not switch off the sandbox, keep the Codex path working.
