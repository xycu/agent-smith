# Codex Model Family Names — Plan Brief

> Full plan: `context/changes/newest-models/plan.md`
> Research: `context/changes/newest-models/research.md`

## What & Why

The Codex ladder pins exact model versions while the Claude ladder uses names. The hosts cause this: Claude Code's Agent tool accepts only aliases, and `codex exec` needs an exact slug. We remove the mismatch by naming Codex model families in the ladder and finding the newest version at launch.

## Starting Point

The shipped Codex ladder names `gpt-6-luna`, `gpt-6.2-sol` and `gpt-6.2-astra`, and the runner passes them on unchanged. `gpt-6.3-astra` is out, so Astra is one version behind. The runner already starts a Codex app-server before each step that names a skill.

## Desired End State

The ladder says `luna`, `sol` and `astra`. Each step runs the newest listed version, and the report shows which one, for example `astra (gpt-6.3-astra)`. Anyone who wants a fixed version still writes the exact slug.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Ladder naming | Family names, exact slugs still allowed | It matches the Claude ladder and ends the edit at every release. | Research |
| Model source | `model/list` of the Codex app-server, from the base configuration | It reuses a session the runner already starts; neither it nor `codex debug models` accepts a profile. | Plan review |
| Newest model lacks the effort | Take the newest version that supports it | Runs keep working on the day of a model release. | Plan |
| Recording | Run log, `status` and report | You can always see which version did the work. | Plan |
| Nothing fits | Refuse before launch | No model starts on a guess. | Plan |
| This repository's copied ladder | Delete it | It repeats the shipped ladder, and an installed plugin without the resolver could not read family names. | Plan |

## Scope

**In scope:**

- The resolver in the Codex runner
- The slug in the run log, `status` and report
- The shipped ladder, tests, REFERENCE, README and an ADR-024 amendment

**Out of scope:**

- The Claude ladder, Fable and Terra rungs
- Tiers, efforts, routing and pricing logic
- CLI versions of the live KPI workflow
- Recording versions for Claude steps or for steps that fail before returning a result

## Architecture / Approach

The router still picks a rung and logs its family name. The runner asks the Codex app-server for its model list, keeps listed models of that family that support the rung's effort, and launches the highest version. The slug goes into the step result, which the router already stores.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Resolve family names in the runner | The runner can launch a family name; shipped behaviour is unchanged | The slug must not replace `action.model`, or the second dispatch check refuses |
| 2. Switch the ladder and the docs | The ladder uses names and Astra moves to 6.3 | No live step has run on 6.3 yet |

**Prerequisites:** Codex CLI 0.169.0 or later; a signed-in Codex account for the two manual checks.
**Estimated effort:** Two small phases, one commit each.

## Open Risks & Assumptions

- A new model takes effect without a commit here. The report shows it, but `provenance.drift` does not.
- `model/list` ran live on 0.179.0 only. For 0.169.0 the evidence is its documentation.
- The app-server takes no `codex.profile` (checked on 0.179.0), so discovery reads the base configuration. A profile that changes the model provider or catalog needs exact slugs. This also removes the `-c profile=` argument that makes skill steps with a profile fail today.
- OpenAI could change its slug pattern. The step then refuses before launch, and an exact slug is the way around it.

## Success Criteria (Summary)

- A new Codex run uses the newest Luna, Sol and Astra without a ladder edit.
- The report names the exact version behind each completed Codex step.
- Existing projects with exact slugs in their ladder behave as before.
