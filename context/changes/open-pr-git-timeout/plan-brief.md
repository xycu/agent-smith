# Plan brief: open-pr-git-timeout

Full plan: `context/changes/open-pr-git-timeout/plan.md`

## What and why
`open-pr.mjs` limits `git commit` and `git push` to a fixed 120 s, so a slow pre-commit or pre-push hook blocks publication. The router already has `isolation.gitTimeoutMs`; this script will use it too.

## Starting point
`runGit` in `shared/scripts/open-pr.mjs` hard-codes `GIT_TIMEOUT_MS`. `checkIsolated` already returns the isolation policy as `config`.

## Key decisions
| Decision | Choice | Why |
| --- | --- | --- |
| Source of the limit | `config.gitTimeoutMs` | Same key the router uses; no new option |
| Fallback | 120000 | When missing or not a positive integer |
| Scope | commit and push only | Only these run hooks |
| Test | slow hook, 300 ms vs 10000 ms limit | Fast, proves both sides |

## Phases
1. Code change, tests, REFERENCE.md bullet. One phase, small.

## Not doing
No new flag, no router or skill changes, no issue 353 work.
