# Let open-pr.mjs use isolation.gitTimeoutMs for its commit and push

Source: `context/changes/open-pr-git-timeout/change.md` (issue 354).

## Overview

`shared/scripts/open-pr.mjs` runs every git call with the fixed `GIT_TIMEOUT_MS = 120000` (line 19, used by `runGit` at line 96). The final `git commit` (line 357) and `git push` (line 529) run project hooks, so a hook slower than 120 s blocks publication. `checkIsolated` already returns the isolation policy as `config` (line 160). The commit and push must use `config.gitTimeoutMs`, with 120000 as the fallback. No new option.

## Current State Analysis

- `runGit(args, { input, encoding })` hard-codes `GIT_TIMEOUT_MS` (`open-pr.mjs:96-98`).
- `commitFile`-style fixtures: `shared/test/open-pr-cases.mjs` builds a bare remote, a linked worktree and a git shim; `writePolicy(w, { isolation: {...} })` writes the project policy; `runScript(w, args).json` runs the script. The shim `exec`s the real git, so hooks in `<repo>/.git/hooks` run for the worktree.
- `docs/REFERENCE.md:223` ("Bash limit" bullet) says `open-pr.mjs` commits and pushes with a fixed 120000 ms (`GIT_TIMEOUT_MS`, no override).
- `commitLeftovers(id, chain)` runs only when the worktree has leftovers; its call site is `run()` at line ~516, which holds `config`. The push is in `run()` at line 529.

## What We're NOT Doing

- No new CLI flag; `--timeout-ms` stays for `gh` only.
- No change to other git calls (reads, `add`, `status`, `rev-parse`, `log`); they run no hook.
- No change to router code, `policy.json` or skills. Printing `commitError` in skills is issue 353.

## Phase 1: Use isolation.gitTimeoutMs for commit and push

### Overview

Thread the policy limit into the two hook-running git calls, test it with a slow hook, update the doc.

### Changes Required:

#### 1. `shared/scripts/open-pr.mjs`

**Intent**: `runGit` accepts an optional `timeout` that replaces `GIT_TIMEOUT_MS`. `commitLeftovers` takes the limit and passes it to the `git commit` call; the `git push` call in `run()` passes it too. The limit is `config.gitTimeoutMs` when it is a positive integer, else `GIT_TIMEOUT_MS`.
**Contract**: a small helper `gitTimeoutOf(config)` returns that number (`Number.isInteger(v) && v > 0`). `runGit(args, { input, encoding, timeout = GIT_TIMEOUT_MS })`. `commitLeftovers(id, chain, timeout)`. Other call sites unchanged.

#### 2. `shared/test/open-pr.test.mjs`

**Intent**: a test pair with a slow `pre-push` hook (`sleep 1` written to `<w.repo>/.git/hooks/pre-push`, mode 0755). With `isolation.gitTimeoutMs` low (300) the push fails (`pushed` not true, `reason` starts `push failed`); with a higher value (10000) the same world pushes (`pushed: true`). A second pair for the commit uses a slow `pre-commit` hook and a leftover file in the worktree (`committed` false with `commitError` under the low limit, `committed: true` under the high one). A case with a non-integer value (for example `"fast"`) and a 1 s hook still publishes (fallback; a fallback that failed would show as `push failed`). The 120000 default itself is not exercised, since a test cannot wait that long. Use `writePolicy(w, { isolation: { require: true, gitTimeoutMs: N } })` for both chains via the existing `chains` loop.
**Contract**: tests live in the existing file and use only helpers from `open-pr-cases.mjs`; the hook sleep stays at about 1 s so the suite stays fast.

#### 3. `docs/REFERENCE.md`

**Intent**: in the "Bash limit" bullet (line 223), replace "`open-pr.mjs` pushes and commits with a fixed 120000 ms (`GIT_TIMEOUT_MS`, no override)" with: its final commit and push use `isolation.gitTimeoutMs`, falling back to 120000 ms when the value is missing or not a positive integer; `--timeout-ms` applies only to `gh`. Also say the project that raises the key for slow hooks keeps it under the Bash limit, counting that one `open-pr.mjs` call can run the commit hook and the push hook, each up to the key, so twice the key plus the other git calls must fit in 600000 ms.
**Contract**: no other docs change; the statement "no override" appears nowhere afterward.

### Success Criteria:

#### Automated Verification:

- `node --test shared/test/open-pr.test.mjs` passes, including the new slow-hook tests (fail under a low limit, pass under a higher one).
- `grep -n "no override" docs/REFERENCE.md` finds no line about `open-pr.mjs`.
- `node --test tools/test/agents-md-size.test.mjs tools/test/no-recursive-delete.test.mjs` passes.

#### Manual Verification:

- None required; a live run on a project with a slow hook is optional.

## Testing Strategy

The new tests use a real hook with local git and the fake `gh`; no network. Low limits of 300 ms against a 1 s hook keep the suite fast.

## References

- `shared/scripts/open-pr.mjs:19,96,160,357,529`
- `docs/REFERENCE.md:223`
- `shared/test/open-pr-cases.mjs`, `shared/test/open-pr.test.mjs`

## Progress

### Phase 1: Use isolation.gitTimeoutMs for commit and push

#### Automated

- [ ] 1.1 open-pr tests pass, including the slow-hook tests (fail under a low limit, pass under a higher one)
- [ ] 1.2 docs/REFERENCE.md no longer says open-pr.mjs has no override
- [ ] 1.3 agents-md-size and no-recursive-delete guards pass
