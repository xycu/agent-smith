---
date: 2026-11-30T16:21:05+0100
researcher: Claude Opus 5.5 (Claude Code), for Błażej Ksycki
git_commit: 9851ef2c
branch: fix/codex-preflight-sync-output
repository: xycu/agent-smith
topic: "Why the Codex permission preflight fails silently on Linux, and what really fails"
tags: [research, codebase, run-codex, permission-probe, runner-toolkit, codex-sandbox, live-kpi]
status: complete
last_updated: 2026-11-30
last_updated_by: Claude Opus 5.5 (Claude Code)
---

# Research: Why the Codex permission preflight fails silently on Linux, and what really fails

**Date**: 2026-11-30T16:21:05+0100
**Researcher**: Claude Opus 5.5 (Claude Code), for Błażej Ksycki
**Git Commit**: 9851ef2c (origin/main; the files cited below are unchanged on this branch)
**Branch**: fix/codex-preflight-sync-output
**Repository**: xycu/agent-smith

## Research Question

From `change.md`: on Linux, `run-codex.mjs`'s permission preflight refuses with "Preflight exit: code 1" and no stdout or stderr (Live KPI runs 46443955589 and 46443961504). Why is the output lost, and what is the real cause of exit 1?

## Summary

There are two separate defects. The first hides the second.

1. **Lost output.** On the GitHub-hosted runner (Ubuntu 26.04, Codex 0.172.0), Codex's Linux sandbox seccomp filter returns `EPERM` for `getsockname`. A Node child inside `codex sandbox` whose stdout or stderr is a Unix socketpair cannot classify that handle. Node then makes `process.stdout` and `process.stderr` a plain `Writable` with no handle, and it discards every write. Node's `spawn` with `stdio: "pipe"` creates such a socketpair, and so does `run-codex.mjs:250`. The child still exits with its own status. `fs.writeSync(1|2, …)`, a file on stdout and a shell pipe keep the output. This holds for every Linux host that runs `run-codex.mjs`, not only CI. macOS (Seatbelt) did not show it in the same test.
2. **The real exit 1.** The toolkit check (`proveCodexToolkit`, `runner-toolkit.mjs:13`) starts `codex app-server --stdio` *inside* the preflight sandbox. On the runner that nested `app-server` exits 1, because `CODEX_HOME` is read-only inside the sandbox and it cannot open `CODEX_HOME/state_5.sqlite`. Moving the database with `-c sqlite_home=<tmp>` or `CODEX_SQLITE_HOME=<tmp>` gets further but still fails. `app-server` then tries to start its own bubblewrap sandbox ("Codex's Linux sandbox uses bubblewrap and needs access to create user namespaces") and ends with "Read-only file system (os error 30)". The probe's catch writes `{"toolkitUnavailable":true}` with async `process.stdout.write` (`run-codex.mjs:293`), which defect 1 loses. So the runner's specific toolkit refusal (`:314`) never matches, and the generic "cannot verify required Git capability … Preflight exit: code 1" refusal (`:317-323`) appears instead. The probe's Git part was not reached in those runs, so it is not shown to fail. Inside the sandbox, `execFileSync("git", …)` works (runner probe).

Settled: making the probe's writes synchronous fixes defect 1 (draft in git stash). It does not fix defect 2. Under this design, toolkit discovery through `app-server` cannot succeed inside the Linux sandbox. The plan has to choose where toolkit discovery runs.

## Detailed Findings

### Evidence runs (GitHub-hosted runner, branch `debug/codex-sandbox-probe`, now deleted; local ref `refs/archive/debug-codex-sandbox-probe` keeps its commits)

All four runs used Codex 0.172.0, Node 24.22.3, kernel 7.0.0-1020-azure and Ubuntu 26.04.1, with a fixture-shaped environment: the `localEnv` variables of `tools/live-kpi-run.mjs:57-66` and the `config.toml` of `configureCodex` (`tools/live-kpi-run.mjs:100-109`), `[permissions.kpi] extends = ":workspace"`.

- **Run 46445822468, shell parent (stdout is a pipe):** `codex sandbox -- node -e "process.stdout.write('sandbox ok')"` printed `sandbox ok` and exited 0. It did so both before and after `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0`; the default value was `1`. `/bin/sh -c 'echo hi; echo err >&2; exit 4'` kept both streams and exit 4. `bwrap --unshare-user` and `unshare -Ur` both worked directly.
- **Run 46446025573, Node parent with `spawnSync(…, { stdio: ["ignore","pipe","pipe"] })`:** with the same `node -e` command, stdout was `""` and the exit was 0. It was the same with five environments: `localEnv`, `localEnv` plus `USER`, the full runner environment, `localEnv` without `GIT_*`, and `localEnv` without `XDG_*`. The same `/bin/sh` command kept `hi`, `err` and exit 4.
- **Run 46446198319, Node parent:** `fs.writeSync(1, …)` kept the output, and so did a file as stdout, `sh -c "… | cat"` and a file written from inside the sandbox. A sandboxed `console.error('to stderr'); process.exitCode = 5` gave stderr `""` and exit 5.
- **Run 46448866589, Node parent, inner script reporting through `writeSync`:**
  - stdout handle: `fstat(1).isSocket() === true`. `process.stdout` is `Writable` with no `_handle`; outside the sandbox it is `Socket` with a `Pipe` handle. With a file as stdout it is `SyncWriteStream`.
  - A strace of failed syscalls shows `getsockname(1, …) = -1 EPERM` and `getsockname(2, …) = -1 EPERM` in the Node child. It also shows `io_uring_setup = -1 EPERM`, which libuv tolerates.
  - Inside the sandbox, `execFileSync("git", ["--version"])` works. `spawnSync` returns stdout and status 0, but sets `error: spawnSync git EPERM`. An async `spawn("sh")` read through `on("data")` works.
  - `codex app-server --stdio`, started inside the sandbox with `initialize`, exits 1: "failed to open state DB at …/home/.codex/state_5.sqlite … (code: 14) unable to open database file". Outside the sandbox the same call answers `initialize`.
