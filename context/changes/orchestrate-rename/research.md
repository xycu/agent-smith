---
date: 2026-12-25
researcher: Claude (Opus 5.6)
git_commit: 5794dd0f
branch: claude/elastic-heisenberg-b8fe12
repository: xycu/agent-smith
topic: "Reach of the stage 3 rename, migration and release of issue 323"
tags: [research, rename, migration, marketplace, release]
status: complete
last_updated: 2026-12-25
last_updated_by: Claude (Opus 5.6)
---

# Research: stage 3 rename, migration and release

## Research Question

What does stage 3 of issue 323 touch, does it fit in one change, and what do users have to do when the marketplace and the plugin change their names?

## Summary

- The runtime names and the public names live mostly in the same files. 104 files hold a runtime name, 97 hold a public name and 55 hold both (counted without `context/`, `openspec/`, `docs/ADR/` and `CHANGELOG.md`).
- Claude Code users do not have to add the marketplace again. One `claude plugin marketplace update agent-smith` moves them, and their marketplace keeps the local key `agent-smith`.
- Codex users do have to remove and add it again. Keeping the old marketplace name would not save them the manual step.
- `openspec/orchestrate-policy.json` is safe: OpenSpec 2.0.0 ignores it.
- One old run is still open in this repository: `context/changes/first-attempt-drop-unmeasured`.
- Not proven: that the bare commands resolve in a real session.

Commands and results are in [evidence/command-marketplace-rename.md](evidence/command-marketplace-rename.md).

## Detailed Findings

### Reach

Measured with `git grep` at `5794dd0f`. Pattern counts leave out `context/archive/`, `context/changes/` and `CHANGELOG.md`.

| Pattern | Files | Lines |
| --- | --- | --- |
| `agent-smith/` | 103 | 358 |
| `10x-pipeline` | 72 | 251 |
| `openspec-pipeline` | 43 | 140 |
| `agent-smith-policy` | 43 | 82 |
| `agent-smith:` | 30 | 74 |
| `refs/agent-smith` | 27 | 46 |
| `/agent-smith:` | 12 | 30 |
| `AGENT_SMITH` | 6 | 6 |

129 tracked files lie under the two skill folders and move with them. 23 files in `shared/scripts/` hold an old name, 4 in the two skills' `scripts/`, and 92 files in the test folders (509 lines).

### Runtime names

- Run folder: `shared/scripts/run-lock.mjs:11`, `run-identity.mjs:108`, `state.mjs:696`, `prepare-run.mjs:298,438,475,522,649`, `route.mjs:286,324-339,394,851`, `isolation.mjs:809`, `open-pr.mjs:345`, `pr-comment.mjs:73,81`, `pr-common.mjs:59-60`, `runner-dispatch.mjs:41`, both `chain.mjs` files, `openspec.mjs`, the OpenSpec policy and two OpenSpec prompts.
- Branch prefix: `shared/policy.json:89`, `run-identity.mjs:38`, `open-pr.mjs:20`, `prepare-run.mjs:375`.
- Worktree name: `prepare-run.mjs:158,408,483,626`, `isolation.mjs:289`.
- Refs: `shared/policy.json:93`, `isolation.mjs:727`, `step-guard.mjs:553`, `skills/10x-pipeline/scripts/flow.mjs:247`.
- Lock files: `run-lock.mjs:16`, setup marker `prepare-run.mjs:210`.
- Pull request markers: `open-pr.mjs:391`, `pr-comment.mjs:111`.
- Policy file: five separate readers: `state.mjs:68`, `run-identity.mjs:17`, `prepare-run.mjs:473` (from a branch tree), `prepare-run-gates.mjs:6` (from `HEAD`) and `open-pr.mjs:41`.
- Dispatch description: `claude-usage.mjs:20,23`. Both `SKILL.md` files must send the same text, because the usage collector matches it.

### The policy is read before the chain is known

`route.mjs` calls `loadPolicy()` before `resolveChain()` in `main()`. With one policy file per chain the order must change. `storedChain` needs only the chain table and the disk, so the move is possible.

### Old runs

A run leaves state in three places: the change folder of the current checkout, the change folder of a registered worktree, and the tree of its branch when the worktree is gone (`prepare-run.mjs:473-483`). `prepare-run.mjs` runs before `init`, so it is the first reader that can meet an old run. Archived runs keep an `agent-smith/` folder; `verify-archive`, `compare`, `storedChain` and the report path rule read them.

### Test overlap

The CI job `test` runs all four test folders. The job `plugins` runs the shared and skill tests again from the built copies (`.github/workflows/ci.yml`). Stage 2 moved the repository-only cases into `tools/test/`. Recorded durations: shared 943 s, 10x 1,498 s, openspec 62 s, tools 233 s.

### Forwarders

`skills/10x-pipeline/scripts/route.mjs`, `claude-capture.mjs` and `pr-comment.mjs` only forward. Their users in code are `skills/10x-pipeline/test/forwarders.test.mjs` and `shared/test/step-guard.test.mjs:84`. The open change `first-attempt-drop-unmeasured` calls the first one through a pinned plugin, which stays unchanged.

### Frozen names

`tools/live-kpi-diagnostics.mjs:9` and `tools/live-kpi.mjs:403` use `agent-smith/live-kpi/…` as protocol labels. Stored measurements depend on them.

## Architecture Insights

- Plugin identity already comes from the manifest at runtime (`plugin-identity.mjs`), so the environment variables of the hooks follow the plugin name.
- The builder already creates both plugins with their final names. Stage 3 removes most of its text replacements and does not add a new build step.
- The `plugins` branch gets a new build only after a release. A catalog on `main` that points there serves released versions only.

## Historical Context

- ADR-026 and its Amendments 1 to 3 define the stages and leave the names, the migration, the separate OpenSpec override, the forwarders and the test overlap to this stage.
- ADR-010 defines run worktrees, branches and recovery refs; ADR-017 the pull request markers; ADR-021 the co-author; ADR-008 the release.
- `context/foundation/lessons.md` asks to check the live and the archived folders of every chain.

## Open Questions

- Whether `/10x-orchestrate` and `/openspec-orchestrate` resolve without a prefix in a fresh session (acceptance row).
- The behaviour of the real GitHub redirect after the repository rename. The probe used a local 301.
- Owner choices: co-author identity, header image, time of the repository rename.
