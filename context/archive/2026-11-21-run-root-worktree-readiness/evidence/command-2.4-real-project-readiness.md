# Row 2.4: readiness check on an owner's real project

Date: 2026-12-17. agent-smith commit: `077ad837`. Node v24.19.0, npm 11.17.0.

The project is an owner's real project (Astro app, npm lockfile, local Supabase stack). No model was launched. Only `skills/10x-pipeline/scripts/prepare-run.mjs` and the project's own gate scripts ran. Paths below show `<scratch>` for the scratch directory. No `supabase status` output is recorded here, because it prints keys.

## Setup

- The real project was never written to. I cloned it locally into a scratch directory (`<scratch>/origin`), committed on its default branch a policy that keeps the existing keys and adds `"readiness": "npx supabase status"`, then cloned that into `<scratch>/project`. All runs used `<scratch>/project`. Nothing was pushed anywhere.
- In `<scratch>/project` I committed two minimal `context/changes/<id>/change.md` files, ids `readiness-check-a` and `readiness-check-b`.
- The base commit is the scratch project's HEAD, which has the policy commit as its parent. Confirmed in the run root of case 1: `git log` shows the scratch-changes commit on top of the policy commit, and `git show HEAD:context/foundation/agent-smith-policy.json` contains the `readiness` key. The `base` field of the JSON confirms `origin/main` with `behind: 0`.
- Readiness command: `npx supabase status`.
- Supabase state before the check: stopped (Docker running, `npx supabase status` exit 1, no Supabase containers). State after: stopped again (`npm run db:stop`, `status` exit 1, no containers). The stack was stopped with `npm run db:stop` only, so its data was kept.

## Readiness command behavior

- Stack stopped: `npx supabase status` exits 1. Seen at the start, in case 2 and at the end.
- Stack up (after `npm run db:start`): exits 0. Seen before case 1 and before case 3.
- Docker itself was running throughout. The command therefore separates "Supabase stack down" from "Docker down" only by its exit code, which is 1 in the observed down case.

## Case 1: available

Supabase up. From `<scratch>/project`:

```
node <agent-smith>/skills/10x-pipeline/scripts/prepare-run.mjs readiness-check-a
```

Process exit 0, about 63 seconds including `npm ci` and readiness. JSON:

```json
{"root":"<scratch>/project","runRoot":"<scratch>/project/.claude/worktrees/agent-smith-readiness-check-a","worktree":"<scratch>/project/.claude/worktrees/agent-smith-readiness-check-a","branch":"agent-smith/readiness-check-a","case":"created","copied":true,"excludeAdded":false,"notInRun":[],"left":[],"reason":null,"base":{"remote":"origin","branch":"main","behind":0}}
```

Dependencies: the run root has its own `node_modules` directory (a real directory, 657 entries, not a symlink). The scratch project root had no `node_modules` at that point.

Gates, run in the run root:

- `npm run typecheck` exit 1 with 6 errors, all under `review-agent/` (`Cannot find module '@anthropic-ai/claude-agent-sdk'` and two implicit-any errors that follow from it). `review-agent/` is a separate package with its own `package-lock.json`, which the root `npm ci` does not install. A control checkout with a plain `npm ci` (`<scratch>/origin`, no run root involved) gives the same 6 errors. The failure is a property of the project, not of the run root.
- `npm test` first run: exit 1, 132 of 132 test files failed with `Error: Tsconfig not found astro/tsconfigs/strict`. Cause: the run root sits inside the scratch project root, which had a `tsconfig.json` extending `astro/tsconfigs/strict` but no `node_modules`. Vite loaded that parent tsconfig. The control checkout passed (132 files, 2577 tests). After I ran `npm ci` in `<scratch>/project` (a real owner checkout has installed dependencies), the same `npm test` in the run root exited 0: 132 files passed, 2577 tests passed.
- `npm run typecheck` rerun in the run root: same 6 `review-agent/` errors, exit 1.

No `.env` file was copied. The tests passed without one.

## Case 2: unavailable

`npm run db:stop` in the real project directory (exit 0; `status` exit 1; no containers). Then, with a fresh id:

```
node <agent-smith>/skills/10x-pipeline/scripts/prepare-run.mjs readiness-check-b
```

Process exit 0 (the failure is in the JSON). `runRoot` is null and `reason` names the readiness command and the root to retry from. JSON:

```json
{"root":"<scratch>/project","runRoot":null,"worktree":"<scratch>/project/.claude/worktrees/agent-smith-readiness-check-b","branch":"agent-smith/readiness-check-b","case":"created","copied":true,"excludeAdded":false,"notInRun":[],"left":[],"reason":"Retry setup from the original project root <scratch>/project. Readiness command \"npx supabase status\" in <scratch>/project/.claude/worktrees/agent-smith-readiness-check-b: exited with status 1","base":{"remote":"origin","branch":"main","behind":0}}
```

## Case 3: repaired

`npm run db:start` in the real project directory (exit 0), then `npx supabase status` exit 0. Then the same command for the same id:

