# Linux Codex preflight refusals Implementation Plan

## Overview

Two false refusals stop every hosted-runner Codex dispatch before a model launches. In the 10x chain, the sandboxed permission probe test-writes into the git common dir root, which ADR-024's narrow grant never covers. In the OpenSpec chain, `proveOpenspecCli` spawns `openspec` with a stdin pipe and a socketpair stdout, which Codex's Linux sandbox rejects (`EPERM`) or silently drops. This plan makes the probe prove exactly the granted set and makes the CLI proof spawn in a way the sandbox allows, each with a regression test, then records the evidence in `docs/REFERENCE.md` and an ADR-024 amendment.

## Current State Analysis

- `PERMISSION_PROBE` (`skills/10x-pipeline/scripts/permission-probe.mjs:14`) builds `dirs` from `gitDir`, `common`, `<common>/objects`, `<common>/refs` and `<common>/refs/heads`, then test-writes `.agent-smith-probe-*` into each (line 18). In a linked worktree `common` is the shared `.git/` root.
- `gitdirGrant` (`skills/10x-pipeline/scripts/run-codex.mjs:62-93`) grants only the gitdir plus the realpathed `<common>/objects`, `<common>/refs` and, when present, `<common>/logs`. ADR-024 "Narrow common-dir grant (2026-11-24)" leaves the root out on purpose, because it would open `hooks` and `config`. The probe therefore fails with `EROFS` on the root before reaching its commit proof (hosted runs 46460565110 and 46460572593, `permission-probe.mjs:18`).
- `proveOpenspecCli` (`skills/10x-pipeline/scripts/runner-toolkit.mjs:8-12`) calls `execFileSync("openspec", ["--version"], { timeout, encoding })` with default `"pipe"` stdio. The probe file written by `run-codex.mjs:306-312` calls it first when `required.openspec` is set, and `run-codex.mjs:331-333` turns its failure into the refusal `Codex cannot verify OpenSpec CLI 2.0.0 ...`.
- Hosted probe evidence (research.md, "Follow-up: hosted probe", runs 46464322977, 46464492609, 46464653499): inside `codex sandbox`, a stdin pipe makes the spawn fail with `EPERM`; with stdin `"ignore"` and pipe stdout the spawn succeeds but the Node child's output is lost; with stdin `"ignore"` and stdout on a file in the scratch dir, or behind a real `pipe(2)` through `sh`, `openspec --version` returns `2.0.0`. Every `execve` succeeded, so exec of the shim and its shebang is not blocked.
- The probe already receives the writable scratch dir as `argv[3]` (`run-codex.mjs:325`), so no new grant is needed.
- Tests: `skills/10x-pipeline/test/codex-runner.test.mjs` uses a fake Codex and never exercises the probe's write list. Its test "Codex discovers the retained executor skill on the host and the required OpenSpec CLI inside its sandbox before exec" (line ~695) runs a fake `bin/openspec` shell script that prints `2.0.0` or `1.0.0`, and expects the reason `OpenSpec 2.0.0 is required`.

## Desired End State

- The probe writes only into the gitdir, `<common>/objects`, `<common>/refs`, `<common>/refs/heads` and, when it exists, `<common>/logs`; it never writes into the common dir root of a linked worktree. A commit in a linked worktree whose common root is read-only passes the probe.
- `proveOpenspecCli` spawns `openspec --version` with stdin ignored and stdout (and stderr) on a file in the probe's scratch dir, never a pipe or socketpair, and keeps the version check and its reason text.
- A model-free regression test per fix, `docs/REFERENCE.md` and an ADR-024 amendment describe both, and the hosted evidence is cited.
- Verify: the covering test file passes; a live codex and split Live KPI dispatch passes the preflight in both chains (Manual).

### Key Discoveries:

- `permission-probe.mjs:14` — the only place the root enters the list; in a main checkout `gitDir === common`, and the `Set` dedupes, so removing `common` as its own entry changes nothing there (the root is the gitdir).
- `run-codex.mjs:325` — `process.argv[3]` is the scratch dir inside the probe, available before `PERMISSION_PROBE` destructures `[root, scratch]`.
- Local reproduction in research.md: a `git commit` in a linked worktree succeeds with a read-only common root (only a `packed-refs.lock` warning), so dropping the root write loses no commit capability the probe's own commit proof checks.
- `skills/10x-pipeline/test/no-recursive-delete.test.mjs` guards the recursive-delete ban; tests use `removeTree` and restore chmod before cleanup.

