---
date: 2026-11-30T17:34:30+0100
researcher: Claude (Opus 5.5)
git_commit: dc0648e3538e100eb57b5ac128ba2f51fbf96f96
branch: fix/codex-preflight-sync-output (code read from origin/main at dc0648e3)
repository: agent-smith
topic: "Why the Linux Codex permission preflight still refuses after codex-preflight-sync-output, and what to change"
tags: [research, codex, run-codex, permission-probe, gitdir-grant, openspec, linux-sandbox]
status: complete
last_updated: 2026-11-30
last_updated_by: Claude (Opus 5.5)
last_updated_note: "Hosted-runner probe runs 46464322977, 46464492609 and 46464653499 resolved the OpenSpec cause; Blocker 2 findings superseded below."
---

# Research: Linux Codex preflight refusals on the gitdir probe and the OpenSpec CLI proof

**Date**: 2026-11-30T17:34:30+0100
**Researcher**: Claude (Opus 5.5)
**Git Commit**: dc0648e3538e100eb57b5ac128ba2f51fbf96f96 (origin/main; every code anchor below is from that commit)
**Branch**: fix/codex-preflight-sync-output (main checkout; uncommitted CI edits unrelated to this change)
**Repository**: agent-smith

## Research Question

Live KPI runs 46460565110 (codex) and 46460572593 (split) refused at run-codex's permission preflight in all four jobs. What causes each refusal, and which fix keeps ADR-024's guarantees?

## Summary

There are two independent causes, one per chain. The evidence is the decrypted diagnostics bundles `kpi-diag-46460565110-1-*` and `kpi-diag-46460572593-1-*`.

1. **10x chain (both modes): the probe is stricter than the grant ADR-024 chose.**
   - `permission-probe.mjs:14` lists five directories, and line 18 test-writes into each. On a linked worktree one of them is the common dir root `<common>/` itself.
   - `gitdirGrant` (`run-codex.mjs:62-93`) grants only the gitdir plus `<common>/objects`, `<common>/refs` and `<common>/logs`.
   - The ADR-024 amendment "Narrow common-dir grant (2026-11-24)" (lines 92-100) leaves the common root out on purpose: it would open `hooks` and `config`.
   - So the probe fails with `EROFS` on `<common>/.agent-smith-probe-*` before it reaches the commit proof.
   - Reproduced locally (macOS, chmod instead of the sandbox): with `<common>/` read-only, the probe exits 1 with `EACCES` on that file. A `git commit` in the linked worktree still succeeds, printing only the `packed-refs.lock` warning the amendment already records.
   - Fix direction (settled by the ADR, not a new choice): the probe proves exactly the grant set, without the common root.

2. **OpenSpec chain (both modes): the same socketpair defect, not an exec denial.** (Superseded the first finding; see "Follow-up: hosted probe".)
   - `proveOpenspecCli` (`runner-toolkit.mjs:8-12`) calls `execFileSync("openspec", ["--version"])` with the default stdio, `"pipe"` for all three streams.
   - Inside the Codex 0.172.0 Linux sandbox, that call fails with `spawnSync openspec EPERM`. With stdin `"ignore"` the same spawn succeeds.
   - Even then, `openspec` is a Node program whose stdout is a libuv socketpair. Its output is lost (`[]`), so the version check would still fail.
   - With stdin `"ignore"` and stdout on a file in the probe's writable scratch dir, it returns `2.0.0`. Behind a real `pipe(2)` (`openspec --version | cat` in `sh`), it also returns `2.0.0`.
   - Fix direction: keep the proof sandboxed and change only how it spawns the CLI. Moving it to the host stays rejected, because the Codex steps run `openspec` inside the exec sandbox.

The orchestrator's first try without stdin cost one neutral rerun per job and is not a cause.

## Detailed Findings

### Blocker 1: gitdir probe vs grant

