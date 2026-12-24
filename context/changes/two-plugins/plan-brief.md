# Two Plugins From One Repository (Stage 2, Part 2) — Plan Brief

> Full plan: `context/changes/two-plugins/plan.md`
> Research: `context/changes/two-plugins/research.md`
> Goes first: `context/archive/2026-12-23-plugin-identity/plan-brief.md`

## What & Why

Issue #323 asks for the 10x and OpenSpec pipelines as two plugins that people can install on their own. This change builds both from the one repository, tests each alone and publishes them. The shared router still has only one maintained copy.

## Starting Point

Stage 1 separated the two chains, and `plugin-identity` lets differently named copies run side by side. There is still only one plugin, `agent-smith`, installed straight from `main`. A trial build of both new plugins installed on Claude Code and Codex without problems.

## Desired End State

Every release puts `10x-orchestrate` and `openspec-orchestrate` on the branch `plugins`, both with the version of the repository. Each installs and runs without the other on Claude Code and Codex. Users of `agent-smith` see no difference until stage 3.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Plugin names | `10x-orchestrate` and `openspec-orchestrate` now | People install the final names once | Plan |
| Built branch | `plugins`, updated by each release, first build by hand | Its content always matches a version | Plan |
| Files | Real copies | Codex drops symlinks | Research |
| Version | The one of the repository, for both | No second version to maintain | Plan |
| Same version, other content | Refused | Users would stay on the older build | Research |
| Marketplace name | `agent-smith-plugins` | Users already have one called `agent-smith` | Plan |
| CI | Tests of both built copies on every pull request | Finds a missing file before a release | Plan |
| Live KPI | Each chain with its own plugin only | Measures what new users will run | Plan |

## Scope

**In scope:** build script, CI job, publishing with each release, Live KPI per plugin, real installs and full runs, ADR amendments.

**Out of scope:** new command, skill and repository names, migration halts, a separate OpenSpec policy file, the breaking release and any announcement to users (all stage 3).

## Architecture / Approach

One script copies `shared/`, one skill, the hooks and the agents into a folder for each plugin, writes the manifests and replaces the plugin name in Markdown and JSON. It fails when an old name is left. The CI, the release workflow and Live KPI all use this script. The branch only ever gets new commits, never a forced push.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Build script | Two complete plugin folders | A needed file is missing from the copy |
| 2. CI from the built copies | Each plugin tested alone | Tests that read repository files are still hidden in four test files |
| 3. Publish on release | The branch `plugins` | The first real publication happens only after the merge |
| 4. Live KPI per plugin | Weekly proof of each plugin | The combined plugin loses its weekly run |
| 5. Acceptance and records | Real runs and ADRs | Real runs cost model usage and need the owner's accounts |

**Prerequisites:** `plugin-identity` is merged. The Live KPI gate is resolved manually by the owner on 2026-12-24: Live KPI run 51466142594 on `cfdf99f7`, which holds all of stage 1, passed for both chains.
**Estimated effort:** medium to large, five phases in one pull request.

## Open Risks & Assumptions

- A CI run takes roughly eight to nine minutes instead of four until stage 3 removes the overlap.
- The new plugins are public as soon as the branch exists. Their README calls them a preview.
- `AGENTS.md` has 183 bytes left, so new lines need shorter text elsewhere.
- Codex is checked by hand only, because the Codex modes of Live KPI are parked (issue #314).

## Success Criteria (Summary)

- Each plugin installs alone on Claude Code and Codex and completes a full run of its chain on Claude Code.
- The tests of each plugin pass from its built copy alone. The new CI job is checked on the pull request by hand, after the run publishes it.
- A release updates both plugins without manual work.