- **Run 46449119264:** inside the sandbox, `app-server` with `-c sqlite_home=<tmp dir>`, or with `CODEX_SQLITE_HOME=<tmp dir>`, exits 1. Its stderr reads "Codex's Linux sandbox uses bubblewrap and needs access to create user namespaces." and "Error: Read-only file system (os error 30)". Both variants answer `initialize` outside the sandbox.
- **macOS 27.2 locally, Codex 0.172.0:** the same inner script under `codex sandbox` keeps async stdout, because stdout is a FIFO there. All three `app-server` variants answer `initialize`. This is why the defect does not show on the owner's machine.
- **Docker on macOS (Debian bookworm, Ubuntu 24.04 with system bwrap, `--privileged`):** async stdout survived. Those tests used a shell pipe as the parent's stdout, so they never created the socketpair condition. An unprivileged container failed with an explicit bwrap error, exit 1.

### Preflight path in `run-codex.mjs`

- The probe file is the header plus `PERMISSION_PROBE` (`skills/10x-pipeline/scripts/run-codex.mjs:290-295`). The toolkit catch writes `{"toolkitUnavailable":true}` with async `process.stdout.write` and swallows the error (`:293`).
- The launch is `codex sandbox <configArgs without -C ROOT> -- node probe ROOT temp` (`:308`), started through `launch`, `spawn(…, stdio: ["pipe","pipe","pipe"])` (`:250`). That socketpair is the condition of defect 1.
- Refusals after it, in order:
  - timeout + `detail()` (`:312`)
  - cancelled (`:313`)
  - code ≠ 0 with stdout exactly `{"toolkitUnavailable":true}` → toolkit refusal, *without* `detail()` (`:314-316`)
  - error, stream error or code ≠ 0 → "cannot verify required Git capability … Preflight exit: … No model launched." + `detail()` + optional "Preflight stdout:" (`:317-323`)
  - exit 0 with unparseable stdout → "Codex sandbox returned no verifiable permission proof." (`:325`)
  - proof without a valid commit → "proof is incomplete" (`:326`)
- `detail()` appends the grant status and the last 512 bytes of Codex's stderr (`:95`, `:299-303`).
- `PERMISSION_PROBE` writes the proof with async `process.stdout.write` (`skills/10x-pipeline/scripts/permission-probe.mjs:34`). Its Git calls use `execFileSync` (`:11`), which works inside the sandbox (run 46448866589).
- `proveCodexToolkit` (`skills/10x-pipeline/scripts/runner-toolkit.mjs:6-50`):
  - With `openspec` required, it runs `execFileSync("openspec", ["--version"])` and requires `2.0.0` (`:7`).
  - With no `skill`, it returns (`:10`).
  - Otherwise it spawns `codex [-c profile=…] app-server --stdio` (`:13`), reads its stdout with `for await` (`:23`) and looks for exactly one enabled skill with that name (`:38`).
  - Both chains pass a skill in the existing test (`skills/10x-pipeline/test/codex-runner.test.mjs` "Codex discovers the retained executor skill …", `required` is `10x-e2e` or `openspec-propose`). Both chains therefore reach `app-server`, which matches both Live KPI chains failing.

### Other sandboxed Node paths

- `init-permissions.mjs:34-43` (`codexDiagnostic`) runs `codex sandbox … -- node -e ""` and reads only Codex's own stderr and status. Defect 1 does not affect it.
- `tools/live-kpi-run.mjs:222` (origin/main) is the Live KPI setup probe. It used async `process.stdout.write('sandbox ok')` and did not check the output, so it passed while the output was lost (bundle of run 46443961504: status 0, stdout `""`, 94 ms). The uncommitted Live KPI edit on this branch uses `writeSync` and requires `sandbox ok`.
- Other Codex spawns (`run-codex.mjs:105` metadata `app-server`, `:373` `codex exec`, `init-usage.mjs:13`) run on the host, not inside a sandbox.
- Gap: commands that the model itself runs inside `codex exec` were not audited for async Node output.

### Tests

