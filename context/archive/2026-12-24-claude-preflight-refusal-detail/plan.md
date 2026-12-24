# Claude Preflight Refusal Detail Implementation Plan

## Overview

Add two facts to the refusal of the headless Claude permission preflight: which trials were not proven, and the end of the failed Bash output.

## Current State Analysis

`run-claude.mjs` sends four trials (read, write, bash, denial; a scorer gets read and write) and collects the proven ones. When one is missing, it refuses with one fixed sentence. A failed tool call fires no `PostToolUse`, and the runner ignores the event that carries the error.

### Key Discoveries:

- The stream always delivers a failed call as a `user` event with a `tool_result` and `is_error: true`. A `PostToolUseFailure` callback needs an extra hook registration. See `evidence/stream-failed-tool-call.md`.
- The guard's expected denial of the last trial is also a `tool_result` with `is_error: true`.
- `shared/scripts/run-codex.mjs` has `sanitizedTail` and `STDERR_TAIL` (512). `shared/scripts/runner-dispatch.mjs` is the module both runners share.
- Node prints the stack after the message of an uncaught error, so a 512-byte tail can miss the cause.
- `archive` is a committing step in both chains, so `archiveFixture` reaches the commit proof in tests.

## Desired End State

The reason names the trials that were not proven. When the probe's Bash call failed, the reason ends with `Bash output:` and at most 512 sanitized bytes that contain the cause. The same cases are refused as before.

## What We're NOT Doing

- No change to the proof, to the refusal conditions or to `permission-probe.mjs`.
- No new hook registration. The `tool_result` event is enough.
- No output of failed Read or Write calls. The reason names the trial.

## Implementation Approach

Move `sanitizedTail` with its limit to the shared module and use it in both runners. In the Claude runner, keep the error text of the Bash trial, matched by `tool_use_id`, and append it to the preflight refusal unless a later call proved the trial.

## Phase 1: Refusal detail

### Overview

Tests first, then the runner, then the reference.

### Changes Required:

#### 1. Fake CLI and tests

**File**: `shared/test/fake-claude.mjs`, `shared/test/claude-runner-cases.mjs`, `shared/test/claude-runner.test.mjs`

**Intent**: Let the fake CLI report failed and denied calls as the real one does. Cover a real signing failure in the commit proof, and an output that is too long and holds control characters.

**Contract**: The failed proof no longer ends the fake CLI. The archive step then passes once signing works.

#### 2. Shared tail

**File**: `shared/scripts/runner-dispatch.mjs`, `shared/scripts/run-codex.mjs`

**Intent**: One implementation for both runners.

**Contract**: `sanitizedTail(bytes)` takes a string or a Buffer, keeps the last 512 bytes and returns one clean line. The Codex messages stay the same.

#### 3. Claude runner

**File**: `shared/scripts/run-claude.mjs`

**Intent**: Name the missing trials and append the Bash output. Make the probe script print only the message of an uncaught error, so the tail holds the cause.

**Contract**: `Not proven: <trials>.` follows the existing sentence. `Bash output: <tail>` comes last. The probe still exits with code 1 on every failure.

#### 4. Reference

**File**: `docs/REFERENCE.md`

**Intent**: Describe the reason text.

**Contract**: The headless Claude paragraph of the provider dispatch section.

### Success Criteria:

#### Automated Verification:

- The new tests fail on the old runner and pass on the new one
- The covering test files of both runners pass
- A real headless committing step with signing on is refused with the signing error in the reason
- `docs/REFERENCE.md` describes the reason text

## Testing Strategy

A signing program that always fails stands in for a key the sandbox denies. The test therefore runs on every POSIX platform and with either version of the probe.

## References

- Evidence: `context/changes/claude-preflight-refusal-detail/evidence/stream-failed-tool-call.md`
- Pattern: `detail()` in `shared/scripts/run-codex.mjs`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Refusal detail

#### Automated

- [x] 1.1 The new tests fail on the old runner and pass on the new one — 7a5fa71c
- [x] 1.2 The covering test files of both runners pass — 7a5fa71c
- [x] 1.3 A real headless committing step with signing on is refused with the signing error in the reason — 7a5fa71c
- [x] 1.4 `docs/REFERENCE.md` describes the reason text — 7a5fa71c
