# Rename to orchestrate, Migration and Breaking Release — Plan Brief

> Full plan: `context/changes/orchestrate-rename/plan.md`
> Research: `context/changes/orchestrate-rename/research.md`

## What & Why

Stage 3 of issue 323 gives the two plugins their final names, gives the runtime files the neutral name `orchestrate`, and ships version 2.0.0. An OpenSpec user then sees no 10xDevs name and needs no `context/` folder.

## Starting Point

Since v1.20.0 the branch `plugins` holds two separate plugins with the new plugin names. Their commands, run folders, branches and policy file still use the old names, and `main` still offers the combined plugin `agent-smith`.

## Desired End State

`/10x-orchestrate` and `/openspec-orchestrate` start the chains. Old runs and an old policy file stop with a message that says what to do. Claude Code users move with one marketplace update.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Number of changes | One change, one pull request, separate commits per phase | 55 of the files hold both name families, and users migrate once | Research |
| Marketplace name | `10x-orchestrate`, with a `renames` entry | Claude Code keeps the old local key, so nobody adds it again. Codex users do it by hand in either case | Research (tested) |
| Policy files | One per chain, in `context/foundation/` and in `openspec/` | OpenSpec ignores the file, and an OpenSpec project needs no `context/` | Research (tested) |
| Old runs | Stop; finish them on the last 1.x release | A silent restart would lose work | Issue 323 |
| Old archives | Unedited and still readable | Archives are history | Issue 323 |
| Source checkout | Development plugin `orchestrate`, in no catalog | Tests and local work need a manifest | Plan |

The plan lists ten owner decisions (D1 to D10). The owner accepted D1, D2 and D4 on 2026-12-25. The owner answered D3 on 2026-12-26: the co-author is `Orchestrate <orchestrate@ksycki.pl>`.

## Scope

**In scope:** runtime names, policy file per chain, halts for old runs and the old policy file, skill and command names, catalog and builder, removal of the forwarders and of the double test run, documents, release steps.

**Out of scope:** automatic migration, edits of history, new routing features, a second repository, Live KPI protocol labels, issues 353 to 361.

## Architecture / Approach

The chain table in `shared/scripts/chains.mjs` owns the names and the policy path. `run-identity.mjs` owns the two refusals, because the router and the standalone scripts already share it. The catalog on `main` points to the released builds on the branch `plugins`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Neutral runtime names | New folder, branch, refs, locks, markers | The dispatch description must match in three places |
| 2. One policy file per chain | Own policy for OpenSpec, halt on the old file | The router must know the chain before it reads the policy |
| 3. Stop on unfinished old runs | Halt in the router and the setup | A run whose worktree folder is gone |
| 4. Public names | Skills, commands, manifests, catalog | Large move of files |
| 5. Each test runs once | Shorter CI | A guard that passes in a copy but searches less |
| 6. Documents, records and guard | Upgrade section, ADR amendment, test for old names | `AGENTS.md` has 102 bytes left |
| 7. Owner steps and release | Version 2.0.0 | The time between the merge and the release |

**Prerequisites:** the headless capture change and the fix of issue 352 are merged (done), and no release pull request is open.

## Open Risks & Assumptions

- The bare commands are not proven. The probe had no model access, so row 4.9 must show them in a signed-in session before the merge.
- The redirect was tested with a local server, not with GitHub.
- Between the merge and the release, `main` serves the builds of the last 1.x release while the documents describe 2.0.0.

## Success Criteria (Summary)

- Both commands work in a fresh session, and one real run of each chain reaches its pull request.
- A user of 1.x upgrades with the documented steps and never loses a run or a limit silently.
- `agent-smith` is found only in history, in the migration code and notes, and in the listed exceptions.
