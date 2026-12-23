# Codex Model Family Names Implementation Plan

## Overview

The Codex ladder names model families (`luna`, `sol`, `astra`) in place of versioned slugs. `run-codex.mjs` resolves a family to the newest listed slug just before launch. This matches the Claude ladder, which already holds aliases, and moves Astra from 6.2 to 6.3 without a pin.

Complexity: **LOW**. One discovery function grows, one policy file changes values, one copied ladder goes away, and tests and docs follow.

## Current State Analysis

- The Claude ladder holds aliases because the Agent tool accepts nothing else. The Codex ladder holds slugs because `codex exec -m` needs one ([research](research.md)).
- `runCodex` passes `action.model` unchanged to `codex exec -m` (`skills/10x-pipeline/scripts/run-codex.mjs:390`).
- Before the sandbox probe the runner already starts `codex app-server --stdio` on the host and asks for `skills/list` (`skills/10x-pipeline/scripts/runner-toolkit.mjs:23-70`). It does this only when the step names a skill (`run-codex.mjs:291`). With a profile it adds `-c profile="<name>"` (`runner-toolkit.mjs:25`), which codex-cli 0.179.0 rejects: `legacy profile = "<name>" config is no longer supported`. So a skill step with `codex.profile` set is refused today.
- The same app-server answers `model/list` without starting a model. Checked live on codex-cli 0.179.0. The method is documented in the app-server README at tag `rust-v0.169.0`, the oldest supported CLI.
- `validateAction` requires `action.model` to equal the logged entry's model (`runner-dispatch.mjs:56`), and it runs again after the preflight.
- `attachResult` keeps unknown result fields in `run.jsonl` (`flow.mjs:688`, `:709`), so a new field needs no change there.

## Desired End State

- `skills/10x-pipeline/codex-policy.json` holds `luna` at rung 0, `sol` at rungs 1-3 and `astra` at rungs 4-7, with provider and effort unchanged.
- With today's model list, those rungs launch `gpt-6-luna`, `gpt-6.2-sol` and `gpt-6.3-astra`.
- A project override with an exact slug still launches exactly that slug.
- `run.jsonl`, `status` and `report.md` show which slug a completed family-name step ran.

### Key Discoveries:

- The app-server cannot take `codex.profile`. On 0.179.0 `codex -p <name> app-server` exits with `--profile only applies to runtime commands`, and `-c profile="<name>"` exits with the legacy-profile error. `codex debug models` rejects `-p` too. So `model/list` and `skills/list` read the base configuration, and only `sandbox` and `exec` get `-p`. This plan still uses `model/list`, because it reuses the session the runner already starts. The settlement app-server already starts without a profile (`run-codex.mjs:106`).
- Each `model/list` row carries `model`, `hidden` and `supportedReasoningEfforts[].reasoningEffort`, so one reply answers both the version and the effort question.
- This repository's override repeats the shipped Codex ladder (`context/foundation/agent-smith-policy.json`). A fresh run always stores a provider mode (`route.mjs:1134`), and then the router reads the shipped ladder by itself (`state.mjs:123-134`). The copy is redundant.
- That copy would also break: the installed plugin reads it, so a released version without the resolver would send `-m astra` to Codex.

## What We're NOT Doing

- Changing the Claude ladder, or pinning Claude models.
- Adding `fable` to the default ladder, or `terra` to the Codex ladder.
- Changing tiers, efforts, step bounds, routing or pricing logic.
- Resolving any name outside `luna`, `sol`, `terra` and `astra`. Any other value passes through unchanged, so custom providers keep working.
- Recording the slug for a step that fails before it returns a result. Those steps show the family name only.
- Recording the resolved version of Claude aliases.
- Raising the CLI pins of the live KPI workflow, or adding the slug to KPI records.
- Rewriting past run logs, or migrating copied ladders in user projects.

## Implementation Approach

Extend the app-server session that already runs before launch, so there is one process, one timeout and one output limit. Keep the choice of version in a small pure function. The router keeps routing on the family name, and only the runner knows the slug.

## Critical Implementation Details

- **State sequencing**: never write the slug into `action.model`. The second `validateAction` call compares it with the logged family name and would refuse the launch.

## Phase 1: Resolve family names in the runner

### Overview

The runner can launch a family name. The shipped ladder does not use one yet, so shipped behaviour stays the same.

### Changes Required:

#### 1. Codex discovery

**File**: `skills/10x-pipeline/scripts/runner-toolkit.mjs`

**Intent**: Let one app-server session check the skill, resolve the model family, or do both.

**Contract**:

- `CODEX_FAMILIES` is exactly `luna`, `sol`, `terra`, `astra`.
- `newestModel(rows, family, effort)` returns a slug or `null`. A row counts when it is not hidden, its `model` matches `gpt-<version>-<family>` in full, and its supported efforts include `effort`. Versions compare number by number, so `6.10` is newer than `6.9` and `6.1` is newer than `6`.
- `proveCodexSkill` becomes `discoverCodex({ skill, family, effort, cwd, env })`. It sends `skills/list` when `skill` is set and `model/list` when `family` is set, and returns the slug or `null`. It keeps the 10 second timeout and the 4 MiB limit. A reply with a `nextCursor` is an error, because the newest model could be on the next page.
- The app-server starts as `codex app-server --stdio`, with no `-p` and no `-c profile=`, whatever `codex.profile` holds.
- Skill and model failures throw different, distinguishable errors. A failure before the skill is proven is a skill failure. Every later failure, and every failure on a step without a skill, is a model failure.