- The fake `codex sandbox` (`skills/10x-pipeline/test/codex-helpers.mjs:118-133`) runs the real probe only in mode `checkToolkit`. It forwards the probe's stdout but not its stderr, and its fake `app-server` (`:54-93`) runs on the host. No test can show the Linux seccomp loss or the read-only `CODEX_HOME`.
- Untested refusals: "no verifiable permission proof" (exit 0, empty stdout), "proof is incomplete", the preflight timeout, and the exact toolkit refusal text.

## Code References

- `skills/10x-pipeline/scripts/run-codex.mjs:250` — `launch` spawns with `stdio: ["pipe","pipe","pipe"]` (socketpair)
- `skills/10x-pipeline/scripts/run-codex.mjs:290-295` — probe file; toolkit catch with async write and swallowed error
- `skills/10x-pipeline/scripts/run-codex.mjs:308-326` — preflight launch and refusals
- `skills/10x-pipeline/scripts/permission-probe.mjs:34` — proof written with async `process.stdout.write`
- `skills/10x-pipeline/scripts/runner-toolkit.mjs:13-43` — nested `codex app-server --stdio` inside the sandbox
- `skills/10x-pipeline/scripts/init-permissions.mjs:34-43` — sandbox diagnostic that reads only Codex stderr
- `tools/live-kpi-run.mjs:220-223` — Live KPI setup sandbox probe
- `skills/10x-pipeline/test/codex-helpers.mjs:54-93,118-133` — fake app-server and fake sandbox

## Architecture Insights

- The preflight runs inside the native sandbox on purpose. It must use the same config selection, cwd and grant as `exec`, and it fails closed (`docs/REFERENCE.md:44`, ADR-024 `docs/ADR/ADR-024-openai-codex-support.md:24,32`). Any fix keeps the Git proof inside the sandbox.
- Toolkit discovery was added later, inside that same sandbox (`context/changes/provider-mode-split/plan.md`, #231). On Linux it starts a second Codex inside the first sandbox, which needs a writable `CODEX_HOME` and its own user namespace. Neither exists there. No `docs/REFERENCE.md` paragraph describes this nesting (Explore agent search).
- Output contract: the runner trusts only the probe's stdout for success and for the toolkit marker. Any in-sandbox Node output must use synchronous writes on Linux, or stdio that is not a socket.

## Historical Context (from prior changes)

- `context/archive/2026-11-13-openai-codex-support/plan.md` — introduced the model-free permission probe. Still holds: a probe that cannot verify Git capability stops the launch.
- `context/changes/provider-mode-split/plan.md` — introduced `proveCodexToolkit` and the 4 MiB discovery cap (F7). It assumed `app-server` runs inside the sandbox. That assumption is contradicted on Linux by run 46448866589, and it holds on macOS.
- `context/archive/2026-11-24-codex-run-gitdir-grant/plan.md` and `context/archive/2026-11-24-codex-worktree-gitdir-grant/research.md:36` — per-run gitdir grant. Not contradicted. The grant was present in the failed runs and is not the cause.
- `docs/ADR/ADR-025-hosted-live-kpi-runs.md:37` (Amendment 4, committed) said "the likely cause is the Ubuntu 24.04 image, which blocks unprivileged user namespaces through AppArmor". That is **contradicted**: the runner is now Ubuntu 26.04, and the sandbox runs with the default `apparmor_restrict_unprivileged_userns=1` (run 46445822468). Its other claims hold: no OpenAI model launched, and a setup failure is recorded before billing. Its claim that the setup probe "proves the sandbox starts" is **partial**: the probe did not check output, so it passed while output was lost. An uncommitted Amendment 5 on this branch corrects this.

## Related Research

- `context/changes/live-kpi-runs/research.md:52,128` — the Live KPI change, whose archive waits on codex/split runs passing.
- `context/archive/2026-11-24-codex-worktree-gitdir-grant/research.md` — the gitdir grant research.

## Open Questions

1. **Where should toolkit discovery run?** It cannot run inside the Linux sandbox. These are options for the plan, not decisions:
   - (a) Run discovery on the host before the sandboxed Git proof, with the same profile, cwd and `CODEX_HOME`. The run-codex metadata `app-server` at `run-codex.mjs:105` already runs on the host.
   - (b) Keep it inside, but give it a writable scratch `CODEX_HOME` and turn off the nested sandbox. This is unproven, and a scratch `CODEX_HOME` would not see the user's skills or config.
   - (c) Read the skill on disk instead of asking `app-server`.

   Each option weakens the "same as exec" proof of ADR-024 to a different degree.
2. Does `codex exec` itself, run by `run-codex.mjs` on Linux, need a writable `CODEX_HOME` and nested namespaces for its own tool sandbox? It runs on the host, so this is likely fine. No Linux exec run has happened yet to confirm it.
3. Commands that the model runs inside `exec` were not audited for async Node output (Explore agent gap).
4. Defect 1's fix is drafted in git stash `run-codex preflight sync output (draft fix, …)`. The draft also makes the toolkit refusal carry `detail()` with the reason. The plan should decide whether a sandboxed child's stderr is the right channel for that reason, given defect 1.