## What We're NOT Doing

- Widening `gitdirGrant`: the ADR-024 narrow grant stays, so `hooks` and `config` stay denied.
- Moving `proveOpenspecCli` to the host: the Codex steps run `openspec` inside the exec sandbox, so the proof stays sandboxed (ADR-024 same-config rule).
- Any `live-kpi.yml` change; the install location is not a cause.
- The orchestrator's missing-stdin first try: no code defect, one neutral rerun, out of scope.
- Reproducing the Linux socketpair loss on macOS; the test asserts the spawn options instead.
- Spawning `openspec` through `sh` with a real pipe: the file-descriptor variant needs no extra process and no new grant.

## Implementation Approach

Fix each refusal at its source and prove it model-free. For the probe, shrink the list to the grant set; for the CLI proof, change only the spawn options and read the version back from the scratch file. The probe runs both fixes in the same sandbox, so order is independent, but docs come last so they cite the final behavior. The decision on the open question (keep `<common>/refs/heads`) is: keep it, as the branch-ref proof; it sits inside the granted `refs`, so it is harmless and unchanged.

## Phase 1: Probe proves exactly the grant set

### Overview

Remove the common-root write and add the optional `logs` write so the probe matches `gitdirGrant`, with a regression test on a linked worktree whose common root is read-only.

### Changes Required:

#### 1. Probe write list

**File**: `skills/10x-pipeline/scripts/permission-probe.mjs`

**Intent**: Stop test-writing into the common dir root and prove the same four-path set the runner grants (gitdir, common `objects`, `refs`, `logs`), plus the existing `refs/heads` branch-ref proof. Keep the header comment accurate about what is proved.

**Contract**: `dirs` becomes `gitDir`, `<common>/objects`, `<common>/refs`, `<common>/refs/heads`, and `<common>/logs` only when that directory exists (a repository without reflogs has none, as in `gitdirGrant`). The `Set` still dedupes; in a main checkout `gitDir === common`, so the root is still written as the gitdir, which that case's user profile covers. No other part of the generated source changes, and it stays free of async stdout/stderr writes. Keep the whole `dirs` list on the one `const dirs` line so criterion 1.3 can read it: the line must no longer contain the root element `gitDir, common,` (`grep -c "gitDir, common," skills/10x-pipeline/scripts/permission-probe.mjs` prints 0). The remaining `path.join(common, ...)` entries are not the root.

#### 2. Regression test

**File**: `skills/10x-pipeline/test/codex-runner.test.mjs`

**Intent**: Run the generated `PERMISSION_PROBE` directly (no fake Codex) against a linked worktree whose common root is read-only while `objects`, `refs` and `logs` stay writable, and assert it passes. Skip when running as root, because root ignores mode bits.

**Contract**: New `test(...)` whose name contains `permission probe` (the criteria filter on it). Reuse the file's existing `grantFixture("policy-profile")` (linked run root of a sibling repository, `logs` present) with `commonDir(w)`, instead of building a second linked-worktree fixture; add `gitEnv` to the `helpers.mjs` import and pass `env: gitEnv(w.project)` so the host's git config cannot reach the probe's commit proof. Steps: write `PERMISSION_PROBE` to a scratch `.mjs` file, create a fresh scratch dir with `fs.mkdtempSync` under `w.project.base`, `chmod a-w` the common root, run `node <file> <w.project.root> <scratch>` with `spawnSync`, assert exit 0 and a JSON proof with a 40-or-more hex `commit` and `commonDir` equal to `commonDir(w)`. Then, one at a time with the root still read-only, make `objects`, then `logs`, read-only: each run exits nonzero (the probe still writes the granted dirs, `logs` included). Last, remove `logs` with `removeTree` and assert exit 0 (an absent `logs` is skipped). In `finally`, restore every changed mode (`chmod u+w`) before cleanup. Guard: `{ skip: process.getuid?.() === 0 || process.platform === "win32" }`.

### Success Criteria:

#### Automated Verification:

- Probe regression test passes: `node --test --test-name-pattern="permission probe" skills/10x-pipeline/test/codex-runner.test.mjs`
- Covering test file passes: `node --test skills/10x-pipeline/test/codex-runner.test.mjs`
- The probe source no longer lists the bare common root: `grep -n "const dirs" skills/10x-pipeline/scripts/permission-probe.mjs` shows no standalone `common,` entry
- Recursive-delete guard passes: `node --test skills/10x-pipeline/test/no-recursive-delete.test.mjs`

#### Manual Verification:

- None for this phase; the live pass is Phase 3.

**Implementation Note**: After completing this phase and all automated verification passes, continue to the next phase; no human pause is needed.

---

## Phase 2: OpenSpec CLI proof avoids pipe stdio

### Overview

Spawn `openspec --version` with stdin ignored and stdout on a scratch file, and test the spawn options.

### Changes Required:

#### 1. Spawn options of the CLI proof

**File**: `skills/10x-pipeline/scripts/runner-toolkit.mjs`

**Intent**: Replace the default-pipe `execFileSync` with a synchronous spawn whose stdin is `"ignore"` and whose stdout and stderr are the same file in the probe's scratch dir, then read the version from that file. Keep the 5 s timeout, the exact `2.0.0` requirement and the error text `OpenSpec 2.0.0 is required in the execution environment.`.

**Contract**: `proveOpenspecCli(scratch)` takes the scratch directory. It opens `<scratch>/openspec-version` for writing, calls `spawnSync("openspec", ["--version"], { timeout: 5000, stdio: ["ignore", fd, fd] })`, closes the fd in `finally`, rethrows `result.error` (for example `ENOENT`) and, on a nonzero status or a trimmed output other than `2.0.0`, throws the required-version error with the captured output appended so the refusal's ` Codex output:` tail stays informative. No pipe or socketpair is created. A short comment states the why (Linux sandbox: stdin pipe gives `EPERM`, socketpair stdout drops a Node child's output; runs 46464322977, 46464492609, 46464653499).

#### 2. Caller passes the scratch dir

**File**: `skills/10x-pipeline/scripts/run-codex.mjs`

**Intent**: The generated probe calls `proveOpenspecCli(process.argv[3])`, because the scratch dir is `argv[3]` (`run-codex.mjs:325`).

**Contract**: One-token change inside the template string at `run-codex.mjs:309`; the `toolkitUnavailable` handling and synchronous writes stay as they are.

#### 3. Spawn-options regression test

**File**: `skills/10x-pipeline/test/codex-runner.test.mjs`

**Intent**: Assert, against a real spawn on any platform, that the CLI proof gives `openspec` no stdin pipe and a regular-file stdout, and that the version check still rejects other versions.

**Contract**: New `test(...)` whose name contains `OpenSpec CLI proof` (the criteria filter on it) that writes a fake `openspec` Node script (`#!/usr/bin/env node`, mode 0o755) into a temp bin dir. The script `fs.fstatSync`es fd 0 and fd 1 and appends `{ stdinFifo: isFIFO, stdinSocket: isSocket, stdoutFile: isFile }` as JSON to a record file named by an env var, then prints a version taken from another env var. The test runs `proveOpenspecCli(scratch)` in a child `node --input-type=module -e` process with `PATH` prefixed by the bin dir (mirroring the existing `proveCodexSkill` spawnSync pattern at line ~720), asserts exit 0 for `2.0.0`, the record shows stdin neither a pipe nor a socket (`stdinFifo` and `stdinSocket` false) and `stdoutFile` true, and that `1.0.0` exits 1 with `OpenSpec 2.0.0 is required` in stderr. The existing fake-`openspec` shell-script assertions (`1.0.0` refusal reason, `2.0.0` success) keep covering the end-to-end refusal text and need no change.

### Success Criteria:

#### Automated Verification:

- Spawn-options regression test passes: `node --test --test-name-pattern="OpenSpec CLI proof" skills/10x-pipeline/test/codex-runner.test.mjs`
- Covering test file passes (existing OpenSpec refusal tests included): `node --test skills/10x-pipeline/test/codex-runner.test.mjs`
- No default-pipe `execFileSync("openspec"` remains: `grep -n 'execFileSync("openspec"' skills/10x-pipeline/scripts/runner-toolkit.mjs` prints nothing
- The sync-writes guard still passes in the same file (test "the sandboxed permission probe writes only synchronously")

