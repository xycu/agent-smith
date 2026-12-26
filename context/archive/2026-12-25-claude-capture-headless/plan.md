# Headless print mode for the Claude capture launcher Implementation Plan

## Overview

Add a print mode to `shared/scripts/claude-capture.mjs`, so an unattended `claude -p` run gets the same launcher binding as an interactive session and records `claude-native` token figures. The router, the collector and `compare` stay unchanged.

## Current State Analysis

- The entry point refuses every argument except `--versions` (`shared/scripts/claude-capture.mjs:203-207`).
- `execClaude` passes only `--plugin-dir` and `--session-id` to Claude (`claude-capture.mjs:96`). The launcher spawns it through `node -e` with five positional values (`claude-capture.mjs:167-171`).
- Preflight (telemetry settings, managed policy, proxies, `CLAUDECODE` nesting), the version floor, the private binding, the loopback receiver and cleanup do not depend on how Claude is run (`claude-capture.mjs:28-66`, `142-200`).
- The collector reads hook records, telemetry and subagent transcripts (`shared/scripts/claude-usage.mjs`). It settles a step root that returned `completed` as well as one launched in the background (`claude-usage.mjs:235-244`, `328-329`).
- The router uses telemetry capture only with `claudeCapture.mode: "telemetry"`; the shipped default is `transcript` (`shared/policy.json:85`).
- `compare` rejects transcript figures with `transcript-usage-scope` (`shared/scripts/route.mjs:513`). This is intended.

## Desired End State

`node <scripts>/claude-capture.mjs -p [allowed flags] "<prompt>"` runs one headless Claude session with the reserved session ID and the plugin directory, under the same refusals as the interactive mode, and returns Claude's exit status. A pipeline run in that session, with telemetry mode set, records `verified` / `claude-native` / `step-tree` evidence. Any other argument is refused with exit 2 before anything is created. No argument still starts the interactive session.

### Key Discoveries:

- Node leaves arguments after the first positional value of `node -e` in `process.argv`, including `-p` (checked on Node 24.19.0), so the headless arguments can follow the five existing values.
- The collector needs the subagent transcripts under `binding.transcriptRoot`, so `--no-session-persistence` must be refused.
- The headless flags in use in this repository are `--permission-mode auto --output-format stream-json --verbose --model --effort` (`tools/live-kpi-run.mjs:244-245`, `context/changes/first-attempt-drop-unmeasured/evidence/cohort-preregistration-draft.md` section 6).
- Claude Code documents that `claude -p` waits for background subagents at most 10 minutes after Claude's most recent turn, then stops them and discards their partial results. `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` changes the cap and `0` removes it ([Background tasks at exit](https://code.claude.com/docs/en/headless#background-tasks-at-exit), read 2026-12-25). The launcher passes this variable through, and no preflight refusal matches it (`claude-capture.mjs:28-32`, `171`).
- The fake `claude` of `shared/test/claude-capture.test.mjs:18-42` records nothing about real headless behavior. No live headless capture is recorded (`context/archive/2026-11-19-claude-token-figures-default/evidence/acceptance.md`).

## What We're NOT Doing

- No change to `route.mjs`, `compare`, the collector, the hooks or any policy file.
- No renames; stage 3 of issue #323 does them after this merges.
- No pass-through of other Claude flags (`--allowedTools`, `--debug`, `--max-budget-usd`, `--plugin-dir`, `--settings` and the rest), and no `--flag=value` form.
- No fix for the headless limit that `claude -p` may exit when the orchestrator ends its turn, and no `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` setting by the launcher.
- No policy check or warning in the launcher for a run left in transcript mode.
- No edit of `context/changes/first-attempt-drop-unmeasured/`.
- No paid `claude -p` run without the owner's approval.

## Implementation Approach

Parse the arguments with an allowlist in the entry point, then carry the accepted list unchanged through `launch()` and `execClaude`, appended after the launcher's own `--plugin-dir` and `--session-id`. An allowlist fails closed when Claude Code adds a flag; a denylist would not. Everything else in the launcher is shared by both modes, so no refusal can differ between them.

