# Keep the Codex permission preflight's output on Linux Implementation Plan

## Overview

Fix both Linux defects in `run-codex.mjs`'s Codex permission preflight (research.md Summary). Defect 1: a sandboxed Node child whose stdout or stderr is Node's socketpair loses every async write, so the Git proof, the toolkit marker and every failure reason vanish. Defect 2: toolkit discovery starts `codex app-server --stdio` inside the Linux sandbox, where it cannot start (read-only `CODEX_HOME`, no nested user namespace), so every Linux run refuses with "Preflight exit: code 1". The Git capability proof stays sandboxed; skill discovery moves to the host.

## Current State Analysis

- The sandboxed probe is a generated header plus `PERMISSION_PROBE` (`skills/10x-pipeline/scripts/run-codex.mjs:290-295`). The header calls `proveCodexToolkit` and, on failure, writes `{"toolkitUnavailable":true}` with async `process.stdout.write` (`:293`). `PERMISSION_PROBE` writes the proof the same way (`skills/10x-pipeline/scripts/permission-probe.mjs:34`).
- `launch` spawns Codex with `stdio: ["pipe","pipe","pipe"]` (`run-codex.mjs:250`), the socketpair that triggers defect 1 on Linux.
- `proveCodexToolkit` (`skills/10x-pipeline/scripts/runner-toolkit.mjs:6-50`) checks `openspec --version` (needs `2.0.0`) and then spawns `codex app-server --stdio` for `skills/list`. Both run inside the sandbox today.
- Refusals after the launch: toolkit marker (`:314`, no `detail()`), generic Git-capability refusal with "Preflight exit" (`:317-323`), unparseable and incomplete proof (`:325-326`).
- A draft fix of defect 1 is in git stash `stash@{0}` "run-codex preflight sync output (draft fix, see change codex-preflight-sync-output)": `writeSync` for the proof, an `uncaughtException` handler, the toolkit catch writing its reason to stderr, `detail()` on the toolkit refusal, a stderr forward in the fake sandbox, and two tests.
- The host already spawns `codex app-server --stdio` with `cwd: ROOT, env: codexChildEnv()` for metadata (`run-codex.mjs:105`). `exec` itself also runs on the host (research.md "Other sandboxed Node paths").

## Desired End State

- Every Node write inside the sandbox is synchronous (`fs.writeSync`), so the proof, the toolkit marker and the failure reasons survive on Linux.
- Skill discovery runs on the host, before the sandboxed Git proof, with the action's profile, cwd `ROOT` and the same `codexChildEnv()` as `exec`. A discovery failure refuses with its own reason and launches neither the sandbox nor a model.
- The sandboxed probe keeps the Git proof and the `openspec --version` check (a plain `execFileSync`, which works inside the Linux sandbox).
- Regression tests, `docs/REFERENCE.md` and ADR-024 describe and prove this. The live codex/split run is a Manual check.

### Key Discoveries:

- Seccomp returns `EPERM` for `getsockname` on a socketpair stdio, so Node makes `process.stdout` a handle-less `Writable` that drops writes; `fs.writeSync(1|2)` is unaffected (research.md Evidence, run 46448866589).
- `app-server` inside the sandbox exits 1 on the read-only `CODEX_HOME`; a scratch `sqlite_home` only reaches a nested bubblewrap failure (runs 46448866589, 46449119264). It cannot succeed there.
- ADR-024's same-config rule is about permissions: "the probe proves exactly what `exec` receives" (`docs/REFERENCE.md` per-run gitdir grant paragraph; ADR-024 Rules and Narrow common-dir grant amendment). Skill discovery depends on config, profile, cwd and `CODEX_HOME`, not on the filesystem grant. `exec` itself discovers skills on the host, so a host discovery with the same profile, cwd and env is the closer match to `exec` than a nested one.
- The draft applies against HEAD: `git stash show -p stash@{0}` touches only `permission-probe.mjs`, `run-codex.mjs`, `codex-helpers.mjs` and `codex-runner.test.mjs`, none changed since `9851ef2c`.

## What We're NOT Doing