- **What the probe writes.** `permission-probe.mjs:14` builds `dirs` from five entries: `gitDir`, `common`, `<common>/objects`, `<common>/refs`, `<common>/refs/heads`.
  - In a main checkout `gitDir === common`, and the `Set` dedupes them.
  - In a linked worktree, `common` is the shared `.git/`.
- **What the grant gives.** `gitdirGrant` returns `[gitDir, <common>/objects, <common>/refs, <common>/logs?]` (`run-codex.mjs:78-93`). The inline table goes to both `codex sandbox` and `exec` (`run-codex.mjs:30-33`).
- **History.** The `dirs` list is unchanged since #157 (`da0725c4`, 2026-11-14), apart from #231 (`0d0886f5`).
  - #157 predates the per-run grant: #281/#287 (`bc49c844`, 2026-11-24) and the narrow common-dir amendment.
  - At #157, the user's own profile granted the whole common dir, so the root write passed.
  - The macOS live acceptance of the narrow grant is a Manual row in `codex-worktree-gitdir-grant/plan.md` (ADR-024 line 102). It ran with a whole-common-dir user grant or without isolation. This is inference: there is no record of a run with only the narrow grant.
- **Live evidence.** 10x/codex job: `Codex output: Error: EROFS: read-only file system, open '/home/runner/work/_temp/kpi-fixture-QxAlF6/source/.git/.agent-smith-probe-…' at permission-probe.mjs:18`, with the grant listing exactly the four paths above. The 10x/split job shows the same at `kpi-fixture-N5vxsa`.
- **Local reproduction (2026-11-30).** Scratch repo plus linked worktree, `chmod a-w <common>`:
  - The current probe exits 1 with `EACCES` at line 15 of the generated file, i.e. the `openSync` on `<common>/.agent-smith-probe-*`.
  - `git add` and `git commit` in the worktree succeed, printing `Unable to create '<common>/packed-refs.lock': Permission denied`.
  - This matches the amendment's observation (line 96). It approximates the Codex sandbox with POSIX permissions, so it is not a Linux sandbox run.
- **Regression test shape.** Run the generated `PERMISSION_PROBE` directly (no fake Codex) against a linked worktree whose common root is `chmod a-w` and whose `objects`/`refs`/`logs` stay writable. Assert exit 0 and a proof JSON.
  - Skip when `process.getuid?.() === 0`, because root ignores mode bits.
  - Existing tests do not exercise the probe's write list: `codex-runner.test.mjs` uses a fake Codex, and only line 781 reads `commonDir`.

### Blocker 2: OpenSpec CLI inside the sandbox (first pass; cause and options superseded by "Follow-up: hosted probe")

- **Where the check runs.** `run-codex.mjs:306-312` writes a probe file whose first statement calls `proveOpenspecCli()` when `required.openspec` is set. On failure it writes `{"toolkitUnavailable":true}`, and the runner refuses with `Codex cannot verify OpenSpec CLI 2.0.0 for <template> inside its sandbox` (`run-codex.mjs:331-333`).
- **Live evidence.** openspec/codex job: `Codex output: spawnSync openspec EPERM`. The openspec/split job shows the same.
- **Why moving it to the host is wrong.** `proveCodexSkill` moved to the host because `codex app-server` is a discovery tool the step itself never needs inside the sandbox (ADR-024 amendment 2026-11-30). The `openspec` CLI is the opposite case: the Codex step runs it inside the exec sandbox (prompt anchors above). A host-side proof would let `os-apply` launch, and the model would then hit the same `EPERM`.
  - The ADR-024 same-config rule ("the existing preflight proves the grant before any model launches", line 86) argues for keeping the proof sandboxed.
- **What is known about the cause.**
  - Spawning works in general: `git` via `execFileSync` with default pipes succeeded in the sandboxed 10x probes.
  - The npm shim is a symlink to a JS file with a `#!/usr/bin/env node` shebang, under `$RUNNER_TEMP` (`/home/runner/work/_temp/kpi-cli/...`). The fixture and run root are also under `_temp`, and they are readable.
  - The probe's own `node` (hostedtoolcache) was started by the sandbox, so exec of a non-`/usr` path is not blocked in every case. Caveat: that exec happens in `codex sandbox -- node …` itself, possibly before seccomp applies.