#### Manual Verification:

- None for this phase; the live pass is Phase 3.

**Implementation Note**: Continue to the next phase once the automated rows pass.

---

## Phase 3: Docs, ADR amendment and live acceptance

### Overview

Describe both fixes where the project documents routing and decisions, and record the live acceptance as a Manual check.

### Changes Required:

#### 1. REFERENCE.md

**File**: `docs/REFERENCE.md`

**Intent**: Bring the Codex preflight paragraphs in line with the new behavior (grep every doc for the old behavior, per `context/foundation/lessons.md`).

**Contract**: In "Codex and provider dispatch": the paragraph beginning "Before launching, a model-free native sandbox probe" says the probe writes into the same paths the grant covers (gitdir, common `objects`, `refs`, `refs/heads`, and `logs` when it exists) and never into the common dir root of a linked worktree. The paragraph beginning "Before that probe, skill discovery runs on the host" says the OpenSpec check spawns `openspec --version` with stdin ignored and output on a file in the probe's scratch dir, never a pipe, and why. The "Per-run gitdir grant" paragraph gains one sentence that the probe proves exactly this set. Use grep for `common dir`, `openspec --version` and `permission probe` across `docs/`, `skills/` prompts/README and `AGENTS.md` and fix any other statement of the old behavior.

#### 2. ADR-024 amendment

**File**: `docs/ADR/ADR-024-openai-codex-support.md` (and the one-line summary in `docs/ADR/README.md`)

**Intent**: Add an amendment, dated 2026-11-30, titled for the Linux preflight grants, with Context, Decision, Rejected, Residual risk and Verification in the style of the existing amendments.

**Contract**: Context cites Live KPI runs 46460565110 and 46460572593 (probe `EROFS` on `<common>/.agent-smith-probe-*`, `spawnSync openspec EPERM`) and the hosted probe runs 46464322977 (strace: every `execve` returned 0), 46464492609 and 46464653499 (spawn matrix: stdin pipe `EPERM`, socketpair stdout lost, file stdout and `sh` pipe return `2.0.0`). Decision: the probe proves exactly the narrow set and never the common root; the CLI proof stays sandboxed with stdin ignored and file stdout. Rejected: widening the grant to the common root (opens `hooks` and `config`); moving the proof to the host (steps run `openspec` in the sandbox); `sh` with a real pipe (extra process, same result); install-location or `node <entry>` workarounds (ruled out by the strace evidence). Residual risk: whether a live Codex OpenSpec step's own `--json` output survives is inference from the real-pipe result until a live dispatch; Linux socketpair loss is not reproducible on macOS. Verification: the two regression tests and the live dispatch row. The README summary line gets a short clause for the amendment.

### Success Criteria:

#### Automated Verification:

- Docs mention the new probe set and spawn options: `grep -n "never into the common" docs/REFERENCE.md` and `grep -n "stdin ignored" docs/REFERENCE.md` each print a line
- ADR amendment present with all three evidence runs: `grep -c "46464322977\|46464492609\|46464653499" docs/ADR/ADR-024-openai-codex-support.md` prints at least 3
- AGENTS.md size guard passes: `node --test tools/test/agents-md-size.test.mjs`
- Skill-loop guard passes: `node --test skills/10x-pipeline/test/skill-loop.test.mjs`
- Covering test file still passes: `node --test skills/10x-pipeline/test/codex-runner.test.mjs`

#### Manual Verification:

- A live Live KPI dispatch on the hosted runner in codex mode passes the Codex permission preflight in both the 10x and OpenSpec chains, or names a real different cause
- A live Live KPI dispatch in split mode passes the preflight in both chains, and an OpenSpec Codex step's own `openspec ... --json` commands keep their output

**Implementation Note**: The Manual rows need a pushed branch and hosted runners, so they close after the pull request merges; they are not run locally.

---

## Testing Strategy

### Unit Tests:

- Probe against a linked worktree with a read-only common root: exit 0, proof JSON; with a read-only `objects`: exit nonzero.
- `proveOpenspecCli` spawn options: stdin not a pipe or socket, stdout a regular file; `2.0.0` accepted, `1.0.0` rejected with the required-version text.
- Existing fake-Codex tests (OpenSpec refusal reason, synchronous-writes guard, gitdir grant argv) stay green.