## Phase 1: Launcher and tests

### Overview

The launcher accepts the print mode, and tests with the fake `claude` cover the launch, the refusals and the collector reading the capture.

### Changes Required:

#### 1. Launcher

**File**: `shared/scripts/claude-capture.mjs`

**Intent**: Accept `-p` with a small set of harmless flags and one prompt, and start Claude in print mode with the existing binding.

**Contract**:

- Accepted: `-p` or `--print` as the first argument; then, in any order, `--model <v>`, `--effort <v>`, `--permission-mode <v>`, `--output-format <v>`, `--verbose`, and exactly one prompt. A flag value is non-empty and does not start with `-`. Claude validates the values themselves.
- The prompt starts with `/` or contains whitespace, and does not start with `-`. Without this rule a one-word prompt such as `doctor` or `update` would run a Claude subcommand in place of the session.
- Everything else is refused before preflight, with one message that still contains "fresh interactive" and names the accepted form. The message never echoes a supplied value.
- Claude receives `--plugin-dir <root> --session-id <id>` followed by the accepted arguments as given. `execClaude` takes them as the values after its five existing ones.
- No arguments and `--versions` behave as before. stdio stays inherited, so Claude's output reaches the caller untouched.

#### 2. Launcher tests

**File**: `shared/test/claude-capture.test.mjs`

**Intent**: Prove the headless launch and that every refusal holds in both modes.

**Contract**:

- Launch: the fake sees exactly the expected argument list, the binding matches its own PID and session, the telemetry environment is set, the exit status propagates, and the temporary directory is empty afterwards.
- Argument refusals, each exit 2 with an empty temporary directory and a message that does not contain the supplied value: `-p` alone; two prompts; a one-word prompt; a flag before `-p`; `--model --settings`; `--settings=x`; `--`; and `--session-id`, `--plugin-dir`, `--plugin-url`, `--settings`, `--setting-sources`, `--resume`, `-r`, `--continue`, `-c`, `--fork-session`, `--from-pr`, `--bare`, `--safe-mode`, `--no-session-persistence` after `-p`.
- Environment refusals (conflicting telemetry variable, settings `env`, proxy, managed policy, `CLAUDECODE`, unqualified version) run once with no arguments and once with `-p` and a valid prompt, so the argument check cannot answer in place of the environment refusal.
- Producer to reader: inside one headless launch, feed synthetic Agent hook records through `claude-capture-hook.mjs`, post synthetic telemetry to the bound endpoint, write the matching subagent transcript under `binding.transcriptRoot/<project>/<sessionId>/subagents/`, and check that `collectClaudeUsage` returns `verified`, `claude-native`, `step-tree` with the expected total. Reuse the record shapes of `shared/test/claude-helpers.mjs`. This does not qualify a live host.

#### 3. Test index

**File**: `shared/test/README.md`

**Intent**: The `claude-capture.test.mjs` row names the print mode.

**Contract**: One row edited.

### Success Criteria:

#### Automated Verification:

- Launcher tests pass, including the headless launch, argument refusals, both-mode environment refusals and the verified collector result: `node --test shared/test/claude-capture.test.mjs`
- The legacy forwarder still works: `node --test skills/10x-pipeline/test/forwarders.test.mjs`

---

## Phase 2: Documentation

### Overview

Every document that calls the launcher interactive-only describes both modes, and the live proof is left to the owner.

### Changes Required:

#### 1. Reference

**File**: `docs/REFERENCE.md`

**Intent**: Describe the print mode in "Accounting activation and rollback".

**Contract**:

- The launcher paragraph gives the command, the accepted arguments and the refusal of everything else.
- It says `claudeCapture.mode: "telemetry"` is still required; without it the run records transcript figures that `compare` rejects.
- It says to redirect stdin from `/dev/null` when unattended, and that intake and rechecks must finish inside the session, because the capture is removed on exit.
- It states the known headless limit (`claude -p` may exit when the orchestrator ends its turn and interrupt a background step) and links the existing anti-stall bullet. It adds the documented cause: background work is stopped 10 minutes after Claude's most recent turn unless `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` raises the cap (`0` removes it), and live pipeline behavior is unverified. Exit status 0 does not prove the pipeline finished, so the operator checks `route.mjs status`.
- The command carries `--permission-mode`, because a print-mode run with no mode set may deny tool calls that nobody can approve. One sentence says print mode shows no workspace trust dialog, so it is for a trusted project only.
- The bullet on Claude steps of a Codex host no longer says the launcher session must be interactive.
- The statement that no live headless run is recorded stays.