- **Hypotheses to separate with a probe.** Each is listed with what would confirm it:
  1. seccomp denies `execve` from inside the sandboxed process (any nested exec fails, though `git` passed, so this would have to be path- or binary-specific);
  2. exec of a script with a shebang fails;
  3. the `.bin` symlink resolution;
  4. something specific to `$RUNNER_TEMP`.
  - A probe inside `codex sandbox` should run, each with `fs.writeSync` output:
    - `openspec --version`;
    - `node <realpath of openspec.js> --version`;
    - `/usr/bin/env node --version`;
    - a copied `#!/bin/sh` script in `$RUNNER_TEMP`;
    - `sh -c 'openspec --version'`.
- **Fix options depending on the probe result.**
  - **(a)** If only the shim or shebang path fails, the runner could prove and invoke the CLI as `node <entry>`. The step prompts call `openspec …`, though, so the model would need a wrapper or PATH entry: a bigger change.
  - **(b)** If it is a KPI install-location issue, the fix is CI-only in `live-kpi.yml`: install `openspec` to a location the sandbox can exec, e.g. `npm install -g` into the runner's toolcache prefix. That would be a direct PR, not part of this 10x change.
  - **(c)** If nested exec of non-system binaries is blocked by Codex's Linux sandbox itself, it is a Codex limitation. Record it, and keep the refusal as correct behavior.

### Minor: orchestrator stdin

- Every job's `report.md` lists one neutral rerun with the note "Runner not launched (launched:false): action JSON was not piped to run-codex on stdin". The Sonnet host's first `run-codex` call omitted stdin.
- The runner refused cleanly, and the rerun piped it. Out of scope: no code defect is shown, and the SKILL.md wording already says "Send the entire router action JSON on stdin".

## Code References

- `skills/10x-pipeline/scripts/permission-probe.mjs:14` - probe write list including the common root
- `skills/10x-pipeline/scripts/permission-probe.mjs:18` - `openSync(file, "wx")` that fails with `EROFS`
- `skills/10x-pipeline/scripts/run-codex.mjs:62-93` - `gitdirGrant`, fixed four-path set
- `skills/10x-pipeline/scripts/run-codex.mjs:30-33` - inline-table grant passed to sandbox and exec
- `skills/10x-pipeline/scripts/run-codex.mjs:289-299` - host-side `proveCodexSkill`
- `skills/10x-pipeline/scripts/run-codex.mjs:306-312` - sandboxed probe file with `proveOpenspecCli`
- `skills/10x-pipeline/scripts/run-codex.mjs:331-333` - OpenSpec refusal text
- `skills/10x-pipeline/scripts/runner-toolkit.mjs:8-12` - `proveOpenspecCli`
- `docs/ADR/ADR-024-openai-codex-support.md:86` - same-config rule, preflight proves the grant
- `docs/ADR/ADR-024-openai-codex-support.md:92-102` - narrow common-dir grant, root excluded
- `.github/workflows/live-kpi.yml:112-118` - KPI CLI install under `$RUNNER_TEMP`
- `skills/openspec-pipeline/prompts/os-apply.md:8`, `os-propose.md:19-25`, `os-verify.md:5`, `os-archive.md:7` - in-sandbox `openspec` use

## Architecture Insights

- The preflight is meant to prove exactly what `exec` will have: same profile, same grant. Blocker 1 is a drift where the proof asks for more than `exec` gets. Blocker 2 is a false refusal: the proof's own spawn options (stdin pipe, socketpair stdout) hit the known Linux socketpair defect.
- Host-side proofs fit only checks the model never repeats inside the sandbox. Skill discovery qualifies; the `openspec` CLI does not.

## Historical Context (from prior changes)