```
node <agent-smith>/skills/10x-pipeline/scripts/prepare-run.mjs readiness-check-b
```

Process exit 0, about 18 seconds. JSON:

```json
{"root":"<scratch>/project","runRoot":"<scratch>/project/.claude/worktrees/agent-smith-readiness-check-b","worktree":"<scratch>/project/.claude/worktrees/agent-smith-readiness-check-b","branch":"agent-smith/readiness-check-b","case":"reused","copied":false,"excludeAdded":false,"notInRun":[],"left":[],"reason":null}
```

The run root of `readiness-check-b` has its own `node_modules` directory (661 entries, not a symlink).

## What is proved and what is not

Proved on a real lockfile and a real local Supabase stack: a fresh run on a base commit that carries the readiness command gets a worktree-local `node_modules` through `npm ci`, and, once the scratch project root also had its dependencies installed, `npm test` passes there with 132 files and 2577 tests. A readiness command that exits non-zero because the stack is stopped makes setup return `runRoot: null` with a reason that names the command, the worktree and the exit status. After the stack is started, the same call for the same id succeeds and reuses the existing worktree (`case: "reused"`), with no state to clean up by hand. The check did not stop or start anything other than the owner's own stack. Not proved: that `npm run typecheck` passes, because it fails on `review-agent/`, a separate package with its own lockfile that the root install does not cover (the same failure occurs without any run root); that a shared (not stopped) service is rejected, because only the stopped-stack case was exercised, so the "shared" half of the row rests on the project owning isolation of its own readiness command; and that the run reaches an actual first gate inside a pipeline step, because no model was launched. The scratch clone differs from the real checkout in four ways: the base commit carries a policy commit that the real project does not have; the remote is a local clone, so the freshness check compared against a local origin and not the project's real remote; the project root had no `node_modules` for the first test run, which caused the Vite tsconfig failure until I installed them (a real checkout normally has them); and untracked or ignored files of the real checkout (for example `.env` files) were absent, so a gate that needs them could behave differently there.

## Rerun with a readiness command that installs the nested package

Date: 2026-12-17, same agent-smith commit, Node and npm versions as above. The owner approved one rerun to see whether the typecheck gate passes in a fresh run root once the nested package is installed.

Readiness command used: `npm --prefix review-agent ci && npx supabase status`. Setup starts the readiness command with a shell (`shell: args === null` in `prepare-run-gates.mjs`), so the compound command with `&&` is accepted as written. It runs from the selected project root, which is the run root's top, after the root install.

Setup in the scratch directory: I committed the new readiness value in `<scratch>/origin`. `<scratch>/project` had a commit of its own, so a fast-forward was impossible and I merged the origin commit into it. The merge commit contains the new policy, and the base check reported `behind: 0`. I then committed the fresh change id `readiness-check-c`. The scratch project root already had its root `node_modules` from the earlier `npm ci`, as in the repaired setup of case 1. The Supabase stack was started in the real project directory and `npx supabase status` exited 0 before the run. Stack state before this section: stopped. After: stopped again (`npm run db:stop` exit 0, `status` exit 1, no containers).

Command, from `<scratch>/project`:

```
node <agent-smith>/skills/10x-pipeline/scripts/prepare-run.mjs readiness-check-c
```

Process exit 0, about 36 seconds including both installs and the readiness command. JSON:

```json
{"root":"<scratch>/project","runRoot":"<scratch>/project/.claude/worktrees/agent-smith-readiness-check-c","worktree":"<scratch>/project/.claude/worktrees/agent-smith-readiness-check-c","branch":"agent-smith/readiness-check-c","case":"created","copied":true,"excludeAdded":false,"notInRun":[],"left":[],"reason":null,"base":{"remote":"origin","branch":"main","behind":0}}
```

In the run root:

- `node_modules` and `review-agent/node_modules` both exist as real directories, not symlinks.
- `git status --short` printed nothing before the gates and nothing after them, so the generated dependencies are ignored by Git.
- `npm run typecheck`: exit 0, 0 errors, 0 warnings, 8 hints. The 6 `review-agent/` errors of case 1 are gone.
- `npm test`: exit 0, 132 test files passed, 2577 tests passed.
- No `.env` file was copied.

Updated verdict: with a committed readiness command that installs the nested package and checks the local stack, a fresh run root reaches both of the project's first gates green, `npm run typecheck` (exit 0) and `npm test` (132 files, 2577 tests), and the working tree stays clean. The earlier typecheck failure was therefore caused by the nested package's missing install, and the project can fix it by committing this readiness command; the run root itself needs no change. Still not proved: the rejection of a shared (not stopped) service, because only the stopped-stack case was exercised; a run inside a real pipeline step, because no model was launched; and behavior in the real checkout, because this ran in a scratch clone with a local remote, a policy commit the real project does not have, and none of the real checkout's ignored files such as `.env` files. The run root's tests passed here only with root dependencies installed in the scratch project root, as in a real checkout.
