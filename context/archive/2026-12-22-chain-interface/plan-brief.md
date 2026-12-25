# Chain Interface and Layered Files (Stage 1, Part 2) — Plan Brief

> Full plan: `context/changes/chain-interface/plan.md`
> Research: `research.md` in the folder of `split-orchestrate-plugins`

## What & Why

Neither chain runs without the other's folder today. This change removes that dependency inside the existing plugin, so stage 2 of issue #323 can build two plugins from it.

## Starting Point

`split-orchestrate-plugins` has moved the router to `shared/scripts/` (merged as `a5d2ba95`). The shared code still imports both chains, three files mix shared and 10x code, and 42 test files and four test helpers need both chains.

## Desired End State

`shared/` imports no chain. Each chain starts and continues a run when the other skill folder is missing. Users notice nothing.

## Key Decisions Made

| Decision | Choice | Why |
| --- | --- | --- |
| Delivery | Own change and pull request, after the file move | Git keeps the history of moved files, and one pipeline run opens one pull request |
| Tests | Divide the 42 mixed files now | Stage 2 starts with clean test sets |
| Order | Divide the tests before changing the router | A later failure then points at the router |
| Separation proof | Import boundary test plus a one-chain smoke test | Catches hidden file reads as well as imports |
| Routing proof | Existing suite plus one comparison with the `main` commit this change starts from | Checks real output without new files in the suite. An older commit would also show the new Codex ladder of `newest-models` as a difference |

## Scope

**In scope:** divided tests; policy, prompts and rules by layer; one chain interface with a module for each chain; boundary test; one-chain smoke test.

**Out of scope:** two plugins and the built branch (stage 2); new names, migration, a separate OpenSpec policy file and the breaking release (stage 3); new OpenSpec coverage for areas tested only through 10x today (stage 2).

## Architecture / Approach

Shared code knows both chains only as a data table: folders and archive name rules. Each command loads the modules of the installed chains once and calls the same functions on the module of the chosen chain, for example to decide the next step or verify a finished one. The policy merges in the order shared, 10x, OpenSpec, project override.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Divide mixed tests | Each test sits with its code | A test gets lost in the split |
| 2. Split policy, prompts, rules | One file set for each layer | A value lands in the wrong layer |
| 3. Chain interface | No chain checks in shared code; boundary test | 10x logic without a chain check is easy to miss |
| 4. Proof | One-chain runs work and routing matches the baseline | A path that no scripted run covers |

**Prerequisites:** the pull request of `newest-models` is merged, and no other router work merges until this one is in.
**Estimated effort:** large; phases 1 and 3 are the biggest.

## Open Risks & Assumptions

- The plan was compared with the merged file move on 2026-12-23. `newest-models` edits the same files, so recheck the test lists before phase 1.
- The real runs before the merge use scratch projects without isolation. The Live KPI run after the merge covers the isolated path.
- The one-chain test covers starting and continuing a run. Full runs of each chain alone come in stage 2.

## Success Criteria (Summary)

- Each chain starts and continues a run without the other's folder.
- The router returns the same steps, models, efforts and halts as before this change.
- Users need to change nothing.