- `context/changes/codex-preflight-sync-output/` (merged as #312): made sandbox writes synchronous, which made these reasons visible, and moved skill discovery to the host. Its `evidence/unproven.md` keeps rows 2.5 and 3.6 open, the live passes this change also needs.
- ADR-024 "Narrow common-dir grant (2026-11-24)", from change `codex-worktree-gitdir-grant` (#287): the grant set, and the `packed-refs` exclusion.

## Related Research

- `context/changes/codex-preflight-sync-output/research.md`

## Follow-up: hosted probe (2026-11-30)

The debug branch `debug/codex-openspec-probe` ran a model-free probe workflow (`.github/workflows/codex-openspec-probe.yml` and `openspec-probe.mjs`), never merged.
- **Setup.** GitHub-hosted `ubuntu-latest`, Codex 0.172.0 and OpenSpec 2.0.0 installed exactly as in `live-kpi.yml`, a KPI-shaped `CODEX_HOME/config.toml` (`default_permissions = "kpi"`, `extends = ":workspace"`).
- **Shape.** The same spawn cases ran on the host, inside `codex sandbox` with file stdio, and inside `codex sandbox` launched with Node socketpair stdio as `run-codex` does. The last two gave identical results.

Results inside the sandbox (runs 46464492609 and 46464653499):

| Case | Result |
| --- | --- |
| exact `proveOpenspecCli` call (default stdio) | `EPERM`, `spawnSync openspec` |
| stdin `"ignore"`, stdout/stderr `"pipe"` | spawns, exit 0, stdout `""` |
| stdin `"ignore"`, stdout a file in the scratch dir | `2.0.0` |
| `sh -c 'openspec --version \| cat > file'` | `2.0.0` |
| `sh -c 'openspec list --json \| head …'` | JSON output (`no_openspec_root`, as expected outside a project) |
| `git --version`, `sh` script, `/bin/true` (stdin ignore, pipes) | output kept |
| any Node child (shim, realpath, `node entry.js`, global install, Node-shebang script) with pipes | exit 0, stdout `""` |
| stdout to a file in `$RUNNER_TEMP` outside the workspace | `EROFS` (expected: not a writable root) |

Every `execve` returned 0 in `strace` (run 46464322977), so neither exec of the `$RUNNER_TEMP` shim nor the `#!/usr/bin/env node` shebang is blocked. The superseded hypotheses 1-4 and fix options (a)-(c) under Blocker 2 are all ruled out.

Verdicts on earlier claims:
- "the sandbox cannot run `openspec`": **wrong**. It runs. The spawn fails only with a stdin pipe, and output is lost only on a socketpair stdout.
- "moving the proof to the host would hide a real step failure": **holds as a reason to keep the proof sandboxed**. Whether the exec step's own commands lose output is now likely no: Codex runs model commands through its own spawner, and a real `pipe(2)` keeps Node output in the probe. That is inference; only a live step proves it.
- "the refusal is likely a true negative": **wrong**. It is a false negative caused by the proof's own spawn options.

Fix shape for the plan: in `proveOpenspecCli`, spawn with `stdio: ["ignore", <fd of a file in the probe's scratch dir>, "pipe"]` and read the file. Alternatively spawn through `sh` with a real pipe. The probe already receives the scratch dir as `argv[3]` (`run-codex.mjs:325`), so it needs no new grant. The regression test can assert the spawn options (stdin not piped, stdout not a pipe). The socketpair loss itself is not reproducible on macOS.

## Open Questions

1. ~~Exact cause of `spawnSync openspec EPERM`~~: resolved, see "Follow-up: hosted probe".
2. ~~Agent-smith or CI-only fix~~: agent-smith (`runner-toolkit.mjs`). No CI change is needed for OpenSpec.
3. Whether a live Codex OpenSpec step's own `openspec … --json` commands keep their output. This is expected from the real-pipe result, and the live dispatch in the change's done criteria proves it.
4. Whether the probe should still write into `<common>/refs/heads` separately from `<common>/refs`. It is inside the granted `refs`, so it is harmless. The plan decides whether to keep it as the branch-ref proof.