### Integration Tests:

- The existing fake-Codex runner flow exercises the changed probe file end to end (the fake sandbox runs the real probe with the fixture's `bin/openspec` shell script).

### Manual Testing Steps:

1. Dispatch Live KPI in codex mode; confirm both chains pass the preflight and launch a model.
2. Dispatch it in split mode; confirm the same, and read an OpenSpec step's `openspec list --json` output in its transcript.

## Performance Considerations

None; one extra file open and a smaller directory list in a 30 s preflight.

## Migration Notes

None. No policy key, envelope field or on-disk format changes. `preflight.grant` is unchanged.

## References

- Related research: `context/changes/codex-preflight-linux-grants/research.md`
- Prior changes: `context/changes/codex-preflight-sync-output/`, `context/changes/codex-worktree-gitdir-grant/` (archived under `context/archive/` once closed)
- Code: `skills/10x-pipeline/scripts/permission-probe.mjs:14`, `skills/10x-pipeline/scripts/run-codex.mjs:62-93`, `skills/10x-pipeline/scripts/run-codex.mjs:306-333`, `skills/10x-pipeline/scripts/runner-toolkit.mjs:8-12`
- Decisions: `docs/ADR/ADR-024-openai-codex-support.md` (narrow common-dir grant, host skill discovery and synchronous probe output)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Probe proves exactly the grant set

#### Automated

- [x] 1.1 Probe regression test passes: `node --test --test-name-pattern="permission probe" skills/10x-pipeline/test/codex-runner.test.mjs` — 4d77b0cd
- [x] 1.2 Covering test file passes: `node --test skills/10x-pipeline/test/codex-runner.test.mjs` — 4d77b0cd
- [x] 1.3 The probe source no longer lists the bare common root: `grep -n "const dirs" skills/10x-pipeline/scripts/permission-probe.mjs` shows no standalone `common,` entry — 4d77b0cd
- [x] 1.4 Recursive-delete guard passes: `node --test skills/10x-pipeline/test/no-recursive-delete.test.mjs` — 4d77b0cd

### Phase 2: OpenSpec CLI proof avoids pipe stdio

#### Automated

- [x] 2.1 Spawn-options regression test passes: `node --test --test-name-pattern="OpenSpec CLI proof" skills/10x-pipeline/test/codex-runner.test.mjs` — e937e912
- [x] 2.2 Covering test file passes (existing OpenSpec refusal tests included): `node --test skills/10x-pipeline/test/codex-runner.test.mjs` — e937e912
- [x] 2.3 No default-pipe `execFileSync("openspec"` remains: `grep -n 'execFileSync("openspec"' skills/10x-pipeline/scripts/runner-toolkit.mjs` prints nothing — e937e912
- [x] 2.4 The sync-writes guard still passes in the same file (test "the sandboxed permission probe writes only synchronously") — e937e912

### Phase 3: Docs, ADR amendment and live acceptance

#### Automated

- [x] 3.1 Docs mention the new probe set and spawn options: `grep -n "never into the common" docs/REFERENCE.md` and `grep -n "stdin ignored" docs/REFERENCE.md` each print a line — 0c904665
- [x] 3.2 ADR amendment present with all three evidence runs: `grep -c "46464322977\|46464492609\|46464653499" docs/ADR/ADR-024-openai-codex-support.md` prints at least 3 — 0c904665
- [x] 3.3 AGENTS.md size guard passes: `node --test tools/test/agents-md-size.test.mjs` — 0c904665
- [x] 3.4 Skill-loop guard passes: `node --test skills/10x-pipeline/test/skill-loop.test.mjs` — 0c904665
- [x] 3.5 Covering test file still passes: `node --test skills/10x-pipeline/test/codex-runner.test.mjs` — 0c904665

#### Manual

- [x] 3.6 A live Live KPI dispatch on the hosted runner in codex mode passes the Codex permission preflight in both the 10x and OpenSpec chains, or names a real different cause — evidence: evidence/judgment-3.6-hosted-preflight.md
- [ ] 3.7 A live Live KPI dispatch in split mode passes the preflight in both chains, and an OpenSpec Codex step's own `openspec ... --json` commands keep their output