#### 2. README

**File**: `README.md`

**Intent**: "Observed token coverage" mentions the print mode.

**Contract**: One example command (with `--permission-mode auto`) and one sentence near the launcher command, linking to the reference. The "a headless run is not recorded" sentence stays.

#### 3. Other mentions

**File**: `docs/`, `skills/`, `shared/`

**Intent**: Follow the lesson "Grep every doc for the old behavior".

**Contract**: Search for "interactive launcher" and "claude-capture"; update only current-behavior statements. `context/`, `CHANGELOG.md` and past ADR amendments stay.

### Success Criteria:

#### Automated Verification:

- Both documents give the print-mode command: `grep -l "claude-capture.mjs\" -p\|claude-capture.mjs -p" docs/REFERENCE.md README.md` lists both files
- Document guards pass: `node --test skills/10x-pipeline/test/no-recursive-delete.test.mjs tools/test/repository-files.test.mjs`

#### Manual Verification:

- After the owner approves the paid run, a real `claude -p` pipeline through the launcher in a disposable project with telemetry mode records `verified` `claude-native` figures for every executed step, and `compare` adds neither `transcript-usage-scope` nor `usage-incomplete` for that side; the Claude Code version and result are recorded, or the headless limit that stopped it

---

## Testing Strategy

### Unit Tests:

- Argument allowlist, through the launcher process.
- Environment refusals in both modes.

### Integration Tests:

- One headless launch with the fake `claude` from hook and telemetry capture to the collector. `compare`'s handling of verified figures is already covered by `shared/test/accounting-readers.test.mjs` and does not change.

### Manual Testing Steps:

1. Ask the owner before spending. In a disposable project, set `{ "claudeCapture": { "mode": "telemetry" } }`.
2. From a terminal outside Claude Code: `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 node "<scripts>/claude-capture.mjs" -p --permission-mode auto --output-format stream-json --verbose "/agent-smith:10x-pipeline <id> --goal \"...\" --archive false" </dev/null`.
3. Read `route.mjs status <id>` and run `compare` against a second verified run.

## References

- Change notes: `context/changes/claude-capture-headless/change.md`
- Launcher: `shared/scripts/claude-capture.mjs:77-211`
- Existing headless Claude launch: `shared/scripts/run-claude.mjs:325-331`
- Consumer of this mode: `context/changes/first-attempt-drop-unmeasured/evidence/cohort-preregistration-draft.md` sections 2 and 6

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Launcher and tests

#### Automated

- [x] 1.1 Launcher tests pass, including the headless launch, argument refusals, both-mode environment refusals and the verified collector result: `node --test shared/test/claude-capture.test.mjs` — 90aa6599
- [x] 1.2 The legacy forwarder still works: `node --test skills/10x-pipeline/test/forwarders.test.mjs` — 90aa6599

### Phase 2: Documentation

#### Automated

- [x] 2.1 Both documents give the print-mode command: `grep -l "claude-capture.mjs\" -p\|claude-capture.mjs -p" docs/REFERENCE.md README.md` lists both files — 90aa6599
- [x] 2.2 Document guards pass: `node --test skills/10x-pipeline/test/no-recursive-delete.test.mjs tools/test/repository-files.test.mjs` — 90aa6599

#### Manual

- [x] 2.3 After the owner approves the paid run, a real `claude -p` pipeline through the launcher in a disposable project with telemetry mode records `verified` `claude-native` figures for every executed step, and `compare` adds neither `transcript-usage-scope` nor `usage-incomplete` for that side; the Claude Code version and result are recorded, or the headless limit that stopped it — evidence: evidence/live-headless-run.md
