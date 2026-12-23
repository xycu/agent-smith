---
date: 2026-12-22T23:23:20Z
researcher: Claude (Opus 5.6)
git_commit: c8a8b4853243b3e9aa54fd9f20b255c19011198c
branch: claude/elastic-galileo-9db78e
repository: agent-smith
topic: "Update agent-smith to the newest Claude Code and Codex models, and why Codex pins versions while Claude uses names"
tags: [research, codex, claude, ladder, codex-policy, policy, model-alias]
status: complete
last_updated: 2026-12-23
last_updated_by: Claude (Opus 5.6)
last_updated_note: "Owner chose option B; model source and open questions 1, 2 and 4 settled during planning"
---

# Research: Newest models, and the pin/alias mismatch

**Date**: 2026-12-22T23:23:20Z
**Researcher**: Claude (Opus 5.6)
**Git Commit**: c8a8b4853243b3e9aa54fd9f20b255c19011198c
**Branch**: claude/elastic-galileo-9db78e
**Repository**: agent-smith

## Research Question

Update agent-smith to the newest Claude Code and Codex models. The owner adds: it is awkward that the Codex ladder pins exact versions while the Claude ladder holds only model names.

## Summary

- **The mismatch comes from the hosts.** The Agent tool of Claude Code accepts a model alias only, not a full model ID, so the Claude ladder cannot pin. `codex exec -m` receives a versioned slug, and neither the two Codex docs pages read nor the installed catalog offers a version-free alias for Astra, Sol or Luna.
- **The mismatch can be removed on our side.** The Codex ladder can hold `luna`, `sol` and `astra`, and `run-codex.mjs` can resolve each to the newest listed slug from `codex debug models` just before launch. The other direction, pinning Claude in the ladder, is not possible with native Agent dispatch.
- **Codex: one model is out of date.** `gpt-6.3-astra` replaces `gpt-6.2-astra` on rungs 4 to 7. `gpt-6.2-sol` and `gpt-6-luna` are still the newest of their families in the installed catalog.
- **Claude: no ladder edit is needed.** The aliases follow the Claude Code version. On this machine the terminal CLI 2.1.352 still resolves `opus` and `sonnet` to 5.5, and the desktop app's 2.1.355 resolves them to 5.6. The docs give 2.1.354 as the minimum for Opus 5.6 and Sonnet 5.6.

## Detailed Findings

### Why the two ladders differ