- Option (b) from research.md (nested discovery with a scratch `CODEX_HOME` and no nested sandbox): unproven, and a scratch `CODEX_HOME` would not see the user's skills or config.
- Option (c) (read `SKILL.md` from disk): it would replace the `app-server` enabled and unique-name check with a path guess.
- Splitting behavior by platform: discovery moves to the host on macOS too, so one path exists.
- Moving the `openspec --version` check to the host: it stays in the sandbox, where it proves the CLI is on the sandbox's PATH.
- The Live KPI setup probe `tools/live-kpi-run.mjs:222` and ADR-025 Amendment 5. That probe is not in the stash and is a separate change.
- Auditing async Node output of commands the model runs inside `codex exec` (research.md Open Question 3).
- Running or editing the live GitHub-hosted runner, publishing, or dropping the stash (it stays as the owner's record).

## Implementation Approach

Two code phases and one documentation phase. Phase 1 lands defect 1's fix from the stash plus its guard. Phase 2 splits `runner-toolkit.mjs` and moves skill discovery to the host. Phase 3 records the choice. Choice recorded in ADR-024: **option (a), host discovery before the sandboxed Git proof**. Weakening of the same-config rule: discovery no longer runs under the sandbox's filesystem policy, but it never depended on it; the Git proof, which does, is unchanged and identical to `exec`'s argv. The sandboxed child's stderr is the right channel for its reasons once writes are synchronous (the existing `detail()` already tails it).

## Phase 1: Synchronous sandbox writes

### Overview

Apply the stash's defect 1 fix and guard it.

### Changes Required:

#### 1. Apply the draft

**File**: `skills/10x-pipeline/scripts/permission-probe.mjs`, `skills/10x-pipeline/scripts/run-codex.mjs`, `skills/10x-pipeline/test/codex-helpers.mjs`, `skills/10x-pipeline/test/codex-runner.test.mjs`

**Intent**: Bring the draft into the worktree without touching the shared stash stack.

**Contract**: Pin the draft by its commit, not its position: check `git rev-parse stash@{0}` prints `4aa1f1a5f0e44f8e2bad454e5353e69fafd92de4` (and `git stash list` shows the message), then run `git stash show -p 4aa1f1a5f0e44f8e2bad454e5353e69fafd92de4 | git apply`; never `stash pop` or `drop`. If another stash was pushed meanwhile, the SHA still names the draft. Afterwards: the probe proof is written with `fs.writeSync(1, …)`; the generated header imports `writeSync`, installs a `process.on("uncaughtException")` handler that writes the stack to fd 2 and exits 1, and its catch writes the reason to fd 2 and the marker to fd 1; the toolkit refusal appends `detail()`; the fake sandbox forwards the probe's stderr.

#### 2. Strengthen the guard test

**File**: `skills/10x-pipeline/test/codex-runner.test.mjs`

**Intent**: Keep the draft's "the sandboxed permission probe writes only synchronously" test, and add a behavioral check that the probe's proof still reaches the runner (the normal preflight tests cover this) plus one for a failing probe's reason.

**Contract**: The static test scans `PERMISSION_PROBE` and the generated header for `process.stdout.write`, `process.stderr.write` and `console.`. A new test uses the OpenSpec chain with `checkToolkit` and a fake `openspec` that prints `1.0.0` (the case the existing discovery test already sets up), and asserts the refusal text matches `Codex output: .*OpenSpec 2.0.0 is required`, proving the probe's synchronous stderr reaches `detail()`. This is the one reason that still comes from the sandbox after Phase 2, so the test survives it; the draft's skill-discovery `Codex output:` assertion is rewritten in Phase 2 when discovery leaves the sandbox.

### Success Criteria:

#### Automated Verification:

- The stash applies cleanly to the worktree: `git stash show -p stash@{0} | git apply --check`
- Codex runner tests pass, including the synchronous-write guard and the failure-reason test: `node --test skills/10x-pipeline/test/codex-runner.test.mjs`

#### Manual Verification:

- None for this phase; the hosted-runner check is in Phase 3.

**Implementation Note**: Row 1.1 is a precondition, not an end-state check: run its `git apply --check` before the `git apply`, because afterwards the patch is already applied and `--check` fails. Tick 1.1 on the strength of that pre-check plus a clean `git apply`. Commit this phase before starting Phase 2 (Conventional Commit, `fix(codex-preflight-sync-output): ...`).

---

## Phase 2: Host-side skill discovery

### Overview

Move the `codex app-server` skill discovery out of the sandbox and run it on the host before the sandboxed Git proof.

### Changes Required:

#### 1. Split the toolkit module

**File**: `skills/10x-pipeline/scripts/runner-toolkit.mjs`

**Intent**: Separate the two checks that run in different places. Remove `proveCodexToolkit`.

**Contract**: Export `proveOpenspecCli()` (the existing `execFileSync("openspec", ["--version"])` check, throwing the same error) for the sandboxed probe, and `proveCodexSkill({ skill, profile, cwd, env })` for the host (the existing `app-server` discovery: same 10 s timeout, 4 MiB cap, enabled and unique-name and absolute-file checks; it spawns with the given `cwd` and `env` instead of inheriting, and uses the `-c profile=…` argument as today). Update the header comment: the module no longer runs wholly inside the sandbox.

#### 2. Wire the runner

**File**: `skills/10x-pipeline/scripts/run-codex.mjs`

**Intent**: Run skill discovery on the host after `configArgs`, before creating the probe, and shrink the generated probe header to the OpenSpec check.

**Contract**: When `required.skill` is set, `await proveCodexSkill({ skill: required.skill, profile: action.profile, cwd: ROOT, env: codexChildEnv() })`; on failure `refuse("Codex cannot verify <skill> for <template> … No model launched." + " Codex output: " + sanitizedTail(error.message))`, with the OpenSpec suffix text unchanged where it applies. The header calls `proveOpenspecCli()` only when `required.openspec`, keeping the marker and synchronous stderr reason from Phase 1. The marker refusal at `:314-316` now covers the OpenSpec CLI only, so reword it to "Codex cannot verify OpenSpec CLI 2.0.0 for <template> inside its sandbox" (drop the skill name; "inside its sandbox" stays true for that check). Discovery runs while the shared run lock is held and has its own 10 s timeout and kill in `proveCodexSkill`; it needs no cancel hook, but right after it add `if (cancelled) refuse(\`Execution cancelled by ${cancelled} during skill discovery.\`)`, so a signal received during discovery launches no sandbox.

#### 3. Fake and tests

**File**: `skills/10x-pipeline/test/codex-helpers.mjs`, `skills/10x-pipeline/test/codex-runner.test.mjs`

**Intent**: Prove discovery is host-side, ordered before the sandbox, and fails closed with a reason.

**Contract**: Host discovery now runs for every action whose dispatch carries a skill, and the default first step of both chains does (`plan` has `10x-plan`, `os-propose` has `openspec-propose`), so every test that launches through the fake reaches it, not only the discovery test. The fake must therefore serve discovery by default and keep its logs apart:

- In the fake's `app-server` branch, answer `skills/list` with one enabled row for each skill name a dispatch can require (every `skill` in both `policy.json` files plus `10x-e2e` and `10x-tdd`) unless `mode.discoveredSkill` is set, in which case only that name. `codexFixture` writes the fixture's `SKILL.md` so the `isFile` check passes.
- Log every `initialize`, `initialized` and `skills/list` request, with the process `args`, `cwd` and `seenEnv`, to a new `discovery-calls.jsonl`, and add a `discoveryCalls(fixture)` helper beside `metadataCalls`. Never append them to `metadata-calls.jsonl` (tests assert `metadataCalls(...)` equals `[]`) or to `calls.jsonl` (tests assert `calls(...).map(c => c.args[0])` equals `["sandbox"]`).
- The sandbox branch's `calls.jsonl` entry gains `discoveries`, the line count of `discovery-calls.jsonl` when the sandbox call starts, so ordering is provable without a shared clock.

Update "Codex discovers the retained executor skill and required OpenSpec CLI …" and its oversized-discovery check to call `proveCodexSkill` with `cwd` and `env`. New assertions in that test: the discovery log has an entry whose `cwd` is the run root and the sandbox call's `discoveries` is above zero (discovery ran on the host, first); a wrong discovered skill refuses with `Codex output: … Codex cannot discover required skill <name>`, and then the calls log holds no `sandbox` and no `exec` call; the OpenSpec 1.0.0 case still refuses (via the sandbox marker) and its reason reaches the refusal through stderr. Keep one assertion that the discovery entry's `env` holds no GitHub token (`codexChildEnv()`); do not use `server-env.json`, which the metadata server overwrites. Before ticking row 2.1, also run once every other test file that imports `codex-helpers.mjs` (`accounting-readers`, `claude-runner`, `codex-chain`, `codex-usage`, `prompt-handoff`, `run-lock`, `run-state`); tick row 2.2 only when those pass too, because row 2.2 names two of them.

### Success Criteria:

#### Automated Verification:

- Codex runner tests pass with the host-side ordering, refusal and env assertions: `node --test skills/10x-pipeline/test/codex-runner.test.mjs`
- Process-contention tests that share `codex-helpers.mjs` pass: `node --test skills/10x-pipeline/test/codex-chain.test.mjs skills/10x-pipeline/test/run-lock.test.mjs`
- No leftover `proveCodexToolkit` reference: `! grep -rn proveCodexToolkit skills tools docs`
- The recursive-delete guard passes: `node --test skills/10x-pipeline/test/no-recursive-delete.test.mjs`

#### Manual Verification:

- A live codex/split run on the GitHub-hosted runner either passes preflight or names the real cause of any remaining refusal in its "Codex output:" text.

**Implementation Note**: Commit this phase before Phase 3. The live run is external and nondeterministic; it is a Manual criterion and the change's done-when.

---

## Phase 3: Documentation and decision record

### Overview

Record the chosen option, fix the docs that describe the old behavior.

### Changes Required:

#### 1. ADR-024 amendment

**File**: `docs/ADR/ADR-024-openai-codex-support.md`

**Intent**: Add an amendment dated 2026-11-30 that records both defects, the choice of option (a) and the rejected options, and how it relates to the same-config rule.

**Contract**: Sections in the style of the neighboring amendments: Context (the two Linux defects with run IDs 46446025573 and 46448866589), Decision (synchronous writes in every sandboxed Node child; skill discovery on the host with the action's profile, cwd and `codexChildEnv()` before the sandboxed Git proof; `openspec --version` stays sandboxed), Rejected ((b), (c)), Residual risk (discovery is not under the sandbox filesystem policy; only the Git proof proves permission parity), Verification (the tests of Phases 1-2 and the Manual hosted-runner run). Keep ADR-024's rule that an unverifiable probe launches no model.

#### 2. REFERENCE.md

**File**: `docs/REFERENCE.md`

**Intent**: Describe the split preflight and the synchronous-output contract where the permission probe is described, and correct any text that places discovery inside the sandbox.

**Contract**: In the "Before launching, a model-free native sandbox probe …" paragraph and the Git-capability and timeout refusal paragraph (around lines 44-48), state that skill discovery runs on the host first and refuses with ` Codex output: <reason>` and that sandboxed Node output is synchronous. Also check lines 34 and 40 (toolkit discovery wording) and update them if they imply nesting. Per `context/foundation/lessons.md`, grep `docs/` and the skills for the old behavior ("inside its sandbox", "toolkit") and fix every hit. Today no REFERENCE.md text describes discovery or the OpenSpec CLI proof at all (the grep finds only installation-prerequisite wording), so the removal grep of row 3.2 passes vacuously: the edit is an addition. The new sentence must contain the phrase "skill discovery runs on the host", and the implementer confirms it with `grep -c "skill discovery runs on the host" docs/REFERENCE.md` before ticking row 3.2.

#### 3. Test index

**File**: `skills/10x-pipeline/test/README.md`

**Intent**: Keep the `codex-runner.test.mjs` row accurate.

**Contract**: Add "host-side skill discovery before the sandbox probe" and "synchronous sandbox output" to that row's list.

### Success Criteria:

#### Automated Verification:

- The ADR names option (a), the rejected options and both run IDs: `grep -c "46446025573\|46448866589" docs/ADR/ADR-024-openai-codex-support.md`
- REFERENCE.md no longer places skill discovery inside the sandbox: `! grep -n "discover.*inside .*sandbox" docs/REFERENCE.md`
- AGENTS.md size guard still passes: `node --test tools/test/agents-md-size.test.mjs`
- Codex runner tests still pass after the doc edits: `node --test skills/10x-pipeline/test/codex-runner.test.mjs`

#### Manual Verification:

- The owner reads the ADR amendment and agrees that host discovery is an acceptable reading of the same-config rule.
- After the branch is merged, a live Live KPI codex and split dispatch passes preflight on the hosted runner, or its refusal names the real cause.

---

## Testing Strategy

### Unit Tests:

- Static guard: no `process.stdout.write`, `process.stderr.write` or `console.` in the sandboxed probe sources.
- Discovery refusal text, order and absence of `sandbox` and `exec` calls on discovery failure, for both chains.
- OpenSpec CLI version refusal and its stderr reason.

### Integration Tests:

- Fake-Codex end to end: a passing discovery plus proof reaches `exec` once on both chains.

### Manual Testing Steps:

1. Dispatch Live KPI codex and split runs on the hosted runner after merge.
2. Confirm the refusal text (if any) carries a `Codex output:` reason instead of a bare `Preflight exit: code 1`.

## Performance Considerations

Discovery moves before the sandbox, so a failing discovery now fails faster and starts no sandbox. A passing run adds no extra process: the same single `app-server` start, now on the host.

## Migration Notes

None. No policy key, run state or action field changes. The refusal text of the toolkit case changes, so docs naming it are updated in Phase 3.

## References

- Related research: `context/changes/codex-preflight-sync-output/research.md`
- Draft fix: git stash `run-codex preflight sync output (draft fix, see change codex-preflight-sync-output)`
- Host `app-server` precedent: `skills/10x-pipeline/scripts/run-codex.mjs:105`
- Same-config rule: `docs/ADR/ADR-024-openai-codex-support.md`, `docs/REFERENCE.md` (per-run gitdir grant)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Synchronous sandbox writes

#### Automated

- [x] 1.1 The stash applies cleanly to the worktree: `git stash show -p stash@{0} | git apply --check` — dc0648e3
- [x] 1.2 Codex runner tests pass, including the synchronous-write guard and the failure-reason test: `node --test skills/10x-pipeline/test/codex-runner.test.mjs` — dc0648e3

### Phase 2: Host-side skill discovery

#### Automated

- [x] 2.1 Codex runner tests pass with the host-side ordering, refusal and env assertions: `node --test skills/10x-pipeline/test/codex-runner.test.mjs` — dc0648e3
- [x] 2.2 Process-contention tests that share `codex-helpers.mjs` pass: `node --test skills/10x-pipeline/test/codex-chain.test.mjs skills/10x-pipeline/test/run-lock.test.mjs` — dc0648e3
- [x] 2.3 No leftover `proveCodexToolkit` reference: `! grep -rn proveCodexToolkit skills tools docs` — dc0648e3
- [x] 2.4 The recursive-delete guard passes: `node --test skills/10x-pipeline/test/no-recursive-delete.test.mjs` — dc0648e3

#### Manual

- [x] 2.5 A live codex/split run on the GitHub-hosted runner either passes preflight or names the real cause of any remaining refusal in its "Codex output:" text — evidence: evidence/judgment-2.5-3.6-hosted-preflight.md

### Phase 3: Documentation and decision record

#### Automated

- [x] 3.1 The ADR names option (a), the rejected options and both run IDs: `grep -c "46446025573\|46448866589" docs/ADR/ADR-024-openai-codex-support.md` — dc0648e3
- [x] 3.2 REFERENCE.md no longer places skill discovery inside the sandbox: `! grep -n "discover.*inside .*sandbox" docs/REFERENCE.md` — dc0648e3
- [x] 3.3 AGENTS.md size guard still passes: `node --test tools/test/agents-md-size.test.mjs` — dc0648e3
- [x] 3.4 Codex runner tests still pass after the doc edits: `node --test skills/10x-pipeline/test/codex-runner.test.mjs` — dc0648e3

#### Manual

- [x] 3.5 The owner reads the ADR amendment and agrees that host discovery is an acceptable reading of the same-config rule — evidence: evidence/judgment-3.5-adr-same-config.md
- [x] 3.6 After the branch is merged, a live Live KPI codex and split dispatch passes preflight on the hosted runner, or its refusal names the real cause — evidence: evidence/judgment-2.5-3.6-hosted-preflight.md
