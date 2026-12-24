# Checks after the merge (rows 3.5, 3.6, 4.4, 4.5 and 5.7)

Date: 2026-12-24. The change merged as `79e2a8e4` ([PR 345](https://github.com/xycu/agent-smith/pull/345)). The CI run of that commit on `main`, [51478573101](https://github.com/xycu/agent-smith/actions/runs/51478573101), is green.

## Manual start of the publication (3.5)

`publish-plugins.yml` was started twice on `main` without a tag.

| Start | Run | Tip of `plugins` afterwards |
| --- | --- | --- |
| First | [51478685763](https://github.com/xycu/agent-smith/actions/runs/51478685763), success | `2ddca66a`, one commit without a parent, "chore(plugins): build v1.19.3", source commit `79e2a8e4` |
| Second | [51478767162](https://github.com/xycu/agent-smith/actions/runs/51478767162), success | still `2ddca66a`, no commit added |

The branch did not exist before the first start. Its 138 files equal a local build of the same content (`diff -r`), and all are regular files.

## First release after the merge (3.6)

Release 1.20.0 merged as `27cd212b`. Its [release run 51572995453](https://github.com/xycu/agent-smith/actions/runs/51572995453) succeeded in both jobs, "Maintain release PR / publish release" and "publish-plugins / publish".

- The branch `plugins` moved to `d57b924f`, "chore(plugins): build v1.20.0", source commit `27cd212b`. Its parent is `2ddca66a`.
- The tag `v1.20.0` points at `27cd212b`. A build made from a fresh clone of the tag equals the branch (`diff -r`).
- All four `plugin.json` files on the branch hold version 1.20.0.

## Live KPI dry run (4.4)

`live-kpi.yml` was started on `main` at `79e2a8e4` with both chains, provider mode `claude` and `dry_run=true`. In [run 51479058871](https://github.com/xycu/agent-smith/actions/runs/51479058871) both measurement jobs passed and the history job was skipped. A dry run passes only after the plugin build, the setup and the credential checks, and it launches no model.

## Live KPI real run (4.5)

The same start without the dry run: [run 51479362159](https://github.com/xycu/agent-smith/actions/runs/51479362159) on `79e2a8e4`. The values come from the records on the branch `kpi-history`. The host was Claude Code 2.1.311 with sonnet/medium.

| Chain | Acceptance | Router | Steps | Tokens | Cost |
| --- | --- | --- | --- | --- | --- |
| 10x | pass | `done` | `plan`, `plan-review`, `implement`, `manual-verify`, `impl-review`, all sonnet/medium and ok | 720,936 | 1.35 USD |
| OpenSpec | pass | `done` | `os-apply`, `os-verify`, both sonnet/high and ok | 279,124 | 0.55 USD |

## Installation from the branch (5.7)

Both plugins were installed from `plugins` at `2ddca66a` (version 1.19.3) with the commands of the published README, into empty configuration folders. Claude Code was 2.1.352 and Codex 0.180.0.

| Host | Marketplace | Result |
| --- | --- | --- |
| Claude Code | `xycu/agent-smith#plugins` | Both plugins installed and enabled. `10x-orchestrate` shows one skill and two agents, `openspec-orchestrate` one skill and one agent. |
| Codex | `xycu/agent-smith --ref plugins` | Both plugins installed and enabled. Codex shows the model `10x-orchestrate:10x-pipeline` and `openspec-orchestrate:openspec-pipeline`. |

The installed files equal the branch. Claude Code adds only its own `.in_use` marker.

## Limits

- No pipeline ran from a copy installed from the branch. The live runs before the merge used a local build of `32f8755a`.
- The installation was checked at 1.19.3 and not repeated at 1.20.0.
