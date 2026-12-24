# Live runs (rows 2.1 and 2.2)

2026-12-24, macOS, Claude Code 2.1.352 with `sandbox.enabled: true` in the user settings, codex-cli 0.180.0, Git 2.54.0. All runs used scratch repositories. `commit.gpgsign=true` with an SSH key comes from the global Git config of this machine.

## Probe under the Claude Code sandbox

A `claude -p` session ran the probe with its Bash tool.

| Probe | Run root | Result |
| --- | --- | --- |
| `main` | checkout and linked worktree | Refused: cannot copy `hooks/commit-msg.sample` to `git-proof/.git/hooks/`: Operation not permitted |
| `git init --template=` alone | checkout | Refused: could not lock config file `.git/config`: Operation not permitted |
| `--separate-git-dir` alone | checkout and linked worktree | Refused at the first commit: no private key found for the signing key |
| `--separate-git-dir` with the copied signing config | linked worktree, signing on | Refused at the first commit, same key message |
| Same probe | checkout, `commit.gpgsign=false` in the project | Passed |
| Final probe of this branch | linked worktree, `commit.gpgsign=false` in the project | Passed |

In the same sandbox a direct `git commit` fails with signing on and passes with `--no-gpg-sign`. The private key is unreadable there and the SSH agent is unreachable. The refusal with signing on is therefore correct. A write to the run root's own `.git/config` stays denied.

## Probe under `codex sandbox`

The run root was a linked worktree with the grant that `run-codex.mjs` builds (gitdir, `objects`, `refs`, `logs`) and signing on. The probe of `main` and the probe of this branch both passed.

## Real headless steps

`route.mjs init hello --host codex --provider-mode claude --rigor lean` in a scratch project with `commit.gpgsign=false`, the installed `agent-smith` plugin disabled there, and `run-claude.mjs` of this branch.

| Step | Model and effort | Envelope |
| --- | --- | --- |
| `plan-review` | sonnet/medium | `launched: true`, `completed: true`, status `done` |
| `implement` | sonnet/medium | `launched: true`, `completed: true`, status `done` |

The `implement` step made two commits in the scratch repository.

## Limits

- `os-apply` was not run. It uses the same probe, after the OpenSpec CLI check.
- The Claude Code sandbox on Linux was not checked.
- On this machine, a project that keeps signing on is still refused until the sandbox can reach the key or the project turns signing off.