- Shipped Claude ladder: `haiku`, `sonnet`, `opus` over 8 rungs (`skills/10x-pipeline/policy.json:2-11`). Shipped Codex ladder: `gpt-6-luna` (rung 0), `gpt-6.2-sol` (rungs 1-3), `gpt-6.2-astra` (rungs 4-7) (`skills/10x-pipeline/codex-policy.json:2-11`).
- On a Claude host the skill passes the rung's model to the native Agent tool (`skills/10x-pipeline/SKILL.md:68`). The subagent docs say that on an Agent tool call "the parameter takes a model alias, not a full model ID" ([sub-agents](https://code.claude.com/docs/en/sub-agents)). `claude --model` and the `model` field of an agent definition do accept full IDs, but the pipeline's native dispatch uses neither to choose the rung.
- For OpenAI the runner passes the rung's model unchanged: `codex exec ... -m <action.model>` (`skills/10x-pipeline/scripts/run-codex.mjs:390`).
- The [Codex models page](https://learn.chatgpt.com/docs/models) and [changelog](https://learn.chatgpt.com/docs/changelog) showed no version-free alias. Both were read partly through extracted summaries, so this is a search miss in those pages, not proof. The catalog supports it: no slug in the bundled 0.179.0 catalog is a version-free Astra, Sol or Luna name. Its two `-latest` slugs, `gpt-daybreak-blue-latest` and `gpt-daybreak-red-latest`, are hidden and belong to another family.
- Leaving out `-m` is not a substitute: Codex then uses one recommended model, so the ladder would lose its tiers.
- The router itself has no preference. Validation requires only a non-empty string for `model` (`skills/10x-pipeline/scripts/state.mjs:257-262`), and the reference calls model names opaque (`docs/REFERENCE.md:30`).

### Newest Codex models

Source: `codex debug models` and `codex debug models --bundled`, codex-cli 0.179.0, 2026-12-22. On this machine Codex goes through a local `caveman` provider, and the non-bundled catalog contains one entry of its own (`caveman-auto`). The bundled catalog, which ships in the binary, gives the same newest slug for each family.

| Family | In the ladder | Newest listed | Efforts the ladder needs |
| --- | --- | --- | --- |
| Luna | `gpt-6-luna` | `gpt-6-luna` | `low`: listed |
| Sol | `gpt-6.2-sol` | `gpt-6.2-sol` | `low`, `medium`, `high`: listed |
| Astra | `gpt-6.2-astra` | `gpt-6.3-astra` | `medium`, `high`, `xhigh`, `max`: listed |

- The catalog describes `gpt-6.2-astra` as "Previous generation" and sets no minimum client version for `gpt-6.3-astra`.
- `gpt-6.1-terra` is also listed. The ladder has never used Terra, and nothing here gives a reason to add it.
- The [models page](https://learn.chatgpt.com/docs/models) lists the same current models. Its summary described Astra efforts by plan (Light, Medium, Pro), which does not match the catalog's effort list. No model was launched, so `xhigh` and `max` on 6.3 are advertised, not proven.

### Newest Claude models

Observed with the CLI's `initialize` control request, which starts no model turn:

| Alias | Terminal CLI 2.1.352 | Desktop 2.1.355 |
| --- | --- | --- |
| `haiku` | `claude-haiku-5-5` | `claude-haiku-5-5` |
| `sonnet` | `claude-sonnet-5-5` | `claude-sonnet-5-6` |
| `opus` | `claude-opus-5-5` | `claude-opus-5-6` |
| `fable` | `claude-fable-5-2` | `claude-fable-5-2` |

- The [model configuration page](https://code.claude.com/docs/en/model-config) says to use 2.1.354 or later with Opus 5.6 and Sonnet 5.6. Older releases stay on 5.5 without an error.
- The pin for a user who wants one is `ANTHROPIC_DEFAULT_OPUS_MODEL` and its Sonnet, Haiku and Fable siblings, set outside agent-smith.
- The README names 2.1.292 as the general minimum and mentions a model-specific minimum only for Fable 5.2 (`README.md:30`, `README.md:34`). It does not mention 2.1.354.
- `fable` is opt-in (`docs/REFERENCE.md:430`). Whether it belongs in the default ladder is a separate cost decision, not a version update.

### What each option touches

**Option A: bump the pin.** Replace `gpt-6.2-astra` with `gpt-6.3-astra`:

- `skills/10x-pipeline/codex-policy.json` rungs 4-7
- `context/foundation/agent-smith-policy.json` rungs 4-7, this repository's own copy
- `skills/10x-pipeline/test/providers.test.mjs:38-41`, the exact-value assertion
- the upgrade note at `docs/REFERENCE.md:32`

It is the smallest change. It keeps the mismatch, and it repeats at each release: `adapt-to-astra-62` made the same kind of edit on 2026-11-19 (commit `8a88e705`). Users with a copied ladder must merge again each time.

**Option B: family names, resolved at launch (recommended).** The same four places change, to `luna`, `sol` and `astra`, plus a resolver in `run-codex.mjs`:

- *Rule.* A bare family name resolves to the highest version among listed `gpt-<version>-<family>` slugs. A value such as `gpt-6.2-astra` passes through unchanged, so existing overrides and deliberate pins keep working.
- *Place.* Resolve after `validateAction` and before launch. The dispatch check compares `action.model` with the logged entry (`skills/10x-pipeline/scripts/runner-dispatch.mjs:56`), so the action must keep the family name.
- *Failure.* If the catalog cannot be read or has no match, refuse before a model launches, as the runner's other preflight checks do.
- *Cost.* The catalog call took 0.1 s here and used no model.
- *Log.* `run.jsonl` would record `astra`, as it records `opus` today. The resolved slug should be reported somewhere, or a run no longer shows which version ran. Claude steps already have that gap.
- *Prices.* A `prices` table is keyed by the ladder's model value (`skills/10x-pipeline/scripts/state.mjs:316-317`), so a family key would survive releases. Users who price `gpt-...` keys must rename them when they adopt the new ladder.
- *Risk.* A new model takes effect without a commit here, and `ladder` provenance does not show it. The Claude ladder already behaves this way. `codex debug models` is also a debugging command, so its output may change.

**Not viable: pin the Claude ladder.** The Agent tool refuses full IDs. One agent definition per rung could carry them, but that adds files and edits at every Claude release.

### Hosted live KPI

- The workflow installs Claude Code 2.1.311 and Codex 0.172.0 (`.github/workflows/live-kpi.yml:115-116`), and the runner rejects other versions (`tools/live-kpi-run.mjs:15`, `:221`). 2.1.311 is below 2.1.354, so its Claude steps do not run on 5.6.
- Raising those pins breaks comparison with earlier KPI records, so it is a separate decision. The Codex and split modes are parked.
- `tools/live-kpi.mjs:17` reads its allowed OpenAI models from `codex-policy.json`, so either option reaches it without an edit there.
- `claude-sonnet-5-5` in `tools/test/live-kpi.test.mjs` and `tools/test/live-kpi-workflow.test.mjs` is sample CLI output, not a model choice. It needs no change.

## Code References

- `skills/10x-pipeline/policy.json:2-11` - Claude ladder, aliases
- `skills/10x-pipeline/codex-policy.json:2-11` - Codex ladder, versioned slugs
- `context/foundation/agent-smith-policy.json` - this repository's copy of the Codex ladder
- `skills/10x-pipeline/scripts/run-codex.mjs:390` - `-m action.model`
- `skills/10x-pipeline/scripts/runner-dispatch.mjs:56` - action must match the logged model
- `skills/10x-pipeline/scripts/state.mjs:257-262` - model validation
- `skills/10x-pipeline/test/providers.test.mjs:35-41` - exact ladder assertion
- `docs/REFERENCE.md:30-32` - opaque model names, upgrade note

## Architecture Insights

- `run-claude.mjs` already handles an alias that resolves elsewhere: it accepts the alias or the `resolvedModel` the CLI reports (`skills/10x-pipeline/scripts/run-claude.mjs:194`). Option B gives the Codex runner the same idea.
- Resolution is transport work, not routing: the router still picks the rung, and the runner translates its name for the CLI.

## Historical Context (from prior changes)

- `context/archive/2026-11-17-adapt-to-astra-62/plan.md:59` put "compatibility aliases" out of scope for that change. It gave no technical objection.
- `context/archive/2026-11-17-adapt-to-astra-62/research.md` found no newer Luna. That still holds. Its newest Astra, 6.2, is now superseded.
- `context/archive/2026-10-31-baseline-usage-comparison/research.md:211` recorded the gap that the log does not show which version a Claude alias resolved to.

## Related Research

- `context/archive/2026-11-17-adapt-to-astra-62/research.md`
- `context/archive/2026-11-13-openai-codex-support/research.md`

## Open Questions

1. Owner decision: option A or option B.
2. Does `codex debug models` exist in 0.169.0, the oldest supported CLI? Only 0.179.0 was checked. If not, option B needs a higher minimum for family names.
3. Does the account run `gpt-6.3-astra` at `xhigh` and `max`? One live step per effort answers it.
4. For option B, where should the resolved slug be recorded: the runner's envelope, the run log or the report?

## Follow-up 2026-12-23

- **Question 1:** the owner chose option B, family names.
- **Question 2:** `codex debug models` exists in the CLI source at tag `rust-v0.169.0`. The plan does not use it, because it rejects `-p` and so ignores `codex.profile`. The app-server method `model/list` replaces it: the runner already starts that server with the profile, and the server's README documents the method at the same tag. A live call on 0.179.0 returned the same newest Luna, Sol and Astra.
- **Question 4:** the slug goes into the step result in `run.jsonl`, and `status` and the report show it.
- **Question 3 stays open.** It is a Manual row of the plan.
- **Correction to "What each option touches":** this repository's copied ladder is redundant for fresh runs (`skills/10x-pipeline/scripts/route.mjs:1134`, `skills/10x-pipeline/scripts/state.mjs:123-134`). The plan deletes it and does not rename its models.