#### 2. Runner

**File**: `skills/10x-pipeline/scripts/run-codex.mjs`

**Intent**: Resolve before the sandbox probe, launch the slug and report it.

**Contract**:

- Discovery runs when the step names a skill or `action.model` is a family. An exact slug on a step without a skill still starts no app-server.
- When no listed model fits, refuse with `Codex lists no <family> model that supports effort <effort>. Set an exact model in the ladder. No model launched.` The envelope keeps `launched: false`.
- The existing skill refusal and cancellation texts stay unchanged for a skill failure.
- A model failure (RPC error, timeout, output limit, `nextCursor`) refuses with `Codex cannot list models for <family>. No model launched.` plus the sanitized ` Codex output:` tail, as the skill refusal does. A cancellation on a step without a skill reads `during model discovery`.
- `exec` gets `-m <slug>`.
- For a family name, `envelope.resolvedModel` and `envelope.result.resolvedModel` hold the slug. The runner always drops a `resolvedModel` that the child wrote itself.

#### 3. Status and report

**File**: `skills/10x-pipeline/scripts/route.mjs`, `skills/10x-pipeline/scripts/flow.mjs`

**Intent**: Show which version ran.

**Contract**: for an OpenAI step whose stored result has a string `resolvedModel`, `status` adds `resolvedModel` to that step, and the report's Model cell reads `astra (gpt-6.3-astra)`. All other rows stay byte-identical. Groups, prices and `compare` keep using `model`.

#### 4. Tests

**File**: `skills/10x-pipeline/test/codex-helpers.mjs`, `skills/10x-pipeline/test/codex-runner.test.mjs`, `skills/10x-pipeline/test/README.md`

**Intent**: Teach the fake CLI `model/list` and cover the resolver. Update the direct import of `proveCodexSkill`.

**Contract**: the fake serves a default list with all three families and a `mode.models` override. Cases:

- newest version wins, including `6.10` over `6.9`
- hidden rows and other families are ignored
- the newest model lacks the effort: the next one that supports it runs
- nothing fits, an RPC error, and a reply with `nextCursor`: refusal, and neither the sandbox nor `exec` starts
- an exact slug passes through, and `resolvedModel` is absent
- a family on a step without a skill still resolves
- with a profile set, the app-server gets no profile argument and `exec` still gets `-p`; the fake fails an `app-server` call that carries `-p` or `profile=`, as the real CLI does
- a model failure on a step without a skill refuses with the model text, never with `undefined` in place of a skill name
- a child-written `resolvedModel` is dropped
- `status` and the report show the slug after `next`

### Success Criteria:

#### Automated Verification:

- Runner tests pass: `node --test skills/10x-pipeline/test/codex-runner.test.mjs`
- Status, report and chain tests pass: `node --test skills/10x-pipeline/test/providers.test.mjs skills/10x-pipeline/test/codex-chain.test.mjs skills/10x-pipeline/test/cost.test.mjs skills/10x-pipeline/test/accounting-readers.test.mjs`
- No reference to `proveCodexSkill` remains: `! grep -rn proveCodexSkill skills docs tools`

---

## Phase 2: Switch the ladder and the docs

### Overview

The shipped ladder uses family names, the redundant copy goes away, and the docs explain adoption.

### Changes Required:

#### 1. Shipped Codex ladder

**File**: `skills/10x-pipeline/codex-policy.json`

**Intent**: Replace the slugs with family names.

**Contract**: rung 0 `luna`, rungs 1-3 `sol`, rungs 4-7 `astra`. Eight rungs, same providers and efforts.

#### 2. This repository's override

**File**: `context/foundation/agent-smith-policy.json`

**Intent**: Delete the `ladder` key, so this repository follows the ladder of whichever plugin version is installed.

**Contract**: `compare` and `limits` stay unchanged.

#### 3. Tests that name the ladder

**File**: `skills/10x-pipeline/test/providers.test.mjs`, `tools/test/live-kpi.test.mjs`

**Intent**: Expect the family names. `tools/live-kpi.mjs` reads its allowed models from the ladder and needs no edit. Published KPI history is append-only and is not validated again.

**Contract**: the exact ladder assertion in `providers.test.mjs` and the OpenAI step fixture in `live-kpi.test.mjs`. The KPI fixture also carries a `result.resolvedModel`, to prove that extraction accepts it.

#### 4. Documentation

**File**: `docs/REFERENCE.md`, `README.md`, `docs/ADR/ADR-024-openai-codex-support.md`

**Intent**: Describe the behaviour, adoption and limits.

**Contract**:

- `REFERENCE.md`, Codex and provider dispatch: replace the 6.2 upgrade note. State the four families, the selection rule, the refusal, and that an exact slug is the way to pin. A new model takes effect without a policy change, so `provenance.drift` does not show it, but `resolvedModel` does.
- Same section, adoption: a copied Codex ladder is not needed for new runs. Delete it to follow the shipped one. A copy with exact slugs keeps working. Do not put family names in an override until every installed plugin has this release.
- Same section, discovery paragraph: discovery also resolves the model, and it now runs on a step without a skill when the ladder names a family. Replace the statement that the app-server starts with the action's profile: discovery reads the base configuration. A profile that changes the model provider or catalog needs exact slugs in the ladder, and a skill setting that only the profile holds is not seen by discovery.
- `REFERENCE.md`, prices: OpenAI rates are keyed by the ladder value, so `gpt-6.2-sol` becomes `sol` on adoption.
- `README.md`, install requirements: Claude aliases follow the Claude Code version, and Opus 5.6 and Sonnet 5.6 need 2.1.354 or later.
- `ADR-024`: a dated amendment with context, decision, rejected options (keep pins, `codex debug models`, omit `-m`), residual risk and verification.

### Success Criteria:

#### Automated Verification:

- Ladder, provenance and handoff tests pass, with the tests that read `docs/REFERENCE.md` or `README.md`: `node --test skills/10x-pipeline/test/providers.test.mjs skills/10x-pipeline/test/provenance.test.mjs skills/10x-pipeline/test/prompt-handoff.test.mjs skills/10x-pipeline/test/host-integration.test.mjs skills/10x-pipeline/test/advisor.test.mjs skills/10x-pipeline/test/ladder.test.mjs skills/10x-pipeline/test/nested-subagents.test.mjs skills/10x-pipeline/test/pr-comment.test.mjs skills/10x-pipeline/test/skill-loop.test.mjs`
- Runner, lock and state tests pass on the new ladder: `node --test skills/10x-pipeline/test/codex-runner.test.mjs skills/10x-pipeline/test/codex-chain.test.mjs skills/10x-pipeline/test/codex-usage.test.mjs skills/10x-pipeline/test/accounting-readers.test.mjs skills/10x-pipeline/test/claude-runner.test.mjs skills/10x-pipeline/test/run-lock.test.mjs skills/10x-pipeline/test/run-state.test.mjs`
- Live KPI tests pass: `node --test tools/test/live-kpi.test.mjs tools/test/live-kpi-history.test.mjs tools/test/live-kpi-workflow.test.mjs`
- No versioned slug remains in a shipped or project ladder: `! grep -n 'gpt-' skills/10x-pipeline/codex-policy.json context/foundation/agent-smith-policy.json`

#### Manual Verification:

- A live Codex step on an `astra` rung completes, and its report row names `gpt-6.3-astra` or a newer Astra
- A live Codex step at effort `max` completes on the resolved Astra model

---

## Testing Strategy

### Unit Tests:

- `newestModel` over literal rows: version order, hidden rows, other families, missing effort, empty list

### Integration Tests:

- The real runner against the fake CLI, on both chains where the existing tests already loop over them

### Manual Testing Steps:

1. In a scratch project, load this branch's plugin and start a run with `--provider-mode codex`.
2. After the first `astra` step, open `context/changes/<id>/agent-smith/report.md` and read the Model cell.
3. Repeat with an override that sends one step to tier 7, to cover effort `max`.

## Performance Considerations

A step that names a skill reuses the session it already starts. A step without one, such as `fix`, now starts an app-server. A live session with `model/list` took 1.3 s.

## Migration Notes

- A pending or neutral-replay dispatch from before the upgrade keeps its stored slug and launches it unchanged.
- A run in flight across the upgrade records `ladder` in `provenance.drift` once, as with any ladder change.
- Roll back by restoring the slugs in `codex-policy.json`. The resolver can stay, because exact slugs bypass it.
- Use a `feat` commit, so release-please opens a release.

## References

- Related research: `context/changes/newest-models/research.md`
- Previous model bump: `context/archive/2026-11-17-adapt-to-astra-62/plan.md`
- Existing discovery session: `skills/10x-pipeline/scripts/runner-toolkit.mjs:23`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Resolve family names in the runner

#### Automated

- [x] 1.1 Runner tests pass — de0441fa
- [x] 1.2 Status, report and chain tests pass — de0441fa
- [x] 1.3 No reference to `proveCodexSkill` remains — de0441fa

### Phase 2: Switch the ladder and the docs

#### Automated

- [x] 2.1 Ladder, provenance and handoff tests pass — de0441fa
- [x] 2.2 Runner, lock and state tests pass on the new ladder — de0441fa
- [x] 2.3 Live KPI tests pass — de0441fa
- [x] 2.4 No versioned slug remains in a shipped or project ladder — de0441fa

#### Manual

- [x] 2.5 A live Codex step on an `astra` rung completes, and its report row names `gpt-6.3-astra` or a newer Astra — evidence: evidence/script-live-codex-astra-max.txt
- [x] 2.6 A live Codex step at effort `max` completes on the resolved Astra model — evidence: evidence/script-live-codex-astra-max.txt
